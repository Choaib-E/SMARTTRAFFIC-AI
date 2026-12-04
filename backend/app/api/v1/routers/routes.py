import json
import uuid
from pathlib import Path
from typing import List, Dict, Any, Optional
from fastapi import APIRouter, Depends, HTTPException, Response
from backend.app.core.paths import resolve_project_path
from backend.app.models.schemas import (
    RouteRequest, 
    RouteResponse, 
    FavoriteRouteCreate,
    EcoCalculationRequest,
    EcoCalculationResult,
    MultimodalRequest,
    MultimodalRouteResponse,
    MultimodalLeg
)
from backend.app.services.routing_service import get_routing_service, RoutingService
from backend.app.services.analytics_service import get_analytics_service
from backend.app.services.coverage_service import haversine_distance_km
from backend.app.api.deps import get_current_user
from backend.app.database.mongodb import get_database_dep

router = APIRouter(prefix="/routes", tags=["Planification d'Itinéraires & Éco-Mobilité"])

@router.post("/calculate", response_model=RouteResponse)
async def calculate_route(req: RouteRequest, service: RoutingService = Depends(get_routing_service)):
    """
    Calcule le meilleur itinéraire et les alternatives selon l'état actuel de circulation (mondial & Casablanca).
    """
    waypoints = [(w.lat, w.lon) for w in (req.waypoints or [])]
    res = await service.calculate_global_route(
        orig_lat=req.origin.lat,
        orig_lon=req.origin.lon,
        dest_lat=req.destination.lat,
        dest_lon=req.destination.lon,
        waypoints=waypoints,
        travel_mode=req.travel_mode or "driving",
        preference=req.preference or "fastest",
        routing_mode=req.routing_mode or "auto"
    )
    return RouteResponse(**res)

# ----------------- Éco-Routing & Empreinte Carbone -----------------
@router.post("/eco-calculate", response_model=EcoCalculationResult)
async def calculate_eco_footprint(req: EcoCalculationRequest):
    """
    Calcule précisément l'empreinte carbone (CO2), la consommation énergétique et les économies
    financières en MAD selon le mode de propulsion (Essence, Diesel, Hybride, Électrique).
    """
    dist = max(0.1, req.distance_km)
    v_type = req.vehicle_type.lower()
    
    # Facteurs d'émissions et consommations certifiés (Norme WLTP adaptée cycle urbain Casablanca)
    if v_type == "diesel":
        co2_g_km = 132.0
        cons_per_100 = 5.9  # Litres / 100km
        unit = "L"
        cost_per_unit_mad = 12.80  # Prix moyen gazole Maroc
    elif v_type == "hybrid":
        co2_g_km = 78.0
        cons_per_100 = 4.2  # Litres / 100km
        unit = "L"
        cost_per_unit_mad = 14.50  # Prix moyen sans-plomb Maroc
    elif v_type == "electric":
        co2_g_km = 24.0  # Empreinte cycle complet (mix énergétique ONEE Maroc)
        cons_per_100 = 16.5  # kWh / 100km
        unit = "kWh"
        cost_per_unit_mad = 1.60  # Coût moyen kWh recharge
    else:  # gasoline (par défaut)
        v_type = "gasoline"
        co2_g_km = 124.0
        cons_per_100 = 7.3  # Litres / 100km
        unit = "L"
        cost_per_unit_mad = 14.50

    total_co2_kg = round((dist * co2_g_km) / 1000.0, 3)
    estimated_consumption = round((dist * cons_per_100) / 100.0, 2)
    fuel_cost_mad = round(estimated_consumption * cost_per_unit_mad, 2)
    
    # Référence Essence
    ref_co2_kg = (dist * 124.0) / 1000.0
    savings_pct = 0.0
    if ref_co2_kg > 0 and v_type != "gasoline":
        savings_pct = round(((ref_co2_kg - total_co2_kg) / ref_co2_kg) * 100.0, 1)

    # Heures d'absorption nécessaires par un arbre urbain adulte (~22 kg CO2 / an = ~2.5 g / heure)
    tree_hours = round((total_co2_kg * 1000.0) / 2.51, 1)

    return EcoCalculationResult(
        vehicle_type=v_type,
        co2_grams_per_km=co2_g_km,
        total_co2_kg=total_co2_kg,
        estimated_consumption=estimated_consumption,
        consumption_unit=unit,
        fuel_cost_mad=fuel_cost_mad,
        savings_vs_gasoline_pct=savings_pct,
        tree_offset_hours=tree_hours
    )

# ----------------- Routage Multimodal Combiné (Voiture + Tramway + Marche) -----------------
# Principaux pôles d'échange et stations phares du Tramway de Casablanca
P_PLUS_R_HUBS = [
    {"name": "Pôle d'Échange Oasis (P+R & Tram T1)", "lat": 33.5539, "lon": -7.6338, "line": "T1"},
    {"name": "Gare Casa-Port & Tram T1", "lat": 33.6006, "lon": -7.6115, "line": "T1"},
    {"name": "Gare Casa-Voyageurs & Tram T1/T2", "lat": 33.5898, "lon": -7.5894, "line": "T1"},
    {"name": "Place des Nations Unies (Tram T1)", "lat": 33.5950, "lon": -7.6186, "line": "T1"},
    {"name": "Ain Diab Plage (Terminus T2)", "lat": 33.5900, "lon": -7.6850, "line": "T2"},
    {"name": "Sidi Moumen (Terminus T1)", "lat": 33.5780, "lon": -7.5220, "line": "T1"},
    {"name": "Boulevard Ghandi (Tram T2)", "lat": 33.5714, "lon": -7.6536, "line": "T2"}
]

@router.post("/multimodal", response_model=MultimodalRouteResponse)
async def calculate_multimodal_route(
    req: MultimodalRequest,
    service: RoutingService = Depends(get_routing_service)
):
    """
    Routage multimodal combiné pour Casablanca :
    1. Trajet en voiture jusqu'au parking relais / station Tramway ou Busway
    2. Ligne Casatramway (T1-T4) ou Casabusway (BW1-BW2)
    3. Marche à pied finale jusqu'à la destination exacte + comparatif multi-critères & PMR
    """
    analytics = get_analytics_service()
    transit_net = await analytics.get_transit_network()
    gtfs_stations = transit_net.get("stations", [])

    # Identifier la station GTFS la plus proche de l'origine et de la destination
    pref = (req.preferred_transit or "all").lower()
    filtered_stations = []
    for st in gtfs_stations:
        st_lines = st.get("lines") or []
        if pref == "tramway" and st_lines and not any(l.startswith("T") for l in st_lines):
            continue
        if pref == "busway" and st_lines and not any(l.startswith("BW") for l in st_lines):
            continue
        filtered_stations.append(st)
    station_pool = filtered_stations or gtfs_stations

    # Trouver le hub / station P+R le plus proche de l'origine
    best_hub = min(
        P_PLUS_R_HUBS,
        key=lambda h: haversine_distance_km(req.origin.lat, req.origin.lon, h["lat"], h["lon"])
    )
    if station_pool:
        nearest_orig_st = min(
            station_pool,
            key=lambda s: haversine_distance_km(req.origin.lat, req.origin.lon, s["stop_lat"], s["stop_lon"])
        )
        nearest_dest_st = min(
            station_pool,
            key=lambda s: haversine_distance_km(req.destination.lat, req.destination.lon, s["stop_lat"], s["stop_lon"])
        )
    else:
        nearest_orig_st = None
        nearest_dest_st = None

    chosen_line = (
        (nearest_orig_st.get("lines") or [best_hub["line"]])[0]
        if nearest_orig_st
        else best_hub["line"]
    )
    orig_stop_name = nearest_orig_st["stop_name"] if nearest_orig_st else best_hub["name"]
    dest_hub = min(
        P_PLUS_R_HUBS,
        key=lambda h: haversine_distance_km(req.destination.lat, req.destination.lon, h["lat"], h["lon"])
    )
    dest_stop_name = nearest_dest_st["stop_name"] if nearest_dest_st else dest_hub["name"]
    dest_lat = nearest_dest_st["stop_lat"] if nearest_dest_st else dest_hub["lat"]
    dest_lon = nearest_dest_st["stop_lon"] if nearest_dest_st else dest_hub["lon"]

    # 1. Étape Voiture jusqu'au hub P+R
    car_res = await service.calculate_global_route(
        orig_lat=req.origin.lat,
        orig_lon=req.origin.lon,
        dest_lat=best_hub["lat"],
        dest_lon=best_hub["lon"],
        travel_mode="driving"
    )
    car_leg_data = car_res["routes"][0] if car_res.get("routes") else None
    car_dist = car_leg_data["distance_km"] if car_leg_data else 3.5
    car_time = car_leg_data["duration_min"] if car_leg_data else 10.0
    car_poly = car_leg_data["polyline"] if car_leg_data else [[req.origin.lat, req.origin.lon], [best_hub["lat"], best_hub["lon"]]]

    # 2. Étape Transport Collectif (Tramway / Busway) avec attente théorique GTFS
    line_obj = next((l for l in transit_net.get("lines", []) if l.get("route_id") == chosen_line), None)
    headway_min = (line_obj or {}).get("headway_info", {}).get("min_headway_min", 6.0) if line_obj else 6.0
    waiting_time_min = round(headway_min / 2.0, 1)

    tram_dist = round(haversine_distance_km(best_hub["lat"], best_hub["lon"], dest_lat, dest_lon), 1)
    tram_time = round((tram_dist / 19.0) * 60.0 + waiting_time_min, 1) if tram_dist > 0.3 else round(4.0 + waiting_time_min, 1)
    tram_poly = [
        [best_hub["lat"], best_hub["lon"]],
        [(best_hub["lat"] + dest_lat) / 2, (best_hub["lon"] + dest_lon) / 2],
        [dest_lat, dest_lon]
    ]

    # 3. Étape Marche finale
    walk_dist = round(haversine_distance_km(dest_lat, dest_lon, req.destination.lat, req.destination.lon), 2)
    walk_time = round((walk_dist / 4.5) * 60.0, 1)
    walk_poly = [[dest_lat, dest_lon], [req.destination.lat, req.destination.lon]]

    total_time = round(car_time + tram_time + walk_time, 1)
    total_dist = round(car_dist + tram_dist + walk_dist, 1)

    # Coût : 8 MAD ticket Tramway/Busway Casa Transports + carburant tronçon voiture
    fuel_cost = round((car_dist * 0.07) * 14.5, 1)
    total_cost = round(fuel_cost + 8.0, 1)
    co2_kg = round(((car_dist * 120.0) + (tram_dist * 12.0)) / 1000.0, 2)

    # Vérification accessibilité PMR depuis le fichier OSM local
    pmr_accessible = False
    acc_path = resolve_project_path("dataset/processed/casablanca_accessibility.json")
    if acc_path.exists():
        try:
            with open(acc_path, "r", encoding="utf-8") as af:
                acc_pts = json.load(af).get("points", [])
                pmr_accessible = any(
                    haversine_distance_km(dest_lat, dest_lon, p["lat"], p["lon"]) <= 0.6 and p.get("wheelchair") == "yes"
                    for p in acc_pts
                )
        except Exception:
            pmr_accessible = False

    # Comparatif multi-critères Voiture / Vélo / Marche / P+R + TC
    direct_km = max(0.5, round(haversine_distance_km(req.origin.lat, req.origin.lon, req.destination.lat, req.destination.lon), 1))
    solo_car_min = round((direct_km / 24.0) * 60.0 + 5.0, 1)
    solo_car_cost = round((direct_km * 0.075) * 14.5, 1)
    solo_car_co2 = round((direct_km * 124.0) / 1000.0, 2)
    bike_min = round((direct_km / 15.0) * 60.0, 1)
    walk_only_min = round((direct_km / 4.5) * 60.0, 1)

    transfers_count = 1 if chosen_line == best_hub["line"] else 2
    stations_used = list(dict.fromkeys([best_hub["name"], orig_stop_name, dest_stop_name]))

    mode_comparison = [
        {
            "option": f"P+R + {chosen_line} + Marche",
            "duration_min": total_time,
            "cost_mad": total_cost,
            "co2_kg": co2_kg,
            "transfers": transfers_count,
            "pmr": pmr_accessible,
            "badge": "ÉQUILIBRÉ"
        },
        {
            "option": "Voiture seule",
            "duration_min": solo_car_min,
            "cost_mad": solo_car_cost,
            "co2_kg": solo_car_co2,
            "transfers": 0,
            "pmr": True,
            "badge": "0 CORRESPONDANCE"
        },
        {
            "option": "Vélo urbain",
            "duration_min": bike_min,
            "cost_mad": 0.0,
            "co2_kg": 0.0,
            "transfers": 0,
            "pmr": False,
            "badge": "0 CO₂ · 0 MAD"
        },
        {
            "option": "Marche à pied",
            "duration_min": walk_only_min,
            "cost_mad": 0.0,
            "co2_kg": 0.0,
            "transfers": 0,
            "pmr": True,
            "badge": "GRATUIT"
        }
    ]

    legs = [
        MultimodalLeg(
            mode="DRIVING",
            transit_line=None,
            from_name=req.origin.address or "Point de départ",
            to_name=best_hub["name"],
            duration_min=car_time,
            distance_km=car_dist,
            cost_mad=fuel_cost,
            instructions=[f"Conduire jusqu'à {best_hub['name']} et stationner au Parking Relais P+R."],
            polyline=car_poly
        ),
        MultimodalLeg(
            mode="TRANSIT",
            transit_line=chosen_line,
            from_name=best_hub["name"],
            to_name=dest_stop_name,
            duration_min=tram_time,
            distance_km=tram_dist,
            cost_mad=8.0,
            instructions=[f"Emprunter {chosen_line} (attente théorique ~{waiting_time_min} min), descendre à {dest_stop_name}."],
            polyline=tram_poly
        ),
        MultimodalLeg(
            mode="WALKING",
            transit_line=None,
            from_name=dest_stop_name,
            to_name=req.destination.address or "Destination finale",
            duration_min=walk_time,
            distance_km=walk_dist,
            cost_mad=0.0,
            instructions=[f"Marcher {Math_round_meters(walk_dist)}m jusqu'à votre destination."],
            polyline=walk_poly
        )
    ]

    return MultimodalRouteResponse(
        route_id=f"multi-{uuid.uuid4().hex[:8]}",
        total_duration_min=total_time,
        total_distance_km=total_dist,
        total_cost_mad=total_cost,
        co2_emissions_kg=co2_kg,
        legs=legs,
        savings_vs_solo_car_min=round(max(0.0, solo_car_min - total_time), 1),
        summary=f"Voiture ({car_dist} km) + {chosen_line} ({tram_dist} km) + Marche ({int(walk_dist*1000)}m)",
        walking_time_min=walk_time,
        waiting_time_min=waiting_time_min,
        transfers_count=transfers_count,
        stations_used=stations_used,
        pmr_accessible=pmr_accessible,
        recommended_criterion=req.criterion or "fastest",
        mode_comparison=mode_comparison
    )

def Math_round_meters(km: float) -> int:
    return int(round(km * 1000))

# ----------------- Export GPX & KML -----------------
class ExportRouteRequest(RouteRequest):
    route_name: Optional[str] = "Itinéraire SmartTraffic AI"
    polyline: Optional[List[List[float]]] = None
    distance_km: Optional[float] = None
    duration_min: Optional[float] = None

async def _resolve_export_route(req: ExportRouteRequest, service: RoutingService) -> Dict[str, Any]:
    if req.polyline and len(req.polyline) >= 2:
        return {
            "polyline": req.polyline,
            "distance_km": req.distance_km or 0.0,
            "duration_min": req.duration_min or 0.0
        }
    res = await service.calculate_global_route(
        orig_lat=req.origin.lat,
        orig_lon=req.origin.lon,
        dest_lat=req.destination.lat,
        dest_lon=req.destination.lon,
        travel_mode=req.travel_mode or "driving"
    )
    route = res["routes"][0] if res.get("routes") else None
    if not route:
        raise HTTPException(status_code=400, detail="Impossible de calculer le tracé à exporter.")
    return route

@router.post("/export/gpx")
async def export_route_gpx(req: ExportRouteRequest, service: RoutingService = Depends(get_routing_service)):
    """Exporte l'itinéraire calculé au format standard GPX pour GPS de bord et applications mobiles."""
    route = await _resolve_export_route(req, service)
    points_xml = "\n".join(
        f'      <trkpt lat="{pt[0]}" lon="{pt[1]}"></trkpt>' for pt in route["polyline"]
    )
    gpx_content = f"""<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="SmartTraffic AI - Casablanca" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>{req.route_name}</name>
    <desc>Distance: {route['distance_km']} km, Durée estimée: {route['duration_min']} min</desc>
  </metadata>
  <trk>
    <name>{req.route_name}</name>
    <trkseg>
{points_xml}
    </trkseg>
  </trk>
</gpx>"""
    return Response(content=gpx_content, media_type="application/gpx+xml", headers={
        "Content-Disposition": f'attachment; filename="smarttraffic_route_{uuid.uuid4().hex[:6]}.gpx"'
    })

@router.post("/export/kml")
async def export_route_kml(req: ExportRouteRequest, service: RoutingService = Depends(get_routing_service)):
    """Exporte l'itinéraire calculé au format KML pour Google Earth et logiciels SIG."""
    route = await _resolve_export_route(req, service)
    coords_kml = " ".join(f"{pt[1]},{pt[0]},0" for pt in route["polyline"])
    kml_content = f"""<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>{req.route_name}</name>
    <description>Distance: {route['distance_km']} km, Durée: {route['duration_min']} min</description>
    <Placemark>
      <name>{req.route_name}</name>
      <LineString>
        <tessellate>1</tessellate>
        <coordinates>
          {coords_kml}
        </coordinates>
      </LineString>
    </Placemark>
  </Document>
</kml>"""
    return Response(content=kml_content, media_type="application/vnd.google-earth.kml+xml", headers={
        "Content-Disposition": f'attachment; filename="smarttraffic_route_{uuid.uuid4().hex[:6]}.kml"'
    })

# ----------------- Favoris -----------------
@router.post("/favorites")
async def add_favorite_route(fav: FavoriteRouteCreate, current_user: dict = Depends(get_current_user), db = Depends(get_database_dep)):
    """Enregistre un itinéraire favori pour l'utilisateur connecté."""
    if db is not None:
        doc = {
            "user_id": str(current_user["_id"]),
            "label": fav.label,
            "origin": fav.origin.model_dump(),
            "destination": fav.destination.model_dump()
        }
        res = await db["user_favorites"].insert_one(doc)
        return {"id": str(res.inserted_id), "status": "SAVED"}
    return {"status": "MOCK_SAVED"}

@router.get("/favorites")
async def get_favorite_routes(current_user: dict = Depends(get_current_user), db = Depends(get_database_dep)):
    """Récupère les itinéraires favoris de l'utilisateur connecté."""
    if db is not None:
        cursor = db["user_favorites"].find({"user_id": str(current_user["_id"])}, {"_id": 0})
        return await cursor.to_list(length=50)
    return []
