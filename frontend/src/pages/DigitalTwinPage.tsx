import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Box,
  BrainCircuit,
  Camera,
  Flame,
  Gauge,
  Layers,
  ParkingSquare,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Sliders,
  TrainFront,
  Wind,
  X
} from 'lucide-react';
import { api } from '../services/api';
import {
  AirQualityResponse,
  CitizenReportItem,
  IncidentItem,
  ParkingItem,
  RoadRiskSegment,
  TrafficFlowResponse,
  TransitNetwork
} from '../types';
import { DataOriginBadge, HudPanel } from '../components/ui';
import {
  projectToScene,
  type TwinCameraTarget,
  type TwinSelectionEvent,
  type TwinVisualMode
} from '../config/twinProjection';

const CityDigitalTwin3D = lazy(() =>
  import('../components/CityDigitalTwin3D').then((m) => ({ default: m.CityDigitalTwin3D }))
);

interface DigitalTwinPageProps {
  flow: TrafficFlowResponse | null;
  incidents: IncidentItem[];
  citizenReports: CitizenReportItem[];
  transit: TransitNetwork | null;
  setActiveTab: (tab: string) => void;
}

const MODE_DEFINITIONS: {
  id: TwinVisualMode;
  label: string;
  origin: 'REAL' | 'PREDICTED' | 'HISTORICAL' | 'SIMULATED';
  Icon: React.FC<{ className?: string }>;
  legend: { color: string; text: string }[];
}[] = [
  {
    id: 'live_traffic',
    label: 'Trafic Live',
    origin: 'HISTORICAL',
    Icon: Activity,
    legend: [
      { color: 'bg-emerald-400', text: 'Fluide' },
      { color: 'bg-sky-400', text: 'Modéré' },
      { color: 'bg-orange-400', text: 'Dense' },
      { color: 'bg-rose-500', text: 'Critique / Fermé' }
    ]
  },
  {
    id: 'traffic_density',
    label: 'Densité',
    origin: 'HISTORICAL',
    Icon: Layers,
    legend: [
      { color: 'bg-emerald-400', text: 'Faible densité' },
      { color: 'bg-amber-400', text: 'Flux soutenu' },
      { color: 'bg-rose-500', text: 'Saturation (>55%)' }
    ]
  },
  {
    id: 'average_speed',
    label: 'Vitesse',
    origin: 'HISTORICAL',
    Icon: Gauge,
    legend: [
      { color: 'bg-cyan-400', text: '≥ 48 km/h' },
      { color: 'bg-blue-500', text: '32–47 km/h' },
      { color: 'bg-amber-400', text: '20–31 km/h' },
      { color: 'bg-rose-500', text: '< 20 km/h' }
    ]
  },
  {
    id: 'congestion',
    label: 'Congestion',
    origin: 'HISTORICAL',
    Icon: Flame,
    legend: [
      { color: 'bg-emerald-400', text: '< 18% retard' },
      { color: 'bg-amber-400', text: '18–35%' },
      { color: 'bg-orange-500', text: '35–55%' },
      { color: 'bg-rose-500', text: '> 55%' }
    ]
  },
  {
    id: 'accident_risk',
    label: 'Risque Accident',
    origin: 'PREDICTED',
    Icon: ShieldAlert,
    legend: [
      { color: 'bg-emerald-400', text: 'Faible (<35)' },
      { color: 'bg-orange-400', text: 'Modéré (35–59)' },
      { color: 'bg-rose-500', text: 'Élevé (≥60)' }
    ]
  },
  {
    id: 'air_quality',
    label: 'Qualité Air',
    origin: 'REAL',
    Icon: Wind,
    legend: [
      { color: 'bg-cyan-400', text: 'Bon / Correct' },
      { color: 'bg-amber-400', text: 'Modéré / Trafic' },
      { color: 'bg-rose-500', text: 'Élevé (>60 AQI)' }
    ]
  },
  {
    id: 'public_transport',
    label: 'Transport Public',
    origin: 'SIMULATED',
    Icon: TrainFront,
    legend: [
      { color: 'bg-rose-500', text: 'Tramway T1–T4' },
      { color: 'bg-indigo-400', text: 'Busway BW1–BW2' },
      { color: 'bg-slate-600', text: 'Voirie contexte' }
    ]
  },
  {
    id: 'parking',
    label: 'Parkings OSM',
    origin: 'REAL',
    Icon: ParkingSquare,
    legend: [
      { color: 'bg-emerald-400', text: 'Capacité OSM connue' },
      { color: 'bg-sky-400', text: 'Capacité OSM N/C' }
    ]
  },
  {
    id: 'predicted_traffic',
    label: 'Trafic Prédit IA',
    origin: 'PREDICTED',
    Icon: BrainCircuit,
    legend: [
      { color: 'bg-sky-400', text: 'Fluide prévu' },
      { color: 'bg-indigo-400', text: 'Modéré prévu' },
      { color: 'bg-purple-500', text: 'Dense prévu' },
      { color: 'bg-fuchsia-400', text: 'Critique prévu' }
    ]
  }
];

const CAMERA_PRESETS = [
  { id: 'all', label: 'Grand Casablanca', lat: 33.5731, lon: -7.5898, distance: 108 },
  { id: 'center', label: 'Centre / Port', lat: 33.595, lon: -7.614, distance: 42 },
  { id: 'maarif', label: 'Maârif / Twin', lat: 33.585, lon: -7.633, distance: 38 },
  { id: 'anfa', label: 'Anfa Corniche', lat: 33.598, lon: -7.668, distance: 46 },
  { id: 'maarouf', label: 'Sidi Maarouf', lat: 33.532, lon: -7.648, distance: 48 },
  { id: 'ainsebaa', label: 'Aïn Sebaâ', lat: 33.611, lon: -7.535, distance: 46 }
];

export const DigitalTwinPage: React.FC<DigitalTwinPageProps> = ({
  flow,
  incidents,
  citizenReports,
  transit,
  setActiveTab
}) => {
  const [mode, setMode] = useState<TwinVisualMode>('live_traffic');
  const [viewDim, setViewDim] = useState<'3d' | '2d'>('3d');
  const [isPlaying, setIsPlaying] = useState(true);
  const [autoRotate, setAutoRotate] = useState(false);
  const [activePresetId, setActivePresetId] = useState('all');
  const [resetSignal, setResetSignal] = useState(0);
  const [selectedEntity, setSelectedEntity] = useState<TwinSelectionEvent | null>(null);

  const [parkings, setParkings] = useState<ParkingItem[]>([]);
  const [roadRisks, setRoadRisks] = useState<RoadRiskSegment[]>([]);
  const [airQuality, setAirQuality] = useState<AirQualityResponse | null>(null);

  useEffect(() => {
    api.getParkings().then((r) => setParkings(r.parkings || [])).catch(() => {});
    api.getAccidentRisk().then((r) => setRoadRisks(r.segments_risk || [])).catch(() => {});
    api.getAirQuality().then(setAirQuality).catch(() => {});
  }, []);

  const currentModeMeta = MODE_DEFINITIONS.find((m) => m.id === mode) || MODE_DEFINITIONS[0];

  const cameraPreset: TwinCameraTarget | null = useMemo(() => {
    const p = CAMERA_PRESETS.find((x) => x.id === activePresetId);
    if (!p || p.id === 'all') return null;
    const [x, z] = projectToScene(p.lat, p.lon);
    return { x, z, distance: p.distance, label: p.label };
  }, [activePresetId]);

  const effectiveOrigin =
    mode === 'live_traffic' && flow?.source_type === 'LIVE' ? 'REAL' : currentModeMeta.origin;

  return (
    <div className="space-y-3 pb-24 md:pb-4">
      {/* Compact Command Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-cyan-500/25 bg-white dark:bg-[#070d1c]/95 px-4 py-3 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-cyan-500 to-blue-600 text-white shadow-[0_0_16px_rgba(0,240,255,0.3)]">
            <Box className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                Jumeau Numérique 3D — Casablanca
              </h1>
              <DataOriginBadge origin={effectiveOrigin} label={currentModeMeta.label} />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Géométrie OSM réelle • Véhicules animés sur corridors • Clic pour inspecter un axe ou carrefour
            </p>
          </div>
        </div>

        {/* Camera & Playback Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setViewDim((v) => (v === '3d' ? '2d' : '3d'))}
            className="rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-mono font-bold text-cyan-600 dark:text-cyan-300"
          >
            Vue {viewDim.toUpperCase()}
          </button>
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 px-2.5 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5 text-amber-400" /> : <Play className="h-3.5 w-3.5 text-emerald-400" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>
          <button
            type="button"
            onClick={() => setAutoRotate((r) => !r)}
            className={`rounded-xl border px-2.5 py-1.5 text-xs font-bold ${
              autoRotate
                ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-500 dark:text-cyan-300'
                : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-slate-500'
            }`}
          >
            Orbite
          </button>
          <button
            type="button"
            onClick={() => {
              setActivePresetId('all');
              setSelectedEntity(null);
              setResetSignal((n) => n + 1);
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 px-2.5 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* 9-Mode Visual Layer Switcher */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {MODE_DEFINITIONS.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setMode(id)}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-bold transition-all ${
              mode === id
                ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-[0_0_16px_rgba(0,240,255,0.28)]'
                : 'bg-white dark:bg-[#0a1020] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-cyan-400/50'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* FULL-SCREEN 3D STAGE */}
      <div className="relative rounded-3xl overflow-hidden border border-cyan-500/25 bg-[#050914] shadow-2xl h-[calc(100vh-250px)] min-h-[500px]">
        <Suspense
          fallback={
            <div className="h-full w-full flex items-center justify-center text-cyan-300 text-xs font-mono">
              Chargement moteur 3D WebGL Casablanca...
            </div>
          }
        >
          <CityDigitalTwin3D
            segments={flow?.segments || []}
            incidents={incidents}
            citizenReports={citizenReports}
            transit={transit}
            parkings={parkings}
            roadRisks={roadRisks}
            airQualityAqi={airQuality?.european_aqi}
            mode={mode}
            viewDimension={viewDim}
            cameraPreset={cameraPreset}
            resetSignal={resetSignal}
            isPlaying={isPlaying}
            autoRotate={autoRotate}
            heightClass="h-full rounded-none"
            onSelectEntity={setSelectedEntity}
          />
        </Suspense>

        {/* Camera Focus Zones Bar (Top Left) */}
        <div className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-1 max-w-[75%]">
          <span className="inline-flex items-center gap-1 rounded-lg bg-[#050914]/85 border border-white/10 px-2 py-1 text-[10px] font-bold text-cyan-300">
            <Camera className="h-3 w-3" />
            Focus :
          </span>
          {CAMERA_PRESETS.map((z) => (
            <button
              key={z.id}
              type="button"
              onClick={() => setActivePresetId(z.id)}
              className={`rounded-lg px-2 py-1 text-[10px] font-bold backdrop-blur-md transition-all ${
                activePresetId === z.id
                  ? 'bg-cyan-500 text-slate-950'
                  : 'bg-[#050914]/80 text-slate-300 border border-white/10 hover:bg-white/15'
              }`}
            >
              {z.label}
            </button>
          ))}
        </div>

        {/* Dynamic Legend Overlay (Bottom Left) */}
        <div className="absolute bottom-3 left-3 z-20 rounded-xl border border-white/15 bg-[#050914]/85 backdrop-blur-xl px-3 py-2 text-[11px] text-slate-200">
          <div className="font-extrabold text-[10px] uppercase tracking-wider text-cyan-300 mb-1.5">
            Légende · {currentModeMeta.label}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {currentModeMeta.legend.map((item) => (
              <span key={item.text} className="inline-flex items-center gap-1.5">
                <span className={`h-2.5 w-2.5 rounded-full ${item.color}`} />
                <span className="text-[10px]">{item.text}</span>
              </span>
            ))}
          </div>
        </div>

        {/* Selected Entity HUD Inspector (Bottom Right / Top Right on Desktop) */}
        {selectedEntity && (
          <div className="absolute bottom-3 right-3 sm:top-3 sm:bottom-auto z-20 w-72 sm:w-80">
            <HudPanel
              title={selectedEntity.title}
              subtitle={selectedEntity.subtitle}
              accent={selectedEntity.type === 'incident' ? 'rose' : 'cyan'}
              rightSlot={
                <button
                  type="button"
                  onClick={() => setSelectedEntity(null)}
                  className="text-slate-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              }
            >
              <div className="space-y-2.5 text-xs">
                {selectedEntity.metrics && (
                  <div className="grid grid-cols-2 gap-1.5">
                    {Object.entries(selectedEntity.metrics).map(([k, v]) => (
                      <div key={k} className="rounded-lg bg-slate-100/80 dark:bg-white/5 px-2.5 py-1.5">
                        <div className="text-[9px] uppercase text-slate-400">{k}</div>
                        <div className="font-mono font-bold text-slate-900 dark:text-white">{v}</div>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('simulator')}
                    className="flex-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white py-1.5 text-[11px] font-bold flex items-center justify-center gap-1"
                  >
                    <Sliders className="h-3.5 w-3.5" />
                    <span>Simuler</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('predictions')}
                    className="flex-1 rounded-lg bg-violet-600 hover:bg-violet-500 text-white py-1.5 text-[11px] font-bold flex items-center justify-center gap-1"
                  >
                    <BrainCircuit className="h-3.5 w-3.5" />
                    <span>SHAP IA</span>
                  </button>
                </div>
              </div>
            </HudPanel>
          </div>
        )}
      </div>
    </div>
  );
};
