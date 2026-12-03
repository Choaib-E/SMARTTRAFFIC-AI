import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  ChevronDown,
  ChevronUp,
  Download,
  GitBranch,
  Network,
  Printer,
  Share2
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  ScatterChart,
  Scatter,
  ZAxis,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend
} from 'recharts';
import { api } from '../services/api';
import { getCommuneCentroid } from '../config/casablancaCommunes';
import {
  CityBarometerPoint,
  CommuneKPI,
  ExecutiveReportData,
  HeatmapCell,
  MLMetrics,
  GnnBenchmarkResponse
} from '../types';
import { DataOriginBadge, HudPanel } from '../components/ui';

export const AnalyticsPage: React.FC = () => {
  const [communes, setCommunes] = useState<CommuneKPI[]>([]);
  const [barometer, setBarometer] = useState<CityBarometerPoint[]>([]);
  const [heatmap, setHeatmap] = useState<HeatmapCell[]>([]);
  const [metrics, setMetrics] = useState<MLMetrics | null>(null);
  const [gnn, setGnn] = useState<GnnBenchmarkResponse | null>(null);
  const [execReport, setExecReport] = useState<ExecutiveReportData | null>(null);

  const [hoveredCommune, setHoveredCommune] = useState<CommuneKPI | null>(null);
  const [showTechnicalDrawer, setShowTechnicalDrawer] = useState(false);

  useEffect(() => {
    Promise.all([
      api.getCommunesKPI().catch(() => []),
      api.getCityBarometer().catch(() => []),
      api.getHeatmap().catch(() => []),
      api.getMLMetrics().catch(() => null),
      api.getGnnBenchmark().catch(() => null),
      api.getExecutiveReport().catch(() => null)
    ]).then(([c, b, h, m, g, rep]) => {
      setCommunes(c);
      setBarometer(b);
      setHeatmap(h);
      setMetrics(m);
      setGnn(g);
      setExecReport(rep);
      if (c.length > 0) setHoveredCommune(c[0]);
    });
  }, []);

  // Project 22 communes onto SVG coordinate canvas [40..560 x 30..290]
  const networkGraph = useMemo(() => {
    if (!communes.length) return { nodes: [], edges: [] };
    const enriched = communes.map((c) => {
      const pt = getCommuneCentroid(c.commune);
      return { ...c, lat: pt.lat, lon: pt.lon };
    });
    const lats = enriched.map((c) => c.lat);
    const lons = enriched.map((c) => c.lon);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLon = Math.min(...lons);
    const maxLon = Math.max(...lons);

    const nodes = enriched.map((c) => {
      const nx = 60 + ((c.lon - minLon) / Math.max(0.001, maxLon - minLon)) * 480;
      const ny = 270 - ((c.lat - minLat) / Math.max(0.001, maxLat - minLat)) * 220;
      return { ...c, x: nx, y: ny };
    });

    const edges: { x1: number; y1: number; x2: number; y2: number; weight: number }[] = [];
    for (let i = 0; i < nodes.length; i++) {
      // Connect k=2 spatial nearest communes
      const dists = nodes
        .map((n, j) => ({ j, d: Math.hypot(n.x - nodes[i].x, n.y - nodes[i].y) }))
        .filter((x) => x.j > i)
        .sort((a, b) => a.d - b.d)
        .slice(0, 2);
      dists.forEach(({ j }) => {
        edges.push({
          x1: nodes[i].x,
          y1: nodes[i].y,
          x2: nodes[j].x,
          y2: nodes[j].y,
          weight: (nodes[i].overall_avg_tti + nodes[j].overall_avg_tti) / 2
        });
      });
    }
    return { nodes, edges };
  }, [communes]);

  // Dynamic Sankey flow counts from real communes
  const sankeyFlows = useMemo(() => {
    const fluid = communes.filter((c) => c.overall_avg_tti < 1.25).length;
    const mod = communes.filter((c) => c.overall_avg_tti >= 1.25 && c.overall_avg_tti < 1.45).length;
    const dense = communes.filter((c) => c.overall_avg_tti >= 1.45).length;
    return {
      total: Math.max(1, communes.length),
      fluid,
      mod,
      dense
    };
  }, [communes]);

  const scatterData = useMemo(
    () =>
      communes.map((c) => ({
        name: c.commune,
        speed: c.overall_avg_speed_kmh,
        tti: Number(c.overall_avg_tti.toFixed(2)),
        obs: c.observations_count ?? 3360
      })),
    [communes]
  );

  const modelCompData = useMemo(() => {
    const base = metrics?.models_comparison
      ? Object.entries(metrics.models_comparison).map(([name, m]) => ({
          model: name.replace('_Baseline', '').replace('Hist_Gradient_Boosting', 'HistGB'),
          r2Pct: Number((m.r2_score * 100).toFixed(2)),
          rmse: m.rmse_minutes
        }))
      : [
          { model: 'HistGB', r2Pct: 86.97, rmse: 1.216 },
          { model: 'Random_Forest', r2Pct: 86.64, rmse: 1.232 },
          { model: 'Linear_Ridge', r2Pct: 75.09, rmse: 1.682 }
        ];
    if (gnn?.metrics) {
      base.push({
        model: 'Spatial-GCN',
        r2Pct: Number((gnn.metrics.r2_score * 100).toFixed(2)),
        rmse: gnn.metrics.rmse_minutes
      });
    }
    return base;
  }, [metrics, gnn]);

  return (
    <div className="space-y-4 pb-24 md:pb-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-500/25 bg-white dark:bg-[#070d1c]/95 px-4 py-3.5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-sky-500 to-violet-600 text-white">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                Data Visualization Lab — Casablanca
              </h1>
              <DataOriginBadge origin="HISTORICAL" label="73 920 obs. Waze · 22 Communes" />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Graphe territorial, diagramme de flux Sankey, série 24h, matrice 7×24 & benchmark modèles
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowTechnicalDrawer((s) => !s)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/5 px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-cyan-300"
        >
          <span>Détails & Exports CSV/PDF</span>
          {showTechnicalDrawer ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* Progressive Disclosure Technical Export Drawer */}
      {showTechnicalDrawer && (
        <HudPanel
          title="Espace Décisionnel Collectivités (Exports)"
          subtitle={execReport?.report_title || 'Rapport exécutif Grand Casablanca'}
          accent="blue"
          rightSlot={
            <div className="flex items-center gap-2">
              <a
                href={api.exportCommunesCsvUrl()}
                download
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white px-2.5 py-1 text-[11px] font-bold"
              >
                <Download className="h-3.5 w-3.5" />
                <span>CSV 22 Communes</span>
              </a>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white px-2.5 py-1 text-[11px] font-bold"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Imprimer PDF</span>
              </button>
            </div>
          }
        >
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl bg-slate-100/80 dark:bg-white/5 p-3">
              <div className="text-[10px] text-slate-400">Vitesse Moyenne Ville</div>
              <div className="text-lg font-black font-mono">{execReport?.key_metrics?.city_avg_speed_kmh ?? '--'} km/h</div>
            </div>
            <div className="rounded-xl bg-slate-100/80 dark:bg-white/5 p-3">
              <div className="text-[10px] text-slate-400">TTI Moyen</div>
              <div className="text-lg font-black font-mono text-amber-500">{execReport?.key_metrics?.city_avg_tti ?? '--'}x</div>
            </div>
            <div className="rounded-xl bg-slate-100/80 dark:bg-white/5 p-3">
              <div className="text-[10px] text-slate-400">Observations Parquet</div>
              <div className="text-lg font-black font-mono text-cyan-500">{execReport?.key_metrics?.historical_observations_count?.toLocaleString() ?? '73 920'}</div>
            </div>
            <div className="rounded-xl bg-slate-100/80 dark:bg-white/5 p-3">
              <div className="text-[10px] text-slate-400">Indice Global</div>
              <div className="text-sm font-extrabold text-emerald-500 mt-1">{execReport?.key_metrics?.overall_congestion_index ?? '--'}</div>
            </div>
          </div>
        </HudPanel>
      )}

      {/* Row 1: Spatial Network Graph + Sankey Flow Diagram */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7">
          <HudPanel
            title="Graphe Spatial des 22 Communes (Vitesse & Saturation)"
            subtitle={hoveredCommune ? `${hoveredCommune.commune} : ${hoveredCommune.overall_avg_speed_kmh} km/h · TTI ${hoveredCommune.overall_avg_tti.toFixed(2)}x` : 'Survolez un noeud'}
            accent="cyan"
            rightSlot={<Network className="h-4 w-4 text-cyan-400" />}
          >
            <svg viewBox="0 0 600 300" className="w-full h-64 rounded-xl bg-[#050914] hud-grid-bg">
              {networkGraph.edges.map((e, idx) => (
                <line
                  key={idx}
                  x1={e.x1}
                  y1={e.y1}
                  x2={e.x2}
                  y2={e.y2}
                  stroke={e.weight > 1.45 ? '#f97316' : '#0ea5e9'}
                  strokeOpacity={0.32}
                  strokeWidth={1.6}
                />
              ))}
              {networkGraph.nodes.map((n) => {
                const fill = n.overall_avg_tti >= 1.5 ? '#f43f5e' : n.overall_avg_tti >= 1.3 ? '#f59e0b' : '#10b981';
                const active = hoveredCommune?.commune === n.commune;
                return (
                  <g
                    key={n.commune}
                    onMouseEnter={() => setHoveredCommune(n)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={n.x}
                      cy={n.y}
                      r={active ? 10 : 7}
                      fill={fill}
                      stroke="#ffffff"
                      strokeWidth={active ? 2 : 1}
                    />
                    <text
                      x={n.x}
                      y={n.y - 10}
                      textAnchor="middle"
                      fontSize="8.5"
                      fill="#e2e8f0"
                      fontWeight={active ? 'bold' : 'normal'}
                    >
                      {n.commune.slice(0, 12)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </HudPanel>
        </div>

        {/* Dynamic Sankey Territorial Flow Diagram */}
        <div className="lg:col-span-5">
          <HudPanel
            title="Diagramme Sankey — Répartition Territoriale"
            subtitle="Flux des 22 communes vers états de congestion & modes"
            accent="purple"
            rightSlot={<Share2 className="h-4 w-4 text-violet-400" />}
          >
            <svg viewBox="0 0 420 260" className="w-full h-64 rounded-xl bg-[#050914]">
              {/* Left Source Box */}
              <rect x="16" y="40" width="76" height="180" rx="10" fill="#0ea5e9" fillOpacity="0.25" stroke="#38bdf8" />
              <text x="54" y="126" textAnchor="middle" fill="#f8fafc" fontSize="11" fontWeight="bold">22 Communes</text>
              <text x="54" y="144" textAnchor="middle" fill="#67e8f9" fontSize="9.5">73 920 obs.</text>

              {/* Smooth Cubic Flows to 3 Tiers */}
              <path d="M 92 75 C 165 75, 175 55, 240 55" fill="none" stroke="#10b981" strokeWidth={Math.max(4, (sankeyFlows.fluid / sankeyFlows.total) * 42)} strokeOpacity="0.55" />
              <path d="M 92 130 C 165 130, 175 130, 240 130" fill="none" stroke="#f59e0b" strokeWidth={Math.max(4, (sankeyFlows.mod / sankeyFlows.total) * 42)} strokeOpacity="0.55" />
              <path d="M 92 185 C 165 185, 175 205, 240 205" fill="none" stroke="#f43f5e" strokeWidth={Math.max(4, (sankeyFlows.dense / sankeyFlows.total) * 42)} strokeOpacity="0.55" />

              {/* Middle Tiers */}
              <rect x="240" y="34" width="160" height="42" rx="8" fill="#10b981" fillOpacity="0.2" stroke="#10b981" />
              <text x="320" y="59" textAnchor="middle" fill="#a7f3d0" fontSize="11" fontWeight="bold">
                Fluide ({sankeyFlows.fluid} communes)
              </text>

              <rect x="240" y="109" width="160" height="42" rx="8" fill="#f59e0b" fillOpacity="0.2" stroke="#f59e0b" />
              <text x="320" y="134" textAnchor="middle" fill="#fde68a" fontSize="11" fontWeight="bold">
                Modéré ({sankeyFlows.mod} communes)
              </text>

              <rect x="240" y="184" width="160" height="42" rx="8" fill="#f43f5e" fillOpacity="0.2" stroke="#f43f5e" />
              <text x="320" y="209" textAnchor="middle" fill="#fecdd3" fontSize="11" fontWeight="bold">
                Critique ({sankeyFlows.dense} communes)
              </text>
            </svg>
          </HudPanel>
        </div>
      </div>

      {/* Row 2: 24h Dynamic Curve + Scatter Speed vs TTI + Model Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <HudPanel title="Courbe Barométrique 24h Casablanca" accent="cyan">
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={barometer}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                <XAxis dataKey="hour" tickFormatter={(h) => `${h}h`} tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Area type="monotone" dataKey="city_avg_speed_kmh" name="Vitesse Moy (km/h)" stroke="#06b6d4" fill="#06b6d4" fillOpacity={0.22} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </HudPanel>

        <HudPanel title="Dispersion Vitesse vs TTI (22 Communes)" accent="emerald">
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                <XAxis type="number" dataKey="speed" name="Vitesse (km/h)" tick={{ fontSize: 10 }} />
                <YAxis type="number" dataKey="tti" name="TTI" tick={{ fontSize: 10 }} />
                <ZAxis type="number" dataKey="obs" range={[40, 220]} />
                <Tooltip cursor={{ strokeDasharray: '3 3' }} />
                <Scatter name="Communes" data={scatterData} fill="#10b981" />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </HudPanel>

        <HudPanel
          title="Benchmark Comparatif Modèles IA (R² %)"
          accent="purple"
          rightSlot={<GitBranch className="h-4 w-4 text-violet-400" />}
        >
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={modelCompData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                <XAxis dataKey="model" tick={{ fontSize: 10 }} />
                <YAxis domain={[60, 100]} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="r2Pct" name="Précision R² (%)" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </HudPanel>
      </div>

      {/* Row 3: Interactive 7x24 Calendar Heatmap Grid */}
      {heatmap.length > 0 && (
        <HudPanel title="Calendrier Heatmap 7 Jours × 24 Heures (TTI Moyen Casablanca)" accent="amber">
          <div className="overflow-x-auto">
            <div className="min-w-[640px] grid grid-cols-25 gap-1 text-[10px] font-mono">
              <div />
              {Array.from({ length: 24 }, (_, h) => (
                <div key={h} className="text-center text-slate-400">{h}h</div>
              ))}
              {['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((dayLbl, dIdx) => (
                <React.Fragment key={dayLbl}>
                  <div className="font-bold text-slate-400 flex items-center">{dayLbl}</div>
                  {Array.from({ length: 24 }, (_, hIdx) => {
                    const cell = heatmap.find((c) => c.day_index === dIdx && c.hour === hIdx);
                    const lvl = cell?.congestion_level || 'FLUID';
                    const bg =
                      lvl === 'CRITICAL'
                        ? 'bg-rose-500'
                        : lvl === 'HEAVY'
                        ? 'bg-orange-500'
                        : lvl === 'MODERATE'
                        ? 'bg-amber-400'
                        : 'bg-emerald-500';
                    return (
                      <div
                        key={hIdx}
                        title={`${dayLbl} ${hIdx}h · TTI ${cell?.avg_tti?.toFixed(2) ?? '--'} · ${cell?.avg_speed_kmh ?? '--'} km/h`}
                        className={`h-5 rounded-sm ${bg} opacity-85 hover:opacity-100 transition-opacity`}
                      />
                    );
                  })}
                </React.Fragment>
              ))}
            </div>
          </div>
        </HudPanel>
      )}
    </div>
  );
};
