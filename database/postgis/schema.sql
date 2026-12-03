-- =============================================================================
-- SmartTraffic AI — Schéma Géospatial PostgreSQL / PostGIS (Grand Casablanca)
-- Répartition architecturale :
--   * PostGIS    : Géométries vectorielles, index GIST, requêtes ST_DWithin / ST_Intersects
--   * MongoDB    : Utilisateurs JWT, favoris, caches KPI horaires, flux événements JSON
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS casablanca_road_segments (
    way_id BIGINT PRIMARY KEY,
    road_name TEXT NOT NULL,
    highway_type VARCHAR(32) NOT NULL,
    maxspeed_kmh INT,
    oneway VARCHAR(8) DEFAULT 'no',
    length_m DOUBLE PRECISION,
    is_bridge BOOLEAN DEFAULT FALSE,
    is_tunnel BOOLEAN DEFAULT FALSE,
    is_roundabout BOOLEAN DEFAULT FALSE,
    geom GEOMETRY(LineString, 4326)
);
CREATE INDEX IF NOT EXISTS idx_road_segments_geom ON casablanca_road_segments USING GIST (geom);

CREATE TABLE IF NOT EXISTS casablanca_parkings (
    osm_id VARCHAR(64) PRIMARY KEY,
    name TEXT NOT NULL,
    capacity INT,
    access_type VARCHAR(32) DEFAULT 'yes',
    fee VARCHAR(32) DEFAULT 'unknown',
    park_ride VARCHAR(16) DEFAULT 'no',
    wheelchair VARCHAR(16) DEFAULT 'unknown',
    geom GEOMETRY(Point, 4326) NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_parkings_geom ON casablanca_parkings USING GIST (geom);

CREATE TABLE IF NOT EXISTS gtfs_transit_stops (
    stop_id VARCHAR(64) PRIMARY KEY,
    stop_name TEXT NOT NULL,
    geom GEOMETRY(Point, 4326) NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_gtfs_stops_geom ON gtfs_transit_stops USING GIST (geom);

CREATE TABLE IF NOT EXISTS citizen_reports_geo (
    report_id VARCHAR(64) PRIMARY KEY,
    report_type VARCHAR(32) NOT NULL,
    severity VARCHAR(16) NOT NULL,
    road_name TEXT,
    status VARCHAR(16) DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    geom GEOMETRY(Point, 4326) NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_citizen_reports_geom ON citizen_reports_geo USING GIST (geom);

-- Exemple de requête spatiale certifiée : Parkings situés à moins de 400m d'une station Tramway/Busway
-- SELECT p.name, s.stop_name, ROUND(ST_Distance(p.geom::geography, s.geom::geography)::numeric, 1) AS dist_m
-- FROM casablanca_parkings p
-- JOIN gtfs_transit_stops s ON ST_DWithin(p.geom::geography, s.geom::geography, 400);
