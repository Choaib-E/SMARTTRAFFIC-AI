# Pipelines Data Engineering & Qualité — SmartTraffic AI

## 1. Ingestion & Nettoyage (`bigdata/spark_jobs/clean_waze_traffic.py`)
1. Lecture des onglets horaires `0..23` et journaliers du classeur Excel Waze Casablanca (`73 920` observations).
2. Suppression de l'ancien dossier cible avant réécriture (`shutil.rmtree`) pour garantir l'absence de doublons Parquet lors de ré-exécutions successives.
3. Calcul du **Travel Time Index (TTI = `travel_time_min / free_flow_time_min`)**, normalisation des vitesses physiques (`[7.8..90.0] km/h`), classification (`FLUID`, `MODERATE`, `HEAVY`, `CRITICAL`), écriture Parquet Snappy partitionnée par `day_of_week`.

## 2. Extractions OpenStreetMap PBF (`data_engineering/extract_osm_smartcity.py`)
À partir de `dataset/raw/morocco-261126.osm.pbf` sur le polygone métropolitain du Grand Casablanca :
- `dataset/processed/casablanca_parkings.json` : **250 parkings** extraits (dont 7 avec capacité renseignée dans OSM).
- `dataset/processed/casablanca_road_graph.json` : **1 633 nœuds**, **1 200 arêtes**, **835 carrefours giratoires**, **97 ponts**, **33 tunnels**.
- `dataset/processed/casablanca_accessibility.json` : **50 points d'accessibilité PMR** (`wheelchair=*`).

## 3. Contrôle Qualité Déclaratif (`data_engineering/data_quality.py`)
Suite de **15 règles automatisées** couvrant 4 jeux de données, générant [`dataset/analytics/data_quality_report.json`](../dataset/analytics/data_quality_report.json) :
- `waze_casablanca_processed` (6 règles) : cardinalité exacte `73 920` lignes, `0` valeur nulle critique, plage horaire `[0..23]`, bornes physiques vitesse, `22` communes uniques, absence de ligne d'en-tête résiduelle `'COMMUNE'`.
- `communes_metadata` (3 règles) : `22` lignes communales valides.
- `open_meteo_2024` (3 règles) : `8 784` heures (année bissextile 2024 complète).
- `osm_smart_city_layers` (3 règles) : présence parkings (`250`), graphe (`>= 1 000` nœuds) et accessibilité PMR (`50`).
- **Résultat vérifié** : **100.0 % (15/15 PASSED)**.

## 4. Orchestration Airflow & Streaming Kafka
- **Airflow DAG** : [`bigdata/airflow/dags/smarttraffic_master_dag.py`](../bigdata/airflow/dags/smarttraffic_master_dag.py) (`smarttraffic_casablanca_medallion_pipeline`, `schedule_interval='0 2 * * *'`). Runtime Linux/Docker Airflow 2.x.
- **Kafka Streaming** : [`bigdata/kafka/kafka_streaming.py`](../bigdata/kafka/kafka_streaming.py) — 6 topics (`traffic_events`, `weather_events`, `accident_events`, `citizen_reports`, `transport_events`, `sensor_events`) avec déduplication par `event_id` et repli buffer JSONL hors-ligne (`dataset/kafka_buffer/`).
