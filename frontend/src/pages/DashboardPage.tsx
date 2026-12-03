import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BrainCircuit,
  Box,
  Compass,
  Flame,
  Gauge,
  Layers,
  Map as MapIcon,
  Navigation,
  Sliders,
  Sparkles,
  TrainFront,
  Wind,
  CloudSun
} from 'lucide-react';
import {
  AirQualityResponse,
  CitizenReportItem,
  IncidentItem,
  ParkingItem,
  RoadGraphResponse,
  TrafficAnomalyItem,
  TrafficFlowResponse,
  TransitNetwork,
  WeatherCurrent
} from '../types';
import { DataOriginBadge, FloatingHudReveal, HudPanel } from '../components/ui';
import { api } from '../services/api';
import type { TwinSelectionEvent, TwinVisualMode } from '../config/twinProjection';
import type { RealBasemapId } from '../components/CasablancaRealMap';

const CasablancaRealMap = lazy(() =>
  import('../components/CasablancaRealMap').then((m) => ({ default: m.CasablancaRealMap }))
);

interface DashboardPageProps {
  flow: TrafficFlowResponse | null;
  incidents: IncidentItem[];
  transit: TransitNetwork | null;
  weather?: WeatherCurrent | null;
  setActiveTab: (tab: string) => void;
  citizenReports?: CitizenReportItem[];
  anomalies?: TrafficAnomalyItem[];
  onVoteReport?: (reportId: string, voteType: 'CONFIRM' | 'RESOLVE') => void;
  onOpenReportModal?: () => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  flow,
  incidents,
  transit,
  weather,
  setActiveTab,
  citizenReports = [],
  anomalies = [],
  onOpenReportModal
}) => {
  const [heroMode, setHeroMode] = useState<TwinVisualMode>('live_traffic');
  const [viewDim, setViewDim] = useState<'2d' | '3d'>('2d'); // Carte géographique réelle 2D par défaut
  const [basemap, setBasemap] = useState<RealBasemapId>('dark_vector');
  const [selectedEntity, setSelectedEntity] = useState<TwinSelectionEvent | null>(null);
  const [parkings, setParkings] = useState<ParkingItem[]>([]);
  const [roadGraph, setRoadGraph] = useState<RoadGraphResponse | null>(null);
  const [airQuality, setAirQuality] = useState<AirQualityResponse | null>(null);
  const [peakSpeed, setPeakSpeed] = useState<number | null>(null);

  useEffect(() => {
    api.getParkings().then((r) => setParkings(r.parkings || [])).catch(() => {});
    api.getRoadGraph(300).then(setRoadGraph).catch(() => {});
    api.getAirQuality().then(setAirQuality).catch(() => {});
    api
      .predictTraffic({ commune_orig: 'El Maarif', commune_dest: 'Anfa', hour: 18, day_of_week: 'friday' })
      .then((res) => setPeakSpeed(res.predicted_speed_kmh))
      .catch(() => {});
  }, []);

  const segments = flow?.segments || [];
  const avgSpeed = flow ? Math.round(flow.average_speed_kmh) : 0;
  const congestionPct = flow ? Math.round(flow.overall_congestion_ratio * 100) : 0;
  const isLiveFlow = flow?.source_type === 'LIVE';
  const totalAlerts = incidents.length + citizenReports.length + anomalies.length;

  const focusSegment = selectedEntity?.segment || segments[0] || null;

  return (
    <div className="space-y-4 pb-24 md:pb-6">
      {/* HERO CARTOGRAPHIQUE RÉEL DE CASABLANCA (2D DÉFAUT + BASCULE 3D BÂTIMENTS OSM) */}
      <div className="relative rounded-3xl overflow-hidden border border-slate-200/80 dark:border-cyan-500/25 bg-[#070d1c] shadow-2xl">
        {/* Top Ambient Command Bar */}
        <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-gradient-to-b from-[#070d1c]/95 via-[#070d1c]/80 to-transparent border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500/15 border border-cyan-400/40 text-cyan-300 shadow-[0_0_16px_rgba(0,240,255,0.25)]">
              <Compass className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-extrabold text-white tracking-tight">
                Casablanca Smart City Command
              </h1>
              <div className="flex items-center gap-2 mt-0.5">
                <DataOriginBadge
                  origin={isLiveFlow ? 'REAL' : 'HISTORICAL'}
                  label={isLiveFlow ? 'Flux TomTom Live' : 'Waze 73.9k + OSM Casablanca'}
                  compact
                />
                <span className="hidden sm:inline text-[11px] font-mono text-slate-400">
                  {segments.length} axes · {transit?.total_stations || 154} stations · {parkings.length} parkings · {roadGraph?.roundabouts_count || 835} carrefours
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'live_traffic', label: 'Flux', Icon: Activity },
                { id: 'congestion', label: 'Congestion', Icon: Flame },
                { id: 'public_transport', label: 'Tram/Bus', Icon: TrainFront },
                { id: 'parking', label: 'Parkings', Icon: Layers }
              ] as { id: TwinVisualMode; label: string; Icon: React.FC<{ className?: string }> }[]
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setHeroMode(id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition-all ${
                  heroMode === id
                    ? 'bg-cyan-500 text-slate-950 shadow-[0_0_14px_rgba(0,240,255,0.4)]'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10 border border-white/10'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}

            <select
              value={basemap}
              onChange={(e) => setBasemap(e.target.value as RealBasemapId)}
              aria-label="Fond de carte Casablanca"
              className="rounded-xl bg-white/10 border border-white/15 px-2 py-1.5 text-[11px] font-bold text-slate-100"
            >
              <option value="dark_vector" className="bg-slate-900">Carte Sombre 3D</option>
              <option value="voyager_vector" className="bg-slate-900">Carte Rues 3D</option>
              <option value="osm_raster" className="bg-slate-900">OpenStreetMap</option>
              <option value="satellite_raster" className="bg-slate-900">Satellite ESRI</option>
            </select>

            <button
              type="button"
              onClick={() => setViewDim((v) => (v === '2d' ? '3d' : '2d'))}
              className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-mono font-bold transition-all ${
                viewDim === '3d'
                  ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                  : 'bg-white/10 border-white/15 text-cyan-300'
              }`}
              title="Basculer entre carte 2D et vue 3D inclinée avec bâtiments OSM"
            >
              Vue {viewDim.toUpperCase()}
            </button>
          </div>
        </div>

        {/* Interactive Real Geographic Casablanca Map */}
        <div className="relative h-[530px] sm:h-[610px] lg:h-[660px] w-full">
          <Suspense
            fallback={
              <div className="h-full w-full flex items-center justify-center bg-[#070d1c] text-cyan-300 text-xs font-mono">
                Chargement de la carte géographique de Casablanca...
              </div>
            }
          >
            <CasablancaRealMap
              segments={segments}
              incidents={incidents}
              citizenReports={citizenReports}
              transit={transit}
              parkings={parkings}
              roadGraph={roadGraph}
              airQualityAqi={airQuality?.european_aqi}
              mode={heroMode}
              basemap={basemap}
              viewDimension={viewDim}
              heightClass="h-full rounded-none"
              onSelectEntity={setSelectedEntity}
            />
          </Suspense>

          {/* FLOATING HUD 1 — TOP LEFT: Traffic State */}
          <FloatingHudReveal delay={0.05} className="hidden md:block absolute top-4 left-4 z-20 w-64">
            <HudPanel
              title="État du Réseau"
              accent="cyan"
              rightSlot={<DataOriginBadge origin={isLiveFlow ? 'REAL' : 'HISTORICAL'} compact />}
            >
              <div className="flex items-end justify-between">
                <div>
                  <div className="text-3xl font-black font-mono text-slate-900 dark:text-white leading-none">
                    {avgSpeed || '--'} <span className="text-xs font-semibold text-cyan-500">km/h</span>
                  </div>
                  <div className="mt-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                    Congestion globale : <strong className="text-amber-500">{congestionPct}%</strong>
                  </div>
                </div>
                <Gauge className="h-6 w-6 text-cyan-400 opacity-80" />
              </div>
              <div className="mt-2.5 h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    congestionPct > 55 ? 'bg-rose-500' : congestionPct > 32 ? 'bg-amber-500' : 'bg-emerald-400'
                  }`}
                  style={{ width: `${Math.min(100, Math.max(8, congestionPct))}%` }}
                />
              </div>
            </HudPanel>
          </FloatingHudReveal>

          {/* FLOATING HUD 2 — TOP RIGHT: Weather, Air Quality & Incidents */}
          <FloatingHudReveal delay={0.12} className="hidden md:block absolute top-4 right-4 z-20 w-64">
            <HudPanel
              title="Atmosphère & Incidents"
              accent={totalAlerts > 4 ? 'rose' : 'emerald'}
              rightSlot={<DataOriginBadge origin="REAL" compact />}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
                  <CloudSun className="h-4 w-4 text-sky-400" />
                  {weather ? `${Math.round(weather.temperature_c)}°C` : '—°C'}
                </span>
                <span className="flex items-center gap-1 font-mono text-[11px] text-cyan-600 dark:text-cyan-300">
                  <Wind className="h-3.5 w-3.5" />
                  AQI {airQuality?.european_aqi ?? '—'}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 border border-rose-500/30 px-2 py-0.5 text-[10px] font-bold text-rose-500 dark:text-rose-300">
                  <AlertTriangle className="h-3 w-3" />
                  {totalAlerts}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('smartcity')}
                  className="text-[10px] font-bold text-sky-600 dark:text-cyan-400 hover:underline"
                >
                  Explorer Qualité Air & Risques →
                </button>
                {onOpenReportModal && (
                  <button
                    type="button"
                    onClick={onOpenReportModal}
                    className="rounded-lg bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-300 hover:bg-amber-500/25"
                  >
                    + Signaler
                  </button>
                )}
              </div>
            </HudPanel>
          </FloatingHudReveal>

          {/* FLOATING HUD 3 — BOTTOM LEFT: AI Forecast Pulse */}
          <FloatingHudReveal delay={0.18} className="hidden md:block absolute bottom-10 left-4 z-20 w-64">
            <HudPanel
              title="Prédiction IA (18h Pic)"
              accent="purple"
              rightSlot={<DataOriginBadge origin="PREDICTED" compact />}
            >
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-lg font-black font-mono text-violet-600 dark:text-violet-300">
                    {peakSpeed ? `${peakSpeed} km/h` : '21.6 km/h'}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    HistGradientBoosting · R² 86.97%
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('predictions')}
                  className="rounded-xl bg-violet-600 hover:bg-violet-500 text-white px-2.5 py-1.5 text-[10px] font-bold flex items-center gap-1 shadow"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>Studio IA</span>
                </button>
              </div>
            </HudPanel>
          </FloatingHudReveal>

          {/* FLOATING HUD 4 — BOTTOM RIGHT: Selected Corridor / Incident / Parking Inspector */}
          <FloatingHudReveal delay={0.22} className="absolute bottom-3 left-3 right-3 md:left-auto md:bottom-10 md:right-14 z-20 md:w-80">
            <HudPanel
              title={selectedEntity ? selectedEntity.title : focusSegment ? focusSegment.road_name : 'Inspecteur Urbain'}
              subtitle={
                selectedEntity?.subtitle ||
                (focusSegment ? 'Cliquez sur une rue, parking ou rond-point sur la carte' : 'Sélection interactive')
              }
              accent="blue"
            >
              {selectedEntity?.metrics ? (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-1.5 text-center">
                    {Object.entries(selectedEntity.metrics).map(([k, v]) => (
                      <div key={k} className="rounded-lg bg-slate-100/80 dark:bg-white/5 p-1.5">
                        <div className="text-[9px] uppercase text-slate-400">{k}</div>
                        <div className="text-[11px] font-black font-mono text-cyan-600 dark:text-cyan-300">{v}</div>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('digitaltwin')}
                      className="flex-1 rounded-xl bg-sky-600 hover:bg-sky-500 text-white py-1.5 text-[11px] font-bold flex items-center justify-center gap-1"
                    >
                      <Box className="h-3.5 w-3.5" />
                      <span>Carte 2D/3D Complète</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('simulator')}
                      className="flex-1 rounded-xl bg-amber-600 hover:bg-amber-500 text-white py-1.5 text-[11px] font-bold flex items-center justify-center gap-1"
                    >
                      <Sliders className="h-3.5 w-3.5" />
                      <span>Simuler</span>
                    </button>
                  </div>
                </div>
              ) : focusSegment ? (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-slate-100/80 dark:bg-white/5 p-1.5">
                      <div className="text-[9px] uppercase text-slate-400">Vitesse</div>
                      <div className="text-xs font-black font-mono text-cyan-600 dark:text-cyan-300">
                        {focusSegment.current_speed_kmh} km/h
                      </div>
                    </div>
                    <div className="rounded-lg bg-slate-100/80 dark:bg-white/5 p-1.5">
                      <div className="text-[9px] uppercase text-slate-400">Saturation</div>
                      <div className="text-xs font-black font-mono text-amber-500">
                        {Math.round(focusSegment.congestion_ratio * 100)}%
                      </div>
                    </div>
                    <div className="rounded-lg bg-slate-100/80 dark:bg-white/5 p-1.5">
                      <div className="text-[9px] uppercase text-slate-400">Niveau</div>
                      <div className="text-[11px] font-black text-emerald-500">{focusSegment.congestion_level}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('digitaltwin')}
                      className="flex-1 rounded-xl bg-sky-600 hover:bg-sky-500 text-white py-1.5 text-[11px] font-bold flex items-center justify-center gap-1"
                    >
                      <MapIcon className="h-3.5 w-3.5" />
                      <span>Carte 2D/3D Complète</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('simulator')}
                      className="flex-1 rounded-xl bg-amber-600 hover:bg-amber-500 text-white py-1.5 text-[11px] font-bold flex items-center justify-center gap-1"
                    >
                      <Sliders className="h-3.5 w-3.5" />
                      <span>Simuler Axe</span>
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-slate-400">Chargement de la géométrie routière OSM...</p>
              )}
            </HudPanel>
          </FloatingHudReveal>
        </div>
      </div>

      {/* VISUAL LAUNCHPAD STRIP */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {[
          {
            id: 'digitaltwin',
            label: 'Carte Interactive 2D/3D',
            sub: '9 couches · Bâtiments OSM',
            Icon: Box,
            color: 'from-cyan-500/20 to-blue-600/10 border-cyan-500/30 text-cyan-400'
          },
          {
            id: 'simulator',
            label: 'Simulateur Réseau',
            sub: '8 scénarios · Délestages',
            Icon: Sliders,
            color: 'from-amber-500/20 to-orange-600/10 border-amber-500/30 text-amber-400'
          },
          {
            id: 'heatmap',
            label: 'Heatmap 24h',
            sub: 'Densité & risques',
            Icon: Flame,
            color: 'from-rose-500/20 to-pink-600/10 border-rose-500/30 text-rose-400'
          },
          {
            id: 'predictions',
            label: 'IA & SHAP',
            sub: 'R² 86.97% · Timeline',
            Icon: BrainCircuit,
            color: 'from-violet-500/20 to-indigo-600/10 border-violet-500/30 text-violet-400'
          },
          {
            id: 'smartcity',
            label: 'Smart City',
            sub: 'Air · Parkings · PMR',
            Icon: Wind,
            color: 'from-emerald-500/20 to-teal-600/10 border-emerald-500/30 text-emerald-400'
          },
          {
            id: 'routes',
            label: 'Itinéraires',
            sub: 'OSRM · Tram · Éco',
            Icon: Navigation,
            color: 'from-sky-500/20 to-indigo-600/10 border-sky-500/30 text-sky-400'
          }
        ].map(({ id, label, sub, Icon, color }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`group rounded-2xl border bg-gradient-to-br ${color} bg-white dark:bg-[#0a1020] p-3 text-left transition-all hover:scale-[1.02] shadow-sm`}
          >
            <div className="flex items-center justify-between">
              <Icon className="h-4 w-4" />
              <span className="text-[10px] font-mono opacity-70 group-hover:translate-x-0.5 transition-transform">→</span>
            </div>
            <div className="mt-2 text-xs font-extrabold text-slate-900 dark:text-white">{label}</div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{sub}</div>
          </button>
        ))}
      </div>
    </div>
  );
};
