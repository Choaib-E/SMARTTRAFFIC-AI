# RAPPORT DES TESTS PRÉ-PRODUCTION — SMARTTRAFFIC AI

> **Branche auditée** : `deploy/production-readiness` (base : `finalization/pre-production-ready` @ `65aff2d`, points de restauration : `pre-finalization-backup-8c954cc`, `pre-final-audit-717eed4`)  
> **Décision d’hébergement** : **EN ATTENTE DE VALIDATION UTILISATEUR** (aucun déploiement automatique déclenché)

---

## 1. Synthèse des résultats par catégorie

| Catégorie de test | Commande / Outil utilisé | Statut | Résultat exact observé |
|---|---|---|---|
| **Compilation Frontend (TypeScript + Vite)** | `cd frontend ; npm run build` | **PASS** | `tsc && vite build` terminé avec code `0` en `8.43s` (`3 187` modules transformés avec `maplibre-gl@^5.24.1`, `dist/` généré) |
| **Suite Pytest Backend, Smart City & RBAC** | `python -m pytest tests/test_backend_api.py tests/test_smart_city_endpoints.py tests/test_smart_city_evolution.py tests/test_security_authorization.py -v` | **PASS** | `30 passed, 1 warning` en `18.74s` (incluant contrôles `401` anonyme / `403` `USER` / `200` `ADMIN` sur `/api/admin/*`, workflow incidents et `data-verify`/`data-download`/`data-quality?refresh=true`) |
| **Tests E2E HTTP (Direct `:8000` & Proxy `:3000`)** | `python tests/test_e2e_endpoints.py` | **PASS** | `10/10` vérifications HTTP `200 OK` (Health, Flow, Incidents, Summary, Weather, Prediction, Metrics, Routes, Transit) |
| **Scénarios Fonctionnels Globaux** | `python tests/test_global_scenarios.py` | **PASS** | Tous les scénarios réussis (Casablanca ML, 5 villes mondiales OSRM, Voiture/Vélo/Marche, Waypoints, Photon/POI, GTFS/OSM, Analytique 22 communes) |
| **Suite Big Data (Hadoop/YARN/Spark/Hive)** | `python tests/test_bigdata_pipeline.py` | **PASS** | `7/7` tests réussis + télémétrie `/api/admin/bigdata-telemetry` (`HTTP 200`, `hdfs_live`, `yarn_live`, `spark_live`, `hive_live` actifs) |
| **Nouvelles fonctionnalités V2 (Live `:8000` & WS)** | Sonde Python E2E sur Assistant IA, Workflow Incidents, Multimodal & WebSocket | **PASS** | Assistant IA `5/5` intentions `HTTP 200` ; anti-duplication incidents (`deduplicated=True`, `confirmations_count=2`) + workflow `VERIFIED → IN_PROGRESS → RESOLVED` (`HTTP 200`) ; `/routes/multimodal` enrichi (`4` modes, `walking_time_min`, `waiting_time_min`, `transfers_count`, `pmr_accessible`) ; `WS /api/traffic/ws` (`101 Switching Protocols`) |
| **Contrôle des Tuiles Cartographiques Réelles** | Script Python HTTP sur coordonnées Casablanca (`z=12/15/19`) | **PASS** | Anciens endpoints CARTO identifiés comme fautifs (`API KEY REQUIRED`) et remplacés ; ESRI World Imagery, ESRI Boundaries & Places, ESRI Transportation, ESRI Dark Gray, OSM Standard, OpenTopoMap et OpenFreeMap vérifiés `HTTP 200` et inspectés visuellement sans filigrane |
| **Service des 12 Images Casablanca (`/images/*`)** | Requête HTTP `http://127.0.0.1:3000/images/*` + vérification `frontend/dist/images/` | **PASS** | `12/12` en `HTTP 200` (`image1.avif` à `image12.jpg`), présentes dans `dist/images/` |
| **Audit Sécurité API & Latence (sonde HTTP)** | Sonde Python sur `:8000` (`auth`, erreurs `401/404/422`, temps de réponse) | **PASS** | Latences mesurées de `1.3 ms` (`/favorites` non auth `401`) à `223.2 ms` (`/traffic/flow`) ; forçage `role="USER"` sur `/register` validé ; mauvais mot de passe retourne `HTTP 401` |
| **Conteneurs Docker & Base MongoDB** | `docker ps -a` + connexion Motor `:27018` | **PASS** | `smarttraffic-mongodb` (`Up (healthy)`), `smarttraffic-hadoop-spark` (`Up (healthy)`), collections `users`, `analytics_communes_kpi`, `analytics_city_hourly` |
| **Audit Dépendances Frontend (`npm audit`)** | `cd frontend ; npm audit --omit=dev` | **PASS** | **`found 0 vulnerabilities`** après montée de `maplibre-gl` vers **`^5.24.1`** (`GHSA-jrc7-96c5-q579` corrigée) et adaptation `canvasContextAttributes: { antialias: true }` |
| **Inspection Visuelle Navigateur Multi-Écrans (`1920`, `1440`, `1024`, `768`, `430`, `390`, `360 px`)** | Sous-agent `browser` (`chrome_devtools` MCP) & vérification Playwright | **NOT TESTED** | `BLOCKED` : `chrome_devtools` n’a pas trouvé `DevToolsActivePort` (`Chrome` remote debugging inactif) et `playwright` n’est pas installé (`playwright: False`). Rendu visuel réel non capturé automatiquement |
| **Tests de Charge / Stress Production** | Non exécuté (Locust / k6 absents) | **NOT TESTED** | Aucun test de montée en charge concurrente exécuté |
| **PostgreSQL/PostGIS, Kafka & Airflow en cluster actif** | Inspection services & connecteurs | **NOT TESTED** | Modules fonctionnant via replis locaux vérifiés (`Haversine`, tampon JSONL, DAG statique), sans serveurs PostGIS/Kafka/Airflow démarrés |

---

## 2. Erreurs rencontrées durant l’audit et corrections apportées

1. **Filigrane `"API KEY REQUIRED"` sur Smart City Hub et les cartes** *(Gravité : Critique UI)*
   - **Cause réelle observée** : Les tuiles raster `basemaps.cartocdn.com` (`dark_only_labels`, `light_only_labels`, `voyager`, `dark_all`) renvoient des tuiles marquées `API KEY REQUIRED — carto.com/basemaps/apikey`.
   - **Correction** : Remplacement complet dans [mapConfig.ts](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/src/config/mapConfig.ts), [CasablancaRealMap.tsx](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/src/components/CasablancaRealMap.tsx), [TrafficMap.tsx](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/src/components/TrafficMap.tsx), [CommunesLabMap.tsx](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/src/components/CommunesLabMap.tsx), [TrafficHeatmapPage.tsx](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/src/pages/TrafficHeatmapPage.tsx) et [SmartCityHubPage.tsx](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/src/pages/SmartCityHubPage.tsx) par ESRI World Imagery + ESRI Reference (`World_Transportation` + `World_Boundaries_and_Places`), ESRI Dark Gray Canvas/Reference, OSM Standard, OpenTopoMap et OpenFreeMap.
2. **Cercles orange opaques ambigus sur Smart City Hub** *(Gravité : Moyenne UX)*
   - **Cause** : En onglet Air, 6 cercles de 2 400 m passaient en orange dès `PM10 > 25` sans légende explicite.
   - **Correction** : Réduction en périmètres pointillés explicites de `900 m`, bouton `Couches & Zones`, légende repliable précisant rayon et source CAMS (`~11 km`), plus bascule **2D Hybride / 3D & Rotation** et états chargement/erreur/vide.
3. **Faille d’élévation de privilèges et repli Admin sur l’authentification** *(Gravité : Critique Sécurité)*
   - **Cause** : `/api/auth/register` acceptait un `role` envoyé par le client ; `/api/auth/login` et `get_current_user` accordaient un compte démo ou `role="ADMIN"` si MongoDB était indisponible.
   - **Correction** : Forçage strict `role="USER"` dans [auth.py](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/backend/app/api/v1/routers/auth.py), suppression du repli `ADMIN` dans [deps.py](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/backend/app/api/deps.py), blocage `HTTP 503/401` si `ENVIRONMENT=production` sans DB, et contrôle `HAS_CUSTOM_JWT_SECRET` au démarrage dans [config.py](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/backend/app/core/config.py) & [main.py](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/backend/app/main.py).
4. **Erreur TypeScript `TS2820` (`viewDimension="3D"`)** *(Gravité : Bloquante Build)*
   - **Cause** : Type attendu `"2d" | "3d"` dans `CasablancaRealMap`.
   - **Correction** : Passage à `"3d"` dans `SmartCityHubPage.tsx`, confirmé par `npm run build` (`code 0`).
5. **Top Bar & Sidebar opaques masquant l’arrière-plan Casablanca + navigation mobile limitée** *(Gravité : UX)*
   - **Correction** : Intégration translucide harmonisée (`Header.tsx`, `Sidebar.tsx`, `BottomNav.tsx`, `PageBackground.tsx`, `pageBackgrounds.ts`) + tiroir hamburger mobile complet sur `Header` / `Sidebar` + panneaux repliables sur mobile dans `SmartCityHubPage.tsx`.
6. **Risque XSS dans les infobulles MapLibre** *(Gravité : Élevée Sécurité)*
   - **Correction** : Échappement `escapeHtml(...)` vérifié sur tous les `.setHTML(...)` de `CasablancaRealMap.tsx`.
7. **Fichiers temporaires non suivis à la racine (`carto_sample.png`, `voyager_sample.png`)** *(Gravité : Faible Hygiène)*
   - **Correction** : Supprimés du répertoire racine.

---

## 3. Risques restants & Tests non réalisés

1. **Vulnérabilité `maplibre-gl` (`GHSA-jrc7-96c5-q579`) — RÉSOLUE (`PASS`)** : Mise à niveau effectuée vers `maplibre-gl@^5.24.1` (version 5.x avec correctif rétroporté, confirmé par `npm audit --omit=dev` → `0 vulnerabilities`) et adaptation de [CasablancaRealMap.tsx](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/src/components/CasablancaRealMap.tsx) (`canvasContextAttributes: { antialias: true }`).
2. **Absence de vérification visuelle automatisée en navigateur réel — Statut `NOT TESTED / BLOCKED`** : Le sous-agent `browser` (`chrome_devtools`) a signalé `BLOCKED` faute de processus Chrome lancé avec débogage distant (`DevToolsActivePort` introuvable) et Playwright est absent. Vérification visuelle humaine requise dans Chrome/Mobile avant mise en production finale.
3. **Secrets Docker & variables d’hébergement — DURCI (`docker-compose.yml` nettoyé)** : Le mot de passe par défaut dans `docker-compose.yml` a été remplacé par `CHANGE_ME_SET_IN_ENV` ; définir impérativement `JWT_SECRET_KEY` et `MONGO_URI` (Atlas) dans les secrets Vercel/Render lors du déploiement.
4. **Protection des routes `/api/admin/*`, `PATCH /api/traffic/reports/{id}/workflow` et `/api/smart-city/data-*` — RÉSOLUE (`PASS`)** : `/api/admin/*`, `PATCH /api/traffic/reports/{report_id}/workflow`, `POST /api/smart-city/data-verify`, `POST /api/smart-city/data-download/{dataset_id}` et `GET /api/smart-city/data-quality?refresh=true` exigent désormais `ADMIN` (`Depends(get_current_admin)` : `401` sans jeton, `403` pour rôle `USER`), tout en conservant `/api/health` (santé PaaS) et les flux usagers normaux. Prévoir la création des comptes `ADMIN` opérationnels dans MongoDB Atlas avant le Go-Live.

---

## 4. Liste complète des fichiers modifiés / ajoutés (sur `finalization/pre-production-ready`)

- [RAPPORT_COMPLET_PROJET.md](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/RAPPORT_COMPLET_PROJET.md) *(nouveau)*
- [RAPPORT_TESTS_PRE_PRODUCTION.md](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/RAPPORT_TESTS_PRE_PRODUCTION.md) *(nouveau)*
- [.env.example](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/.env.example)
- [backend/app/main.py](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/backend/app/main.py)
- [backend/app/core/config.py](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/backend/app/core/config.py)
- [backend/app/api/deps.py](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/backend/app/api/deps.py)
- [backend/app/api/v1/routers/auth.py](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/backend/app/api/v1/routers/auth.py)
- [frontend/src/config/mapConfig.ts](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/src/config/mapConfig.ts)
- [frontend/src/config/pageBackgrounds.ts](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/src/config/pageBackgrounds.ts)
- [frontend/src/components/PageBackground.tsx](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/src/components/PageBackground.tsx)
- [frontend/src/components/Header.tsx](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/src/components/Header.tsx)
- [frontend/src/components/Sidebar.tsx](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/src/components/Sidebar.tsx)
- [frontend/src/components/BottomNav.tsx](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/src/components/BottomNav.tsx)
- [frontend/src/components/CasablancaRealMap.tsx](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/src/components/CasablancaRealMap.tsx)
- [frontend/src/components/TrafficMap.tsx](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/src/components/TrafficMap.tsx)
- [frontend/src/components/CommunesLabMap.tsx](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/src/components/CommunesLabMap.tsx)
- [frontend/src/pages/SmartCityHubPage.tsx](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/src/pages/SmartCityHubPage.tsx)
- [frontend/src/pages/DigitalTwinPage.tsx](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/src/pages/DigitalTwinPage.tsx)
- [frontend/src/pages/PredictionsPage.tsx](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/src/pages/PredictionsPage.tsx)
- [frontend/src/pages/TrafficHeatmapPage.tsx](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/src/pages/TrafficHeatmapPage.tsx)
- [frontend/src/pages/TrafficSimulatorPage.tsx](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/src/pages/TrafficSimulatorPage.tsx)
- [frontend/src/pages/AdminPage.tsx](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/src/pages/AdminPage.tsx) *(supervision incidents + workflow)*
- [frontend/src/pages/RoutesPage.tsx](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/src/pages/RoutesPage.tsx) *(comparateur multimodal & détails GTFS/PMR)*
- [frontend/src/components/MobilityAssistantDrawer.tsx](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/src/components/MobilityAssistantDrawer.tsx) *(nouveau — tiroir Assistant IA de Mobilité)*
- [frontend/src/components/MapLayerManager.tsx](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/src/components/MapLayerManager.tsx) *(recherche rapide lignes/stations GTFS + fly-to)*
- [frontend/src/components/ui/DataOriginBadge.tsx](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/src/components/ui/DataOriginBadge.tsx) *(8 statuts standardisés : REAL, LIVE, PREDICTED, SIMULATED, HISTORICAL, GTFS, ESTIMATED, UNAVAILABLE)*
- [backend/app/services/assistant_service.py](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/backend/app/services/assistant_service.py) *(nouveau — service Assistant IA ancré sur Waze/ML/SHAP/GTFS/incidents)*
- [backend/app/services/citizen_reports_service.py](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/backend/app/services/citizen_reports_service.py), [backend/app/models/schemas.py](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/backend/app/models/schemas.py), [backend/app/api/v1/routers/traffic.py](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/backend/app/api/v1/routers/traffic.py), [backend/app/api/v1/routers/smart_city.py](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/backend/app/api/v1/routers/smart_city.py), [backend/app/api/v1/routers/routes.py](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/backend/app/api/v1/routers/routes.py), [frontend/src/types.ts](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/src/types.ts), [frontend/src/services/api.ts](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/src/services/api.ts)
- [DEPLOYMENT_GUIDE_PRODUCTION.md](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/DEPLOYMENT_GUIDE_PRODUCTION.md) *(nouveau — guide déploiement Vercel, Render, MongoDB Atlas, Kafka & Big Data)*
- [.env.production.example](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/.env.production.example), [frontend/.env.example](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/.env.example), [.dockerignore](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/.dockerignore) *(nouveaux)*
- [vercel.json](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/vercel.json), [render.yaml](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/render.yaml), [Dockerfile.backend](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/Dockerfile.backend), [docker-compose.yml](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/docker-compose.yml), [.gitignore](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/.gitignore)
- [backend/requirements.txt](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/backend/requirements.txt), [backend/app/database/mongodb.py](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/backend/app/database/mongodb.py) *(support `mongodb+srv://` + `dnspython` + `certifi`)*
- [frontend/package.json](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/package.json), [frontend/package-lock.json](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/package-lock.json) *(montée `maplibre-gl@^5.24.1`)*
- [tests/test_security_authorization.py](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/tests/test_security_authorization.py) *(nouveau — tests `401` / `403 USER` / `200 ADMIN` et préservation des routes usagers)*
- [frontend/src/App.tsx](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/src/App.tsx) *(WebSocket `VITE_WS_URL`/`wss://` + `REPORT_WORKFLOW_UPDATED`)*

---

## 5. Checklist de préparation à l’hébergement

- [x] Frontend compile sans erreur TypeScript/Vite (`npm run build`, `3 187` modules, `8.43s`).
- [x] `npm audit --omit=dev` : **`0` vulnérabilité** (`maplibre-gl@^5.24.1`).
- [x] Backend démarre et répond sur `/api/health` + RBAC strict `ADMIN` (`401`/`403`) sur `/api/admin/*`, workflow incidents et mutations `/api/smart-city/data-*`.
- [x] `30/30` tests Pytest, `10/10` E2E HTTP, scénarios globaux, `7/7` tests Big Data, MongoDB & WebSocket validés.
- [x] Artefacts indispensables (`machine_learning/models/`, `dataset/processed/` sans `kafka_events_buffer.jsonl`, `gtfs-tramway/`, `dataset/raw/statistiqes_accidents_*.xlsx` — total ~4.9 Mo) rendus accessibles dans Git (Render) et `Dockerfile.backend` (en excluant `.osm.pbf` 239 Mo et bruts).
- [ ] **Action requise avant Go-Live public** : Valider visuellement sur Chrome/Mobile réel (`360–1920 px`), créer/connecter les comptes Vercel, Render, MongoDB Atlas et VPS Big Data, créer au moins un compte `ADMIN` dans MongoDB Atlas, injecter les secrets production (`JWT_SECRET_KEY`, `MONGO_URI`, `CORS_ORIGINS`), puis valider explicitement le déploiement.
