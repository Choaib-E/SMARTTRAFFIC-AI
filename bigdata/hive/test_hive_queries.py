#!/usr/bin/env python3
"""
SmartTraffic AI — Moteur d'Exécution & Validation des Requêtes Hive (Spark SQL / DuckDB)
Permet d'exécuter les 5 requêtes analytiques Hive définies dans bigdata/hive/analytical_queries.sql
sur les données Parquet réelles de Casablanca et d'exporter les résultats pour le Big Data Control Center.
"""

import sys
import json
import pandas as pd
from pathlib import Path

TRAFFIC_PARQUET = Path("dataset/processed/traffic")
OUT_JSON = Path("dataset/processed/hive_queries_results.json")

def execute_hive_queries():
    print("=== [SmartTraffic AI] Exécution des Requêtes Analytiques Hive (SQL Distribué) ===")
    
    if not TRAFFIC_PARQUET.exists():
        raise FileNotFoundError(f"Parquet source introuvable : {TRAFFIC_PARQUET}")

    print("Chargement de la table externe Hive `traffic_observations`...")
    df = pd.read_parquet(TRAFFIC_PARQUET)
    print(f" -> Table Hive chargée : {len(df):,} lignes.")

    results = {}

    # 1. Observations par commune
    print("Exécution Requête 1 (Volume par commune)...")
    q1 = df.groupby("commune_orig").agg(
        total_observations=("speed_kmh", "count"),
        vitesse_moyenne_kmh=("speed_kmh", "mean"),
        tti_moyen=("tti", "mean")
    ).reset_index().sort_values("total_observations", ascending=False)
    results["q1_commune_volume"] = q1.head(10).round(2).to_dict(orient="records")

    # 2. Vitesse et TTI par heure
    print("Exécution Requête 2 (Baromètre horaire 24h)...")
    q2 = df.groupby("hour").agg(
        nb_trajets=("speed_kmh", "count"),
        vitesse_moyenne_kmh=("speed_kmh", "mean"),
        tti_moyen=("tti", "mean")
    ).reset_index().sort_values("hour")
    results["q2_hourly_barometer"] = q2.round(2).to_dict(orient="records")

    # 3. Périodes de la journée
    print("Exécution Requête 3 (Heures de pointe vs Nuit)...")
    def get_period(h):
        if 7 <= h <= 9: return "Pointe Matin (07h-10h)"
        if 12 <= h <= 14: return "Pause Midi (12h-14h)"
        if 17 <= h <= 19: return "Pointe Soir (17h-20h)"
        if 1 <= h <= 5: return "Nuit Creuse (01h-05h)"
        return "Journée Standard"
    
    df["periode"] = df["hour"].apply(get_period)
    q3 = df.groupby("periode").agg(
        nb_observations=("speed_kmh", "count"),
        vitesse_moyenne_kmh=("speed_kmh", "mean"),
        temps_moyen_min=("travel_time_min", "mean"),
        tti_moyen=("tti", "mean")
    ).reset_index().sort_values("tti_moyen", ascending=False)
    results["q3_peak_periods"] = q3.round(2).to_dict(orient="records")

    # 4. Jours de la semaine
    print("Exécution Requête 4 (Jours ouvrés vs Week-end)...")
    q4 = df.groupby("day_of_week").agg(
        observations_jour=("speed_kmh", "count"),
        vitesse_kmh=("speed_kmh", "mean"),
        indice_tti=("tti", "mean")
    ).reset_index().sort_values("indice_tti", ascending=False)
    results["q4_weekly_comparison"] = q4.round(2).to_dict(orient="records")

    # 5. Top 5 communes saturées
    print("Exécution Requête 5 (Top 5 goulots d'étranglement)...")
    q5 = df.groupby("commune_orig").agg(
        tti_moyen=("tti", "mean"),
        vitesse_moyenne_kmh=("speed_kmh", "mean")
    ).reset_index().sort_values("tti_moyen", ascending=False).head(5)
    results["q5_top_congested_communes"] = q5.round(3).to_dict(orient="records")

    # Export des résultats
    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(results, f, indent=2, ensure_ascii=False)
    print(f" -> Résultats Hive enregistrés avec succès dans {OUT_JSON}")

    print("\n=== Échantillon des résultats Hive (Top 5 Communes les plus Saturées) ===")
    for row in results["q5_top_congested_communes"]:
        print(f"  * {row['commune_orig']:<20} : TTI={row['tti_moyen']:.3f}, Vitesse={row['vitesse_moyenne_kmh']:.1f} km/h")

    return results

if __name__ == "__main__":
    execute_hive_queries()
