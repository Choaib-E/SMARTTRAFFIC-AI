import time
import math
import logging
import httpx
from datetime import datetime
from zoneinfo import ZoneInfo
from typing import List, Dict, Any, Optional, Tuple

from backend.app.services.coverage_service import is_route_in_casablanca, haversine_distance_km
from backend.app.services.tomtom_client import get_tomtom_client

logger = logging.getLogger("smarttraffic.routing")

# Fournisseurs OSRM réels : OpenStreetMap.de supporte voiture / vélo / piéton distinctement ;
# router.project-osrm.org sert de miroir redondant pour la voiture.
OSM_DE_CAR_URL = "https://routing.openstreetmap.de/routed-car/route/v1/driving"
OSM_DE_FOOT_URL = "https://routing.openstreetmap.de/routed-foot/route/v1/driving"
OSM_DE_BIKE_URL = "https://routing.openstreetmap.de/routed-bike/route/v1/driving"
OSRM_PUBLIC_CAR_URL = "https://router.project-osrm.org/route/v1/driving"

# Centres des 22 communes pour le raccordement macro ML à Casablanca
CASA_COMMUNES_COORDS = [
    ("Anfa", 33.5836, -7.6412),
    ("El Maarif", 33.5693, -7.6442),
    ("Sidi Belyout", 33.5848, -7.6095),
    ("Ain Sebaa", 33.6063, -7.5271),
    ("Hay Mohammadi", 33.5772, -7.5668),
    ("Sidi Moumen", 33.5677, -7.5384),
    ("Ain Chock", 33.5234, -7.6274),
    ("Hay Hassani", 33.5618, -7.6475),
    ("Moulay Rachid", 33.5496, -7.5363),
    ("Sidi Othmane", 33.5400, -7.5666),
    ("Ben Msick", 33.5428, -7.5929),
    ("Bou Chentouf", 33.5526, -7.5981),
    ("Al Fida", 33.5701, -7.5981),
    ("Al Idrissia", 33.5601, -7.5760),
    ("Mers Sultan", 33.5740, -7.6057),
    ("Assoukhour Assawda", 33.6074, -7.5948),
    ("Sidi Bernoussi", 33.5968, -7.4910),
    ("Ahl Laghlam", 33.5757, -7.4903),
    ("Echchallalate", 33.5697, -7.3953),
    ("Sidi Maarouf", 33.4857, -7.6334),
    ("Lissasfa", 33.5175, -7.6810),
    ("Moulay Youssef", 33.5996, -7.6344),
]


def _nearest_commune(lat: float, lon: float) -> str:
    best_name, best_d = "Anfa", float("inf")
    for name, c_lat, c_lon in CASA_COMMUNES_COORDS:
        d = (lat - c_lat) ** 2 + (lon - c_lon) ** 2
        if d < best_d:
            best_d = d
            best_name = name
    return best_name


def _polyline_intersects_point(polyline: List[List[float]], pt_lat: float, pt_lon: float, threshold_km: float = 0.65) -> bool:
    """Vérifie si une géométrie de route passe à moins de `threshold_km` d'un point (incident ou segment)."""
    # Échantillonner pour la performance tout en conservant la précision
    step = max(1, len(polyline) // 60)
    sampled = polyline[::step]
    if polyline and polyline[-1] != sampled[-1]:
        sampled.append(polyline[-1])
    for lat, lon in sampled:
        if haversine_distance_km(lat, lon, pt_lat, pt_lon) <= threshold_km:
            return True
    return False


class RoutingService:
    def __init__(self):
        self.headers = {"User-Agent": "SmartTrafficAI-Casablanca/1.0"}
        self.last_status = "UNKNOWN"
        self.last_latency_ms: Optional[float] = None

    async def calculate_global_route(
        self,
        orig_lat: float,
        orig_lon: float,
        dest_lat: float,
        dest_lon: float,
        waypoints: Optional[List[Tuple[float, float]]] = None,
        travel_mode: str = "driving",
        preference: str = "fastest",
        routing_mode: str = "auto",
    ) -> Dict[str, Any]:
        """
        Calcul d'itinéraires mondial réel avec détection géographique automatique et override manuel :
        - Dans Casablanca (mode `auto` ou `traffic_aware`) :
          Intersecte la géométrie routière OSRM avec les flux TomTom/Waze, les incidents et l'inférence ML
          inter-communale (`Hist_Gradient_Boosting`) pour proposer jusqu'à 3 stratégies (Plus rapide, Plus court, Smart AI).
        - Hors Casablanca ou mode `shortest_distance` :
          Routage pur sur réseau routier OSRM mondial sans fabrication artificielle de congestion.
        """
        mode_clean = "driving"
        if travel_mode in ("walk", "walking", "pedestrian"):
            mode_clean = "walking"
        elif travel_mode in ("bike", "cycling", "bicycle"):
            mode_clean = "cycling"

        in_casablanca = is_route_in_casablanca(orig_lat, orig_lon, dest_lat, dest_lon)
        if waypoints:
            for w_lat, w_lon in waypoints:
                in_casablanca = in_casablanca and is_route_in_casablanca(w_lat, w_lon, dest_lat, dest_lon)

        use_traffic_aware = (
            (routing_mode == "traffic_aware") or
            (routing_mode == "auto" and in_casablanca and mode_clean == "driving")
        )
        routing_strategy = "CASABLANCA_TRAFFIC_AWARE" if use_traffic_aware else "GLOBAL_SHORTEST_DISTANCE"

        # 1. Récupération des itinéraires routiers réels via OSRM
        points: List[Tuple[float, float]] = [(orig_lat, orig_lon)]
        if waypoints:
            points.extend(waypoints)
        points.append((dest_lat, dest_lon))

        osrm_routes, engine_used = await self._fetch_osrm_routes(points, mode_clean)

        if not osrm_routes:
            # Ne jamais fabriquer de géométrie routière fictive en ligne droite
            logger.error("Moteurs de routage OSRM inaccessibles.")
            return {
                "route_id": f"route_unavailable_{int(time.time())}",
                "source_type": "UNAVAILABLE",
                "in_casablanca": in_casablanca,
                "routing_strategy": routing_strategy,
                "travel_mode": mode_clean,
                "routes": [],
                "error_detail": "Le moteur de routage routier OSRM est temporairement inaccessible ou hors ligne. Aucune géométrie fictive n'a été générée."
            }

        # 2. Chargement du contexte trafic & ML uniquement si stratégie Traffic-Aware active
        flow_segments: List[Dict[str, Any]] = []
        active_incidents: List[Dict[str, Any]] = []
        ml_insight: Optional[Dict[str, Any]] = None

        if use_traffic_aware:
            tomtom = get_tomtom_client()
            flow_data = await tomtom.get_traffic_flow()
            flow_segments = flow_data.get("segments", [])
            active_incidents = await tomtom.get_traffic_incidents()

            # Inférence ML inter-communale (macro corridor OD — jamais présentée comme micro-prédiction rue par rue)
            try:
                from machine_learning.prediction.predictor import get_predictor
                orig_commune = _nearest_commune(orig_lat, orig_lon)
                dest_commune = _nearest_commune(dest_lat, dest_lon)
                try:
                    now_casa = datetime.now(ZoneInfo("Africa/Casablanca"))
                except Exception:
                    now_casa = datetime.now()
                day_names = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
                ml_res = get_predictor().predict(
                    commune_orig=orig_commune,
                    commune_dest=dest_commune,
                    hour=now_casa.hour,
                    day_index=now_casa.weekday()
                )
                ml_insight = {
                    "scope": "INTER_COMMUNE_CORRIDOR_ESTIMATE",
                    "origin_commune": orig_commune,
                    "destination_commune": dest_commune,
                    "hour": now_casa.hour,
                    "day_of_week": day_names[now_casa.weekday()],
                    "predicted_corridor_tti": ml_res["predicted_tti"],
                    "predicted_corridor_speed_kmh": ml_res["predicted_speed_kmh"],
                    "congestion_level": ml_res["congestion_level"],
                    "model_version": ml_res["model_version"],
                    "note": "Le modèle ML estime le TTI macro entre communes d'origine et de destination et complète l'analyse des segments traversés."
                }
            except Exception as e:
                logger.warning(f"ML corridor insight non disponible: {e}")

        # 3. Transformation des candidats OSRM
        processed_legs: List[Dict[str, Any]] = []
        for idx, r in enumerate(osrm_routes[:3]):
            dist_km = round(r["distance"] / 1000.0, 2)
            base_duration_min = round(r["duration"] / 60.0, 1)
            raw_coords = r["geometry"]["coordinates"]
            polyline = [[round(pt[1], 5), round(pt[0], 5)] for pt in raw_coords]

            steps = []
            road_names_seen = []
            for leg in r.get("legs", []):
                for st in leg.get("steps", []):
                    maneuver = st.get("maneuver", {})
                    m_type = maneuver.get("type", "turn")
                    m_modifier = maneuver.get("modifier")
                    loc = maneuver.get("location", [0, 0])
                    road = st.get("name") or "Voie locale"
                    if road != "Voie locale" and road not in road_names_seen:
                        road_names_seen.append(road)
                    steps.append({
                        "instruction": self._format_instruction(m_type, m_modifier, road),
                        "road_name": road,
                        "distance_m": round(st.get("distance", 0), 1),
                        "duration_sec": round(st.get("duration", 0), 1),
                        "type": m_type,
                        "modifier": m_modifier,
                        "location": [round(loc[1], 5), round(loc[0], 5)]
                    })

            leg_summary = f"Itinéraire {idx + 1}"
            if r.get("legs") and r["legs"][0].get("summary"):
                leg_summary = f"Via {r['legs'][0]['summary']}"

            if use_traffic_aware:
                # Calcul de l'impact réel des segments congestionnés et des incidents intersectés
                matched_segments = []
                for seg in flow_segments:
                    mid = seg["coordinates"][len(seg["coordinates"]) // 2]
                    if _polyline_intersects_point(polyline, mid[0], mid[1], threshold_km=0.75):
                        matched_segments.append(seg)

                matched_incidents = []
                live_incidents_delay = 0.0
                for inc in active_incidents:
                    if inc.get("coordinates"):
                        i_lat, i_lon = inc["coordinates"][0]
                        if _polyline_intersects_point(polyline, i_lat, i_lon, threshold_km=0.55):
                            matched_incidents.append(inc)
                            # N'ajouter le retard d'incident au calcul routier que s'il s'agit d'un vrai incident LIVE
                            if inc.get("source_type") == "LIVE":
                                live_incidents_delay += round(inc.get("delay_seconds", 0) / 60.0, 1)

                heavy_count = 0
                matched_ratios = []
                for seg in matched_segments:
                    ratio = float(seg.get("congestion_ratio", 0.0))
                    matched_ratios.append(ratio)
                    if ratio >= 0.45:
                        heavy_count += 1

                # Impact congestion moyen des tronçons traversés, borné de manière réaliste vs base_duration_min
                avg_matched_ratio = (sum(matched_ratios) / len(matched_ratios)) if matched_ratios else 0.18
                seg_delay_min = round(base_duration_min * min(0.65, avg_matched_ratio * 0.95), 1)

                # Ajustement macro modéré ML sur le corridor OD
                ml_tti = float(ml_insight["predicted_corridor_tti"]) if ml_insight else 1.15
                ml_tti_bounded = min(1.55, max(1.0, ml_tti))
                macro_delay = round(base_duration_min * (ml_tti_bounded - 1.0) * 0.6, 1)

                total_delay = round(max(macro_delay, seg_delay_min) + live_incidents_delay, 1)
                total_dur = round(base_duration_min + total_delay, 1)

                if total_delay >= base_duration_min * 0.55 or len([x for x in matched_incidents if x.get("source_type") == "LIVE"]) >= 2:
                    congestion_level = "HEAVY"
                elif total_delay >= base_duration_min * 0.25 or heavy_count > 0:
                    congestion_level = "MODERATE"
                else:
                    congestion_level = "FLUID"

                road_types_detected = road_names_seen[:4]
                if matched_incidents:
                    live_cnt = sum(1 for x in matched_incidents if x.get("source_type") == "LIVE")
                    if live_cnt > 0:
                        ai_expl = f"Traverse {len(matched_segments)} axe(s) suivi(s) avec {live_cnt} incident(s) LIVE (+{live_incidents_delay:.0f} min)."
                    else:
                        ai_expl = f"Corridor via {len(matched_segments)} axe(s) suivi(s) ; {len(matched_incidents)} zone(s) de vigilance historique à proximité."
                elif heavy_count > 0:
                    ai_expl = f"Passe par {heavy_count} tronçon(s) ralenti(s) ; retard estimé +{total_delay:.1f} min (TTI corridor {ml_tti:.2f}x)."
                else:
                    ai_expl = f"Corridor fluide selon le modèle HistGradientBoosting (TTI {ml_tti:.2f}x) et {len(matched_segments)} axe(s) suivi(s)."

                processed_legs.append({
                    "strategy_label": "Plus rapide" if idx == 0 else f"Alternative {idx + 1}",
                    "summary": leg_summary,
                    "distance_km": dist_km,
                    "duration_min": total_dur,
                    "delay_min": total_delay,
                    "time_saved_min": 0.0,
                    "congestion_level": congestion_level,
                    "incidents_count": len(matched_incidents),
                    "road_types": road_types_detected,
                    "ai_explanation": ai_expl,
                    "polyline": polyline,
                    "steps": steps,
                })
            else:
                # Routage mondial / hors Casablanca : zéro fausse congestion inventée
                processed_legs.append({
                    "strategy_label": "Plus court" if idx == 0 else f"Alternative {idx + 1}",
                    "summary": leg_summary,
                    "distance_km": dist_km,
                    "duration_min": base_duration_min,
                    "delay_min": 0.0,
                    "time_saved_min": 0.0,
                    "congestion_level": "FLUID",
                    "incidents_count": 0,
                    "road_types": road_names_seen[:4],
                    "ai_explanation": f"Calculé sur réseau routier OpenStreetMap ({mode_clean}). Données de congestion locale non appliquées hors Casablanca.",
                    "polyline": polyline,
                    "steps": steps,
                })

        # Calcul des badges de stratégie & temps économisé entre alternatives
        if processed_legs:
            fastest_leg = min(processed_legs, key=lambda x: x["duration_min"])
            shortest_leg = min(processed_legs, key=lambda x: x["distance_km"])
            max_dur = max(x["duration_min"] for x in processed_legs)

            for leg in processed_legs:
                leg["time_saved_min"] = round(max(0.0, max_dur - leg["duration_min"]), 1)
                if use_traffic_aware:
                    if leg is fastest_leg and leg["incidents_count"] == 0:
                        leg["strategy_label"] = "Smart AI Trafic"
                    elif leg is shortest_leg and leg is not fastest_leg:
                        leg["strategy_label"] = "Plus court"
                    elif leg is fastest_leg:
                        leg["strategy_label"] = "Plus rapide"
                else:
                    if leg is shortest_leg:
                        leg["strategy_label"] = "Plus court"
                    elif leg is fastest_leg:
                        leg["strategy_label"] = "Plus rapide"

        # Tri selon préférence demandée
        if preference == "shortest":
            processed_legs.sort(key=lambda x: x["distance_km"])
        elif preference == "avoid_traffic" and use_traffic_aware:
            processed_legs.sort(key=lambda x: (x["incidents_count"], x["delay_min"], x["duration_min"]))
        else:
            processed_legs.sort(key=lambda x: x["duration_min"])

        return {
            "route_id": f"route_{int(time.time())}",
            "source_type": f"{routing_strategy} ({engine_used})",
            "in_casablanca": in_casablanca,
            "routing_strategy": routing_strategy,
            "travel_mode": mode_clean,
            "ml_corridor_insight": ml_insight,
            "routes": processed_legs,
        }

    def _format_instruction(self, m_type: str, modifier: Optional[str], road_name: str) -> str:
        road = f"sur {road_name}" if road_name and road_name != "Voie locale" else ""
        if m_type == "depart":
            return f"Prendre le départ {road}".strip()
        if m_type == "arrive":
            return "Vous êtes arrivé à destination."
        if m_type == "roundabout":
            return f"Au rond-point, continuer {road}".strip()

        dir_label = "tout droit"
        if modifier:
            if "slight left" in modifier:
                dir_label = "légèrement à gauche"
            elif "slight right" in modifier:
                dir_label = "légèrement à droite"
            elif "sharp left" in modifier:
                dir_label = "franchement à gauche"
            elif "sharp right" in modifier:
                dir_label = "franchement à droite"
            elif "left" in modifier:
                dir_label = "à gauche"
            elif "right" in modifier:
                dir_label = "à droite"
            elif "straight" in modifier:
                dir_label = "tout droit"
            elif "uturn" in modifier:
                dir_label = "demi-tour"

        if m_type == "turn":
            return f"Tourner {dir_label} {road}".strip()
        if m_type in ("on ramp", "merge"):
            return f"Rejoindre {road}".strip()
        if m_type == "off ramp":
            return f"Prendre la sortie {road}".strip()
        if m_type == "fork":
            return f"Serrer {dir_label} {road}".strip()
        return f"Continuer {dir_label} {road}".strip()

    async def _fetch_osrm_routes(
        self,
        points: List[Tuple[float, float]],
        mode: str
    ) -> Tuple[List[Dict[str, Any]], str]:
        """Interroge les moteurs OSRM réels dédiés au mode (voiture / piéton / vélo)."""
        coord_str = ";".join(f"{lon},{lat}" for lat, lon in points)
        params = {
            "overview": "full",
            "geometries": "geojson",
            "alternatives": "3" if len(points) == 2 else "false",
            "steps": "true",
        }

        if mode == "walking":
            endpoints = [(OSM_DE_FOOT_URL, "OSRM-OSM.de Foot")]
        elif mode == "cycling":
            endpoints = [(OSM_DE_BIKE_URL, "OSRM-OSM.de Bike")]
        else:
            endpoints = [
                (OSRM_PUBLIC_CAR_URL, "OSRM Car"),
                (OSM_DE_CAR_URL, "OSRM-OSM.de Car"),
            ]

        for base_url, label in endpoints:
            t0 = time.time()
            try:
                async with httpx.AsyncClient(timeout=7.0) as client:
                    resp = await client.get(f"{base_url}/{coord_str}", params=params, headers=self.headers)
                    if resp.status_code == 200:
                        data = resp.json()
                        if data.get("code") == "Ok" and data.get("routes"):
                            self.last_status = "ONLINE"
                            self.last_latency_ms = round((time.time() - t0) * 1000.0, 1)
                            return data.get("routes", []), label
            except Exception as e:
                logger.warning(f"Erreur OSRM ({label}): {e}")

        self.last_status = "UNAVAILABLE"
        return [], "NONE"


_routing_instance = None


def get_routing_service() -> RoutingService:
    global _routing_instance
    if _routing_instance is None:
        _routing_instance = RoutingService()
    return _routing_instance
