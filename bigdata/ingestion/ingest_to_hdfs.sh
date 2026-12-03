#!/bin/bash
# ==============================================================================
# SmartTraffic AI — Script d'Ingestion HDFS & Création d'Arborescence Data Lake
# Conforme aux 3 chapitres du cours Big Data (HDFS, Stockage 3V, Cluster Docker)
# ==============================================================================
set -e

echo "=== [SmartTraffic AI] Début de l'ingestion des datasets vers Hadoop HDFS ==="

# 1. Vérification du SafeMode et libération si actif
echo "[1/6] Vérification de l'état SafeMode du NameNode..."
hdfs dfsadmin -safemode get || true
hdfs dfsadmin -safemode leave || true

# 2. Création de l'arborescence complète normalisée
echo "[2/6] Création de l'arborescence standardisée /smarttraffic dans HDFS..."
hdfs dfs -mkdir -p /smarttraffic/raw/traffic
hdfs dfs -mkdir -p /smarttraffic/raw/weather
hdfs dfs -mkdir -p /smarttraffic/raw/gtfs
hdfs dfs -mkdir -p /smarttraffic/raw/accidents
hdfs dfs -mkdir -p /smarttraffic/raw/osm
hdfs dfs -mkdir -p /smarttraffic/processed/traffic
hdfs dfs -mkdir -p /smarttraffic/processed/weather
hdfs dfs -mkdir -p /smarttraffic/processed/gtfs
hdfs dfs -mkdir -p /smarttraffic/analytics/commune_kpi
hdfs dfs -mkdir -p /smarttraffic/analytics/hourly_traffic
hdfs dfs -mkdir -p /smarttraffic/analytics/traffic_statistics
hdfs dfs -mkdir -p /user/hive/warehouse

# 3. Ingestion Waze Traffic (Données Semi-structurées)
echo "[3/6] Ingestion du dataset Waze Casablanca vers /smarttraffic/raw/traffic/..."
WAZE_SRC=$(find /dataset/raw -name "Dataset for traffic analysis in Casablanca, Morocco.xlsx" | head -n 1)
if [ -n "$WAZE_SRC" ]; then
    hdfs dfs -put -f "$WAZE_SRC" /smarttraffic/raw/traffic/waze_casablanca.xlsx
    echo "  -> Waze ingéré : /smarttraffic/raw/traffic/waze_casablanca.xlsx"
else
    echo "  [AVERTISSEMENT] Dataset Waze non trouvé sous /dataset/raw"
fi

# 4. Ingestion Open-Meteo 2024 (Série temporelle structurée)
echo "[4/6] Ingestion des relevés météorologiques 2024..."
if [ -f "/dataset/raw/open-meteo-33.57N7.58W44m.csv" ]; then
    hdfs dfs -put -f /dataset/raw/open-meteo-33.57N7.58W44m.csv /smarttraffic/raw/weather/open_meteo_2024.csv
    echo "  -> Météo ingérée : /smarttraffic/raw/weather/open_meteo_2024.csv"
fi

# 5. Ingestion GTFS Casatramway & Statistiques Accidents
echo "[5/6] Ingestion GTFS Tramway et Statistiques Accidents..."
for f in /dataset/raw/gtfs-tramway/*.txt; do
    if [ -f "$f" ]; then
        hdfs dfs -put -f "$f" /smarttraffic/raw/gtfs/
    fi
done
for f in /dataset/raw/statistiqes_accidents_*.xlsx; do
    if [ -f "$f" ]; then
        hdfs dfs -put -f "$f" /smarttraffic/raw/accidents/
    fi
done

# 6. Attribution des permissions et rapport des volumes
echo "[6/6] Attribution des permissions POSIX HDFS et calcul des volumes..."
hdfs dfs -chmod -R 777 /smarttraffic /user/hive/warehouse

echo "=== Synthèse des volumes stockés sous HDFS /smarttraffic ==="
hdfs dfs -count -q -h /smarttraffic/raw
hdfs dfs -ls -R /smarttraffic/raw
echo "=== Ingestion HDFS SmartTraffic AI terminée avec succès ! ==="
