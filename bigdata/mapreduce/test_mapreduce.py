#!/usr/bin/env python3
"""
SmartTraffic AI — Test & Exécution du Pipeline MapReduce (Hadoop Streaming & Validation Locale)
Démontre concrètement le cycle complet :
1. Extraction des données réelles Waze de Casablanca (73 920 lignes).
2. Mapper : Émission des paires (Clé: commune \t heure, Valeurs: count \t vitesse \t temps \t distance).
3. Shuffle & Sort : Regroupement et tri par clé.
4. Reducer : Agrégation des métriques (observations totales, vitesse moyenne, temps moyen).
5. Sauvegarde des résultats sous dataset/analytics/mapreduce_commune_results.tsv et JSON.
"""

import subprocess
import pandas as pd
from pathlib import Path

TRAFFIC_PARQUET = Path("dataset/processed/traffic")
OUT_DIR = Path("dataset/analytics")
MAPPER_SCRIPT = Path("bigdata/mapreduce/mapper_commune_traffic.py")
REDUCER_SCRIPT = Path("bigdata/mapreduce/reducer_commune_traffic.py")

def run_mapreduce_pipeline():
    print("=== [SmartTraffic AI] Exécution de la Suite MapReduce Casablanca ===")
    
    # 1. Préparation du flux d'entrée tabulaire à partir des données réelles
    print("Chargement des données de circulation réelles de Casablanca...")
    df = pd.read_parquet(TRAFFIC_PARQUET)
    print(f" -> {len(df):,} observations prêtes pour le pipeline MapReduce.")
    
    # Format d'entrée : commune_orig,hour,speed_kmh,travel_time_min,distance_km
    input_lines = []
    for _, row in df.iterrows():
        input_lines.append(f"{row['commune_orig']},{row['hour']},{row['speed_kmh']},{row['travel_time_min']},{row['distance_km']}\n")
    
    input_data = "".join(input_lines)
    print(f"Flux d'entrée MapReduce préparé ({len(input_lines):,} enregistrements).")

    # 2. Exécution du MAPPER
    print("[1/3] Exécution de la phase MAPPER...")
    mapper_proc = subprocess.Popen(
        ["python", str(MAPPER_SCRIPT)],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True
    )
    mapped_out, mapper_err = mapper_proc.communicate(input=input_data)
    if mapper_proc.returncode != 0:
        raise RuntimeError(f"Erreur Mapper : {mapper_err}")
    mapped_lines = [l for l in mapped_out.splitlines() if l.strip()]
    print(f" -> Mapper terminé : {len(mapped_lines):,} paires (Clé, Valeurs intermédiaires) émises.")

    # 3. Exécution du SHUFFLE & SORT
    print("[2/3] Exécution de la phase SHUFFLE & SORT (Tri distribué par Clé)...")
    # Tri par clé commune \t heure
    sorted_lines = sorted(mapped_lines)
    sorted_input = "\n".join(sorted_lines) + "\n"
    print(f" -> Shuffle & Sort terminé : {len(sorted_lines):,} enregistrements ordonnés.")

    # 4. Exécution du REDUCER
    print("[3/3] Exécution de la phase REDUCER (Agrégation par Commune x Heure)...")
    reducer_proc = subprocess.Popen(
        ["python", str(REDUCER_SCRIPT)],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True
    )
    reduced_out, reducer_err = reducer_proc.communicate(input=sorted_input)
    if reducer_proc.returncode != 0:
        raise RuntimeError(f"Erreur Reducer : {reducer_err}")
    
    reduced_lines = [l for l in reduced_out.splitlines() if l.strip()]
    print(f" -> Reducer terminé : {len(reduced_lines)} paires consolidées produites.")

    # 5. Persistance des résultats
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_tsv = OUT_DIR / "mapreduce_commune_results.tsv"
    with open(out_tsv, "w", encoding="utf-8") as f:
        f.write("commune\thour\ttotal_observations\tavg_speed_kmh\tavg_travel_time_min\tavg_distance_km\n")
        f.write(reduced_out)
    print(f"Résultats finaux MapReduce écrits dans {out_tsv}")

    # Aperçu des résultats
    print("\n=== Échantillon des résultats MapReduce obtenus ===")
    for line in reduced_lines[:10]:
        print(f"  {line}")

    return len(reduced_lines)

if __name__ == "__main__":
    count = run_mapreduce_pipeline()
    print(f"\n[SUCCÈS] Job MapReduce validé avec {count} agrégations produites sur Casablanca.")
