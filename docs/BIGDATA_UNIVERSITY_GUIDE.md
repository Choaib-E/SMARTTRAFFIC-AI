# Guide Pédagogique & Technique Universitaire — Module Big Data
## Projet SmartTraffic AI — Casablanca (Hadoop, HDFS, MapReduce, YARN, Spark, Hive)

---

## 1. Chapitre 1 : Les Fondements du Big Data appliqués à SmartTraffic AI

### Les 3V dans la Métropole de Casablanca
1. **Volume** :
   - **73 920 observations de circulation** issues de 440 trajectoires origine-destination échantillonnées 24h/24 sur 7 jours.
   - **8 784 enregistrements horaires météorologiques** (série temporelle complète 2024).
   - **Réseau Casatramway/Busway GTFS** : 6 lignes (T1-T4, BW1-BW2) et 154 stations géoréférencées.
   - **OpenStreetMap Maroc** : Fichier PBF de 233.5 Mo contenant plus de 355 autoroutes, 492 voies ferrées et 14 gares ONCF.
2. **Variété (Types de données)** :
   - **Données structurées** : Relevés météorologiques (CSV avec colonnes horodatées fixes), tables dimensionnelles de communes (Parquet Snappy).
   - **Données semi-structurées** : Dataset Waze multi-feuilles Excel avec cellules fusionnées et en-têtes variables, spécification GTFS (fichiers texte délimités par virgules), fichiers de métadonnées JSON.
   - **Données non-structurées / spatiales complexes** : Fichiers binaires géographiques OpenStreetMap Protocolbuffer Binary Format (`.osm.pbf`) et polylignes vectorielles d'itinéraires.
3. **Vélocité** :
   - Flux de télémétrie temps réel TomTom Traffic (latence de rafraîchissement < 30 secondes).
   - Ingestion et requêtage sub-milliseconde via la couche opérationnelle MongoDB 7.0 et le cache d'agrégations Parquet.

---

## 2. Chapitre 2 : Hadoop et Traitement Distribué

### HDFS (Hadoop Distributed File System)
- **Rôle** : Stockage fiable et tolérant aux pannes pour le Data Lake métropolitain.
- **Arborescence normalisée** :
  - `/smarttraffic/raw/` : Zone brute immuable (`traffic`, `weather`, `gtfs`, `accidents`, `osm`).
  - `/smarttraffic/processed/` : Données nettoyées, typées et partitionnées en Parquet Snappy.
  - `/smarttraffic/analytics/` : Tables d'indicateurs agrégés (`commune_kpi`, `hourly_traffic`, `mapreduce`).
  - `/user/hive/warehouse/` : Entrepôt managé pour les tables Hive.
- **Facteur de réplication** : Fixé à `1` en environnement pseudo-distribué (développement / ordinateur personnel) et extensible à `3` en cluster de production multi-nœuds.
- **Taille de bloc** : `128 MB` (`dfs.blocksize = 134217728`), optimal pour les lectures séquentielles MapReduce et Spark.

### Paradigme MapReduce
- **Problématique résolue** : Calculer le volume de trafic, la vitesse moyenne, le temps de trajet moyen et la distance moyenne par Commune et par Heure sur les 73 920 relevés.
- **Mapper (`bigdata/mapreduce/mapper_commune_traffic.py`)** :
  - Lit le flux ligne par ligne depuis `sys.stdin`.
  - Émet des paires clé-valeur intermédiaires : `(commune \t heure) -> (1 \t vitesse \t temps \t distance)`.
- **Shuffle & Sort** :
  - Le framework Hadoop regroupe et trie automatiquement toutes les clés identiques sur les partitions du cluster.
- **Reducer (`bigdata/mapreduce/reducer_commune_traffic.py`)** :
  - Reçoit les flux regroupés consécutivement.
  - Consolide les sommes et calcule les moyennes arithmétiques pour produire exactement **528 agrégations consolidées** (22 communes $\times$ 24 heures).
- **Commande d'exécution Hadoop Streaming** :
  ```bash
  hadoop jar hadoop-streaming.jar \
    -D mapreduce.job.name="SmartTraffic-MapReduce" \
    -files /bigdata/mapreduce/mapper_commune_traffic.py,/bigdata/mapreduce/reducer_commune_traffic.py \
    -mapper "python3 mapper_commune_traffic.py" \
    -reducer "python3 reducer_commune_traffic.py" \
    -input /smarttraffic/processed/traffic_csv \
    -output /smarttraffic/analytics/mapreduce_commune_hourly
  ```

### YARN (Yet Another Resource Negotiator)
- **Rôle** : Dissociation de la couche de stockage (HDFS) et de la couche de gestion des ressources de calcul.
- **ResourceManager** : Point d'arbitrage global des ressources CPU et mémoire (port Web 8088, port RPC 8032).
- **NodeManager** : Agent de supervision local sur chaque machine (allocation de 4 Go de RAM et 4 vCores dans notre cluster).
- **ApplicationMaster** : Instance éphémère négociant les conteneurs auprès du ResourceManager pour piloter le job MapReduce ou l'application Spark.

### Apache Spark & PySpark
- **Organisation en pipeline à 3 étages** :
  - **Étage 1 (Extraction & Ingestion)** : Lecture multi-sources (Waze, Open-Meteo, GTFS).
  - **Étage 2 (Transformation & Nettoyage)** : Résolution des anomalies décimales (distances > 100 divisées par 1000), imputation des temps en flux libre nocturne, calcul de la vitesse réelle et du TTI, catégorisation CERTU (`FLUID`, `MODERATE`, `HEAVY`, `CRITICAL`), export Parquet Snappy partitionné par `day_of_week`.
  - **Étage 3 (Agrégation Analytique)** : Calcul des profils horaires par commune, détection des heures de pointe du matin (07h-10h) et du soir (17h-20h), matérialisation conjointe sous HDFS et MongoDB.

### Apache Hive (Data Warehouse SQL)
- **Base de données** : `smarttraffic_db`.
- **Tables Externes (`EXTERNAL TABLE ... STORED AS PARQUET`)** :
  - `traffic_observations` (pointant sur `/smarttraffic/processed/traffic`).
  - `weather_observations` (pointant sur `/smarttraffic/processed/weather`).
  - `commune_statistics` (pointant sur `/smarttraffic/analytics/commune_kpi`).
  - `traffic_analytics_hourly` (pointant sur `/smarttraffic/analytics/hourly_traffic`).
- **Analyses SQL métier** : 5 requêtes analytiques (Top 5 des communes saturées, profil 24h, comparaison jours ouvrés vs week-end, identification des heures de pointe).

### Étude de Pertinence : HBase, Pig et Oozie
- **Apache HBase (Base NoSQL orientée colonnes)** :
  - *Pertinence* : Pertinent si le projet nécessitait des millions de lectures/écritures aléatoires en temps réel par clé de capteur. Dans SmartTraffic AI, **MongoDB 7.0** remplit déjà ce rôle opérationnel avec une excellente flexibilité pour les documents GeoJSON et un indexage spatial 2dsphere.
- **Apache Pig (Pig Latin)** :
  - *Pertinence* : Pig a historiquement été conçu pour éviter d'écrire des jobs MapReduce Java verbeux. Aujourd'hui, **Apache Spark SQL et PySpark** ont rendu Pig obsolète en offrant des performances 10 à 100 fois supérieures grâce au calcul in-memory.
- **Apache Oozie (Workflow Scheduler)** :
  - *Pertinence* : Oozie permet d'orchestrer des graphes acycliques dirigés (DAG) de jobs Hadoop. Dans un déploiement cloud moderne, des outils plus récents comme Apache Airflow sont souvent privilégiés. La configuration est cependant fournie pour chaîner Ingestion $\rightarrow$ MapReduce $\rightarrow$ Spark.

---

## 3. Chapitre 3 : Déploiement Conteneurisé Docker & Interfaces de Supervision

### Architecture Conteneurisée (`docker-compose.yml`)
- Conteneur `smarttraffic-hadoop-spark` (Image Hadoop 2.9.2, Spark 2.4.3, Hive 2.3.5, Java 8 OpenJDK).
- Conteneur `smarttraffic-mongodb` (MongoDB 7.0 pour l'opérationnel).
- Réseau isolé `smarttraffic_net` (Bridge driver).

### Matrice des Ports & URLs d'Accès aux Interfaces Web

| Service | Composant | Port Interne | Port Hôte | URL de Supervision |
| :--- | :--- | :--- | :--- | :--- |
| **HDFS** | NameNode Web UI | `50070` | `9870` | [http://localhost:9870](http://localhost:9870) |
| **HDFS** | DataNode Web UI | `50075` | `9864` | [http://localhost:9864](http://localhost:9864) |
| **YARN** | ResourceManager Web UI | `8088` | `8088` | [http://localhost:8088](http://localhost:8088) |
| **YARN** | NodeManager Web UI | `8042` | `8042` | [http://localhost:8042](http://localhost:8042) |
| **Spark** | Master Web UI | `8080` | `8080` | [http://localhost:8080](http://localhost:8080) |
| **Hive** | HiveServer2 JDBC/Thrift | `10000` | `10000` | `jdbc:hive2://localhost:10000` |
| **SmartTraffic** | Dashboard React (Control Center) | `3000` | `3000` | [http://localhost:3000](http://localhost:3000) |
| **SmartTraffic** | Backend API FastAPI (Swagger) | `8000` | `8000` | [http://localhost:8000/docs](http://localhost:8000/docs) |

---

## 4. Big Data Control Center (Interface React)

L'onglet **"Cluster Big Data"** de l'application permet de visualiser en direct :
1. L'état du stockage distribué HDFS (arborescence des 3 zones, taille des blocs 128 MB, facteur de réplication 1x).
2. Les ressources CPU et mémoire allouées dans YARN (4 Go RAM, 4 vCores, liste des applications terminées).
3. Les statistiques d'exécution du traitement MapReduce (73 920 enregistrements traités, 528 agrégations consolidées).
4. Le tableau des résultats des requêtes SQL Hive (Top 5 des communes saturées : Sidi Bernoussi, Ain Sebaa, Al Fida, Mers Sultan, El Maarif).
