# Architecture Technique Globale — SmartTraffic AI

## 1. Vue d'Ensemble du Système

**SmartTraffic AI** est une plateforme Smart City modulaire organisée en 6 couches principales :

```text
+---------------------------------------------------------------------------------------------------+
| 1. SOURCES HÉTÉROGÈNES & EXTRACTEURS (data_engineering/)                                          |
|  - Waze Historical Casablanca XLSX (73 920 profils / 22 communes)                                 |
|  - Geofabrik OpenStreetMap Maroc PBF (244.8 Mo -> couches routières, 250 parkings, 50 PMR, graphe) |
|  - Casa Transport GTFS (154 arrêts, T1–T4, BW1–BW2) & NARSA Accidents (2022–2024 XLSX)            |
|  - Flux Live API : Open-Meteo (Météo + Qualité de l'Air CAMS), OSRM/OSM.de, Photon, TomTom        |
+---------------------------------------------------------------------------------------------------+
                                                 |
                                                 v
+---------------------------------------------------------------------------------------------------+
| 2. DATA ENGINEERING & INFRASTRUCTURE BIG DATA (bigdata/)                                          |
|  - Catalogue gouverné SHA-256 (`dataset_manager.py`) & 15 règles qualité (`data_quality.py`: 100%)|
|  - Hadoop HDFS 2.9.2 Medallion : `/smarttraffic/{raw,bronze,silver,gold,analytics,ml,models}`     |
|  - MapReduce Streaming (528 agrégations), YARN, PySpark 2.4.3 (3 étages), Apache Hive             |
|  - Apache Kafka KRaft streaming (`kafka_streaming.py` + buffer JSONL) & DAG Airflow 2.x           |
+---------------------------------------------------------------------------------------------------+
                                                 |
                         +-----------------------+-----------------------+
                         |                                               |
                         v                                               v
+---------------------------------------+       +---------------------------------------------------+
| 3. IA, XAI, GNN & MLOPS               |       | 4. BASES DE DONNÉES HYBRIDES                      |
|  - Champion HistGradientBoosting      |       |  - MongoDB 7.0 : users (Argon2+JWT), favoris,     |
|    R² 0.8697 | RMSE 1.216 | MAPE 13.9%|       |    signalements citoyens, KPI communaux (22)      |
|  - SHAP TreeExplainer + Spatial-GCN   |       |  - PostgreSQL + PostGIS (profil `gis` + GIST +    |
|  - MLflow SQLite (`mlflow.db`)        |       |    repli géodésique Haversine sur OSM JSON)       |
|  - Risque accident & Vision (privacy) |       +---------------------------------------------------+
+---------------------------------------+                                |
                         |                                               |
                         +-----------------------+-----------------------+
                                                 v
+---------------------------------------------------------------------------------------------------+
| 5. BACKEND FASTAPI (`backend/app/main.py` — Port 8000)                                            |
|  - 9 routeurs REST (`/api/traffic`, `/predictions`, `/routes`, `/analytics`, `/weather`,          |
|    `/geocoding`, `/auth`, `/admin`, `/smart-city` (16 endpoints)) + WebSocket `/api/traffic/ws`   |
+---------------------------------------------------------------------------------------------------+
                                                 |
                                                 v
+---------------------------------------------------------------------------------------------------+
| 6. FRONTEND REACT 18 + TYPESCRIPT + TAILWIND + LEAFLET + RECHARTS (`frontend/` — Port 3000)       |
|  - 9 vues principales : Vue Contrôle, Carte Trafic, Studio IA, Itinéraires, Analytique & HDFS,    |
|    Smart City Hub, Data & MLOps, Cluster Big Data, Supervision + PWA mobile-first & Mode Sombre   |
+---------------------------------------------------------------------------------------------------+
```

## 2. Partitionnement des Responsabilités Données
- **MongoDB 7.0 (`smarttraffic_db`)** : comptes utilisateurs (`Argon2` + JWT), itinéraires favoris, signalements citoyens temps réel, KPI analytiques agrégés (`analytics_communes_kpi`, `analytics_city_hourly`).
- **PostgreSQL / PostGIS (`database/postgis/schema.sql`, profil Docker `gis`)** : géométries routières SRID 4326, index spatiaux `GIST`, requêtes `ST_DWithin` pour parkings OSM et zones à risque, avec repli géodésique Haversine automatique si PostGIS est arrêté.
- **Hadoop HDFS + Parquet Snappy (`dataset/processed/traffic/`)** : stockage colonnaire partitionné par `day_of_week` (73 920 lignes exactes).
