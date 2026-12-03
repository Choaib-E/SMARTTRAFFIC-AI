# Documentation API REST & WebSocket — SmartTraffic AI

Serveur FastAPI sur `http://127.0.0.1:8000` (Swagger OpenAPI : `/docs`, proxy Vite `/api` depuis `http://127.0.0.1:3000`).

## 1. Nouveaux Endpoints Smart City, Data Engineering & MLOps (`/api/smart-city/*`)

| Méthode | Endpoint | Description |
|---|---|---|
| `GET` | `/api/smart-city/data-catalog` | Catalogue des 7 datasets (provenance, licence, taille, scope, SHA-256). |
| `POST` | `/api/smart-city/data-verify` | Recalcule les checksums SHA-256 et statuts de validation. |
| `POST` | `/api/smart-city/data-download/{dataset_id}` | Téléchargement sélectif contrôlé d'un dataset opt-in avec contrôle disque. |
| `GET` | `/api/smart-city/data-quality?refresh=false` | Rapport déclaratif de qualité (15 règles sur 4 datasets — score 100%). |
| `GET` | `/api/smart-city/shap-summary` | Importances globales SHAP (`TreeExplainer`) du champion `HistGradientBoosting`. |
| `GET` | `/api/smart-city/gnn-benchmark` | Métriques comparatives `Spatial-GCN-MLP` (`EXPERIMENTAL_BENCHMARK`). |
| `GET` | `/api/smart-city/mlflow-experiments` | Liste des runs et métriques enregistrés dans `machine_learning/mlflow.db`. |
| `GET` | `/api/smart-city/accident-risk` | Indice multi-facteurs de risque routier `[0..100]` par axe majeur. |
| `GET` | `/api/smart-city/computer-vision` | Statut du module Vision par Ordinateur & garanties Privacy-by-Design. |
| `GET` | `/api/smart-city/parkings` | 250 parkings OSM Casablanca ou filtre proximité `?lat=&lon=&radius_m=`. |
| `GET` | `/api/smart-city/accessibility` | 50 points d'accessibilité PMR extraits d'OSM PBF. |
| `GET` | `/api/smart-city/air-quality` | Qualité de l'air CAMS Open-Meteo (`EU AQI`, `PM2.5`, `PM10`, `NO2`, `O3`, `CO`). |
| `GET` | `/api/smart-city/road-quality` | Défauts de voirie priorisés depuis les signalements citoyens. |
| `GET` | `/api/smart-city/emergency-route` | Aide à la décision corridor secours (`DECISION_SUPPORT_ONLY`) via OSRM. |
| `GET` | `/api/smart-city/historical-explorer` | Agrégation dynamique des 73 920 profils Waze par commune, jour et heures. |
| `GET` | `/api/smart-city/city-comparison` | Comparaison multi-villes (Casablanca `DATA_VERIFIED`, autres `NOT_AVAILABLE`). |
| `GET` | `/api/smart-city/infra-architecture` | État consolidé Kafka, PostGIS, Airflow, HDFS Medallion & graphe OSM. |

## 2. Endpoints Historiques & Core Conservés (Rétrocompatibles)
- `/api/traffic/*` : `flow`, `incidents`, `summary`, `reports` (`GET`/`POST`/`vote`), `anomalies`, `simulate-what-if`, WebSocket `/api/traffic/ws`.
- `/api/predictions/*` : `predict`, `forecast`, `metrics`, `explainability`, `model-registry`.
- `/api/routes/*` : `calculate`, `transit`, `eco-calculate`, `multimodal`, `export/gpx`, `export/kml`, `favorites`.
- `/api/analytics/*` : `communes`, `city-barometer`, `heatmap`, `accidents-summary`, `executive-report`, `export/csv`.
- `/api/geocoding/*`, `/api/weather/*`, `/api/auth/*`, `/api/admin/*`.
