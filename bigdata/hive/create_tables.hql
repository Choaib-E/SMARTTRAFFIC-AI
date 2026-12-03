-- =============================================================================
-- SmartTraffic AI — Définition du Schéma Hive DDL (smarttraffic_db)
-- Intégration avec HDFS : Tables Externes pointant sur le Data Lake Parquet/CSV
-- =============================================================================

CREATE DATABASE IF NOT EXISTS smarttraffic_db
COMMENT 'Base analytique Big Data SmartTraffic AI - Grand Casablanca'
LOCATION '/user/hive/warehouse/smarttraffic_db.db';

USE smarttraffic_db;

-- 1. Table Externe des Observations de Trafic (Parquet Snappy issu de Spark)
CREATE EXTERNAL TABLE IF NOT EXISTS traffic_observations (
    trajectory_id STRING COMMENT 'Identifiant unique de la trajectoire OD',
    day_index INT COMMENT 'Index du jour de la semaine (0=Lundi..6=Dimanche)',
    hour INT COMMENT 'Heure de la journée (0..23)',
    commune_orig STRING COMMENT 'Commune de départ à Casablanca',
    commune_dest STRING COMMENT 'Commune de destination à Casablanca',
    distance_km DOUBLE COMMENT 'Distance géodésique du trajet en km',
    travel_time_min DOUBLE COMMENT 'Temps de parcours observé en minutes',
    speed_kmh DOUBLE COMMENT 'Vitesse moyenne calculée en km/h',
    free_flow_time_min DOUBLE COMMENT 'Temps de référence à vitesse libre',
    tti DOUBLE COMMENT 'Travel Time Index (ratio de congestion)',
    congestion_level STRING COMMENT 'Niveau CERTU: FLUID, MODERATE, HEAVY, CRITICAL',
    is_weekend BOOLEAN COMMENT 'Indicateur de week-end',
    source_type STRING COMMENT 'Source du relevé (HISTORICAL/LIVE)'
)
PARTITIONED BY (day_of_week STRING COMMENT 'Jour de la semaine (monday..sunday)')
STORED AS PARQUET
LOCATION '/smarttraffic/processed/traffic';

-- Récupération automatique des partitions Parquet
MSCK REPAIR TABLE traffic_observations;

-- 2. Table Externe des Relevés Météorologiques Horaires 2024
CREATE EXTERNAL TABLE IF NOT EXISTS weather_observations (
    timestamp_str STRING,
    temperature_c DOUBLE COMMENT 'Température sous abri en degrés Celsius',
    humidity_pct INT COMMENT 'Humidité relative en pourcentage',
    precipitation_mm DOUBLE COMMENT 'Précipitations en mm',
    wind_speed_kmh DOUBLE COMMENT 'Vitesse du vent à 10m en km/h',
    datetime STRING,
    year INT,
    month INT,
    day INT,
    hour INT,
    day_of_week STRING,
    day_index INT,
    is_weekend BOOLEAN,
    source_type STRING
)
STORED AS PARQUET
LOCATION '/smarttraffic/processed/weather';

-- 3. Table des Métadonnées & Statistiques Communes
CREATE EXTERNAL TABLE IF NOT EXISTS commune_statistics (
    commune STRING COMMENT 'Nom officiel de la commune',
    overall_avg_speed_kmh DOUBLE COMMENT 'Vitesse moyenne globale sur 7 jours',
    overall_avg_tti DOUBLE COMMENT 'Indice TTI moyen global',
    morning_peak_hour INT COMMENT 'Heure de pointe matinale la plus congestionnée',
    evening_peak_hour INT COMMENT 'Heure de pointe vespérale la plus congestionnée'
)
STORED AS PARQUET
LOCATION '/smarttraffic/analytics/commune_kpi';

-- 4. Table des Statistiques Globales Horaires (Baromètre 24h)
CREATE EXTERNAL TABLE IF NOT EXISTS traffic_analytics_hourly (
    hour INT COMMENT 'Créneau horaire 0 à 23h',
    city_avg_speed_kmh DOUBLE COMMENT 'Vitesse moyenne sur l ensemble de la métropole',
    city_avg_tti DOUBLE COMMENT 'TTI moyen métropolitain',
    congestion_ratio DOUBLE COMMENT 'Proportion d observations avec TTI >= 1.30',
    total_observations INT COMMENT 'Volume d observations agrégées'
)
STORED AS PARQUET
LOCATION '/smarttraffic/analytics/hourly_traffic';
