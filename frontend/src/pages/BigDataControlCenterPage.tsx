import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  HardDrive,
  Layers,
  Radio,
  RefreshCw,
  Server,
  Sparkles,
  Workflow
} from 'lucide-react';
import { api } from '../services/api';
import { DataOriginBadge, HudPanel } from '../components/ui';

type StageKey = 'sources' | 'kafka' | 'hdfs' | 'spark' | 'ml' | 'api' | 'dashboard';
type ServiceStatusBadge = 'LIVE' | 'ONLINE' | 'BUFFER' | 'OFFLINE' | 'ERROR';

function formatTimeFr(iso?: string): string {
  if (!iso) return '--:--:--';
  try {
    return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch {
    return '--:--:--';
  }
}

const STATUS_PILL_STYLE: Record<ServiceStatusBadge, string> = {
  LIVE: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35',
  ONLINE: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35',
  BUFFER: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35',
  OFFLINE: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-400/35',
  ERROR: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35'
};

export const BigDataControlCenterPage: React.FC = () => {
  const [telemetry, setTelemetry] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedStage, setSelectedStage] = useState<StageKey>('hdfs');

  const fetchTelemetry = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getBigDataTelemetry();
      setTelemetry(data);
    } catch (e: any) {
      setError(e?.message || 'Impossible de joindre /api/admin/bigdata-telemetry');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTelemetry();
  }, [fetchTelemetry]);

  const hdfs = telemetry?.hdfs;
  const yarn = telemetry?.yarn;
  const spark = telemetry?.spark;
  const hive = telemetry?.hive;
  const kafka = telemetry?.kafka;
  const mapreduce = telemetry?.mapreduce;

  const medallionZones: { zone: string; path: string; role: string }[] = useMemo(
    () =>
      hdfs?.medallion_zones || [
        { zone: 'RAW', path: '/smarttraffic/raw', role: 'Sources brutes (Waze Excel, NARSA, Météo, OSM, GTFS)' },
        { zone: 'BRONZE', path: '/smarttraffic/bronze', role: 'Ingestion normalisée & contrôle schéma' },
        { zone: 'SILVER', path: '/smarttraffic/silver', role: 'Nettoyage Spark Parquet Snappy & géolocalisation' },
        { zone: 'GOLD', path: '/smarttraffic/gold', role: 'Agrégations communes 7j×24h & TTI' },
        { zone: 'ANALYTICS', path: '/smarttraffic/analytics', role: 'Tableaux Hive, KPI territoriaux & exports' },
        { zone: 'ML', path: '/smarttraffic/ml', role: 'Features cycliques, SHAP & artefacts HistGB' }
      ],
    [hdfs]
  );

  const STAGES: {
    id: StageKey;
    label: string;
    sub: string;
    x: number;
    status: ServiceStatusBadge;
    modeNote: string;
  }[] = [
    { id: 'sources', label: 'Sources', sub: 'Waze 74k · OSM · GTFS', x: 60, status: 'ONLINE', modeNote: 'Réel local' },
    {
      id: 'kafka',
      label: 'Kafka',
      sub: kafka?.live_verified ? 'Broker 9092 Up' : `Buffer (${kafka?.buffered_events_count ?? 0} evts)`,
      x: 175,
      status: error ? 'ERROR' : kafka?.live_verified ? 'LIVE' : 'BUFFER',
      modeNote: kafka?.live_verified ? 'Streaming Live' : 'Mode Tampon JSONL'
    },
    {
      id: 'hdfs',
      label: 'HDFS',
      sub: hdfs?.live_verified ? `${hdfs.blocks_total ?? '--'} blocs · ${hdfs.files_total ?? '--'} fich.` : 'Hors-ligne',
      x: 290,
      status: error ? 'ERROR' : hdfs?.live_verified ? 'LIVE' : 'OFFLINE',
      modeNote: hdfs?.live_verified ? 'Cluster Actif' : 'Manifeste Local'
    },
    {
      id: 'spark',
      label: 'Spark / YARN',
      sub: spark?.live_verified ? `${spark.alive_workers} worker · ${spark.total_cores} cœurs` : 'Offline',
      x: 405,
      status: error ? 'ERROR' : spark?.live_verified ? 'ONLINE' : 'OFFLINE',
      modeNote: spark?.live_verified ? 'Worker Actif' : 'Repli Parquet'
    },
    { id: 'ml', label: 'ML / SHAP', sub: 'HistGB R² 87%', x: 520, status: 'ONLINE', modeNote: 'Inférence Active' },
    { id: 'api', label: 'FastAPI', sub: '9 routeurs + WS', x: 635, status: error ? 'ERROR' : 'LIVE', modeNote: 'REST + WebSocket' },
    { id: 'dashboard', label: 'Cockpit', sub: '2D/3D Hybride', x: 750, status: 'LIVE', modeNote: 'Temps Réel UI' }
  ];

  const stageDetail: Record<StageKey, { title: string; badge: ServiceStatusBadge; items: { k: string; v: string }[] }> = {
    sources: {
      title: '1. Sources de Données Hétérogènes',
      badge: 'ONLINE',
      items: [
        { k: 'Waze Casablanca', v: '73 920 profils (22 communes)' },
        { k: 'OpenStreetMap Maroc', v: '244.8 Mo PBF (250 parkings, 1 633 nœuds)' },
        { k: 'GTFS & Environnement', v: '6 lignes · 154 stations · Open-Meteo & CAMS' }
      ]
    },
    kafka: {
      title: '2. Ingestion Streaming Apache Kafka',
      badge: kafka?.live_verified ? 'LIVE' : 'BUFFER',
      items: [
        { k: 'Statut sonde (:9092)', v: kafka?.live_verified ? 'ONLINE (Broker actif)' : 'BUFFER_REPLI (Tampon JSONL actif)' },
        { k: 'Topics gérés (6)', v: (kafka?.topics || []).join(', ') || 'traffic, weather, accident, citizen, transport, sensor' },
        { k: 'Événements en tampon', v: `${kafka?.buffered_events_count ?? 0} ligne(s) auditables` },
        { k: 'Latence sonde', v: kafka?.latency_ms != null ? `${kafka.latency_ms} ms` : 'Timeout repli (0.6s)' }
      ]
    },
    hdfs: {
      title: '3. Data Lake Hadoop HDFS 2.9.2 Medallion',
      badge: hdfs?.live_verified ? 'LIVE' : 'OFFLINE',
      items: [
        { k: 'État NameNode (:9870)', v: `${hdfs?.fs_state || 'N/D'} (${hdfs?.live_datanodes ?? 0} DataNode actif)` },
        { k: 'Blocs / Fichiers', v: `${hdfs?.blocks_total ?? '--'} blocs · ${hdfs?.files_total ?? '--'} fichiers` },
        {
          k: 'Stockage HDFS',
          v: `${hdfs?.capacity_used_mb ?? '--'} Mo utilisés / ${hdfs?.capacity_total_gb ?? '--'} Go (${hdfs?.capacity_used_pct ?? '--'}%)`
        },
        { k: 'Latence sonde JMX', v: hdfs?.latency_ms != null ? `${hdfs.latency_ms} ms` : 'Indisponible' }
      ]
    },
    spark: {
      title: '4. Apache Spark 2.4.3, YARN & Hive',
      badge: spark?.live_verified ? 'ONLINE' : 'OFFLINE',
      items: [
        { k: 'Spark Master (:8080)', v: spark?.live_verified ? `ONLINE (${spark.alive_workers} worker · ${spark.total_cores} cœurs)` : 'OFFLINE' },
        {
          k: 'YARN RM (:8088)',
          v: `${yarn?.resources?.vcores ?? '--'} vCores · ${yarn?.resources?.total_memory_mb ?? '--'} Mo RAM · ${yarn?.resources?.apps_completed ?? 0} jobs`
        },
        { k: 'Hive / MapReduce', v: `Hive ${hive?.status || 'N/D'} · MapReduce ${mapreduce?.aggregations_produced ?? 528} agrégats` }
      ]
    },
    ml: {
      title: '5. Machine Learning & Explicabilité SHAP',
      badge: 'ONLINE',
      items: [
        { k: 'Champion Production', v: 'HistGradientBoosting (R² 0.8697 · MAE 0.878 min · RMSE 1.216 min)' },
        { k: 'Benchmark & XAI', v: 'SHAP TreeExplainer (500 éch.) · MLflow SQLite · Spatial-GCN (R² 0.7893)' }
      ]
    },
    api: {
      title: '6. Backend FastAPI REST & WebSocket',
      badge: error ? 'ERROR' : 'LIVE',
      items: [
        { k: 'Routeurs REST', v: '9 routeurs (/auth, /traffic, /predictions, /routes, /smart-city, /admin...)' },
        { k: 'Flux temps réel', v: 'WebSocket /api/traffic/ws' }
      ]
    },
    dashboard: {
      title: '7. Cockpit Smart City 2D/3D',
      badge: 'LIVE',
      items: [
        { k: 'Cartographie Hybride', v: 'MapLibre GL 2D/3D + ESRI Satellite/Labels + 6 lignes GTFS + véhicules' },
        { k: 'Dernière télémétrie', v: formatTimeFr(telemetry?.timestamp) }
      ]
    }
  };

  const servicesCards: {
    name: string;
    subtitle: string;
    port: string;
    badge: ServiceStatusBadge;
    latencyMs?: number | null;
    checkedAt?: string;
    metricLine: string;
    Icon: React.FC<{ className?: string }>;
  }[] = [
    {
      name: 'HDFS NameNode',
      subtitle: hdfs?.fs_state || 'FSNamesystemState',
      port: '9870',
      badge: hdfs?.live_verified ? 'ONLINE' : 'OFFLINE',
      latencyMs: hdfs?.latency_ms,
      checkedAt: hdfs?.checked_at,
      metricLine: hdfs?.live_verified ? `${hdfs.blocks_total ?? 0} blocs · ${hdfs.files_total ?? 0} fichiers` : 'Manifeste local',
      Icon: HardDrive
    },
    {
      name: 'YARN ResourceManager',
      subtitle: `${yarn?.resources?.total_nodes ?? 0} nœud(s) actif(s)`,
      port: '8088',
      badge: yarn?.live_verified ? 'ONLINE' : 'OFFLINE',
      latencyMs: yarn?.latency_ms,
      checkedAt: yarn?.checked_at,
      metricLine: `${yarn?.resources?.vcores ?? '--'} vCores · ${yarn?.resources?.available_memory_mb ?? '--'} Mo libres`,
      Icon: Cpu
    },
    {
      name: 'Spark Master',
      subtitle: spark?.engine || 'Spark 2.4.3',
      port: '8080',
      badge: spark?.live_verified ? 'ONLINE' : 'OFFLINE',
      latencyMs: spark?.latency_ms,
      checkedAt: spark?.checked_at,
      metricLine: spark?.live_verified ? `${spark.alive_workers} worker · ${spark.total_cores} cœurs` : 'Hors-ligne',
      Icon: Sparkles
    },
    {
      name: 'Hive / MapReduce',
      subtitle: `DB ${hive?.database || 'smarttraffic_db'}`,
      port: '10000',
      badge: hive?.live_verified ? 'ONLINE' : 'BUFFER',
      latencyMs: hive?.latency_ms,
      checkedAt: hive?.checked_at,
      metricLine: `${mapreduce?.aggregations_produced ?? 528} agrégats MapReduce`,
      Icon: Server
    },
    {
      name: 'Apache Kafka',
      subtitle: `${kafka?.topics?.length ?? 6} topics événementiels`,
      port: '9092',
      badge: kafka?.live_verified ? 'LIVE' : 'BUFFER',
      latencyMs: kafka?.latency_ms,
      checkedAt: kafka?.checked_at,
      metricLine: kafka?.live_verified
        ? 'Broker streaming actif'
        : `Repli tampon (${kafka?.buffered_events_count ?? 0} évts)`,
      Icon: Radio
    }
  ];

  const hdfsUsedPct = typeof hdfs?.capacity_used_pct === 'number' ? Math.min(100, Math.max(0.5, hdfs.capacity_used_pct)) : 0;

  return (
    <div className="space-y-4 pb-24 md:pb-6">
      {/* Header Professionnel Translucide */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-500/25 bg-white/88 dark:bg-[#070d1c]/88 backdrop-blur-xl px-4 py-3.5 shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-indigo-600 to-cyan-500 text-white shadow">
            <Workflow className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight truncate">
                Big Data Flow & Supervision Cluster — Casablanca
              </h1>
              <DataOriginBadge
                origin={hdfs?.live_verified ? 'REAL' : 'HISTORICAL'}
                label={hdfs?.live_verified ? 'Sondes JMX/REST Live' : 'Mode Repli Local'}
              />
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
              Sources → Kafka → HDFS Medallion → Spark / YARN → ML / SHAP → FastAPI → Cockpit
              {telemetry?.timestamp ? ` · Dernière sonde : ${formatTimeFr(telemetry.timestamp)}` : ''}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchTelemetry}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white px-3.5 py-2 text-xs font-bold shadow transition-all"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'Sondage...' : 'Sonder Cluster'}</span>
        </button>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50/95 dark:bg-rose-950/60 p-3.5 flex items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-200">
          <span className="flex items-center gap-2 font-semibold">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </span>
          <button type="button" onClick={fetchTelemetry} className="underline font-bold">
            Réessayer
          </button>
        </div>
      )}

      {/* A. PIPELINE BIG DATA ANIMÉ */}
      <HudPanel
        title="Pipeline End-to-End (Cliquer une étape pour inspecter)"
        subtitle="Flux animé · Distinction temps réel (LIVE/ONLINE) vs repli auditable (BUFFER/OFFLINE)"
        accent="cyan"
      >
        <div className="overflow-x-auto pb-1">
          <svg viewBox="0 0 810 175" className="min-w-[680px] w-full h-44 rounded-xl bg-[#050914] hud-grid-bg">
            <defs>
              <linearGradient id="pipeGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#06b6d4" />
                <stop offset="50%" stopColor="#8b5cf6" />
                <stop offset="100%" stopColor="#10b981" />
              </linearGradient>
            </defs>

            {/* Ligne dorsale et flux animé */}
            <line x1="60" y1="84" x2="750" y2="84" stroke="#1e293b" strokeWidth="6" strokeLinecap="round" />
            <line
              x1="60"
              y1="84"
              x2="750"
              y2="84"
              stroke="url(#pipeGrad)"
              strokeWidth="3"
              strokeDasharray="10 8"
              strokeLinecap="round"
            >
              <animate attributeName="stroke-dashoffset" from="36" to="0" dur="1.3s" repeatCount="indefinite" />
            </line>

            {/* Particules de données animées */}
            {[0, 0.45, 0.9].map((beginSec, i) => (
              <circle key={i} r="3.8" fill="#22d3ee" cy="84">
                <animate attributeName="cx" values="60;750" dur="3.6s" begin={`${beginSec}s`} repeatCount="indefinite" />
              </circle>
            ))}

            {STAGES.map((st) => {
              const isSel = selectedStage === st.id;
              const strokeCol =
                st.status === 'ERROR'
                  ? '#f43f5e'
                  : st.status === 'LIVE' || st.status === 'ONLINE'
                  ? '#10b981'
                  : '#f59e0b';
              return (
                <g key={st.id} onClick={() => setSelectedStage(st.id)} className="cursor-pointer">
                  <rect
                    x={st.x - 48}
                    y="38"
                    width="96"
                    height="92"
                    rx="14"
                    fill={isSel ? '#0f2042' : '#091124'}
                    stroke={isSel ? '#00f0ff' : strokeCol}
                    strokeWidth={isSel ? 2.4 : 1.5}
                  />
                  {/* Badge statut */}
                  <rect x={st.x - 24} y="45" width="48" height="14" rx="7" fill={strokeCol} fillOpacity="0.2" />
                  <text x={st.x} y="55" textAnchor="middle" fill={strokeCol} fontSize="7.5" fontWeight="bold">
                    {st.status}
                  </text>
                  <text x={st.x} y="80" textAnchor="middle" fill="#f8fafc" fontSize="11" fontWeight="bold">
                    {st.label}
                  </text>
                  <text x={st.x} y="97" textAnchor="middle" fill="#94a3b8" fontSize="7.5">
                    {st.sub}
                  </text>
                  <text x={st.x} y="114" textAnchor="middle" fill="#64748b" fontSize="7">
                    {st.modeNote}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </HudPanel>

      {/* B. INSPECTEUR ÉTAPE + TABLEAU DE BORD HDFS DATA LAKE & MEDALLION */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Inspecteur de l'étape cliquée */}
        <div className="lg:col-span-5">
          <HudPanel
            title={stageDetail[selectedStage].title}
            accent="purple"
            rightSlot={
              <span className={`px-2 py-0.5 rounded-full border text-[10px] font-mono font-bold ${STATUS_PILL_STYLE[stageDetail[selectedStage].badge]}`}>
                {stageDetail[selectedStage].badge}
              </span>
            }
            className="h-full"
          >
            <div className="space-y-2 text-xs">
              {stageDetail[selectedStage].items.map((item) => (
                <div
                  key={item.k}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 rounded-xl bg-slate-100/90 dark:bg-white/5 px-3 py-2.5"
                >
                  <span className="text-slate-600 dark:text-slate-400 font-medium">{item.k}</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white sm:text-right">{item.v}</span>
                </div>
              ))}
            </div>
          </HudPanel>
        </div>

        {/* Tableau de bord HDFS Data Lake */}
        <div className="lg:col-span-7">
          <HudPanel
            title="HDFS Data Lake — État NameNode & Stockage"
            subtitle={`Cluster ${telemetry?.cluster_name || 'smarttraffic-hadoop-spark'} · Réplication ×${hdfs?.replication_factor ?? 1} · Bloc ${hdfs?.block_size_mb ?? 128} Mo`}
            accent="cyan"
            rightSlot={
              <span
                className={`px-2 py-0.5 rounded-full border text-[10px] font-mono font-bold ${
                  STATUS_PILL_STYLE[hdfs?.live_verified ? 'ONLINE' : 'OFFLINE']
                }`}
              >
                {hdfs?.fs_state || (hdfs?.live_verified ? 'Operational' : 'OFFLINE')}
              </span>
            }
            className="h-full"
          >
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                <div className="rounded-xl bg-slate-100/90 dark:bg-white/5 p-2.5">
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">Blocs HDFS</div>
                  <div className="text-base font-black font-mono text-slate-900 dark:text-white">
                    {hdfs?.blocks_total ?? '—'}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-100/90 dark:bg-white/5 p-2.5">
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">Fichiers HDFS</div>
                  <div className="text-base font-black font-mono text-sky-600 dark:text-cyan-400">
                    {hdfs?.files_total ?? '—'}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-100/90 dark:bg-white/5 p-2.5">
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">Espace utilisé</div>
                  <div className="text-base font-black font-mono text-emerald-600 dark:text-emerald-400">
                    {hdfs?.capacity_used_mb != null ? `${hdfs.capacity_used_mb} Mo` : '—'}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-100/90 dark:bg-white/5 p-2.5">
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">Capacité totale</div>
                  <div className="text-base font-black font-mono text-slate-900 dark:text-white">
                    {hdfs?.capacity_total_gb != null ? `${hdfs.capacity_total_gb} Go` : '—'}
                  </div>
                </div>
              </div>

              {/* Barre d'utilisation HDFS réelle */}
              <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-slate-900/50 p-3 space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-slate-700 dark:text-slate-200">
                    Occupation Data Lake HDFS ({hdfs?.live_datanodes ?? 0} DataNode actif)
                  </span>
                  <span className="font-mono font-bold text-cyan-600 dark:text-cyan-400">
                    {hdfs?.capacity_used_pct != null ? `${hdfs.capacity_used_pct} %` : 'N/D'}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-500 via-sky-500 to-emerald-500 transition-all duration-500"
                    style={{ width: `${hdfsUsedPct}%` }}
                  />
                </div>
                <div className="flex justify-between text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                  <span>Utilisé : {hdfs?.capacity_used_mb ?? '—'} Mo</span>
                  <span>Disponible : {hdfs?.capacity_remaining_gb ?? '—'} Go</span>
                </div>
              </div>
            </div>
          </HudPanel>
        </div>
      </div>

      {/* Zones Medallion HDFS */}
      <HudPanel
        title="Architecture HDFS Medallion (6 Zones)"
        subtitle="Organisation hiérarchique du Data Lake /smarttraffic"
        accent="blue"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2.5">
          {medallionZones.map((mz) => (
            <div
              key={mz.zone}
              className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/90 dark:bg-white/5 p-3 space-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-xs font-extrabold text-sky-700 dark:text-cyan-300">
                  <Layers className="h-3.5 w-3.5" />
                  {mz.zone}
                </span>
                <Database className="h-3 w-3 text-slate-400" />
              </div>
              <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate" title={mz.path}>
                {mz.path}
              </div>
              <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-snug">{mz.role}</p>
            </div>
          ))}
        </div>
      </HudPanel>

      {/* C. SUPERVISION DES 5 SERVICES BACKEND EN DIRECT */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {servicesCards.map(({ name, subtitle, port, badge, latencyMs, checkedAt, metricLine, Icon }) => {
          const isOk = badge === 'ONLINE' || badge === 'LIVE';
          return (
            <HudPanel key={name} accent={isOk ? 'emerald' : badge === 'BUFFER' ? 'amber' : 'rose'}>
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon className={`h-4 w-4 shrink-0 ${isOk ? 'text-emerald-500' : 'text-amber-500'}`} />
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">{name}</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full border text-[9px] font-mono font-bold shrink-0 ${STATUS_PILL_STYLE[badge]}`}>
                    {badge}
                  </span>
                </div>

                <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate">{subtitle}</div>
                <div className="text-[11px] font-mono font-bold text-slate-900 dark:text-white truncate">{metricLine}</div>

                <div className="pt-2 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400">
                  <span>Port :{port}</span>
                  <span>{latencyMs != null ? `${latencyMs} ms` : '— ms'}</span>
                </div>

                <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    {isOk ? (
                      <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                    ) : (
                      <Activity className="h-3 w-3 text-amber-500" />
                    )}
                    {isOk ? 'Disponible' : badge === 'BUFFER' ? 'Mode tampon' : 'Indisponible'}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Clock className="h-3 w-3" />
                    {formatTimeFr(checkedAt || telemetry?.timestamp)}
                  </span>
                </div>
              </div>
            </HudPanel>
          );
        })}
      </div>
    </div>
  );
};
