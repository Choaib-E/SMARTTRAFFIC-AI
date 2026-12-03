# Catalogue des Datasets & Gouvernance — SmartTraffic AI

Le catalogue gouverné est maintenu par [`data_engineering/dataset_manager.py`](../data_engineering/dataset_manager.py) et exporté dans [`dataset/datasets_catalog.json`](../dataset/datasets_catalog.json).

## 1. Inventaire Vérifié des 7 Datasets

| ID Dataset | Nom | Source | Licence | Statut Local | Taille | Validation |
|---|---|---|---|---|---:|---|
| `waze_casablanca` | Waze Historical Traffic Casablanca (22 Communes) | Mendeley Data | CC BY 4.0 | `AVAILABLE_LOCAL` | 1.64 Mo | `VALIDATED_PROCESSED` (73 920 lignes Parquet) |
| `osm_morocco_pbf` | OpenStreetMap Maroc (Geofabrik PBF) | Geofabrik / OSM | ODbL 1.0 | `AVAILABLE_LOCAL` | 233.46 Mo | `VALIDATED_PROCESSED` (couches, 250 parkings, 50 PMR, graphe) |
| `narsa_accidents` | Statistiques Nationales Accidents NARSA (2022–2024) | `data.gov.ma` | Open Data Maroc | `AVAILABLE_LOCAL` | Local XLSX | `VALIDATED_PROCESSED` |
| `open_meteo_casablanca` | Open-Meteo Historique 2024 & Air Quality | Open-Meteo / CAMS | CC BY 4.0 | `AVAILABLE_LOCAL` | 8 784 h | `VALIDATED_PROCESSED` + Live API |
| `casatransport_gtfs` | GTFS Officiel Casatramway & Casabusway | Casa Transport | Open Data Transport | `AVAILABLE_LOCAL` | 154 arrêts, 6 lignes | `VALIDATED_PROCESSED` |
| `nyc_tlc_benchmark` | NYC TLC Yellow Taxi Trip Records | NYC TLC | Domaine public | `NOT_DOWNLOADED_OPT_IN` | Optionnel | Téléchargement sélectif HTTP Range sur demande |
| `metr_la_pems_bay` | METR-LA / PeMS-Bay Traffic Graph Benchmark | Caltrans / Zenodo | Académique | `NOT_DOWNLOADED_OPT_IN` | Optionnel | Téléchargement sélectif sur demande |

## 2. Traçabilité & Intégrité
- Calcul d'empreintes **SHA-256** et vérification d'espace disque libre avant tout téléchargement (`422.8+ Go` libres observés).
- Empreintes vérifiables via CLI (`python data_engineering/dataset_manager.py`) ou endpoint `POST /api/smart-city/data-verify` et page frontend **Data & MLOps**.
- **Limitation documentée** : le jeu `waze_casablanca` contient 440 trajectoires × 24h × 7 jours (`Lundi`..`Dimanche`) sans date calendaire `YYYY-MM-DD`, et ne prétend jamais fournir de flux temps réel.
