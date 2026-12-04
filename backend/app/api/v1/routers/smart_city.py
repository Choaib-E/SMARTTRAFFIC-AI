import json
import sqlite3
from pathlib import Path
from typing import Dict, Any, List, Optional
import pandas as pd
from fastapi import APIRouter, Depends, HTTPException, Query, Request

from data_engineering.dataset_manager import verify_and_build_catalog, selective_download_dataset
from data_engineering.data_quality import run_data_quality_suite
from bigdata.kafka.kafka_streaming import get_kafka_pipeline
from machine_learning.risk.accident_risk import compute_road_risk_index
from machine_learning.vision.traffic_cv_analyzer import get_computer_vision_capability
from backend.app.api.deps import get_current_admin, get_current_user, oauth2_scheme
from backend.app.core.paths import resolve_project_path
from backend.app.database.postgis import get_postgis_service
from backend.app.services.air_quality_service import get_air_quality_service
from backend.app.services.tomtom_client import get_tomtom_client
from backend.app.services.weather_service import get_weather_service
from backend.app.services.citizen_reports_service import get_citizen_reports_service
from backend.app.services.routing_service import get_routing_service
from backend.app.services.analytics_service import get_analytics_service
from backend.app.services.assistant_service import get_mobility_assistant_service
from pydantic import BaseModel

router = APIRouter(prefix="/smart-city", tags=["Smart City, Data Engineering & MLOps"])

CATALOG_JSON = resolve_project_path("dataset/datasets_catalog.json")
QUALITY_JSON = resolve_project_path("dataset/analytics/data_quality_report.json")
SHAP_JSON = resolve_project_path("machine_learning/models/shap_global_summary.json")
GNN_JSON = resolve_project_path("machine_learning/models/gnn_benchmark.json")
PARKINGS_JSON = resolve_project_path("dataset/processed/casablanca_parkings.json")
ACCESS_JSON = resolve_project_path("dataset/processed/casablanca_accessibility.json")
ROAD_GRAPH_JSON = resolve_project_path("dataset/processed/casablanca_road_graph.json")
MLFLOW_DB = resolve_project_path("machine_learning/mlflow.db")
TRAFFIC_PARQUET = resolve_project_path("dataset/processed/traffic")


# ----------------- 1. Data Management & Quality -----------------
@router.get("/data-catalog")
async def get_data_catalog():
    """Catalogue gouverné des datasets (Waze, OSM, NARSA, Météo, GTFS, Benchmarks opt-in)."""
    if not CATALOG_JSON.exists():
        return verify_and_build_catalog(compute_hashes=False)
    with open(CATALOG_JSON, "r", encoding="utf-8") as f:
        return json.load(f)


@router.post("/data-verify")
async def verify_data_catalog(current_admin: dict = Depends(get_current_admin)):
    """Recalcule les checksums SHA-256, tailles et statuts de validation (ADMIN requis)."""
    return verify_and_build_catalog(compute_hashes=True)


@router.post("/data-download/{dataset_id}")
async def trigger_selective_download(
    dataset_id: str,
    current_admin: dict = Depends(get_current_admin),
):
    """Téléchargement sélectif sécurisé d'un dataset avec contrôle disque et hash (ADMIN requis)."""
    try:
        return await selective_download_dataset(dataset_id)
    except KeyError as ke:
        raise HTTPException(status_code=404, detail=str(ke))
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/data-quality")
async def get_data_quality_report(
    request: Request,
    refresh: bool = False,
    token: Optional[str] = Depends(oauth2_scheme),
):
    """Rapport déclaratif de qualité des données (recalcul live réservé ADMIN)."""
    if refresh:
        admin_override = request.app.dependency_overrides.get(get_current_admin)
        if admin_override is not None:
            admin_override()
        else:
            user = await get_current_user(token)
            await get_current_admin(user)
    if refresh or not QUALITY_JSON.exists():
        return run_data_quality_suite()
    with open(QUALITY_JSON, "r", encoding="utf-8") as f:
        return json.load(f)


# ----------------- 2. Explainable AI (SHAP), GNN & MLflow -----------------
@router.get("/shap-summary")
async def get_shap_summary():
    """Importances globales SHAP calculées par TreeExplainer sur le modèle champion."""
    if not SHAP_JSON.exists():
        return {"status": "NOT_COMPUTED", "top_features": []}
    with open(SHAP_JSON, "r", encoding="utf-8") as f:
        return json.load(f)


@router.get("/gnn-benchmark")
async def get_gnn_benchmark():
    """Benchmark réel Spatial-GCN-MLP sur le graphe de Casablanca vs HistGradientBoosting."""
    if not GNN_JSON.exists():
        return {"status": "NOT_COMPUTED"}
    with open(GNN_JSON, "r", encoding="utf-8") as f:
        return json.load(f)


@router.get("/mlflow-experiments")
async def get_mlflow_experiments():
    """Liste des expériences et runs réellement enregistrés dans MLflow SQLite."""
    if not MLFLOW_DB.exists():
        return {"tracking_uri": "sqlite:///machine_learning/mlflow.db", "runs": []}
    try:
        conn = sqlite3.connect(str(MLFLOW_DB))
        conn.row_factory = sqlite3.Row
        cur = conn.cursor()
        cur.execute("""
            SELECT r.run_uuid, r.name, r.status, r.start_time, e.name as experiment_name
            FROM runs r
            LEFT JOIN experiments e ON r.experiment_id = e.experiment_id
            ORDER BY r.start_time DESC LIMIT 20
        """)
        runs = []
        for row in cur.fetchall():
            rid = row["run_uuid"]
            cur.execute("SELECT key, value FROM metrics WHERE run_uuid = ?", (rid,))
            metrics = {m["key"]: round(float(m["value"]), 4) for m in cur.fetchall()}
            cur.execute("SELECT key, value FROM params WHERE run_uuid = ?", (rid,))
            params = {p["key"]: p["value"] for p in cur.fetchall()}
            runs.append({
                "run_id": rid[:12],
                "name": row["name"],
                "experiment": row["experiment_name"],
                "status": row["status"],
                "metrics": metrics,
                "params": params
            })
        conn.close()
        return {"tracking_uri": "sqlite:///machine_learning/mlflow.db", "runs": runs}
    except Exception as e:
        return {"tracking_uri": "sqlite:///machine_learning/mlflow.db", "error": str(e), "runs": []}


# ----------------- 3. Accident Risk & Computer Vision -----------------
@router.get("/accident-risk")
async def get_accident_risk_overview():
    """Indice multi-facteurs de risque routier par artère majeure (météo + vitesse + incidents)."""
    tomtom = get_tomtom_client()
    weather_svc = get_weather_service()
    reports_svc = get_citizen_reports_service()

    flow = await tomtom.get_traffic_flow()
    weather = await weather_svc.get_current_weather()
    reports = await reports_svc.list_reports(status="ACTIVE")

    from datetime import datetime
    from zoneinfo import ZoneInfo
    hour = datetime.now(ZoneInfo("Africa/Casablanca")).hour

    risks = []
    for seg in flow.get("segments", []):
        near_cnt = sum(1 for r in reports if r.road_name and seg["road_name"].split(" (")[0].lower() in r.road_name.lower())
        risks.append(compute_road_risk_index(
            road_name=seg["road_name"],
            road_type=seg.get("road_type", "primary"),
            current_speed_kmh=seg["current_speed_kmh"],
            free_flow_speed_kmh=seg["free_flow_speed_kmh"],
            precipitation_mm=weather.get("precipitation_mm", 0.0),
            wind_speed_kmh=weather.get("wind_speed_kmh", 10.0),
            hour=hour,
            active_incidents_near=near_cnt
        ))

    risks.sort(key=lambda x: x["risk_index"], reverse=True)
    return {
        "weather_context": weather,
        "evaluated_segments": len(risks),
        "segments_risk": risks,
        "reported_citizen_accidents": [r.model_dump() for r in reports if r.report_type == "ACCIDENT"]
    }


@router.get("/computer-vision")
async def get_cv_module_status():
    return get_computer_vision_capability()


# ----------------- 4. Smart Parking, Accessibility, Air Quality, Road Quality -----------------
@router.get("/parkings")
async def get_smart_parkings(
    lat: Optional[float] = Query(None),
    lon: Optional[float] = Query(None),
    radius_m: float = Query(1500.0, ge=100.0, le=15000.0)
):
    """Cartographie des parkings OSM réels de Casablanca (sans inventer de disponibilité temps réel)."""
    if lat is not None and lon is not None:
        pg = get_postgis_service()
        nearby = pg.query_nearby_parkings(lat, lon, radius_m=radius_m, limit=50)
        return {
            "mode": "PROXIMITY_FILTERED",
            "count": len(nearby),
            "note": "Capacités issues d'OpenStreetMap lorsqu'elles sont renseignées. Aucune occupation live inventée.",
            "parkings": nearby
        }
    if not PARKINGS_JSON.exists():
        return {"count": 0, "parkings": []}
    with open(PARKINGS_JSON, "r", encoding="utf-8") as f:
        data = json.load(f)
    data.setdefault("count", data.get("total_parkings", len(data.get("parkings", []))))
    return data


@router.get("/accessibility")
async def get_urban_accessibility():
    """Points d'accessibilité PMR extraits d'OpenStreetMap PBF."""
    if not ACCESS_JSON.exists():
        return {"total_documented_points": 0, "points": []}
    with open(ACCESS_JSON, "r", encoding="utf-8") as f:
        return json.load(f)


@router.get("/air-quality")
async def get_air_quality():
    """Qualité de l'air Casablanca (PM2.5, PM10, NO2, O3, CO) via Open-Meteo Air Quality."""
    svc = get_air_quality_service()
    return await svc.get_casablanca_air_quality()


@router.get("/road-quality")
async def get_road_quality_monitoring():
    """Suivi qualité voirie agrégé depuis les signalements citoyens (nids-de-poule, travaux, inondations)."""
    reports_svc = get_citizen_reports_service()
    reports = await reports_svc.list_reports(status=None, limit=200)
    defects = [r for r in reports if r.report_type in ("POTHOLE", "ROADWORKS", "FLOODING", "HAZARD", "ROAD_CLOSED")]

    by_type: Dict[str, int] = {}
    for d in defects:
        by_type[d.report_type] = by_type.get(d.report_type, 0) + 1

    # Priorisation par sévérité et confirmations communautaires
    sev_weight = {"CRITICAL": 4, "HIGH": 3, "MEDIUM": 2, "LOW": 1}
    prioritized = sorted(
        defects,
        key=lambda x: (sev_weight.get(x.severity, 1) * 10) + x.confirmations_count,
        reverse=True
    )
    return {
        "total_road_defects": len(defects),
        "breakdown_by_type": by_type,
        "prioritized_interventions": [d.model_dump() for d in prioritized]
    }


# ----------------- 5. Emergency Routing, Historical Explorer, City Comparison -----------------
@router.get("/emergency-route")
async def calculate_emergency_route(
    orig_lat: float,
    orig_lon: float,
    dest_lat: float,
    dest_lon: float
):
    """
    Aide à la décision pour itinéraires prioritaires (pompiers, SAMU, protection civile).
    Évite les zones avec signalements ROAD_CLOSED actifs et compare les options OSRM.
    """
    routing = get_routing_service()
    reports_svc = get_citizen_reports_service()
    reports = await reports_svc.list_reports(status="ACTIVE")
    closed_reports = [r for r in reports if r.report_type in ("ROAD_CLOSED", "ACCIDENT", "FLOODING")]

    res = await routing.calculate_global_route(
        orig_lat=orig_lat,
        orig_lon=orig_lon,
        dest_lat=dest_lat,
        dest_lon=dest_lon,
        travel_mode="driving",
        preference="fastest",
        routing_mode="traffic_aware"
    )
    return {
        "tool_type": "DECISION_SUPPORT_ONLY",
        "disclaimer": "Outil d'aide à la décision uniquement — ne remplace pas un système officiel de dispatching des secours.",
        "active_road_restrictions": len(closed_reports),
        "restrictions": [r.model_dump() for r in closed_reports[:10]],
        "routes": res.get("routes", [])
    }


@router.get("/historical-explorer")
async def explore_historical_traffic(
    commune: Optional[str] = None,
    day_of_week: Optional[str] = None,
    hour_min: int = Query(0, ge=0, le=23),
    hour_max: int = Query(23, ge=0, le=23)
):
    """Explorateur analytique des 73 920 profils historiques Waze Casablanca."""
    if not TRAFFIC_PARQUET.exists():
        return {"rows": [], "count": 0}
    df = pd.read_parquet(TRAFFIC_PARQUET)
    if commune:
        df = df[df["commune_orig"].str.lower() == commune.strip().lower()]
    if day_of_week:
        df = df[df["day_of_week"].str.lower() == day_of_week.strip().lower()]
    df = df[(df["hour"] >= hour_min) & (df["hour"] <= hour_max)]

    by_hour = (
        df.groupby("hour")
        .agg(
            avg_speed_kmh=("speed_kmh", "mean"),
            avg_tti=("tti", "mean"),
            avg_travel_time_min=("travel_time_min", "mean"),
            observations=("trajectory_id", "count")
        )
        .reset_index()
        .sort_values("hour")
    )
    return {
        "filters": {"commune": commune or "Toutes", "day_of_week": day_of_week or "Tous", "hour_range": f"{hour_min}h-{hour_max}h"},
        "matched_observations": int(len(df)),
        "limitation": "Profils horaires moyens par jour de la semaine (Lundi-Dimanche) sans dates calendaires YYYY-MM-DD.",
        "hourly_summary": [
            {
                "hour": int(r["hour"]),
                "avg_speed_kmh": round(float(r["avg_speed_kmh"]), 2),
                "avg_tti": round(float(r["avg_tti"]), 3),
                "avg_travel_time_min": round(float(r["avg_travel_time_min"]), 2),
                "observations": int(r["observations"])
            }
            for _, r in by_hour.iterrows()
        ]
    }


@router.get("/city-comparison")
async def get_city_comparison():
    """
    Architecture extensible multi-villes marocaines.
    Seule Casablanca dispose actuellement d'indicateurs vérifiés complets ;
    les autres villes affichent explicitement NOT_AVAILABLE tant qu'aucun dataset compatible n'est ingéré.
    """
    analytics = get_analytics_service()
    communes = await analytics.get_all_communes_kpi()
    avg_spd = round(sum(c["overall_avg_speed_kmh"] for c in communes) / max(1, len(communes)), 1)
    avg_tti = round(sum(c["overall_avg_tti"] for c in communes) / max(1, len(communes)), 2)

    aq = await get_air_quality_service().get_casablanca_air_quality()
    return {
        "methodology_note": "Comparaison strictement basée sur des méthodologies compatibles. Aucune métrique estimée ou inventée pour les villes sans capteur/dataset.",
        "cities": [
            {
                "city": "Casablanca",
                "status": "DATA_VERIFIED",
                "avg_speed_kmh": avg_spd,
                "avg_tti": avg_tti,
                "transit_lines": 6,
                "transit_stations": 154,
                "air_quality_eu_aqi": aq.get("european_aqi"),
                "observations": 73920
            },
            {
                "city": "Rabat",
                "status": "NOT_AVAILABLE",
                "avg_speed_kmh": None,
                "avg_tti": None,
                "transit_lines": None,
                "transit_stations": None,
                "air_quality_eu_aqi": None,
                "note": "En attente d'ingestion dataset compatible (OSM + GTFS Tramway Rabat-Salé)."
            },
            {
                "city": "Marrakech",
                "status": "NOT_AVAILABLE",
                "avg_speed_kmh": None,
                "avg_tti": None,
                "transit_lines": None,
                "transit_stations": None,
                "air_quality_eu_aqi": None,
                "note": "En attente d'ingestion dataset compatible (BRT / Busway Marrakech)."
            },
            {
                "city": "Tanger",
                "status": "NOT_AVAILABLE",
                "avg_speed_kmh": None,
                "avg_tti": None,
                "transit_lines": None,
                "transit_stations": None,
                "air_quality_eu_aqi": None,
                "note": "En attente d'ingestion dataset compatible."
            }
        ]
    }


@router.get("/infra-architecture")
async def get_infra_architecture_status():
    """État consolidé Kafka, Airflow, HDFS Medallion, PostGIS et Graphe Routier."""
    graph_stats = {}
    if ROAD_GRAPH_JSON.exists():
        with open(ROAD_GRAPH_JSON, "r", encoding="utf-8") as f:
            g = json.load(f)
            graph_stats = {
                "nodes_count": g.get("nodes_count", 0),
                "edges_count": g.get("edges_count", 0),
                "roundabouts_count": g.get("roundabouts_count", 0),
                "bridges_count": g.get("bridges_count", 0),
                "tunnels_count": g.get("tunnels_count", 0)
            }
    return {
        "kafka": get_kafka_pipeline().get_status(),
        "postgis": get_postgis_service().get_status(),
        "airflow": {
            "dag_file": "bigdata/airflow/dags/smarttraffic_master_dag.py",
            "dag_id": "smarttraffic_casablanca_medallion_pipeline",
            "runtime_note": "Exécution prévue dans conteneur Linux Airflow 2.x (non natif sous Windows)"
        },
        "medallion_hdfs": {
            "zones": ["raw", "bronze", "silver", "gold", "analytics", "ml", "models"],
            "script": "bigdata/scripts/setup_medallion_hdfs.sh"
        },
        "road_graph_osm": graph_stats
    }


@router.get("/road-graph")
async def get_casablanca_road_graph(limit: int = Query(350, ge=50, le=1000)):
    """Extrait simplifié du graphe routier OSM réel de Casablanca (arêtes nommées + ronds-points/intersections)."""
    if not ROAD_GRAPH_JSON.exists():
        return {"nodes_count": 0, "edges_count": 0, "edges": [], "roundabouts": []}
    with open(ROAD_GRAPH_JSON, "r", encoding="utf-8") as f:
        g = json.load(f)

    nodes_map = {n["id"]: (n["lat"], n["lon"]) for n in g.get("nodes", [])}
    edges_out = []
    roundabouts_seen = set()
    roundabouts_out = []

    for e in g.get("edges", []):
        u_pt = nodes_map.get(e.get("u"))
        v_pt = nodes_map.get(e.get("v"))
        if not u_pt or not v_pt:
            continue
        if e.get("roundabout") and e.get("u") not in roundabouts_seen and len(roundabouts_out) < 180:
            roundabouts_seen.add(e.get("u"))
            roundabouts_out.append({
                "id": e.get("u"),
                "name": e.get("name") or "Rond-point / Carrefour OSM",
                "lat": u_pt[0],
                "lon": u_pt[1],
                "highway": e.get("highway") or "junction"
            })
        if len(edges_out) < limit and (e.get("name") or e.get("highway") in ("motorway", "trunk", "primary", "secondary")):
            edges_out.append({
                "way_id": e.get("way_id"),
                "name": e.get("name") or f"Axe {e.get('highway', 'osm')}",
                "highway": e.get("highway") or "road",
                "maxspeed": e.get("maxspeed"),
                "length_m": e.get("length_m"),
                "roundabout": bool(e.get("roundabout")),
                "coordinates": [[u_pt[0], u_pt[1]], [v_pt[0], v_pt[1]]]
            })

    return {
        "source": g.get("source", "OpenStreetMap PBF"),
        "nodes_count": g.get("nodes_count", 0),
        "edges_count": g.get("edges_count", 0),
        "roundabouts_count": g.get("roundabouts_count", 0),
        "edges": edges_out,
        "roundabouts": roundabouts_out
    }


class AssistantQueryBody(BaseModel):
    question: str


@router.post("/assistant-query")
async def query_mobility_assistant(body: AssistantQueryBody):
    """Assistant IA de mobilité ancré dans les données réelles, ML/SHAP et GTFS."""
    if not body.question or not body.question.strip():
        raise HTTPException(status_code=400, detail="La question ne peut pas être vide.")
    return await get_mobility_assistant_service().answer_query(body.question)
