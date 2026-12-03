# SmartTraffic AI — Documentation MongoDB (Docker)

## 1. Rôle et architecture du service

Dans **SmartTraffic AI**, MongoDB constitue la **base de données applicative et opérationnelle** (distincte de HDFS/Spark qui gèrent les zones Big Data Raw, Processed et Analytics).

MongoDB stockera notamment :
- Les comptes utilisateurs (`USER`, `ADMIN`) et les métadonnées d'authentification.
- Les préférences, itinéraires favoris et alertes utilisateurs.
- L'historique applicatif et les prédictions enregistrées.
- Le cache opérationnel des appels TomTom et les KPI légers matérialisés pour les dashboards.

Caractéristiques du conteneur déployé :
- **Service Compose** : `mongodb` (profil `app`)
- **Nom du conteneur** : `smarttraffic-mongodb`
- **Image officielle** : `mongo:7.0` (version observée du serveur : `7.0.48`)
- **Base applicative** : `smarttraffic_db`
- **Réseau Docker dédié** : `smarttraffic_net` (`smarttrafficai_smarttraffic_net`)
- **Volume persistant** : `mongodb_data` (`smarttrafficai_mongodb_data` monté sur `/data/db`)
- **Politique de redémarrage** : `unless-stopped`
- **Healthcheck** : sonde `mongosh` authentifiée (`adminCommand({ ping: 1 })`) toutes les 15 s (`start_period: 20s`, `retries: 5`).

---

## 2. Port interne `27017` vs port hôte `27018`

Votre poste Windows dispose déjà d'un serveur MongoDB natif écoutant sur `127.0.0.1:27017`. Afin d'éviter tout conflit et de laisser votre installation Windows intacte, SmartTraffic AI applique un mappage de ports distinct :

- **Port interne dans Docker (`27017`)** : à l'intérieur du réseau Docker `smarttraffic_net`, MongoDB écoute toujours sur son port standard `27017`. Les autres conteneurs (comme le futur backend FastAPI) communiquent directement via le nom d'hôte du service : `mongodb:27017`.
- **Port exposé sur l'hôte Windows (`127.0.0.1:27018`)** : seul ce port est exposé vers la machine hôte, strictement lié à l'interface locale `127.0.0.1` (non exposé sur le réseau local). Les outils installés sur Windows (MongoDB Compass, scripts locaux) utilisent donc `127.0.0.1:27018`.

Schéma résumé :

```text
Outils Windows (Compass, scripts locaux) ──► 127.0.0.1:27018 ──┐
                                                                ├──► [smarttraffic-mongodb :27017]
Conteneur Backend FastAPI (réseau Docker) ──► mongodb:27017   ──┘
```

---

## 3. Configuration Docker et variables d'environnement

Les variables sont chargées depuis le fichier local `.env` (ignoré par Git) à partir du modèle [.env.example](../.env.example). Aucun mot de passe n'est inscrit en clair dans [docker-compose.yml](../docker-compose.yml).

| Variable | Rôle | Exemple / Valeur attendue |
| :--- | :--- | :--- |
| `MONGO_ROOT_USERNAME` | Utilisateur administrateur initial (`authSource=admin`) | `smarttraffic_admin` |
| `MONGO_ROOT_PASSWORD` | Mot de passe fort généré localement | *(stocké uniquement dans `.env`)* |
| `MONGO_DATABASE` | Base de données principale du projet | `smarttraffic_db` |
| `MONGO_HOST_PORT` | Port exposé localement sur Windows (`127.0.0.1`) | `27018` |
| `MONGO_URI` | Chaîne de connexion interne Docker (pour FastAPI en conteneur) | `mongodb://smarttraffic_admin:<PASSWORD>@mongodb:27017/smarttraffic_db?authSource=admin` |

---

## 4. Connexion depuis MongoDB Compass (Windows)

Pour inspecter la base depuis **MongoDB Compass** sur votre poste Windows :

1. Ouvrez MongoDB Compass et cliquez sur **New Connection**.
2. Utilisez la chaîne de connexion suivante (remplacez `<MONGO_ROOT_PASSWORD>` par la valeur présente dans votre `.env` local) :

```text
mongodb://smarttraffic_admin:<MONGO_ROOT_PASSWORD>@127.0.0.1:27018/smarttraffic_db?authSource=admin
```

3. Points importants :
   - **Host** : `127.0.0.1`
   - **Port** : `27018` (et non `27017`, qui pointe vers le MongoDB natif Windows)
   - **Authentication Database** : `admin`
   - **Authentication Mechanism** : `SCRAM-SHA-256` (par défaut)

---

## 5. Connexion future depuis FastAPI (Backend)

Deux cas d'exécution existeront en Phase 5 :

1. **Backend lancé dans Docker (profil `app`)** :
   - FastAPI et MongoDB partagent le réseau `smarttraffic_net`.
   - FastAPI utilise directement `MONGO_URI` avec l'hôte Docker `mongodb` et le port interne `27017` :
     `mongodb://<MONGO_ROOT_USERNAME>:<MONGO_ROOT_PASSWORD>@mongodb:27017/smarttraffic_db?authSource=admin`
2. **Backend lancé en local sur Windows (développement hors conteneur)** :
   - FastAPI se connecte au port mappé sur la machine hôte :
     `mongodb://<MONGO_ROOT_USERNAME>:<MONGO_ROOT_PASSWORD>@127.0.0.1:27018/smarttraffic_db?authSource=admin`

---

## 6. Persistance des données

Les fichiers de données MongoDB (`/data/db` dans le conteneur) sont stockés dans le volume Docker nommé `smarttrafficai_mongodb_data` (déclaré `mongodb_data` dans `docker-compose.yml`).

- **Arrêter ou redémarrer le conteneur** (`docker compose --profile app stop mongodb` ou `restart mongodb` ou `down`) **conserve les données**.
- **Attention** : n'exécutez jamais `docker compose down -v` si vous souhaitez préserver vos données, car l'option `-v` supprime les volumes associés.

---

## 7. Sécurité

- Authentification obligatoire activée (`SCRAM-SHA-256`, accès non authentifié rejeté avec `Unauthorized`).
- Exposition réseau restreinte à `127.0.0.1:${MONGO_HOST_PORT}:27017`.
- `.env` exclu de Git via `.gitignore` ; aucune clé ni mot de passe dans `docker-compose.yml` ou dans Git.
- Utiliser un compte applicatif dédié à privilèges restreints (`readWrite` sur `smarttraffic_db`) en environnement de production.

---

## 8. Commandes utiles (PowerShell, depuis `C:\Users\PC\Desktop\SMARTTRAFFIC AI`)

| Action | Commande |
| :--- | :--- |
| Valider la configuration Compose | `docker compose --profile app config` |
| Démarrer uniquement MongoDB | `docker compose --profile app up -d mongodb` |
| Vérifier l'état et le healthcheck | `docker compose --profile app ps` |
| Vérifier le statut exact du healthcheck | `docker inspect --format "{{.State.Health.Status}}" smarttraffic-mongodb` |
| Consulter les logs récents | `docker logs --tail 50 smarttraffic-mongodb` |
| Redémarrer MongoDB | `docker compose --profile app restart mongodb` |
| Arrêter MongoDB (sans supprimer les données) | `docker compose --profile app stop mongodb` |
| Inspecter le volume persistant | `docker volume inspect smarttrafficai_mongodb_data` |
| Ouvrir un shell `mongosh` authentifié | `docker exec -it smarttraffic-mongodb sh -c 'mongosh -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin smarttraffic_db'` |
