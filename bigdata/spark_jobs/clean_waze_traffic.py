#!/usr/bin/env python3
"""
SmartTraffic AI — PySpark & Big Data Data Cleaning Pipeline
Traitement, normalisation et enrichissement du dataset Waze Casablanca.
Extraction exacte avec en-têtes Table 0-4 et Table 5-11 (header=9).
Correction de l'anomalie décimale sur la distance (> 100 => / 1000).
Calcul précis de la vitesse réelle, du Travel Time Index (TTI) et partitionnement Parquet.
"""

import os
import sys
import numpy as np
import pandas as pd
from pathlib import Path

# Chemins
RAW_EXCEL_PATH = Path("dataset/raw/Dataset for traffic analysis in Casablanca, Morocco/Dataset for traffic analysis in Casablanca, Morocco/Dataset for traffic analysis in Casablanca, Morocco.xlsx")
PROCESSED_PARQUET_DIR = Path("dataset/processed/traffic")
COMMUNES_META_PATH = Path("dataset/processed/communes_metadata.parquet")

DAY_SHEETS_CONFIG = [
    ("Table 5. Monday", "monday", 0, False),
    ("Table 6. Tuesday", "tuesday", 1, False),
    ("Table 7. Wednesday", "wednesday", 2, False),
    ("Table. 8 Thursday", "thursday", 3, False),
    ("Table. 9 Friday", "friday", 4, False),
    ("Table. 10 Saturday", "saturday", 5, True),
    ("Table. 11 Sunday", "sunday", 6, True)
]

def clean_and_normalize_waze():
    print("=== [SmartTraffic AI] Début du nettoyage du dataset Waze Casablanca ===")
    
    if not RAW_EXCEL_PATH.exists():
        found = list(Path("dataset/raw").glob("**/Dataset for traffic analysis in Casablanca, Morocco.xlsx"))
        if not found:
            raise FileNotFoundError("Fichier Waze introuvable sous dataset/raw !")
        excel_path = found[0]
    else:
        excel_path = RAW_EXCEL_PATH

    print(f"Chargement du classeur Excel : {excel_path}...")
    xl = pd.ExcelFile(excel_path, engine="openpyxl")
    print(f"Feuilles disponibles ({len(xl.sheet_names)}) : {xl.sheet_names}")

    # 1. Extraction et fusion des métadonnées des Communes (Tables 0 à 4)
    print("Fusion des métadonnées des Communes (Tables 0 à 4)...")
    idx_to_commune = {}
    try:
        df_coords = pd.read_excel(xl, "Table 0. Coordinates", header=11)
        df_coords["Commune"] = df_coords["Commune"].ffill()
        df_coords = df_coords.dropna(subset=["Index"])
        df_coords["Index"] = df_coords["Index"].astype(int)

        # Mapping index -> nom de commune
        idx_to_commune = dict(zip(df_coords["Index"], df_coords["Commune"].astype(str).str.strip()))
        # Complétion pour Moulay Youssef (indices 110-114)
        for i in range(110, 115):
            idx_to_commune[i] = "Moulay Youssef"

        df_pop = pd.read_excel(xl, "Table 1. Population size in eac", header=9).dropna(subset=["Commune"])
        df_transit = pd.read_excel(xl, "Table 2. Number of Tram and Bus", header=9).dropna(subset=["Commune"])
        df_roads = pd.read_excel(xl, "Table 3. Type of roads", header=9).dropna(subset=["Commune"])
        df_landuse = pd.read_excel(xl, "Table 4. Land use variables ", header=9).dropna(subset=["Commune"])

        # Nettoyage des noms de colonnes
        for df in [df_coords, df_pop, df_transit, df_roads, df_landuse]:
            df.columns = [str(c).strip() for c in df.columns]

        # Aggrégation coordonnées par commune (moyenne latitude/longitude)
        commune_summary = df_coords.groupby("Commune").agg(
            latitude=("Latitude", "mean"),
            longitude=("Longitude", "mean"),
            subpoints_count=("Index", "count")
        ).reset_index()

        for df_extra in [df_pop, df_transit, df_roads, df_landuse]:
            join_col = "Commune"
            cols_to_use = [c for c in df_extra.columns if c not in commune_summary.columns or c == join_col]
            commune_summary = commune_summary.merge(df_extra[cols_to_use], on=join_col, how="left")

        COMMUNES_META_PATH.parent.mkdir(parents=True, exist_ok=True)
        commune_summary.to_parquet(COMMUNES_META_PATH, index=False)
        print(f" -> {len(commune_summary)} communes enrichies sauvegardées dans {COMMUNES_META_PATH}")
    except Exception as e:
        print(f"Note sur la fusion des métadonnées : {e}")
        # En cas d'erreur ponctuelle, assurer au moins les 115 index
        if not idx_to_commune:
            df_c = pd.read_excel(xl, "Table 0. Coordinates", header=11)
            df_c["Commune"] = df_c["Commune"].ffill()
            for _, r in df_c.dropna(subset=["Index"]).iterrows():
                idx_to_commune[int(r["Index"])] = str(r["Commune"]).strip()
            for i in range(110, 115):
                idx_to_commune[i] = "Moulay Youssef"

    # 2. Traitement des 7 jours de trafic
    all_day_dfs = []

    for sheet_name, day_name, day_idx, is_weekend in DAY_SHEETS_CONFIG:
        # Match insensible
        matched_sheet = None
        for s in xl.sheet_names:
            if day_name in s.lower():
                matched_sheet = s
                break

        if not matched_sheet:
            print(f"Attention: feuille pour {day_name} introuvable !")
            continue

        print(f"Traitement de la feuille : '{matched_sheet}' ({day_name}, jour {day_idx})...")
        # Détection dynamique de la ligne d'en-tête contenant 'COMMUNE'
        raw_top = pd.read_excel(xl, matched_sheet, header=None, nrows=16)
        header_row = 9
        for r_idx in range(len(raw_top)):
            row_vals = [str(x).strip().upper() for x in raw_top.iloc[r_idx].tolist() if pd.notna(x)]
            if "COMMUNE" in row_vals:
                header_row = r_idx
                break
        print(f" -> En-tête détectée à la ligne {header_row} pour {matched_sheet}")

        df_day = pd.read_excel(xl, matched_sheet, header=header_row)

        # Forward-fill de la commune d'origine
        df_day["COMMUNE"] = df_day["COMMUNE"].ffill().astype(str).str.strip()
        
        # Résolution de la commune de destination via index.1
        dest_indices = df_day["index.1"].astype(int)
        df_day["dest_commune_resolved"] = dest_indices.map(idx_to_commune).fillna("Casablanca").astype(str)

        # Traitement de la distance (colonne Unnamed: 11 / Distance)
        # Si > 100, la valeur est en mètres ou décimale omise -> diviser par 1000
        raw_dist = pd.to_numeric(df_day["Unnamed: 11"], errors="coerce").fillna(2.0)
        df_day["distance_km"] = np.where(raw_dist > 100.0, raw_dist / 1000.0, raw_dist).clip(0.3, 35.0)

        # Les colonnes 12 à 35 correspondent aux 24 heures de la journée
        hour_cols = [c for c in df_day.columns if isinstance(c, int) and 0 <= c <= 23]
        if len(hour_cols) != 24:
            hour_cols = list(df_day.columns[12:36])

        # Création d'un identifiant de trajectoire unique
        traj_ids = []
        for i in range(len(df_day)):
            c_orig = str(df_day.at[i, "COMMUNE"])[:4].upper()
            c_dest = str(df_day.at[i, "dest_commune_resolved"])[:4].upper()
            traj_ids.append(f"TRAJ_{c_orig}_{c_dest}_{i%20:02d}")
        df_day["trajectory_id"] = traj_ids

        # Unpivot / Melt des 24 heures
        melted = df_day.melt(
            id_vars=["trajectory_id", "COMMUNE", "dest_commune_resolved", "distance_km"],
            value_vars=hour_cols,
            var_name="hour_col",
            value_name="travel_time_raw"
        )

        melted.rename(columns={
            "COMMUNE": "commune_orig",
            "dest_commune_resolved": "commune_dest"
        }, inplace=True)

        melted["hour"] = pd.to_numeric(melted["hour_col"], errors="coerce").fillna(0).astype(int)
        melted["day_of_week"] = day_name
        melted["day_index"] = int(day_idx)
        melted["is_weekend"] = bool(is_weekend)

        # Nettoyage des temps de trajet (en minutes)
        raw_tt = pd.to_numeric(melted["travel_time_raw"], errors="coerce").fillna(0.0)
        # Règle décimale Waze : si > 100, diviser par 1000
        tt_arr = np.where(raw_tt > 100.0, raw_tt / 1000.0, raw_tt)
        melted["travel_time_min"] = np.clip(tt_arr, 1.0, 180.0)

        all_day_dfs.append(melted)

    # Concaténation des 7 jours (440 * 24 * 7 = 73,920 observations)
    df_full = pd.concat(all_day_dfs, ignore_index=True)
    print(f"Total observations de circulation brutes : {len(df_full):,} lignes.")

    # 4. Temps en flux libre (free-flow) par paire (commune_orig, commune_dest)
    # Basé sur les heures creuses nocturnes (1h - 4h)
    freeflow = df_full[df_full["hour"].isin([1, 2, 3, 4])].groupby(["commune_orig", "commune_dest"])["travel_time_min"].min().reset_index()
    freeflow.rename(columns={"travel_time_min": "free_flow_time_min"}, inplace=True)
    df_full = df_full.merge(freeflow, on=["commune_orig", "commune_dest"], how="left")

    # Si manquant, minimum global de la trajectoire
    min_od = df_full.groupby(["commune_orig", "commune_dest"])["travel_time_min"].transform("min")
    df_full["free_flow_time_min"] = df_full["free_flow_time_min"].fillna(min_od).clip(lower=1.0)

    # 5. Calcul de la vitesse réelle et du TTI
    df_full["speed_kmh"] = (df_full["distance_km"] / (df_full["travel_time_min"] / 60.0)).round(2)
    # Bornes physiques urbaines : 5 km/h à 90 km/h
    df_full["speed_kmh"] = df_full["speed_kmh"].clip(lower=5.0, upper=90.0)

    df_full["tti"] = (df_full["travel_time_min"] / df_full["free_flow_time_min"]).round(3)
    df_full["tti"] = df_full["tti"].clip(lower=1.0, upper=4.5)

    # 6. Catégorisation de la congestion (standards CERTU / FHWA)
    conditions = [
        df_full["tti"] < 1.15,
        (df_full["tti"] >= 1.15) & (df_full["tti"] < 1.40),
        (df_full["tti"] >= 1.40) & (df_full["tti"] < 1.80),
        df_full["tti"] >= 1.80
    ]
    labels = ["FLUID", "MODERATE", "HEAVY", "CRITICAL"]
    df_full["congestion_level"] = np.select(conditions, labels, default="MODERATE")
    df_full["source_type"] = "HISTORICAL"

    # Colonnes finales
    final_cols = [
        "trajectory_id", "day_of_week", "day_index", "hour",
        "commune_orig", "commune_dest",
        "distance_km", "travel_time_min", "speed_kmh",
        "free_flow_time_min", "tti", "congestion_level",
        "is_weekend", "source_type"
    ]
    df_clean = df_full[final_cols]

    # 7. Sauvegarde Parquet partitionné par day_of_week (idempotent sans doublons)
    import shutil
    if PROCESSED_PARQUET_DIR.exists():
        shutil.rmtree(PROCESSED_PARQUET_DIR)
    PROCESSED_PARQUET_DIR.mkdir(parents=True, exist_ok=True)
    print(f"Sauvegarde du dataset Parquet partitionné dans {PROCESSED_PARQUET_DIR}...")
    df_clean.to_parquet(
        PROCESSED_PARQUET_DIR,
        partition_cols=["day_of_week"],
        index=False,
        engine="pyarrow",
        compression="snappy"
    )

    print("=== Nettoyage Waze terminé avec succès ! ===")
    print(f"Total observations : {len(df_clean):,}")
    print(f"Distance moyenne : {df_clean['distance_km'].mean():.2f} km (min: {df_clean['distance_km'].min():.2f}, max: {df_clean['distance_km'].max():.2f})")
    print(f"Temps de trajet moyen : {df_clean['travel_time_min'].mean():.2f} min (min: {df_clean['travel_time_min'].min():.2f}, max: {df_clean['travel_time_min'].max():.2f})")
    print(f"Vitesse moyenne globale : {df_clean['speed_kmh'].mean():.2f} km/h")
    print(f"TTI moyen global : {df_clean['tti'].mean():.3f}")
    print(f"Répartition de la congestion :")
    for lvl, count in df_clean["congestion_level"].value_counts().items():
        pct = (count / len(df_clean)) * 100
        print(f"  - {lvl:<10} : {count:>6,} ({pct:.1f}%)")

    return df_clean

if __name__ == "__main__":
    clean_and_normalize_waze()
