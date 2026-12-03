# Sécurité & Confidentialité — SmartTraffic AI

## 1. Gestion des Secrets & Authentification
- **Zéro secret en clair dans le code applicatif** : vérification effectuée par scan sur `backend/`, `data_engineering/`, `bigdata/`, `machine_learning/` et `frontend/src/`.
- **Mots de passe & Tokens** : hachage **Argon2** et jetons **JWT HS256** configurés via variables d'environnement (`.env` exclu par `.gitignore`).
- **Validation des entrées** : schémas stricts **Pydantic v2** et bornes explicites sur les paramètres `Query` FastAPI (`radius_m` `[100..15000]`, `hour_min/max` `[0..23]`).

## 2. Privacy-by-Design (Vision par Ordinateur & Crowdsourcing)
- Le module `machine_learning/vision/traffic_cv_analyzer.py` impose par construction :
  - `facial_recognition = False` (aucune reconnaissance faciale),
  - Floutage gaussien des plaques d'immatriculation (`GaussianBlur ROI`),
  - Rétention `0 sec` sur disque des images brutes (traitement RAM uniquement, seuls les compteurs anonymisés sont conservés), conformément à la **Loi marocaine 09-08 (CNDP)**.
- Les téléchargements opt-in du gestionnaire de datasets vérifient l'espace disque disponible et calculent l'empreinte **SHA-256**.

## 3. Transparence & Non-Simulation
- Aucune métrique de capteur temps réel n'est fabriquée hors ligne :
  - Air Quality passe en `UNAVAILABLE` si Open-Meteo est injoignable.
  - Les parkings OSM affichent uniquement leur géométrie et capacité documentée sans inventer d'occupation live.
  - Les villes sans dataset compatible (Rabat, Marrakech, Tanger) affichent `NOT_AVAILABLE`.
  - Le routage secours affiche explicitement `DECISION_SUPPORT_ONLY`.
