# Guide de Déploiement Local & Production — SmartTraffic AI

## 1. Prérequis
- Python `3.12+` et Node.js `18+`
- Docker Desktop (Windows 11 / Linux) avec Compose v2

## 2. Configuration Environnement (`.env`)
Copier `.env.example` vers `.env` et renseigner des secrets robustes :
- `MONGO_URI`, `JWT_SECRET_KEY`, `TOMTOM_API_KEY` (optionnelle), `POSTGIS_DSN` (optionnel), `KAFKA_BOOTSTRAP_SERVERS` (optionnel).
- Ne jamais commiter `.env` dans Git.

## 3. Lancement Infrastructure Docker (Profils Modulaires)
```bash
# Infrastructure cœur (MongoDB 7.0 + Hadoop HDFS + YARN + Spark 2.4.3 + Hive)
docker compose --profile bigdata up -d

# Profils optionnels : PostGIS géospatial & Kafka KRaft
docker compose --profile gis up -d
docker compose --profile streaming up -d

# Mode tout-conteneurisé
docker compose --profile bigdata --profile fullstack up -d --build
```
Validation de syntaxe vérifiée : `docker compose --profile bigdata --profile gis --profile streaming config --quiet` (code `0`).

## 4. Lancement Applicatif Local (Dev / Soutenance)
```bash
# Backend FastAPI (port 8000)
python -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000

# Frontend Vite React (port 3000)
cd frontend && npm run dev -- --host 0.0.0.0 --port 3000
```

## 5. Production Cloud (Render + Vercel)
- **Backend** : `Dockerfile.backend` / `render.yaml` sur Render ou Railway (variables secrètes injectées via console cloud).
- **Frontend** : `frontend/` buildé (`npm run build`) déployé sur Vercel via `vercel.json` avec réécriture `/api/*` vers le backend HTTPS.
- **Base de données** : MongoDB Atlas (et PostGIS managé si profil GIS activé en prod).
