import {
  TrafficFlowResponse,
  IncidentItem,
  TrafficSummary,
  WeatherCurrent,
  PredictionResult,
  MLForecastResponse,
  MLMetrics,
  CommuneKPI,
  CityBarometerPoint,
  TransitNetwork,
  RouteResponse,
  LocationSuggestion,
  UserProfile,
  HeatmapCell,
  AccidentsSummary,
  WeatherHistoricalSummary,
  SystemStatus,
  CitizenReportItem,
  CitizenReportCreate,
  EcoCalculationResult,
  TrafficAnomalyItem,
  WhatIfSimulationResponse,
  MultimodalRouteResponse,
  ExecutiveReportData,
  DataCatalogResponse,
  DataQualityResponse,
  ShapSummaryResponse,
  GnnBenchmarkResponse,
  MlflowExperimentsResponse,
  AccidentRiskResponse,
  ComputerVisionCapabilityResponse,
  ParkingsResponse,
  AccessibilityResponse,
  AirQualityResponse,
  RoadQualityResponse,
  EmergencyRouteResponse,
  HistoricalExplorerResponse,
  CityComparisonResponse,
  InfraArchitectureResponse,
  RoadGraphResponse
} from '../types';

function normalizeApiBase(raw?: string): string {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '/api';
  if (/\/api$/i.test(trimmed)) return trimmed;
  return trimmed.startsWith('http://') || trimmed.startsWith('https://')
    ? `${trimmed}/api`
    : trimmed;
}

const RAW_API_BASE = (import.meta as any).env?.VITE_API_BASE_URL as string | undefined;
export const API_BASE = normalizeApiBase(RAW_API_BASE);

export function isExternalWsConfigured(): boolean {
  const explicitWs = (((import.meta as any).env?.VITE_WS_URL as string | undefined) || '').trim();
  return Boolean(explicitWs) && !explicitWs.includes('.vercel.app');
}
export function getTrafficWsUrl(): string {
  const explicitWs = (((import.meta as any).env?.VITE_WS_URL as string | undefined) || '').trim().replace(/\/+$/, '');
  const isHttpsPage = typeof window !== 'undefined' && window.location.protocol === 'https:';
  if (explicitWs) {
    return isHttpsPage && explicitWs.startsWith('ws://')
      ? `wss://${explicitWs.slice(5)}`
      : explicitWs;
  }
  if (API_BASE.startsWith('http://') || API_BASE.startsWith('https://')) {
    const wsBase = API_BASE.replace(/^http(s?):\/\//i, (_, s) => (s || isHttpsPage ? 'wss://' : 'ws://'));
    return `${wsBase}/traffic/ws`;
  }
  const proto = isHttpsPage ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/api/traffic/ws`;
}

const TOKEN_KEY = 'smarttraffic_auth_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore storage restriction
  }
}

function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const token = getStoredToken();
  return token ? { ...extra, Authorization: `Bearer ${token}` } : extra;
}

export const api = {
  async getTrafficFlow(): Promise<TrafficFlowResponse> {
    const res = await fetch(`${API_BASE}/traffic/flow`);
    if (!res.ok) throw new Error('Erreur récupération flux trafic');
    return res.json();
  },

  async getTrafficIncidents(): Promise<IncidentItem[]> {
    const res = await fetch(`${API_BASE}/traffic/incidents`);
    if (!res.ok) throw new Error('Erreur récupération incidents');
    return res.json();
  },

  async getTrafficSummary(): Promise<TrafficSummary> {
    const res = await fetch(`${API_BASE}/traffic/summary`);
    if (!res.ok) throw new Error('Erreur récupération synthèse');
    return res.json();
  },

  async getWeather(): Promise<WeatherCurrent> {
    const res = await fetch(`${API_BASE}/weather/current`);
    if (!res.ok) throw new Error('Erreur récupération météo');
    return res.json();
  },

  async predictTraffic(data: {
    commune_orig: string;
    commune_dest: string;
    hour: number;
    day_of_week?: string;
  }): Promise<PredictionResult> {
    const res = await fetch(`${API_BASE}/predictions/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || 'Erreur lors de la prédiction');
    }
    return res.json();
  },

  async predictForecast(data: {
    commune_orig: string;
    commune_dest: string;
    hour: number;
    day_of_week?: string;
  }): Promise<MLForecastResponse> {
    const res = await fetch(`${API_BASE}/predictions/forecast`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || 'Erreur lors de la prévision multi-horizons');
    }
    return res.json();
  },

  async getMLMetrics(): Promise<MLMetrics> {
    const res = await fetch(`${API_BASE}/predictions/models-metrics`);
    if (!res.ok) throw new Error('Erreur récupération métriques ML');
    return res.json();
  },

  async getMLRegistry(): Promise<any> {
    const res = await fetch(`${API_BASE}/predictions/registry`);
    if (!res.ok) throw new Error('Erreur récupération registre MLOps');
    return res.json();
  },

  async getCommunesKPI(): Promise<CommuneKPI[]> {
    const res = await fetch(`${API_BASE}/analytics/communes`);
    if (!res.ok) throw new Error('Erreur récupération KPI communes');
    return res.json();
  },

  async getCityBarometer(): Promise<CityBarometerPoint[]> {
    const res = await fetch(`${API_BASE}/analytics/city-barometer`);
    if (!res.ok) throw new Error('Erreur récupération baromètre');
    return res.json();
  },

  async getHeatmap(): Promise<HeatmapCell[]> {
    const res = await fetch(`${API_BASE}/analytics/heatmap`);
    if (!res.ok) throw new Error('Erreur récupération matrice hebdomadaire');
    return res.json();
  },

  async getAccidentsSummary(): Promise<AccidentsSummary> {
    const res = await fetch(`${API_BASE}/analytics/accidents`);
    if (!res.ok) throw new Error('Erreur récupération statistiques accidents');
    return res.json();
  },

  async getWeatherHistorical(): Promise<WeatherHistoricalSummary> {
    const res = await fetch(`${API_BASE}/analytics/weather-historical`);
    if (!res.ok) throw new Error('Erreur récupération météo historique');
    return res.json();
  },

  async getTransitNetwork(): Promise<TransitNetwork> {
    const res = await fetch(`${API_BASE}/analytics/transit-network`);
    if (!res.ok) throw new Error('Erreur récupération réseau transport');
    return res.json();
  },

  async getOsmLayers(): Promise<any> {
    const res = await fetch(`${API_BASE}/analytics/osm-layers`);
    if (!res.ok) throw new Error('Erreur récupération couches OSM');
    return res.json();
  },

  async calculateRoute(params: {
    origLat: number;
    origLon: number;
    destLat: number;
    destLon: number;
    waypoints?: { lat: number; lon: number; address?: string }[];
    travelMode?: string;
    preference?: string;
    routingMode?: string;
  }): Promise<RouteResponse> {
    const res = await fetch(`${API_BASE}/routes/calculate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        origin: { lat: params.origLat, lon: params.origLon },
        destination: { lat: params.destLat, lon: params.destLon },
        waypoints: params.waypoints || [],
        travel_mode: params.travelMode || 'driving',
        preference: params.preference || 'fastest',
        routing_mode: params.routingMode || 'auto'
      })
    });
    if (!res.ok) throw new Error('Erreur calcul itinéraire');
    return res.json();
  },

  async searchLocations(query: string, limit = 5): Promise<LocationSuggestion[]> {
    if (!query || query.trim().length < 2) return [];
    const res = await fetch(`${API_BASE}/geocoding/search?q=${encodeURIComponent(query)}&limit=${limit}`);
    if (!res.ok) return [];
    return res.json();
  },

  async reverseGeocode(lat: number, lon: number): Promise<any> {
    const res = await fetch(`${API_BASE}/geocoding/reverse?lat=${lat}&lon=${lon}`);
    if (!res.ok) return null;
    return res.json();
  },

  async getNearbyPlaces(lat: number, lon: number, category = 'fuel', limit = 8): Promise<any[]> {
    const res = await fetch(`${API_BASE}/geocoding/nearby?lat=${lat}&lon=${lon}&category=${category}&limit=${limit}`);
    if (!res.ok) return [];
    return res.json();
  },

  async getSystemStatus(): Promise<SystemStatus> {
    const res = await fetch(`${API_BASE}/admin/system-status`, {
      headers: authHeaders()
    });
    if (res.status === 401 || res.status === 403) {
      throw new Error('Accès supervision réservé aux administrateurs (connectez-vous avec un compte ADMIN).');
    }
    if (!res.ok) throw new Error('Erreur statut système');
    return res.json();
  },

  async getBigDataTelemetry(): Promise<any> {
    const res = await fetch(`${API_BASE}/admin/bigdata-telemetry`, {
      headers: authHeaders()
    });
    if (res.status === 401 || res.status === 403) {
      throw new Error('Télémétrie cluster Big Data réservée aux administrateurs (compte ADMIN requis).');
    }
    if (!res.ok) throw new Error('Erreur télémétrie Big Data');
    return res.json();
  },

  async login(email: string, password: string): Promise<{ access_token: string; user: UserProfile }> {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Identifiants invalides');
    }
    const data = await res.json();
    setStoredToken(data.access_token);
    return data;
  },

  async register(email: string, password: string, fullName: string): Promise<{ access_token: string; user: UserProfile }> {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, full_name: fullName })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Inscription impossible');
    }
    const data = await res.json();
    setStoredToken(data.access_token);
    return data;
  },

  async getMe(): Promise<UserProfile | null> {
    if (!getStoredToken()) return null;
    const res = await fetch(`${API_BASE}/auth/me`, { headers: authHeaders() });
    if (!res.ok) {
      setStoredToken(null);
      return null;
    }
    return res.json();
  },

  async saveFavoriteRoute(label: string, origin: { lat: number; lon: number; address?: string }, destination: { lat: number; lon: number; address?: string }): Promise<any> {
    const res = await fetch(`${API_BASE}/routes/favorites`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ label, origin, destination })
    });
    if (!res.ok) throw new Error('Sauvegarde serveur indisponible');
    return res.json();
  },

  async getFavoriteRoutes(): Promise<any[]> {
    if (!getStoredToken()) return [];
    const res = await fetch(`${API_BASE}/routes/favorites`, { headers: authHeaders() });
    if (!res.ok) return [];
    return res.json();
  },

  // ----------------- Signalements Citoyens & Crowdsourcing -----------------
  async getCitizenReports(statusFilter = 'ACTIVE'): Promise<CitizenReportItem[]> {
    const res = await fetch(`${API_BASE}/traffic/reports?status_filter=${statusFilter}`);
    if (!res.ok) return [];
    return res.json();
  },

  async createCitizenReport(report: CitizenReportCreate): Promise<CitizenReportItem> {
    const res = await fetch(`${API_BASE}/traffic/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(report)
    });
    if (!res.ok) throw new Error('Erreur lors de la déclaration du signalement');
    return res.json();
  },

  async voteCitizenReport(reportId: string, voteType: 'CONFIRM' | 'RESOLVE'): Promise<CitizenReportItem> {
    const res = await fetch(`${API_BASE}/traffic/reports/${reportId}/vote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vote_type: voteType })
    });
    if (!res.ok) throw new Error('Erreur lors du vote');
    return res.json();
  },

  async getAllCitizenReports(): Promise<CitizenReportItem[]> {
    const res = await fetch(`${API_BASE}/traffic/reports?status_filter=ALL`);
    if (!res.ok) return [];
    return res.json();
  },

  async updateReportWorkflow(
    reportId: string,
    payload: { status: string; assigned_to?: string; verified_by?: string; resolution_notes?: string }
  ): Promise<CitizenReportItem> {
    const res = await fetch(`${API_BASE}/traffic/reports/${reportId}/workflow`, {
      method: 'PATCH',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload)
    });
    if (res.status === 401 || res.status === 403) {
      throw new Error('Action workflow réservée aux opérateurs ADMIN authentifiés.');
    }
    if (!res.ok) throw new Error('Erreur mise à jour workflow incident');
    return res.json();
  },

  // ----------------- Détection des Anomalies de Trafic -----------------
  async getTrafficAnomalies(): Promise<TrafficAnomalyItem[]> {
    const res = await fetch(`${API_BASE}/traffic/anomalies`);
    if (!res.ok) return [];
    return res.json();
  },

  // ----------------- Simulateur What-If -----------------
  async simulateWhatIf(closedRoadNames: string[], peakHour = 8, trafficIncreasePct = 15.0): Promise<WhatIfSimulationResponse> {
    const res = await fetch(`${API_BASE}/traffic/simulate-what-if`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        closed_road_names: closedRoadNames,
        peak_hour: peakHour,
        traffic_increase_pct: trafficIncreasePct
      })
    });
    if (!res.ok) throw new Error('Erreur lors du calcul de la simulation What-If');
    return res.json();
  },

  // ----------------- Éco-Routing & Empreinte Carbone -----------------
  async calculateEcoFootprint(distanceKm: number, durationMin: number, vehicleType = 'gasoline'): Promise<EcoCalculationResult> {
    const res = await fetch(`${API_BASE}/routes/eco-calculate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        distance_km: distanceKm,
        duration_min: durationMin,
        vehicle_type: vehicleType
      })
    });
    if (!res.ok) throw new Error('Erreur calcul empreinte carbone');
    return res.json();
  },

  // ----------------- Routage Multimodal Combiné -----------------
  async calculateMultimodal(
    origin: { lat: number; lon: number; address?: string },
    destination: { lat: number; lon: number; address?: string }
  ): Promise<MultimodalRouteResponse> {
    const res = await fetch(`${API_BASE}/routes/multimodal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ origin, destination })
    });
    if (!res.ok) throw new Error('Erreur calcul itinéraire multimodal');
    return res.json();
  },

  // ----------------- Dashboard Décisionnel & Rapports -----------------
  async getExecutiveReport(): Promise<ExecutiveReportData> {
    const res = await fetch(`${API_BASE}/analytics/executive-report`);
    if (!res.ok) throw new Error('Erreur récupération rapport exécutif');
    return res.json();
  },

  exportCommunesCsvUrl(): string {
    return `${API_BASE}/analytics/export/csv`;
  },

  // ----------------- Smart City, Data Engineering & MLOps -----------------
  async getDataCatalog(): Promise<DataCatalogResponse> {
    const res = await fetch(`${API_BASE}/smart-city/data-catalog`);
    if (!res.ok) throw new Error('Erreur récupération catalogue datasets');
    return res.json();
  },

  async verifyDataCatalog(): Promise<DataCatalogResponse> {
    const res = await fetch(`${API_BASE}/smart-city/data-verify`, {
      method: 'POST',
      headers: authHeaders()
    });
    if (res.status === 401 || res.status === 403) {
      throw new Error('Recalcul SHA-256 réservé aux administrateurs (compte ADMIN requis).');
    }
    if (!res.ok) throw new Error('Erreur vérification checksums datasets');
    return res.json();
  },

  async getDataQuality(refresh = false): Promise<DataQualityResponse> {
    const res = await fetch(`${API_BASE}/smart-city/data-quality?refresh=${refresh}`, {
      headers: refresh ? authHeaders() : undefined
    });
    if (res.status === 401 || res.status === 403) {
      throw new Error('Rafraîchissement live qualité réservé aux administrateurs (compte ADMIN requis).');
    }
    if (!res.ok) throw new Error('Erreur récupération rapport qualité');
    return res.json();
  },

  async getShapSummary(): Promise<ShapSummaryResponse> {
    const res = await fetch(`${API_BASE}/smart-city/shap-summary`);
    if (!res.ok) throw new Error('Erreur récupération SHAP summary');
    return res.json();
  },

  async getGnnBenchmark(): Promise<GnnBenchmarkResponse> {
    const res = await fetch(`${API_BASE}/smart-city/gnn-benchmark`);
    if (!res.ok) throw new Error('Erreur récupération benchmark GNN');
    return res.json();
  },

  async getMlflowExperiments(): Promise<MlflowExperimentsResponse> {
    const res = await fetch(`${API_BASE}/smart-city/mlflow-experiments`);
    if (!res.ok) throw new Error('Erreur récupération expériences MLflow');
    return res.json();
  },

  async getAccidentRisk(): Promise<AccidentRiskResponse> {
    const res = await fetch(`${API_BASE}/smart-city/accident-risk`);
    if (!res.ok) throw new Error('Erreur récupération risque accident');
    return res.json();
  },

  async getComputerVisionStatus(): Promise<ComputerVisionCapabilityResponse> {
    const res = await fetch(`${API_BASE}/smart-city/computer-vision`);
    if (!res.ok) throw new Error('Erreur récupération module Vision');
    return res.json();
  },

  async getParkings(lat?: number, lon?: number, radiusM = 1500): Promise<ParkingsResponse> {
    const params = new URLSearchParams();
    if (lat !== undefined && lon !== undefined) {
      params.set('lat', String(lat));
      params.set('lon', String(lon));
      params.set('radius_m', String(radiusM));
    }
    const qs = params.toString();
    const res = await fetch(`${API_BASE}/smart-city/parkings${qs ? `?${qs}` : ''}`);
    if (!res.ok) throw new Error('Erreur récupération parkings OSM');
    return res.json();
  },

  async getAccessibility(): Promise<AccessibilityResponse> {
    const res = await fetch(`${API_BASE}/smart-city/accessibility`);
    if (!res.ok) throw new Error('Erreur récupération accessibilité PMR');
    return res.json();
  },

  async getAirQuality(): Promise<AirQualityResponse> {
    const res = await fetch(`${API_BASE}/smart-city/air-quality`);
    if (!res.ok) throw new Error('Erreur récupération qualité de l\'air');
    return res.json();
  },

  async getRoadQuality(): Promise<RoadQualityResponse> {
    const res = await fetch(`${API_BASE}/smart-city/road-quality`);
    if (!res.ok) throw new Error('Erreur récupération qualité voirie');
    return res.json();
  },

  async getEmergencyRoute(origLat: number, origLon: number, destLat: number, destLon: number): Promise<EmergencyRouteResponse> {
    const params = new URLSearchParams({
      orig_lat: String(origLat),
      orig_lon: String(origLon),
      dest_lat: String(destLat),
      dest_lon: String(destLon)
    });
    const res = await fetch(`${API_BASE}/smart-city/emergency-route?${params.toString()}`);
    if (!res.ok) throw new Error('Erreur calcul itinéraire urgence');
    return res.json();
  },

  async getHistoricalExplorer(filters: { commune?: string; dayOfWeek?: string; hourMin?: number; hourMax?: number }): Promise<HistoricalExplorerResponse> {
    const params = new URLSearchParams();
    if (filters.commune) params.set('commune', filters.commune);
    if (filters.dayOfWeek) params.set('day_of_week', filters.dayOfWeek);
    if (filters.hourMin !== undefined) params.set('hour_min', String(filters.hourMin));
    if (filters.hourMax !== undefined) params.set('hour_max', String(filters.hourMax));
    const res = await fetch(`${API_BASE}/smart-city/historical-explorer?${params.toString()}`);
    if (!res.ok) throw new Error('Erreur explorateur historique');
    return res.json();
  },

  async getCityComparison(): Promise<CityComparisonResponse> {
    const res = await fetch(`${API_BASE}/smart-city/city-comparison`);
    if (!res.ok) throw new Error('Erreur comparaison multi-villes');
    return res.json();
  },

  async getInfraArchitecture(): Promise<InfraArchitectureResponse> {
    const res = await fetch(`${API_BASE}/smart-city/infra-architecture`);
    if (!res.ok) throw new Error('Erreur état architecture infra');
    return res.json();
  },

  async getRoadGraph(limit = 350): Promise<RoadGraphResponse> {
    const res = await fetch(`${API_BASE}/smart-city/road-graph?limit=${limit}`);
    if (!res.ok) throw new Error('Erreur récupération graphe routier OSM');
    return res.json();
  },

  async getRealtimeStatus(): Promise<{ websocket_supported: boolean; mode: string; recommended_poll_interval_ms: number }> {
    try {
      const res = await fetch(`${API_BASE}/traffic/realtime-status`);
      if (!res.ok) throw new Error('status error');
      return res.json();
    } catch {
      const targetUrl = getTrafficWsUrl();
      const isVercelWs = targetUrl.includes('.vercel.app');
      return {
        websocket_supported: !isVercelWs,
        mode: isVercelWs ? 'HTTP_POLLING_SERVERLESS' : 'WEBSOCKET_NATIVE',
        recommended_poll_interval_ms: 15000
      };
    }
  },

  async queryMobilityAssistant(question: string): Promise<any> {
    const res = await fetch(`${API_BASE}/smart-city/assistant-query`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question })
    });
    if (!res.ok) throw new Error('Erreur Assistant IA Mobilité');
    return res.json();
  }
};
