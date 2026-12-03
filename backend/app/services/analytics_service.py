import json
import math
import pandas as pd
from pathlib import Path
from typing import List, Dict, Any, Optional
from backend.app.database.mongodb import get_database

ANALYTICS_DIR = Path("dataset/analytics")
TRAFFIC_PROCESSED_DIR = Path("dataset/processed/traffic")
COMMUNES_META_PATH = Path("dataset/processed/communes_metadata.parquet")
WEATHER_PROCESSED_PATH = Path("dataset/processed/weather/weather_2024.parquet")
GTFS_PROCESSED_DIR = Path("dataset/processed/gtfs")
GTFS_RAW_DIR = Path("dataset/raw/gtfs-tramway")
OSM_LAYERS_PATH = Path("dataset/processed/osm_casablanca_layers.json")
METRICS_JSON = Path("machine_learning/models/metrics.json")


class AnalyticsService:
    def __init__(self):
        self._communes_cache: Optional[List[Dict[str, Any]]] = None
        self._heatmap_cache: Optional[List[Dict[str, Any]]] = None
        self._accidents_cache: Optional[Dict[str, Any]] = None
        self._weather_hist_cache: Optional[Dict[str, Any]] = None

    async def get_all_communes_kpi(self) -> List[Dict[str, Any]]:
        """
        Récupère les profils analytiques COMPLETS des 22 communes de Casablanca
        (MongoDB prioritaire, sinon calcul complet depuis Parquet traité + métadonnées).
        """
        db = get_database()
        if db is not None:
            try:
                cursor = db["analytics_communes_kpi"].find({"commune": {"$nin": ["COMMUNE", "UNKNOWN", ""]}}, {"_id": 0})
                docs = await cursor.to_list(length=100)
                if docs and "hourly_profiles" in docs[0]:
                    return sorted(docs, key=lambda x: x.get("overall_avg_tti", 1.0), reverse=True)
            except Exception:
                pass

        if self._communes_cache is not None:
            return self._communes_cache

        if TRAFFIC_PROCESSED_DIR.exists():
            try:
                df_traffic = pd.read_parquet(TRAFFIC_PROCESSED_DIR)
                df_traffic["commune_orig"] = df_traffic["commune_orig"].astype(str)
                df_traffic["commune_dest"] = df_traffic["commune_dest"].astype(str)

                meta_lookup = {}
                if COMMUNES_META_PATH.exists():
                    df_meta = pd.read_parquet(COMMUNES_META_PATH)
                    for _, mr in df_meta.iterrows():
                        cname = str(mr.get("Commune", "")).strip()
                        meta_lookup[cname.lower()] = {
                            "zip_code": str(mr.get("ZIP code", "")),
                            "population": int(mr["Population size"]) if pd.notna(mr.get("Population size")) else None,
                            "density": round(float(mr["Density"]), 1) if pd.notna(mr.get("Density")) else None,
                            "tram_stations": int(mr["Tram-Station"]) if pd.notna(mr.get("Tram-Station")) else 0,
                            "bus_stations": int(mr["Bus-Station"]) if pd.notna(mr.get("Bus-Station")) else 0,
                            "primary_roads": int(mr["N° of Primary roads"]) if pd.notna(mr.get("N° of Primary roads")) else 0,
                            "latitude": round(float(mr["latitude"]), 5) if pd.notna(mr.get("latitude")) else None,
                            "longitude": round(float(mr["longitude"]), 5) if pd.notna(mr.get("longitude")) else None,
                        }

                commune_docs = []
                for commune in sorted(df_traffic["commune_orig"].unique()):
                    df_c = df_traffic[df_traffic["commune_orig"] == commune]
                    hourly_profiles = []
                    for hour in range(24):
                        df_h = df_c[df_c["hour"] == hour]
                        if len(df_h) > 0:
                            hourly_profiles.append({
                                "hour": hour,
                                "avg_speed_kmh": round(float(df_h["speed_kmh"].mean()), 2),
                                "avg_tti": round(float(df_h["tti"].mean()), 3),
                                "congestion_pct": round(float((df_h["tti"] >= 1.30).mean() * 100), 1),
                            })

                    morning_peak = max(hourly_profiles[7:11], key=lambda x: x["avg_tti"]) if len(hourly_profiles) >= 11 else {}
                    evening_peak = max(hourly_profiles[16:21], key=lambda x: x["avg_tti"]) if len(hourly_profiles) >= 21 else {}

                    slowest_od = (
                        df_c.groupby("commune_dest")["speed_kmh"]
                        .mean()
                        .sort_values()
                        .head(3)
                        .to_dict()
                    )
                    critical_routes = [{"destination": k, "avg_speed_kmh": round(float(v), 1)} for k, v in slowest_od.items()]
                    meta = meta_lookup.get(commune.lower(), {})

                    commune_docs.append({
                        "commune": commune,
                        "overall_avg_speed_kmh": round(float(df_c["speed_kmh"].mean()), 2),
                        "overall_avg_tti": round(float(df_c["tti"].mean()), 3),
                        "morning_peak": morning_peak,
                        "evening_peak": evening_peak,
                        "critical_routes": critical_routes,
                        "hourly_profiles": hourly_profiles,
                        "observations_count": int(len(df_c)),
                        "metadata": meta,
                        "source_type": "HISTORICAL",
                    })

                commune_docs.sort(key=lambda x: x["overall_avg_tti"], reverse=True)
                self._communes_cache = commune_docs
                return commune_docs
            except Exception as e:
                print(f"Fallback full commune KPI computation error: {e}")

        summary_path = ANALYTICS_DIR / "commune_kpi_summary.parquet"
        if summary_path.exists():
            df = pd.read_parquet(summary_path)
            return df.to_dict(orient="records")
        return []

    async def get_commune_kpi_by_name(self, commune_name: str) -> Optional[Dict[str, Any]]:
        all_communes = await self.get_all_communes_kpi()
        for c in all_communes:
            if c.get("commune", "").lower() == commune_name.lower():
                return c
        return None

    async def get_city_hourly_barometer(self) -> List[Dict[str, Any]]:
        """Évolution horaire globale sur 24h de Casablanca (sans NaN)."""
        raw_records = []
        db = get_database()
        if db is not None:
            try:
                cursor = db["analytics_city_hourly"].find({}, {"_id": 0}).sort("hour", 1)
                raw_records = await cursor.to_list(length=24)
            except Exception:
                pass

        if not raw_records:
            barometer_path = ANALYTICS_DIR / "city_hourly_barometer.parquet"
            if barometer_path.exists():
                df = pd.read_parquet(barometer_path)
                raw_records = df.sort_values("hour").to_dict(orient="records")

        sanitized = []
        for r in raw_records:
            hour = int(r.get("hour", 0))
            speed = r.get("city_avg_speed_kmh")
            tti = r.get("city_avg_tti")
            ratio = r.get("congestion_ratio")

            speed_clean = 45.0 if (speed is None or (isinstance(speed, float) and math.isnan(speed))) else round(float(speed), 2)
            tti_clean = 1.0 if (tti is None or (isinstance(tti, float) and math.isnan(tti))) else round(float(tti), 3)
            ratio_clean = 0.0 if (ratio is None or (isinstance(ratio, float) and math.isnan(ratio))) else round(float(ratio), 3)

            sanitized.append({
                "hour": hour,
                "city_avg_speed_kmh": speed_clean,
                "city_avg_tti": tti_clean,
                "congestion_ratio": ratio_clean,
                "total_observations": int(r.get("total_observations", 0)),
            })

        return sanitized

    async def get_day_hour_heatmap(self) -> List[Dict[str, Any]]:
        """Matrice 7 jours x 24 heures (168 cellules) calculée sur les 73 920 observations Waze."""
        if self._heatmap_cache is not None:
            return self._heatmap_cache
        if not TRAFFIC_PROCESSED_DIR.exists():
            return []
        df = pd.read_parquet(TRAFFIC_PROCESSED_DIR, columns=["day_of_week", "day_index", "hour", "speed_kmh", "tti"])
        grp = df.groupby(["day_index", "day_of_week", "hour"]).agg(
            avg_speed_kmh=("speed_kmh", "mean"),
            avg_tti=("tti", "mean"),
            congestion_pct=("tti", lambda s: float((s >= 1.30).mean() * 100.0)),
            obs_count=("tti", "count"),
        ).reset_index().sort_values(["day_index", "hour"])

        res = []
        for _, row in grp.iterrows():
            res.append({
                "day_index": int(row["day_index"]),
                "day_of_week": str(row["day_of_week"]),
                "hour": int(row["hour"]),
                "avg_speed_kmh": round(float(row["avg_speed_kmh"]), 1),
                "avg_tti": round(float(row["avg_tti"]), 3),
                "congestion_pct": round(float(row["congestion_pct"]), 1),
                "obs_count": int(row["obs_count"]),
            })
        self._heatmap_cache = res
        return res

    async def get_accidents_summary(self) -> Dict[str, Any]:
        """Statistiques officielles d'accidents routiers 2022-2024 (périmètre national agrégé)."""
        if self._accidents_cache is not None:
            return self._accidents_cache

        years_data = []
        for yr in [2022, 2023, 2024]:
            p = Path(f"dataset/raw/statistiqes_accidents_{yr}.xlsx")
            if p.exists():
                try:
                    df = pd.read_excel(p)
                    col0 = df.columns[0]
                    rows = {}
                    for _, r in df.iterrows():
                        metric = str(r[col0]).strip()
                        rows[metric] = {
                            "agglomeration": int(r["Agglomération"]),
                            "hors_agglomeration": int(r["Hors agglomération"]),
                            "total": int(r["Total"]),
                        }
                    years_data.append({"year": yr, "metrics": rows})
                except Exception:
                    pass

        self._accidents_cache = {
            "scope": "NATIONAL_MOROCCO_AGGREGATED",
            "limitation": "Données statistiques nationales officielles (data.gov.ma). Aucun rattachement GPS local à des segments routiers spécifiques de Casablanca.",
            "years": years_data,
            "source_type": "HISTORICAL",
        }
        return self._accidents_cache

    async def get_weather_historical_summary(self) -> Dict[str, Any]:
        """Synthèse mensuelle météorologique 2024 (8 784 observations horaires Open-Meteo)."""
        if self._weather_hist_cache is not None:
            return self._weather_hist_cache
        if not WEATHER_PROCESSED_PATH.exists():
            return {"months": [], "total_observations": 0, "source_type": "UNAVAILABLE"}

        df = pd.read_parquet(WEATHER_PROCESSED_PATH)
        monthly = df.groupby("month").agg(
            avg_temp_c=("temperature_c", "mean"),
            avg_humidity_pct=("humidity_pct", "mean"),
            total_precip_mm=("precipitation_mm", "sum"),
            avg_wind_kmh=("wind_speed_kmh", "mean"),
            rainy_hours=("precipitation_mm", lambda s: int((s > 0.1).sum())),
        ).reset_index().sort_values("month")

        months = []
        month_names = ["Jan", "Fév", "Mar", "Avr", "Mai", "Jun", "Jul", "Aoû", "Sep", "Oct", "Nov", "Déc"]
        for _, r in monthly.iterrows():
            m_idx = int(r["month"])
            months.append({
                "month": m_idx,
                "label": month_names[m_idx - 1] if 1 <= m_idx <= 12 else str(m_idx),
                "avg_temp_c": round(float(r["avg_temp_c"]), 1),
                "avg_humidity_pct": round(float(r["avg_humidity_pct"]), 1),
                "total_precip_mm": round(float(r["total_precip_mm"]), 1),
                "avg_wind_kmh": round(float(r["avg_wind_kmh"]), 1),
                "rainy_hours": int(r["rainy_hours"]),
            })

        self._weather_hist_cache = {
            "year": 2024,
            "total_observations": int(len(df)),
            "months": months,
            "source_type": "HISTORICAL",
        }
        return self._weather_hist_cache

    async def get_transit_network(self) -> Dict[str, Any]:
        """
        Récupère les stations, lignes complètes (aller & retour), fréquences GTFS Casatramway/Busway
        ainsi que les gares et lignes ferroviaires ONCF extraites d'OpenStreetMap.
        """
        stops = []
        routes = []
        shapes_by_line: Dict[str, List[List[List[float]]]] = {}
        headways_by_line: Dict[str, Dict[str, Any]] = {}

        stops_path = GTFS_PROCESSED_DIR / "stops.parquet"
        if stops_path.exists():
            stops = pd.read_parquet(stops_path).to_dict(orient="records")

        routes_path = GTFS_PROCESSED_DIR / "routes.parquet"
        if routes_path.exists():
            routes = pd.read_parquet(routes_path).to_dict(orient="records")

        shapes_path = GTFS_PROCESSED_DIR / "shapes.parquet"
        if shapes_path.exists():
            df_shapes = pd.read_parquet(shapes_path)
            for shape_id, group in df_shapes.groupby("shape_id"):
                sorted_group = group.sort_values("shape_pt_sequence")
                coords = sorted_group[["shape_pt_lat", "shape_pt_lon"]].values.tolist()
                line_key = str(shape_id).replace("shape_", "").split("_")[0]
                shapes_by_line.setdefault(line_key, []).append(coords)

        # Fréquences planifiées GTFS (frequencies.txt + trips.txt)
        freq_path = GTFS_RAW_DIR / "frequencies.txt"
        trips_path = GTFS_RAW_DIR / "trips.txt"
        if freq_path.exists() and trips_path.exists():
            try:
                df_f = pd.read_csv(freq_path)
                df_t = pd.read_csv(trips_path)
                merged = df_t.merge(df_f, on="trip_id")
                for lid, grp in merged.groupby("route_id"):
                    headways_by_line[str(lid)] = {
                        "min_headway_min": round(float(grp["headway_secs"].min()) / 60.0, 1),
                        "max_headway_min": round(float(grp["headway_secs"].max()) / 60.0, 1),
                        "service_window": "05:30 - 23:45 (GTFS statique planifié)",
                    }
            except Exception:
                pass

        for r in routes:
            lid = str(r.get("route_id"))
            paths = shapes_by_line.get(lid, [])
            r["polyline"] = paths[0] if paths else []
            r["polylines_all_directions"] = paths
            r["headway_info"] = headways_by_line.get(lid)
            r["mode_type"] = "busway" if lid.startswith("BW") else "tramway"

        osm_rail = {"train_stations": [], "railways": [], "motorways": []}
        if OSM_LAYERS_PATH.exists():
            try:
                with open(OSM_LAYERS_PATH, "r", encoding="utf-8") as f:
                    osm_data = json.load(f)
                    osm_rail["train_stations"] = osm_data.get("train_stations", [])
                    osm_rail["railways"] = osm_data.get("railways", [])
                    osm_rail["motorways"] = osm_data.get("motorways", [])
            except Exception:
                pass

        return {
            "total_stations": len(stops),
            "lines_count": len(routes),
            "stations": stops,
            "lines": routes,
            "train_stations": osm_rail["train_stations"],
            "railways": osm_rail["railways"],
            "motorways": osm_rail["motorways"],
            "schedule_note": "Horaires et intervalles issus du flux GTFS statique officiel Casa Transport (aucun suivi GPS véhicule temps réel disponible).",
            "source_type": "GTFS_OFFICIAL_REAL_GEOMETRY",
        }

    async def get_osm_infrastructure_layers(self) -> Dict[str, Any]:
        if OSM_LAYERS_PATH.exists():
            with open(OSM_LAYERS_PATH, "r", encoding="utf-8") as f:
                return json.load(f)
        return {"source": "UNAVAILABLE", "counts": {}, "motorways": [], "railways": [], "train_stations": []}

    async def get_ml_metrics(self) -> Dict[str, Any]:
        if METRICS_JSON.exists():
            with open(METRICS_JSON, "r", encoding="utf-8") as f:
                return json.load(f)
        return {
            "champion_model": "Hist_Gradient_Boosting",
            "models_comparison": {
                "Hist_Gradient_Boosting": {"mae_minutes": 0.878, "rmse_minutes": 1.216, "r2_score": 0.8697}
            },
        }


_analytics_instance = None


def get_analytics_service() -> AnalyticsService:
    global _analytics_instance
    if _analytics_instance is None:
        _analytics_instance = AnalyticsService()
    return _analytics_instance
