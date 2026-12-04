export interface TrafficSegment {
  segment_id: string;
  road_name: string;
  road_type?: string;
  coordinates: [number, number][];
  current_speed_kmh: number;
  free_flow_speed_kmh: number;
  current_travel_time_sec: number;
  free_flow_travel_time_sec: number;
  congestion_ratio: number;
  congestion_level: 'FLUID' | 'MODERATE' | 'HEAVY' | 'CRITICAL';
  confidence: number;
  road_closure: boolean;
  source_type: string;
  timestamp: string;
}

export interface TrafficFlowResponse {
  total_segments: number;
  average_speed_kmh: number;
  overall_congestion_ratio: number;
  source_type: string;
  segments: TrafficSegment[];
}

export interface IncidentItem {
  incident_id: string;
  icon_category: number;
  magnitude: number;
  description: string;
  road_name: string;
  delay_seconds: number;
  length_meters: number;
  coordinates: [number, number][];
  start_time?: string;
  source_type: string;
}

export interface TrafficSummary {
  status: 'NORMAL' | 'PERTURBED';
  average_speed_kmh: number;
  congestion_ratio: number;
  active_incidents_count: number;
  segments_breakdown: {
    fluid: number;
    moderate: number;
    congested: number;
  };
  source_type: string;
}

export interface WeatherCurrent {
  temperature_c: number;
  humidity_pct: number;
  precipitation_mm: number;
  wind_speed_kmh: number;
  condition: string;
  source_type: string;
  timestamp: string;
}

export interface PredictionResult {
  origin: string;
  destination: string;
  resolved_origin?: string;
  resolved_destination?: string;
  hour: number;
  day_of_week: string;
  distance_km: number;
  free_flow_time_min: number;
  predicted_travel_time_min: number;
  predicted_speed_kmh: number;
  predicted_tti: number;
  congestion_level: 'FLUID' | 'MODERATE' | 'HEAVY' | 'CRITICAL';
  confidence_interval_95: {
    lower_min: number;
    upper_min: number;
    margin_min: number;
  };
  model_version: string;
  source_type: string;
}

export interface MLForecastHorizon {
  horizon_label: string;
  minutes_ahead: number;
  predicted_travel_time_min: number;
  predicted_speed_kmh: number;
  predicted_tti: number;
}

export interface MLForecastResponse {
  current: PredictionResult;
  horizons: MLForecastHorizon[];
  hourly_curve: {
    hour: number;
    predicted_travel_time_min: number;
    predicted_speed_kmh: number;
    predicted_tti: number;
    congestion_level: string;
  }[];
  best_departure_hour: number;
  peak_congestion_hour: number;
  ai_explanation: string;
  feature_contributions?: {
    baseline_free_flow_min: number;
    predicted_total_min: number;
    confidence_95_margin_min: number;
    factors: {
      feature: string;
      value_label: string;
      impact_min: number;
      direction: 'baseline' | 'up' | 'down' | 'neutral';
    }[];
  };
  scope_note: string;
}

export interface MLRegistryResponse {
  registry_name: string;
  champion_model: string;
  artifact_path: string;
  versions: {
    version: string;
    model_name: string;
    status: string;
    split_strategy: string;
    r2_score: number;
    mae_minutes: number;
    rmse_minutes: number;
    speed_mae_kmh?: number;
  }[];
  spatial_gnn_research: {
    status: string;
    candidate_models: string[];
    limitation_reason: string;
  };
}

export interface MLMetrics {
  champion_model: string;
  residual_std: number;
  confidence_margin_95_pct_min: number;
  models_comparison: {
    [key: string]: {
      mae_minutes: number;
      rmse_minutes: number;
      r2_score: number;
      speed_mae_kmh?: number;
    };
  };
}

export interface CommuneKPI {
  commune: string;
  overall_avg_speed_kmh: number;
  overall_avg_tti: number;
  morning_peak?: {
    hour: number;
    avg_tti: number;
    avg_speed_kmh: number;
    congestion_pct: number;
  };
  evening_peak?: {
    hour: number;
    avg_tti: number;
    avg_speed_kmh: number;
    congestion_pct: number;
  };
  critical_routes?: { destination: string; avg_speed_kmh: number }[];
  hourly_profiles?: {
    hour: number;
    avg_speed_kmh: number;
    avg_tti: number;
    congestion_pct: number;
  }[];
  observations_count?: number;
  metadata?: {
    zip_code?: string;
    population?: number | null;
    density?: number | null;
    tram_stations?: number;
    bus_stations?: number;
    primary_roads?: number;
  };
}

export interface CityBarometerPoint {
  hour: number;
  city_avg_speed_kmh: number;
  city_avg_tti: number;
  congestion_ratio: number;
  total_observations: number;
}

export interface LocationSuggestion {
  name: string;
  display_name: string;
  lat: number;
  lon: number;
  city?: string;
  country?: string;
  type?: string;
}

export interface TransitDirection {
  direction_id: number;
  direction_label: 'Aller' | 'Retour' | string;
  headsign?: string;
  shape_id?: string;
  polyline: [number, number][];
}

export interface TransitLine {
  route_id: string;
  route_short_name: string;
  route_long_name: string;
  route_color: string;
  route_text_color?: string;
  mode_type?: 'tramway' | 'busway';
  polyline?: [number, number][];
  polylines_all_directions?: [number, number][][];
  directions?: TransitDirection[];
  headway_info?: {
    min_headway_min: number;
    max_headway_min: number;
    service_window: string;
  } | null;
}

export interface TrainStation {
  id: number;
  name: string;
  lat: number;
  lon: number;
  operator?: string;
}

export interface OSMWayLayer {
  id: number | string;
  name: string;
  highway?: string;
  railway?: string;
  maxspeed?: string;
  coordinates: [number, number][];
}

export interface TransitNetwork {
  total_stations: number;
  lines_count: number;
  stations: {
    stop_id: string | number;
    stop_name: string;
    stop_lat: number;
    stop_lon: number;
    lines?: string[];
  }[];
  lines: TransitLine[];
  train_stations?: TrainStation[];
  railways?: OSMWayLayer[];
  motorways?: OSMWayLayer[];
  trunk_roads?: OSMWayLayer[];
  primary_roads?: OSMWayLayer[];
  secondary_roads?: OSMWayLayer[];
  bus_stops?: { id: number; name: string; lat: number; lon: number }[];
  vehicle_feed_mode?: string;
  real_gps_available?: boolean;
  schedule_note?: string;
  source_type?: string;
}

export interface RouteStep {
  instruction: string;
  road_name: string;
  distance_m: number;
  duration_sec: number;
  type: string;
  modifier?: string;
  location: [number, number];
}

export interface RouteLeg {
  strategy_label?: string;
  summary: string;
  distance_km: number;
  duration_min: number;
  delay_min: number;
  time_saved_min?: number;
  congestion_level: string;
  incidents_count?: number;
  road_types?: string[];
  ai_explanation?: string;
  polyline: [number, number][];
  steps?: RouteStep[];
}

export interface RouteResponse {
  route_id: string;
  routes: RouteLeg[];
  source_type: string;
  in_casablanca?: boolean;
  routing_strategy?: string;
  travel_mode?: string;
  ml_corridor_insight?: {
    scope: string;
    origin_commune: string;
    destination_commune: string;
    predicted_corridor_tti: number;
    predicted_corridor_speed_kmh: number;
    congestion_level: string;
    model_version: string;
    note: string;
  } | null;
  error_detail?: string | null;
}

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  role: string;
  is_active: boolean;
}

export interface HeatmapCell {
  day_index: number;
  day_name?: string;
  day_of_week?: string;
  hour: number;
  avg_tti: number;
  avg_speed_kmh: number;
  congestion_pct?: number;
  congestion_level?: 'FLUID' | 'MODERATE' | 'HEAVY' | 'CRITICAL';
  observations_count?: number;
  observations?: number;
  obs_count?: number;
}

export interface AccidentsSummary {
  period: string;
  total_accidents_analyzed: number;
  national_fatalities_annual_avg: number;
  grand_casablanca_share_pct: number;
  peak_risk_hours: number[];
  critical_contributing_factors: string[];
  urban_vs_interurban_pct: {
    urban: number;
    interurban: number;
  };
  source: string;
}

export interface WeatherHistoricalSummary {
  year: number;
  total_hours_recorded: number;
  city: string;
  avg_temperature_c: number;
  min_temperature_c: number;
  max_temperature_c: number;
  total_precipitation_mm: number;
  dominant_condition: string;
  rainy_hours_count: number;
  source: string;
}

export interface OSMLayersSummary {
  motorways_count: number;
  trunk_roads_count: number;
  primary_roads_count: number;
  railways_count: number;
  train_stations_count: number;
  bus_stops_count: number;
  cycleways_count: number;
  extracted_from: string;
  layers: {
    motorways: OSMWayLayer[];
    railways: OSMWayLayer[];
    train_stations: TrainStation[];
  };
}

export interface SystemServiceStatus {
  status: 'ONLINE' | 'STANDALONE_FALLBACK' | 'READY' | 'UNAVAILABLE' | 'SIMULATED';
  detail: string;
  source_type?: string;
  [key: string]: any;
}

export interface SystemStatusResponse {
  timestamp: string;
  platform: string;
  version: string;
  overall_status: 'HEALTHY' | 'DEGRADED';
  services: {
    fastapi_backend: SystemServiceStatus;
    mongodb: SystemServiceStatus;
    hdfs_spark_storage: SystemServiceStatus;
    ml_inference_engine: SystemServiceStatus;
    osrm_routing_engine: SystemServiceStatus;
    tomtom_traffic_api: SystemServiceStatus;
    open_meteo_weather: SystemServiceStatus;
    gtfs_casatramway: SystemServiceStatus;
  };
}


export interface AccidentsSummary {
  period: string;
  national_summary: {
    total_accidents_3yr: number;
    fatalities_3yr: number;
    severe_injuries_3yr: number;
    by_year: Record<string, { accidents: number; killed: number; severely_injured: number }>;
  };
  urban_share_estimated_pct: number;
  source: string;
  note: string;
}

export interface WeatherHistoricalMonthly {
  month: number;
  month_name: string;
  avg_temp_c: number;
  max_temp_c: number;
  min_temp_c: number;
  total_precip_mm: number;
  rainy_hours_count: number;
  avg_wind_kmh: number;
}

export interface WeatherHistoricalSummary {
  year: number;
  city: string;
  coordinates: { lat: number; lon: number };
  total_hours_analyzed: number;
  monthly: WeatherHistoricalMonthly[];
  annual_kpi: {
    avg_annual_temp_c: number;
    total_annual_precip_mm: number;
    total_rainy_hours: number;
    max_recorded_wind_kmh: number;
  };
  source: string;
}

export interface SystemStatus {
  service: string;
  version: string;
  environment: string;
  status: 'OPERATIONAL' | 'DEGRADED';
  timestamp: string;
  providers: {
    tomtom: {
      status: string;
      mode: string;
      key_configured: boolean;
    };
    osrm: {
      status: string;
      primary_engine: string;
      fallback_engine: string;
    };
    machine_learning: {
      status: string;
      champion_model: string;
      r2_score: number;
      mae_minutes: number;
      rmse_minutes: number;
      trained_observations: number;
    };
    mongodb: {
      status: string;
      host: string;
      database: string;
    };
    hdfs_spark: {
      status: string;
      source: string;
      records_available: number;
      communes_count: number;
    };
    gtfs_transit: {
      status: string;
      lines_loaded: number;
      stops_loaded: number;
    };
    osm_infrastructure: {
      status: string;
      source: string;
      motorways_count: number;
      railways_count: number;
      train_stations_count: number;
    };
  };
}

export interface CitizenReportItem {
  id: string;
  report_type: 'ACCIDENT' | 'JAM' | 'ROADWORKS' | 'ROAD_CLOSED' | 'POTHOLE' | 'FLOODING' | 'HAZARD' | 'BROKEN_VEHICLE';
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  latitude: number;
  longitude: number;
  road_name?: string;
  description?: string;
  confirmations_count: number;
  resolutions_count: number;
  created_at: string;
  status: 'ACTIVE' | 'VERIFIED' | 'IN_PROGRESS' | 'RESOLVED' | 'EXPIRED';
  assigned_to?: string | null;
  verified_by?: string | null;
  verified_at?: string | null;
  resolved_at?: string | null;
  resolution_time_min?: number | null;
  resolution_notes?: string | null;
  deduplicated?: boolean;
}

export interface CitizenReportCreate {
  report_type: string;
  severity: string;
  latitude: number;
  longitude: number;
  road_name?: string;
  description?: string;
}

export interface EcoCalculationResult {
  vehicle_type: string;
  co2_grams_per_km: number;
  total_co2_kg: number;
  estimated_consumption: number;
  consumption_unit: string;
  fuel_cost_mad: number;
  savings_vs_gasoline_pct: number;
  tree_offset_hours: number;
}

export interface TrafficAnomalyItem {
  anomaly_id: string;
  segment_id: string;
  road_name: string;
  current_speed_kmh: number;
  historical_avg_speed_kmh: number;
  speed_drop_pct: number;
  severity: 'MODERATE' | 'HIGH' | 'CRITICAL';
  anomaly_score: number;
  detected_at: string;
  probable_cause: string;
  location: [number, number][];
}

export interface WhatIfSimulationResponse {
  simulation_id: string;
  closed_axes: string[];
  peak_hour: number;
  overall_congestion_increase_pct: number;
  impacted_segments: {
    road_name: string;
    initial_speed_kmh: number;
    projected_speed_kmh: number;
    speed_loss_pct: number;
    projected_congestion: string;
    additional_delay_min: number;
  }[];
  recommended_detours: {
    detour_name: string;
    recommended_for: string;
    capacity_available: string;
    time_penalty_min: number;
  }[];
  summary: string;
}

export interface MultimodalRouteResponse {
  route_id: string;
  total_duration_min: number;
  total_distance_km: number;
  total_cost_mad: number;
  co2_emissions_kg: number;
  legs: {
    mode: 'DRIVING' | 'TRANSIT' | 'WALKING';
    transit_line?: string | null;
    from_name: string;
    to_name: string;
    duration_min: number;
    distance_km: number;
    cost_mad: number;
    instructions: string[];
    polyline: [number, number][];
  }[];
  savings_vs_solo_car_min: number;
  summary: string;
  walking_time_min?: number;
  waiting_time_min?: number;
  transfers_count?: number;
  stations_used?: string[];
  pmr_accessible?: boolean;
  recommended_criterion?: string;
  mode_comparison?: {
    option: string;
    duration_min: number;
    cost_mad: number;
    co2_kg: number;
    transfers: number;
    pmr: boolean;
    badge: string;
  }[];
}

export interface ExecutiveReportData {
  report_title: string;
  generated_at: string;
  target_entity: string;
  key_metrics: {
    city_avg_speed_kmh: number;
    city_avg_tti: number;
    analyzed_communes_count: number;
    historical_observations_count: number;
    overall_congestion_index: string;
  };
  critical_communes: {
    commune: string;
    tti: number;
    avg_speed_kmh: number;
    morning_peak?: any;
    evening_peak?: any;
  }[];
  hourly_barometer_24h: CityBarometerPoint[];
  accidents_context: AccidentsSummary;
  strategic_recommendations: string[];
}

// ==================== Smart City, Data Engineering & MLOps ====================

export interface DatasetCatalogEntry {
  id: string;
  name: string;
  source: string;
  url: string;
  license: string;
  format: string;
  local_path: string;
  processed_path?: string;
  description: string;
  model_usage: string;
  auto_download: boolean;
  scope: string;
  download_status: string;
  size_bytes: number;
  size_mb: number;
  collected_at?: string;
  sha256?: string;
  validation_status: string;
}

export interface DataCatalogResponse {
  generated_at: string;
  disk_free_gb: number;
  datasets_count: number;
  datasets: DatasetCatalogEntry[];
}

export interface DataQualityCheck {
  expectation: string;
  passed: boolean;
  detail: string;
}

export interface DataQualitySuite {
  dataset_id: string;
  rows: number;
  columns: string[];
  checks: DataQualityCheck[];
  passed_count: number;
  total_checks: number;
}

export interface DataQualityResponse {
  generated_at: string;
  overall_status: string;
  quality_score_pct: number;
  total_checks: number;
  total_passed: number;
  suites: DataQualitySuite[];
}

export interface ShapFeatureImportance {
  feature: string;
  mean_abs_shap: number;
}

export interface ShapSummaryResponse {
  status?: string;
  explainer?: string;
  samples_evaluated?: number;
  top_features: ShapFeatureImportance[];
}

export interface GnnBenchmarkResponse {
  generated_at?: string;
  architecture?: string;
  graph_stats?: {
    nodes_communes: number;
    adjacency_density: number;
    spatial_propagation_formula: string;
  };
  evaluation_split?: string;
  metrics?: {
    mae_minutes: number;
    rmse_minutes: number;
    r2_score: number;
    mape_pct: number;
    speed_mae_kmh: number;
  };
  production_status?: string;
  honest_limitation?: string;
  status?: string;
}

export interface MlflowRunItem {
  run_id: string;
  name: string;
  experiment: string;
  status: string;
  metrics: Record<string, number>;
  params: Record<string, string>;
}

export interface MlflowExperimentsResponse {
  tracking_uri: string;
  runs: MlflowRunItem[];
  error?: string;
}

export interface RoadRiskSegment {
  road_name: string;
  road_type: string;
  risk_index: number;
  risk_level: string;
  contributing_factors: string[];
  speed_drop_pct?: number;
  active_incidents_near?: number;
  disclaimer?: string;
}

export interface AccidentRiskResponse {
  weather_context: WeatherCurrent;
  evaluated_segments: number;
  segments_risk: RoadRiskSegment[];
  reported_citizen_accidents: CitizenReportItem[];
}

export interface ComputerVisionCapabilityResponse {
  module: string;
  opencv_available: boolean;
  status: string;
  supported_tasks: string[];
  privacy_compliance: {
    facial_recognition: boolean;
    license_plate_anonymization: string;
    raw_frame_retention: string;
    gdpr_cndp_note: string;
  };
  checked_at: string;
}

export interface ParkingItem {
  osm_id: string | number;
  name: string;
  lat: number;
  lon: number;
  fee?: string;
  access?: string;
  parking_type?: string;
  park_ride?: string;
  wheelchair?: string;
  capacity?: number | null;
  distance_m?: number;
}

export interface ParkingsResponse {
  mode?: string;
  count: number;
  note?: string;
  parkings: ParkingItem[];
}

export interface AccessibilityPoint {
  osm_id: number;
  name: string;
  category: string;
  wheelchair: string;
  lat: number;
  lon: number;
}

export interface AccessibilityResponse {
  total_documented_points: number;
  points: AccessibilityPoint[];
}

export interface AirQualityResponse {
  city: string;
  latitude?: number;
  longitude?: number;
  source: string;
  source_type: string;
  measured_at: string;
  european_aqi: number | null;
  aqi_label: string;
  pollutants: {
    pm2_5: number | null;
    pm10: number | null;
    no2: number | null;
    o3: number | null;
    co: number | null;
  };
  units?: Record<string, string>;
  hourly_24h: {
    time: string;
    pm2_5: number | null;
    pm10: number | null;
    no2: number | null;
    o3: number | null;
  }[];
  disclaimer: string;
}

export interface RoadQualityResponse {
  total_road_defects: number;
  breakdown_by_type: Record<string, number>;
  prioritized_interventions: CitizenReportItem[];
}

export interface EmergencyRouteResponse {
  tool_type: string;
  disclaimer: string;
  active_road_restrictions: number;
  restrictions: CitizenReportItem[];
  routes: RouteLeg[];
}

export interface HistoricalExplorerResponse {
  filters: {
    commune: string;
    day_of_week: string;
    hour_range: string;
  };
  matched_observations: number;
  limitation: string;
  hourly_summary: {
    hour: number;
    avg_speed_kmh: number;
    avg_tti: number;
    avg_travel_time_min: number;
    observations: number;
  }[];
}

export interface CityComparisonItem {
  city: string;
  status: string;
  avg_speed_kmh: number | null;
  avg_tti: number | null;
  transit_lines: number | null;
  transit_stations: number | null;
  air_quality_eu_aqi: number | null;
  observations?: number;
  note?: string;
}

export interface CityComparisonResponse {
  methodology_note: string;
  cities: CityComparisonItem[];
}

export interface InfraArchitectureResponse {
  kafka: Record<string, any>;
  postgis: Record<string, any>;
  airflow: {
    dag_file: string;
    dag_id: string;
    runtime_note: string;
  };
  medallion_hdfs: {
    zones: string[];
    script: string;
  };
  road_graph_osm: {
    nodes_count?: number;
    edges_count?: number;
    roundabouts_count?: number;
    bridges_count?: number;
    tunnels_count?: number;
  };
}

export interface RoadGraphEdgeItem {
  way_id?: number;
  name: string;
  highway: string;
  maxspeed?: number | null;
  length_m?: number;
  roundabout: boolean;
  coordinates: [number, number][];
}

export interface RoadGraphRoundaboutItem {
  id: number;
  name: string;
  lat: number;
  lon: number;
  highway: string;
}

export interface RoadGraphResponse {
  source: string;
  nodes_count: number;
  edges_count: number;
  roundabouts_count: number;
  edges: RoadGraphEdgeItem[];
  roundabouts: RoadGraphRoundaboutItem[];
}



