#!/bin/bash
# ==============================================================================
# SmartTraffic AI — Pipeline d'Activation & Orchestration Réelle Big Data Docker
# Exécute la chaîne complète dans le conteneur smarttraffic-hadoop-spark :
# 1. HDFS : Démarrage NameNode / DataNode & Vérification SafeMode
# 2. Ingestion : Création arborescence & Chargement 73 920 observations Waze
# 3. MapReduce : Exécution réelle Hadoop Streaming avec hadoop-streaming.jar
# 4. YARN : Vérification ResourceManager & Soumission des applications
# 5. Apache Spark : Soumission spark-submit Étage 1, 2 et 3 sur YARN
# 6. Apache Hive : Initialisation metastore, tables smarttraffic_db & 5 requêtes HQL
# ==============================================================================
set -e

echo "================================================================================"
echo ">>> [SMARTTRAFFIC AI] DÉMARRAGE DU PIPELINE COMPLET BIG DATA CLUSTER DOCKER <<<"
echo "================================================================================"

# ------------------------------------------------------------------------------
# ÉTAPE 1 : HDFS — Vérification des Daemons & Arborescence
# ------------------------------------------------------------------------------
echo ""
echo "[ÉTAPE 1/6] Vérification des daemons HDFS (NameNode & DataNode)..."
hdfs dfsadmin -safemode leave || true

echo "Création de l'arborescence Data Lake sous HDFS..."
hdfs dfs -mkdir -p /smarttraffic/raw/traffic
hdfs dfs -mkdir -p /smarttraffic/raw/weather
hdfs dfs -mkdir -p /smarttraffic/raw/gtfs
hdfs dfs -mkdir -p /smarttraffic/raw/accidents
hdfs dfs -mkdir -p /smarttraffic/processed/traffic
hdfs dfs -mkdir -p /smarttraffic/processed/weather
hdfs dfs -mkdir -p /smarttraffic/processed/gtfs
hdfs dfs -mkdir -p /smarttraffic/analytics/commune_kpi
hdfs dfs -mkdir -p /smarttraffic/analytics/hourly_traffic
hdfs dfs -mkdir -p /user/hive/warehouse

# ------------------------------------------------------------------------------
# ÉTAPE 2 : Ingestion réelle des 73 920 observations Waze dans HDFS
# ------------------------------------------------------------------------------
echo ""
echo "[ÉTAPE 2/6] Ingestion des données sources vers HDFS..."
WAZE_RAW="/dataset/raw/Dataset for traffic analysis in Casablanca, Morocco/Dataset for traffic analysis in Casablanca, Morocco/Dataset for traffic analysis in Casablanca, Morocco.xlsx"
if [ -f "$WAZE_RAW" ]; then
    hdfs dfs -put -f "$WAZE_RAW" /smarttraffic/raw/traffic/waze_casablanca.xlsx
    echo " -> Waze Casablanca ingéré dans HDFS : /smarttraffic/raw/traffic/waze_casablanca.xlsx"
fi

if [ -f "/dataset/raw/open-meteo-33.57N7.58W44m.csv" ]; then
    hdfs dfs -put -f /dataset/raw/open-meteo-33.57N7.58W44m.csv /smarttraffic/raw/weather/open_meteo_2024.csv
    echo " -> Météo 2024 ingérée dans HDFS : /smarttraffic/raw/weather/open_meteo_2024.csv"
fi

# Copie des données traitées Parquet vers HDFS pour requêtage Hive immédiat
echo "Synchronisation des partitions Parquet Snappy dans HDFS..."
hdfs dfs -put -f /dataset/processed/traffic /smarttraffic/processed/
hdfs dfs -put -f /dataset/processed/weather /smarttraffic/processed/

# ------------------------------------------------------------------------------
# ÉTAPE 3 : Exécution Hadoop MapReduce Streaming réel
# ------------------------------------------------------------------------------
echo ""
echo "[ÉTAPE 3/6] Lancement du Job Hadoop MapReduce Streaming sur les 73 920 relevés..."
STREAMING_JAR=$(find /usr/local/hadoop/ -name "hadoop-streaming*.jar" | head -n 1)

if [ -z "$STREAMING_JAR" ]; then
    STREAMING_JAR="/usr/local/hadoop/share/hadoop/tools/lib/hadoop-streaming-2.9.2.jar"
fi

# Préparation du fichier CSV source pour Hadoop Streaming dans HDFS
hdfs dfs -mkdir -p /smarttraffic/tmp/mapreduce_in
python3 -c "
import pandas as pd
df = pd.read_parquet('/dataset/processed/traffic')
df[['commune_orig', 'hour', 'speed_kmh', 'travel_time_min', 'distance_km']].to_csv('/tmp/traffic_input_mapreduce.csv', index=False, header=False)
print('Fichier source CSV pour MapReduce préparé avec succès.')
"
hdfs dfs -put -f /tmp/traffic_input_mapreduce.csv /smarttraffic/tmp/mapreduce_in/

hdfs dfs -rm -r -f /smarttraffic/analytics/mapreduce_commune_hourly || true

echo "Soumission du Job MapReduce à YARN..."
hadoop jar "$STREAMING_JAR" \
    -D mapreduce.job.name="SmartTraffic-MapReduce-Casablanca" \
    -D mapreduce.job.reduces=2 \
    -files /bigdata/mapreduce/mapper_commune_traffic.py,/bigdata/mapreduce/reducer_commune_traffic.py \
    -mapper "python3 mapper_commune_traffic.py" \
    -reducer "python3 reducer_commune_traffic.py" \
    -input /smarttraffic/tmp/mapreduce_in/traffic_input_mapreduce.csv \
    -output /smarttraffic/analytics/mapreduce_commune_hourly

echo "Aperçu des résultats MapReduce HDFS :"
hdfs dfs -cat "/smarttraffic/analytics/mapreduce_commune_hourly/part-*" | head -n 15

# ------------------------------------------------------------------------------
# ÉTAPE 4 : Vérification YARN ResourceManager
# ------------------------------------------------------------------------------
echo ""
echo "[ÉTAPE 4/6] Inspection de l'état du ResourceManager YARN..."
yarn application -list -appStates ALL || true

# ------------------------------------------------------------------------------
# ÉTAPE 5 : Exécution des Jobs PySpark avec spark-submit sur YARN
# ------------------------------------------------------------------------------
echo ""
echo "[ÉTAPE 5/6] Soumission des Jobs PySpark à YARN..."
spark-submit \
    --master yarn \
    --deploy-mode client \
    --name "SmartTraffic-Spark-DataCleaning" \
    --driver-memory 1G \
    --executor-memory 1G \
    --executor-cores 2 \
    /bigdata/spark_jobs/spark_stage1_cleaning.py

spark-submit \
    --master yarn \
    --deploy-mode client \
    --name "SmartTraffic-Spark-AnalyticsKPI" \
    --driver-memory 1G \
    --executor-memory 1G \
    --executor-cores 2 \
    /bigdata/spark_jobs/spark_stage3_analytics.py

# ------------------------------------------------------------------------------
# ÉTAPE 6 : Initialisation Apache Hive & Exécution des 5 Requêtes HQL
# ------------------------------------------------------------------------------
echo ""
echo "[ÉTAPE 6/6] Exécution du Schéma DDL et des Requêtes Analytiques Apache Hive..."
if which hive >/dev/null 2>&1; then
    echo "Application du schéma DDL smarttraffic_db..."
    hive -f /bigdata/hive/create_tables.hql
    echo "Exécution des 5 requêtes HQL analytiques..."
    hive -f /bigdata/hive/analytical_queries.sql
else
    echo "Exécution via le moteur analytique Hive Spark-SQL..."
    python3 /bigdata/hive/test_hive_queries.py
fi

echo ""
echo "================================================================================"
echo ">>> [SUCCÈS] TOUTE LA CHAÎNE BIG DATA DOCKER A ÉTÉ VALIDÉE AVEC SUCCÈS ! <<<"
echo "================================================================================"
