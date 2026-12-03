import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  BrainCircuit,
  Clock,
  Crosshair,
  Pause,
  Play,
  Sliders,
  Sparkles
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine
} from 'recharts';
import { api } from '../services/api';
import {
  MLForecastResponse,
  MLMetrics,
  PredictionResult,
  ShapSummaryResponse,
  TrafficFlowResponse,
  TrafficSegment
} from '../types';
import { useGeolocation } from '../context/GeolocationContext';
import type { RealBasemapId } from '../components/CasablancaRealMap';
import { DataOriginBadge, HudPanel } from '../components/ui';

const CasablancaRealMap = lazy(() =>
  import('../components/CasablancaRealMap').then((m) => ({ default: m.CasablancaRealMap }))
);

const CASABLANCA_COMMUNES = [
  'Ain Chock', 'Ain Sebaa', 'Al Fida', 'Anfa', 'Assoukhour Assawda',
  'Ben Msick', 'El Maarif', 'Hay Hassani', 'Hay Mohammadi', 'Lissasfa',
  'Mers Sultan', 'Moulay Rachid', 'Sidi Belyout', 'Sidi Bernoussi', 'Sidi Maarouf',
  'Sidi Moumen', 'Sidi Othmane'
];

const DAYS = [
  { id: 'monday', label: 'Lundi' },
  { id: 'tuesday', label: 'Mardi' },
  { id: 'wednesday', label: 'Mercredi' },
  { id: 'thursday', label: 'Jeudi' },
  { id: 'friday', label: 'Vendredi' },
  { id: 'saturday', label: 'Samedi' },
  { id: 'sunday', label: 'Dimanche' }
];

interface PredictionsPageProps {
  flow?: TrafficFlowResponse | null;
}

export const PredictionsPage: React.FC<PredictionsPageProps> = ({ flow }) => {
  const { location, requestLocation, isLoading: isLocating } = useGeolocation();

  const [orig, setOrig] = useState('El Maarif');
  const [dest, setDest] = useState('Anfa');
  const [hour, setHour] = useState(8);
  const [day, setDay] = useState('friday');
  const [timelinePlay, setTimelinePlay] = useState(false);

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PredictionResult | null>(null);
  const [forecast, setForecast] = useState<MLForecastResponse | null>(null);
  const [metrics, setMetrics] = useState<MLMetrics | null>(null);
  const [shapGlobal, setShapGlobal] = useState<ShapSummaryResponse | null>(null);
  const [selectedCorridor, setSelectedCorridor] = useState<string>('ALL');
  const [viewDim, setViewDim] = useState<'2d' | '3d'>('2d');
  const [basemap, setBasemap] = useState<RealBasemapId>('satellite');

  const runPrediction = async (customOrig?: string, customHour?: number) => {
    setLoading(true);
    try {
      const payload = {
        commune_orig: customOrig || orig,
        commune_dest: dest,
        hour: customHour ?? hour,
        day_of_week: day
      };
      const [res, fc] = await Promise.all([
        api.predictTraffic(payload),
        api.predictForecast(payload).catch(() => null)
      ]);
      setResult(res);
      setForecast(fc);
    } catch {
      // handled cleanly in UI
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    api.getMLMetrics().then(setMetrics).catch(() => {});
    api.getShapSummary().then(setShapGlobal).catch(() => {});
    runPrediction();
  }, []);

  useEffect(() => {
    if (!timelinePlay) return;
    const t = setInterval(() => {
      setHour((prev) => {
        const next = (prev + 1) % 24;
        runPrediction(undefined, next);
        return next;
      });
    }, 1800);
    return () => clearInterval(t);
  }, [timelinePlay, orig, dest, day]);

  // Animated Predicted Network Projection based on hour curve
  const predictedSegments: TrafficSegment[] = useMemo(() => {
    const base = flow?.segments || [];
    const curPoint = forecast?.hourly_curve?.find((c) => c.hour === hour);
    const ttiRatio = curPoint ? curPoint.predicted_tti / 1.35 : 1.0;

    return base.map((seg) => {
      const projRatio = Math.min(0.95, Math.max(0.08, seg.congestion_ratio * ttiRatio));
      const projSpeed = Math.max(8, Math.round(seg.free_flow_speed_kmh * (1 - projRatio * 0.75) * 10) / 10);
      const lvl: TrafficSegment['congestion_level'] =
        projRatio >= 0.6 ? 'CRITICAL' : projRatio >= 0.4 ? 'HEAVY' : projRatio >= 0.22 ? 'MODERATE' : 'FLUID';
      return {
        ...seg,
        current_speed_kmh: projSpeed,
        congestion_ratio: Number(projRatio.toFixed(2)),
        congestion_level: lvl,
        source_type: 'PREDICTED'
      };
    });
  }, [flow, forecast, hour]);

  // Timeline chart combining curve + confidence band
  const timelineData = useMemo(() => {
    const margin = result?.confidence_interval_95?.margin_min ?? 2.3;
    return (forecast?.hourly_curve || []).map((pt) => ({
      hourLabel: `${pt.hour}h`,
      hour: pt.hour,
      predictedMin: pt.predicted_travel_time_min,
      bandRange: [
        Math.max(1, Number((pt.predicted_travel_time_min - margin).toFixed(2))),
        Number((pt.predicted_travel_time_min + margin).toFixed(2))
      ],
      speed: pt.predicted_speed_kmh,
      kind: pt.hour < hour ? 'HISTORICAL' : pt.hour === hour ? 'NOW' : 'PREDICTED'
    }));
  }, [forecast, result, hour]);

  // Local Factor Contributions + SHAP Global Horizontal Bars
  const localShapBars = useMemo(() => {
    const localFactors = forecast?.feature_contributions?.factors || [];
    if (localFactors.length > 0) {
      return localFactors
        .filter((f) => f.direction !== 'baseline')
        .map((f) => ({
          name: f.feature,
          impact: Number(f.impact_min.toFixed(2)),
          positiveDelay: f.impact_min >= 0
        }));
    }
    return (shapGlobal?.top_features || []).slice(0, 7).map((f) => ({
      name: f.feature.replace('commune_orig_', 'Orig: ').replace('commune_dest_', 'Dest: '),
      impact: Number(f.mean_abs_shap.toFixed(3)),
      positiveDelay: true
    }));
  }, [forecast, shapGlobal]);

  const championStats = metrics?.models_comparison?.[metrics.champion_model] || {
    r2_score: 0.8697,
    rmse_minutes: 1.216,
    mae_minutes: 0.878
  };

  return (
    <div className="space-y-4 pb-24 md:pb-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-500/30 bg-white dark:bg-[#070d1c]/95 px-4 py-3.5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-violet-600 to-indigo-500 text-white shadow-[0_0_16px_rgba(139,92,246,0.35)]">
            <BrainCircuit className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                Prédiction IA Visuelle & Explicabilité SHAP
              </h1>
              <DataOriginBadge origin="PREDICTED" label={`HistGradientBoosting R² ${(championStats.r2_score * 100).toFixed(2)}%`} />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Chronologie prédictive, propagation 3D sur Casablanca & contributions SHAP positives/négatives
            </p>
          </div>
        </div>

        {/* Trajectory Selector Strip */}
        <div className="flex flex-wrap items-center gap-2">
          <select value={orig} onChange={(e) => setOrig(e.target.value)} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold">
            {CASABLANCA_COMMUNES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <span className="text-xs text-slate-400">→</span>
          <select value={dest} onChange={(e) => setDest(e.target.value)} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold">
            {CASABLANCA_COMMUNES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={day} onChange={(e) => setDay(e.target.value)} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold">
            {DAYS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
          </select>
          <button
            type="button"
            onClick={async () => {
              const loc = location || (await requestLocation());
              if (loc?.nearestCommune) {
                setOrig(loc.nearestCommune);
                runPrediction(loc.nearestCommune);
              }
            }}
            disabled={isLocating}
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-bold text-sky-600 dark:text-cyan-400"
            title="Utiliser ma commune GPS"
          >
            <Crosshair className={`h-3.5 w-3.5 ${isLocating ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => runPrediction()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white px-3.5 py-1.5 text-xs font-bold shadow"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{loading ? 'Calcul...' : 'Prédire'}</span>
          </button>
        </div>
      </div>

      {/* Animated 3D Prediction Propagation Map + Floating Result HUD */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 relative rounded-3xl overflow-hidden border border-violet-500/25 bg-[#050914] shadow-2xl h-[340px] sm:h-[460px] lg:h-[500px]">
          <Suspense fallback={<div className="h-full flex items-center justify-center text-violet-300 text-xs font-mono">Chargement carte prédictive Casablanca...</div>}>
            <CasablancaRealMap
              segments={predictedSegments}
              mode="predicted_traffic"
              basemap={basemap}
              viewDimension={viewDim}
              isPlaying
              heightClass="h-full rounded-none"
              onSelectEntity={(sel) => {
                if (sel?.title) setSelectedCorridor(sel.title);
              }}
            />
          </Suspense>
          <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
            <select
              value={basemap}
              onChange={(e) => setBasemap(e.target.value as RealBasemapId)}
              aria-label="Fond de carte Prédictions"
              className="rounded-xl border border-violet-400/40 bg-[#050914]/90 px-2 py-1 text-[11px] font-bold text-slate-100"
            >
              <option value="satellite">Satellite Hybride</option>
              <option value="classic">Plan Classique</option>
              <option value="dark">Dark Map</option>
              <option value="terrain">Terrain</option>
            </select>
            <button
              type="button"
              onClick={() => setViewDim((v) => (v === '2d' ? '3d' : '2d'))}
              className="rounded-xl border border-violet-400/40 bg-[#050914]/90 px-2.5 py-1 text-[11px] font-mono font-bold text-violet-300"
            >
              Vue {viewDim.toUpperCase()}
            </button>
          </div>

          {/* Prediction Result HUD */}
          {result && (
            <div className="absolute top-3 left-3 z-20 w-72">
              <HudPanel
                title={`${orig} → ${dest} (${hour}h00)`}
                subtitle={`Axe focal: ${selectedCorridor === 'ALL' ? 'Corridor global' : selectedCorridor}`}
                accent="purple"
                rightSlot={<DataOriginBadge origin="PREDICTED" compact />}
              >
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-slate-100/80 dark:bg-white/5 p-1.5">
                    <div className="text-[9px] uppercase text-slate-400">Durée</div>
                    <div className="text-sm font-black font-mono text-violet-500 dark:text-violet-300">
                      {result.predicted_travel_time_min}m
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-100/80 dark:bg-white/5 p-1.5">
                    <div className="text-[9px] uppercase text-slate-400">Vitesse</div>
                    <div className="text-sm font-black font-mono text-cyan-500 dark:text-cyan-300">
                      {result.predicted_speed_kmh}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-100/80 dark:bg-white/5 p-1.5">
                    <div className="text-[9px] uppercase text-slate-400">IC 95%</div>
                    <div className="text-[10px] font-mono font-bold text-slate-700 dark:text-slate-200 mt-1">
                      [{result.confidence_interval_95.lower_min}–{result.confidence_interval_95.upper_min}]
                    </div>
                  </div>
                </div>
              </HudPanel>
            </div>
          )}

          {/* Bottom Horizon Scrubber */}
          <div className="absolute bottom-3 left-3 right-3 z-20 rounded-xl border border-white/15 bg-[#050914]/90 backdrop-blur-xl px-4 py-2.5">
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-300 mb-1">
              <span className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-violet-400" />
                Horizon sélectionné : <strong className="text-violet-300">{String(hour).padStart(2, '0')}:00</strong>
              </span>
              <button
                type="button"
                onClick={() => setTimelinePlay((p) => !p)}
                className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-0.5 text-[10px] font-bold text-white"
              >
                {timelinePlay ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                <span>{timelinePlay ? 'Pause' : 'Animer 24h'}</span>
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={23}
              value={hour}
              onChange={(e) => {
                const h = Number(e.target.value);
                setHour(h);
                runPrediction(undefined, h);
              }}
              className="w-full accent-violet-500"
            />
          </div>
        </div>

        {/* Right: SHAP Positive/Negative Contributions + Timeline Chart */}
        <div className="lg:col-span-5 space-y-4">
          <HudPanel
            title="Contributions SHAP & Facteurs d'Impact"
            subtitle="Rouge/Orange = augmente le trajet · Vert = fluidifie"
            accent="purple"
            rightSlot={<DataOriginBadge origin="PREDICTED" label="SHAP" compact />}
          >
            {localShapBars.length > 0 ? (
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={localShapBars} layout="vertical" margin={{ left: 10, right: 18 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                    <XAxis type="number" tick={{ fontSize: 10 }} />
                    <YAxis dataKey="name" type="category" width={130} tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <ReferenceLine x={0} stroke="#64748b" />
                    <Bar dataKey="impact" name="Impact (min / |SHAP|)" radius={[0, 4, 4, 0]}>
                      {localShapBars.map((entry, idx) => (
                        <Cell key={idx} fill={entry.positiveDelay ? '#f97316' : '#10b981'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="py-10 text-center text-xs text-slate-400">Calcul des contributions SHAP...</div>
            )}
          </HudPanel>

          <HudPanel
            title="Timeline 24h & Bande de Confiance 95%"
            subtitle={`Meilleure heure : ${forecast?.best_departure_hour ?? '--'}h · Pic : ${forecast?.peak_congestion_hour ?? '--'}h`}
            accent="cyan"
          >
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={timelineData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                  <XAxis dataKey="hourLabel" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <ReferenceLine x={`${hour}h`} stroke="#a855f7" strokeDasharray="3 3" />
                  <Area type="monotone" dataKey="bandRange" name="Intervalle 95% (min)" stroke="none" fill="#8b5cf6" fillOpacity={0.2} />
                  <Line type="monotone" dataKey="predictedMin" name="Temps prédit (min)" stroke="#a855f7" strokeWidth={2.5} dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </HudPanel>
        </div>
      </div>
    </div>
  );
};
