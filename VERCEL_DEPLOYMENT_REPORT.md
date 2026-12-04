# RAPPORT DE PRÉPARATION AU DÉPLOIEMENT VERCEL — SMARTTRAFFIC AI CASABLANCA

> **Branche Git** : `deploy/production-readiness`  
> **Dépôt GitHub** : `https://github.com/Choaib-E/SMARTTRAFFIC-AI`  
> **Statut global du déploiement Vercel** : **EN ATTENTE D’AUTORISATION UTILISATEUR & BACKEND ACTIF** (aucun déploiement Vercel effectué automatiquement ; session CLI Vercel non connectée et `chrome_devtools` bloqué faute de `DevToolsActivePort`).

---

## 1. Informations clés & Paramètres Vercel exacts

Le frontend React + Vite se trouve dans le sous-dossier **`frontend/`**, piloté depuis la racine par [vercel.json](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/vercel.json) :

| Paramètre Vercel | Valeur exacte à utiliser | Justification vérifiée dans le dépôt |
|---|---|---|
| **Framework Preset** | `Vite` | `frontend/package.json` (`vite@^5.4.11`) |
| **Root Directory** | `.` *(racine du dépôt)* | [vercel.json](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/vercel.json) est à la racine et pilote `cd frontend && ...` |
| **Install Command** | *(géré par `buildCommand`)* `cd frontend && npm install` | Déjà inclus dans `vercel.json` |
| **Build Command** | `cd frontend && npm install && npm run build` | Exécute `tsc && vite build` |
| **Output Directory** | `frontend/dist` | Contient `index.html`, `assets/`, `images/`, `manifest.json`, `sw.js`, `vite.svg` |
| **Branche Git** | `deploy/production-readiness` | Synchronisée sur GitHub sans écraser l’historique |

### Variables d’environnement Vercel (publiques uniquement — aucun secret)
- `VITE_API_BASE_URL` = `https://<VOTRE-BACKEND-ACTIF>/api` *(ex. `https://smarttrafficai2-lef4d360.back4.app/api` ou votre URL Render permanente)*
- `VITE_WS_URL` = `wss://<VOTRE-BACKEND-ACTIF>/api/traffic/ws`
- Optionnelles : `VITE_MAP_CUSTOM_SATELLITE_URL`, `VITE_MAP_CUSTOM_LABELS_URL` (documentées dans [frontend/.env.example](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/.env.example)).

---

## 2. Opérations réellement effectuées dans le dépôt

1. **Audit complet de la structure frontend & sensibilité à la casse Linux** :
   - Inspection de `frontend/package.json`, `frontend/vite.config.ts`, `frontend/index.html`, `frontend/public/*`, `vercel.json`, `.gitignore`, `frontend/src/services/api.ts`, `frontend/src/App.tsx`, `frontend/src/config/pageBackgrounds.ts`.
   - Vérification automatisée des **125** imports relatifs TypeScript/TSX : **`0` erreur de casse** (`Linux case-sensitive OK`).
   - Vérification d’absence de liens codés en dur (`localhost`, `127.0.0.1`, `back4.app`, `onrender.com`) dans `frontend/src/`.
2. **Correction de l’asset PWA / Favicon manquant** :
   - Création de [frontend/public/vite.svg](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/public/vite.svg), référencé par [frontend/index.html](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/index.html#L5), [manifest.json](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/public/manifest.json#L12) et `cache.addAll(...)` dans [sw.js](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/public/sw.js#L7) (évite un échec Service Worker / 404 sur Vercel).
3. **Fiabilisation API & WebSockets HTTPS/WSS** ([api.ts](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/src/services/api.ts#L44-L69)) :
   - `normalizeApiBase()` supprime les slashs finaux, ajoute `/api` si omis sur une URL HTTP/HTTPS complète et évite tout double préfixe `/api/api`.
   - `getTrafficWsUrl()` force `wss://` lorsque la page est servie en HTTPS (évite tout blocage *Mixed Content*) et dérive automatiquement l’URL WebSocket depuis `VITE_API_BASE_URL` si `VITE_WS_URL` est omise.
4. **Durcissement des règles de routage et sécurité Vercel** ([vercel.json](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/vercel.json)) :
   - Exclusion explicite des fichiers statiques (`/assets/`, `/images/`, `/manifest.json`, `/sw.js`, `/vite.svg`) et de `/api/` dans la règle de rewrite SPA vers `/index.html`.
   - Mise à jour de la cible de repli `/api/(.*)` vers la dernière URL Back4app transmise (`https://smarttrafficai2-lef4d360.back4.app/api/$1`).
   - En-têtes HTTP de sécurité déjà configurés (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`) + `Cache-Control: public, max-age=0, must-revalidate` sur `/sw.js`.
5. **Mise à jour de [frontend/.env.example](file:///c:/Users/PC/Desktop/SMARTTRAFFIC%20AI/frontend/.env.example)** avec des exemples clairs pour Vercel (sans aucun secret).

---

## 3. Tests réellement exécutés et résultats exacts

| Test / Sonde | Cible / Commande | Statut | Résultat exact observé |
|---|---|---|---|
| **Sonde Backend Back4app (nouvelle URL)** | `https://smarttrafficai2-lef4d360.back4.app/api/health` et `/` (`04/12/2026 13:18 UTC`) | **FAIL (`404`)** | `HTTP 404 Not Found` (`X-Cache: Error from cloudfront`, corps `not found`) — le conteneur temporaire Back4app Free n’est plus actif |
| **Sonde Backend Back4app (ancienne URL)** | `https://smarttrafficai2-98cxv8hn.back4.app/api/health` | **FAIL (`404`)** | `HTTP 404 Not Found` (`X-Cache: Error from cloudfront`, corps `not found`) — expirée |
| **Build Frontend Production** | `cd frontend ; npm run build` | **PASS** | `tsc && vite build` code `0` en `23.91s`, `3 187` modules transformés ; `dist/vite.svg`, `sw.js`, `manifest.json`, `images/*` (12 photos), `assets/*` générés |
| **Audit Dépendances NPM Prod** | `cd frontend ; npm audit --omit=dev` | **PASS** | `found 0 vulnerabilities` |
| **Casse Linux & URLs codées en dur** | Script Python sur `frontend/src/` | **PASS** | `125/125` imports relatifs valides en casse exacte ; `0` URL `localhost`/`127.0.0.1`/`back4.app`/`onrender.com` dans `frontend/src/` |
| **Validation `vercel.json`** | `json.load(open('vercel.json'))` | **PASS** | JSON valide (`2` rewrites, headers sécurité + `/sw.js`) |
| **Déploiement live Vercel & E2E navigateur** | CLI Vercel / `chrome_devtools` | **NOT TESTED / BLOCKED** | Aucune session CLI Vercel configurée sur le poste et `chrome_devtools` bloqué (`DevToolsActivePort` absent sous Chrome) |

---

## 4. Problèmes corrigés vs Problèmes restants

### Problèmes corrigés
- Absence de `/vite.svg` pouvant faire échouer `sw.js` (`cache.addAll`) et l’icône PWA `manifest.json`.
- Risque de double préfixe `/api/api` ou de lien `ws://` non sécurisé sur HTTPS dans `frontend/src/services/api.ts`.
- Rewrite SPA `/(.*)` trop permissif dans `vercel.json` pouvant masquer des `404` sur `/assets/` ou `/images/`.
- Ancienne URL expirée `smarttrafficai2-98cxv8hn.back4.app` présente dans `vercel.json`.

### Problèmes restant à résoudre avant Go-Live complet
1. **Backend Back4app expiré (`HTTP 404`)** : `https://smarttrafficai2-lef4d360.back4.app` renvoie `404 not found` depuis CloudFront (comportement attendu des conteneurs gratuits temporaires Back4app). Un backend permanent actif (ex. **Render Free** déjà configuré via `render.yaml` + `Dockerfile`, ou un redémarrage Back4app temporaire pour test) est requis.
2. **Authentification & Déploiement Vercel** : Compte Vercel à connecter au dépôt GitHub `Choaib-E/SMARTTRAFFIC-AI` (`deploy/production-readiness`).
3. **CORS Backend & Accès Réseau MongoDB Atlas** :
   - Une fois l’URL Vercel obtenue (`https://<votre-app>.vercel.app`), renseigner `CORS_ORIGINS=["https://<votre-app>.vercel.app"]` sur le backend.
   - Renseigner `MONGO_URI` Atlas et autoriser les IP sortantes du backend dans MongoDB Atlas → Network Access (`render.yaml` / Back4app).

---

## 5. Actions manuelles courtes pour finaliser le Go-Live (`0 $`)

1. **Stabiliser un backend actif** :
   - *Recommandé pour un lien permanent gratuit (`0 $`)* : déployer sur **Render (`Free`, `512 Mo RAM`, `Dockerfile` + `render.yaml` déjà prêts)** et noter son URL HTTPS (`https://<service>.onrender.com`).
   - *(Ou pour test court terme)* : relancer le conteneur sur Back4app (`Root Directory = .`, `Port = 8080`) et vérifier que `https://<nouvelle-url>.back4.app/api/health` répond `200 OK`.
2. **Déployer sur Vercel (`https://vercel.com/new`, `Hobby 0 $`)** :
   - Importer `Choaib-E/SMARTTRAFFIC-AI`, branche **`deploy/production-readiness`**, **Root Directory = `.`**.
   - Renseigner dans **Environment Variables** :
     - `VITE_API_BASE_URL` = `https://<VOTRE-BACKEND-ACTIF>/api`
     - `VITE_WS_URL` = `wss://<VOTRE-BACKEND-ACTIF>/api/traffic/ws`
   - Déployer et copier l’URL Vercel obtenue.
3. **Finaliser CORS sur le backend** :
   - Ajouter l’URL exacte Vercel dans `CORS_ORIGINS=["https://<votre-app>.vercel.app"]` (et `CORS_ORIGIN_REGEX=https://.*-<votre-scope>\.vercel\.app` si previews nécessaires) puis redémarrer le backend.
4. **Tests finaux sur les URL publiques** :
   - Transmettez-moi les deux URL actives (Backend + Vercel) dès qu’elles sont en ligne pour exécuter la validation complète de production.
