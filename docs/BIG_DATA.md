# Infrastructure Big Data & Medallion HDFS — SmartTraffic AI

## 1. Stack Distribuée (`docker-compose.yml` — Conteneur `smarttraffic-hadoop-spark`)

| Service | Port Hôte Windows | Port Interne | Rôle |
|---|---:|---:|---|
| HDFS NameNode UI | `9870` | `50070` | Interface Web & JMX HDFS |
| HDFS NameNode RPC | `9000` | `9000` | Stockage distribué `hdfs://namenode:9000` |
| HDFS DataNode UI | `9864` | `50075` | Blocs & datanode |
| YARN ResourceManager | `8088` | `8088` | Allocation ressources CPU / RAM |
| YARN NodeManager | `8042` | `8042` | Conteneurs YARN |
| Spark Master UI | `8080` | `8080` | Cluster Spark 2.4.3 |
| Spark Master RPC | `7077` | `7077` | Soumission PySpark |
| HiveServer2 Thrift / UI | `10000` / `10002` | `10000` / `10002` | Entrepôt SQL `smarttraffic_db` |

## 2. Architecture HDFS Medallion (`bigdata/scripts/setup_medallion_hdfs.sh`)
Toutes les zones ont été créées et synchronisées dans HDFS sous `/smarttraffic/` :
- `/smarttraffic/raw` : données brutes (Waze XLSX, Météo CSV, NARSA XLSX).
- `/smarttraffic/bronze` : ingestion brute normalisée.
- `/smarttraffic/silver` : données nettoyées sans doublons.
- `/smarttraffic/gold` : Parquet Snappy `73 920` observations partitionnées.
- `/smarttraffic/analytics` : KPI agrégés par commune et par heure.
- `/smarttraffic/ml` & `/smarttraffic/models` : features et artefacts d'entraînement.

## 3. Profils Docker Compose Optionnels
- **`bigdata`** : `mongodb` (`27018->27017`) + `hadoop-spark-cluster`.
- **`gis`** (optionnel) : `postgis/postgis:16-3.4-alpine` (`5432`, init `database/postgis/schema.sql`).
- **`streaming`** (optionnel) : `apache/kafka:3.7.0` KRaft (`9092`).
- **`fullstack`** : `backend` (`8000`) + `frontend` (`3000`).

Voir également [docs/BIGDATA_UNIVERSITY_GUIDE.md](BIGDATA_UNIVERSITY_GUIDE.md) et [docs/BIGDATA_FINAL_AUDIT.md](BIGDATA_FINAL_AUDIT.md).
