import React, { useEffect, useState } from 'react';
import {
  Brain,
  CheckCircle2,
  Cpu,
  Eye,
  FileCheck2,
  GitBranch,
  Layers,
  RefreshCw,
  ShieldCheck
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts';
import { api } from '../services/api';
import {
  ComputerVisionCapabilityResponse,
  DataCatalogResponse,
  DataQualityResponse,
  GnnBenchmarkResponse,
  InfraArchitectureResponse,
  MlflowExperimentsResponse,
  ShapSummaryResponse
} from '../types';
import { DataOriginBadge, HudPanel } from '../components/ui';

export const DataMLOpsPage: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<DataCatalogResponse | null>(null);
  const [quality, setQuality] = useState<DataQualityResponse | null>(null);
  const [shap, setShap] = useState<ShapSummaryResponse | null>(null);
  const [gnn, setGnn] = useState<GnnBenchmarkResponse | null>(null);
  const [mlflow, setMlflow] = useState<MlflowExperimentsResponse | null>(null);
  const [cv, setCv] = useState<ComputerVisionCapabilityResponse | null>(null);
  const [infra, setInfra] = useState<InfraArchitectureResponse | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [c, q, s, g, m, cvR, i] = await Promise.all([
        api.getDataCatalog(),
        api.getDataQuality(false),
        api.getShapSummary(),
        api.getGnnBenchmark(),
        api.getMlflowExperiments(),
        api.getComputerVisionStatus(),
        api.getInfraArchitecture()
      ]);
      setCatalog(c);
      setQuality(q);
      setShap(s);
      setGnn(g);
      setMlflow(m);
      setCv(cvR);
      setInfra(i);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const verifySha = async () => {
    setVerifying(true);
    setVerifyError(null);
    try {
      const [c, q] = await Promise.all([api.verifyDataCatalog(), api.getDataQuality(true)]);
      setCatalog(c);
      setQuality(q);
    } catch (e: any) {
      setVerifyError(e?.message || 'Erreur vérification administrateur');
    } finally {
      setVerifying(false);
    }
  };

  const scorePct = quality?.quality_score_pct ?? 100;
  const strokeDash = 2 * Math.PI * 38;
  const strokeOffset = strokeDash * (1 - scorePct / 100);

  const mlflowChartData = (mlflow?.runs || []).map((r) => ({
    name: r.name.replace('Hist_Gradient_Boosting', 'HistGB').replace('_Baseline', ''),
    r2: Number(((r.metrics?.r2_score ?? 0) * 100).toFixed(2)),
    rmse: r.metrics?.rmse_minutes ?? 0
  }));

  return (
    <div className="space-y-4 pb-24 md:pb-6">
      {/* Header */}
      {verifyError && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 px-4 py-2.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
          {verifyError}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-500/30 bg-white dark:bg-[#070d1c]/95 px-4 py-3.5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-indigo-500 to-purple-600 text-white">
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                Data Governance, XAI & MLOps Studio
              </h1>
              <DataOriginBadge origin="REAL" label={`Qualité ${scorePct}% (${quality?.total_passed ?? 15}/${quality?.total_checks ?? 15})`} />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Visualisation des 7 datasets SHA-256, jauge qualité, MLflow runs, SHAP & graphe infrastructure
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={verifySha}
            disabled={verifying || loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 text-xs font-bold shadow"
          >
            <FileCheck2 className="h-3.5 w-3.5" />
            <span>{verifying ? 'Vérification...' : 'Vérifier SHA-256'}</span>
          </button>
          <button
            type="button"
            onClick={loadAll}
            disabled={loading}
            className="rounded-xl border border-slate-200 dark:border-white/10 p-1.5 text-slate-500"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Top Visual Row: Radial Quality Gauge + Dataset Lineage Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4">
          <HudPanel title="Jauge Qualité Données" accent="emerald">
            <div className="flex items-center justify-around py-2">
              <svg width="104" height="104" viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="38" fill="none" stroke="#1e293b" strokeWidth="9" />
                <circle
                  cx="50"
                  cy="50"
                  r="38"
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="9"
                  strokeDasharray={strokeDash}
                  strokeDashoffset={strokeOffset}
                  strokeLinecap="round"
                  transform="rotate(-90 50 50)"
                />
                <text x="50" y="54" textAnchor="middle" fill="#10b981" fontSize="16" fontWeight="bold" fontFamily="monospace">
                  {scorePct}%
                </text>
              </svg>
              <div className="space-y-1.5 text-xs">
                <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  <span>{quality?.total_passed ?? 15} / {quality?.total_checks ?? 15} règles OK</span>
                </div>
                <div className="text-slate-400">Disque libre : <strong className="text-cyan-400">{catalog?.disk_free_gb ?? '--'} Go</strong></div>
                <div className="text-slate-400">Datasets actifs : <strong>{catalog?.datasets_count ?? 7}</strong></div>
              </div>
            </div>
          </HudPanel>
        </div>

        <div className="lg:col-span-8">
          <HudPanel title="Lignée Visuelle des Datasets (SHA-256)" accent="cyan">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {(catalog?.datasets || []).map((ds) => {
                const avail = ds.download_status === 'AVAILABLE_LOCAL';
                return (
                  <div
                    key={ds.id}
                    className={`rounded-xl border p-2.5 text-xs ${
                      avail
                        ? 'border-emerald-500/30 bg-emerald-500/5'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-white/5'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-bold text-slate-900 dark:text-white truncate">{ds.name}</span>
                      <span className={`h-2 w-2 rounded-full shrink-0 ${avail ? 'bg-emerald-400' : 'bg-slate-400'}`} />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10px] font-mono text-slate-400">
                      <span>{ds.size_mb > 0 ? `${ds.size_mb} Mo` : 'OPT-IN'}</span>
                      <span>{ds.sha256 ? ds.sha256.slice(0, 10) : 'non téléchargé'}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </HudPanel>
        </div>
      </div>

      {/* Middle Row: SHAP XAI Chart + MLflow Experiments Visual Benchmark */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <HudPanel
          title="Explicabilité Globale SHAP (TreeExplainer)"
          subtitle="Variables dominantes sur HistGradientBoosting"
          accent="purple"
          rightSlot={<Brain className="h-4 w-4 text-violet-400" />}
        >
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={(shap?.top_features || []).slice(0, 8)} layout="vertical" margin={{ left: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                <XAxis type="number" tick={{ fontSize: 10 }} />
                <YAxis dataKey="feature" type="category" width={145} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="mean_abs_shap" name="Impact |SHAP|" fill="#8b5cf6" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </HudPanel>

        <HudPanel
          title="MLflow SQLite Runs & Benchmark GNN"
          subtitle={mlflow?.tracking_uri || 'sqlite:///machine_learning/mlflow.db'}
          accent="blue"
          rightSlot={<Cpu className="h-4 w-4 text-sky-400" />}
        >
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={mlflowChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis domain={[60, 100]} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="r2" name="R² Score (%)" fill="#06b6d4" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] rounded-xl bg-amber-500/10 border border-amber-500/25 px-3 py-1.5">
            <span className="font-bold text-amber-500">Spatial-GCN-MLP (k=4)</span>
            <span className="font-mono">R² {gnn?.metrics?.r2_score ?? '--'} · RMSE {gnn?.metrics?.rmse_minutes ?? '--'}m</span>
          </div>
        </HudPanel>
      </div>

      {/* Bottom Compact Visual Row: Privacy CV & Infra */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <HudPanel
          title="Vision par Ordinateur (Privacy-by-Design)"
          subtitle={cv?.status || 'ARCHITECTURE_READY'}
          accent="emerald"
          rightSlot={<Eye className="h-4 w-4 text-emerald-400" />}
        >
          <div className="flex flex-wrap gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 font-bold text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5" /> Reconnaissance faciale désactivée
            </span>
            <span className="rounded-lg bg-white/5 border border-white/10 px-2.5 py-1 font-mono">
              ROI Plaques: Floutage RAM 0s
            </span>
          </div>
        </HudPanel>

        <HudPanel
          title="Connecteurs Airflow, PostGIS & Kafka"
          subtitle={`Graphe OSM : ${infra?.road_graph_osm?.nodes_count ?? 1633} nœuds / ${infra?.road_graph_osm?.edges_count ?? 1200} arêtes`}
          accent="cyan"
          rightSlot={<GitBranch className="h-4 w-4 text-cyan-400" />}
        >
          <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
            {(infra?.medallion_hdfs?.zones || []).map((z) => (
              <span key={z} className="rounded bg-cyan-500/15 border border-cyan-500/30 px-2 py-0.5 text-cyan-300">
                /smarttraffic/{z}
              </span>
            ))}
          </div>
        </HudPanel>
      </div>
    </div>
  );
};
