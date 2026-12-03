# SmartTraffic AI — Plateforme Globale de Mobilité Intelligente, Surveillance Trafic, Big Data & IA

[![Python 3.12](https://img.shields.io/badge/Python-3.12-blue.svg)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/Backend-FastAPI-009688.svg)](https://fastapi.tiangolo.com/)
[![React 18](https://img.shields.io/badge/Frontend-React%2018%20%2B%20TypeScript-61dafb.svg)](https://react.dev/)
[![Scikit-Learn](https://img.shields.io/badge/ML-HistGradientBoosting%20(R%C2%B2%2086.97%25)-orange.svg)](https://scikit-learn.org/)
[![Apache Spark](https://img.shields.io/badge/BigData-Hadoop%20HDFS%20%2B%20Spark-e25a1c.svg)](https://spark.apache.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](#13-licence-conformité--limites-connues)

> **Plateforme Smart City intelligente de surveillance routière, crowdsourcing temps réel, analyse Big Data territoriale, prédiction Machine Learning explicable, simulation urbaine et navigation multimodale mondiale — optimisée pour Casablanca (Maroc) et fonctionnelle partout dans le monde.**

---

## Table des Matières

1. [Présentation & Vision Smart City](#1-présentation--vision-smart-city)
2. [Architecture Technique Globale](#2-architecture-technique-globale)
3. [Arborescence Complète du Dépôt](#3-arborescence-complète-du-dépôt)
4. [Sources de Données, Qualité & Traçabilité](#4-sources-de-données-qualité--traçabilité)
5. [Infrastructure Big Data & Docker (Hadoop, HDFS, YARN, Spark, Hive, MongoDB)](#5-infrastructure-big-data--docker-hadoop-hdfs-yarn-spark-hive-mongodb)
6. [Pipeline Machine Learning, Anomalies, Explicabilité & MLOps](#6-pipeline-machine-learning-anomalies-explicabilité--mlops)
7. [Cartographie Mondiale, Navigation Intelligente, Éco-Routing & Multimodal](#7-cartographie-mondiale-navigation-intelligente-éco-routing--multimodal)
8. [Crowdsourcing Citoyen, WebSockets Temps Réel & Géofencing](#8-crowdsourcing-citoyen-websockets-temps-réel--géofencing)
9. [Simulation Urbaine « What-If » & Espace Décisionnel Collectivités](#9-simulation-urbaine-what-if--espace-décisionnel-collectivités)
10. [Catalogue Complet des Endpoints API REST & WebSocket (FastAPI)](#10-catalogue-complet-des-endpoints-api-rest--websocket-fastapi)
11. [Frontend React, Design System, UX Mobile-First & PWA](#11-frontend-react-design-system-ux-mobile-first--pwa)
12. [Installation Locale, Docker & Configuration (.env & Clés API)](#12-installation-locale-docker--configuration-env--clés-api)
13. [Tests Automatisés & Validation Vérifiée](#13-tests-automatisés--validation-vérifiée)
14. [Déploiement Production (Docker, Render, Vercel)](#14-déploiement-production-docker-render-vercel)
15. [Licence, Conformité & Limites Connues](#15-licence-conformité--limites-connues)

---

## 1. Présentation & Vision Smart City

**SmartTraffic AI** réunit dans une même plateforme SaaS Smart City :
- **Surveillance & télémétrie routière sur Casablanca** : 15 corridors artériels et autoroutiers majeurs calés sur de vraies géométries OpenStreetMap, détection automatique d’anomalies de vitesse, perturbations, météo Open-Meteo et profils horaires.
- **Crowdsourcing citoyen & WebSockets temps réel** : déclaration participative d’incidents sur la carte (Accident, Bouchon, Travaux, Route bloquée, Nid-de-poule, Inondation, Panne, Danger), vote communautaire (*Confirmer* / *Résolu*), diffusion push `/api/traffic/ws` et **géofencing de proximité (500 m)**.
- **Cartographie interactive mondiale sans restriction géographique** : zoom libre `2..19` sur OpenStreetMap Standard, ESRI Dark Gray Canvas, ESRI World Imagery Satellite et ESRI World Street Map — zéro filigrane.
- **Navigation intelligente, Éco-Routing & Multimodal** :
  - Sélection interactive du Départ, de la Destination et des Étapes directement par clic et glisser-déposer sur la carte Leaflet avec géocodage inversé automatique.
  - **À Casablanca** : détection géographique automatique par polygone métropolitain, intersection du tracé OSRM avec les axes suivis, incidents et modèle **HistGradientBoosting** (*Smart AI Trafic*, *Plus rapide*, *Plus court*).
  - **Au Maroc régional & à l'international** : routage sur réseau routier mondial réel **OSRM** (*Voiture*, *Vélo* OSM.de Bike, *Marche* OSM.de Foot).
  - **Éco-Routing ($CO_2$)** selon la motorisation (Essence, Diesel, Hybride, Électrique), **Routage Intermodal P+R + Tramway + Marche**, **Exports standards GPX & KML**, et guidage vocal multilingue (`FR`, `EN`, `AR`).
- **Infrastructure complète de transports collectifs de Casablanca** : tracés géométriques officiels **GTFS Casatramway (T1–T4)** & **Casabusway (BW1–BW2)** sur **154 stations** + **14 gares et voies ferrées ONCF** extraites localement du fichier Geofabrik `morocco-261126.osm.pbf`.
- **Analytique décisionnelle & Simulation « What-If »** : simulateur d’impact de fermeture d’axes routiers, rapport exécutif automatisé pour les collectivités (Commune de Casablanca / Casa Transports) avec export **PDF** et **CSV**.
- **Smart City Hub, Data Engineering & MLOps (Évolution V2.5)** :
  - **Catalogue gouverné SHA-256** (`7` datasets dont `Waze`, `OSM PBF`, `NARSA`, `Open-Meteo`, `GTFS`, benchmarks opt-in) et moteur de qualité à **15 règles automatisées (`100% PASSED`)**.
  - **Extractions Smart City OSM Casablanca** : **250 parkings**, **50 points d'accessibilité PMR**, **graphe routier (`1 633` nœuds, `1 200` arêtes)** avec connecteur **PostGIS (`GIST` / `ST_DWithin`)** + repli géodésique Haversine.
  - **Qualité de l'Air Live Open-Meteo (CAMS)** (`EU AQI`, `PM2.5`, `PM10`, `NO₂`, `O₃`, `CO`), **Indice Multi-Facteurs de Risque Routier**, **Suivi Qualité Voirie**, **Aide au Routage d'Urgence** (`DECISION_SUPPORT_ONLY`), **Explorateur Historique (`73 920` profils)** et **Comparaison Multi-Villes transparente** (`Casablanca DATA_VERIFIED`, autres `NOT_AVAILABLE`).
  - **XAI & MLOps avancés** : explicabilité réelle **SHAP (`TreeExplainer`)**, benchmark **Deep Graph (`Spatial-GCN-MLP`, `R² = 0.7893`)**, tracking **MLflow SQLite (`mlflow.db`)**, **Apache Kafka KRaft** + buffer JSONL, **DAG Airflow 2.x** et module **Vision par Ordinateur Privacy-by-Design** (Loi 09-08 CNDP).
- **Big Data & Machine Learning reproductibles** : pipeline distribué **Hadoop HDFS 2.9.2 Medallion (`raw` $\rightarrow$ `models`)**, **YARN**, **MapReduce Streaming** (528 paires agrégées), **Apache Spark 2.4.3 / PySpark** en 3 étages, entrepôt **Apache Hive (`smarttraffic_db`)**, persistance **MongoDB 7.0**, **Explicabilité IA**, **Registre MLOps** et supervision live vérifiée par sondes HTTP/TCP.

---

## 2. Architecture Technique Globale

```text
+---------------------------------------------------------------------------------------------------+
| 1. SOURCES HÉTÉROGÈNES                                                                            |
|  - Waze Casablanca XLSX (73 920 obs / 22 communes)     - Geofabrik Morocco PBF (244.8 Mo OSM)     |
|  - GTFS Officiel Casa Transport (154 arrêts, T1-4/BW)  - Open-Meteo 2024 CSV (8 784h) & Live API  |
|  - Statistiques Nationales Accidents (2022–2024 XLSX)  - APIs Live : OSRM / OSM.de / Photon / TT  |
+---------------------------------------------------------------------------------------------------+
                                                 |
                                    Ingestion HDFS / Extraction Osmium & PySpark
                                                 v
+---------------------------------------------------------------------------------------------------+
| 2. COUCHE BIG DATA, TRAITEMENT DISTRIBUÉ & DATA LAKE (Hadoop HDFS / YARN / Spark / Hive)          |
|  - Hadoop HDFS 2.9.2      : /smarttraffic/raw, /processed, /analytics, /user/hive/warehouse       |
|  - Hadoop MapReduce       : Mapper & Reducer Streaming (528 agrégations consolidées Casablanca)   |
|  - YARN ResourceManager   : Gestionnaire CPU & Mémoire (4 vCores, 4 Go RAM, mapreduce_shuffle)   |
|  - Apache Spark 2.4.3     : Pipeline 3 étages (Nettoyage -> Normalisation -> Agrégations Parquet) |
|  - Apache Hive            : Base smarttraffic_db, 4 tables externes Parquet & 5 requêtes HQL      |
|  - Stockage Colonnaire    : Apache Parquet (Snappy), partitionnement par day_of_week              |
+---------------------------------------------------------------------------------------------------+
                                                 |
                        +------------------------+------------------------+
                        |                                                 |
                        v                                                 v
+---------------------------------------+         +-------------------------------------------------+
| 3. COUCHE MACHINE LEARNING (Joblib)   |         | 4. PERSISTANCE OPÉRATIONNELLE (MongoDB 7.0)     |
|  - features.py (51 features cycliques |         |  - users (Argon2 + JWT)                         |
|    sin/cos & One-Hot 22 communes)     |         |  - user_favorites (itinéraires sauvegardés)      |
|  - Champion: HistGradientBoosting     |         |  - analytics_communes_kpi / _city_hourly        |
|    R² = 86.97% | MAE = 0.878 min      |         |  (Repli Parquet automatique si DB hors ligne)    |
+---------------------------------------+         +-------------------------------------------------+
                        |                                                 |
                        +------------------------+------------------------+
                                                 v
+---------------------------------------------------------------------------------------------------+
| 5. BACKEND API REST & WEBSOCKET FASTAPI (Python 3.12 / Uvicorn / Async HTTPX / Motor / Pydantic v2) |
|  - /api/traffic/*     -> Flux 15 axes, Signalements citoyens, WebSocket /ws, Anomalies, What-If    |
|  - /api/routes/*      -> Routage OSRM, Éco-Routing CO2, Multimodal P+R+Tram, Export GPX/KML, Favoris |
|  - /api/geocoding/*   -> Recherche mondiale Photon, Géocodage inversé Nominatim, Nearby POI       |
|  - /api/predictions/* -> Inférence IC 95%, Multi-Horizons (+15m..+3h), Explicabilité, Registre MLOps |
|  - /api/analytics/*   -> 22 communes, Baromètre 24h, Heatmap 7x24, Rapport Exécutif, Export CSV  |
|  - /api/weather/*     -> Météo actuelle Open-Meteo Live avec repli Parquet 2024                   |
|  - /api/auth/*        -> Inscription / Connexion JWT Argon2 (optionnelle, non bloquante)          |
|  - /api/admin/*       -> Sondes Live HTTP/TCP (Mongo, HDFS, YARN, Spark, Hive, OSRM, ML)        |
+---------------------------------------------------------------------------------------------------+
                                                 |
                                    REST JSON + WebSocket / Proxy Vite / Nginx
                                                 v
+---------------------------------------------------------------------------------------------------+
| 6. FRONTEND REACT 18 + TYPESCRIPT + TAILWIND + LEAFLET + RECHARTS + PWA                           |
|  - DashboardPage   : KPI télémétriques, Hotspots, Carte SIG, Signalement Citoyen & Incidents     |
|  - TrafficMap      : Monde entier (zoom 2-19), 9 couches, Marqueurs D/A draggables, Votes & Anomalies |
|  - RoutesPage      : Planificateur, Clic Carte, Éco-Routing CO2, P+R+Tram, GPX/KML, Voix FR/EN/AR |
|  - PredictionsPage : Studio IA, Courbe 24h, Explicabilité Locale, Anomalies IA & Registre MLOps  |
|  - AnalyticsPage   : 22 communes, Baromètre, Heatmap 7x24, Simulateur What-If & Rapport PDF/CSV   |
|  - BigDataControl  : Supervision Live HDFS, YARN, MapReduce (528 agrégats), Spark & Hive SQL      |
|  - AdminPage       : Sondes réelles des services Docker, Providers, MongoDB, ML (86.97% R²)       |
|  - Notifications   : Drawer Temps Réel WebSocket + Géofencing 500m + Mode Clair/Sombre + PWA      |
+---------------------------------------------------------------------------------------------------+
```

---

## 3. Arborescence Complète du Dépôt

```text
SMARTTRAFFIC AI/
├── .env.example                          # Modèle de configuration des variables d'environnement
├── .gitignore                            # Exclusion secrets (.env), modèles volumineux et datasets bruts
├── docker-compose.yml                    # Orchestration locale MongoDB 7.0 (27018) & Hadoop/Spark (9870/8088)
├── Dockerfile.backend                    # Image Docker multi-stage Python 3.12 pour FastAPI & ML
├── Dockerfile.frontend                   # Image Docker multi-stage Node 20 -> Nginx SPA + Proxy /api
├── render.yaml                           # Blueprint déploiement Render (Backend Web Service)
├── vercel.json                           # Configuration déploiement Vercel (Frontend dist + Rewrites /api)
├── README.md                             # Documentation technique complète du projet
│
├── backend/
│   ├── requirements.txt                  # Dépendances Python (FastAPI, Uvicorn, Pydantic, Motor, Osmium, Sklearn...)
│   └── app/
│       ├── main.py                       # Point d'entrée FastAPI, lifespan MongoDB, CORS, routers v1
│       ├── api/
│       │   ├── deps.py                   # Dépendances JWT (get_current_user, get_current_admin)
│       │   └── v1/routers/
│       │       ├── admin.py              # /api/admin/health, /system-status & /bigdata-telemetry (sondes live)
│       │       ├── analytics.py          # /api/analytics/* (communes, baromètre, heatmap, executive-report, csv)
│       │       ├── auth.py               # /api/auth/* (register, login, me)
│       │       ├── geocoding.py          # /api/geocoding/* (search, reverse, nearby POI)
│       │       ├── predictions.py        # /api/predictions/* (predict, forecast, models-metrics, registry)
│       │       ├── routes.py             # /api/routes/* (calculate, eco-calculate, multimodal, export gpx/kml, favorites)
│       │       ├── traffic.py            # /api/traffic/* (flow, incidents, reports, vote, ws, anomalies, simulate-what-if)
│       │       └── weather.py            # /api/weather/current
│       ├── core/
│       │   ├── config.py                 # Chargement .env, résolution Mongo Host/Docker, CORS dynamique
│       │   └── security.py               # Hachage Argon2 & tokens JWT HS256
│       ├── database/
│       │   └── mongodb.py                # Client asynchrone Motor avec bascule Parquet si indisponible
│       ├── models/
│       │   └── schemas.py                # Modèles Pydantic v2 (Traffic, CitizenReports, Eco, Multimodal, WhatIf, ML...)
│       └── services/
│           ├── analytics_service.py      # Agrégations communes, heatmap, accidents, météo, GTFS & couches OSM
│           ├── citizen_reports_service.py # Gestionnaire signalements participatifs, votes & diffusion WebSocket
│           ├── coverage_service.py       # Détection polygone métropolitain Casablanca & distance Haversine
│           ├── geocoding_service.py      # Client Photon/Nominatim & recherche POI par rayon
│           ├── routing_service.py        # Routage dual OSRM/OSM.de + intersection trafic/incidents/ML + Turn-by-Turn
│           ├── tomtom_client.py          # Client TomTom v4/v5 avec cache TTL 60s & repli calibré Waze 73.9k
│           └── weather_service.py        # Client Open-Meteo Live avec cache 10 min & repli Parquet 2024
│
├── bigdata/
│   ├── hadoop/                           # core-site.xml, hdfs-site.xml, yarn-site.xml, mapred-site.xml (écoute 0.0.0.0)
│   ├── hive/                             # create_tables.hql, analytical_queries.sql, test_hive_queries.py
│   ├── ingestion/
│   │   ├── ingest_data.py                # Ingestion Python WebHDFS / Manifeste
│   │   └── ingest_to_hdfs.sh             # Script d'ingestion HDFS (/smarttraffic/raw/*)
│   ├── mapreduce/                        # mapper_commune_traffic.py, reducer_commune_traffic.py, run_mapreduce.sh
│   ├── scripts/
│   │   ├── docker_entrypoint.sh          # Entrypoint robuste Docker (DNS, format idempotent, HDFS, YARN, Spark, HiveServer2)
│   │   ├── run_full_docker_pipeline.sh   # Orchestration complète bout-en-bout dans le conteneur cluster
│   │   └── check_yarn_status.py          # Sonde REST YARN ResourceManager
│   └── spark_jobs/
│       ├── clean_waze_traffic.py         # Nettoyage Excel Waze -> 73 920 obs Parquet partitionnées + metadata 22 communes
│       ├── process_weather_gtfs.py       # Normalisation Open-Meteo 2024 & GTFS (stops, routes, shapes) en Parquet
│       ├── analytics_kpi.py              # Agrégation KPI horaires, baromètre & export MongoDB
│       ├── spark_stage1_cleaning.py      # Job PySpark sur YARN : Étage 1 & 2
│       ├── spark_stage3_analytics.py     # Job PySpark sur YARN : Étage 3
│       └── submit_spark_jobs.sh          # Soumission spark-submit sur YARN
│
├── machine_learning/
│   ├── features.py                       # Pipeline features cycliques (sin/cos heure & jour) + OneHotEncoder communes
│   ├── training/
│   │   └── train_models.py               # Benchmark chronologique Ridge / RandomForest / HistGradientBoosting
│   ├── prediction/
│   │   └── predictor.py                  # Inférence singleton, normalisation alias, centroïdes & forecast 24h
│   └── models/
│       ├── metrics.json                  # Métriques réelles mesurées sur le jeu test (31 680 obs)
│       └── traffic_model.joblib          # Bundle sérialisé HistGradientBoosting + encoder + std résiduel
│
├── dataset/
│   ├── README.md                         # Documentation qualité & limitations de chaque jeu de données brut
│   ├── raw/                              # Fichiers bruts originaux (non modifiés, ignorés par Git)
│   ├── processed/
│   │   ├── traffic/day_of_week=*/        # 73 920 observations Waze en Parquet (Snappy)
│   │   ├── weather/weather_2024.parquet  # 8 784 relevés horaires météo 2024
│   │   ├── gtfs/                         # routes.parquet (6), stops.parquet (154), shapes.parquet (4 333)
│   │   ├── communes_metadata.parquet     # Attributs urbains & centroïdes GPS des 22 communes
│   │   ├── casablanca_arterials.json     # 15 artères majeures calées sur tracés routiers OSRM/OSM
│   │   └── osm_casablanca_layers.json    # Couches PBF extraites : 355 autoroutes, 492 rails, 14 gares ONCF, 400 bus
│   └── analytics/
│       ├── commune_kpi_summary.parquet   # Synthèse KPI des 22 communes
│       └── city_hourly_barometer.parquet # Baromètre global 24h Casablanca
│
├── docs/
│   ├── architecture.md                   # Spécification architecturale & schémas des collections MongoDB
│   ├── DEV_JOURNAL.md                    # Journal technique de développement
│   ├── hadoop.md                         # Guide d'exploitation Hadoop HDFS & YARN
│   ├── mongodb.md                        # Guide MongoDB Docker (ports 27017 vs 27018, Compass, persistance)
│   ├── PROJECT_PROGRESS.md               # Suivi consolidé des phases
│   └── spark.md                          # Guide des jobs PySpark
│
├── frontend/
│   ├── index.html                        # Entrypoint HTML + Google Fonts + Enregistrement Service Worker
│   ├── package.json                      # React 18, Leaflet 1.9.4, Lucide Icons, Recharts 2.13, Tailwind 3, Vite 5
│   ├── tailwind.config.js                # Palette cyber/navy (Dark) & slateLight (Light)
│   ├── vite.config.ts                    # Proxy /api -> 127.0.0.1:8000 + Code Splitting manualChunks
│   ├── public/
│   │   ├── manifest.json                 # Manifest PWA installable
│   │   └── sw.js                         # Service Worker statique (n'intercepte ni /api ni les flux live)
│   └── src/
│       ├── App.tsx                       # Layout principal, gestion onglets, AuthModal, deep-links URL
│       ├── index.css                     # Tokens CSS Light/Dark & styles Leaflet personnalisés
│       ├── types.ts                      # Interfaces TypeScript complètes
│       ├── config/mapConfig.ts           # Fournisseurs tuiles (OSM, ESRI Dark/Satellite/Streets) & bbox Casablanca
│       ├── context/
│       │   ├── ThemeContext.tsx          # Bascule Clair/Sombre persistante & détection préférence OS
│       │   └── GeolocationContext.tsx    # Géolocalisation GPS navigateur, précision & commune la plus proche
│       ├── services/api.ts               # Client API REST typé avec gestion JWT optionnelle
│       ├── components/
│       │   ├── ui/                       # Design System réutilisable (Badge, Button, Card, Input, Modal, Skeleton, Tabs, Tooltip)
│       │   ├── AuthModal.tsx             # Modal Inscription / Connexion JWT non bloquante
│       │   ├── BottomNav.tsx             # Barre de navigation mobile + menu tiroir "Plus"
│       │   ├── CitizenReportModal.tsx    # Modal de signalement citoyen participatif (GPS / Carte)
│       │   ├── CommandPalette.tsx        # Palette de commandes rapide Ctrl+K
│       │   ├── ErrorBoundary.tsx         # Gestionnaire d'erreurs React
│       │   ├── Header.tsx                # Horloge GMT+1, Météo, statut Online/Offline, GPS, PWA Install, Thème
│       │   ├── NotificationCenter.tsx    # Drawer alertes temps réel WebSocket & Géofencing 500m
│       │   ├── Sidebar.tsx               # Navigation latérale desktop rétractable
│       │   └── TrafficMap.tsx            # Carte SIG mondiale Leaflet (9 couches, marqueurs D/A draggables, votes, anomalies)
│       └── pages/
│           ├── DashboardPage.tsx         # Vue Contrôle : KPI dynamiques, Hotspots, Carte SIG, Signalement Citoyen
│           ├── RoutesPage.tsx            # Planificateur, Clic Carte, Éco-Routing CO2, P+R+Tram, GPX/KML, Voix FR/EN/AR
│           ├── PredictionsPage.tsx       # Studio IA + Horizons + Explicabilité Locale + Anomalies + Registre MLOps/GNN
│           ├── AnalyticsPage.tsx         # Baromètre 24h, Heatmap 7x24, 22 communes, Simulateur What-If & Rapport PDF/CSV
│           ├── BigDataControlCenterPage.tsx # Supervision live HDFS, YARN, MapReduce, Spark & Hive
│           └── AdminPage.tsx             # Console de supervision DevOps & sondes live des services
│
└── tests/
    ├── test_backend_api.py               # 12 tests unitaires & d'intégration FastAPI TestClient (Pytest)
    ├── test_smart_city_endpoints.py      # 9 tests Smart City (Crowdsourcing, Anomalies, What-If, Éco, Multimodal, GPX/KML, MLOps)
    ├── test_bigdata_pipeline.py          # 7 tests d'architecture & exécution Big Data
    ├── test_e2e_endpoints.py             # 10 tests HTTP Direct (8000) & Proxy Vite (3000)
    └── test_global_scenarios.py          # 8 suites E2E : Casablanca IA, Monde OSRM, Multimodal, GTFS/OSM, Intégrité
```

---

## 4. Sources de Données, Qualité & Traçabilité

L'application applique une séparation stricte des sources via l'attribut `source_type` : **`LIVE`**, **`HISTORICAL`**, **`DEMO`** ou **`UNAVAILABLE`**. Aucune donnée simulée ou historique n'est présentée comme du temps réel.

| Jeu de données / API | Source | Volume vérifié | Usage & Spécificités |
|---|---|---|---|
| **Trafic Historique Waze** | Mendeley Data (`Dataset for traffic analysis in Casablanca, Morocco.xlsx`) | **73 920 observations** (`440` trajectoires $\times 24\text{h} \times 7\text{j}$), **22 communes** | Profils typiques par jour de la semaine (`monday..sunday`) sans dates calendaires. |
| **Extraction OSM Maroc** | Geofabrik (`morocco-261126.osm.pbf`, 244.8 Mo) | **355** autoroutes, **872** trunk, **1 518** primaires, **492** voies ferrées, **14** gares ONCF, **400** arrêts bus | Extraction locale haute précision via `osmium` dans `osm_casablanca_layers.json`. |
| **GTFS Casa Transport** | `SpaghettDev/CasaTransport-GTFS` (`gtfs-tramway/`) | **6 lignes** (`T1..T4`, `BW1..BW2`), **154 stations**, **4 333** points `shapes.txt`, **231** fréquences | Tracés aller & retour complets et intervalles théoriques (pas de GPS temps réel véhicules). |
| **Météo Casablanca** | Open-Meteo (`open-meteo-33.57N7.58W44m.csv` + API Live) | **8 784** relevés horaires 2024 + flux Live actuel | Température, humidité, précipitations, vent. Aucune valeur manquante en 2024. |
| **Accidents Routiers** | Portail Open Data `data.gov.ma` (`2022–2024.xlsx`) | 3 bilans annuels (`113 625` en 2022, `123 274` en 2023, `143 272` en 2024) | Agrégats **nationaux** (Agglomération vs Hors agglomération) sans coordonnées GPS. |
| **Trafic Temps Réel** | API TomTom Flow v4 & Incidents v5 (optionnelle) | 15 artères principales (`casablanca_arterials.json`, 53–677 pts OSM chacune) | Si `TOMTOM_API_KEY` absente/placeholder, repli explicite sur calibrage `HISTORICAL` Waze & incidents `DEMO`. |
| **Routage & Géocodage** | OSRM (`router.project-osrm.org`, `routing.openstreetmap.de`), Photon, Nominatim | Couverture mondiale | Profils voiture, vélo et marche distincts, autocomplétion mondiale & POI proximité. |

### Audits Qualité Résolus
- **Nombre exact d'observations Waze (73 920 vs 75 720)** : les 7 feuilles journalières contiennent exactement `440` lignes de trajectoires utiles chacune (`440 × 24 × 7 = 73 920`). L'écart de `1 800` lignes mentionné dans d'anciens journaux provenait de ~10–11 lignes d'en-têtes/pieds vides fusionnés avant la détection dynamique de la ligne d'en-tête et le filtrage des cellules `NaN`.
- **Anomalie décimale Waze** : correction déterministe appliquée sur les distances et temps exportés sans séparateur décimal (`val > 100 => val / 1000`).
- **Indexation commune Moulay Youssef** : réalignement des indices `110..114` dans les feuilles journalières vers la coordonnée `Moulay Youssef`.

---

## 5. Infrastructure & Traitement Distribué Big Data (Hadoop, HDFS, YARN, Spark, Hive)

SmartTraffic AI implémente concrètement les trois chapitres du cours universitaire de Big Data :
- **Chapitre 1 : Fondements du Big Data** : traitement des 3V sur Casablanca (73 920 relevés Waze, flux météo 8 784h, GTFS, OpenStreetMap Maroc 233 Mo) avec données structurées, semi-structurées et géographiques.
- **Chapitre 2 : Hadoop & Calcul Distribué** :
  - **Stockage HDFS** : Arborescence `/smarttraffic/raw`, `/processed`, `/analytics`, bloc 128 MB, réplication 1x.
  - **Paradigme MapReduce** : Scripts `mapper_commune_traffic.py` et `reducer_commune_traffic.py` consolidant **528 agrégations** ($22 \text{ communes} \times 24 \text{ heures}$) via Hadoop Streaming.
  - **Gestionnaire YARN** : ResourceManager (port 8088), NodeManager (port 8042) allouant 4 vCores et 4 Go de mémoire avec le service auxiliaire `mapreduce_shuffle`.
  - **Apache Spark 2.4.3 / PySpark** : Pipeline en 3 étages (Extraction $\rightarrow$ Nettoyage UDF/TTI $\rightarrow$ Agrégations Parquet Snappy partitionnées par `day_of_week`).
  - **Apache Hive** : Base `smarttraffic_db`, 4 tables externes Parquet et 5 requêtes HQL analytiques métier.
- **Chapitre 3 : Cluster & Monitoring** :
  - Déploiement multi-conteneurs `docker-compose.yml` avec ports d'administration hôte.
  - Interface web dédiée **Big Data Control Center** intégrée dans l'UI React.

### Conteneurs Docker & Réseau (`docker-compose.yml` & `smarttraffic_net`)
- **`smarttraffic-mongodb`** (`mongo:7.0`, service cœur toujours actif) : base opérationnelle `smarttraffic_db` exposée localement sur `127.0.0.1:27018` (`27017` interne Docker) sur `smarttraffic_net` (alias `mongodb`, `smarttraffic-mongodb`) pour éviter tout conflit avec un MongoDB Windows natif.
- **`smarttraffic-hadoop-spark`** (`choaib-image`, profils `bigdata`, `fullstack`) : cluster pseudo-distribué démarré par [docker_entrypoint.sh](bigdata/scripts/docker_entrypoint.sh) (résolution DNS locale, nettoyage verrous Derby, formatage idempotent si volume vierge, écoute `0.0.0.0`, HDFS, YARN, Spark Master/Worker et HiveServer2) avec aliases DNS (`namenode`, `resourcemanager`, `spark-master`, `hive-metastore`, `hiveserver2`) et volumes persistants `hadoop_data`.
- **`smarttraffic-backend` & `smarttraffic-frontend`** (profil optionnel `fullstack`) : conteneurisation complète FastAPI (`8000:8000`) + Nginx SPA avec proxy WebSocket `/api/` (`3000:80`).

| Service Big Data / DB / App | Port Hôte Windows | Port Interne | Rôle |
|---|---:|---:|---|
| HDFS NameNode UI | `9870` | `50070` | Exploration visuelle du Data Lake `/smarttraffic` & JMX |
| HDFS NameNode RPC | `9000` | `9000` | Protocole client HDFS (`fs.defaultFS`) |
| YARN ResourceManager UI | `8088` | `8088` | Supervision des applications distribuées MapReduce/Spark |
| HDFS DataNode UI | `9864` | `50075` | État des blocs distribués |
| YARN NodeManager UI | `8042` | `8042` | État des conteneurs locaux (vCores & RAM) |
| Spark Master UI | `8080` | `8080` | Tableau de bord du Master Spark & Workers |
| Spark Master RPC | `7077` | `7077` | Point de soumission d'applications Spark |
| HiveServer2 / Thrift | `10000` | `10000` | Requêtes SQL distribuées JDBC/Beeline sur `smarttraffic_db` |
| HiveServer2 Web UI | `10002` | `10002` | Interface d'administration HiveServer2 |
| MongoDB (`smarttraffic_db`) | `27018` | `27017` | Comptes JWT, favoris et vues analytiques matérialisées |
| Backend FastAPI *(dev ou fullstack)* | `8000` | `8000` | API REST + Swagger `/docs` + WebSocket `/api/traffic/ws` |
| Frontend React *(dev ou fullstack)* | `3000` | `3000` / `80` | Application web SPA + Proxy `/api` |

> **Note de sécurité & ports :** Utilisez `docker compose --profile bigdata stop` pour arrêter les conteneurs sans perdre vos volumes (`mongodb_data`, `hadoop_data`). N'utilisez jamais `docker compose down -v`, et ne démarrez pas simultanément d'anciens conteneurs partageant ces ports (ex. `choaib-yarn`, `hadoop-cluster`).

### Commandes d'Exploitation du Pipeline Big Data

#### A. Mode Cluster Docker Clé en Main
```bash
# 1. Démarrage de MongoDB et du cluster Hadoop/YARN/Spark/Hive
docker compose --profile bigdata up -d

# 2. Exécution du pipeline complet automatisé dans le conteneur
docker exec -it smarttraffic-hadoop-spark bash /bigdata/scripts/run_full_docker_pipeline.sh
```

#### B. Commandes Unitaires par Technologie
```bash
# Ingestion HDFS & création de l'arborescence Data Lake
docker exec smarttraffic-hadoop-spark bash /bigdata/ingestion/ingest_to_hdfs.sh

# Exécution Hadoop MapReduce Streaming (73 920 relevés -> 528 agrégats)
docker exec smarttraffic-hadoop-spark bash /bigdata/mapreduce/run_mapreduce.sh

# Soumission des jobs PySpark sur YARN (Étage 1 & 2 Nettoyage + Étage 3 KPI)
docker exec smarttraffic-hadoop-spark bash /bigdata/spark_jobs/submit_spark_jobs.sh

# Définition des tables Hive et exécution des requêtes SQL
docker exec smarttraffic-hadoop-spark hive -f /bigdata/hive/create_tables.hql
docker exec smarttraffic-hadoop-spark hive -f /bigdata/hive/analytical_queries.sql
```

#### C. Mode Local de Secours (Sans Docker)
Si Docker Desktop n'est pas disponible en salle de soutenance, le projet fournit un mode autonome de secours :
```bash
# Validation locale MapReduce (Mapper + Shuffle & Sort + Reducer)
python bigdata/mapreduce/test_mapreduce.py

# Validation du pipeline Spark local vers Parquet Snappy & KPI
python bigdata/spark_jobs/spark_stage1_cleaning.py
python bigdata/spark_jobs/spark_stage3_analytics.py

# Validation des 5 requêtes analytiques Hive
python bigdata/hive/test_hive_queries.py

# Suite complète de tests Big Data E2E (7/7 tests)
python tests/test_bigdata_pipeline.py
```

---

## 6. Pipeline Machine Learning, Anomalies, Explicabilité & MLOps

### Conception & Entraînement (`machine_learning/training/train_models.py`)
- **Séparation chronologique stricte (zéro fuite de données)** :
  - Entraînement : **Lundi à Jeudi** (`day_index <= 3`) $\rightarrow$ **42 240 observations** (57.1%).
  - Test / Validation : **Vendredi à Dimanche** (`day_index > 3`) $\rightarrow$ **31 680 observations** (42.9%).
- **51 Features explicatives (`machine_learning/features.py`)** : `distance_km`, `free_flow_time_min`, encodage cyclique trigonométrique $(\sin/\cos)$ de l'heure (`0..23`) et du jour (`0..6`), indicateur week-end et encodage One-Hot des 22 communes d'origine/destination.
- **Cible prédite** : `travel_time_min` (temps de parcours en minutes).

### Benchmark Mesuré (`machine_learning/models/metrics.json`)

| Modèle évalué | R² Score (Test) | MAE Temps | RMSE Temps | MAE Vitesse | Statut |
|---|---:|---:|---:|---:|---|
| **HistGradientBoosting** | **86.97%** (`0.8697`) | **0.878 min** | **1.216 min** | **3.50 km/h** | **CHAMPION DÉPLOYÉ** |
| RandomForestRegressor | 86.64% (`0.8664`) | 0.828 min | 1.232 min | 3.06 km/h | Challenger |
| Linear Ridge Baseline | 75.09% (`0.7509`) | 1.299 min | 1.682 min | 5.36 km/h | Baseline |

- **Marge statistique d'intervalle de confiance à 95%** : $\pm 1.96 \times \sigma_{\text{résiduel}} = \pm 2.298\text{ min}$ ($\sigma = 1.172\text{ min}$).
- **Inférence (`predictor.py`)** : résolution des alias (`Maarif` $\rightarrow$ `El Maarif`), calcul réel de la distance inter-communale via centroïdes Haversine (`communes_metadata.parquet`), prévisions multi-horizons (`+15m`, `+30m`, `+60m`, `+2h`, `+3h`) et courbe horaire 24h.
- **Explicabilité IA Locale (`explain_prediction`)** : décomposition contrefactuelle réelle mesurant l'impact en minutes de la distance/flux libre, du créneau horaire cyclique, de la congestion structurelle O-D et du profil jour/week-end.
- **Détection d'Anomalies (`GET /api/traffic/anomalies`)** : repérage des chutes anormales de vitesse (> 45 % par rapport à la vitesse de flux libre) avec score d'anomalie, niveau de sévérité (`MODERATE`, `HIGH`, `CRITICAL`) et cause probable.
- **Registre MLOps & Faisabilité GNN (`GET /api/predictions/registry`)** : comparaison versionnée des 3 modèles et documentation transparente sur les prérequis des Graph Neural Networks (`ST-GCN`, `DCRNN`, `A3T-GCN` en architecture prête / expérimentale).

---

## 7. Cartographie Mondiale, Navigation Intelligente, Éco-Routing & Multimodal

### A. Fournisseurs Cartographiques (`frontend/src/config/mapConfig.ts`)
- **OpenStreetMap Standard**, **ESRI Dark Gray Canvas**, **ESRI World Imagery Satellite**, **ESRI World Street Map**.

### B. Stratégie de Routage Duale & Sélection Interactive (`routing_service.py`, `RoutesPage.tsx`)
1. **Sélection sur Carte & Marqueurs Draggables** : boutons *« Choisir sur carte »* pour Départ, Destination et Étapes intermédiaires, curseur mire, marqueurs `D` (vert) et `A` (rouge) repositionnables par glisser-déposer, avec géocodage inversé automatique Nominatim et recalcul OSRM.
2. **Détection automatique par zone (`coverage_service.py`)** :
   - **Dans Casablanca (`CASABLANCA_TRAFFIC_AWARE`)** : géométries OSRM croisées avec les 15 axes suivis, incidents `LIVE` et macro-inférence ML inter-communale, jusqu'à 3 stratégies (*Smart AI Trafic*, *Plus rapide*, *Plus court*).
   - **Hors Casablanca / Maroc & Monde (`GLOBAL_SHORTEST_DISTANCE`)** : OSRM (*Voiture*, *Vélo* OSM.de, *Marche* OSM.de) sans fabrication de congestion fictive.
3. **Éco-Routing & Bilan Carbone (`POST /api/routes/eco-calculate`)** : calcul estimatif des émissions $CO_2$ (kg, g/km), consommation (`L` / `kWh`), coût en MAD et gain relatif pour 4 motorisations (*Essence*, *Diesel*, *Hybride*, *Électrique*) basé sur les facteurs WLTP et le mix électrique ONEE Maroc.
4. **Routage Intermodal Combiné (`POST /api/routes/multimodal`)** : combinaison *Voiture $\rightarrow$ Parking Relais P+R $\rightarrow$ Tramway T1/T2 $\rightarrow$ Marche finale* avec estimation durée/coût/CO₂ (indication explicite des horaires GTFS statiques Casa Transports).
5. **Exports & Guidage Vocal** : téléchargement direct aux formats **`.gpx`** et **`.kml`**, partage par deep-link URL, favoris/historique et synthèse vocale multilingue (**Français**, **Anglais**, **Arabe** selon disponibilité des voix TTS du navigateur).

---

## 8. Crowdsourcing Citoyen, WebSockets Temps Réel & Géofencing

- **Signalement participatif (`CitizenReportModal.tsx`, `citizen_reports_service.py`)** : signalement géolocalisé depuis le Dashboard ou la Carte (8 types d'événements, 4 niveaux de sévérité, position GPS ou pointage carte).
- **Validation communautaire** : votes *« Confirmer »* et *« Résolu »* directement depuis les popups Leaflet (bascule automatique en statut `RESOLVED` après consensus $\ge 3$ résolutions).
- **WebSockets Temps Réel (`/api/traffic/ws`)** : diffusion push instantanée des nouveaux signalements et votes avec heartbeat `ping`/`pong`, reconnexion automatique et fallback REST.
- **Géofencing de proximité (500 m)** : surveillance opt-in basée sur le GPS du navigateur déclenchant une alerte dans `NotificationCenter` et via l'API Web Notifications lorsqu'un incident critique actif se trouve à moins de 500 m.

---

## 9. Simulation Urbaine « What-If » & Espace Décisionnel Collectivités

- **Simulateur « What-If » (`POST /api/traffic/simulate-what-if`)** : modélisation expérimentale de l'impact d'une fermeture d'artère (ex. *Bd Zerktouni*, *Bd d'Anfa*, *Autoroute A3*, *Rocade Sud*) selon l'heure de pointe et le taux de report de volume, avec identification des segments impactés et des délestages recommandés (rocades et Tramway T1/T2).
- **Espace Décisionnel Collectivités (`GET /api/analytics/executive-report`, `GET /api/analytics/export/csv`)** : rapport exécutif destiné à la **Commune Urbaine de Casablanca** et **Casa Transports** regroupant les KPI métropolitains, les 5 communes les plus congestionnées, les recommandations d'action, le téléchargement CSV serveur et l'impression/export **Rapport PDF**.

---

## 10. Catalogue Complet des Endpoints API REST & WebSocket (FastAPI)

Documentation interactive auto-générée accessible sur **`http://localhost:8000/docs`** (Swagger UI) et `/redoc`.

| Domaine | Méthode / Protocole & Route | Description |
|---|---|---|
| **Santé / Admin** | `GET /api/health`, `GET /api/admin/health` | Vérification de disponibilité générale et backend |
| | `GET /api/admin/system-status` | Télémétrie live : MongoDB, sondes HDFS/YARN/Spark/Hive, métriques ML, providers & disque |
| | `GET /api/admin/bigdata-telemetry` | Sondes en direct HDFS (`9870`/`50070`), YARN (`8088`), Spark (`8080`), Hive (`10000`) + résultats MapReduce/Hive |
| **Trafic & Smart City** | `GET /api/traffic/flow`, `/incidents`, `/summary` | État des 15 artères OSM (`LIVE` TomTom ou `HISTORICAL` Waze), perturbations et synthèse |
| | `GET /api/traffic/reports`, `POST /api/traffic/reports` | Liste et création de signalements citoyens géolocalisés |
| | `POST /api/traffic/reports/{id}/vote` | Vote communautaire (`CONFIRM` ou `RESOLVE`) |
| | `WS /api/traffic/ws` | Flux WebSocket temps réel (nouveaux signalements, votes, heartbeat) |
| | `GET /api/traffic/anomalies` | Détection des ruptures de vitesse anormales |
| | `POST /api/traffic/simulate-what-if` | Simulation d'impact de fermeture d'axe routier |
| **Routage & Éco** | `POST /api/routes/calculate` | Calcul d'itinéraire mondial / Traffic-Aware avec waypoints, alternatives et steps Turn-by-Turn |
| | `POST /api/routes/eco-calculate` | Bilan CO₂, consommation et coût MAD (Essence/Diesel/Hybride/Électrique) |
| | `POST /api/routes/multimodal` | Calcul intermodal combiné Voiture + Tramway T1/T2 + Marche |
| | `POST /api/routes/export/gpx`, `/export/kml` | Export XML standard `.gpx` et `.kml` du tracé réel |
| | `POST /api/routes/favorites`, `GET /api/routes/favorites` | Gestion des favoris dans MongoDB (JWT Bearer) |
| **Géocodage** | `GET /api/geocoding/search`, `/reverse`, `/nearby` | Autocomplétion Photon, géocodage inversé Nominatim & POI proximité |
| **Prédictions IA** | `POST /api/predictions/predict` | Temps de parcours, vitesse, TTI et intervalle de confiance à 95% |
| | `POST /api/predictions/forecast` | Prévisions `+15m..+3h`, courbe 24h, explication IA & contributions locales des features |
| | `GET /api/predictions/models-metrics`, `/registry` | Benchmark complet des modèles et registre MLOps / recherche GNN |
| **Smart City & MLOps** | `GET /api/smart-city/data-catalog`, `POST /data-verify`, `GET /data-quality` | Gouvernance SHA-256 des 7 datasets et suite qualité (15/15 checks = 100%) |
| | `GET /api/smart-city/shap-summary`, `/gnn-benchmark`, `/mlflow-experiments` | Explicabilité SHAP (`TreeExplainer`), `Spatial-GCN-MLP` et runs MLflow SQLite |
| | `GET /api/smart-city/accident-risk`, `/computer-vision`, `/road-quality` | Risque multi-facteurs, architecture Vision privacy-by-design et voirie |
| | `GET /api/smart-city/parkings`, `/accessibility`, `/air-quality` | 250 parkings OSM (+ proximité), 50 points PMR et qualité de l'air Open-Meteo CAMS |
| | `GET /api/smart-city/emergency-route`, `/historical-explorer`, `/city-comparison`, `/infra-architecture` | Routage secours consultatif, explorateur 73k Parquet, multi-villes et état Kafka/PostGIS/Airflow |
| **Analytique** | `GET /api/analytics/communes`, `/commune/{name}`, `/city-barometer`, `/heatmap` | Profils des 22 communes, baromètre 24h et matrice `7j × 24h` |
| | `GET /api/analytics/accidents`, `/weather-historical`, `/transit-network`, `/osm-layers` | Accidents 2022–2024, météo 2024, GTFS 154 stations & couches OSM PBF |
| | `GET /api/analytics/executive-report`, `/export/csv` | Rapport exécutif collectivités et export CSV tabulaire |
| **Météo & Auth** | `GET /api/weather/current`, `POST /api/auth/register`, `/login`, `GET /me` | Météo Open-Meteo Live/Parquet et authentification Argon2 + JWT HS256 |

---

## 11. Frontend React, Design System, UX Mobile-First & PWA

- **Design System UI (`frontend/src/components/ui/`)** : composants réutilisables (`Card`, `Badge`, `Button`, `Input`, `Modal`, `Skeleton`, `Tabs`, `Tooltip`), palette de commandes globale (`Ctrl+K`) et `ErrorBoundary`.
- **Modes Clair & Sombre sans scintillement (`ThemeContext.tsx`)** : bascule instantanée synchronisée avec les tuiles cartographiques.
- **Design Mobile-First & Navigation Tactile (`BottomNav.tsx`)** : barre inférieure (`Contrôle`, `Carte`, `IA Studio`, `Itinéraires`, et tiroir `Plus`), gestion `safe-area-inset-bottom` et défilement fluide automatique vers la carte lors de la sélection d'itinéraire sur smartphone.
- **Navigation GPS Temps Réel (`RoutesPage.tsx`)** : suivi `watchPosition`, détection de déviation (> 180 m), synthèse vocale multilingue (`FR`/`EN`/`AR`) et export GPX/KML.
- **Code Splitting & PWA (`vite.config.ts`, `manifest.json`, `sw.js`)** : chunks séparés (`vendor-react`, `vendor-leaflet`, `vendor-recharts`, `vendor-icons`) et mise en cache strictement statique.

---

## 12. Installation Locale, Docker & Configuration (`.env` & Clés API)

### Prérequis
- **Python 3.11 ou 3.12**
- **Node.js 18+ et npm**
- **Docker & Docker Compose** (optionnel pour MongoDB & le cluster Hadoop/Spark)

### 1. Cloner et configurer l'environnement
```bash
cp .env.example .env
```
Variables principales dans `.env` :
```env
APP_NAME="SmartTraffic AI"
ENVIRONMENT=development
CORS_ORIGINS=["http://localhost:3000","http://127.0.0.1:3000"]

# MongoDB (optionnel en dev : bascule Parquet automatique si inactif)
MONGO_ROOT_USERNAME=smarttraffic_admin
MONGO_ROOT_PASSWORD=VOTRE_MOT_DE_PASSE_FORT
MONGO_DATABASE=smarttraffic_db
MONGO_HOST_PORT=27018
MONGO_URI=mongodb://smarttraffic_admin:VOTRE_MOT_DE_PASSE_FORT@127.0.0.1:27018/smarttraffic_db?authSource=admin

# JWT
JWT_SECRET_KEY=GENEREZ_UNE_CLE_SECRETE_ALEATOIRE_LONGUE
JWT_ALGORITHM=HS256
JWT_ACCESS_TOKEN_EXPIRE_MINUTES=60

# TomTom Traffic (optionnel)
TOMTOM_API_KEY=YOUR_TOMTOM_API_KEY_HERE
```

### Obtenir une clé API TomTom (Optionnel — Trafic Live Casablanca)
Sans clé valide, la plateforme bascule automatiquement sur les profils historiques Waze et indique explicitement `HISTORICAL` / `DEMO` dans l'interface :
1. Créer un compte gratuit sur [TomTom Developer Portal](https://developer.tomtom.com/).
2. Créer une application et activer les produits **Traffic Flow API** et **Traffic Incidents API** (quota gratuit habituel : ~2 500 requêtes/jour hors usage commercial).
3. Copier la clé générée dans `.env` (`TOMTOM_API_KEY=...`) puis redémarrer le backend FastAPI.

*Les services **OpenStreetMap**, **ESRI**, **OSRM / OSM.de**, **Photon**, **Nominatim** et **Open-Meteo** fonctionnent sans création de clé API payante.*

### 2. Lancer le Backend FastAPI
```bash
python -m venv .venv
.venv\Scripts\activate      # Windows (ou source .venv/bin/activate sous Linux/Mac)
pip install -r backend/requirements.txt
python -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --reload
```

### 3. Lancer le Frontend React Vite
```bash
cd frontend
npm install
npm run dev -- --host 0.0.0.0 --port 3000
```
Accès web : **`http://localhost:3000`** | Documentation API Swagger : **`http://localhost:8000/docs`**.

---

## 13. Tests Automatisés & Validation Vérifiée

Quatre suites de tests indépendantes + compilation TypeScript stricte valident l'ensemble de la plateforme :

```bash
# 1. Compilation TypeScript stricte + build production Vite (0 erreur)
cd frontend && npm run build

# 2. Tests unitaires & d'intégration FastAPI + Smart City + Évolution MLOps (27/27 PASSED)
python -m pytest tests/test_backend_api.py tests/test_smart_city_endpoints.py tests/test_smart_city_evolution.py -v

# 3. Tests de validation de l'architecture Big Data (7/7 SUCCÈS)
python tests/test_bigdata_pipeline.py

# 4. Tests HTTP des endpoints via Backend (8000) & Proxy Vite (3000) (10/10 PASS)
python tests/test_e2e_endpoints.py

# 5. Tests complets des scénarios mondiaux, multimodaux, GTFS, OSM & intégrité données (8/8 SUCCÈS)
python tests/test_global_scenarios.py
```

### Documentation Complète d'Architecture, Ingénierie & Exploitation (`docs/`)
- 🏗️ [Architecture Technique Globale (docs/architecture.md)](docs/architecture.md)
- 📊 [Catalogue & Gouvernance des Datasets (docs/DATASETS.md)](docs/DATASETS.md)
- 🔄 [Pipelines Data Engineering, Qualité, Airflow & Kafka (docs/DATA_PIPELINES.md)](docs/DATA_PIPELINES.md)
- 🤖 [Machine Learning, SHAP XAI, GNN & MLflow (docs/MACHINE_LEARNING.md)](docs/MACHINE_LEARNING.md)
- 🗄️ [Infrastructure Big Data HDFS Medallion & Docker (docs/BIG_DATA.md)](docs/BIG_DATA.md)
- 🔌 [Documentation API REST & WebSocket Complète (docs/API_DOCUMENTATION.md)](docs/API_DOCUMENTATION.md)
- 🚀 [Guide de Déploiement Local, Docker & Cloud (docs/DEPLOYMENT.md)](docs/DEPLOYMENT.md)
- 🔒 [Sécurité, Secrets & Privacy-by-Design (docs/SECURITY.md)](docs/SECURITY.md)
- ✅ [Rapport de Tests Vérifié (docs/TEST_REPORT.md)](docs/TEST_REPORT.md)
- 🗺️ [Feuille de Route (docs/ROADMAP.md)](docs/ROADMAP.md)
- 📘 [Guide Pédagogique Universitaire (docs/BIGDATA_UNIVERSITY_GUIDE.md)](docs/BIGDATA_UNIVERSITY_GUIDE.md)
- 📋 [Rapport d'Audit Technique Big Data (docs/BIGDATA_FINAL_AUDIT.md)](docs/BIGDATA_FINAL_AUDIT.md)
- 🛠️ [Guide Activation Docker (docs/BIGDATA_DOCKER_ACTIVATION.md)](docs/BIGDATA_DOCKER_ACTIVATION.md) & [Rapport Pipeline (docs/BIGDATA_PIPELINE_VALIDATION_REPORT.md)](docs/BIGDATA_PIPELINE_VALIDATION_REPORT.md)

Couverture validée :
- Itinéraires **Casablanca Traffic-Aware + ML** (*Twin Center $\rightarrow$ Morocco Mall*, *El Maarif $\rightarrow$ Anfa*, *Sidi Maarouf $\rightarrow$ Casa Voyageurs*, *Ain Sebaa $\rightarrow$ Technopark*).
- Itinéraires **Maroc & International OSRM** (*Marrakech $\rightarrow$ Essaouira*, *Paris $\rightarrow$ Versailles*, *Madrid $\rightarrow$ Toledo*, *New York $\rightarrow$ Brooklyn*, *London $\rightarrow$ Heathrow*).
- **Smart City & Temps Réel** : signalements citoyens participatifs, votes communautaires, WebSockets `/api/traffic/ws`, détection d'anomalies, Éco-Routing WLTP, routage intermodal P+R + Tramway, exports GPX/KML, simulateur What-If, rapport exécutif & CSV, explicabilité ML et sondes live Hadoop/YARN/Spark/Hive.
- Intégrité stricte du champ `source_type` et cohérence des métriques ML (`R² = 0.8697`, 22 communes, 168 cellules Heatmap, 8 784h météo).

---

## 14. Déploiement Production (Docker, Render, Vercel)

### Architecture Cloud & Conteneurisée Recommandée
1. **Mode Tout-Docker (`docker compose --profile bigdata --profile fullstack up -d --build`)** : lance conjointement MongoDB 7.0, Hadoop/YARN/Spark/Hive, FastAPI (`8000`) et Frontend Nginx (`3000`) sur le réseau `smarttraffic_net`.
2. **Backend FastAPI (`render.yaml` / `Dockerfile.backend`)** :
   - Déployer sur **Render**, **Railway** ou **Fly.io** (image multi-stage Python 3.12 incluant `backend/`, `machine_learning/`, `dataset/processed/` et `dataset/analytics/`).
   - Configurer les variables d'environnement secrètes directement dans la console du fournisseur (`JWT_SECRET_KEY`, `MONGO_URI` MongoDB Atlas, `TOMTOM_API_KEY`, `CORS_ORIGINS`, `ENVIRONMENT=production`).
3. **Frontend SPA React (`vercel.json` / `Dockerfile.frontend`)** :
   - Déployer `frontend/` sur **Vercel** ou **Cloudflare Pages** (ou via `Dockerfile.frontend` sous Nginx).
   - Mettre à jour l'URL cible `/api/(.*)` dans `vercel.json` vers l'URL HTTPS de votre backend Render.
   - Le contexte **HTTPS** est requis en production pour autoriser la géolocalisation GPS (`navigator.geolocation`), les notifications Web et l'installation PWA.
4. **Base de données** : utiliser **MongoDB Atlas** (cluster managé M0 gratuit ou supérieur) en production avec mot de passe fort et liste blanche IP.

---

## 15. Licence, Conformité & Limites Connues

- **Données & Attributions** : © Contributeurs OpenStreetMap (ODbL), © Esri / ArcGIS Online, Casa Transport (GTFS statique), Mendeley Data (Waze Casablanca Historical Traffic), Open-Meteo, `data.gov.ma`.
- **Limites connues documentées** :
  1. Sans `TOMTOM_API_KEY` active, le flux temps réel et les incidents basculent en mode `HISTORICAL` / `DEMO` clairement affiché.
  2. Le modèle ML `HistGradientBoosting` est entraîné sur les profils historiques de **Casablanca uniquement** (`73 920` obs.) : il n'est **jamais** appliqué hors Casablanca.
  3. Le flux GTFS Casatramway/Busway fournit des tracés et fréquences planifiés officiels, sans télémétrie GPS temps réel des rames/bus.
  4. Les statistiques d'accidents 2022–2024 portent sur des totaux nationaux agrégés sans géolocalisation par segment routier.
  5. Les calculs Éco-Routing ($CO_2$), simulations « What-If » et recherches GNN spatio-temporelles sont explicitement étiquetés comme des estimations théoriques ou architectures expérimentales tant qu'une télémétrie continue par segment routier n'est pas disponible.
- **Licence logicielle** : Code source distribué sous licence **MIT**.
