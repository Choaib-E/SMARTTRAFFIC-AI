#!/usr/bin/env python3
"""
SmartTraffic AI — Traitement des données Météorologiques (Open-Meteo) et GTFS (Casatramway)
Nettoyage des séries temporelles météo 2024 et construction des couches géoréférencées du réseau tramway.
"""

import os
import sys
import pandas as pd
from pathlib import Path

WEATHER_RAW = Path("dataset/raw/open-meteo-33.57N7.58W44m.csv")
WEATHER_PROCESSED = Path("dataset/processed/weather/weather_2024.parquet")

GTFS_RAW_DIR = Path("dataset/raw/gtfs-tramway")
GTFS_PROCESSED_DIR = Path("dataset/processed/gtfs")

def process_weather():
    print("=== Traitement des données météorologiques Open-Meteo 2024 ===")
    if not WEATHER_RAW.exists():
        raise FileNotFoundError(f"Fichier météo introuvable : {WEATHER_RAW}")

    # Le fichier Open-Meteo a 3 lignes de préambule
    df_weather = pd.read_csv(WEATHER_RAW, skiprows=3)
    
    # Renommage standardisé des colonnes
    df_weather.columns = [
        "timestamp_str",
        "temperature_c",
        "humidity_pct",
        "precipitation_mm",
        "wind_speed_kmh"
    ]

    # Parsing datetime
    df_weather["datetime"] = pd.to_datetime(df_weather["timestamp_str"])
    df_weather["year"] = df_weather["datetime"].dt.year
    df_weather["month"] = df_weather["datetime"].dt.month
    df_weather["day"] = df_weather["datetime"].dt.day
    df_weather["hour"] = df_weather["datetime"].dt.hour
    df_weather["day_of_week"] = df_weather["datetime"].dt.day_name().str.lower()
    df_weather["day_index"] = df_weather["datetime"].dt.dayofweek
    df_weather["is_weekend"] = df_weather["day_index"].isin([5, 6])
    df_weather["source_type"] = "HISTORICAL"

    # Sauvegarde Parquet
    WEATHER_PROCESSED.parent.mkdir(parents=True, exist_ok=True)
    df_weather.to_parquet(WEATHER_PROCESSED, index=False, engine="pyarrow", compression="snappy")
    print(f" -> Météo 2024 traitée : {len(df_weather):,} relevés horaires sauvegardés dans {WEATHER_PROCESSED}")
    return df_weather

def process_gtfs():
    print("=== Traitement du réseau GTFS Casatramway ===")
    GTFS_PROCESSED_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Routes (Lignes)
    routes_file = GTFS_RAW_DIR / "routes.txt"
    if routes_file.exists():
        df_routes = pd.read_csv(routes_file)
        df_routes.to_parquet(GTFS_PROCESSED_DIR / "routes.parquet", index=False)
        print(f" -> {len(df_routes)} lignes de tramway/busway traitées (T1-T4, BW1-BW2)")

    # 2. Stops (Arrêts et stations)
    stops_file = GTFS_RAW_DIR / "stops.txt"
    if stops_file.exists():
        df_stops = pd.read_csv(stops_file)
        # Sélection des colonnes utiles
        cols = ["stop_id", "stop_name", "stop_lat", "stop_lon"]
        present_cols = [c for c in cols if c in df_stops.columns]
        df_stops_clean = df_stops[present_cols].copy()
        df_stops_clean["source_type"] = "HISTORICAL"
        df_stops_clean.to_parquet(GTFS_PROCESSED_DIR / "stops.parquet", index=False)
        print(f" -> {len(df_stops_clean)} stations géoréférencées sauvegardées")

    # 3. Shapes (Tracés géographiques des lignes)
    shapes_file = GTFS_RAW_DIR / "shapes.txt"
    if shapes_file.exists():
        df_shapes = pd.read_csv(shapes_file)
        df_shapes.to_parquet(GTFS_PROCESSED_DIR / "shapes.parquet", index=False)
        print(f" -> {len(df_shapes)} points de tracé géographique (shapes) sauvegardés")

if __name__ == "__main__":
    process_weather()
    process_gtfs()
