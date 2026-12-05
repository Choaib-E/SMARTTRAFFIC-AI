# DÉPLOIEMENT DU BACKEND SMARTTRAFFIC AI SUR VERCEL SERVERLESS

> **Dépôt GitHub** : `https://github.com/Choaib-E/SMARTTRAFFIC-AI`  
> **Branche** : `deploy/production-readiness`  
> **Projet Frontend existant** : `https://smarttraffic-ai-frontend-zeta.vercel.app`  
> **Projet Backend Vercel** : Projet indépendant (`Root Directory = backend`, `Framework Preset = FastAPI`)

---

## 1. Architecture Hybride Retenue (0 $ sans carte bancaire)

```text
[Navigateur Desktop / Mobile]
        │
        ├──► Projet Vercel #1 (Frontend React 18 / Vite 5)
        │       https://smarttraffic-ai-frontend-zeta.vercel.app
        │       └── Appels REST HTTPS ──► VITE_API_BASE_URL
        │
        └──► Projet Vercel #2 (Backend FastAPI Serverless — Root Directory: backend)
                ├──► Point d'entrée ASGI : backend/index.py (pyproject.toml: index:app)
                ├──► Bundle léger embarqué : backend/vercel_bundle/ (~5.4 Mo)
                ├──► Base NoSQL : MongoDB Atlas (mongodb+srv:// + Motor singleton + TLS certifi)
                ├──► ML Inférence : HistGradientBoosting (traffic_model.joblib, R² = 0.8697)
                ├──► Signalements citoyens : persistés dans MongoDB Atlas (collection citizen_reports)
                └──► Temps réel : Polling REST adaptatif (15s) via /api/traffic/realtime-status
                                  (ou microservice WebSocket externe optionnel via VITE_WS_URL)

[Infrastructure Externe Locale / Docker (hors Vercel Serverless)]
        └── Hadoop HDFS / YARN / Spark / Hive / Apache Kafka (`docker-compose.yml --profile bigdata --profile streaming`)
```

### Pourquoi cette architecture hybride ?
- **Vercel Functions** sont sans état (*stateless*) et exécutées à la demande : elles hébergent parfaitement toute l’API REST FastAPI, l’authentification JWT Argon2 + RBAC (`ADMIN`/`USER`), les prédictions ML (`HistGradientBoosting`), les analyses GTFS/OSM/Parquet, l’Assistant IA et MongoDB Atlas.
- **WebSockets TCP persistants** (`/api/traffic/ws`) et **services JVM/Big Data** (Hadoop HDFS, YARN, Spark, Hive, Kafka) ne peuvent pas tourner durablement dans une fonction Serverless Vercel :
  - Côté temps réel, `/api/traffic/realtime-status` signale proprement `websocket_supported: false` sous Vercel ; le frontend bascule automatiquement sur une synchronisation REST adaptative toutes les `15 s` (sans erreur WebSocket console), tout en permettant de brancher à tout moment un relais WebSocket externe via `VITE_WS_URL`.
  - Côté Big Data, `admin.py` et `kafka_streaming.py` sondent uniquement les URL externes si elles sont configurées (`HDFS_WEB_URL`, `YARN_RM_URL`, `SPARK_MASTER_WEB_URL`, `HIVE_HOST`, `KAFKA_BOOTSTRAP_SERVERS`), et retournent explicitement `EXTERNAL_CLUSTER_NOT_CONFIGURED` / `OFFLINE` sans provoquer d’erreur `500` ni inventer de métriques.

---

## 2. Configuration exacte des deux Projets Indépendants sur Vercel

> Le fichier `vercel.json` à la racine du dépôt a été supprimé afin qu’aucun déploiement backend ne déclenche `cd frontend && npm install && npm run build`. Chaque projet possède sa propre configuration isolée (`frontend/vercel.json` et `backend/vercel.json` + `backend/pyproject.toml`).

### A. Projet **Frontend Vercel** (ex. `smarttraffic-ai-frontend-zeta`)
- **Production Branch** : `deploy/production-readiness`
- **Root Directory** : `frontend`
- **Framework Preset** : `Vite`
- **Install / Build / Output** : définis dans [frontend/vercel.json](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/vercel.json) (`npm install` / `npm run build` / `dist`) avec rewrites SPA, PWA (`/manifest.json`, `/sw.js`, `/images/*`) et en-têtes de sécurité HTTP (sans proxy Back4App).

### B. Projet **Backend Vercel** (ex. `smarttraffic-ai-backend`)
1. Aller sur [https://vercel.com/new](https://vercel.com/new) → importer **`Choaib-E/SMARTTRAFFIC-AI`**.
2. Configurer le **Project Settings** :
   - **Project Name** : ex. `smarttraffic-ai-backend`
   - **Production Branch** : `deploy/production-readiness`
   - **Root Directory** : `backend`
   - **Framework Preset** : `FastAPI`
   - **Build / Install Command** : laisser les réglages automatiques Python Vercel (`pyproject.toml` / `requirements.txt` ; **ne jamais** mettre `cd frontend && npm run build`).
3. Vérifier la présence des fichiers dans `backend/` :
   - [backend/index.py](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/backend/index.py) + [backend/main.py](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/backend/main.py) (point d’entrée ASGI)
   - [backend/bootstrap.py](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/backend/bootstrap.py) (résolution `backend.*` et `vercel_bundle`)
   - [backend/pyproject.toml](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/backend/pyproject.toml) (`[tool.vercel] entrypoint = "index:app"` + dépendances Python)
   - [backend/.python-version](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/backend/.python-version) (`3.12`)
   - [backend/vercel.json](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/backend/vercel.json) (`maxDuration: 30`, zéro commande frontend)
   - [backend/requirements.txt](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/backend/requirements.txt) (17 dépendances runtime légères `~363 Mo` décompressées, `< 500 Mo`)
   - [backend/vercel_bundle/](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/backend/vercel_bundle) (`5.43 Mo` : modèle ML, GTFS, Parquet, JSON OSM/graphe, modules `machine_learning`, `data_engineering`, `bigdata/kafka`)

---

## 3. Variables d’environnement (noms uniquement — ne jamais exposer les valeurs secrètes)

### A. Sur le projet **Backend Vercel** (`Root Directory = backend`)
| Variable | Rôle | Exemple / Remarque |
|---|---|---|
| `ENVIRONMENT` | Active la sécurité stricte production (HSTS, blocage repli auth) | `production` |
| `MONGO_URI` | Chaîne de connexion **MongoDB Atlas** (`mongodb+srv://...`) | Fournie via coffre secrets Vercel |
| `MONGO_DATABASE` | Nom de la base MongoDB Atlas | `smarttraffic_db` |
| `JWT_SECRET_KEY` | Clé de signature HS256 (`>= 32` octets aléatoires) | Générée hors Git (`openssl rand -hex 32`) |
| `JWT_ALGORITHM` | Algorithme JWT | `HS256` |
| `JWT_ACCESS_TOKEN_EXPIRE_MINUTES` | Durée de validité JWT en minutes | `60` |
| `CORS_ORIGINS` | Liste JSON stricte des origines frontend autorisées | `["https://smarttraffic-ai-frontend-zeta.vercel.app"]` |
| `CORS_ORIGIN_REGEX` | Regex restrictive pour les previews Vercel du frontend | `^https://smarttraffic-ai-frontend(-[a-z0-9-]+)?\.vercel\.app$` |
| `TOMTOM_API_KEY` | *(Optionnel)* Clé API trafic temps réel TomTom | Laisser vide si repli historique |
| `HDFS_WEB_URL` / `YARN_RM_URL` / `SPARK_MASTER_WEB_URL` / `KAFKA_BOOTSTRAP_SERVERS` | *(Optionnels)* Connecteurs vers cluster Big Data externe | Laisser vides si cluster uniquement local |

### B. Sur le projet **Frontend Vercel** (`https://smarttraffic-ai-frontend-zeta.vercel.app`)
| Variable | Valeur à configurer |
|---|---|
| `VITE_API_BASE_URL` | `https://<VOTRE-BACKEND>.vercel.app/api` |
| `VITE_WS_URL` | *(Laisser non définie si aucun serveur WebSocket externe dédié n’est hébergé — le frontend utilise alors automatiquement le Polling REST 15s sans erreurs console ; sinon `wss://<SERVICE-WS>/api/traffic/ws`)* |

---

## 4. Règles réseau MongoDB Atlas
- Les fonctions Serverless Vercel utilisent des IP sortantes dynamiques CloudFront/AWS.
- Dans **MongoDB Atlas → Network Access**, vérifiez votre stratégie d’accès IP (l’IP de votre PC ne couvre pas les fonctions Vercel). Toute ouverture temporaire `0.0.0.0/0` doit être explicitement approuvée par vos soins et compensée par TLS obligatoire + mot de passe robuste + privilèges limités à `smarttraffic_db`.

---

## 5. Vérification après déploiement (`https://<VOTRE-BACKEND>.vercel.app`)

```bash
# 1. Santé & détection Vercel Serverless
curl -s https://<VOTRE-BACKEND>.vercel.app/api/health

# 2. Mode temps réel
curl -s https://<VOTRE-BACKEND>.vercel.app/api/traffic/realtime-status

# 3. Inférence ML & GTFS
curl -s -X POST https://<VOTRE-BACKEND>.vercel.app/api/predictions/predict \
  -H "Content-Type: application/json" \
  -d '{"commune_orig":"Anfa","commune_dest":"Maarif","hour":8,"day_of_week":"monday"}'
curl -s https://<VOTRE-BACKEND>.vercel.app/api/analytics/transit-network | head -c 300

# 4. Contrôle RBAC ADMIN (doit retourner HTTP 401 sans jeton)
curl -i https://<VOTRE-BACKEND>.vercel.app/api/admin/system-status
```

---

## 6. Maintenance & Synchronisation du bundle
Après toute modification dans `machine_learning/`, `dataset/processed/`, `dataset/analytics/` ou `gtfs-tramway/`, exécuter avant de commiter :
```bash
python backend/scripts/sync_vercel_bundle.py
```
Pour les tests locaux complets (incluant `pytest`, `xgboost`, `osmium`) :
```bash
pip install -r requirements-dev.txt
python -m pytest tests/test_backend_api.py tests/test_smart_city_endpoints.py tests/test_smart_city_evolution.py tests/test_security_authorization.py tests/test_vercel_serverless.py -v
```
