-- =============================================================================
-- SmartTraffic AI — Requêtes Analytiques Métier Apache Hive (HQL / Spark SQL)
-- Exploitation des 73 920 observations de Casablanca et des relevés météo
-- =============================================================================

USE smarttraffic_db;

-- -----------------------------------------------------------------------------
-- REQUÊTE 1 : Nombre d'observations et volume de données par commune d'origine
-- Permet de vérifier la complétude et l'équilibre spatial du Data Lake
-- -----------------------------------------------------------------------------
SELECT 
    commune_orig,
    COUNT(*) AS total_observations,
    ROUND(AVG(distance_km), 2) AS distance_moyenne_km,
    ROUND(AVG(speed_kmh), 2) AS vitesse_moyenne_kmh,
    ROUND(AVG(tti), 3) AS tti_moyen
FROM traffic_observations
GROUP BY commune_orig
ORDER BY total_observations DESC;

-- -----------------------------------------------------------------------------
-- REQUÊTE 2 : Vitesse moyenne et niveau de saturation par tranche horaire (24h)
-- Met en évidence le baromètre de congestion de Casablanca
-- -----------------------------------------------------------------------------
SELECT 
    hour,
    COUNT(*) AS nb_trajets,
    ROUND(AVG(speed_kmh), 2) AS vitesse_moyenne_kmh,
    ROUND(AVG(tti), 3) AS tti_moyen,
    ROUND(SUM(CASE WHEN tti >= 1.40 THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 1) AS pct_congestion_critique
FROM traffic_observations
GROUP BY hour
ORDER BY hour ASC;

-- -----------------------------------------------------------------------------
-- REQUÊTE 3 : Identification des Heures de Pointe (Matin vs Soir)
-- Comparaison directe des tranches 07h-10h et 17h-20h
-- -----------------------------------------------------------------------------
SELECT 
    CASE 
        WHEN hour BETWEEN 7 AND 9 THEN '01_POINTE_MATIN (07h-10h)'
        WHEN hour BETWEEN 12 AND 14 THEN '02_DEJEUNER (12h-14h)'
        WHEN hour BETWEEN 17 AND 19 THEN '03_POINTE_SOIR (17h-20h)'
        WHEN hour BETWEEN 1 AND 5 THEN '04_NUIT_CREUSE (01h-05h)'
        ELSE '05_JOURNEE_STANDARD'
    END AS periode_journee,
    COUNT(*) AS nb_observations,
    ROUND(AVG(speed_kmh), 2) AS vitesse_moyenne_kmh,
    ROUND(AVG(travel_time_min), 2) AS temps_moyen_min,
    ROUND(AVG(tti), 3) AS tti_moyen
FROM traffic_observations
GROUP BY 
    CASE 
        WHEN hour BETWEEN 7 AND 9 THEN '01_POINTE_MATIN (07h-10h)'
        WHEN hour BETWEEN 12 AND 14 THEN '02_DEJEUNER (12h-14h)'
        WHEN hour BETWEEN 17 AND 19 THEN '03_POINTE_SOIR (17h-20h)'
        WHEN hour BETWEEN 1 AND 5 THEN '04_NUIT_CREUSE (01h-05h)'
        ELSE '05_JOURNEE_STANDARD'
    END
ORDER BY periode_journee ASC;

-- -----------------------------------------------------------------------------
-- REQUÊTE 4 : Comparaison entre Jours Ouvrés et Week-end
-- Mesure de l'impact des déplacements domicile-travail
-- -----------------------------------------------------------------------------
SELECT 
    day_of_week,
    is_weekend,
    COUNT(*) AS observations_jour,
    ROUND(AVG(speed_kmh), 2) AS vitesse_kmh,
    ROUND(AVG(tti), 3) AS indice_tti,
    ROUND(SUM(CASE WHEN congestion_level = 'CRITICAL' THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 1) AS pct_critique
FROM traffic_observations
GROUP BY day_of_week, is_weekend
ORDER BY AVG(tti) DESC;

-- -----------------------------------------------------------------------------
-- REQUÊTE 5 : Top 5 des Communes les plus Congestionnées de Casablanca
-- Détection des goulots d'étranglement urbains
-- -----------------------------------------------------------------------------
SELECT 
    commune_orig,
    ROUND(AVG(tti), 3) AS tti_moyen,
    ROUND(AVG(speed_kmh), 2) AS vitesse_moyenne_kmh,
    ROUND(MIN(speed_kmh), 2) AS vitesse_minimale_kmh,
    SUM(CASE WHEN congestion_level IN ('HEAVY', 'CRITICAL') THEN 1 ELSE 0 END) AS incidents_congestion_elevee
FROM traffic_observations
GROUP BY commune_orig
HAVING COUNT(*) > 1000
ORDER BY tti_moyen DESC
LIMIT 5;
