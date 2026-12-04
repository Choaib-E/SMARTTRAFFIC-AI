import json
import time
import logging
import httpx
import pandas as pd
from pathlib import Path
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
from typing import List, Dict, Any, Optional
from backend.app.core.config import settings
from backend.app.core.paths import resolve_project_path

logger = logging.getLogger("smarttraffic.tomtom")

ARTERIALS_JSON_PATH = resolve_project_path("dataset/processed/casablanca_arterials.json")
BAROMETER_PARQUET_PATH = resolve_project_path("dataset/analytics/city_hourly_barometer.parquet")

# Réseau artériel et autoroutier majeur de Casablanca (coordonnées de repli si JSON non généré)
DEFAULT_CASABLANCA_SEGMENTS = [
    {"segment_id": "seg_zerktouni_01", "road_name": "Boulevard Zerktouni", "road_type": "primary", "coordinates": [[33.5852, -7.6321], [33.5880, -7.6250], [33.5901, -7.6189]], "free_flow_speed": 50.0, "length_m": 1600},
    {"segment_id": "seg_anfa_01", "road_name": "Boulevard d'Anfa", "road_type": "primary", "coordinates": [[33.5890, -7.6350], [33.5925, -7.6270], [33.5960, -7.6200]], "free_flow_speed": 45.0, "length_m": 1800},
    {"segment_id": "seg_mohammed5_01", "road_name": "Boulevard Mohammed V", "road_type": "primary", "coordinates": [[33.5950, -7.6140], [33.5930, -7.6050], [33.5910, -7.5950], [33.5906, -7.5923]], "free_flow_speed": 40.0, "length_m": 2400},
    {"segment_id": "seg_hassan2_01", "road_name": "Boulevard Hassan II", "road_type": "primary", "coordinates": [[33.5870, -7.6210], [33.5830, -7.6250], [33.5780, -7.6300]], "free_flow_speed": 50.0, "length_m": 1500},
    {"segment_id": "seg_abdelmoumen_01", "road_name": "Boulevard Abdelmoumen", "road_type": "primary", "coordinates": [[33.5800, -7.6220], [33.5720, -7.6260], [33.5650, -7.6300]], "free_flow_speed": 45.0, "length_m": 2200},
    {"segment_id": "seg_eljadida_01", "road_name": "Route d'El Jadida", "road_type": "trunk", "coordinates": [[33.5600, -7.6400], [33.5480, -7.6550], [33.5350, -7.6700]], "free_flow_speed": 60.0, "length_m": 3500},
    {"segment_id": "seg_corniche_01", "road_name": "Boulevard de la Corniche (Ain Diab)", "road_type": "secondary", "coordinates": [[33.5950, -7.6500], [33.5920, -7.6700], [33.5870, -7.6850], [33.5780, -7.7050]], "free_flow_speed": 50.0, "length_m": 4800},
    {"segment_id": "seg_a3_autoroute_01", "road_name": "Autoroute Urbaine A3 (Ain Sebaa - Sidi Moumen)", "road_type": "motorway", "coordinates": [[33.6060, -7.5380], [33.5900, -7.5500], [33.5800, -7.5300], [33.5700, -7.5100]], "free_flow_speed": 80.0, "length_m": 5200},
    {"segment_id": "seg_alqods_01", "road_name": "Boulevard Al Qods (Ain Chock)", "road_type": "primary", "coordinates": [[33.5500, -7.6000], [33.5450, -7.5850], [33.5400, -7.5700], [33.5300, -7.6050]], "free_flow_speed": 50.0, "length_m": 3800},
    {"segment_id": "seg_sidi_abderrahmane_01", "road_name": "Boulevard Sidi Abderrahmane", "road_type": "primary", "coordinates": [[33.5650, -7.6550], [33.5750, -7.6650], [33.5850, -7.6800]], "free_flow_speed": 50.0, "length_m": 2900},
    {"segment_id": "seg_moulay_youssef_01", "road_name": "Boulevard Moulay Youssef", "road_type": "primary", "coordinates": [[33.5920, -7.6250], [33.5990, -7.6320], [33.6050, -7.6330]], "free_flow_speed": 45.0, "length_m": 1700},
    {"segment_id": "seg_panoramique_01", "road_name": "Boulevard Panoramique (Californie)", "road_type": "secondary", "coordinates": [[33.5350, -7.6200], [33.5280, -7.6280], [33.5180, -7.6350]], "free_flow_speed": 55.0, "length_m": 2400},
    {"segment_id": "seg_chefchaouni_01", "road_name": "Boulevard Chefchaouni (Zone Ind. Ain Sebaa)", "road_type": "primary", "coordinates": [[33.6000, -7.5300], [33.6100, -7.5150], [33.6200, -7.5000]], "free_flow_speed": 50.0, "length_m": 3100},
    {"segment_id": "seg_2mars_01", "road_name": "Boulevard 2 Mars", "road_type": "primary", "coordinates": [[33.5780, -7.6150], [33.5650, -7.6100], [33.5500, -7.6050]], "free_flow_speed": 45.0, "length_m": 3400},
    {"segment_id": "seg_rocade_sud_01", "road_name": "Rocade Sud (Lissasfa - Sidi Maarouf)", "road_type": "motorway", "coordinates": [[33.5200, -7.6700], [33.5100, -7.6500], [33.5050, -7.6300], [33.5150, -7.6000]], "free_flow_speed": 70.0, "length_m": 5800},
]


def load_casablanca_segments() -> List[Dict[str, Any]]:
    if ARTERIALS_JSON_PATH.exists():
        try:
            with open(ARTERIALS_JSON_PATH, "r", encoding="utf-8") as f:
                data = json.load(f)
                if isinstance(data, list) and len(data) > 0:
                    return data
        except Exception as e:
            logger.warning(f"Erreur lecture {ARTERIALS_JSON_PATH}: {e}")
    return DEFAULT_CASABLANCA_SEGMENTS


CASABLANCA_MAJOR_SEGMENTS = load_casablanca_segments()


def _is_valid_api_key(key: Optional[str]) -> bool:
    if not key:
        return False
    clean = key.strip()
    if len(clean) < 16:
        return False
    placeholders = ("YOUR_", "CHANGE_ME", "EXAMPLE", "PLACEHOLDER", "TOMTOM_API_KEY")
    return not any(p in clean.upper() for p in placeholders)


class TomTomClient:
    def __init__(self):
        self.api_key = settings.TOMTOM_API_KEY
        self.cache: Dict[str, Any] = {}
        self.cache_ttl_seconds = 60
        self._barometer_by_hour: Optional[Dict[int, Dict[str, float]]] = None
        self.last_live_error: Optional[str] = None
        self.last_updated_iso: Optional[str] = None

    @property
    def has_valid_key(self) -> bool:
        return _is_valid_api_key(self.api_key)

    def _get_hourly_historical_profile(self, hour: int) -> Dict[str, float]:
        if self._barometer_by_hour is None:
            self._barometer_by_hour = {}
            if BAROMETER_PARQUET_PATH.exists():
                try:
                    df = pd.read_parquet(BAROMETER_PARQUET_PATH)
                    for _, row in df.iterrows():
                        h = int(row["hour"])
                        self._barometer_by_hour[h] = {
                            "avg_speed": float(row["city_avg_speed_kmh"]),
                            "avg_tti": float(row["city_avg_tti"]),
                            "congestion_ratio": float(row["congestion_ratio"]),
                        }
                except Exception as e:
                    logger.warning(f"Erreur lecture baromètre horaire Parquet: {e}")

        if hour in self._barometer_by_hour:
            return self._barometer_by_hour[hour]
        is_peak = (8 <= hour <= 10) or (17 <= hour <= 20)
        return {
            "avg_speed": 26.0 if is_peak else 39.0,
            "avg_tti": 1.55 if is_peak else 1.12,
            "congestion_ratio": 0.45 if is_peak else 0.14,
        }

    def _get_from_cache(self, key: str) -> Optional[Any]:
        if key in self.cache:
            entry = self.cache[key]
            if time.time() - entry["timestamp"] < self.cache_ttl_seconds:
                return entry["data"]
        return None

    def _set_cache(self, key: str, data: Any):
        self.cache[key] = {
            "timestamp": time.time(),
            "data": data,
        }

    async def get_traffic_flow(self) -> Dict[str, Any]:
        """
        Récupère les conditions de trafic sur les 15 axes majeurs de Casablanca.
        Utilise l'API TomTom Live si une clé valide est configurée, sinon bascule
        explicitement sur le profil historique calibré Waze 73 920 obs (`HISTORICAL`).
        """
        cache_key = "traffic_flow_all"
        cached = self._get_from_cache(cache_key)
        if cached:
            return cached

        segments_catalog = load_casablanca_segments()
        try:
            now_casa = datetime.now(ZoneInfo("Africa/Casablanca"))
        except Exception:
            now_casa = datetime.now(timezone.utc)
        now_hour = now_casa.hour
        hist_profile = self._get_hourly_historical_profile(now_hour)
        # Normalisation réaliste basée sur la vitesse horaire Waze relative au flux libre nocturne (~28.3 km/h)
        max_night_speed = 28.3
        relative_hist_ratio = min(1.0, max(0.75, hist_profile["avg_speed"] / max_night_speed))
        # Modulation horaire urbaine de Casablanca (pointes 8h-10h, 12h-14h, 17h-20h)
        if (8 <= now_hour <= 9) or (17 <= now_hour <= 19):
            period_factor = 0.68
        elif (10 <= now_hour <= 16) or (20 <= now_hour <= 21):
            period_factor = 0.80
        else:
            period_factor = 0.94
        speed_factor = min(0.96, relative_hist_ratio * period_factor)

        segments = []
        can_call_live = self.has_valid_key
        live_success_count = 0
        self.last_live_error = None if can_call_live else "TOMTOM_API_KEY non configurée (mode historique Waze actif)"

        async with httpx.AsyncClient(timeout=6.0) as client:
            for idx, seg in enumerate(segments_catalog):
                mid_point = seg["coordinates"][len(seg["coordinates"]) // 2]
                lat, lon = mid_point[0], mid_point[1]

                free_speed = float(seg["free_flow_speed"])
                speed = free_speed
                confidence = 0.85
                seg_source = "HISTORICAL"

                if can_call_live:
                    try:
                        url = f"https://api.tomtom.com/traffic/services/4/flowSegmentData/relative0/10/json?point={lat},{lon}&key={self.api_key}"
                        resp = await client.get(url)
                        if resp.status_code == 200:
                            data = resp.json().get("flowSegmentData", {})
                            speed = float(data.get("currentSpeed", free_speed))
                            free_speed = float(data.get("freeFlowSpeed", free_speed))
                            confidence = float(data.get("confidence", 0.90))
                            seg_source = "LIVE"
                            live_success_count += 1
                        else:
                            self.last_live_error = f"TomTom HTTP {resp.status_code}"
                            can_call_live = False
                    except Exception as e:
                        self.last_live_error = str(e)
                        can_call_live = False

                if seg_source != "LIVE":
                    # Calibrage historique déterministe selon l'heure et la typologie d'artère
                    road_factor = 1.0
                    if seg.get("road_type") == "motorway":
                        road_factor = 1.08
                    elif "Zerktouni" in seg["road_name"] or "Mohammed V" in seg["road_name"] or "El Jadida" in seg["road_name"]:
                        road_factor = 0.86
                    elif "Anfa" in seg["road_name"] or "Abdelmoumen" in seg["road_name"]:
                        road_factor = 0.92
                    # Légère variation spatiale déterministe par index
                    spatial_adj = 0.96 + (idx % 5) * 0.02
                    speed = round(max(10.0, min(free_speed, free_speed * speed_factor * road_factor * spatial_adj)), 1)
                    confidence = 0.78

                ratio = round(max(0.0, 1.0 - (speed / free_speed)), 3) if free_speed > 0 else 0.0

                if ratio < 0.15:
                    level = "FLUID"
                elif ratio < 0.40:
                    level = "MODERATE"
                elif ratio < 0.65:
                    level = "HEAVY"
                else:
                    level = "CRITICAL"

                length_m = float(seg.get("length_m", 2000))
                travel_time_sec = int(length_m / (max(5.0, speed) * (1000.0 / 3600.0)))
                free_time_sec = int(length_m / (max(5.0, free_speed) * (1000.0 / 3600.0)))

                segments.append({
                    "segment_id": seg["segment_id"],
                    "road_name": seg["road_name"],
                    "road_type": seg.get("road_type", "primary"),
                    "coordinates": seg["coordinates"],
                    "current_speed_kmh": round(speed, 1),
                    "free_flow_speed_kmh": round(free_speed, 1),
                    "current_travel_time_sec": travel_time_sec,
                    "free_flow_travel_time_sec": free_time_sec,
                    "congestion_ratio": ratio,
                    "congestion_level": level,
                    "confidence": confidence,
                    "road_closure": False,
                    "source_type": seg_source,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                })

        overall_source = "LIVE" if live_success_count == len(segments) else ("MIXED" if live_success_count > 0 else "HISTORICAL")
        avg_speed = round(sum(s["current_speed_kmh"] for s in segments) / max(1, len(segments)), 1)
        avg_ratio = round(sum(s["congestion_ratio"] for s in segments) / max(1, len(segments)), 3)
        self.last_updated_iso = datetime.now(timezone.utc).isoformat()

        result = {
            "total_segments": len(segments),
            "average_speed_kmh": avg_speed,
            "overall_congestion_ratio": avg_ratio,
            "source_type": overall_source if overall_source in ("LIVE", "HISTORICAL", "DEMO") else "HISTORICAL",
            "segments": segments,
        }

        self._set_cache(cache_key, result)
        return result

    async def get_traffic_incidents(self) -> List[Dict[str, Any]]:
        """
        Récupère les incidents sur Casablanca via TomTom Incidents v5 si clé valide,
        sinon renvoie des scénarios de référence clairement étiquetés `SIMULATED`.
        """
        cache_key = "traffic_incidents_all"
        cached = self._get_from_cache(cache_key)
        if cached:
            return cached

        if self.has_valid_key:
            try:
                url = "https://api.tomtom.com/traffic/services/5/incidentDetails"
                params = {
                    "bbox": "-7.78,33.40,-7.35,33.72",
                    "fields": "{incidents{type,geometry{type,coordinates},properties{id,iconCategory,magnitudeOfDelay,events{description},from,to,delay,length,startTime,endTime}}}",
                    "language": "fr-FR",
                    "key": self.api_key,
                }
                async with httpx.AsyncClient(timeout=6.0) as client:
                    resp = await client.get(url, params=params)
                    if resp.status_code == 200:
                        raw_incidents = resp.json().get("incidents", [])
                        parsed = []
                        for inc in raw_incidents[:30]:
                            props = inc.get("properties", {})
                            geom = inc.get("geometry", {})
                            raw_coords = geom.get("coordinates", [])
                            if geom.get("type") == "Point" and len(raw_coords) == 2:
                                coords = [[raw_coords[1], raw_coords[0]]]
                            elif geom.get("type") == "LineString" and raw_coords:
                                coords = [[pt[1], pt[0]] for pt in raw_coords]
                            else:
                                continue
                            events = props.get("events", [])
                            desc = events[0].get("description") if events else "Perturbation routière signalée"
                            parsed.append({
                                "incident_id": str(props.get("id", f"tt_{len(parsed)}")),
                                "icon_category": int(props.get("iconCategory", 1)),
                                "magnitude": int(props.get("magnitudeOfDelay", 2)),
                                "description": desc,
                                "road_name": props.get("from") or props.get("to") or "Axe Casablanca",
                                "delay_seconds": int(props.get("delay") or 0),
                                "length_meters": int(props.get("length") or 150),
                                "coordinates": coords,
                                "start_time": props.get("startTime") or datetime.now(timezone.utc).isoformat(),
                                "end_time": props.get("endTime"),
                                "source_type": "LIVE",
                            })
                        self._set_cache(cache_key, parsed)
                        return parsed
            except Exception as e:
                logger.warning(f"TomTom Incidents v5 error: {e}")

        now_iso = datetime.now(timezone.utc).isoformat()
        incidents = [
            {
                "incident_id": "sim_inc_casa_001",
                "icon_category": 6,
                "magnitude": 2,
                "description": "[Scénario de référence] Travaux d'aménagement urbain (données live TomTom non activées)",
                "road_name": "Boulevard Zerktouni (Croisement Roudani)",
                "delay_seconds": 720,
                "length_meters": 450,
                "coordinates": [[33.5865, -7.6280]],
                "start_time": now_iso,
                "source_type": "DEMO",
            },
            {
                "incident_id": "sim_inc_casa_002",
                "icon_category": 1,
                "magnitude": 3,
                "description": "[Scénario de référence] Ralentissement carrefour Technopark (données live TomTom non activées)",
                "road_name": "Route d'El Jadida (Nœud Technopark)",
                "delay_seconds": 960,
                "length_meters": 1200,
                "coordinates": [[33.5480, -7.6550]],
                "start_time": now_iso,
                "source_type": "DEMO",
            },
            {
                "incident_id": "sim_inc_casa_003",
                "icon_category": 8,
                "magnitude": 2,
                "description": "[Scénario de référence] Neutralisation voie droite échangeur Sidi Maarouf (données live non activées)",
                "road_name": "Autoroute Urbaine A3 (Échangeur Sidi Maarouf)",
                "delay_seconds": 600,
                "length_meters": 800,
                "coordinates": [[33.5350, -7.6350]],
                "start_time": now_iso,
                "source_type": "DEMO",
            },
        ]

        self._set_cache(cache_key, incidents)
        return incidents


_client_instance = None


def get_tomtom_client() -> TomTomClient:
    global _client_instance
    if _client_instance is None:
        _client_instance = TomTomClient()
    return _client_instance
