from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field

# ----------------- Authentification & Utilisateurs -----------------
class UserCreate(BaseModel):
    email: str
    password: str = Field(..., min_length=6)
    full_name: str
    role: Optional[str] = "USER"

class UserLogin(BaseModel):
    email: str
    password: str

class UserResponse(BaseModel):
    id: str
    email: str
    full_name: str
    role: str
    is_active: bool

class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse

# ----------------- Trafic & Conditions Actuelles -----------------
class TrafficSegment(BaseModel):
    segment_id: str
    road_name: str
    coordinates: List[List[float]]
    current_speed_kmh: float
    free_flow_speed_kmh: float
    current_travel_time_sec: int
    free_flow_travel_time_sec: int
    congestion_ratio: float
    congestion_level: str  # FLUID, MODERATE, HEAVY, CRITICAL
    confidence: float
    road_closure: bool
    source_type: str  # LIVE, HISTORICAL, DEMO
    timestamp: str

class TrafficFlowResponse(BaseModel):
    total_segments: int
    average_speed_kmh: float
    overall_congestion_ratio: float
    source_type: str
    segments: List[TrafficSegment]

class IncidentItem(BaseModel):
    incident_id: str
    icon_category: int
    magnitude: int  # 0: inconnu, 1: mineur, 2: modéré, 3: majeur
    description: str
    road_name: str
    delay_seconds: int
    length_meters: int
    coordinates: List[List[float]]
    start_time: Optional[str] = None
    end_time: Optional[str] = None
    source_type: str  # LIVE, HISTORICAL, DEMO

# ----------------- Prédictions Machine Learning -----------------
class PredictionRequest(BaseModel):
    commune_orig: str
    commune_dest: str
    hour: int = Field(..., ge=0, le=23)
    day_of_week: Optional[str] = "monday"
    day_index: Optional[int] = Field(None, ge=0, le=6)

class ConfidenceInterval(BaseModel):
    lower_min: float
    upper_min: float
    margin_min: float

class PredictionResponse(BaseModel):
    origin: str
    destination: str
    hour: int
    day_of_week: str
    distance_km: float
    free_flow_time_min: float
    predicted_travel_time_min: float
    predicted_speed_kmh: float
    predicted_tti: float
    congestion_level: str
    confidence_interval_95: ConfidenceInterval
    model_version: str
    source_type: str

# ----------------- Itinéraires & Favoris -----------------
class GeoPoint(BaseModel):
    lat: float
    lon: float
    address: Optional[str] = None

class RouteRequest(BaseModel):
    origin: GeoPoint
    destination: GeoPoint
    waypoints: Optional[List[GeoPoint]] = []
    travel_mode: Optional[str] = "driving"  # driving, walking, cycling
    preference: Optional[str] = "fastest"  # fastest, shortest, avoid_traffic
    routing_mode: Optional[str] = "auto"   # auto, traffic_aware, shortest_distance
    depart_at: Optional[str] = None

class RouteStep(BaseModel):
    instruction: str
    road_name: str
    distance_m: float
    duration_sec: float
    type: str  # depart, arrive, turn, new name, merge, on ramp, off ramp, fork, roundabout
    modifier: Optional[str] = None  # left, right, straight, slight left, etc.
    location: List[float]  # [lat, lon]

class RouteLeg(BaseModel):
    strategy_label: Optional[str] = "Optimal"
    summary: str
    distance_km: float
    duration_min: float
    delay_min: float
    time_saved_min: Optional[float] = 0.0
    congestion_level: str
    incidents_count: Optional[int] = 0
    road_types: Optional[List[str]] = []
    ai_explanation: Optional[str] = None
    polyline: List[List[float]]
    steps: Optional[List[RouteStep]] = []

class RouteResponse(BaseModel):
    route_id: str
    routes: List[RouteLeg]
    source_type: str
    in_casablanca: Optional[bool] = True
    routing_strategy: Optional[str] = "CASABLANCA_TRAFFIC_AWARE"
    travel_mode: Optional[str] = "driving"
    ml_corridor_insight: Optional[Dict[str, Any]] = None
    error_detail: Optional[str] = None

class FavoriteRouteCreate(BaseModel):
    label: str
    origin: GeoPoint
    destination: GeoPoint

# ----------------- Météo & Analytics -----------------
class WeatherCurrent(BaseModel):
    temperature_c: float
    humidity_pct: int
    precipitation_mm: float
    wind_speed_kmh: float
    condition: str
    source_type: str
    timestamp: str

class HourlyProfileItem(BaseModel):
    hour: int
    avg_speed_kmh: float
    avg_tti: float
    congestion_pct: float

class CommuneKPI(BaseModel):
    commune: str
    overall_avg_speed_kmh: float
    overall_avg_tti: float
    morning_peak: Dict[str, Any]
    evening_peak: Dict[str, Any]
    critical_routes: List[Dict[str, Any]]
    hourly_profiles: List[HourlyProfileItem]
    source_type: str

# ----------------- Signalement Citoyen & Crowdsourcing -----------------
class CitizenReportCreate(BaseModel):
    report_type: str = Field(..., description="ACCIDENT, JAM, ROADWORKS, ROAD_CLOSED, POTHOLE, FLOODING, HAZARD, BROKEN_VEHICLE")
    severity: str = Field("MEDIUM", description="LOW, MEDIUM, HIGH, CRITICAL")
    latitude: float
    longitude: float
    road_name: Optional[str] = "Axe non spécifié"
    description: Optional[str] = None

class ReportVoteRequest(BaseModel):
    vote_type: str = Field(..., description="CONFIRM ou RESOLVE")

class ReportWorkflowUpdateRequest(BaseModel):
    status: str = Field(..., description="ACTIVE, VERIFIED, IN_PROGRESS, RESOLVED")
    assigned_to: Optional[str] = None
    verified_by: Optional[str] = None
    resolution_notes: Optional[str] = None

class CitizenReportItem(BaseModel):
    id: str
    report_type: str
    severity: str
    latitude: float
    longitude: float
    road_name: Optional[str] = None
    description: Optional[str] = None
    confirmations_count: int = 1
    resolutions_count: int = 0
    created_at: str
    status: str = "ACTIVE"  # ACTIVE, VERIFIED, IN_PROGRESS, RESOLVED, EXPIRED
    assigned_to: Optional[str] = None
    verified_by: Optional[str] = None
    verified_at: Optional[str] = None
    resolved_at: Optional[str] = None
    resolution_time_min: Optional[float] = None
    resolution_notes: Optional[str] = None
    deduplicated: bool = False

# ----------------- Éco-Routing & Empreinte Carbone -----------------
class EcoCalculationRequest(BaseModel):
    distance_km: float
    duration_min: float
    vehicle_type: str = Field("gasoline", description="gasoline, diesel, hybrid, electric")

class EcoCalculationResult(BaseModel):
    vehicle_type: str
    co2_grams_per_km: float
    total_co2_kg: float
    estimated_consumption: float
    consumption_unit: str  # L pour carburant, kWh pour électrique
    fuel_cost_mad: float
    savings_vs_gasoline_pct: float
    tree_offset_hours: float

# ----------------- Détection d'Anomalies de Trafic -----------------
class TrafficAnomalyItem(BaseModel):
    anomaly_id: str
    segment_id: str
    road_name: str
    current_speed_kmh: float
    historical_avg_speed_kmh: float
    speed_drop_pct: float
    severity: str  # MODERATE, HIGH, CRITICAL
    anomaly_score: float  # entre 0.0 et 1.0
    detected_at: str
    probable_cause: str
    location: List[List[float]]

# ----------------- Simulateur Urbain What-If -----------------
class WhatIfSimulationRequest(BaseModel):
    closed_road_names: List[str]
    peak_hour: int = Field(8, ge=0, le=23)
    traffic_increase_pct: float = Field(15.0, ge=0.0, le=100.0)

class ImpactedRoadSegment(BaseModel):
    road_name: str
    initial_speed_kmh: float
    projected_speed_kmh: float
    speed_loss_pct: float
    projected_congestion: str
    additional_delay_min: float

class WhatIfSimulationResponse(BaseModel):
    simulation_id: str
    closed_axes: List[str]
    peak_hour: int
    overall_congestion_increase_pct: float
    impacted_segments: List[ImpactedRoadSegment]
    recommended_detours: List[Dict[str, Any]]
    summary: str

# ----------------- Routage Multimodal Combiné -----------------
class MultimodalRequest(BaseModel):
    origin: GeoPoint
    destination: GeoPoint
    preferred_transit: Optional[str] = "all"  # tramway, busway, all
    criterion: Optional[str] = "fastest"  # fastest, cheapest, lowest_co2, fewest_transfers

class MultimodalLeg(BaseModel):
    mode: str  # DRIVING, TRANSIT, WALKING
    transit_line: Optional[str] = None  # T1, T2, T3, T4, BW1, BW2
    from_name: str
    to_name: str
    duration_min: float
    distance_km: float
    cost_mad: float
    instructions: List[str]
    polyline: List[List[float]]

class MultimodalRouteResponse(BaseModel):
    route_id: str
    total_duration_min: float
    total_distance_km: float
    total_cost_mad: float
    co2_emissions_kg: float
    legs: List[MultimodalLeg]
    savings_vs_solo_car_min: float
    summary: str
    walking_time_min: Optional[float] = None
    waiting_time_min: Optional[float] = None
    transfers_count: Optional[int] = 1
    stations_used: Optional[List[str]] = None
    pmr_accessible: Optional[bool] = None
    recommended_criterion: Optional[str] = "fastest"
    mode_comparison: Optional[List[Dict[str, Any]]] = None

