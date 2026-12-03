# Feuille de Route (Roadmap) — SmartTraffic AI

## Phase Actuelle Accomplie (V2.5 Smart City)
- [x] Pipeline Data Engineering complet : catalogue SHA-256 (7 datasets), moteur qualité (15/15, 100%), extractions OSM Smart City (`250` parkings, `1 633` nœuds graphe, `50` points PMR).
- [x] Architecture Big Data Medallion HDFS (`raw` -> `models`), Kafka streaming + buffer JSONL, Airflow DAG `smarttraffic_casablanca_medallion_pipeline`.
- [x] IA & MLOps : Champion `HistGradientBoosting` (`R² 0.8697`, `MAPE 13.90%`), SHAP `TreeExplainer`, benchmark `Spatial-GCN-MLP`, tracking MLflow SQLite, indice de risque d'accident & architecture Vision privacy-by-design.
- [x] PostGIS schema (`GIST`, `ST_DWithin`) + repli géodésique et profils Docker `gis` / `streaming`.
- [x] API `/api/smart-city/*` (16 endpoints) et interfaces React `Smart City Hub` + `Data & MLOps`.

## Prochaines Évolutions Prioritaires (Déploiement Terrain)
1. **Raccordement Capteurs & Parkings Live** : connecter les API opérateurs de stationnement / capteurs routiers locaux pour passer les parkings et la vitesse segmentaire de `OSM/HISTORICAL` à `LIVE`.
2. **Activation Conteneurs Airflow & Kafka en Production** : déployer le scheduler Airflow pour automatiser la mise à jour quotidienne `0 2 * * *` vers HDFS et MongoDB/PostGIS.
3. **Extension Multi-Villes** : ingérer les datasets GTFS & Waze/OSM de **Rabat-Salé**, **Marrakech** et **Tanger** pour activer les cartes comparatives actuellement marquées `NOT_AVAILABLE`.
4. **Ré-entraînement GNN sur Séries Temporelles de Capteurs** : lorsqu'un flux continu par arc routier sera raccordé, remplacer l'agrégation OD communale par un graphe temporel de boucles inductives/GPS.
