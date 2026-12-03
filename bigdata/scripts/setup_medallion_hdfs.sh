#!/bin/bash
# SmartTraffic AI — Architecture Medallion HDFS (Bronze / Silver / Gold / ML / Models)
set -e

echo "[Medallion HDFS] Création de l'arborescence structurée..."
hdfs dfs -mkdir -p /smarttraffic/raw/traffic
hdfs dfs -mkdir -p /smarttraffic/raw/weather
hdfs dfs -mkdir -p /smarttraffic/raw/gtfs
hdfs dfs -mkdir -p /smarttraffic/raw/accidents
hdfs dfs -mkdir -p /smarttraffic/bronze/traffic
hdfs dfs -mkdir -p /smarttraffic/bronze/weather
hdfs dfs -mkdir -p /smarttraffic/silver/traffic
hdfs dfs -mkdir -p /smarttraffic/silver/weather
hdfs dfs -mkdir -p /smarttraffic/silver/gtfs
hdfs dfs -mkdir -p /smarttraffic/gold/commune_kpi
hdfs dfs -mkdir -p /smarttraffic/gold/city_barometer
hdfs dfs -mkdir -p /smarttraffic/gold/road_graph
hdfs dfs -mkdir -p /smarttraffic/analytics
hdfs dfs -mkdir -p /smarttraffic/ml/features
hdfs dfs -mkdir -p /smarttraffic/models/champion

echo "[Medallion HDFS] Synchronisation Silver & Gold depuis Parquet vérifiés..."
if [ -d "/dataset/processed/traffic" ]; then
    hdfs dfs -put -f /dataset/processed/traffic/* /smarttraffic/silver/traffic/ 2>/dev/null || true
fi
if [ -f "/dataset/analytics/commune_kpi_summary.parquet" ]; then
    hdfs dfs -put -f /dataset/analytics/commune_kpi_summary.parquet /smarttraffic/gold/commune_kpi/
fi
if [ -f "/dataset/analytics/city_hourly_barometer.parquet" ]; then
    hdfs dfs -put -f /dataset/analytics/city_hourly_barometer.parquet /smarttraffic/gold/city_barometer/
fi
if [ -f "/dataset/processed/casablanca_road_graph.json" ]; then
    hdfs dfs -put -f /dataset/processed/casablanca_road_graph.json /smarttraffic/gold/road_graph/
fi

hdfs dfs -ls /smarttraffic
echo "[Medallion HDFS] Architecture Medallion synchronisée."
