# GUIDE DE DÉPLOIEMENT PRODUCTION — SMARTTRAFFIC AI CASABLANCA V2

> **Branche de préparation** : `deploy/production-readiness`  
> **Point de restauration** : tag `pre-final-audit-717eed4`  
> **Statut** : Prêt pour déploiement manuel après validation utilisateur (aucune infrastructure payante ni déploiement public déclenché automatiquement).

---

## 1. Architecture cible recommandée (hybride, sans perte de données)

```text
[Navigateur Desktop / Mobile (HTTPS + WSS)]
        │
        ├──► Vercel (Frontend React 18 / Vite 5 SPA + Headers sécurité)
        │       └── REST HTTPS (/api/* via VITE_API_BASE_URL ou vercel.json)
        │
        └──► Backend FastAPI + Uvicorn (Render Web Service ou VPS Docker HTTPS/WSS)
                ├──► MongoDB Atlas (mongodb+srv://... + TLS certifi)
                ├──► Modèle ML HistGradientBoosting + Parquet/GTFS embarqués (< 6 Mo)
                ├──► TomTom / OSRM / Open-Meteo / Photon (HTTPS externe)
                └──► Cluster Big Data & Kafka sur VPS Docker dédié (port 8088/9870/8080/9092 sécurisés)
```

### Pourquoi séparer Big Data/Kafka du couple Vercel + Render ?
- **Vercel** héberge uniquement des assets statiques SPA et des fonctions Serverless (pas d’exécution JVM/Hadoop/Spark et **pas de WebSockets persistants** sur les rewrites).
- **Render** (Web Service Python ou Docker) héberge l’API FastAPI asynchrone, le WebSocket `/api/traffic/ws` (`wss://`) et l’inférence ML (`HistGradientBoosting`).
- **Hadoop HDFS / YARN / Spark / Hive + Kafka** (`smarttraffic-hadoop-spark`, `smarttraffic-kafka`) exigent de la RAM persistante (`>= 4–8 Go` conseillés) et un stockage disque local/volume ; ils doivent tourner sur un **VPS Linux dédié** (Docker Compose `--profile bigdata --profile streaming`) ou via **Kafka managé** (Confluent Cloud / Redpanda Cloud / Upstash) relié au backend par TLS/SASL ou tunnel privé.

---

## 2. Artefacts de données et modèles en production (~4.9 Mo)

Le `.gitignore` et le `.dockerignore` ont été affinés sur `deploy/production-readiness` afin de suivre **uniquement** les artefacts légers indispensables à l’inférence et aux API en production (`~4.9 Mo` au total), tout en continuant d’exclure les jeux bruts volumineux (`morocco-261126.osm.pbf` de `239 Mo`, CSV bruts Waze/Open-Meteo), les tampons runtime (`kafka_events_buffer.jsonl`), `mlflow.db*` et `.env*` :
- `machine_learning/models/` (`~547 Ko` : `traffic_model.joblib`, `metrics.json`, `gnn_benchmark.json`, `shap_global_summary.json`)
- `dataset/processed/` (`~4.0 Mo` : Parquet trafic/météo/GTFS + JSON parkings/OSM/graphe routier/accessibilité)
- `dataset/analytics/*.parquet` (`~8.5 Ko`) et `dataset/raw/statistiqes_accidents_{2022,2023,2024}.xlsx` (`~27.6 Ko`)
- `gtfs-tramway/*.txt` (`~234 Ko` : arrêts, tracés et horaires `T1–T4`, `BW1–BW2`)

Ces fichiers sont ainsi disponibles aussi bien lors d’un déploiement Git natif (`render.yaml`) que dans le contexte de build Docker (`Dockerfile.backend`).

---

## 3. Étapes manuelles de déploiement (ordre strict)

### Étape A — MongoDB Atlas (sans réinitialiser la base locale)
1. Créer un cluster gratuit **M0** (ou **M10** en production) sur MongoDB Atlas (région UE proche : Francfort ou Paris).
2. Créer un utilisateur applicatif dédié (ex. `smarttraffic_app`) avec mot de passe fort aléatoire.
3. Dans **Network Access**, autoriser uniquement les IP sortantes de Render / VPS Backend (ou VPC Peering en production stricte).
4. Exporter les données existantes sans réinitialiser la base locale :
   ```powershell
   mongodump --uri="mongodb://smarttraffic_admin:<MDP_LOCAL>@127.0.0.1:27018/smarttraffic_db?authSource=admin" --out=./backups/pre_prod_dump
   mongorestore --uri="mongodb+srv://<USER>:<MDP_ATLAS>@<CLUSTER>.mongodb.net/smarttraffic_db" ./backups/pre_prod_dump/smarttraffic_db
   ```
5. Copier l’URI `mongodb+srv://...` dans la variable secrète `MONGO_URI` du backend (`dnspython` + `certifi` sont inclus dans `backend/requirements.txt`).

### Étape B — Backend FastAPI (Back4app Containers, Render ou VPS Docker)
- **Back4app Containers (Offre Free `0 $`, sans carte bancaire)** :
  - **Build Method** : `Dockerfile` (`Dockerfile` présent à la racine du dépôt).
  - **Root Directory** : `.` *(laisser racine, **ne PAS** mettre `./backend` car les modules `bigdata`, `data_engineering`, `machine_learning`, `gtfs-tramway` et `dataset` sont à la racine)*.
  - **Port** : `8080` (écouté dynamiquement via `${PORT:-8080}`).
  - **Limites réelles Back4app Free** : `256 Mo RAM`, `0.25 vCPU`, `100 Go/mois`, **conteneur temporaire / durée de disponibilité limitée par déploiement** (non permanent 24/7 sans passage en offre payante ~`5 $/mois`).
- **Render (`render.yaml`, Offre Free `0 $`)** : connecter le dépôt GitHub (`deploy/production-readiness`) avec `runtime: docker` (`Dockerfile.backend`) ou lancer sur VPS Docker derrière Nginx/Caddy/Traefik HTTPS.
2. Configurer les variables secrètes dans le tableau de bord hébergeur (modèle `.env.production.example`) :
   - `ENVIRONMENT=production`
   - `JWT_SECRET_KEY=<secret >= 32 octets généré hors Git>`
   - `MONGO_URI=<URI MongoDB Atlas>`
   - `MONGO_DATABASE=smarttraffic_db`
   - `CORS_ORIGINS=["https://<votre-domaine-vercel>.vercel.app"]`
   - `CORS_ORIGIN_REGEX=https://<prefixe>-.*\.vercel\.app` (optionnel pour previews)
   - `TOMTOM_API_KEY=<optionnel>`
3. Vérifier l’URL publique HTTPS : `GET https://<backend>/api/health` → `{"status": "ok"}` et `wss://<backend>/api/traffic/ws`.

### Étape C — Frontend React / Vite sur Vercel
1. Importer le dépôt sur Vercel (Root Directory = `.`, `vercel.json` déjà configuré).
2. Mettre à jour dans `vercel.json` (ou via variables d’environnement Vercel) l’URL réelle du backend :
   - Dans Vercel **Environment Variables** :
     - `VITE_API_BASE_URL=https://<votre-backend>/api`
     - `VITE_WS_URL=wss://<votre-backend>/api/traffic/ws`
   - Mettre également à jour `destination` dans `vercel.json` si vous utilisez le proxy `/api/(.*)`.
3. Déployer en Preview puis valider visuellement avant Promotion en Production.

### Étape D — Kafka & Cluster Big Data (VPS dédié)
1. Sur un serveur Linux dédié (Docker + Compose installés) :
   ```bash
   docker compose --profile bigdata --profile streaming up -d
   ```
2. **Sécurité réseau** : NE PAS exposer publiquement les ports `9870` (NameNode), `8088` (YARN), `8080` (Spark), `9000`, `10000` ni `9092` (Kafka) sur `0.0.0.0`. Les restreindre par pare-feu (`ufw`) / VPN / reverse-proxy authentifié aux seules IP du backend.
3. Configurer sur le backend Render/API : `KAFKA_BOOTSTRAP_SERVERS`, `HDFS_WEB_URL`, `YARN_RM_URL`, `SPARK_MASTER`. En cas d’absence d’un cluster distant, le backend bascule proprement sur son tampon JSONL local et affiche le statut exact sans erreur 500.

---

## 4. Points de vigilance avant ouverture grand public
- Restreindre `/api/admin/*`, `PATCH /api/traffic/reports/{id}/workflow` et `POST /api/smart-city/data-*` via `Depends(get_current_admin)` une fois les comptes `ADMIN` provisionnés dans MongoDB Atlas et l’écran de connexion opérateur relié.
- Remplacer tout mot de passe de développement avant mise en production.
