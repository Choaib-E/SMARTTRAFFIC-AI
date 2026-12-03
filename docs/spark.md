# Guide d'Architecture et d'Exploitation Apache Spark
## Plateforme SmartTraffic AI — Casablanca

---

## 1. Rôle et Architecture Apache Spark

Apache Spark est le moteur unifié de calcul distribué utilisé dans SmartTraffic AI pour :
1. **Nettoyer et normaliser** le dataset volumineux de trafic Waze Casablanca (correction des anomalies décimales, gestion des cellules fusionnées, correction des index de communes).
2. **Calculer les métriques avancées de circulation** (Vitesse moyenne réelle, Indice de Temps de Trajet $TTI$, taux de saturation par commune).
3. **Structurer et persister** les données nettoyées sous format colonnaire **Apache Parquet** avec compression Snappy et partitionnement temporel (`day_of_week`).
4. **Fournir les agrégations analytiques** exportées vers MongoDB pour alimenter le Dashboard web en temps réel.

---

## 2. Configuration Spark & Daemons

| Composant | Rôle | Port Interne | Port Hôte Windows | URL d'accès |
| :--- | :--- | :--- | :--- | :--- |
| **Spark Master (Web UI)** | Tableau de bord du Master Spark | `8080` | `8080` | [http://localhost:8080](http://localhost:8080) |
| **Spark Master (RPC)** | Point de soumission d'applications Spark | `7077` | `7077` | `spark://localhost:7077` |
| **HiveServer2 / Thrift** | Moteur de requêtes Spark SQL / Hive | `10000` | `10000` | `jdbc:hive2://localhost:10000` |

---

## 3. Pipeline des Jobs PySpark (`bigdata/spark_jobs/`)

### Job 1 : `clean_waze_traffic.py`
- **Source** : `hdfs:///smarttraffic/raw/waze/Dataset for traffic analysis in Casablanca, Morocco.xlsx`
- **Traitements appliqués** :
  - Extraction des 7 feuilles journalières (`Monday` à `Sunday`).
  - Forward-fill des communes d'origine et de destination (gestion des cellules fusionnées Excel).
  - Rétablissement de la coordonnée de commune *Moulay Youssef* (alignement `110..114` vers `105..109`).
  - Correction de l'anomalie décimale :
    $$\text{dist}_{\text{km}} = \begin{cases} \text{dist} / 1000 & \text{si } \text{dist} > 100 \\ \text{dist} & \text{sinon} \end{cases}$$
    $$\text{time}_{\text{min}} = \begin{cases} \text{time} / 1000 & \text{si } \text{time} > 100 \\ \text{time} & \text{sinon} \end{cases}$$
  - Calcul de la vitesse moyenne : $v = d / (t / 60)$.
  - Calcul du Travel Time Index ($TTI = t / t_{\text{freeflow}}$).
- **Sortie** : `hdfs:///smarttraffic/processed/traffic/` (Format Parquet, partitionné par `day_of_week`).

### Job 2 : `process_weather_gtfs.py`
- **Sources** :
  - `hdfs:///smarttraffic/raw/weather/open-meteo-33.57N7.58W44m.csv`
  - `hdfs:///smarttraffic/raw/gtfs/*.txt`
- **Traitements** :
  - Parsing chronologique des conditions météo (température, précipitations, humidité, vitesse du vent).
  - Construction du graphe des lignes de tramway Casatramway (Lignes T1 à T4, Busway BW1 et BW2) et des coordonnées GPS des arrêts.
- **Sorties** :
  - `hdfs:///smarttraffic/processed/weather/` (Parquet)
  - `hdfs:///smarttraffic/processed/gtfs/` (Parquet)

### Job 3 : `analytics_kpi.py`
- **Source** : `hdfs:///smarttraffic/processed/traffic/`
- **Traitements** :
  - Agrégation multi-dimensionnelle par `(commune_orig, commune_dest, day_of_week, hour)`.
  - Calcul de la sévérité de congestion :
    - Fluide : $TTI < 1.15$
    - Dense : $1.15 \le TTI < 1.40$
    - Très dense / Saturé : $TTI \ge 1.40$
- **Sorties** :
  - HDFS : `hdfs:///smarttraffic/analytics/commune_kpi/` (Parquet)
  - MongoDB : Collection `analytics_communes_kpi` pour requêtes sub-milliseconde du Backend FastAPI.

---

## 4. Exécution d'un Job Spark via `spark-submit`

```bash
docker exec smarttraffic-hadoop-spark spark-submit \
  --master spark://localhost:7077 \
  --deploy-mode client \
  --driver-memory 1G \
  --executor-memory 1G \
  /bigdata/spark_jobs/clean_waze_traffic.py
```
