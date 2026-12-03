"""
SmartTraffic AI — Orchestration Apache Airflow DAG
Pipeline complet : Téléchargement / Vérification -> Nettoyage Spark -> Data Quality ->
Synchronisation HDFS Medallion -> Entraînement & Enregistrement MLflow -> Rapports.
Conçu pour exécution sous conteneur Linux Airflow 2.x.
"""

from datetime import datetime, timedelta

try:
    from airflow import DAG
    from airflow.operators.bash import BashOperator
except ImportError:
    # Permet l'inspection statique et les tests de syntaxe hors conteneur Linux Airflow
    DAG = None
    BashOperator = None

DEFAULT_ARGS = {
    "owner": "smarttraffic_ai",
    "depends_on_past": False,
    "email_on_failure": False,
    "retries": 2,
    "retry_delay": timedelta(minutes=5),
}

if DAG is not None:
    with DAG(
        dag_id="smarttraffic_casablanca_medallion_pipeline",
        default_args=DEFAULT_ARGS,
        description="Orchestration SmartTraffic AI (Datasets -> Data Quality -> HDFS Medallion -> Spark -> MLflow)",
        schedule_interval="0 3 * * *",
        start_date=datetime(2026, 1, 1),
        catchup=False,
        tags=["smarttraffic", "casablanca", "bigdata", "mlops"],
    ) as dag:
        verify_datasets = BashOperator(
            task_id="verify_datasets_catalog",
            bash_command="python3 /opt/smarttraffic/data_engineering/dataset_manager.py"
        )

        clean_traffic = BashOperator(
            task_id="spark_clean_waze_traffic",
            bash_command="python3 /opt/smarttraffic/bigdata/spark_jobs/clean_waze_traffic.py"
        )

        process_weather_gtfs = BashOperator(
            task_id="process_weather_gtfs",
            bash_command="python3 /opt/smarttraffic/bigdata/spark_jobs/process_weather_gtfs.py"
        )

        data_quality = BashOperator(
            task_id="run_data_quality_expectations",
            bash_command="python3 /opt/smarttraffic/data_engineering/data_quality.py"
        )

        hdfs_medallion = BashOperator(
            task_id="sync_hdfs_medallion_zones",
            bash_command="bash /opt/smarttraffic/bigdata/scripts/setup_medallion_hdfs.sh"
        )

        aggregate_kpi = BashOperator(
            task_id="spark_analytics_kpi_to_mongodb",
            bash_command="python3 /opt/smarttraffic/bigdata/spark_jobs/analytics_kpi.py"
        )

        train_ml_mlflow = BashOperator(
            task_id="train_models_and_log_mlflow",
            bash_command="python3 /opt/smarttraffic/machine_learning/training/train_models.py"
        )

        verify_datasets >> [clean_traffic, process_weather_gtfs] >> data_quality >> hdfs_medallion >> aggregate_kpi >> train_ml_mlflow
