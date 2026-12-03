import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CloudRain,
  FastForward,
  FlaskConical,
  Pause,
  Play,
  RotateCcw,
  Route,
  Sliders,
  Zap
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
  CartesianGrid
} from 'recharts';
import type { RoadGraphResponse, TrafficFlowResponse, TrafficSegment } from '../types';
import type { RealBasemapId } from '../components/CasablancaRealMap';
import { DataOriginBadge, HudPanel } from '../components/ui';
import { api } from '../services/api';

const CasablancaRealMap = lazy(() =>
  import('../components/CasablancaRealMap').then((m) => ({ default: m.CasablancaRealMap }))
);

interface TrafficSimulatorPageProps {
  flow: TrafficFlowResponse | null;
}

type WeatherCond = 'clear' | 'rain' | 'heavy_rain' | 'fog';

interface ScenarioPreset {
  id: string;
  label: string;
  volumePct: number;
  capacityPct: number;
  speedLimitFactor: number;
  weather: WeatherCond;
  simulateAccident: boolean;
  closeRoad: boolean;
  hour: number;
  durationMin: number;
}

const SCENARIO_PRESETS: ScenarioPreset[] = [
  { id: 'normal', label: 'Trafic Normal', volumePct: 100, capacityPct: 100, speedLimitFactor: 100, weather: 'clear', simulateAccident: false, closeRoad: false, hour: 11, durationMin: 60 },
  { id: 'rush_hour', label: 'Heure de Pointe', volumePct: 155, capacityPct: 95, speedLimitFactor: 95, weather: 'clear', simulateAccident: false, closeRoad: false, hour: 18, durationMin: 90 },
  { id: 'heavy_rain', label: 'Pluie Forte', volumePct: 120, capacityPct: 72, speedLimitFactor: 75, weather: 'heavy_rain', simulateAccident: false, closeRoad: false, hour: 17, durationMin: 90 },
  { id: 'accident', label: 'Accident Majeur', volumePct: 125, capacityPct: 65, speedLimitFactor: 90, weather: 'clear', simulateAccident: true, closeRoad: false, hour: 9, durationMin: 60 },
  { id: 'road_closure', label: 'Fermeture Artère', volumePct: 115, capacityPct: 85, speedLimitFactor: 95, weather: 'clear', simulateAccident: false, closeRoad: true, hour: 13, durationMin: 120 },
  { id: 'major_event', label: 'Événement Majeur', volumePct: 175, capacityPct: 85, speedLimitFactor: 90, weather: 'clear', simulateAccident: false, closeRoad: false, hour: 20, durationMin: 120 },
  { id: 'high_demand', label: 'Hausse Demande +65%', volumePct: 165, capacityPct: 100, speedLimitFactor: 100, weather: 'clear', simulateAccident: false, closeRoad: false, hour: 18, durationMin: 60 },
  { id: 'transit_disruption', label: 'Panne Tram/Bus', volumePct: 148, capacityPct: 90, speedLimitFactor: 95, weather: 'rain', simulateAccident: false, closeRoad: false, hour: 8, durationMin: 90 }
];

const WEATHER_MULTIPLIER: Record<WeatherCond, number> = {
  clear: 1.0,
  rain: 0.86,
  heavy_rain: 0.72,
  fog: 0.78
};

// Modèle BPR (Bureau of Public Roads) transparent appliqué aux segments OSM
function computeSimulatedNetwork(
  baseSegments: TrafficSegment[],
  params: {
    volumePct: number;
    capacityPct: number;
    speedLimitFactor: number;
    weather: WeatherCond;
    targetRoadName: string;
    simulateAccident: boolean;
    closeRoad: boolean;
    hour: number;
    timeProgressRatio: number; // 0..1 le long de la simulation
  }
) {
  if (!baseSegments.length) {
    return { segments: [], detours: [] as [number, number][][], affectedCount: 0, avgSpeed: 0, avgCongestion: 0 };
  }

  const peakWave = 0.85 + Math.sin((Math.PI * params.timeProgressRatio) * 0.9) * 0.25;
  const hourFactor = params.hour >= 7 && params.hour <= 9 || (params.hour >= 17 && params.hour <= 19) ? 1.18 : 1.0;
  const effectiveDemand = (params.volumePct / 100) * peakWave * hourFactor;
  const effectiveCap = Math.max(0.25, (params.capacityPct / 100) * WEATHER_MULTIPLIER[params.weather]);
  const vcGlobal = effectiveDemand / effectiveCap;

  const targetSeg = baseSegments.find((s) => s.road_name === params.targetRoadName) || baseSegments[0];
  const targetCoord = targetSeg.coordinates?.[0];

  const simulated: TrafficSegment[] = [];
  const detours: [number, number][][] = [];
  let affectedCount = 0;

  baseSegments.forEach((seg) => {
    const isTarget = seg.road_name === targetSeg.road_name;
    let localVc = vcGlobal * (0.6 + seg.congestion_ratio * 0.7);
    let closure = seg.road_closure;

    // Propagation spatiale sur les axes voisins en cas d'accident ou fermeture
    let distDeg = 99;
    if (targetCoord && seg.coordinates?.[0]) {
      distDeg = Math.hypot(seg.coordinates[0][0] - targetCoord[0], seg.coordinates[0][1] - targetCoord[1]);
    }
    const isNeighbor = !isTarget && distDeg < 0.032;

    if (isTarget && params.closeRoad) {
      closure = true;
      localVc = 3.2;
      affectedCount++;
    } else if (isTarget && params.simulateAccident) {
      localVc *= 1.85;
      affectedCount++;
    } else if (isNeighbor && (params.closeRoad || params.simulateAccident)) {
      // Débordement (spillover) sur les corridors adjacents
      localVc *= params.closeRoad ? 1.48 : 1.28;
      affectedCount++;
      if (detours.length < 3 && seg.coordinates?.length >= 2) {
        detours.push(seg.coordinates);
      }
    }

    const bprFactor = 1 + 0.45 * Math.pow(localVc, 2.2);
    const maxAllowedSpeed = seg.free_flow_speed_kmh * (params.speedLimitFactor / 100) * WEATHER_MULTIPLIER[params.weather];
    const simSpeed = closure ? 0 : Math.max(6, Math.round((maxAllowedSpeed / bprFactor) * 10) / 10);
    const simRatio = closure ? 0.98 : Math.min(0.95, Math.max(0.05, 1 - simSpeed / Math.max(10, seg.free_flow_speed_kmh)));
    const level: TrafficSegment['congestion_level'] =
      closure || simRatio >= 0.6 ? 'CRITICAL' : simRatio >= 0.4 ? 'HEAVY' : simRatio >= 0.22 ? 'MODERATE' : 'FLUID';

    simulated.push({
      ...seg,
      current_speed_kmh: simSpeed,
      congestion_ratio: Number(simRatio.toFixed(2)),
      congestion_level: level,
      road_closure: closure,
      source_type: 'SIMULATED'
    });
  });

  const avgSpeed = Math.round((simulated.reduce((acc, s) => acc + s.current_speed_kmh, 0) / simulated.length) * 10) / 10;
  const avgCongestion = Math.round((simulated.reduce((acc, s) => acc + s.congestion_ratio, 0) / simulated.length) * 100);

  return { segments: simulated, detours, affectedCount, avgSpeed, avgCongestion };
}

export const TrafficSimulatorPage: React.FC<TrafficSimulatorPageProps> = ({ flow }) => {
  const baseSegments = flow?.segments || [];

  const [scenarioId, setScenarioId] = useState('rush_hour');
  const [volumePct, setVolumePct] = useState(145);
  const [capacityPct, setCapacityPct] = useState(95);
  const [speedLimitFactor, setSpeedLimitFactor] = useState(95);
  const [weather, setWeather] = useState<WeatherCond>('clear');
  const [targetRoadName, setTargetRoadName] = useState('Boulevard Zerktouni');
  const [simulateAccident, setSimulateAccident] = useState(false);
  const [closeRoad, setCloseRoad] = useState(false);
  const [hour, setHour] = useState(18);
  const [durationMin, setDurationMin] = useState(90);

  const [isPlaying, setIsPlaying] = useState(true);
  const [simSpeed, setSimSpeed] = useState<1 | 2 | 4>(1);
  const [elapsedMin, setElapsedMin] = useState(18);
  const [viewDim, setViewDim] = useState<'2d' | '3d'>('2d');
  const [basemap, setBasemap] = useState<RealBasemapId>('satellite');
  const [roadGraph, setRoadGraph] = useState<RoadGraphResponse | null>(null);
  const [backendWhatIfSummary, setBackendWhatIfSummary] = useState<string | null>(null);

  useEffect(() => {
    api.getRoadGraph(350).then(setRoadGraph).catch(() => {});
  }, []);

  useEffect(() => {
    if (baseSegments.length > 0 && !baseSegments.some((s) => s.road_name === targetRoadName)) {
      setTargetRoadName(baseSegments[0].road_name);
    }
  }, [baseSegments]);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => {
      setElapsedMin((prev) => (prev + simSpeed > durationMin ? 0 : prev + simSpeed));
    }, 650);
    return () => clearInterval(timer);
  }, [isPlaying, simSpeed, durationMin]);

  // Synchronise avec /api/traffic/simulate-what-if quand une artère est fermée
  useEffect(() => {
    if (!closeRoad && !simulateAccident) {
      setBackendWhatIfSummary(null);
      return;
    }
    const shortName = targetRoadName.split(' (')[0];
    api
      .simulateWhatIf([shortName], hour, Math.max(0, volumePct - 100))
      .then((res) => setBackendWhatIfSummary(res.summary))
      .catch(() => setBackendWhatIfSummary(null));
  }, [closeRoad, simulateAccident, targetRoadName, hour, volumePct]);

  const applyPreset = (p: ScenarioPreset) => {
    setScenarioId(p.id);
    setVolumePct(p.volumePct);
    setCapacityPct(p.capacityPct);
    setSpeedLimitFactor(p.speedLimitFactor);
    setWeather(p.weather);
    setSimulateAccident(p.simulateAccident);
    setCloseRoad(p.closeRoad);
    setHour(p.hour);
    setDurationMin(p.durationMin);
    setElapsedMin(Math.round(p.durationMin * 0.25));
  };

  const timeRatio = durationMin > 0 ? elapsedMin / durationMin : 0.2;

  const simResult = useMemo(
    () =>
      computeSimulatedNetwork(baseSegments, {
        volumePct,
        capacityPct,
        speedLimitFactor,
        weather,
        targetRoadName,
        simulateAccident,
        closeRoad,
        hour,
        timeProgressRatio: timeRatio
      }),
    [baseSegments, volumePct, capacityPct, speedLimitFactor, weather, targetRoadName, simulateAccident, closeRoad, hour, timeRatio]
  );

  const baselineSpeed = flow?.average_speed_kmh ? Math.round(flow.average_speed_kmh * 10) / 10 : 0;
  const baselineCongestion = flow?.overall_congestion_ratio ? Math.round(flow.overall_congestion_ratio * 100) : 0;

  // Courbe d'évolution temporelle sur la durée de simulation
  const timelineSeries = useMemo(() => {
    const steps = 8;
    const arr = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const snap = computeSimulatedNetwork(baseSegments, {
        volumePct,
        capacityPct,
        speedLimitFactor,
        weather,
        targetRoadName,
        simulateAccident,
        closeRoad,
        hour,
        timeProgressRatio: t
      });
      arr.push({
        minute: `+${Math.round(t * durationMin)}m`,
        simulatedSpeed: snap.avgSpeed,
        baselineSpeed: baselineSpeed,
        simulatedCongestion: snap.avgCongestion
      });
    }
    return arr;
  }, [baseSegments, volumePct, capacityPct, speedLimitFactor, weather, targetRoadName, simulateAccident, closeRoad, hour, durationMin, baselineSpeed]);

  const comparisonBars = [
    { metric: 'Vitesse (km/h)', Avant: baselineSpeed, Simule: simResult.avgSpeed },
    { metric: 'Congestion (%)', Avant: baselineCongestion, Simule: simResult.avgCongestion }
  ];

  return (
    <div className="space-y-4 pb-24 md:pb-6">
      {/* Header + Data Origin Disclaimer */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-white dark:bg-[#070d1c]/95 px-4 py-3.5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-400">
            <FlaskConical className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                Studio de Simulation Trafic Casablanca
              </h1>
              <DataOriginBadge origin="SIMULATED" label="Moteur Réseau BPR + Graphe OSM" />
              <DataOriginBadge origin={flow?.source_type === 'LIVE' ? 'REAL' : 'HISTORICAL'} label="Référence" compact />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Modèle d'élasticité flux-capacité BPR & propagation sur corridors adjacents — distingué des mesures réelles.
            </p>
          </div>
        </div>

        {/* Playback Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 px-3 py-1.5 text-xs font-extrabold shadow"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{isPlaying ? 'Pause' : 'Reprendre'}</span>
          </button>
          <button
            type="button"
            onClick={() => setSimSpeed((s) => (s === 1 ? 2 : s === 2 ? 4 : 1))}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 px-2.5 py-1.5 text-xs font-mono font-bold text-slate-700 dark:text-cyan-300"
          >
            <FastForward className="h-3.5 w-3.5" />
            <span>{simSpeed}x</span>
          </button>
          <button
            type="button"
            onClick={() => applyPreset(SCENARIO_PRESETS[0])}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 px-2.5 py-1.5 text-xs font-bold text-slate-600 dark:text-slate-300"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* 8 Predefined Scenarios Strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {SCENARIO_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => applyPreset(p)}
            className={`whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-bold border transition-all ${
              scenarioId === p.id
                ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-[0_0_14px_rgba(245,158,11,0.35)]'
                : 'bg-white dark:bg-[#0a1020] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-amber-400/50'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Main Workspace: 3D Visual Viewport + Control Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left/Center 3D Simulation Canvas + Timeline */}
        <div className="lg:col-span-8 space-y-3">
          <div className="relative rounded-3xl overflow-hidden border border-amber-500/25 bg-[#050914] shadow-2xl h-[340px] sm:h-[480px] lg:h-[520px]">
            <Suspense
              fallback={
                <div className="h-full w-full flex items-center justify-center text-amber-300 text-xs font-mono">
                  Initialisation de la carte de simulation géographique...
                </div>
              }
            >
              <CasablancaRealMap
                segments={simResult.segments}
                roadGraph={roadGraph}
                detourPolylines={simResult.detours}
                mode="congestion"
                basemap={basemap}
                viewDimension={viewDim}
                isPlaying={isPlaying}
                speedMultiplier={simSpeed}
                layerToggles={{ showTrafficFlow: true, showVehicles: true, showRoundabouts: true, showOsmGraph: true }}
                heightClass="h-full rounded-none"
              />
            </Suspense>

            <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
              <select
                value={basemap}
                onChange={(e) => setBasemap(e.target.value as RealBasemapId)}
                aria-label="Fond de carte Simulateur"
                className="rounded-xl border border-amber-400/40 bg-[#050914]/90 px-2 py-1 text-[11px] font-bold text-slate-100"
              >
                <option value="satellite">Satellite Hybride</option>
                <option value="classic">Plan Classique</option>
                <option value="dark">Dark Map</option>
                <option value="terrain">Terrain</option>
              </select>
              <button
                type="button"
                onClick={() => setViewDim((v) => (v === '2d' ? '3d' : '2d'))}
                className="rounded-xl border border-amber-400/40 bg-[#050914]/90 px-2.5 py-1 text-[11px] font-mono font-bold text-amber-300"
              >
                Vue {viewDim.toUpperCase()}
              </button>
            </div>

            {/* Floating Live Simulation Comparison Overlay */}
            <div className="absolute top-3 left-3 right-3 flex flex-wrap justify-between gap-2 pointer-events-none">
              <div className="pointer-events-auto rounded-xl border border-amber-400/35 bg-[#050914]/88 backdrop-blur-xl px-3 py-2 text-xs">
                <div className="text-[10px] font-bold uppercase text-amber-300">Impact Simulé vs Référence</div>
                <div className="mt-1 flex items-center gap-4 font-mono">
                  <span className="text-white">
                    <strong>{simResult.avgSpeed}</strong> km/h{' '}
                    <span className="text-[10px] text-slate-400">(avant {baselineSpeed})</span>
                  </span>
                  <span className="text-amber-400">
                    <strong>{simResult.avgCongestion}%</strong> sat.{' '}
                    <span className="text-[10px] text-slate-400">(avant {baselineCongestion}%)</span>
                  </span>
                  {simResult.detours.length > 0 && (
                    <span className="inline-flex items-center gap-1 text-cyan-300 text-[11px]">
                      <Route className="h-3.5 w-3.5" />
                      {simResult.detours.length} délestages
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Bottom Timeline Scrubber */}
            <div className="absolute bottom-3 left-3 right-3 rounded-xl border border-white/15 bg-[#050914]/90 backdrop-blur-xl px-4 py-2.5">
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-300 mb-1">
                <span>Chronologie simulation : t = +{elapsedMin} min / {durationMin} min</span>
                <span className="text-amber-300 font-bold">{simResult.affectedCount} axes perturbés</span>
              </div>
              <input
                type="range"
                min={0}
                max={durationMin}
                value={elapsedMin}
                onChange={(e) => setElapsedMin(Number(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </div>
          </div>

          {backendWhatIfSummary && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-800 dark:text-amber-200">
              <strong>Analyse Backend What-If :</strong> {backendWhatIfSummary}
            </div>
          )}

          {/* Before / After & Evolution Charts */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <HudPanel title="Évolution Temporelle Simulée" accent="amber">
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={timelineSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                    <XAxis dataKey="minute" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Area type="monotone" dataKey="simulatedSpeed" name="Vitesse Simulée (km/h)" stroke="#f59e0b" fill="#f59e0b" fillOpacity={0.2} />
                    <Area type="monotone" dataKey="baselineSpeed" name="Référence (km/h)" stroke="#06b6d4" fill="#06b6d4" fillOpacity={0.08} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </HudPanel>

            <HudPanel title="Comparaison Avant / Après" accent="cyan">
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={comparisonBars}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                    <XAxis dataKey="metric" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Bar dataKey="Avant" fill="#06b6d4" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Simule" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </HudPanel>
          </div>
        </div>

        {/* Right Sliders & Visual Switches Control Panel */}
        <div className="lg:col-span-4 space-y-3">
          <HudPanel
            title="Paramètres Dynamiques"
            subtitle="Ajustez en temps réel le comportement du réseau"
            accent="amber"
            rightSlot={<Sliders className="h-4 w-4 text-amber-400" />}
          >
            <div className="space-y-3.5 text-xs">
              <div>
                <div className="flex justify-between font-bold mb-1">
                  <span>Volume de véhicules</span>
                  <span className="font-mono text-amber-500">{volumePct}%</span>
                </div>
                <input type="range" min={50} max={200} value={volumePct} onChange={(e) => setVolumePct(Number(e.target.value))} className="w-full accent-amber-500" />
              </div>

              <div>
                <div className="flex justify-between font-bold mb-1">
                  <span>Capacité routière disponible</span>
                  <span className="font-mono text-cyan-500">{capacityPct}%</span>
                </div>
                <input type="range" min={35} max={120} value={capacityPct} onChange={(e) => setCapacityPct(Number(e.target.value))} className="w-full accent-cyan-500" />
              </div>

              <div>
                <div className="flex justify-between font-bold mb-1">
                  <span>Vitesse autorisée / fluide</span>
                  <span className="font-mono text-emerald-500">{speedLimitFactor}%</span>
                </div>
                <input type="range" min={50} max={120} value={speedLimitFactor} onChange={(e) => setSpeedLimitFactor(Number(e.target.value))} className="w-full accent-emerald-500" />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="flex justify-between font-bold mb-1">
                    <span>Heure</span>
                    <span className="font-mono">{hour}h</span>
                  </div>
                  <input type="range" min={0} max={23} value={hour} onChange={(e) => setHour(Number(e.target.value))} className="w-full accent-violet-500" />
                </div>
                <div>
                  <div className="flex justify-between font-bold mb-1">
                    <span>Durée</span>
                    <span className="font-mono">{durationMin}m</span>
                  </div>
                  <input type="range" min={15} max={180} step={15} value={durationMin} onChange={(e) => setDurationMin(Number(e.target.value))} className="w-full accent-sky-500" />
                </div>
              </div>

              {/* Weather Switches */}
              <div>
                <div className="flex items-center gap-1.5 font-bold mb-1.5">
                  <CloudRain className="h-3.5 w-3.5 text-sky-400" />
                  <span>Conditions Météo</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'clear', label: 'Clair (100%)' },
                      { id: 'rain', label: 'Pluie (-14%)' },
                      { id: 'heavy_rain', label: 'Orage (-28%)' },
                      { id: 'fog', label: 'Brouillard (-22%)' }
                    ] as { id: WeatherCond; label: string }[]
                  ).map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setWeather(w.id)}
                      className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold transition-all ${
                        weather === w.id
                          ? 'bg-sky-500/20 border-sky-400 text-sky-600 dark:text-cyan-300'
                          : 'border-slate-200 dark:border-slate-800 text-slate-500'
                      }`}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Incident & Road Closure Controls */}
              <div className="pt-2 border-t border-slate-200/70 dark:border-white/10 space-y-2.5">
                <label className="block font-bold text-[11px]">Artère ciblée (Accident / Fermeture)</label>
                <select
                  value={targetRoadName}
                  onChange={(e) => setTargetRoadName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  {baseSegments.map((s) => (
                    <option key={s.segment_id} value={s.road_name}>
                      {s.road_name}
                    </option>
                  ))}
                </select>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSimulateAccident((v) => !v)}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold transition-all ${
                      simulateAccident
                        ? 'bg-orange-500/20 border-orange-500 text-orange-500'
                        : 'border-slate-200 dark:border-slate-800 text-slate-500'
                    }`}
                  >
                    <AlertTriangle className="h-3.5 w-3.5" />
                    <span>Accident</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCloseRoad((v) => !v)}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold transition-all ${
                      closeRoad
                        ? 'bg-rose-500/20 border-rose-500 text-rose-500'
                        : 'border-slate-200 dark:border-slate-800 text-slate-500'
                    }`}
                  >
                    <Zap className="h-3.5 w-3.5" />
                    <span>Fermer Axe</span>
                  </button>
                </div>
              </div>
            </div>
          </HudPanel>
        </div>
      </div>
    </div>
  );
};
