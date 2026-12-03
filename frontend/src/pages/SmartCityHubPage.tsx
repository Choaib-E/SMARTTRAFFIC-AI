import React, { useEffect, useState } from 'react';
import {
  Building2,
  ParkingSquare,
  Wind,
  AlertTriangle,
  Accessibility,
  Siren,
  History,
  Globe2,
  RefreshCw,
  MapPin,
  ShieldCheck,
  Navigation,
  Wrench,
  Filter
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  CartesianGrid,
  Legend
} from 'recharts';
import { api } from '../services/api';
import {
  ParkingsResponse,
  AirQualityResponse,
  AccidentRiskResponse,
  RoadQualityResponse,
  AccessibilityResponse,
  EmergencyRouteResponse,
  HistoricalExplorerResponse,
  CityComparisonResponse
} from '../types';
import { useGeolocation } from '../context/GeolocationContext';

type HubTab = 'parkings' | 'air_quality' | 'safety_roads' | 'emergency' | 'explorer';

const CASABLANCA_ZONES = [
  { label: 'Centre-Ville / Casa Port', lat: 33.596, lon: -7.613 },
  { label: 'Maârif / Twin Center', lat: 33.586, lon: -7.632 },
  { label: 'Anfa / Corniche', lat: 33.599, lon: -7.665 },
  { label: 'Sidi Belyout / Place Nations Unies', lat: 33.593, lon: -7.619 },
  { label: 'Aïn Sebaâ', lat: 33.611, lon: -7.535 },
  { label: 'Hay Hassani / CHU Ibn Rochd', lat: 33.575, lon: -7.622 }
];

const COMMUNES_LIST = [
  '',
  'Ain Chock',
  'Ain Sebaa',
  'Al Fida',
  'Anfa',
  'Assoukhour Assawda',
  'Ben M\'Sick',
  'El Maarif',
  'Hay Hassani',
  'Hay Mohammadi',
  'Mers Sultan',
  'Moulay Rachid',
  'Sbata',
  'Sidi Belyout',
  'Sidi Bernoussi',
  'Sidi Moumen',
  'Sidi Othman'
];

const DAYS_LIST = ['', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

export const SmartCityHubPage: React.FC = () => {
  const [subTab, setSubTab] = useState<HubTab>('air_quality');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { location } = useGeolocation();

  // State per domain
  const [parkingsData, setParkingsData] = useState<ParkingsResponse | null>(null);
  const [parkingSearchZone, setParkingSearchZone] = useState<string>('ALL');
  const [parkingRadius, setParkingRadius] = useState<number>(1500);

  const [airQuality, setAirQuality] = useState<AirQualityResponse | null>(null);
  const [accidentRisk, setAccidentRisk] = useState<AccidentRiskResponse | null>(null);
  const [roadQuality, setRoadQuality] = useState<RoadQualityResponse | null>(null);
  const [accessibility, setAccessibility] = useState<AccessibilityResponse | null>(null);

  // Emergency route
  const [origZoneIdx, setOrigZoneIdx] = useState(0);
  const [destZoneIdx, setDestZoneIdx] = useState(5);
  const [emergencyRoute, setEmergencyRoute] = useState<EmergencyRouteResponse | null>(null);

  // Explorer & Cities
  const [expCommune, setExpCommune] = useState('');
  const [expDay, setExpDay] = useState('');
  const [expHourMin, setExpHourMin] = useState(6);
  const [expHourMax, setExpHourMax] = useState(21);
  const [historicalData, setHistoricalData] = useState<HistoricalExplorerResponse | null>(null);
  const [cityComparison, setCityComparison] = useState<CityComparisonResponse | null>(null);

  const loadParkings = async (zoneKey = parkingSearchZone, radius = parkingRadius) => {
    setLoading(true);
    setError(null);
    try {
      if (zoneKey === 'GPS' && location) {
        setParkingsData(await api.getParkings(location.lat, location.lon, radius));
      } else if (zoneKey !== 'ALL' && zoneKey !== 'GPS') {
        const z = CASABLANCA_ZONES[Number(zoneKey)];
        if (z) setParkingsData(await api.getParkings(z.lat, z.lon, radius));
      } else {
        setParkingsData(await api.getParkings());
      }
    } catch (e: any) {
      setError(e?.message || 'Erreur chargement parkings');
    } finally {
      setLoading(false);
    }
  };

  const loadAirQuality = async () => {
    setLoading(true);
    setError(null);
    try {
      setAirQuality(await api.getAirQuality());
    } catch (e: any) {
      setError(e?.message || 'Erreur chargement qualité de l\'air');
    } finally {
      setLoading(false);
    }
  };

  const loadSafetyRoads = async () => {
    setLoading(true);
    setError(null);
    try {
      const [riskRes, rqRes, accRes] = await Promise.all([
        api.getAccidentRisk(),
        api.getRoadQuality(),
        api.getAccessibility()
      ]);
      setAccidentRisk(riskRes);
      setRoadQuality(rqRes);
      setAccessibility(accRes);
    } catch (e: any) {
      setError(e?.message || 'Erreur chargement risques & accessibilité');
    } finally {
      setLoading(false);
    }
  };

  const loadEmergencyRoute = async () => {
    setLoading(true);
    setError(null);
    try {
      const o = CASABLANCA_ZONES[origZoneIdx] || CASABLANCA_ZONES[0];
      const d = CASABLANCA_ZONES[destZoneIdx] || CASABLANCA_ZONES[5];
      setEmergencyRoute(await api.getEmergencyRoute(o.lat, o.lon, d.lat, d.lon));
    } catch (e: any) {
      setError(e?.message || 'Erreur routage urgence');
    } finally {
      setLoading(false);
    }
  };

  const loadExplorerAndCities = async () => {
    setLoading(true);
    setError(null);
    try {
      const [hist, cities] = await Promise.all([
        api.getHistoricalExplorer({
          commune: expCommune || undefined,
          dayOfWeek: expDay || undefined,
          hourMin: expHourMin,
          hourMax: expHourMax
        }),
        api.getCityComparison()
      ]);
      setHistoricalData(hist);
      setCityComparison(cities);
    } catch (e: any) {
      setError(e?.message || 'Erreur explorateur historique');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (subTab === 'air_quality' && !airQuality) loadAirQuality();
    if (subTab === 'parkings' && !parkingsData) loadParkings();
    if (subTab === 'safety_roads' && (!accidentRisk || !roadQuality || !accessibility)) loadSafetyRoads();
    if (subTab === 'emergency' && !emergencyRoute) loadEmergencyRoute();
    if (subTab === 'explorer' && (!historicalData || !cityComparison)) loadExplorerAndCities();
  }, [subTab]);

  const tabButton = (id: HubTab, label: string, Icon: React.FC<{ className?: string }>) => (
    <button
      key={id}
      type="button"
      onClick={() => setSubTab(id)}
      className={`flex items-center space-x-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
        subTab === id
          ? 'bg-sky-600 dark:bg-cyan-500 text-white dark:text-slate-950 shadow-sm'
          : 'bg-white dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
      }`}
    >
      <Icon className="h-3.5 w-3.5" />
      <span>{label}</span>
    </button>
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0a1020]/90 p-5 shadow-sm">
        <div>
          <div className="flex items-center space-x-2">
            <Building2 className="h-5 w-5 text-sky-600 dark:text-cyan-400" />
            <h1 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Smart City Hub — Casablanca
            </h1>
            <span className="rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
              DONNÉES VÉRIFIÉES
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Qualité de l'air CAMS, 250 parkings OSM, risques d'accident, accessibilité PMR, routage secours & explorateur 73 920 trajectoires.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (subTab === 'air_quality') loadAirQuality();
            else if (subTab === 'parkings') loadParkings();
            else if (subTab === 'safety_roads') loadSafetyRoads();
            else if (subTab === 'emergency') loadEmergencyRoute();
            else loadExplorerAndCities();
          }}
          disabled={loading}
          className="inline-flex items-center space-x-2 self-start sm:self-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualiser</span>
        </button>
      </div>

      {/* Sub-navigation */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {tabButton('air_quality', 'Qualité de l\'Air', Wind)}
        {tabButton('parkings', 'Smart Parking (250)', ParkingSquare)}
        {tabButton('safety_roads', 'Risques, Voirie & PMR', AlertTriangle)}
        {tabButton('emergency', 'Routage Secours', Siren)}
        {tabButton('explorer', 'Explorateur & Villes', History)}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs font-medium text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* TAB 1: AIR QUALITY */}
      {subTab === 'air_quality' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0a1020] p-4 shadow-xs">
              <span className="text-[11px] font-semibold text-slate-400">Indice Européen AQI</span>
              <div className="mt-1 flex items-baseline space-x-2">
                <span className="text-2xl font-black text-sky-600 dark:text-cyan-400">
                  {airQuality?.european_aqi ?? '—'}
                </span>
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  {airQuality?.aqi_label || 'Chargement...'}
                </span>
              </div>
              <span className="mt-1 inline-block text-[10px] font-mono text-emerald-600 dark:text-emerald-400">
                {airQuality?.source_type || 'LIVE'}
              </span>
            </div>

            {[
              { key: 'pm2_5', label: 'PM2.5 (µg/m³)', val: airQuality?.pollutants?.pm2_5 },
              { key: 'pm10', label: 'PM10 (µg/m³)', val: airQuality?.pollutants?.pm10 },
              { key: 'no2', label: 'NO₂ (µg/m³)', val: airQuality?.pollutants?.no2 },
              { key: 'o3', label: 'O₃ (µg/m³)', val: airQuality?.pollutants?.o3 },
              { key: 'co', label: 'CO (µg/m³)', val: airQuality?.pollutants?.co }
            ].map((item) => (
              <div key={item.key} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0a1020] p-4 shadow-xs">
                <span className="text-[11px] font-semibold text-slate-400">{item.label}</span>
                <div className="mt-1 text-2xl font-black text-slate-900 dark:text-white">
                  {item.val !== null && item.val !== undefined ? item.val : '—'}
                </div>
                <span className="text-[10px] text-slate-400">CAMS Open-Meteo</span>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0a1020] p-5 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Évolution Horaire des Polluants sur Casablanca (24h)
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {airQuality?.disclaimer || 'Modèle atmosphérique Copernicus CAMS via Open-Meteo Air Quality.'}
                </p>
              </div>
              <span className="text-[10px] font-mono text-slate-400">
                {airQuality?.measured_at || ''}
              </span>
            </div>

            {airQuality && airQuality.hourly_24h.length > 0 ? (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={airQuality.hourly_24h}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                    <XAxis dataKey="time" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <RechartsTooltip />
                    <Legend />
                    <Area type="monotone" dataKey="pm10" name="PM10 (µg/m³)" stroke="#0284c7" fill="#0284c7" fillOpacity={0.18} />
                    <Area type="monotone" dataKey="pm2_5" name="PM2.5 (µg/m³)" stroke="#10b981" fill="#10b981" fillOpacity={0.18} />
                    <Area type="monotone" dataKey="no2" name="NO₂ (µg/m³)" stroke="#f59e0b" fill="#f59e0b" fillOpacity={0.15} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="py-12 text-center text-xs text-slate-400">
                {loading ? 'Interrogation Open-Meteo Air Quality...' : 'Aucune série horaire disponible.'}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: SMART PARKING */}
      {subTab === 'parkings' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0a1020] p-4 shadow-xs">
            <div className="flex flex-col md:flex-row md:items-end gap-3 justify-between">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">Zone de recherche (PostGIS / Géodésie)</label>
                  <select
                    value={parkingSearchZone}
                    onChange={(e) => {
                      setParkingSearchZone(e.target.value);
                      loadParkings(e.target.value, parkingRadius);
                    }}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100"
                  >
                    <option value="ALL">Tous les parkings extraits (250 OSM)</option>
                    {location && <option value="GPS">Autour de ma position GPS</option>}
                    {CASABLANCA_ZONES.map((z, idx) => (
                      <option key={z.label} value={String(idx)}>{z.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">Rayon proximité ({parkingRadius} m)</label>
                  <select
                    value={parkingRadius}
                    onChange={(e) => {
                      const r = Number(e.target.value);
                      setParkingRadius(r);
                      if (parkingSearchZone !== 'ALL') loadParkings(parkingSearchZone, r);
                    }}
                    disabled={parkingSearchZone === 'ALL'}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 disabled:opacity-50"
                  >
                    <option value={800}>800 m</option>
                    <option value={1500}>1 500 m</option>
                    <option value={3000}>3 000 m</option>
                    <option value={5000}>5 000 m</option>
                  </select>
                </div>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Résultats affichés : <strong className="text-slate-900 dark:text-white">{parkingsData?.count ?? 0}</strong>
              </div>
            </div>
            <p className="mt-2.5 text-[11px] text-amber-600 dark:text-amber-400">
              Transparence : Capacités et coordonnées issues d'OpenStreetMap (PBF Maroc). Aucune disponibilité temps réel par capteur n'est inventée.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {(parkingsData?.parkings || []).slice(0, 36).map((p) => (
              <div key={p.osm_id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0a1020] p-4 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">{p.name || `Parking OSM #${p.osm_id}`}</h3>
                    <span className="shrink-0 rounded bg-sky-50 dark:bg-cyan-500/10 px-1.5 py-0.5 text-[10px] font-mono font-bold text-sky-600 dark:text-cyan-400">
                      {p.parking_type || 'surface'}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400 font-mono">
                    {p.lat.toFixed(4)}, {p.lon.toFixed(4)}
                  </p>
                </div>
                <div className="mt-3 flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800/80 text-[11px]">
                  <span className="text-slate-500 dark:text-slate-400">
                    Capacité OSM : <strong className="text-slate-800 dark:text-slate-200">{p.capacity ?? 'Non renseignée'}</strong>
                  </span>
                  {p.distance_m !== undefined ? (
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">{Math.round(p.distance_m)} m</span>
                  ) : (
                    <span className="text-slate-400">{p.fee === 'yes' ? 'Payant' : p.fee === 'no' ? 'Gratuit' : 'Tarif N/C'}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: ACCIDENT RISK, ROAD QUALITY & ACCESSIBILITY */}
      {subTab === 'safety_roads' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Accident Risk Index */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0a1020] p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Indice Multi-Facteurs de Risque Routier</h2>
              </div>
              <span className="text-[11px] font-mono text-slate-400">{accidentRisk?.evaluated_segments ?? 0} axes</span>
            </div>
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {(accidentRisk?.segments_risk || []).slice(0, 12).map((seg, i) => (
                <div key={`${seg.road_name}-${i}`} className="rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/50 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{seg.road_name}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      seg.risk_level === 'HIGH' || seg.risk_level === 'CRITICAL'
                        ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                        : seg.risk_level === 'MODERATE'
                        ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                        : 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                    }`}>
                      Score {seg.risk_index}/100 ({seg.risk_level})
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    {seg.contributing_factors?.join(' · ') || 'Conditions nominales'}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Road Quality & Accessibility */}
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0a1020] p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <Wrench className="h-4 w-4 text-sky-500" />
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">Qualité de la Voirie (Signalements Citoyens)</h2>
                </div>
                <span className="text-xs font-bold text-sky-600 dark:text-cyan-400">{roadQuality?.total_road_defects ?? 0} défauts</span>
              </div>
              {roadQuality && roadQuality.prioritized_interventions.length > 0 ? (
                <div className="space-y-2 max-h-44 overflow-y-auto">
                  {roadQuality.prioritized_interventions.slice(0, 6).map((def) => (
                    <div key={def.id} className="flex items-center justify-between rounded-lg border border-slate-100 dark:border-slate-800 px-3 py-2 text-xs">
                      <div className="truncate pr-2">
                        <span className="font-bold text-slate-800 dark:text-slate-200">{def.report_type}</span>
                        <span className="text-slate-400"> — {def.road_name || 'Casablanca'}</span>
                      </div>
                      <span className="shrink-0 rounded bg-amber-100 dark:bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-mono font-bold text-amber-700 dark:text-amber-300">
                        {def.severity}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">Aucun défaut de voirie actif signalé (nids-de-poule, travaux, inondations).</p>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0a1020] p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <Accessibility className="h-4 w-4 text-emerald-500" />
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">Accessibilité Urbaine PMR (OSM PBF)</h2>
                </div>
                <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                  {accessibility?.total_documented_points ?? 0} points documentés
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto">
                {(accessibility?.points || []).slice(0, 14).map((pt) => (
                  <div key={pt.osm_id} className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-2.5 text-[11px]">
                    <div className="font-bold text-slate-800 dark:text-slate-200 truncate">{pt.name}</div>
                    <div className="flex items-center justify-between mt-1 text-slate-400">
                      <span>{pt.category}</span>
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold">wheelchair: {pt.wheelchair}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: EMERGENCY ROUTING */}
      {subTab === 'emergency' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-amber-200 dark:border-amber-800/50 bg-amber-50/80 dark:bg-amber-950/25 p-4 flex items-start space-x-3">
            <ShieldCheck className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 dark:text-amber-200">
              <strong>Aide à la décision uniquement ({emergencyRoute?.tool_type || 'DECISION_SUPPORT_ONLY'})</strong> —{' '}
              {emergencyRoute?.disclaimer || 'Outil consultatif basé sur OSRM et les signalements actifs. Ne remplace pas un système officiel de dispatching des secours.'}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0a1020] p-5 shadow-xs space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Point de départ secours</label>
                <select
                  value={origZoneIdx}
                  onChange={(e) => setOrigZoneIdx(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100"
                >
                  {CASABLANCA_ZONES.map((z, i) => (
                    <option key={z.label} value={i}>{z.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Zone d'intervention</label>
                <select
                  value={destZoneIdx}
                  onChange={(e) => setDestZoneIdx(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100"
                >
                  {CASABLANCA_ZONES.map((z, i) => (
                    <option key={z.label} value={i}>{z.label}</option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={loadEmergencyRoute}
                disabled={loading}
                className="rounded-xl bg-rose-600 hover:bg-rose-500 text-white px-4 py-2 text-xs font-bold flex items-center justify-center space-x-2 shadow-sm disabled:opacity-50"
              >
                <Navigation className="h-3.5 w-3.5" />
                <span>Calculer Corridor Prioritaire</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(emergencyRoute?.routes || []).map((r, idx) => (
                <div key={idx} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                      {r.strategy_label || `Option #${idx + 1}`} — {r.summary}
                    </span>
                    <span className="rounded bg-sky-100 dark:bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:text-cyan-300">
                      {r.congestion_level}
                    </span>
                  </div>
                  <div className="flex items-center space-x-4 text-xs text-slate-600 dark:text-slate-300">
                    <span><strong>{r.duration_min}</strong> min</span>
                    <span><strong>{r.distance_km}</strong> km</span>
                    <span>Retard estimé : <strong>{r.delay_min}</strong> min</span>
                  </div>
                  {r.ai_explanation && <p className="text-[11px] text-slate-500 dark:text-slate-400">{r.ai_explanation}</p>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: HISTORICAL EXPLORER & MULTI-CITY */}
      {subTab === 'explorer' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0a1020] p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="flex items-center space-x-2">
                <Filter className="h-4 w-4 text-sky-500" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Explorateur Analytique (73 920 profils historiques Waze)
                </h2>
              </div>
              <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
                {historicalData?.matched_observations?.toLocaleString() ?? 0} observations filtrées
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Commune</label>
                <select
                  value={expCommune}
                  onChange={(e) => setExpCommune(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100"
                >
                  {COMMUNES_LIST.map((c) => (
                    <option key={c || 'ALL'} value={c}>{c || 'Toutes (22 communes)'}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Jour</label>
                <select
                  value={expDay}
                  onChange={(e) => setExpDay(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100"
                >
                  {DAYS_LIST.map((d) => (
                    <option key={d || 'ALL'} value={d}>{d || 'Tous les jours'}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Heure min</label>
                <input
                  type="number"
                  min={0}
                  max={23}
                  value={expHourMin}
                  onChange={(e) => setExpHourMin(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Heure max</label>
                <input
                  type="number"
                  min={0}
                  max={23}
                  value={expHourMax}
                  onChange={(e) => setExpHourMax(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100"
                />
              </div>
              <button
                type="button"
                onClick={loadExplorerAndCities}
                disabled={loading}
                className="rounded-xl bg-sky-600 hover:bg-sky-500 text-white px-4 py-2 text-xs font-bold shadow-sm disabled:opacity-50"
              >
                Filtrer Parquet
              </button>
            </div>

            {historicalData && historicalData.hourly_summary.length > 0 && (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={historicalData.hourly_summary}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                    <XAxis dataKey="hour" tickFormatter={(v) => `${v}h`} tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <RechartsTooltip />
                    <Legend />
                    <Bar dataKey="avg_speed_kmh" name="Vitesse Moyenne (km/h)" fill="#0284c7" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="avg_travel_time_min" name="Temps Moyen (min)" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
            <p className="text-[11px] text-slate-400">{historicalData?.limitation}</p>
          </div>

          {/* Multi-City Extensible Architecture */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0a1020] p-5 shadow-xs space-y-3">
            <div className="flex items-center space-x-2">
              <Globe2 className="h-4 w-4 text-indigo-500" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Comparaison Multi-Villes Marocaines (Architecture Extensible)</h2>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {cityComparison?.methodology_note}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {(cityComparison?.cities || []).map((c) => (
                <div key={c.city} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-sky-500" />
                      {c.city}
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      c.status === 'DATA_VERIFIED'
                        ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                    }`}>
                      {c.status}
                    </span>
                  </div>
                  {c.status === 'DATA_VERIFIED' ? (
                    <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                      <div>Vitesse moy : <strong>{c.avg_speed_kmh} km/h</strong></div>
                      <div>TTI moy : <strong>{c.avg_tti}</strong></div>
                      <div>Transport : <strong>{c.transit_lines} lignes / {c.transit_stations} arrêts</strong></div>
                      <div>Obs. Waze : <strong>{c.observations?.toLocaleString()}</strong></div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400">{c.note || 'Données non disponibles'}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
