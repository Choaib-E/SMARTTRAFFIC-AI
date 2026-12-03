# SmartTraffic AI — Journal Quotidien de Développement (DEV JOURNAL)

## Session : 28 Novembre 2026

### 1. Ingestion Big Data HDFS & Gestion SafeMode
- Résolution du SafeMode HDFS lié au re-enregistrement du DataNode monoposte.
- Correction du script d'ingestion `bigdata/ingestion/ingest_to_hdfs.sh` pour traiter les espaces et caractères des chemins d'origine.
- Téléversement réussi de l'intégralité des jeux de données bruts :
  - `waze_casablanca.xlsx` (1.72 Mo) -> `/smarttraffic/raw/waze/`
  - `open_meteo_casablanca_2024.csv` -> `/smarttraffic/raw/weather/`
  - GTFS Tramway/Busway (10 fichiers `.txt`) -> `/smarttraffic/raw/gtfs/`
  - Statistiques nationales des accidents (2022, 2023, 2024) -> `/smarttraffic/raw/accidents/`
- Documentation complète rédigée dans `docs/hadoop.md` et `docs/spark.md`.

### 2. Nettoyage des Données Waze & Pipeline Analytique
- Détection et résolution de l'anomalie de format numérique décimal du dataset Waze.
- Traitement des 7 feuilles journalières (`Table 5. Monday` à `Table. 11 Sunday`) et forward-fill des cellules fusionnées de communes.
- Génération de 73 920 observations structurées en format Parquet avec compression Snappy et partitionnement par `day_of_week`.
- Agrégation des profils horaires par commune et construction du baromètre de congestion de Casablanca.
- Export et matérialisation directe vers les collections MongoDB et Parquet analytique :
  - `analytics_communes_kpi` (22 communes uniques)
  - `analytics_city_hourly` (24 tranches horaires)

### 3. Modélisation Machine Learning
- Conception d'un pipeline de feature engineering cyclique temporel ($\sin/\cos$) et spatial (One-Hot, 51 features).
- Évaluation comparative sur split chronologique indépendant (Train Lundi-Jeudi 42 240 obs / Test Vendredi-Dimanche 31 680 obs) :
  - Linear Ridge Baseline : $R^2 = 75.09\%$, RMSE = 1.682 min, MAE = 1.299 min.
  - Random Forest : $R^2 = 86.64\%$, RMSE = 1.232 min, MAE = 0.828 min.
  - **HistGradientBoosting** : **$R^2 = 86.97\%$**, **RMSE = 1.216 min**, **MAE = 0.878 min** (Modèle Champion).
- Sérialisation du bundle de prédiction dans `machine_learning/models/traffic_model.joblib`.
- Création du module d'inférence `predictor.py` avec bornes de confiance à 95%.

### 4. Backend FastAPI & Sécurité
- Implémentation de l'application FastAPI (`backend/app/main.py`) et de l'architecture modulaire en routers.
- Sécurisation JWT avec hachage Argon2.
- Proxy TomTom avec cache mémoire TTL pour préserver le quota de requêtes.
- Intégration de 12 tests d'intégration unitaires (`tests/test_backend_api.py`) : 100% de succès.

### 5. Frontend React & SIG Leaflet
- Création du projet Vite + React 18 + TypeScript + Tailwind CSS dans `frontend/`.
- Implémentation du composant cartographique haute performance `TrafficMap.tsx` :
  - Couche des flux de trafic colorés par niveau de congestion.
  - Couche des incidents avec marqueurs dynamiques pulsants.
  - Couche du réseau Casatramway (154 stations).
- Implémentation des 6 vues applicatives complètes (Dashboard, Carte, Studio de Prédictions IA, Calculateur d'Itinéraires, Analytique Big Data, Console d'Administration).
- Compilation de production (`npm run build`) validée sans aucune erreur.
