# Guide d'Architecture et d'Exploitation Hadoop HDFS & YARN
## Plateforme SmartTraffic AI — Casablanca

---

## 1. Vue d'ensemble de l'Infrastructure Hadoop

Dans le cadre du projet SmartTraffic AI, Hadoop assure la couche de stockage distribué (**HDFS**) et la gestion des ressources de calcul (**YARN**) pour traiter les flux massifs de données de trafic routier, météorologique et de transports collectifs de Casablanca.

### Composants déployés :
- **Hadoop Version** : `2.9.2` (intégré dans l'image conteneurisée `choaib-image`).
- **Nom du conteneur Docker** : `smarttraffic-hadoop-spark`
- **Réseau Docker** : `smarttraffic-net` (isolé et ponté).

---

## 2. Ports et Daemons Hadoop

| Daemon Hadoop | Rôle | Port Interne | Port Hôte Windows | URL d'accès |
| :--- | :--- | :--- | :--- | :--- |
| **NameNode (Web UI)** | Métadonnées HDFS & monitoring | `50070` | `9870` | [http://localhost:9870](http://localhost:9870) |
| **NameNode (IPC / RPC)** | Protocole de communication client HDFS | `9000` | `9000` | `hdfs://localhost:9000` / `hdfs://smarttraffic-hadoop-spark:9000` |
| **DataNode (Web UI)** | Monitoring des blocs DataNode | `50075` | `9864` | [http://localhost:9864](http://localhost:9864) |
| **DataNode (IPC / Transfer)** | Transfert physique des blocs | `50010` / `50020` | Dynamique / Interne | Réseau interne Docker |
| **ResourceManager (YARN Web UI)** | Gestionnaire global des allocations de calcul | `8088` | `8088` | [http://localhost:8088](http://localhost:8088) |
| **NodeManager** | Exécution des containers YARN | `8042` | `8042` | [http://localhost:8042](http://localhost:8042) |

---

## 3. Arborescence du Système de Fichiers HDFS

L'arborescence suit la séparation rigoureuse du Data Lake :

```
hdfs://localhost:9000/
│
├── smarttraffic/
│   ├── raw/                      # Données brutes immuables
│   │   ├── waze/                 # Dataset Waze 440 trajectoires OD x 7 jours x 24h
│   │   ├── weather/              # Données Open-Meteo horaires 2024
│   │   ├── gtfs/                 # Données GTFS Casatramway (Lignes T1-T4, BW1-BW2)
│   │   └── accidents/            # Statistiques nationales 2022-2024
│   │
│   ├── processed/                # Données nettoyées, standardisées et partitionnées en Parquet
│   │   ├── traffic/              # Parquet partitionné par day_of_week
│   │   ├── weather/              # Parquet nettoyé avec timestamps UTC standardisés
│   │   └── gtfs/                 # Parquet géoréférencé des arrêts et lignes
│   │
│   └── analytics/                # Tables agrégées et indicateurs KPI de congestion
│       └── commune_kpi/          # Agrégations horaires par commune (TTI, vitesse moyenne, ratio bouchon)
│
└── user/
    └── hive/
        └── warehouse/            # Entrepôt Hive pour requêtes Spark SQL externes
```

---

## 4. Fichiers de Configuration Hadoop (`bigdata/hadoop/`)

1. **`core-site.xml`** :
   Définit le système de fichier par défaut (`fs.defaultFS = hdfs://localhost:9000`) et le répertoire temporaire Hadoop.
2. **`hdfs-site.xml`** :
   Facteur de réplication défini à `1` (optimisé pour cluster monoposte de développement), répertoires des blocs NameNode/DataNode, et permissions d'accès.
3. **`yarn-site.xml`** :
   Définition de l'auxiliaire de shuffle MapReduce/Spark (`mapreduce_shuffle`) et du hostname du ResourceManager.
4. **`mapred-site.xml`** :
   Exécution des frameworks de calcul déléguée à YARN (`yarn`).

---

## 5. Commandes d'Exploitation HDFS

### Vérification de l'état du cluster
```bash
# Vérifier l'état de santé HDFS et les blocs
docker exec smarttraffic-hadoop-spark hdfs fsck /

# Vérifier l'espace disque HDFS
docker exec smarttraffic-hadoop-spark hdfs dfs -df -h

# Vérifier ou forcer la sortie du mode SafeMode
docker exec smarttraffic-hadoop-spark hdfs dfsadmin -safemode get
docker exec smarttraffic-hadoop-spark hdfs dfsadmin -safemode leave
```

### Manipulation des fichiers
```bash
# Lister le répertoire raw
docker exec smarttraffic-hadoop-spark hdfs dfs -ls -R /smarttraffic/raw

# Télécharger un fichier nettoyé depuis HDFS vers le conteneur
docker exec smarttraffic-hadoop-spark hdfs dfs -get /smarttraffic/processed/traffic /tmp/traffic_sample

# Supprimer un répertoire de traitement intermédiaire
docker exec smarttraffic-hadoop-spark hdfs dfs -rm -r -f /smarttraffic/processed/traffic
```
