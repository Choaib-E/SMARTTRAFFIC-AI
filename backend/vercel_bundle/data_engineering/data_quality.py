#!/usr/bin/env python3
"""
SmartTraffic AI — Data Quality Validation Engine
Contrôle systématique de la qualité des données (valeurs manquantes, doublons,
bornes physiques, cohérence géographique Casablanca, schémas Parquet & GTFS).
Génère le rapport auditable `dataset/analytics/data_quality_report.json`.
"""

import json
import pandas as pd
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, Any, List

try:
    from backend.app.core.paths import (
        resolve_project_path as _resolve_path,
        resolve_writable_path as _resolve_writable,
    )
except Exception:
    _resolve_path = lambda p: Path(p)
    _resolve_writable = lambda p: Path(p)

QUALITY_REPORT_PATH = _resolve_path("dataset/analytics/data_quality_report.json")


def _check_expectation(name: str, passed: bool, detail: str) -> Dict[str, Any]:
    return {
        "expectation": name,
        "passed": bool(passed),
        "detail": detail
    }


def run_data_quality_suite() -> Dict[str, Any]:
    suites: List[Dict[str, Any]] = []

    # 1. Trafic Waze Traité (Parquet Snappy)
    traffic_dir = _resolve_path("dataset/processed/traffic")
    if traffic_dir.exists():
        df_t = pd.read_parquet(traffic_dir)
        checks = [
            _check_expectation(
                "expect_table_row_count_equals_73920",
                len(df_t) == 73920,
                f"{len(df_t)} observations détectées (attendu: 73 920)"
            ),
            _check_expectation(
                "expect_no_null_critical_columns",
                int(df_t[["commune_orig", "commune_dest", "travel_time_min", "distance_km", "speed_kmh", "tti"]].isna().sum().sum()) == 0,
                "0 valeur nulle sur les colonnes critiques"
            ),
            _check_expectation(
                "expect_hour_between_0_and_23",
                bool((df_t["hour"] >= 0).all() and (df_t["hour"] <= 23).all()),
                f"Plage horaire [{int(df_t['hour'].min())}..{int(df_t['hour'].max())}]"
            ),
            _check_expectation(
                "expect_physical_speed_bounds",
                bool((df_t["speed_kmh"] > 0).all() and (df_t["speed_kmh"] <= 130).all()),
                f"Vitesse [{df_t['speed_kmh'].min():.1f}..{df_t['speed_kmh'].max():.1f}] km/h"
            ),
            _check_expectation(
                "expect_22_unique_communes",
                df_t["commune_orig"].nunique() == 22,
                f"{df_t['commune_orig'].nunique()} communes uniques"
            ),
            _check_expectation(
                "expect_no_dirty_header_commune",
                "COMMUNE" not in set(df_t["commune_orig"].astype(str).unique()),
                "Aucune ligne d'en-tête résiduelle ('COMMUNE')"
            ),
        ]
        suites.append({
            "dataset_id": "waze_casablanca_processed",
            "rows": int(len(df_t)),
            "columns": list(df_t.columns),
            "checks": checks,
            "passed_count": sum(1 for c in checks if c["passed"]),
            "total_checks": len(checks)
        })

    # 2. Métadonnées & Centroïdes des 22 Communes
    meta_path = _resolve_path("dataset/processed/communes_metadata.parquet")
    if meta_path.exists():
        df_m = pd.read_parquet(meta_path)
        lat_ok = bool((df_m["latitude"] >= 33.40).all() and (df_m["latitude"] <= 33.72).all())
        lon_ok = bool((df_m["longitude"] >= -7.78).all() and (df_m["longitude"] <= -7.35).all())
        checks = [
            _check_expectation("expect_22_communes_metadata", len(df_m) == 22, f"{len(df_m)} communes"),
            _check_expectation("expect_geo_bounds_casablanca", lat_ok and lon_ok, "Toutes les coordonnées dans la bbox Grand Casablanca"),
            _check_expectation("expect_no_duplicate_communes", df_m["Commune"].nunique() == len(df_m), "Zéro doublon de commune")
        ]
        suites.append({
            "dataset_id": "communes_metadata",
            "rows": int(len(df_m)),
            "columns": list(df_m.columns),
            "checks": checks,
            "passed_count": sum(1 for c in checks if c["passed"]),
            "total_checks": len(checks)
        })

    # 3. Météo Historique 2024
    weather_path = _resolve_path("dataset/processed/weather/weather_2024.parquet")
    if weather_path.exists():
        df_w = pd.read_parquet(weather_path)
        checks = [
            _check_expectation("expect_8784_leap_year_hours", len(df_w) == 8784, f"{len(df_w)} heures (année bissextile 2024)"),
            _check_expectation("expect_zero_missing_weather", int(df_w[["temperature_c", "humidity_pct", "precipitation_mm", "wind_speed_kmh"]].isna().sum().sum()) == 0, "0 valeur manquante"),
            _check_expectation("expect_realistic_temp_casablanca", bool((df_w["temperature_c"] >= 0).all() and (df_w["temperature_c"] <= 48).all()), f"Temp [{df_w['temperature_c'].min():.1f}..{df_w['temperature_c'].max():.1f}] °C")
        ]
        suites.append({
            "dataset_id": "weather_casablanca_2024",
            "rows": int(len(df_w)),
            "columns": list(df_w.columns),
            "checks": checks,
            "passed_count": sum(1 for c in checks if c["passed"]),
            "total_checks": len(checks)
        })

    # 4. GTFS CasaTransport
    stops_path = _resolve_path("dataset/processed/gtfs/stops.parquet")
    routes_path = _resolve_path("dataset/processed/gtfs/routes.parquet")
    if stops_path.exists() and routes_path.exists():
        df_s = pd.read_parquet(stops_path)
        df_r = pd.read_parquet(routes_path)
        checks = [
            _check_expectation("expect_154_gtfs_stops", len(df_s) == 154, f"{len(df_s)} stations"),
            _check_expectation("expect_6_gtfs_lines", len(df_r) == 6, f"{len(df_r)} lignes (T1-T4, BW1-BW2)"),
            _check_expectation("expect_valid_gtfs_coords", bool((df_s["stop_lat"].between(33.4, 33.7)).all() and (df_s["stop_lon"].between(-7.8, -7.4)).all()), "Coordonnées stations valides dans Casablanca")
        ]
        suites.append({
            "dataset_id": "casatransport_gtfs",
            "rows": int(len(df_s)),
            "columns": list(df_s.columns),
            "checks": checks,
            "passed_count": sum(1 for c in checks if c["passed"]),
            "total_checks": len(checks)
        })

    total_checks = sum(s["total_checks"] for s in suites)
    total_passed = sum(s["passed_count"] for s in suites)
    score_pct = round((total_passed / max(1, total_checks)) * 100.0, 1)

    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "overall_status": "PASSED" if total_passed == total_checks else "WARNINGS",
        "quality_score_pct": score_pct,
        "total_checks": total_checks,
        "total_passed": total_passed,
        "suites": suites
    }
    out_path = _resolve_writable("dataset/analytics/data_quality_report.json")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2, ensure_ascii=False)
    return report


if __name__ == "__main__":
    rep = run_data_quality_suite()
    print(f"Data Quality Score: {rep['quality_score_pct']}% ({rep['total_passed']}/{rep['total_checks']} passed)")
    for s in rep["suites"]:
        print(f" - {s['dataset_id']}: {s['passed_count']}/{s['total_checks']} checks OK")
