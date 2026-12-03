#!/bin/bash
# ==============================================================================
# SmartTraffic AI — Point d'entrée robuste pour le cluster Hadoop / YARN / Spark / Hive
# Corrige les blocages réseau/DNS, permissions spark-env, verrou Derby Hive et
# garantit l'écoute sur 0.0.0.0 pour la communication Docker & Windows Host.
# ==============================================================================

export HADOOP_HOME=${HADOOP_HOME:-/usr/local/hadoop}
export HADOOP_PREFIX=${HADOOP_PREFIX:-/usr/local/hadoop}
export HADOOP_CONF_DIR=${HADOOP_CONF_DIR:-/usr/local/hadoop/etc/hadoop}
export YARN_CONF_DIR=${YARN_CONF_DIR:-/usr/local/hadoop/etc/hadoop}
export SPARK_HOME=${SPARK_HOME:-/usr/local/spark-2.4.3-bin-without-hadoop-scala-2.12}
export SPARK_PREFIX=${SPARK_PREFIX:-/usr/local/spark}
export HIVE_HOME=${HIVE_HOME:-/usr/local/apache-hive-2.3.5-bin}
export JAVA_HOME=${JAVA_HOME:-/usr/lib/jvm/java-8-openjdk-amd64}
export SPARK_MASTER_HOST=${SPARK_MASTER_HOST:-0.0.0.0}

echo "[SmartTraffic Docker] Initialisation du cluster Big Data..."

# 1. Garantir la résolution DNS locale du hostname et localhost (évite UnknownHostException)
if ! grep -q "127.0.0.1.*localhost" /etc/hosts; then
    echo "127.0.0.1 localhost" >> /etc/hosts
fi
if [ -n "$HOSTNAME" ] && ! getent hosts "$HOSTNAME" >/dev/null 2>&1; then
    echo "127.0.0.1 $HOSTNAME" >> /etc/hosts
fi

# 2. Nettoyage des fichiers PID obsolètes et verrous Derby Hive
rm -f /tmp/*.pid
rm -f /metastore_db/*.lck 2>/dev/null || true

# 3. Chargement des environnements Hadoop & Spark (en mode source sans erreur de permission)
if [ -f "$HADOOP_PREFIX/etc/hadoop/hadoop-env.sh" ]; then
    # shellcheck disable=SC1090
    source "$HADOOP_PREFIX/etc/hadoop/hadoop-env.sh"
fi
if [ -f "$SPARK_HOME/conf/spark-env.sh" ]; then
    chmod +x "$SPARK_HOME/conf/spark-env.sh" 2>/dev/null || true
    # shellcheck disable=SC1090
    source "$SPARK_HOME/conf/spark-env.sh"
fi

# 4. Vérification des répertoires HDFS persistés dans le volume hadoop_data
mkdir -p /usr/local/hadoop/dfs/name /usr/local/hadoop/dfs/data /usr/local/hadoop/tmp
if [ ! -d "/usr/local/hadoop/dfs/name/current" ]; then
    echo "[SmartTraffic Docker] Volume HDFS vierge détecté -> Formatage initial du NameNode..."
    "$HADOOP_PREFIX/bin/hdfs" namenode -format -nonInteractive
fi

# 5. Démarrage SSH (requis par start-dfs.sh / start-yarn.sh)
service ssh start

# 6. Démarrage HDFS (NameNode 9000/50070, DataNode 50075, SecondaryNameNode)
echo "[SmartTraffic Docker] Démarrage de HDFS..."
"$HADOOP_PREFIX/sbin/start-dfs.sh"

echo "[SmartTraffic Docker] Attente du NameNode RPC sur localhost:9000..."
for i in $(seq 1 30); do
    if nc -z localhost 9000 2>/dev/null; then
        break
    fi
    sleep 1
done

"$HADOOP_PREFIX/bin/hdfs" dfsadmin -safemode wait || true

# Création idempotente des répertoires de base Hive/SmartTraffic dans HDFS
"$HADOOP_PREFIX/bin/hdfs" dfs -mkdir -p /tmp /user/hive/warehouse /smarttraffic/raw /smarttraffic/processed /smarttraffic/analytics 2>/dev/null || true
"$HADOOP_PREFIX/bin/hdfs" dfs -chmod -R 777 /tmp /user/hive/warehouse 2>/dev/null || true

# 7. Démarrage YARN (ResourceManager 8088/8032, NodeManager 8042)
echo "[SmartTraffic Docker] Démarrage de YARN..."
"$HADOOP_PREFIX/sbin/start-yarn.sh"

# 8. Démarrage Spark Standalone Master (7077 / UI 8080) & Worker
echo "[SmartTraffic Docker] Démarrage d'Apache Spark Master (7077/8080) & Worker..."
"$SPARK_HOME/sbin/start-master.sh" --host 0.0.0.0 --port 7077 --webui-port 8080 || true
"$SPARK_HOME/sbin/start-slave.sh" spark://127.0.0.1:7077 || true

# 9. Démarrage HiveServer2 (port Thrift 10000 / UI 10002)
if [ -x "$HIVE_HOME/bin/hiveserver2" ]; then
    echo "[SmartTraffic Docker] Démarrage d'Apache HiveServer2 (10000/10002)..."
    nohup "$HIVE_HOME/bin/hiveserver2" \
        --hiveconf hive.server2.thrift.bind.host=0.0.0.0 \
        --hiveconf hive.server2.thrift.port=10000 \
        --hiveconf hive.server2.webui.port=10002 \
        >/tmp/hiveserver2.log 2>&1 &
fi

echo "[SmartTraffic Docker] Cluster prêt. Processus JVM actifs :"
jps || true

# Boucle de maintien propre
trap 'echo "[SmartTraffic Docker] Arrêt gracieux..."; "$SPARK_HOME/sbin/stop-all.sh" || true; "$HADOOP_PREFIX/sbin/stop-yarn.sh" || true; "$HADOOP_PREFIX/sbin/stop-dfs.sh" || true; exit 0' SIGTERM SIGINT

tail -f /dev/null &
wait $!
