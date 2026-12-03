import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Wind,
  ParkingSquare,
  TrainFront,
  ShieldAlert,
  Siren,
  History,
  Accessibility,
  Play,
  Pause,
  Building2,
  MapPin
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend
} from 'recharts';
import { api } from '../services/api';
import {
  AccessibilityResponse,
  AirQualityResponse,
  AccidentRiskResponse,
  CitizenReportItem,
  CityComparisonResponse,
  EmergencyRouteResponse,
  HistoricalExplorerResponse,
  IncidentItem,
  ParkingItem,
  ParkingsResponse,
  RoadQualityResponse,
  TransitLine,
  TransitNetwork
} from '../types';
import { DataOriginBadge, HudPanel } from '../components/ui';
import { MAP_PROVIDERS, type UnifiedBasemapId } from '../config/mapConfig';

type HubVisualTab = 'air' | 'parking' | 'transit' | 'safety' | 'emergency' | 'explorer';

interface SmartCityHubPageProps {
  transit?: TransitNetwork | null;
  citizenReports?: CitizenReportItem[];
  incidents?: IncidentItem[];
}

const CASABLANCA_ZONES = [
  { label: 'Centre-Ville / Casa Port', lat: 33.596, lon: -7.613 },
  { label: 'Maârif / Twin Center', lat: 33.586, lon: -7.632 },
  { label: 'Anfa / Corniche', lat: 33.599, lon: -7.665 },
  { label: 'Sidi Belyout', lat: 33.593, lon: -7.619 },
  { label: 'Aïn Sebaâ', lat: 33.611, lon: -7.535 },
  { label: 'Hay Hassani / CHU', lat: 33.575, lon: -7.622 }
];

const COMMUNES_LIST = [
  '', 'Ain Chock', 'Ain Sebaa', 'Al Fida', 'Anfa', 'Assoukhour Assawda',
  "Ben M'Sick", 'El Maarif', 'Hay Hassani', 'Hay Mohammadi', 'Mers Sultan',
  'Moulay Rachid', 'Sbata', 'Sidi Belyout', 'Sidi Bernoussi', 'Sidi Moumen', 'Sidi Othman'
];

export const SmartCityHubPage: React.FC<SmartCityHubPageProps> = ({
  transit: propTransit,
  citizenReports = [],
  incidents = []
}) => {
  const [subTab, setSubTab] = useState<HubVisualTab>('air');
  const mapDivRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const labelsRef = useRef<L.TileLayer | null>(null);
  const overlayGroupRef = useRef<L.LayerGroup | null>(null);
  const [basemap, setBasemap] = useState<UnifiedBasemapId>('satellite');

  // Loaded data states
  const [airQuality, setAirQuality] = useState<AirQualityResponse | null>(null);
  const [selectedPollutant, setSelectedPollutant] = useState<'pm10' | 'pm2_5' | 'no2' | 'o3'>('pm10');
  const [parkingsData, setParkingsData] = useState<ParkingsResponse | null>(null);
  const [selectedParking, setSelectedParking] = useState<ParkingItem | null>(null);
  const [parkingRadius, setParkingRadius] = useState(2000);
  const [parkingZoneIdx, setParkingZoneIdx] = useState<number>(0);

  const [transit, setTransit] = useState<TransitNetwork | null>(propTransit || null);
  const [selectedLine, setSelectedLine] = useState<TransitLine | null>(null);
  const [animateTransit, setAnimateTransit] = useState(true);
  const [tramTick, setTramTick] = useState(0);

  const [accidentRisk, setAccidentRisk] = useState<AccidentRiskResponse | null>(null);
  const [roadQuality, setRoadQuality] = useState<RoadQualityResponse | null>(null);
  const [accessibility, setAccessibility] = useState<AccessibilityResponse | null>(null);
  const [emergencyRoute, setEmergencyRoute] = useState<EmergencyRouteResponse | null>(null);
  const [origZoneIdx, setOrigZoneIdx] = useState(0);
  const [destZoneIdx, setDestZoneIdx] = useState(5);

  const [expCommune, setExpCommune] = useState('');
  const [expDay, setExpDay] = useState('');
  const [expHourMin, setExpHourMin] = useState(6);
  const [expHourMax, setExpHourMax] = useState(22);
  const [historicalData, setHistoricalData] = useState<HistoricalExplorerResponse | null>(null);
  const [cityComparison, setCityComparison] = useState<CityComparisonResponse | null>(null);

  useEffect(() => {
    api.getAirQuality().then(setAirQuality).catch(() => {});
    api.getParkings().then(setParkingsData).catch(() => {});
    if (!propTransit) api.getTransitNetwork().then(setTransit).catch(() => {});
    api.getAccidentRisk().then(setAccidentRisk).catch(() => {});
    api.getRoadQuality().then(setRoadQuality).catch(() => {});
    api.getAccessibility().then(setAccessibility).catch(() => {});
    api.getCityComparison().then(setCityComparison).catch(() => {});
    api.getHistoricalExplorer({ hourMin: 6, hourMax: 22 }).then(setHistoricalData).catch(() => {});
  }, []);

  useEffect(() => {
    if (propTransit) setTransit(propTransit);
  }, [propTransit]);

  useEffect(() => {
    if (subTab !== 'transit' || !animateTransit) return;
    const t = setInterval(() => setTramTick((n) => (n + 1) % 100), 900);
    return () => clearInterval(t);
  }, [subTab, animateTransit]);

  // Map initialization for spatial tabs (air, parking, transit, safety, emergency)
  useEffect(() => {
    if (subTab === 'explorer') {
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
      }
      return;
    }
    if (!mapDivRef.current || leafletMapRef.current) return;
    const map = L.map(mapDivRef.current, { center: [33.585, -7.61], zoom: 12, zoomControl: false });
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    const p = MAP_PROVIDERS[basemap] || MAP_PROVIDERS.dark;
    tileRef.current = L.tileLayer(p.url, {
      attribution: p.attribution,
      maxZoom: p.maxZoom,
      subdomains: p.subdomains || 'abc'
    }).addTo(map);
    if (p.labelsOverlayUrl) {
      labelsRef.current = L.tileLayer(p.labelsOverlayUrl, {
        maxZoom: 19,
        subdomains: 'abc',
        pane: 'overlayPane'
      }).addTo(map);
    }
    overlayGroupRef.current = L.layerGroup().addTo(map);
    leafletMapRef.current = map;

    return () => {
      map.remove();
      leafletMapRef.current = null;
    };
  }, [subTab]);

  useEffect(() => {
    const map = leafletMapRef.current;
    if (!map || !tileRef.current) return;
    const p = MAP_PROVIDERS[basemap] || MAP_PROVIDERS.dark;
    tileRef.current.setUrl(p.url);
    if (labelsRef.current) {
      map.removeLayer(labelsRef.current);
      labelsRef.current = null;
    }
    if (p.labelsOverlayUrl) {
      labelsRef.current = L.tileLayer(p.labelsOverlayUrl, {
        maxZoom: 19,
        subdomains: 'abc',
        pane: 'overlayPane'
      }).addTo(map);
    }
  }, [basemap]);

  // Sync Spatial Overlay Layers cleanly
  useEffect(() => {
    const group = overlayGroupRef.current;
    if (!group) return;
    group.clearLayers();

    if (subTab === 'air') {
      const val = airQuality?.pollutants?.[selectedPollutant] ?? 22;
      const color = val > 50 ? '#f43f5e' : val > 25 ? '#f59e0b' : '#06b6d4';
      CASABLANCA_ZONES.forEach((z) => {
        L.circle([z.lat, z.lon], { radius: 2400, color, fillColor: color, fillOpacity: 0.16, weight: 1 })
          .bindPopup(`<strong>${z.label}</strong><br/>${selectedPollutant.toUpperCase()}: ${val} µg/m³ (CAMS)`)
          .addTo(group);
      });
    }

    if (subTab === 'parking') {
      const z = CASABLANCA_ZONES[parkingZoneIdx] || CASABLANCA_ZONES[0];
      L.circle([z.lat, z.lon], { radius: parkingRadius, color: '#00f0ff', fillOpacity: 0.05, dashArray: '4 6' }).addTo(group);

      (parkingsData?.parkings || []).forEach((p) => {
        const capKnown = typeof p.capacity === 'number' && p.capacity > 0;
        const fill = capKnown ? '#10b981' : '#38bdf8';
        const m = L.circleMarker([p.lat, p.lon], {
          radius: capKnown ? 8 : 5.5,
          color: '#ffffff',
          weight: 1,
          fillColor: fill,
          fillOpacity: 0.85
        }).bindPopup(
          `<strong>${p.name}</strong><br/>Statut: ${capKnown ? 'Capacité OSM connue (' + p.capacity + ')' : 'Capacité OSM inconnue'}<br/>Disponibilité live: Non raccordée`
        );
        m.on('click', () => setSelectedParking(p));
        m.addTo(group);
      });
    }

    if (subTab === 'transit' && transit) {
      transit.lines.forEach((line) => {
        const isSel = selectedLine?.route_id === line.route_id;
        const poly = line.polyline || line.polylines_all_directions?.[0];
        if (!poly || poly.length < 2) return;

        L.polyline(poly, {
          color: line.route_color || '#f43f5e',
          weight: isSel ? 7 : selectedLine ? 2 : 4,
          opacity: isSel ? 1 : selectedLine ? 0.35 : 0.85
        })
          .on('click', () => setSelectedLine(line))
          .addTo(group);

        // Explicitly simulated tram marker along static GTFS line
        if (animateTransit) {
          const idx = Math.floor(((tramTick / 100) * (poly.length - 1)) % (poly.length - 1));
          const pos = poly[idx];
          if (pos) {
            L.circleMarker(pos, {
              radius: 5.5,
              color: '#ffffff',
              weight: 1.5,
              fillColor: line.route_color || '#00f0ff',
              fillOpacity: 1
            })
              .bindTooltip(`${line.route_short_name} (SIMULATED GTFS)`)
              .addTo(group);
          }
        }
      });

      (transit.stations || []).slice(0, 154).forEach((st) => {
        L.circleMarker([st.stop_lat, st.stop_lon], {
          radius: 3,
          color: '#e2e8f0',
          fillColor: '#0f172a',
          fillOpacity: 0.9,
          weight: 1
        })
          .bindTooltip(st.stop_name)
          .addTo(group);
      });
    }

    if (subTab === 'safety') {
      citizenReports.forEach((r) => {
        L.circleMarker([r.latitude, r.longitude], {
          radius: 8,
          color: '#ffffff',
          fillColor: '#f43f5e',
          fillOpacity: 0.9,
          weight: 1.5
        })
          .bindPopup(`<strong>${r.report_type} (REAL Citoyen)</strong><br/>${r.road_name || 'Casablanca'}<br/>${r.description || ''}`)
          .addTo(group);
      });
      incidents.forEach((inc) => {
        if (inc.coordinates?.[0]) {
          L.circleMarker(inc.coordinates[0], {
            radius: 7,
            color: '#f59e0b',
            fillColor: '#f97316',
            fillOpacity: 0.85
          })
            .bindPopup(`<strong>Incident</strong><br/>${inc.road_name}: ${inc.description}`)
            .addTo(group);
        }
      });
      (accessibility?.points || []).forEach((pt) => {
        L.circleMarker([pt.lat, pt.lon], {
          radius: 4.5,
          color: '#10b981',
          fillColor: '#10b981',
          fillOpacity: 0.75
        })
          .bindPopup(`<strong>PMR: ${pt.name}</strong><br/>wheelchair=${pt.wheelchair}`)
          .addTo(group);
      });
    }

    if (subTab === 'emergency' && emergencyRoute?.routes) {
      emergencyRoute.routes.forEach((r, idx) => {
        if (r.polyline?.length >= 2) {
          L.polyline(r.polyline, {
            color: idx === 0 ? '#f43f5e' : '#38bdf8',
            weight: idx === 0 ? 6 : 3.5,
            opacity: 0.9
          }).addTo(group);
        }
      });
    }
  }, [subTab, airQuality, selectedPollutant, parkingsData, parkingRadius, parkingZoneIdx, transit, selectedLine, animateTransit, tramTick, citizenReports, incidents, accessibility, emergencyRoute]);

  const loadProximityParkings = async (idx: number, rad: number) => {
    setParkingZoneIdx(idx);
    setParkingRadius(rad);
    const z = CASABLANCA_ZONES[idx];
    if (z) {
      const res = await api.getParkings(z.lat, z.lon, rad).catch(() => null);
      if (res) setParkingsData(res);
    }
  };

  const runEmergency = async () => {
    const o = CASABLANCA_ZONES[origZoneIdx];
    const d = CASABLANCA_ZONES[destZoneIdx];
    if (o && d) {
      const res = await api.getEmergencyRoute(o.lat, o.lon, d.lat, d.lon).catch(() => null);
      if (res) setEmergencyRoute(res);
    }
  };

  const runHistorical = async () => {
    const res = await api
      .getHistoricalExplorer({
        commune: expCommune || undefined,
        dayOfWeek: expDay || undefined,
        hourMin: expHourMin,
        hourMax: expHourMax
      })
      .catch(() => null);
    if (res) setHistoricalData(res);
  };

  const distanceToZoneMeters = useMemo(() => {
    if (!selectedParking) return null;
    if (selectedParking.distance_m !== undefined) return Math.round(selectedParking.distance_m);
    const z = CASABLANCA_ZONES[parkingZoneIdx] || CASABLANCA_ZONES[0];
    const dLat = ((selectedParking.lat - z.lat) * Math.PI) / 180;
    const dLon = ((selectedParking.lon - z.lon) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((z.lat * Math.PI) / 180) * Math.cos((selectedParking.lat * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
    return Math.round(6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }, [selectedParking, parkingZoneIdx]);

  return (
    <div className="space-y-4 pb-24 md:pb-6">
      {/* Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/25 bg-white dark:bg-[#070d1c]/95 px-4 py-3.5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-emerald-500 to-cyan-500 text-white">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                Smart City Visual Explorer
              </h1>
              <DataOriginBadge
                origin={subTab === 'transit' ? 'SIMULATED' : subTab === 'safety' ? 'PREDICTED' : 'REAL'}
                compact
              />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Qualité de l'Air CAMS · 250 Parkings OSM · Réseau Casatramway GTFS · Risques & Accessibilité PMR
            </p>
          </div>
        </div>
        <select
          value={basemap}
          onChange={(e) => setBasemap(e.target.value as UnifiedBasemapId)}
          aria-label="Mode cartographique Smart City"
          className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
        >
          <option value="satellite">Satellite Hybride</option>
          <option value="classic">Plan Classique</option>
          <option value="dark">Dark Map</option>
          <option value="terrain">Terrain</option>
        </select>
      </div>

      {/* Visual Sub-module Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {[
          { id: 'air', label: "Qualité de l'Air", Icon: Wind },
          { id: 'parking', label: 'Smart Parking (250)', Icon: ParkingSquare },
          { id: 'transit', label: 'Transport Public GTFS', Icon: TrainFront },
          { id: 'safety', label: 'Risques & PMR', Icon: ShieldAlert },
          { id: 'emergency', label: 'Corridor Urgence', Icon: Siren },
          { id: 'explorer', label: 'Timeline & Villes', Icon: History }
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id as HubVisualTab)}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-bold transition-all ${
              subTab === id
                ? 'bg-emerald-600 dark:bg-cyan-500 text-white dark:text-slate-950 shadow'
                : 'bg-white dark:bg-[#0a1020] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* SPATIAL VISUALIZATION VIEWPORT */}
      {subTab !== 'explorer' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 relative rounded-3xl overflow-hidden border border-slate-200 dark:border-cyan-500/25 bg-[#050914] shadow-2xl h-[460px] sm:h-[540px]">
            <div ref={mapDivRef} className="h-full w-full z-10" />

            {/* Floating Air Quality Selector */}
            {subTab === 'air' && (
              <div className="absolute top-3 left-3 z-20 flex flex-wrap gap-1.5">
                {(['pm10', 'pm2_5', 'no2', 'o3'] as const).map((pol) => (
                  <button
                    key={pol}
                    type="button"
                    onClick={() => setSelectedPollutant(pol)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-mono font-bold backdrop-blur-md ${
                      selectedPollutant === pol
                        ? 'bg-cyan-500 text-slate-950'
                        : 'bg-[#050914]/85 text-slate-200 border border-white/15'
                    }`}
                  >
                    {pol.toUpperCase()}: {airQuality?.pollutants?.[pol] ?? '—'}
                  </button>
                ))}
              </div>
            )}

            {/* Floating Parking Legend */}
            {subTab === 'parking' && (
              <div className="absolute bottom-3 left-3 z-20 rounded-xl border border-white/15 bg-[#050914]/88 backdrop-blur-xl px-3 py-2 text-[10px] text-slate-200 space-y-1">
                <div className="font-bold uppercase text-cyan-300">États Disponibilité (Zero Fake Data)</div>
                <div className="flex flex-wrap gap-3">
                  <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-emerald-400" /> Capacité OSM connue</span>
                  <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-sky-400" /> Capacité OSM inconnue</span>
                </div>
              </div>
            )}

            {/* Floating Transit Animation Control */}
            {subTab === 'transit' && (
              <div className="absolute top-3 left-3 z-20 flex items-center gap-2">
                <DataOriginBadge origin="SIMULATED" label="Positions GTFS horaires statiques" />
                <button
                  type="button"
                  onClick={() => setAnimateTransit((a) => !a)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#050914]/90 border border-white/15 px-2.5 py-1 text-[11px] font-bold text-white"
                >
                  {animateTransit ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                  <span>{animateTransit ? 'Pause' : 'Animer'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Right Context Panel */}
          <div className="lg:col-span-4 space-y-3">
            {subTab === 'air' && (
              <HudPanel
                title={`Indice AQI Européen : ${airQuality?.european_aqi ?? '—'}`}
                subtitle={`${airQuality?.aqi_label || 'Chargement'} · ${airQuality?.measured_at || ''}`}
                accent="cyan"
                rightSlot={<DataOriginBadge origin={airQuality?.source_type === 'UNAVAILABLE' ? 'HISTORICAL' : 'REAL'} compact />}
              >
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={airQuality?.hourly_24h || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                      <XAxis dataKey="time" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Area type="monotone" dataKey={selectedPollutant} stroke="#06b6d4" fill="#06b6d4" fillOpacity={0.22} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
                <p className="mt-2 text-[10px] text-slate-400">{airQuality?.disclaimer}</p>
              </HudPanel>
            )}

            {subTab === 'parking' && (
              <HudPanel
                title={selectedParking ? selectedParking.name : 'Sélecteur Smart Parking'}
                subtitle={`${parkingsData?.count ?? 0} parkings OSM Casablanca`}
                accent="emerald"
                rightSlot={<DataOriginBadge origin="REAL" compact />}
              >
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={parkingZoneIdx}
                      onChange={(e) => loadProximityParkings(Number(e.target.value), parkingRadius)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 py-1.5 text-[11px]"
                    >
                      {CASABLANCA_ZONES.map((z, i) => <option key={z.label} value={i}>{z.label}</option>)}
                    </select>
                    <select
                      value={parkingRadius}
                      onChange={(e) => loadProximityParkings(parkingZoneIdx, Number(e.target.value))}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 py-1.5 text-[11px]"
                    >
                      <option value={1000}>1 000 m</option>
                      <option value={2000}>2 000 m</option>
                      <option value={4000}>4 000 m</option>
                    </select>
                  </div>

                  {selectedParking ? (
                    <div className="rounded-xl bg-slate-100/80 dark:bg-white/5 p-3 space-y-1">
                      <div className="font-bold text-slate-900 dark:text-white">{selectedParking.name}</div>
                      <div>Capacité OSM : <strong>{selectedParking.capacity ?? 'Inconnue'}</strong></div>
                      <div>Disponibilité live : <strong className="text-amber-500">Inconnue (sans capteur)</strong></div>
                      <div>Distance zone : <strong>{distanceToZoneMeters} m</strong></div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400">Cliquez sur un marqueur parking sur la carte pour inspecter ses détails.</p>
                  )}
                </div>
              </HudPanel>
            )}

            {subTab === 'transit' && (
              <HudPanel
                title="Explorateur Lignes Casatramway"
                subtitle={`${transit?.lines_count ?? 6} lignes · ${transit?.total_stations ?? 154} stations`}
                accent="purple"
                rightSlot={<DataOriginBadge origin="SIMULATED" compact />}
              >
                <div className="space-y-1.5 max-h-96 overflow-y-auto">
                  {(transit?.lines || []).map((line) => (
                    <button
                      key={line.route_id}
                      type="button"
                      onClick={() => setSelectedLine(selectedLine?.route_id === line.route_id ? null : line)}
                      className={`w-full flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-bold transition-all ${
                        selectedLine?.route_id === line.route_id
                          ? 'border-cyan-400 bg-cyan-500/15 text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span className="h-3 w-3 rounded-full" style={{ backgroundColor: line.route_color }} />
                        <span>{line.route_short_name}</span>
                      </span>
                      <span className="text-[10px] font-normal truncate max-w-[160px] text-slate-400">
                        {line.route_long_name}
                      </span>
                    </button>
                  ))}
                </div>
              </HudPanel>
            )}

            {subTab === 'safety' && (
              <HudPanel
                title="Risques, Citoyens & PMR"
                subtitle={`${accidentRisk?.evaluated_segments ?? 0} axes évalués · ${accessibility?.total_documented_points ?? 0} pts PMR`}
                accent="rose"
                rightSlot={<DataOriginBadge origin="PREDICTED" compact />}
              >
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {(accidentRisk?.segments_risk || []).slice(0, 8).map((r, i) => (
                    <div key={i} className="rounded-xl border border-slate-200 dark:border-slate-800 p-2.5 text-xs">
                      <div className="flex justify-between font-bold">
                        <span className="truncate pr-2">{r.road_name}</span>
                        <span className={r.risk_index >= 55 ? 'text-rose-500' : 'text-amber-500'}>
                          {r.risk_index}/100
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">{r.contributing_factors?.join(' · ')}</div>
                    </div>
                  ))}
                  {roadQuality && (
                    <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-2.5 text-[11px] flex items-center justify-between">
                      <span className="flex items-center gap-1.5 font-bold text-emerald-500">
                        <Accessibility className="h-3.5 w-3.5" />
                        Défauts voirie actifs
                      </span>
                      <span className="font-mono font-bold">{roadQuality.total_road_defects}</span>
                    </div>
                  )}
                </div>
              </HudPanel>
            )}

            {subTab === 'emergency' && (
              <HudPanel
                title="Aide au Routage Secours"
                subtitle="DECISION_SUPPORT_ONLY (OSRM + restrictions)"
                accent="rose"
              >
                <div className="space-y-3 text-xs">
                  <select value={origZoneIdx} onChange={(e) => setOrigZoneIdx(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2">
                    {CASABLANCA_ZONES.map((z, i) => <option key={z.label} value={i}>Départ: {z.label}</option>)}
                  </select>
                  <select value={destZoneIdx} onChange={(e) => setDestZoneIdx(Number(e.target.value))} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2">
                    {CASABLANCA_ZONES.map((z, i) => <option key={z.label} value={i}>Cible: {z.label}</option>)}
                  </select>
                  <button
                    type="button"
                    onClick={runEmergency}
                    className="w-full rounded-xl bg-rose-600 hover:bg-rose-500 text-white py-2 font-bold"
                  >
                    Calculer Corridor Prioritaire
                  </button>
                  {emergencyRoute?.routes?.[0] && (
                    <div className="rounded-xl bg-slate-100 dark:bg-white/5 p-3 font-mono text-[11px]">
                      {emergencyRoute.routes[0].duration_min} min · {emergencyRoute.routes[0].distance_km} km
                    </div>
                  )}
                </div>
              </HudPanel>
            )}
          </div>
        </div>
      ) : (
        /* HISTORICAL TIMELINE EXPLORER & MULTI-CITY COMPARISON */
        <div className="space-y-4">
          <HudPanel
            title="Explorateur Historique Waze (73 920 Profils)"
            subtitle={historicalData?.limitation}
            accent="cyan"
            rightSlot={<DataOriginBadge origin="HISTORICAL" compact />}
          >
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 mb-4 text-xs">
              <select value={expCommune} onChange={(e) => setExpCommune(e.target.value)} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2">
                {COMMUNES_LIST.map((c) => <option key={c || 'ALL'} value={c}>{c || 'Toutes communes (22)'}</option>)}
              </select>
              <select value={expDay} onChange={(e) => setExpDay(e.target.value)} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2">
                {['', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'].map((d) => (
                  <option key={d || 'ALL_DAYS'} value={d}>{d || 'Tous les jours'}</option>
                ))}
              </select>
              <input type="number" min={0} max={23} value={expHourMin} onChange={(e) => setExpHourMin(Number(e.target.value))} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2" />
              <input type="number" min={0} max={23} value={expHourMax} onChange={(e) => setExpHourMax(Number(e.target.value))} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2" />
              <button type="button" onClick={runHistorical} className="rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold px-3 py-2">
                Mettre à jour
              </button>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={historicalData?.hourly_summary || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                  <XAxis dataKey="hour" tickFormatter={(v) => `${v}h`} tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="avg_speed_kmh" name="Vitesse Moyenne (km/h)" fill="#06b6d4" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="avg_travel_time_min" name="Temps Parcours (min)" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </HudPanel>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {(cityComparison?.cities || []).map((c) => (
              <HudPanel
                key={c.city}
                title={c.city}
                accent={c.status === 'DATA_VERIFIED' ? 'emerald' : 'blue'}
                rightSlot={<DataOriginBadge origin={c.status === 'DATA_VERIFIED' ? 'REAL' : 'HISTORICAL'} label={c.status} compact />}
              >
                {c.status === 'DATA_VERIFIED' ? (
                  <div className="text-xs space-y-1 font-mono">
                    <div>Vitesse : <strong>{c.avg_speed_kmh} km/h</strong></div>
                    <div>TTI moy : <strong>{c.avg_tti}</strong></div>
                    <div>Transit : <strong>{c.transit_lines} lignes / {c.transit_stations} arrêts</strong></div>
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    <span>{c.note}</span>
                  </div>
                )}
              </HudPanel>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
