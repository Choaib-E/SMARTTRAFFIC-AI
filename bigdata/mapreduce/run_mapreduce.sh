#!/bin/bash
# ==============================================================================
# SmartTraffic AI — Script de Lancement Hadoop MapReduce Streaming
# Exécution du traitement distribué sur YARN via hadoop-streaming.jar
# ==============================================================================
set -e

echo "=== [SmartTraffic AI] Lancement du Job Hadoop MapReduce Streaming ==="

HADOOP_STREAMING_JAR=$(find /usr/local/hadoop/share/hadoop/tools/lib/ -name "hadoop-streaming*.jar" | head -n 1)

if [ -z "$HADOOP_STREAMING_JAR" ]; then
    echo "Erreur : hadoop-streaming.jar introuvable dans l'installation Hadoop !"
    exit 1
fi

INPUT_HDFS="/smarttraffic/processed/traffic_csv"
OUTPUT_HDFS="/smarttraffic/analytics/mapreduce_commune_hourly"

# 1. Nettoyage de l'output précédent
hdfs dfs -rm -r -f $OUTPUT_HDFS || true

# 2. Exécution du job MapReduce sur YARN
echo "Soumission du job MapReduce sur le ResourceManager YARN..."
hadoop jar "$HADOOP_STREAMING_JAR" \
    -D mapreduce.job.name="SmartTraffic-MapReduce-CommuneHourly" \
    -D mapreduce.job.reduces=2 \
    -files /bigdata/mapreduce/mapper_commune_traffic.py,/bigdata/mapreduce/reducer_commune_traffic.py \
    -mapper "python3 mapper_commune_traffic.py" \
    -reducer "python3 reducer_commune_traffic.py" \
    -input "$INPUT_HDFS" \
    -output "$OUTPUT_HDFS"

echo "=== Job MapReduce terminé avec succès sur Hadoop/YARN ! ==="
echo "Aperçu des résultats sous HDFS $OUTPUT_HDFS :"
hdfs dfs -cat "$OUTPUT_HDFS/part-*" | head -n 25
