# RAPPORT DE VALIDATION TECHNIQUE ET PLAN DE CORRECTION
## Script d'Orchestration Big Data Docker : `bigdata/scripts/run_full_docker_pipeline.sh`

**Date** : 28 Novembre 2026  
**Auditeur** : Équipe d'Ingénierie Big Data (Hadoop, MapReduce, YARN, Spark, Hive, DevOps)  
**Règle stricte respectée** : Aucun fichier de code n'a été modifié avant la présentation et la validation de ce rapport.

---

## 1. Synthèse de l'Évaluation Préalable

Le script `bigdata/scripts/run_full_docker_pipeline.sh` pose d'excellentes bases pour exécuter la chaîne complète Big Data dans le conteneur Docker `smarttraffic-hadoop-spark`.  
Cependant, l'analyse approfondie a révélé **7 faiblesses techniques critiques** qui empêcheraient une première exécution fluide ou risqueraient d'échouer silencieusement sans ces corrections préalables.

### Verdict Préalable :
Le script **N'EST PAS ENCORE PRÊT** pour une exécution sans risque en production. Il nécessite les corrections de robustesse, de synchronisation des services et de gestion d'erreur décrites ci-dessous.

---

## 2. Analyse Détaillée des 7 Composants & Problèmes Identifiés

### 2.1. Vérification Docker & `docker-compose.yml`
- **État des volumes** :
  - Le volume `./dataset:/dataset:ro` est monté en **Lecture Seule (`:ro`)**.
  - *Problème identifié* : À l'étape 3 du script, la commande Python écrit `/tmp/traffic_input_mapreduce.csv`, ce qui est correct. Mais si un script Spark tente d'écrire dans `/dataset/processed/`, l'opération échouera avec `Read-only file system`. Les écritures doivent cibler exclusivement HDFS (`/smarttraffic/...`) ou `/bigdata/`.
- **Hostname et communication inter-services** :
  - Dans `docker-compose.yml`, `hostname: localhost`. Or, dans un conteneur Hadoop distribué, les daemons DataNode et NodeManager résolvent parfois leur propre nom de conteneur. Il est préférable de définir `hostname: smarttraffic-hadoop-spark` ou d'assurer un mapping d'hôte cohérent.
- **Variables d'environnement** :
  - `HADOOP_CONF_DIR` et `YARN_CONF_DIR` pointent bien sur `/usr/local/hadoop/etc/hadoop`.

---

### 2.2. Vérification Hadoop HDFS & SafeMode
- **Problème identifié (Timing de démarrage des Daemons)** :
  - Le script commence immédiatement par `hdfs dfsadmin -safemode leave || true`.
  - Si le conteneur vient de démarrer, le NameNode et le DataNode peuvent mettre entre 10 et 30 secondes pour initialiser leurs sockets RPC (port 9000). Exécuter `hdfs dfs` immédiatement peut provoquer une erreur `Call From ... to localhost:9000 failed on connection exception: Connection refused`.
- **Correction requise** :
  - Ajouter une **boucle d'attente active (Healthcheck loop)** vérifiant que le port 9000 répond avant d'exécuter la moindre commande HDFS :
    ```bash
    echo "Attente de la disponibilité du NameNode HDFS (port 9000)..."
    until hdfs dfsadmin -safemode get >/dev/null 2>&1; do
        sleep 2
    done
    hdfs dfsadmin -safemode leave
    ```

---

### 2.3. Vérification MapReduce (Hadoop Streaming)
- **Format d'entrée & Conversion Excel** :
  - Hadoop Streaming lit ligne par ligne du texte délimité (`TextInputFormat`). Il ne peut **en aucun cas** lire directement un fichier binaire `.xlsx` (Waze).
  - Le script a prévu une étape de conversion en CSV (`/tmp/traffic_input_mapreduce.csv`).
- **Problème identifié (Permissions et JAR Streaming)** :
  - Les fichiers `mapper_commune_traffic.py` et `reducer_commune_traffic.py` doivent avoir les permissions d'exécution `chmod +x` pour être invoqués directement par le framework Hadoop Streaming.
  - La recherche du JAR avec `find` peut renvoyer plusieurs lignes si plusieurs versions sont présentes.
- **Correction requise** :
  - Sécuriser la sélection du JAR : `STREAMING_JAR=$(find /usr/local/hadoop -name "hadoop-streaming*.jar" | head -n 1)`.
  - Appliquer `chmod +x /bigdata/mapreduce/*.py`.
  - Vérifier explicitement que le fichier d'entrée HDFS existe et n'est pas vide avant de lancer le job.

---

### 2.4. Vérification YARN (ResourceManager & NodeManager)
- **Problème identifié (Disponibilité de YARN)** :
  - Tout comme HDFS, le ResourceManager (port 8032/8088) et le NodeManager peuvent prendre quelques secondes pour s'enregistrer auprès du cluster.
  - Si le job MapReduce ou Spark est soumis alors que le NodeManager n'a pas encore déclaré ses 4 Go de mémoire, YARN met l'application en statut `ACCEPTED` indéfiniment par manque de containers disponibles.
- **Correction requise** :
  - Ajouter une vérification préalable : `yarn node -list` pour certifier qu'au moins 1 NodeManager est à l'état `RUNNING` avec des ressources mémoire disponibles.

---

### 2.5. Vérification Apache Spark & Soumission sur YARN
- **Problème identifié (Double exécution et Dépendances)** :
  - Les scripts `spark_stage1_cleaning.py` et `spark_stage3_analytics.py` contiennent un bloc `if spark_available:` et un `else:` de fallback local.
  - Dans le conteneur `choaib-image`, PySpark est installé avec Python 2.7 ou Python 3.6/3.7.
  - Lors de la soumission via `spark-submit --master yarn`, il faut s'assurer que `PYSPARK_PYTHON` pointe sur l'interpréteur Python contenant les dépendances du conteneur (ex. `/usr/bin/python3`).
- **Correction requise** :
  - Définir explicitement dans le script : `export PYSPARK_PYTHON=/usr/bin/python3` et `export PYSPARK_DRIVER_PYTHON=/usr/bin/python3`.

---

### 2.6. Vérification Apache Hive & HiveServer2
- **Problème identifié (Metastore Derby et Conflit de Verrou)** :
  - Apache Hive 2.3.5 utilise par défaut Apache Derby en mode embarqué (`metastore_db`).
  - Si Derby est verrouillé par un processus HiveServer2 en arrière-plan, l'exécution directe de `hive -f ...` échoue avec `ERROR: Another instance of Derby may have already booted the database`.
- **Correction requise** :
  - Vérifier si Hive Metastore nécessite une initialisation préalable du schéma : `schematool -dbType derby -initSchema || true`.
  - Si Hive CLI échoue à cause du verrou Derby, basculer proprement sur `beeline -u jdbc:hive2://localhost:10000` ou sur le moteur SQL Spark.

---

### 2.7. Fiabilité, Sécurité et Procédure de Reprise après Erreur
- **Problème identifié** :
  - Le script utilise `set -e`. Si une commande secondaire échoue (ex: un dossier de sortie HDFS qui n'existe pas lors du `hdfs dfs -rm`), tout le pipeline s'arrête brutalement sans explication.
- **Correction requise** :
  - Ajouter une fonction de logging structurée : `log_info()`, `log_success()`, `log_warn()`, `log_error()`.
  - Encadrer les nettoyages HDFS avec `|| true` pour éviter les sorties prématurées.
  - Afficher à chaque fin d'étape un bilan clair des artefacts créés (volumes HDFS, ID d'application YARN, tables Hive).

---

## 3. Plan de Correction Proposé

Nous proposons d'améliorer `bigdata/scripts/run_full_docker_pipeline.sh` avec les ajouts suivants :

1. **Phase de pré-vol (Pre-flight checks)** :
   - Vérification de la RAM disponible dans le conteneur (`free -m`).
   - Boucle d'attente active du NameNode HDFS (port 9000).
   - Boucle d'attente active du ResourceManager YARN (port 8032).
2. **Phase d'ingestion sécurisée** :
   - Vérification des tailles de fichiers sources.
   - Copie HDFS avec contrôle d'intégrité (`hdfs dfs -test -e`).
3. **Phase MapReduce renforcée** :
   - Droits d'exécution appliqués sur `mapper` et `reducer`.
   - Contrôle du code de retour et affichage des compteurs MapReduce Hadoop (Map input records = 73 920, Reduce output records = 528).
4. **Phase Spark fiabilisée** :
   - Variables d'environnement `PYSPARK_PYTHON` fixées.
   - Vérification de l'enregistrement de l'application dans YARN.
5. **Phase Hive résiliente** :
   - Gestion du schéma Derby/Metastore.
   - Validation de la création effective de la base `smarttraffic_db`.
6. **Rapport final récapitulatif** :
   - Affichage synthétique des URLs de supervision et des preuves d'exécution.

---

## 4. Question pour Décision

Approuvez-vous ce plan de correction pour que j'applique ces améliorations de fiabilité et de sécurité directement dans `bigdata/scripts/run_full_docker_pipeline.sh` ?
