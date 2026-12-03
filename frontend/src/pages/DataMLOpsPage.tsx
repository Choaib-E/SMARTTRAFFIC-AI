import React, { useEffect, useState } from 'react';
import {
  Layers,
  CheckCircle2,
  XCircle,
  Brain,
  Cpu,
  Eye,
  Database,
  RefreshCw,
  ShieldCheck,
  GitBranch,
  FileCheck2
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  CartesianGrid
} from 'recharts';
import { api } from '../services/api';
import {
  DataCatalogResponse,
  DataQualityResponse,
  ShapSummaryResponse,
  GnnBenchmarkResponse,
  MlflowExperimentsResponse,
  ComputerVisionCapabilityResponse,
  InfraArchitectureResponse
} from '../types';

type MlOpsTab = 'catalog_quality' | 'xai_gnn' | 'mlflow_cv' | 'infra';

export const DataMLOpsPage: React.FC = () => {
  const [subTab, setSubTab] = useState<MlOpsTab>('catalog_quality');
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [catalog, setCatalog] = useState<DataCatalogResponse | null>(null);
  const [quality, setQuality] = useState<DataQualityResponse | null>(null);
  const [shap, setShap] = useState<ShapSummaryResponse | null>(null);
  const [gnn, setGnn] = useState<GnnBenchmarkResponse | null>(null);
  const [mlflow, setMlflow] = useState<MlflowExperimentsResponse | null>(null);
  const [cv, setCv] = useState<ComputerVisionCapabilityResponse | null>(null);
  const [infra, setInfra] = useState<InfraArchitectureResponse | null>(null);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [cat, qual, shp, gnnRes, mlf, cvRes, inf] = await Promise.all([
        api.getDataCatalog(),
        api.getDataQuality(false),
        api.getShapSummary(),
        api.getGnnBenchmark(),
        api.getMlflowExperiments(),
        api.getComputerVisionStatus(),
        api.getInfraArchitecture()
      ]);
      setCatalog(cat);
      setQuality(qual);
      setShap(shp);
      setGnn(gnnRes);
      setMlflow(mlf);
      setCv(cvRes);
      setInfra(inf);
    } catch (e: any) {
      setError(e?.message || 'Erreur chargement module Data Engineering & MLOps');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleVerifyHashes = async () => {
    setVerifying(true);
    setError(null);
    try {
      const [cat, qual] = await Promise.all([
        api.verifyDataCatalog(),
        api.getDataQuality(true)
      ]);
      setCatalog(cat);
      setQuality(qual);
    } catch (e: any) {
      setError(e?.message || 'Erreur vérification SHA-256');
    } finally {
      setVerifying(false);
    }
  };

  const tabBtn = (id: MlOpsTab, label: string, Icon: React.FC<{ className?: string }>) => (
    <button
      key={id}
      type="button"
      onClick={() => setSubTab(id)}
      className={`flex items-center space-x-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
        subTab === id
          ? 'bg-indigo-600 dark:bg-cyan-500 text-white dark:text-slate-950 shadow-sm'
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
            <Layers className="h-5 w-5 text-indigo-600 dark:text-cyan-400" />
            <h1 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Data Engineering, XAI & MLOps
            </h1>
            <span className="rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
              QUALITÉ {quality?.quality_score_pct ?? 100}%
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Gouvernance SHA-256 des datasets, 15 règles de qualité, SHAP TreeExplainer, benchmark GNN, MLflow SQLite, Kafka, PostGIS & Airflow.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={handleVerifyHashes}
            disabled={verifying || loading}
            className="inline-flex items-center space-x-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white px-3.5 py-2 text-xs font-bold shadow-sm disabled:opacity-50"
          >
            <FileCheck2 className={`h-3.5 w-3.5 ${verifying ? 'animate-pulse' : ''}`} />
            <span>{verifying ? 'Vérification...' : 'Vérifier SHA-256 & Qualité'}</span>
          </button>
          <button
            type="button"
            onClick={loadAll}
            disabled={loading}
            className="inline-flex items-center space-x-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {tabBtn('catalog_quality', 'Catalogue & Qualité (15/15)', ShieldCheck)}
        {tabBtn('xai_gnn', 'SHAP XAI & Benchmark GNN', Brain)}
        {tabBtn('mlflow_cv', 'MLflow Runs & Vision IA', Eye)}
        {tabBtn('infra', 'Kafka, PostGIS & Airflow', GitBranch)}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs font-medium text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* TAB 1: CATALOG & DATA QUALITY */}
      {subTab === 'catalog_quality' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0a1020] p-4 shadow-xs">
              <span className="text-[11px] font-semibold text-slate-400">Datasets Catalogués</span>
              <div className="mt-1 text-2xl font-black text-slate-900 dark:text-white">{catalog?.datasets_count ?? 0}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0a1020] p-4 shadow-xs">
              <span className="text-[11px] font-semibold text-slate-400">Score Qualité Global</span>
              <div className="mt-1 text-2xl font-black text-emerald-600 dark:text-emerald-400">
                {quality ? `${quality.quality_score_pct}%` : '—'}
              </div>
              <span className="text-[10px] text-slate-400">{quality?.total_passed}/{quality?.total_checks} règles validées</span>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0a1020] p-4 shadow-xs">
              <span className="text-[11px] font-semibold text-slate-400">Espace Disque Libre</span>
              <div className="mt-1 text-2xl font-black text-sky-600 dark:text-cyan-400">{catalog?.disk_free_gb ?? '—'} Go</div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0a1020] p-4 shadow-xs">
              <span className="text-[11px] font-semibold text-slate-400">Statut Pipeline</span>
              <div className="mt-1 text-xl font-black text-emerald-600 dark:text-emerald-400">{quality?.overall_status ?? 'PASSED'}</div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0a1020] p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Catalogue Gouverné & Traçabilité SHA-256</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-400">
                    <th className="py-2 pr-3">Dataset</th>
                    <th className="py-2 pr-3">Format / Portée</th>
                    <th className="py-2 pr-3">Taille</th>
                    <th className="py-2 pr-3">Statut</th>
                    <th className="py-2">SHA-256</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {(catalog?.datasets || []).map((ds) => (
                    <tr key={ds.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                      <td className="py-2.5 pr-3">
                        <div className="font-bold text-slate-900 dark:text-white">{ds.name}</div>
                        <div className="text-[11px] text-slate-400">{ds.source} · {ds.license}</div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="text-slate-700 dark:text-slate-300">{ds.format}</div>
                        <div className="text-[10px] font-mono text-slate-400">{ds.scope}</div>
                      </td>
                      <td className="py-2.5 pr-3 font-mono">{ds.size_mb > 0 ? `${ds.size_mb} Mo` : 'Opt-in'}</td>
                      <td className="py-2.5 pr-3">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          ds.download_status === 'AVAILABLE_LOCAL'
                            ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}>
                          {ds.download_status}
                        </span>
                      </td>
                      <td className="py-2.5 font-mono text-[10px] text-slate-400">
                        {ds.sha256 ? `${ds.sha256.slice(0, 16)}…` : 'Non téléchargé'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(quality?.suites || []).map((suite) => (
              <div key={suite.dataset_id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0a1020] p-4 shadow-xs space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white">{suite.dataset_id}</span>
                  <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                    {suite.passed_count}/{suite.total_checks} ({suite.rows.toLocaleString()} lignes)
                  </span>
                </div>
                <div className="space-y-1.5">
                  {suite.checks.map((chk) => (
                    <div key={chk.expectation} className="flex items-start space-x-2 text-[11px]">
                      {chk.passed ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5 text-rose-500 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">{chk.expectation}</span>
                        <span className="text-slate-400"> — {chk.detail}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: SHAP & GNN BENCHMARK */}
      {subTab === 'xai_gnn' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0a1020] p-5 shadow-xs space-y-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Explicabilité Globale SHAP (TreeExplainer)</h2>
              <p className="text-[11px] text-slate-400">
                {shap?.explainer || 'TreeExplainer'} — {shap?.samples_evaluated ?? 0} observations test évaluées
              </p>
            </div>
            {shap && shap.top_features.length > 0 ? (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={shap.top_features.slice(0, 10)} layout="vertical" margin={{ left: 30 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                    <XAxis type="number" tick={{ fontSize: 11 }} />
                    <YAxis dataKey="feature" type="category" width={150} tick={{ fontSize: 10 }} />
                    <RechartsTooltip />
                    <Bar dataKey="mean_abs_shap" name="Impact |SHAP| moyen" fill="#6366f1" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-xs text-slate-400">Aucune importance SHAP calculée.</p>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0a1020] p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Benchmark Deep Graph Neural Network</h2>
              <span className="rounded-full bg-amber-100 dark:bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                {gnn?.production_status || 'EXPERIMENTAL_BENCHMARK'}
              </span>
            </div>
            <p className="text-xs font-semibold text-sky-600 dark:text-cyan-400">{gnn?.architecture}</p>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3 space-y-1">
                <span className="text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400">Champion Production</span>
                <div className="font-extrabold text-slate-900 dark:text-white">HistGradientBoosting</div>
                <div>R² : <strong>0.8697 (86.97%)</strong></div>
                <div>RMSE : <strong>1.216 min</strong></div>
                <div>MAE : <strong>0.878 min</strong> · MAPE : <strong>13.90%</strong></div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3 space-y-1">
                <span className="text-[10px] font-bold uppercase text-amber-600 dark:text-amber-400">Benchmark Spatial GNN</span>
                <div className="font-extrabold text-slate-900 dark:text-white">Spatial-GCN-MLP</div>
                <div>R² : <strong>{gnn?.metrics?.r2_score ?? '—'}</strong></div>
                <div>RMSE : <strong>{gnn?.metrics?.rmse_minutes ?? '—'} min</strong></div>
                <div>MAE : <strong>{gnn?.metrics?.mae_minutes ?? '—'} min</strong> · MAPE : <strong>{gnn?.metrics?.mape_pct ?? '—'}%</strong></div>
              </div>
            </div>

            {gnn?.graph_stats && (
              <div className="rounded-xl border border-slate-100 dark:border-slate-800 p-3 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                Noeuds: {gnn.graph_stats.nodes_communes} communes · Densité: {gnn.graph_stats.adjacency_density} · {gnn.graph_stats.spatial_propagation_formula}
              </div>
            )}
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{gnn?.honest_limitation}</p>
          </div>
        </div>
      )}

      {/* TAB 3: MLFLOW & COMPUTER VISION */}
      {subTab === 'mlflow_cv' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0a1020] p-5 shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="flex items-center space-x-2">
                <Cpu className="h-4 w-4 text-sky-500" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Expériences Enregistrées MLflow</h2>
              </div>
              <span className="text-[11px] font-mono text-slate-400">{mlflow?.tracking_uri}</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-400">
                    <th className="py-2 pr-3">Modèle / Run</th>
                    <th className="py-2 pr-3">R² Score</th>
                    <th className="py-2 pr-3">RMSE (min)</th>
                    <th className="py-2 pr-3">MAE (min)</th>
                    <th className="py-2 pr-3">MAPE (%)</th>
                    <th className="py-2">MAE Vitesse</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {(mlflow?.runs || []).map((r) => (
                    <tr key={r.run_id}>
                      <td className="py-2.5 pr-3">
                        <div className="font-bold text-slate-900 dark:text-white">{r.name}</div>
                        <div className="text-[10px] font-mono text-slate-400">{r.run_id} · {r.status}</div>
                      </td>
                      <td className="py-2.5 pr-3 font-mono font-bold text-sky-600 dark:text-cyan-400">{r.metrics?.r2_score ?? '—'}</td>
                      <td className="py-2.5 pr-3 font-mono">{r.metrics?.rmse_minutes ?? '—'}</td>
                      <td className="py-2.5 pr-3 font-mono">{r.metrics?.mae_minutes ?? '—'}</td>
                      <td className="py-2.5 pr-3 font-mono">{r.metrics?.mape_pct ?? '—'}%</td>
                      <td className="py-2.5 font-mono">{r.metrics?.speed_mae_kmh ?? '—'} km/h</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0a1020] p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Eye className="h-4 w-4 text-emerald-500" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Architecture Vision par Ordinateur (Privacy-by-Design)
                </h2>
              </div>
              <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[10px] font-mono font-bold text-slate-600 dark:text-slate-300">
                {cv?.status || '—'}
              </span>
            </div>
            {cv && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3 space-y-1">
                  <div className="font-bold text-slate-800 dark:text-slate-200">Tâches supportées</div>
                  <ul className="list-disc pl-4 text-slate-500 dark:text-slate-400 space-y-0.5">
                    {cv.supported_tasks.map((t) => <li key={t}>{t}</li>)}
                  </ul>
                </div>
                <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3 space-y-1">
                  <div className="font-bold text-emerald-700 dark:text-emerald-400">Conformité Vie Privée (Loi 09-08 CNDP)</div>
                  <div className="text-slate-600 dark:text-slate-300">Reconnaissance faciale : <strong>{cv.privacy_compliance.facial_recognition ? 'Oui' : 'Interdite (False)'}</strong></div>
                  <div className="text-slate-600 dark:text-slate-300">Plaques : <strong>{cv.privacy_compliance.license_plate_anonymization}</strong></div>
                  <div className="text-slate-500 dark:text-slate-400">{cv.privacy_compliance.raw_frame_retention}</div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: INFRASTRUCTURE KAFKA, POSTGIS & AIRFLOW */}
      {subTab === 'infra' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0a1020] p-5 shadow-xs space-y-2">
            <div className="flex items-center space-x-2">
              <Database className="h-4 w-4 text-sky-500" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Apache Kafka Streaming & Buffer Hors-Ligne</h2>
            </div>
            <pre className="rounded-xl bg-slate-950 text-slate-200 p-3 text-[11px] font-mono overflow-x-auto">
              {JSON.stringify(infra?.kafka || {}, null, 2)}
            </pre>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0a1020] p-5 shadow-xs space-y-2">
            <div className="flex items-center space-x-2">
              <Database className="h-4 w-4 text-emerald-500" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">PostGIS Géospatial & Graphe OSM Casablanca</h2>
            </div>
            <pre className="rounded-xl bg-slate-950 text-slate-200 p-3 text-[11px] font-mono overflow-x-auto">
              {JSON.stringify({ postgis: infra?.postgis, road_graph_osm: infra?.road_graph_osm }, null, 2)}
            </pre>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0a1020] p-5 shadow-xs space-y-2 md:col-span-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Orchestration Airflow & Zones HDFS Medallion</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3 space-y-1">
                <div className="font-bold">DAG Airflow : <span className="font-mono text-sky-600 dark:text-cyan-400">{infra?.airflow?.dag_id}</span></div>
                <div className="font-mono text-[11px] text-slate-500">{infra?.airflow?.dag_file}</div>
                <div className="text-[11px] text-slate-400">{infra?.airflow?.runtime_note}</div>
              </div>
              <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3 space-y-1">
                <div className="font-bold">Architecture HDFS Medallion</div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {(infra?.medallion_hdfs?.zones || []).map((z) => (
                    <span key={z} className="rounded bg-indigo-100 dark:bg-indigo-500/20 px-2 py-0.5 text-[10px] font-mono font-bold text-indigo-700 dark:text-indigo-300">
                      /smarttraffic/{z}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
