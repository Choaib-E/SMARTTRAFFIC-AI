# RAPPORT TECHNIQUE COMPLET — SMARTTRAFFIC AI (CASABLANCA)

> **Statut du document** : Référentiel technique vérifié sur le dépôt (branche `finalization/pre-production-ready`)  
> **Mise en production / Hébergement** : **NON DÉPLOYÉ** — en attente de validation des tests pré-production et de levée des réserves documentées.

---

## 1. Présentation générale

- **Nom du projet** : **SmartTraffic AI** (`Casablanca V2` / API `v1.0.0`).
- **Objectifs** :
  - Fournir une plateforme de surveillance, d’analyse spatio-temporelle, de simulation et de prédiction du trafic routier centrée sur le **Grand Casablanca (Maroc)**, avec capacité de cartographie mondiale.
  - Unifier données routières (OpenStreetMap), transport public (GTFS Casatramway/Casabusway), météorologie et qualité de l’air (Open-Meteo / CAMS), signalements citoyens et pipelines Big Data/ML dans une interface web interactive et mobile.
- **Problématique** : La congestion urbaine à Casablanca varie fortement selon les axes, les créneaux horaires (pics matin/soir) et les incidents ponctuels, tout en souffrant d’une fragmentation entre données historiques, données routières statiques, transport collectif et outils d’aide à la décision.
- **Contexte Smart City** : Plateforme d’aide à la décision urbaine (Digital Twin 2D/3D, qualité de l’air, parkings OSM, accessibilité PMR, calcul d’itinéraires multimodaux et éco-responsables, corridors prioritaires de secours).
- **Périmètre géographique** : **22 communes du Grand Casablanca** (bbox `[[33.4000, -7.7800], [33.7200, -7.3500]]`, centre `[33.5731, -7.5898]`), étendu au routage et géocodage mondiaux via OSRM et Photon/Nominatim.
- **Utilisateurs visés** :
  - Opérateurs de mobilité / analystes Smart City (supervision, Data Viz Lab, simulateur What-If, corridor d’urgence).
  - Conducteurs et usagers urbains (itinéraires, guidage vocal, bilans CO₂ WLTP, signalements citoyens).
  - Équipes Data Engineering & MLOps (audit catalogue datasets, MLflow, SHAP, cluster Hadoop/Spark).
- **Fonctionnalités principales** : Cartographie 2D/3D hybride, prédiction de temps de trajet et vitesse par ML (`HistGradientBoosting`) avec intervalles de confiance à 95 %, explicabilité SHAP, heatmap 7j × 24h, calculateur d’itinéraires multimodal/éco, portail Smart City Hub, laboratoire d’analytique territoriale et tableau Big Data Hadoop/YARN/Spark/Hive.

---

## 2. Architecture globale

SmartTraffic AI suit une architecture découplée **SPA Frontend (React/Vite)** ↔ **API REST & WebSocket (FastAPI)** ↔ **Couches Données, ML et Big Data** :

- **Architecture Frontend** (`frontend/`) : Application React 18 + TypeScript compilée par Vite 5. En développement, le serveur Vite (`:3000`) proxifie les appels `/api` vers FastAPI (`:8000`). En production (Vercel), `vercel.json` réécrit `/api/(.*)` vers le backend Render. L’interface adopte une architecture visuelle en 3 couches (`PageBackground` + voile adaptatif Dark/Light + panneaux lisibles sur Top Bar, Sidebar, tiroir mobile et contenu).
- **Architecture Backend** (`backend/app/`) : API asynchrone FastAPI organisée en 9 routeurs REST/WebSocket sous `/api`, s’appuyant sur des services métier (`routing_service`, `analytics_service`, `tomtom_client`, `geocoding_service`, `air_quality_service`, `weather_service`, `citizen_reports_service`, `coverage_service`) et des connecteurs MongoDB (`motor`) / PostGIS optionnel (`psycopg2`).
- **Organisation des données** :
  - **Temps réel / applicatif** : MongoDB 7.0 (`users`, `analytics_communes_kpi`, `analytics_city_hourly`, favoris, signalements citoyens).
  - **Analytique & ML** : Fichiers Parquet Snappy (`dataset/processed/traffic/`), artefacts JSON/Joblib (`machine_learning/models/`), base SQLite MLflow (`machine_learning/mlflow.db`).
  - **Référentiels géospatiaux** : Extrait OpenStreetMap (`morocco-261126.osm.pbf`), GTFS Casatramway (`gtfs-tramway/`), extractions JSON (`casablanca_parkings.json`, `casablanca_road_graph.json`, `casablanca_accessibility.json`).
  - **Cluster Big Data** : Conteneur Docker `smarttraffic-hadoop-spark` (HDFS + YARN + Spark 2.4.3 + Hive 2.3.5).

```mermaid
flowchart LR
  User["Navigateur Desktop / Tablette / Smartphone"] --> Vite["Frontend React + Vite (3000)"]
  Vite -->|REST /api & WS /api/traffic/ws| FastAPI["Backend FastAPI + Uvicorn (8000)"]
  FastAPI -->|Motor Async| Mongo["MongoDB 7.0 (27018)"]
  FastAPI -->|Joblib / JSON / Parquet| ML["ML HistGB + SHAP + MLflow SQLite"]
  FastAPI -->|JMX / REST Probe| BigData["Docker Hadoop HDFS (9870) / YARN (8088) / Spark (8080) / Hive"]
  FastAPI -->|Repli géodésique Haversine ou DSN| PostGIS["PostgreSQL / PostGIS (optionnel)"]
  FastAPI -->|HTTPS| Ext["OSRM / Photon / Open-Meteo & CAMS / TomTom (si clé)"]
  Vite -->|Tuiles publiques sans clé| Tiles["ESRI World Imagery & Reference / OSM / OpenFreeMap / OpenTopoMap"]
```

---

## 3. Technologies utilisées (vérifiées dans le dépôt)

| Catégorie | Technologies réellement présentes | Rôle dans le projet |
|---|---|---|
| **Langages** | TypeScript (`^5.6.3`), Python (`3.12`), SQL / HQL, Bash | Frontend SPA, API/ML/ETL, requêtes PostGIS & Hive, scripts cluster |
| **Frontend** | React (`^18.3.1`), Vite (`^5.4.11`), TailwindCSS (`^3.4.15`), Framer Motion (`^11.18.2`), Lucide React (`^1.16.0`) | Interface modulaire responsive 12 vues, animations respectant `prefers-reduced-motion`, PWA (`manifest.json`, `sw.js`) |
| **Cartographie** | MapLibre GL (`^4.7.1`), Leaflet (`^1.9.4`), `@types/leaflet` (`^1.9.14`) | Scènes 2D/3D WebGL (bâtiments 3D, pitch/bearing, flux animé) & cartes interactives Leaflet avec repli automatique |
| **Visualisation** | Recharts (`^2.13.0`), SVG personnalisé (Sankey TTI, diagramme pipeline, graphe spatial) | Graphiques temporels, baromètres, régressions OLS, barres SHAP et matrices 7j×24h |
| **Backend** | FastAPI (`>=0.110.0`), Uvicorn (`>=0.28.0`), Pydantic (`>=2.6.0`), HTTPX (`>=0.27.0`), PyJWT (`>=2.8.0`), Argon2-cffi (`>=23.1.0`) | Exposition API REST/WebSocket, validation des schémas, appels HTTP asynchrones, JWT HS256 & hachage Argon2 |
| **Bases de données** | MongoDB 7.0 (`motor`, `pymongo`), SQLite (`mlflow.db`), PostgreSQL/PostGIS (`schema.sql`, connecteur optionnel) | Persistance utilisateurs, KPI, signalements, tracking MLflow, schéma spatial GIST |
| **Data & Big Data** | Pandas (`>=2.2.0`), PyArrow (`>=15.0.0`), Osmium (`>=4.0.0`), OpenPyXL (`>=3.1.2`), Hadoop `2.9.2` (HDFS/YARN/MapReduce), Spark `2.4.3`, Hive `2.3.5` | Nettoyage Parquet Snappy, parsing `.osm.pbf` et Excel NARSA, pipeline MapReduce/Spark/Hive dans `choaib-image` |
| **Orchestration / Stream** | Apache Kafka (`kafka_streaming.py`), Apache Airflow (`smarttraffic_master_dag.py`) | Modules préparés avec repli local (tampon JSONL pour Kafka, DAG Linux prêt pour Airflow) |
| **Machine Learning** | Scikit-learn (`>=1.4.0`), XGBoost (`>=2.0.0`), Joblib (`>=1.3.0`), SHAP (`shap_global_summary.json`), MLflow | Entraînement/inférence `HistGradientBoostingRegressor`, benchmark GNN, explicabilité locale/globale |
| **Déploiement & Tests** | Docker & Docker Compose, Render (`render.yaml`), Vercel (`vercel.json`), Pytest (`>=8.0.0`), scripts E2E Python | Conteneurisation locale, configuration PaaS cible, suite de validation |
| **Services externes** | ESRI ArcGIS REST Tiles, OpenStreetMap, OpenFreeMap, OpenTopoMap, OSRM, Photon Komoot, Open-Meteo/CAMS, TomTom (optionnel) | Tuiles cartographiques, routage routier/piéton/vélo, géocodage, météo/qualité d’air, trafic live optionnel |

---

## 4. Structure du projet

```text
SMARTTRAFFIC AI/
├── backend/app/
│   ├── main.py                  # Point d'entrée FastAPI, CORS, lifespan MongoDB & contrôle sécurité prod
│   ├── core/                    # config.py (env, CORS, JWT), security.py (Argon2 + JWT)
│   ├── api/deps.py              # Dépendance OAuth2 Bearer & contrôle rôles USER/ADMIN
│   ├── api/v1/routers/          # 9 routeurs REST + WebSocket (/auth, /traffic, /predictions, /routes, /weather, /analytics, /admin, /geocoding, /smart-city)
│   ├── database/                # mongodb.py (Motor async), postgis.py (PostGIS + repli Haversine)
│   ├── models/schemas.py        # Contrats Pydantic requêtes/réponses
│   └── services/                # Logique métier (routage OSRM/ML, analytique, client TomTom, météo, CAMS, géocodage)
├── frontend/
│   ├── public/images/           # Copie servie des 12 photos de Casablanca (/images/...)
│   ├── src/config/              # mapConfig.ts (tuiles sans clé), pageBackgrounds.ts, casablancaCommunes.ts
│   ├── src/components/          # PageBackground, Header, Sidebar, BottomNav, CasablancaRealMap, TrafficMap, CommunesLabMap, modales & UI
│   ├── src/pages/               # 11 composants pages (+ onglet Carte Monde dans App.tsx)
│   └── src/services/api.ts      # Client HTTP centralisé + gestion token Bearer
├── machine_learning/
│   ├── training/train_models.py # Entraînement comparatif Ridge / RandomForest / HistGradientBoosting
│   ├── prediction/predictor.py  # Inférence + intervalles de confiance 95%
│   ├── models_gnn/              # st_gnn_benchmark.py (Spatial-GCN expérimental)
│   ├── risk/ & vision/          # Calcul indice de risque routier & module d'analyse vision (CV)
│   └── models/                  # traffic_model.joblib, metrics.json, gnn_benchmark.json, shap_global_summary.json
├── bigdata/                     # Config XML Hadoop/YARN, jobs Spark, MapReduce, Hive HQL/SQL, Kafka, DAG Airflow, scripts Docker
├── data_engineering/            # dataset_manager.py, data_quality.py, extract_osm_smartcity.py
├── database/postgis/schema.sql  # DDL PostGIS (4 tables + index GIST)
├── dataset/                     # Raw, processed Parquet/JSON, analytics_report, datasets_catalog.json
├── images/                      # 12 photographies originales de Casablanca
├── tests/                       # Suites pytest et scripts de vérification E2E / Scénarios / Big Data
├── docker-compose.yml           # MongoDB 7.0, cluster Hadoop/Spark, profils fullstack backend/frontend
├── render.yaml & vercel.json    # Cibles de déploiement backend Render & frontend Vercel
```

---

## 5. Fonctionnalités détaillées des 12 modules

| Module / Onglet | Objectif | Fonctionnalités clés | Données & API utilisées | Composants principaux | État réel |
|---|---|---|---|---|---|
| **1. Vue Contrôle** (`dashboard`) | Synthèse temps réel & lancement visuel | Carte 2D/3D Casablanca, HUD KPI vitesse/congestion, météo, incidents, lancement rapide 6 modules | `/traffic/flow`, `/traffic/incidents`, `/traffic/reports`, `/weather/current`, `/analytics/transit-network`, `/smart-city/air-quality`, `/smart-city/parkings` | `DashboardPage.tsx`, `CasablancaRealMap.tsx` | **Terminé** |
| **2. Carte 2D / 3D** (`digitaltwin`) | Jumeau numérique géographique interactif | Bascule 2D/3D, 9 modes visuels, bâtiments OSM 3D, véhicules animés, zones caméra, recherche OSM | `/traffic/flow`, `/traffic/incidents`, `/smart-city/road-graph`, `/smart-city/parkings`, `/smart-city/accident-risk`, `/geocoding/search` | `DigitalTwinPage.tsx`, `CasablancaRealMap.tsx` | **Terminé** |
| **3. Simulateur** (`simulator`) | Simulation *What-If* de congestion et déviation | Fermeture d’axe, variation demande %, scénario météo, calcul déviations et impact temps/vitesse | `POST /traffic/simulate-what-if`, `/smart-city/road-graph` | `TrafficSimulatorPage.tsx`, `CasablancaRealMap.tsx` | **Terminé** |
| **4. Heatmap 24h** (`heatmap`) | Cartographie spatio-temporelle multi-couches | Animation 0h–23h sur 7 jours, filtres par commune et 6 couches (congestion, densité, risques, parkings, air) | `/analytics/heatmap`, `/analytics/communes`, `/smart-city/parkings`, `/smart-city/accident-risk`, `/smart-city/air-quality` | `TrafficHeatmapPage.tsx` | **Terminé** |
| **5. IA & SHAP** (`predictions`) | Prédiction O-D & explicabilité locale/globale | Formulaire O-D, prédiction temps/vitesse + IC 95 %, courbe prévision 24h, benchmark ML & barres SHAP | `POST /predictions/predict`, `POST /predictions/forecast`, `/predictions/models-metrics`, `/smart-city/shap-summary`, `/smart-city/gnn-benchmark` | `PredictionsPage.tsx`, `CasablancaRealMap.tsx` | **Terminé** |
| **6. Itinéraires** (`routes`) | Calcul d’itinéraires intelligent & guidage | Modes voiture/vélo/marche, étapes (waypoints), GPS turn-by-turn + synthèse vocale, éco-bilan CO₂ WLTP, intermodal P+R + Tramway/Busway enrichi (marche, attente GTFS, correspondances, flag PMR, comparateur multi-modes), export GPX/KML, favoris | `POST /routes/calculate`, `/routes/eco-calculate`, `/routes/multimodal`, `/routes/export/{gpx,kml}`, `/routes/favorites`, `/geocoding/*` | `RoutesPage.tsx`, `TrafficMap.tsx` | **Terminé** |
| **7. Smart City Hub** (`smartcity`) | Explorateur thématique urbain intégré | 6 sous-modules (Air CAMS, Parkings OSM, Tramway GTFS 6 lignes / 154 stations animé + recherche rapide & fly-to, Risques/PMR, Corridor Secours, Explorer 73 920 profils + multi-villes), vue 2D Hybride + 3D/Rotation, contrôles `MapLayerManager` & `DataOriginBadge` (8 statuts) | `/smart-city/{air-quality,parkings,accident-risk,road-quality,accessibility,emergency-route,historical-explorer,city-comparison,assistant-query}`, `/analytics/transit-network` | `SmartCityHubPage.tsx`, `CasablancaRealMap.tsx`, `MapLayerManager.tsx` | **Terminé (corrigé)** |
| **8. Data Visualization Lab** (`analytics`) | Laboratoire d’analyse territoriale 22 communes | Carte Leaflet 22 communes, graphe spatial, Sankey flux TTI, sélecteurs temporels, régression vitesse/TTI, matrice 7j×24h, export CSV & PDF | `/analytics/{communes,heatmap,city-barometer,accidents,weather-historical,executive-report,export/csv}`, `/predictions/models-metrics` | `AnalyticsPage.tsx`, `CommunesLabMap.tsx` | **Terminé** |
| **9. Data & MLOps** (`mlops`) | Gouvernance données, qualité & suivi MLflow | Catalogue datasets + checksums SHA-256, qualité Parquet, comparateur MLflow (`mlflow.db`), benchmark GNN & capacité Vision | `/smart-city/{data-catalog,data-verify,data-quality,mlflow-experiments,gnn-benchmark,computer-vision}` | `DataMLOpsPage.tsx` | **Terminé** |
| **10. Big Data Flow** (`bigdata`) | Supervision pipeline Hadoop / Spark / Hive | Schéma animé de pipeline, sondage live NameNode JMX, YARN metrics & Spark Master JSON | `/admin/bigdata-telemetry`, `/smart-city/infra-architecture` | `BigDataControlCenterPage.tsx` | **Terminé** |
| **11. Carte Monde** (`map`) | Cartographie multi-couches monde & Casablanca | Exploration libre, recherche Photon mondiale, pose de marqueurs signalement citoyen sur carte | `/traffic/{flow,incidents,reports,anomalies}`, `/analytics/transit-network`, `/geocoding/search` | `App.tsx`, `TrafficMap.tsx` | **Terminé** |
| **12. Supervision** (`admin`) | État système, fournisseurs API & incidents | Santé MongoDB/ML/BigData, statut TomTom (clé ou repli), PostGIS, Kafka, tableau de supervision & workflow des signalements (`ACTIVE → VERIFIED → IN_PROGRESS → RESOLVED`), plus tiroir transversal **Assistant IA de Mobilité** accessible depuis le `Header` | `/admin/{health,system-status,bigdata-telemetry}`, `/traffic/reports`, `PATCH /traffic/reports/{id}/workflow`, `POST /smart-city/assistant-query` | `AdminPage.tsx`, `MobilityAssistantDrawer.tsx`, `Header.tsx` | **Terminé** |

---

## 6. Architecture cartographique et géographique

- **Diagnostic et correction du problème `API KEY REQUIRED`** : L’inspection des tuiles réseau a prouvé que les endpoints raster CARTO (`basemaps.cartocdn.com/dark_only_labels`, `voyager`, `dark_all`) renvoient désormais une image marquée **`API KEY REQUIRED — carto.com/basemaps/apikey`**.
- **Fournisseurs cartographiques autorisés et vérifiés sans clé secrète** (`frontend/src/config/mapConfig.ts`) :
  - **Satellite Hybride (`satellite`)** : Imagerie **ESRI World Imagery** (`server.arcgisonline.com/.../World_Imagery`) superposée à deux couches transparentes ESRI vérifiées sans filigrane : `Reference/World_Transportation` (rues, avenues, boulevards) et `Reference/World_Boundaries_and_Places` (quartiers, communes, places en arabe/latin). En mode MapLibre GL (`CasablancaRealMap.tsx`), superposition vectorielle **OpenFreeMap** ou repli raster ESRI double couche.
  - **Plan Classique (`classic` / `standard`)** : **OpenStreetMap Standard** (`tile.openstreetmap.org/{z}/{x}/{y}.png`).
  - **Dark Map (`dark`)** : **ESRI World Dark Gray Base + Dark Gray Reference** (Leaflet) / **OpenFreeMap Dark** (`tiles.openfreemap.org/styles/dark` en MapLibre GL).
  - **Relief Topographique (`terrain`)** : **OpenTopoMap**.
  - **Variables optionnelles documentées** : `VITE_MAP_CUSTOM_SATELLITE_URL` et `VITE_MAP_CUSTOM_LABELS_URL` dans `.env.example` (aucune clé secrète embarquée côté client).
- **Données géographiques intégrées** :
  - **GTFS Casatramway / Casabusway** : `6` lignes et `154` stations géolocalisées (`gtfs-tramway/`).
  - **OpenStreetMap Maroc** (`morocco-261126.osm.pbf`) : `250` parkings (`casablanca_parkings.json`), graphe routier (`1 633` nœuds, `casablanca_road_graph.json`), points d’accessibilité PMR (`casablanca_accessibility.json`), autoroutes/voies ferrées.
  - **Cercles d’observation Smart City Hub** :
    - Onglet *Qualité de l’air* : anneaux pointillés de **900 m de rayon** autour des 6 pôles urbains (indiquant le périmètre de référence CAMS régional ~11 km), accompagnés d’une légende explicite.
    - Onglet *Smart Parking* : cercle configurable de recherche de proximité (`1 000 m`, `2 000 m`, `4 000 m`).

---

## 7. Data Engineering et Big Data

- **Sources de données** :
  - Waze Historical Casablanca (`Dataset for traffic analysis in Casablanca, Morocco/` → `73 920` enregistrements nettoyés en Parquet Snappy sous `dataset/processed/traffic`).
  - Statistiques accidents NARSA (`statistiqes_accidents_2022.xlsx`, `2023.xlsx`, `2024.xlsx`).
  - Météo historique Open-Meteo (`open-meteo-33.57N7.58W44m.csv`).
  - OpenStreetMap Maroc (`morocco-261126.osm.pbf`) + GTFS Casatramway.
- **Composants réellement opérationnels** :
  - Ingestion & gouvernance (`data_engineering/dataset_manager.py`, `data_quality.py`, `extract_osm_smartcity.py`).
  - Cluster Docker `smarttraffic-hadoop-spark` (`choaib-image`) actif et sain : HDFS NameNode (`9870`), YARN ResourceManager (`8088`), Spark Master (`8080`), HiveServer2 (`10000`/`10002`).
  - Pipeline MapReduce Python (`mapper_commune_traffic.py` / `reducer_commune_traffic.py`), jobs PySpark (`spark_stage1_cleaning.py`, `clean_waze_traffic.py`, `analytics_kpi.py`, `spark_stage3_analytics.py`) et requêtes Hive (`create_tables.hql`, `analytical_queries.sql`).
- **Composants conditionnels ou en mode repli** :
  - **Apache Kafka** (`bigdata/kafka/kafka_streaming.py`) : implémente producteur/déduplication sur 6 topics (`traffic_events`, `weather_events`, `accident_events`, `citizen_reports`, `transport_events`, `sensor_events`) ; bascule vers un tampon local JSONL (`dataset/processed/kafka_events_buffer.jsonl`) si aucun broker Kafka n’écoute sur `KAFKA_BOOTSTRAP_SERVERS`.
  - **PostgreSQL / PostGIS** (`database/postgis/schema.sql`, `backend/app/database/postgis.py`) : DDL GIST prêt ; si `POSTGIS_DSN` n’est pas actif, requêtes spatiales résolues par calcul géodésique Haversine sur les fichiers JSON/OSM locaux.
  - **Apache Airflow** (`bigdata/airflow/dags/smarttraffic_master_dag.py`) : DAG quotidien complet prêt pour un environnement Airflow 2.x Linux (non déployé en conteneur Airflow actif dans `docker-compose.yml`).

---

## 8. Intelligence artificielle et Machine Learning

- **Jeu de données et prétraitement** (`machine_learning/training/train_models.py`, `features.py`) :
  - `73 920` observations nettoyées.
  - **Split chronologique strict** : entraînement **Lundi–Jeudi** (`42 240` observations, `57.1 %`) / test **Vendredi–Dimanche** (`31 680` observations, `42.9 %`).
  - Features : encodage cyclique horaire (`sin_hour`, `cos_hour`), distance, temps flux libre, encodage one-hot `commune_orig` / `commune_dest`.
- **Résultats comparatifs mesurés** (`machine_learning/models/metrics.json`) :

| Modèle | MAE (min) | RMSE (min) | R² | MAPE (%) | MAE Vitesse (km/h) | Statut |
|---|---:|---:|---:|---:|---:|---|
| **HistGradientBoosting** *(Champion)* | `0.878` | `1.216` | **`0.8697`** | `13.90 %` | `3.50` | **En production API** (`traffic_model.joblib`, IC 95% ±`2.298 min`) |
| **Random Forest** | `0.828` | `1.232` | `0.8664` | `12.54 %` | `3.06` | Benchmark comparatif |
| **Linear Ridge Baseline** | `1.299` | `1.682` | `0.7509` | `21.57 %` | `5.36` | Baseline linéaire |
| **Spatial-GCN + MLP** (`gnn_benchmark.json`) | `1.163` | `1.547` | `0.7893` | `19.02 %` | `4.56` | **Expérimental** (`EXPERIMENTAL_BENCHMARK`, graphe 22 communes) |

- **Tracking & Explicabilité** :
  - **MLflow** : runs enregistrés dans `machine_learning/mlflow.db` et exposés via `/api/smart-city/mlflow-experiments`.
  - **SHAP** (`shap_global_summary.json`, `TreeExplainer` sur 500 échantillons, valeur de base `7.632 min`) : variables dominantes `distance_km` (`2.6065`), `cos_hour` (`0.1994`), `commune_orig_Assoukhour Assawda` (`0.1944`), `sin_hour` (`0.1754`), `free_flow_time_min` (`0.1470`).
- **Limites réelles des modèles** : Les données Waze sont agrégées par paires O-D de 22 communes (et non issues de boucles magnétiques temps réel par segment routier) ; le module Computer Vision (`machine_learning/vision/traffic_cv_analyzer.py`) reste un analyseur descriptif sans flux caméras IP urbaines raccordé.

---

## 9. Backend et API (`/api`)

| Routeur (`backend/app/api/v1/routers/`) | Endpoints exposés | Auth requise | Notes & Codes d’erreur |
|---|---|---|---|
| **Racine / Santé** (`main.py`) | `GET /`, `GET /api/health` | Non | Retourne `200 OK` |
| **Auth** (`auth.py`) | `POST /auth/register` (`201`), `POST /auth/login` (`200`), `GET /auth/me` (`200`) | `/me` JWT | `400` doublon, `401` identifiants/token invalides, `503` si DB absente en prod |
| **Trafic** (`traffic.py`) | `GET /traffic/flow`, `/incidents`, `/summary`, `/reports` (`?status_filter=ALL`), `POST /reports` (`201`, anti-duplication <150 m & <30 min), `POST /reports/{id}/vote`, `PATCH /reports/{id}/workflow`, `GET /anomalies`, `POST /simulate-what-if`, `WS /traffic/ws` | Non (public / supervision) | Validation Pydantic (`422`), repli local si TomTom sans clé |
| **Prédictions** (`predictions.py`) | `POST /predictions/predict`, `POST /predictions/forecast`, `GET /predictions/models-metrics`, `/registry` | Non | `422` si paramètres manquants |
| **Itinéraires** (`routes.py`) | `POST /routes/calculate`, `/eco-calculate`, `/multimodal`, `/export/gpx`, `/export/kml`, `POST/GET /routes/favorites` | `/favorites` JWT | `401` sans JWT sur favoris, `400` si OSRM échoue sur export |
| **Météo** (`weather.py`) | `GET /weather/current` | Non | Open-Meteo live + repli contrôlé |
| **Analytique** (`analytics.py`) | `GET /analytics/communes`, `/commune/{name}`, `/city-barometer`, `/heatmap`, `/accidents`, `/weather-historical`, `/transit-network`, `/osm-layers`, `/executive-report`, `/export/csv` | Non | `404` si commune inconnue |
| **Smart City** (`smart_city.py`) | `GET /smart-city/data-catalog`, `POST /data-verify`, `POST /data-download/{id}`, `GET /data-quality`, `/shap-summary`, `/gnn-benchmark`, `/mlflow-experiments`, `/accident-risk`, `/computer-vision`, `/parkings`, `/accessibility`, `/air-quality`, `/road-quality`, `/emergency-route`, `/historical-explorer`, `/city-comparison`, `/infra-architecture`, `/road-graph`, `POST /assistant-query` | Non | Validation paramètres (`422`), réponses Assistant IA ancrées sur données réelles/ML/GTFS |
| **Géocodage** (`geocoding.py`) | `GET /geocoding/search`, `/reverse`, `/nearby` | Non | Délègue vers Photon / Overpass |
| **Admin** (`admin.py`) | `GET /admin/health`, `/system-status`, `/bigdata-telemetry` | Non (supervision lecture) | Sonde MongoDB, ML, Hadoop/YARN/Spark |

---

## 10. Base de données

- **MongoDB 7.0** (`smarttraffic-mongodb`, base `smarttraffic_db`) :
  - Collections vérifiées présentes : `users`, `analytics_communes_kpi`, `analytics_city_hourly` (plus collections applicatives favoris et signalements lorsque créées).
  - Connexion asynchrone via `AsyncIOMotorClient` (`maxPoolSize=50`, `minPoolSize=5`, `serverSelectionTimeoutMS=5000`).
  - En cas d’absence MongoDB, l’application dégrade proprement les analytics vers Parquet/JSON locaux et bloque désormais toute authentification en `ENVIRONMENT=production`.
- **PostgreSQL / PostGIS** (`database/postgis/schema.sql`, profil optionnel) :
  - 4 tables définies : `casablanca_road_segments`, `casablanca_parkings`, `gtfs_transit_stops`, `citizen_reports_geo`, chacune dotée d’un index spatial `GIST (geom)`.
- **Sauvegardes & Migrations** : Dossier `backups/` présent à la racine pour sauvegardes MongoDB ; aucun moteur de migration automatique type Alembic n’est utilisé (schémas MongoDB souples + DDL PostGIS idempotent `CREATE TABLE IF NOT EXISTS`).

---

## 11. Sécurité et confidentialité

- **Hachage & Authentification** : Mots de passe hachés par **Argon2** (`argon2-cffi`), jetons JWT signés en **HS256** (`PyJWT`, expiration par défaut 60 min).
- **Durcissements effectués lors de l’audit pré-production** :
  1. `auth.py` (`/register`) : suppression de l’acceptation du champ client `role` ; tout nouveau compte public reçoit strictement le rôle `"USER"`.
  2. `auth.py` (`/login`) & `deps.py` (`get_current_user`) : suppression de l’élévation automatique vers `"ADMIN"` et blocage du repli démo lorsque `ENVIRONMENT=production` (`HTTP 503`/`401`).
  3. `config.py` & `main.py` : détection de la clé JWT par défaut (`HAS_CUSTOM_JWT_SECRET`) avec journalisation `CRITICAL` au démarrage si `ENVIRONMENT=production` sans clé personnalisée.
  4. `CasablancaRealMap.tsx` : échappement systématique `escapeHtml(...)` dans toutes les infobulles MapLibre `.setHTML(...)`.
- **Points restants à traiter avant mise en production publique** :
  - Changer obligatoirement `JWT_SECRET_KEY`, `MONGO_ROOT_PASSWORD` et `MONGO_URI` via gestionnaire de secrets (ne pas conserver les valeurs de secours de `docker-compose.yml`).
  - Traiter la vulnérabilité critique signalée par `npm audit` sur `maplibre-gl <5.24.1` (`GHSA-jrc7-96c5-q579`, mise à niveau vers `maplibre-gl@6.20.0` nécessitant validation visuelle complète).
  - Restreindre `CORS_ORIGINS` au domaine final exact et protéger `/api/admin/*` et `POST /api/smart-city/data-*` derrière `get_current_admin` si exposés sur Internet.

---

## 12. Installation et lancement (commandes vérifiées)

```powershell
# 1. Préparer la configuration locale (ne jamais commiter .env)
Copy-Item .env.example .env

# 2. Backend Python (depuis la racine du dépôt)
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r backend/requirements.txt

# 3. Démarrer MongoDB (et optionnellement le cluster Big Data)
docker compose up -d mongodb
# Optionnel : docker compose --profile bigdata up -d

# 4. Lancer le Backend FastAPI
python -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000

# 5. Installer et lancer le Frontend Vite (nouveau terminal)
cd frontend
npm install
npm run dev -- --host 0.0.0.0 --port 3000

# 6. Tests & Build de vérification
cd frontend ; npm run build
cd .. ; python -m pytest tests/test_backend_api.py tests/test_smart_city_endpoints.py tests/test_smart_city_evolution.py -v
```

---

## 13. Tests et validation

Les campagnes exécutées et leurs résultats détaillés (`PASS`, `FAIL`, `NOT TESTED`) sont consignés dans le document dédié [RAPPORT_TESTS_PRE_PRODUCTION.md](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/RAPPORT_TESTS_PRE_PRODUCTION.md). Synthèse :
- Build TypeScript + Vite (`tsc && vite build`) : **PASS** (`0` erreur, `3 187` modules en `24.51s`).
- Suite Pytest backend (27 tests unitaires/intégration API + Smart City) : **PASS** (`27/27` en `35.47s`, avec accès réseau OSRM).
- Validation E2E HTTP (`10/10` proxy/direct), scénarios globaux, Big Data (`7/7`), Assistant IA Mobilité (`5/5` intentions), Workflow/anti-duplication incidents, Comparateur multimodal & WebSocket `WS /api/traffic/ws` : **PASS**.
- Audit de sécurité `npm audit --omit=dev` : **FAIL** (`1` vulnérabilité critique sur `maplibre-gl`).
- Inspection visuelle automatisée multi-viewports en navigateur headless (`1920` à `360 px`) : **NOT TESTED** (`DevToolsActivePort` Chrome absent et Playwright non installé).

---

## 14. Déploiement et hébergement (architecture cible — NON DÉPLOYÉE)

- **Composants à héberger** :
  1. **Frontend statique (`frontend/dist`)** → Vercel ([vercel.json](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/vercel.json)) ou Nginx.
  2. **Backend FastAPI + artefacts ML** → Render ([render.yaml](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/render.yaml)) ou VPS Docker (`Dockerfile.backend`).
  3. **Base MongoDB** → MongoDB Atlas ou instance managée chiffrée avec sauvegardes automatisées.
  4. **Cluster Hadoop/Spark** → Profil `bigdata` dédié sur serveur privé (non requis pour le service API inférence de base).
- **Variables d’environnement obligatoires en production** : `ENVIRONMENT=production`, `JWT_SECRET_KEY` (aléatoire >= 32 octets), `MONGO_URI`, `MONGO_DATABASE`, `CORS_ORIGINS` strict, et optionnellement `TOMTOM_API_KEY`, `POSTGIS_DSN`, `KAFKA_BOOTSTRAP_SERVERS`.
- **Procédure de mise à jour & retour arrière (Rollback)** :
  - Point de restauration Git créé avant finalisation : tag `pre-finalization-backup-8c954cc`.
  - Sauvegarde préalable MongoDB (`mongodump`) dans `backups/`.
  - Déploiement par étiquetage de release ; en cas d’anomalie, bascule immédiate sur le déploiement Vercel/Render précédent et `git checkout pre-finalization-backup-8c954cc`.

---

## 15. Problèmes connus et limites

1. **Trafic temps réel TomTom** : En l’absence de `TOMTOM_API_KEY` active, `/api/traffic/flow` génère un état structuré basé sur les profils locaux/OSM et le signale via `source_type`.
2. **Disponibilité live des parkings** : Les `250` parkings proviennent d’OpenStreetMap ; aucune télémétrie temps réel de barrières/capteurs n’est raccordée (mentionné explicitement dans l’UI).
3. **Kafka / PostGIS / Airflow** : Implémentés avec replis fonctionnels locaux (JSONL / Haversine / DAG prêt pour Linux) mais sans brokers/bases PostGIS/Airflow provisionnés dans la stack active actuelle.
4. **Dépendance `maplibre-gl@4.7.1`** : Concernée par `GHSA-jrc7-96c5-q579` (`npm audit --omit=dev`). Mitigée partiellement sur nos popups par `escapeHtml(...)`, mais une montée vers `maplibre-gl >=5.24.1` ou `6.20.0` reste recommandée avant ouverture grand public.
5. **Tests navigateur multi-tailles automatisés** : Non exécutés automatiquement dans cet environnement faute de Chrome remote debugging actif ou Playwright installé ; vérification humaine requise dans un vrai navigateur mobile/desktop.

---

## 16. État final du projet (Synthèse honnête)

| Catégorie | Éléments |
|---|---|
| **Fonctionnel et testé** | API FastAPI (9 routeurs), modèle Champion `HistGradientBoosting` (R² `0.8697`), explicabilité SHAP, routage OSRM/éco/multimodal/GPX/KML, Smart City Hub (tuiles ESRI/OSM sans clé), Data Viz Lab 22 communes, build Vite/TypeScript, MongoDB 7.0 & cluster Hadoop/YARN/Spark `choaib-image`, `27/27` pytest + E2E + `7/7` Big Data. |
| **Fonctionnel avec repli documenté** | Client TomTom (repli local si clé absente), PostGIS (repli Haversine), Kafka (tampon JSONL), Auth locale dev si DB coupée (désormais bloquée en production). |
| **Expérimental** | Benchmark `Spatial-GCN + MLP` (`gnn_benchmark.json`), module `traffic_cv_analyzer.py` (sans flux caméras IP). |
| **Partiellement implémenté / optionnel** | Orchestration Airflow (`smarttraffic_master_dag.py` non conteneurisé dans `docker-compose.yml`), restriction ADMIN sur routes `/admin/*` et `/smart-city/data-*`. |
| **Non testé dans cette session** | Rendu visuel automatisé dans un vrai navigateur sur `1920, 1440, 1024, 768, 430, 390, 360 px` (`chrome_devtools` déconnecté, Playwright absent) ; tests de charge forte / stress production. |
