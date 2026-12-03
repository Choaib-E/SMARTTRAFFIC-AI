#!/bin/bash
# ==============================================================================
# SmartTraffic AI — Script de Soumission des Jobs Spark sur YARN
# Exécute le pipeline 3 étages dans le cluster Hadoop/Spark conteneurisé
# ==============================================================================
set -e

echo "=== [SmartTraffic AI] Soumission des Jobs PySpark sur le Cluster YARN ==="

SPARK_SUBMIT="/usr/local/spark-2.4.3-bin-without-hadoop-scala-2.12/bin/spark-submit"

if [ ! -f "$SPARK_SUBMIT" ]; then
    SPARK_SUBMIT=$(which spark-submit || true)
fi

if [ -z "$SPARK_SUBMIT" ]; then
    echo "Erreur : spark-submit introuvable dans SPARK_HOME !"
    exit 1
fi

echo "[1/2] Lancement du Job Spark Étage 1 & 2 : Nettoyage et Normalisation..."
$SPARK_SUBMIT \
    --master yarn \
    --deploy-mode client \
    --name "SmartTraffic-Spark-Cleaning" \
    --driver-memory 1G \
    --executor-memory 1G \
    --executor-cores 2 \
    /bigdata/spark_jobs/spark_stage1_cleaning.py

echo "[2/2] Lancement du Job Spark Étage 3 : Agrégations Analytiques & KPI..."
$SPARK_SUBMIT \
    --master yarn \
    --deploy-mode client \
    --name "SmartTraffic-Spark-Analytics" \
    --driver-memory 1G \
    --executor-memory 1G \
    --executor-cores 2 \
    /bigdata/spark_jobs/spark_stage3_analytics.py

echo "=== Pipeline Apache Spark exécuté avec succès sur YARN ! ==="
