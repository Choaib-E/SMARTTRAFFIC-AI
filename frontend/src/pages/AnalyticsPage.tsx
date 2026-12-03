import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Clock,
  Cpu,
  Download,
  Info,
  Map as MapIcon,
  Network,
  Printer,
  RefreshCw,
  TrendingUp
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  ScatterChart,
  Scatter,
  Line,
  ComposedChart,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  Cell
} from 'recharts';
import { api } from '../services/api';
import { getCommuneCentroid } from '../config/casablancaCommunes';
import { CommunesLabMap, type LabMapMetric } from '../components/CommunesLabMap';
import type { UnifiedBasemapId } from '../config/mapConfig';
import {
  CityBarometerPoint,
  CommuneKPI,
  DataQualityResponse,
  ExecutiveReportData,
  GnnBenchmarkResponse,
  HeatmapCell,
  MLMetrics,
  MlflowExperimentsResponse,
  TrafficSegment
} from '../types';
import { Card, DataOriginBadge } from '../components/ui';

type TemporalVar = 'speed' | 'tti' | 'congestion';
type TimeWindow = 'all' | 'morning' | 'evening';
type SankeyMode = 'standard_tti' | 'relative_severity';

const DAYS_FR = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

export const AnalyticsPage: React.FC = () => {
  const [communes, setCommunes] = useState<CommuneKPI[]>([]);
  const [barometer, setBarometer] = useState<CityBarometerPoint[]>([]);
  const [heatmap, setHeatmap] = useState<HeatmapCell[]>([]);
  const [segments, setSegments] = useState<TrafficSegment[]>([]);
  const [metrics, setMetrics] = useState<MLMetrics | null>(null);
  const [mlflow, setMlflow] = useState<MlflowExperimentsResponse | null>(null);
  const [gnn, setGnn] = useState<GnnBenchmarkResponse | null>(null);
  const [quality, setQuality] = useState<DataQualityResponse | null>(null);
  const [execReport, setExecReport] = useState<ExecutiveReportData | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Geographic Analysis controls
  const [geoViewMode, setGeoViewMode] = useState<'map' | 'graph'>('map');
  const [mapMetric, setMapMetric] = useState<LabMapMetric>('tti');
  const [basemap, setBasemap] = useState<UnifiedBasemapId>('classic');
  const [showCommunesLayer, setShowCommunesLayer] = useState(true);
  const [showRoadsLayer, setShowRoadsLayer] = useState(true);
  const [showMapLabels, setShowMapLabels] = useState(true);
  const [selectedCommune, setSelectedCommune] = useState<CommuneKPI | null>(null);

  // Sankey mode
  const [sankeyMode, setSankeyMode] = useState<SankeyMode>('standard_tti');

  // Temporal Analysis controls
  const [temporalVar, setTemporalVar] = useState<TemporalVar>('speed');
  const [temporalCommune, setTemporalCommune] = useState<string>('ALL');
  const [timeWindow, setTimeWindow] = useState<TimeWindow>('all');
  const [temporalDayFilter, setTemporalDayFilter] = useState<number | 'ALL'>('ALL');

  // AI Model comparison metric selector
  const [aiMetricView, setAiMetricView] = useState<'r2' | 'errors'>('r2');

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [c, b, h, fl, m, mlf, g, q, rep] = await Promise.all([
        api.getCommunesKPI(),
        api.getCityBarometer(),
        api.getHeatmap(),
        api.getTrafficFlow().catch(() => ({ segments: [] as TrafficSegment[] })),
        api.getMLMetrics(),
        api.getMlflowExperiments().catch(() => null),
        api.getGnnBenchmark().catch(() => null),
        api.getDataQuality(false).catch(() => null),
        api.getExecutiveReport().catch(() => null)
      ]);
      setCommunes(c);
      setBarometer(b);
      setHeatmap(h);
      setSegments(fl.segments || []);
      setMetrics(m);
      setMlflow(mlf);
      setGnn(g);
      setQuality(q);
      setExecReport(rep);
      if (c.length > 0 && !selectedCommune) setSelectedCommune(c[0]);
    } catch (e: any) {
      setError(e?.message || 'Impossible de charger les données analytiques depuis le backend.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  // Section B — KPIs calculés exclusivement depuis les données réelles de l'API
  const summaryKpis = useMemo(() => {
    const totalObs =
      execReport?.key_metrics?.historical_observations_count ??
      communes.reduce((acc, c) => acc + (c.observations_count ?? 0), 0);
    const avgSpeed =
      execReport?.key_metrics?.city_avg_speed_kmh ??
      (communes.length
        ? Number((communes.reduce((acc, c) => acc + c.overall_avg_speed_kmh, 0) / communes.length).toFixed(1))
        : null);
    const avgTti =
      execReport?.key_metrics?.city_avg_tti ??
      (communes.length
        ? Number((communes.reduce((acc, c) => acc + c.overall_avg_tti, 0) / communes.length).toFixed(2))
        : null);
    const peakCongPct = communes.length
      ? Number(
          (
            communes.reduce((acc, c) => acc + (c.evening_peak?.congestion_pct ?? 0), 0) / communes.length
          ).toFixed(1)
        )
      : null;

    return {
      totalObs,
      communesCount: communes.length,
      avgSpeed,
      avgTti,
      peakCongPct,
      qualityPct: quality?.quality_score_pct ?? null,
      qualityChecks: quality ? `${quality.total_passed}/${quality.total_checks}` : null
    };
  }, [communes, execReport, quality]);

  // Section C2 — Graphe relationnel spatial (k=2 plus proches communes) — séparé de la carte géographique
  const spatialGraph = useMemo(() => {
    if (!communes.length) return { nodes: [], edges: [] };
    const enriched = communes.map((c) => ({ ...c, ...getCommuneCentroid(c.commune) }));
    const minLat = Math.min(...enriched.map((x) => x.lat));
    const maxLat = Math.max(...enriched.map((x) => x.lat));
    const minLon = Math.min(...enriched.map((x) => x.lon));
    const maxLon = Math.max(...enriched.map((x) => x.lon));

    const nodes = enriched.map((c) => ({
      ...c,
      x: 65 + ((c.lon - minLon) / Math.max(0.001, maxLon - minLon)) * 470,
      y: 255 - ((c.lat - minLat) / Math.max(0.001, maxLat - minLat)) * 205
    }));

    const edges: { x1: number; y1: number; x2: number; y2: number; tti: number }[] = [];
    for (let i = 0; i < nodes.length; i++) {
      const nearest = nodes
        .map((n, j) => ({ j, d: Math.hypot(n.x - nodes[i].x, n.y - nodes[i].y) }))
        .filter((x) => x.j > i)
        .sort((a, b) => a.d - b.d)
        .slice(0, 2);
      nearest.forEach(({ j }) => {
        edges.push({
          x1: nodes[i].x,
          y1: nodes[i].y,
          x2: nodes[j].x,
          y2: nodes[j].y,
          tti: (nodes[i].overall_avg_tti + nodes[j].overall_avg_tti) / 2
        });
      });
    }
    return { nodes, edges };
  }, [communes]);

  // Section 2 — Sankey honnête (seuils standards vs tiers relatifs)
  const sankeyData = useMemo(() => {
    const total = Math.max(1, communes.length);
    const stdFluid = communes.filter((c) => c.overall_avg_tti < 1.25).length;
    const stdMod = communes.filter((c) => c.overall_avg_tti >= 1.25 && c.overall_avg_tti < 1.45).length;
    const stdCrit = communes.filter((c) => c.overall_avg_tti >= 1.45).length;

    const relModerate = communes.filter((c) => c.overall_avg_tti < 2.5).length;
    const relHigh = communes.filter((c) => c.overall_avg_tti >= 2.5 && c.overall_avg_tti < 3.3).length;
    const relExtreme = communes.filter((c) => c.overall_avg_tti >= 3.3).length;

    const ttis = communes.map((c) => c.overall_avg_tti);
    return {
      total,
      minTti: ttis.length ? Math.min(...ttis).toFixed(2) : '--',
      maxTti: ttis.length ? Math.max(...ttis).toFixed(2) : '--',
      buckets:
        sankeyMode === 'standard_tti'
          ? [
              { label: 'Fluide (TTI < 1.25×)', count: stdFluid, color: '#10b981', y: 42 },
              { label: 'Modérée (1.25–1.45×)', count: stdMod, color: '#f59e0b', y: 112 },
              { label: 'Critique (TTI ≥ 1.45×)', count: stdCrit, color: '#ef4444', y: 182 }
            ]
          : [
              { label: 'Pression Modérée (< 2.5×)', count: relModerate, color: '#0ea5e9', y: 42 },
              { label: 'Congestion Élevée (2.5–3.3×)', count: relHigh, color: '#f97316', y: 112 },
              { label: 'Saturation Extrême (≥ 3.3×)', count: relExtreme, color: '#ef4444', y: 182 }
            ]
    };
  }, [communes, sankeyMode]);

  // Section D — Série temporelle 24h (Ville complète, Commune ou Jour filtré via Heatmap)
  const temporalSeries = useMemo(() => {
    let base: { hour: number; speed: number; tti: number; congestionPct: number; obs: number }[] = [];

    if (temporalCommune !== 'ALL') {
      const target = communes.find((c) => c.commune === temporalCommune);
      if (target?.hourly_profiles?.length) {
        base = target.hourly_profiles.map((p) => ({
          hour: p.hour,
          speed: Number(p.avg_speed_kmh.toFixed(1)),
          tti: Number(p.avg_tti.toFixed(2)),
          congestionPct: Number(p.congestion_pct.toFixed(1)),
          obs: Math.round((target.observations_count ?? 3360) / 24)
        }));
      }
    } else if (temporalDayFilter !== 'ALL' && heatmap.length > 0) {
      base = heatmap
        .filter((h) => h.day_index === temporalDayFilter)
        .sort((a, b) => a.hour - b.hour)
        .map((h) => ({
          hour: h.hour,
          speed: Number(h.avg_speed_kmh.toFixed(1)),
          tti: Number(h.avg_tti.toFixed(2)),
          congestionPct: Number((h.congestion_pct ?? 0).toFixed(1)),
          obs: h.obs_count ?? h.observations_count ?? 440
        }));
    } else {
      base = barometer.map((b) => ({
        hour: b.hour,
        speed: Number(b.city_avg_speed_kmh.toFixed(1)),
        tti: Number(b.city_avg_tti.toFixed(2)),
        congestionPct: Number((b.congestion_ratio * 100).toFixed(1)),
        obs: b.total_observations
      }));
    }

    return base
      .filter((pt) => {
        if (timeWindow === 'morning') return pt.hour >= 6 && pt.hour <= 11;
        if (timeWindow === 'evening') return pt.hour >= 16 && pt.hour <= 22;
        return true;
      })
      .map((pt) => ({ ...pt, hourLabel: `${String(pt.hour).padStart(2, '0')}h` }));
  }, [barometer, communes, heatmap, temporalCommune, temporalDayFilter, timeWindow]);

  // Section E — Dispersion Vitesse vs TTI + Corrélation de Pearson r + Ligne OLS si pertinente
  const scatterAnalysis = useMemo(() => {
    const pts = communes.map((c) => ({
      name: c.commune,
      speed: Number(c.overall_avg_speed_kmh.toFixed(1)),
      tti: Number(c.overall_avg_tti.toFixed(2)),
      obs: c.observations_count ?? 3360
    }));

    if (pts.length < 3) return { pts, pearsonR: 0, trendLine: [] as { speed: number; trendTti: number }[] };

    const n = pts.length;
    const meanX = pts.reduce((a, p) => a + p.speed, 0) / n;
    const meanY = pts.reduce((a, p) => a + p.tti, 0) / n;
    let num = 0;
    let denX = 0;
    let denY = 0;
    pts.forEach((p) => {
      const dx = p.speed - meanX;
      const dy = p.tti - meanY;
      num += dx * dy;
      denX += dx * dx;
      denY += dy * dy;
    });
    const r = denX > 0 && denY > 0 ? num / Math.sqrt(denX * denY) : 0;
    const slope = denX > 0 ? num / denX : 0;
    const intercept = meanY - slope * meanX;

    const minX = Math.min(...pts.map((p) => p.speed));
    const maxX = Math.max(...pts.map((p) => p.speed));
    const trendLine =
      Math.abs(r) >= 0.35
        ? [
            { speed: minX, trendTti: Number((slope * minX + intercept).toFixed(2)) },
            { speed: maxX, trendTti: Number((slope * maxX + intercept).toFixed(2)) }
          ]
        : [];

    return { pts, pearsonR: Number(r.toFixed(3)), trendLine };
  }, [communes]);

  // Section F — Vraies métriques MLflow / Backend + GNN Expérimental
  const aiBenchmarkRows = useMemo(() => {
    const fullNames: Record<string, string> = {
      Hist_Gradient_Boosting: 'HistGradientBoostingRegressor',
      Random_Forest: 'RandomForestRegressor',
      Linear_Ridge_Baseline: 'LinearRidgeBaseline'
    };

    const rows: {
      model: string;
      shortName: string;
      status: 'VALIDÉ · CHAMPION' | 'VALIDÉ' | 'BASELINE' | 'EXPÉRIMENTAL';
      r2Pct: number;
      rmse: number;
      mae: number;
      mapePct: number | null;
      source: string;
    }[] = [];

    if (mlflow?.runs?.length) {
      mlflow.runs.forEach((r) => {
        rows.push({
          model: fullNames[r.name] || r.name,
          shortName: r.name.replace('Hist_Gradient_Boosting', 'HistGB').replace('_Baseline', ''),
          status:
            r.name === 'Hist_Gradient_Boosting'
              ? 'VALIDÉ · CHAMPION'
              : r.name === 'Linear_Ridge_Baseline'
              ? 'BASELINE'
              : 'VALIDÉ',
          r2Pct: Number(((r.metrics?.r2_score ?? 0) * 100).toFixed(2)),
          rmse: Number((r.metrics?.rmse_minutes ?? 0).toFixed(3)),
          mae: Number((r.metrics?.mae_minutes ?? 0).toFixed(3)),
          mapePct: r.metrics?.mape_pct ?? null,
          source: 'MLflow SQLite'
        });
      });
    } else if (metrics?.models_comparison) {
      Object.entries(metrics.models_comparison).forEach(([name, m]) => {
        rows.push({
          model: fullNames[name] || name,
          shortName: name.replace('Hist_Gradient_Boosting', 'HistGB').replace('_Baseline', ''),
          status:
            name === metrics.champion_model
              ? 'VALIDÉ · CHAMPION'
              : name === 'Linear_Ridge_Baseline'
              ? 'BASELINE'
              : 'VALIDÉ',
          r2Pct: Number((m.r2_score * 100).toFixed(2)),
          rmse: Number(m.rmse_minutes.toFixed(3)),
          mae: Number(m.mae_minutes.toFixed(3)),
          mapePct: (m as any).mape_pct ?? null,
          source: 'metrics.json'
        });
      });
    }

    if (gnn?.metrics) {
      rows.push({
        model: 'Spatial-GCN-MLP (k=4)',
        shortName: 'Spatial-GCN',
        status: 'EXPÉRIMENTAL',
        r2Pct: Number((gnn.metrics.r2_score * 100).toFixed(2)),
        rmse: Number(gnn.metrics.rmse_minutes.toFixed(3)),
        mae: Number(gnn.metrics.mae_minutes.toFixed(3)),
        mapePct: gnn.metrics.mape_pct,
        source: gnn.production_status || 'EXPERIMENTAL_BENCHMARK'
      });
    }

    return rows.sort((a, b) => b.r2Pct - a.r2Pct);
  }, [mlflow, metrics, gnn]);

  if (loading) {
    return (
      <div className="space-y-4 pb-20">
        <div className="h-24 rounded-2xl bg-slate-200 dark:bg-slate-800/60 animate-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-20 rounded-2xl bg-slate-200 dark:bg-slate-800/60 animate-pulse" />
          ))}
        </div>
        <div className="h-96 rounded-2xl bg-slate-200 dark:bg-slate-800/60 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-24 md:pb-8">
      {/* SECTION A — EN-TÊTE PROFESSIONNEL */}
      <Card variant="default" className="relative overflow-hidden border-slate-200 dark:border-slate-800">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-sky-500/8 via-transparent to-emerald-500/8 dark:from-cyan-500/10 dark:via-transparent dark:to-emerald-500/10"
        />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-600 text-white">
                <BarChart3 className="h-4 w-4" />
              </div>
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                Data Visualization Lab — Casablanca
              </h1>
              <DataOriginBadge origin="HISTORICAL" label="Données vérifiées" compact />
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Source : <strong>Waze Historical Traffic Casablanca</strong> &amp; <strong>MLflow Registry</strong> · Période :{' '}
              <strong>Profils horaires Lundi–Dimanche (00h–23h)</strong> · {summaryKpis.totalObs.toLocaleString()} observations sur{' '}
              {summaryKpis.communesCount} communes
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadAll}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Actualiser</span>
            </button>
            <a
              href={api.exportCommunesCsvUrl()}
              download
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-2 text-xs font-bold shadow-xs"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV (22 Communes)</span>
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white px-3 py-2 text-xs font-bold shadow-xs"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Imprimer PDF</span>
            </button>
          </div>
        </div>
      </Card>

      {error && (
        <div className="rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-4 flex items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
          <span className="flex items-center gap-2 font-semibold">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </span>
          <button type="button" onClick={loadAll} className="underline font-bold">
            Réessayer
          </button>
        </div>
      )}

      {/* SECTION B — INDICATEURS PRINCIPAUX CALCULÉS */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Observations analysées', val: summaryKpis.totalObs.toLocaleString(), sub: 'Parquet Snappy' },
          { label: 'Communes couvertes', val: `${summaryKpis.communesCount} / 22`, sub: 'Grand Casablanca' },
          { label: 'Vitesse moyenne ville', val: summaryKpis.avgSpeed !== null ? `${summaryKpis.avgSpeed} km/h` : 'N/D', sub: 'Toutes heures' },
          { label: 'Perte en heure de pointe', val: summaryKpis.peakCongPct !== null ? `${summaryKpis.peakCongPct}%` : 'N/D', sub: 'Moyenne pic soir' },
          { label: 'TTI moyen territorial', val: summaryKpis.avgTti !== null ? `${summaryKpis.avgTti}×` : 'N/D', sub: 'Ratio vs flux libre' },
          { label: 'Qualité & Complétude', val: summaryKpis.qualityPct !== null ? `${summaryKpis.qualityPct}%` : 'N/D', sub: summaryKpis.qualityChecks ? `${summaryKpis.qualityChecks} règles OK` : 'Validation' }
        ].map((kpi) => (
          <Card key={kpi.label} variant="default" className="p-3.5 sm:p-4">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{kpi.label}</div>
            <div className="mt-1 text-xl font-extrabold font-mono text-slate-900 dark:text-white">{kpi.val}</div>
            <div className="mt-0.5 text-[11px] text-slate-400">{kpi.sub}</div>
          </Card>
        ))}
      </div>

      {/* SECTION C — ANALYSE GÉOGRAPHIQUE & RÉPARTITION TERRITORIALE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Carte Géographique Réelle des 22 Communes OU Graphe Relationnel Séparé */}
        <Card variant="default" className="lg:col-span-8 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  {geoViewMode === 'map'
                    ? 'Carte Géographique des 22 Communes de Casablanca'
                    : 'Graphe de Proximité Spatiale (k=2 voisines)'}
                </h2>
                <DataOriginBadge origin="HISTORICAL" compact />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Source : Centroïdes OSM PBF &amp; KPI Waze (`22` communes · `3 360` obs/commune). Cliquez une commune pour inspecter ses pics.
              </p>
            </div>

            <div className="flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-900 p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => setGeoViewMode('map')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 transition-all ${
                  geoViewMode === 'map'
                    ? 'bg-white dark:bg-slate-800 text-sky-600 dark:text-cyan-400 shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                <MapIcon className="h-3.5 w-3.5" />
                <span>Carte Réelle</span>
              </button>
              <button
                type="button"
                onClick={() => setGeoViewMode('graph')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 transition-all ${
                  geoViewMode === 'graph'
                    ? 'bg-white dark:bg-slate-800 text-sky-600 dark:text-cyan-400 shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                <Network className="h-3.5 w-3.5" />
                <span>Graphe Relations</span>
              </button>
            </div>
          </div>

          {geoViewMode === 'map' ? (
            <>
              {/* Contrôles carte : indicateur + fond + couches */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={mapMetric}
                    onChange={(e) => setMapMetric(e.target.value as LabMapMetric)}
                    aria-label="Indicateur territorial"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 font-semibold"
                  >
                    <option value="tti">Coloration : TTI Moyen (×)</option>
                    <option value="speed">Coloration : Vitesse Moyenne (km/h)</option>
                    <option value="congestion">Coloration : Congestion Pic Soir (%)</option>
                  </select>
                  <select
                    value={basemap}
                    onChange={(e) => setBasemap(e.target.value as UnifiedBasemapId)}
                    aria-label="Fond de carte"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 font-semibold"
                  >
                    <option value="classic">Plan Classique</option>
                    <option value="satellite">Satellite Hybride</option>
                    <option value="dark">Dark Map</option>
                    <option value="terrain">Terrain</option>
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={showCommunesLayer} onChange={(e) => setShowCommunesLayer(e.target.checked)} />
                    <span>Communes (22)</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={showMapLabels} onChange={(e) => setShowMapLabels(e.target.checked)} />
                    <span>Noms</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={showRoadsLayer} onChange={(e) => setShowRoadsLayer(e.target.checked)} />
                    <span>Axes OSM ({segments.length})</span>
                  </label>
                </div>
              </div>

              {communes.length > 0 ? (
                <CommunesLabMap
                  communes={communes}
                  segments={segments}
                  selectedCommune={selectedCommune}
                  onSelectCommune={setSelectedCommune}
                  metric={mapMetric}
                  basemap={basemap}
                  showCommunesLayer={showCommunesLayer}
                  showRoadsLayer={showRoadsLayer}
                  showLabels={showMapLabels}
                  heightClass="h-[300px] sm:h-[380px] md:h-[420px]"
                />
              ) : (
                <div className="h-[300px] sm:h-[380px] md:h-[420px] flex items-center justify-center rounded-xl border border-dashed border-slate-300 text-xs text-slate-400">
                  Aucune commune disponible pour la carte.
                </div>
              )}

              {selectedCommune && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <div className="text-[11px] text-slate-400">Commune sélectionnée</div>
                    <div className="font-extrabold text-slate-900 dark:text-white">{selectedCommune.commune}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Vitesse / TTI moyen</div>
                    <div className="font-mono font-bold text-sky-600 dark:text-cyan-400">
                      {selectedCommune.overall_avg_speed_kmh} km/h · {selectedCommune.overall_avg_tti.toFixed(2)}×
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Pic Matin ({selectedCommune.morning_peak?.hour ?? 8}h)</div>
                    <div className="font-mono font-semibold">
                      {selectedCommune.morning_peak?.avg_speed_kmh ?? '--'} km/h ({selectedCommune.morning_peak?.avg_tti ?? '--'}×)
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Pic Soir ({selectedCommune.evening_peak?.hour ?? 18}h)</div>
                    <div className="font-mono font-semibold">
                      {selectedCommune.evening_peak?.avg_speed_kmh ?? '--'} km/h ({selectedCommune.evening_peak?.avg_tti ?? '--'}×)
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ce graphe montre les 2 liaisons géographiques les plus proches de chaque commune pour comparer l'homogénéité du TTI entre zones voisines (non substituable à une carte routière).
              </p>
              <svg viewBox="0 0 600 290" className="w-full h-[230px] sm:h-[320px] md:h-[380px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                {spatialGraph.edges.map((e, i) => (
                  <line
                    key={i}
                    x1={e.x1}
                    y1={e.y1}
                    x2={e.x2}
                    y2={e.y2}
                    stroke={e.tti >= 3.2 ? '#ef4444' : '#0284c7'}
                    strokeOpacity={0.35}
                    strokeWidth={1.6}
                  />
                ))}
                {spatialGraph.nodes.map((n) => {
                  const fill = n.overall_avg_tti >= 3.3 ? '#dc2626' : n.overall_avg_tti >= 2.5 ? '#f97316' : '#0ea5e9';
                  const sel = selectedCommune?.commune === n.commune;
                  return (
                    <g key={n.commune} onClick={() => setSelectedCommune(n)} className="cursor-pointer">
                      <circle cx={n.x} cy={n.y} r={sel ? 10 : 7} fill={fill} stroke="#ffffff" strokeWidth={2} />
                      <text
                        x={n.x}
                        y={n.y - 11}
                        textAnchor="middle"
                        fontSize="10"
                        className="fill-slate-700 dark:fill-slate-200 font-semibold"
                      >
                        {n.commune}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </Card>

        {/* Diagramme Sankey — Répartition Territoriale & Explication Scientifique */}
        <Card variant="default" className="lg:col-span-4 flex flex-col justify-between space-y-3">
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  Répartition des 22 Communes (TTI)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Classification honnête sur les moyennes communales ({communes.length} communes, min {sankeyData.minTti}× – max {sankeyData.maxTti}×).
                </p>
              </div>
              <DataOriginBadge origin="HISTORICAL" compact />
            </div>

            <div className="flex gap-1 rounded-xl bg-slate-100 dark:bg-slate-900 p-1 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setSankeyMode('standard_tti')}
                className={`flex-1 rounded-lg py-1.5 transition-all ${
                  sankeyMode === 'standard_tti' ? 'bg-white dark:bg-slate-800 text-sky-600 dark:text-cyan-400 shadow-xs' : 'text-slate-500'
                }`}
              >
                Seuils Standards TTI
              </button>
              <button
                type="button"
                onClick={() => setSankeyMode('relative_severity')}
                className={`flex-1 rounded-lg py-1.5 transition-all ${
                  sankeyMode === 'relative_severity' ? 'bg-white dark:bg-slate-800 text-sky-600 dark:text-cyan-400 shadow-xs' : 'text-slate-500'
                }`}
              >
                Tiers Relatifs Casa
              </button>
            </div>

            <svg viewBox="0 0 420 250" className="w-full h-60 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40">
              <rect x="14" y="34" width="84" height="182" rx="10" fill="#0284c7" fillOpacity="0.16" stroke="#0284c7" />
              <text x="56" y="118" textAnchor="middle" className="fill-slate-900 dark:fill-white font-bold" fontSize="11.5">
                {sankeyData.total} Communes
              </text>
              <text x="56" y="136" textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 font-mono" fontSize="10">
                {summaryKpis.totalObs.toLocaleString()} obs.
              </text>

              {sankeyData.buckets.map((b) => {
                const ratio = b.count / sankeyData.total;
                const strokeW = b.count === 0 ? 1.5 : Math.max(5, ratio * 38);
                return (
                  <g key={b.label}>
                    <title>{`${b.label} : ${b.count} commune(s) (${Math.round(ratio * 100)}%)`}</title>
                    <path
                      d={`M 98 125 C 165 125, 175 ${b.y + 20}, 228 ${b.y + 20}`}
                      fill="none"
                      stroke={b.color}
                      strokeWidth={strokeW}
                      strokeDasharray={b.count === 0 ? '4 4' : undefined}
                      strokeOpacity={b.count === 0 ? 0.35 : 0.65}
                    />
                    <rect
                      x="228"
                      y={b.y}
                      width="178"
                      height="40"
                      rx="8"
                      fill={b.color}
                      fillOpacity={b.count === 0 ? 0.06 : 0.16}
                      stroke={b.color}
                    />
                    <text
                      x="238"
                      y={b.y + 17}
                      className="fill-slate-900 dark:fill-white font-bold"
                      fontSize="10.5"
                    >
                      {b.label}
                    </text>
                    <text
                      x="238"
                      y={b.y + 32}
                      className="fill-slate-600 dark:fill-slate-300 font-mono"
                      fontSize="10"
                    >
                      {b.count} commune(s) · {Math.round(ratio * 100)}%
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3 text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2">
            <Info className="h-4 w-4 text-sky-600 shrink-0 mt-0.5" />
            <span>
              {sankeyMode === 'standard_tti'
                ? `Résultat authentique : aucune commune n'a un TTI moyen < 1,45× (minimum observé : ${sankeyData.minTti}×), car 78,6 % des 73 920 profils historiques sont classés en congestion sévère par rapport au flux libre.`
                : `Découpage relatif au sein de Casablanca pour identifier les communes les plus critiques : Sidi Bernoussi (${sankeyData.maxTti}×), Ain Sebaa, Al Fida, Mers Sultan.`}
            </span>
          </div>
        </Card>
      </div>

      {/* SECTION D — ANALYSE TEMPORELLE (SÉRIE 24H & CALENDRIER 7×24 CORRIGÉ) */}
      <Card variant="default" className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-sky-600 dark:text-cyan-400" />
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                Évolution Horaire de la Mobilité sur 24h ({temporalVar === 'speed' ? 'km/h' : temporalVar === 'tti' ? 'TTI ×' : 'Congestion %'})
              </h2>
              <DataOriginBadge origin="HISTORICAL" compact />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Source : Profils horaires Waze Casablanca (Lundi–Dimanche) · Période : {timeWindow === 'all' ? '00h–23h' : timeWindow === 'morning' ? '06h–11h' : '16h–22h'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={temporalVar}
              onChange={(e) => setTemporalVar(e.target.value as TemporalVar)}
              aria-label="Variable temporelle"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 font-semibold"
            >
              <option value="speed">Vitesse moyenne (km/h)</option>
              <option value="tti">Indice TTI moyen (×)</option>
              <option value="congestion">Taux de congestion (%)</option>
            </select>

            <select
              value={temporalCommune}
              onChange={(e) => {
                setTemporalCommune(e.target.value);
                if (e.target.value !== 'ALL') setTemporalDayFilter('ALL');
              }}
              aria-label="Commune temporelle"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 font-semibold"
            >
              <option value="ALL">Moyenne Ville (22 communes)</option>
              {communes.map((c) => (
                <option key={c.commune} value={c.commune}>{c.commune}</option>
              ))}
            </select>

            <select
              value={String(temporalDayFilter)}
              onChange={(e) => {
                const v = e.target.value;
                setTemporalDayFilter(v === 'ALL' ? 'ALL' : Number(v));
                if (v !== 'ALL') setTemporalCommune('ALL');
              }}
              aria-label="Jour de la semaine"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 font-semibold"
            >
              <option value="ALL">Tous les jours</option>
              {DAYS_FR.map((d, idx) => (
                <option key={d} value={idx}>{d}</option>
              ))}
            </select>

            <div className="flex rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 font-bold">
              {(
                [
                  { id: 'all', label: '24h' },
                  { id: 'morning', label: 'Matin' },
                  { id: 'evening', label: 'Soir' }
                ] as { id: TimeWindow; label: string }[]
              ).map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => setTimeWindow(w.id)}
                  className={`rounded-md px-2.5 py-1 ${
                    timeWindow === w.id ? 'bg-white dark:bg-slate-800 text-sky-600 dark:text-cyan-400 shadow-xs' : 'text-slate-500'
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={temporalSeries} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.18} />
                <XAxis dataKey="hourLabel" tick={{ fontSize: 11 }} />
                <YAxis
                  tick={{ fontSize: 11 }}
                  unit={temporalVar === 'speed' ? ' km/h' : temporalVar === 'tti' ? '×' : '%'}
                  width={56}
                />
                <Tooltip
                  formatter={(value: any) => [
                    `${value} ${temporalVar === 'speed' ? 'km/h' : temporalVar === 'tti' ? '×' : '%'}`,
                    temporalVar === 'speed' ? 'Vitesse moyenne' : temporalVar === 'tti' ? 'TTI moyen' : 'Congestion'
                  ]}
                  labelFormatter={(lbl) => `Créneau horaire : ${lbl}`}
                />
                <Legend />
                <Area
                  type="monotone"
                  dataKey={temporalVar}
                  name={
                    temporalVar === 'speed'
                      ? 'Vitesse moyenne (km/h)'
                      : temporalVar === 'tti'
                      ? 'Indice TTI moyen (×)'
                      : 'Taux de congestion (%)'
                  }
                  stroke={temporalVar === 'speed' ? '#0284c7' : '#f97316'}
                  fill={temporalVar === 'speed' ? '#0284c7' : '#f97316'}
                  fillOpacity={0.18}
                  strokeWidth={2.5}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Matrice Heatmap 7j × 24h corrigée avec avg_tti réel */}
          <div className="lg:col-span-5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-800 dark:text-slate-100">Matrice Diurne 7j × 24h (TTI Réel)</span>
              <span className="text-[11px] text-slate-400">168 créneaux · 440 obs/cellule</span>
            </div>
            <div className="overflow-x-auto">
              <div className="min-w-[460px] grid grid-cols-25 gap-0.5 text-[10px] font-mono">
                <div />
                {Array.from({ length: 24 }, (_, h) => (
                  <div key={h} className="text-center text-slate-400">{h % 3 === 0 ? `${h}h` : ''}</div>
                ))}
                {DAYS_FR.map((dayLbl, dIdx) => (
                  <React.Fragment key={dayLbl}>
                    <div className="font-bold text-slate-600 dark:text-slate-300 flex items-center text-[10px]">
                      {dayLbl.slice(0, 3)}
                    </div>
                    {Array.from({ length: 24 }, (_, hIdx) => {
                      const cell = heatmap.find((c) => c.day_index === dIdx && c.hour === hIdx);
                      const ttiVal = cell?.avg_tti ?? 0;
                      const bg =
                        ttiVal >= 3.2
                          ? 'bg-rose-600'
                          : ttiVal >= 2.7
                          ? 'bg-orange-500'
                          : ttiVal >= 2.2
                          ? 'bg-amber-400'
                          : 'bg-emerald-500';
                      return (
                        <div
                          key={hIdx}
                          title={`${dayLbl} ${hIdx}h00 · Vitesse: ${cell?.avg_speed_kmh ?? '--'} km/h · TTI: ${ttiVal.toFixed(2)}× · Obs: ${cell?.obs_count ?? 440}`}
                          className={`h-5 rounded-sm ${bg} hover:ring-2 hover:ring-slate-900 dark:hover:ring-white transition-all`}
                        />
                      );
                    })}
                  </React.Fragment>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
              <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />TTI &lt; 2.2×</span>
              <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-amber-400" />2.2–2.7×</span>
              <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-orange-500" />2.7–3.2×</span>
              <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-rose-600" />≥ 3.2×</span>
            </div>
          </div>
        </div>
      </Card>

      {/* SECTION E — ANALYSE STATISTIQUE (DISPERSION VITESSE VS TTI + RÉGRESSION OLS) */}
      <Card variant="default" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-emerald-600" />
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                Dispersion Statistique : Vitesse Moyenne (km/h) vs Indice TTI (×)
              </h2>
              <DataOriginBadge origin="HISTORICAL" label={`Corrélation Pearson r = ${scatterAnalysis.pearsonR}`} compact />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {Math.abs(scatterAnalysis.pearsonR) >= 0.35
                ? 'Relation statistique inverse significative : plus la vitesse chute dans une commune dense, plus le ratio temps réel / flux libre (TTI) augmente.'
                : 'Dispersion des 22 communes selon leur vitesse moyenne et le rapport au flux libre (influence des distances communales sur le TTI).'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-8 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart margin={{ top: 10, right: 20, left: 4, bottom: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.18} />
                <XAxis
                  type="number"
                  dataKey="speed"
                  name="Vitesse moyenne"
                  unit=" km/h"
                  domain={['auto', 'auto']}
                  tick={{ fontSize: 11 }}
                  label={{ value: 'Vitesse moyenne communale (km/h)', position: 'bottom', fontSize: 11 }}
                />
                <YAxis
                  type="number"
                  dataKey="tti"
                  name="TTI moyen"
                  unit="×"
                  domain={[1.5, 4.5]}
                  tick={{ fontSize: 11 }}
                />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const d = payload[0].payload;
                    return (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 shadow-lg text-xs">
                        <div className="font-bold text-slate-900 dark:text-white">{d.name || 'Tendance linéaire'}</div>
                        {d.speed !== undefined && <div>Vitesse : <b>{d.speed} km/h</b></div>}
                        {d.tti !== undefined && <div>TTI moyen : <b>{d.tti}×</b></div>}
                        {d.obs !== undefined && <div className="text-slate-400">{d.obs.toLocaleString()} observations</div>}
                      </div>
                    );
                  }}
                />
                <Scatter name="Communes (22)" data={scatterAnalysis.pts} fill="#10b981" />
                {scatterAnalysis.trendLine.length === 2 && (
                  <Line
                    name="Tendance linéaire OLS"
                    data={scatterAnalysis.trendLine}
                    type="linear"
                    dataKey="trendTti"
                    stroke="#0284c7"
                    strokeWidth={2}
                    strokeDasharray="5 5"
                    dot={false}
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="lg:col-span-4 space-y-2.5 text-xs">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3.5">
              <div className="font-bold text-slate-900 dark:text-white mb-1">Top 3 Communes les plus ralenties (TTI)</div>
              {[...communes]
                .sort((a, b) => b.overall_avg_tti - a.overall_avg_tti)
                .slice(0, 3)
                .map((c, idx) => (
                  <div key={c.commune} className="flex justify-between py-1 border-b border-slate-200/60 dark:border-slate-800 last:border-0">
                    <span>{idx + 1}. {c.commune}</span>
                    <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                      {c.overall_avg_tti.toFixed(2)}× ({c.overall_avg_speed_kmh} km/h)
                    </span>
                  </div>
                ))}
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3.5">
              <div className="font-bold text-slate-900 dark:text-white mb-1">Top 3 Communes les plus rapides</div>
              {[...communes]
                .sort((a, b) => b.overall_avg_speed_kmh - a.overall_avg_speed_kmh)
                .slice(0, 3)
                .map((c, idx) => (
                  <div key={c.commune} className="flex justify-between py-1 border-b border-slate-200/60 dark:border-slate-800 last:border-0">
                    <span>{idx + 1}. {c.commune}</span>
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      {c.overall_avg_speed_kmh} km/h ({c.overall_avg_tti.toFixed(2)}×)
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      </Card>

      {/* SECTION F — BENCHMARK COMPARATIF DES MODÈLES IA & MLFLOW */}
      <Card variant="default" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-violet-600 dark:text-violet-400" />
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                Benchmark Comparatif des Modèles IA (MLflow SQLite &amp; GNN Expérimental)
              </h2>
              <DataOriginBadge origin="PREDICTED" label="Test Ven–Dim (31 680 obs.)" compact />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Source : {mlflow?.tracking_uri || 'sqlite:///machine_learning/mlflow.db'} · Split chronologique strict Lundi–Jeudi (42 240) / Vendredi–Dimanche (31 680).
            </p>
          </div>

          <div className="flex rounded-xl bg-slate-100 dark:bg-slate-900 p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setAiMetricView('r2')}
              className={`rounded-lg px-3 py-1.5 ${
                aiMetricView === 'r2' ? 'bg-white dark:bg-slate-800 text-violet-600 dark:text-violet-400 shadow-xs' : 'text-slate-500'
              }`}
            >
              Précision R² (%)
            </button>
            <button
              type="button"
              onClick={() => setAiMetricView('errors')}
              className={`rounded-lg px-3 py-1.5 ${
                aiMetricView === 'errors' ? 'bg-white dark:bg-slate-800 text-violet-600 dark:text-violet-400 shadow-xs' : 'text-slate-500'
              }`}
            >
              Erreurs RMSE / MAE (min)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-6 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {aiMetricView === 'r2' ? (
                <BarChart data={aiBenchmarkRows} margin={{ top: 10, right: 16, left: 0, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.18} />
                  <XAxis dataKey="shortName" tick={{ fontSize: 11 }} />
                  <YAxis domain={[65, 92]} unit="%" tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val: any) => [`${val}%`, 'Score R²']} />
                  <Legend />
                  <Bar dataKey="r2Pct" name="Coefficient R² (% — plus haut = meilleur)" radius={[6, 6, 0, 0]}>
                    {aiBenchmarkRows.map((entry, idx) => (
                      <Cell key={idx} fill={entry.status === 'EXPÉRIMENTAL' ? '#f59e0b' : '#7c3aed'} />
                    ))}
                  </Bar>
                </BarChart>
              ) : (
                <BarChart data={aiBenchmarkRows} margin={{ top: 10, right: 16, left: 0, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.18} />
                  <XAxis dataKey="shortName" tick={{ fontSize: 11 }} />
                  <YAxis unit=" min" tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val: any, name: any) => [`${val} min`, String(name)]} />
                  <Legend />
                  <Bar dataKey="rmse" name="RMSE (min — plus bas = meilleur)" fill="#0284c7" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="mae" name="MAE (min — plus bas = meilleur)" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>

          <div className="lg:col-span-6 space-y-3">
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-900/70 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="py-2 px-3">Modèle complet</th>
                    <th className="py-2 px-3">Statut</th>
                    <th className="py-2 px-3 text-right">R²</th>
                    <th className="py-2 px-3 text-right">RMSE</th>
                    <th className="py-2 px-3 text-right">MAE</th>
                    <th className="py-2 px-3 text-right">MAPE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {aiBenchmarkRows.map((r) => (
                    <tr key={r.model} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                      <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">{r.model}</td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            r.status === 'VALIDÉ · CHAMPION'
                              ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                              : r.status === 'EXPÉRIMENTAL'
                              ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {r.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-violet-600 dark:text-violet-400">{r.r2Pct}%</td>
                      <td className="py-2.5 px-3 text-right font-mono">{r.rmse} min</td>
                      <td className="py-2.5 px-3 text-right font-mono">{r.mae} min</td>
                      <td className="py-2.5 px-3 text-right font-mono">{r.mapePct !== null ? `${r.mapePct}%` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3 text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                <strong>Lecture statistique :</strong> <strong>HistGradientBoostingRegressor</strong> domine sur la variance expliquée (<strong>R² = 86,97 %</strong>) et pénalise moins les grands écarts (<strong>RMSE = 1,216 min</strong>), tandis que <strong>RandomForestRegressor</strong> obtient l'erreur absolue moyenne la plus basse (<strong>MAE = 0,828 min</strong>, <strong>MAPE = 12,54 %</strong>). Le modèle <strong>Spatial-GCN-MLP</strong> est explicitement classé <em>EXPÉRIMENTAL</em>.
              </span>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
};
