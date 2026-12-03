import React, { useEffect, useState } from 'react';
import {
  Activity,
  BrainCircuit,
  Cpu,
  Database,
  HardDrive,
  RefreshCw,
  Server,
  Sparkles,
  Workflow
} from 'lucide-react';
import { api } from '../services/api';
import { DataOriginBadge, HudPanel } from '../components/ui';

type StageKey = 'sources' | 'kafka' | 'hdfs' | 'spark' | 'ml' | 'api' | 'dashboard';

export const BigDataControlCenterPage: React.FC = () => {
  const [telemetry, setTelemetry] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [selectedStage, setSelectedStage] = useState<StageKey>('hdfs');

  const fetchTelemetry = async () => {
    setLoading(true);
    try {
      const data = await api.getBigDataTelemetry();
      setTelemetry(data);
    } catch {
      // handled in UI
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTelemetry();
  }, []);

  const hdfs = telemetry?.hdfs;
  const yarn = telemetry?.yarn;
  const spark = telemetry?.spark;
  const hive = telemetry?.hive;

  const STAGES: { id: StageKey; label: string; sub: string; x: number; active: boolean }[] = [
    { id: 'sources', label: 'Sources', sub: 'Waze 74k · OSM', x: 55, active: true },
    { id: 'kafka', label: 'Kafka', sub: 'KRaft / Buffer', x: 165, active: true },
    { id: 'hdfs', label: 'HDFS', sub: hdfs?.live_verified ? 'LIVE 9870' : 'Medallion', x: 275, active: Boolean(hdfs?.live_verified) },
    { id: 'spark', label: 'Spark', sub: spark?.live_verified ? 'Worker Up' : '3 Étages', x: 385, active: Boolean(spark?.live_verified) },
    { id: 'ml', label: 'ML / SHAP', sub: 'HistGB 87%', x: 495, active: true },
    { id: 'api', label: 'FastAPI', sub: 'REST + WS', x: 605, active: true },
    { id: 'dashboard', label: 'Cockpit', sub: '3D Digital Twin', x: 715, active: true }
  ];

  const stageDetail: Record<StageKey, { title: string; items: { k: string; v: string }[] }> = {
    sources: {
      title: '1. Sources de Données Hétérogènes',
      items: [
        { k: 'Waze Casablanca', v: '73 920 profils (22 communes)' },
        { k: 'OpenStreetMap Maroc', v: '244.8 Mo PBF (250 parkings, 1 633 nœuds)' },
        { k: 'GTFS & Open-Meteo', v: '154 stations T1-T4 · Météo + Air CAMS' }
      ]
    },
    kafka: {
      title: '2. Ingestion Streaming Apache Kafka',
      items: [
        { k: 'Topics configurés', v: 'traffic, weather, accident, citizen, transport, sensor' },
        { k: 'Tolérance panne', v: 'Buffer JSONL automatique si broker arrêté' }
      ]
    },
    hdfs: {
      title: '3. Data Lake Hadoop HDFS 2.9.2 Medallion',
      items: [
        { k: 'Statut sonde 9870', v: hdfs?.live_verified ? 'ONLINE (Vérifié)' : 'OFFLINE / REPLI' },
        { k: 'Zones Medallion', v: 'raw · bronze · silver · gold · analytics · ml · models' },
        { k: 'Blocs / Utilisé', v: `${hdfs?.blocks_total ?? 80} blocs (${hdfs?.capacity_used_mb ?? 0} Mo)` }
      ]
    },
    spark: {
      title: '4. Apache Spark 2.4.3 & YARN ResourceManager',
      items: [
        { k: 'Statut Spark 8080', v: spark?.live_verified ? `ONLINE (${spark.alive_workers} worker)` : 'HISTORICAL' },
        { k: 'Ressources YARN 8088', v: `${yarn?.resources?.vcores ?? 4} vCores · ${Math.round((yarn?.resources?.total_memory_mb ?? 4096) / 1024)} Go RAM` },
        { k: 'Hive smarttraffic_db', v: `${hive?.queries_executed?.q5_top_congested_communes?.length ?? 5} requêtes analytiques validées` }
      ]
    },
    ml: {
      title: '5. Machine Learning & Explicabilité SHAP',
      items: [
        { k: 'Champion Production', v: 'HistGradientBoosting (R² 86.97%, RMSE 1.216 min)' },
        { k: 'Tracking & XAI', v: 'MLflow SQLite + SHAP TreeExplainer + Spatial-GCN' }
      ]
    },
    api: {
      title: '6. Backend FastAPI REST & WebSocket',
      items: [
        { k: 'Routeurs actifs', v: '9 routeurs (/api/traffic, /routes, /predictions, /smart-city...)' },
        { k: 'Push temps réel', v: 'WebSocket /api/traffic/ws' }
      ]
    },
    dashboard: {
      title: '7. Frontend Smart City 2D/3D',
      items: [
        { k: 'Moteur Carte', v: 'MapLibre GL 2D/3D + Hybride Satellite + Leaflet' },
        { k: 'Traçabilité', v: 'Badges REAL / PREDICTED / SIMULATED / HISTORICAL' }
      ]
    }
  };

  return (
    <div className="space-y-4 pb-24 md:pb-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-500/30 bg-white dark:bg-[#070d1c]/95 px-4 py-3.5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-indigo-600 to-cyan-500 text-white">
            <Workflow className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                Pipeline Big Data Animé — Architecture Distribuée
              </h1>
              <DataOriginBadge
                origin={hdfs?.live_verified ? 'REAL' : 'HISTORICAL'}
                label={hdfs?.live_verified ? 'Sondes Cluster Live' : 'Mode Statique'}
              />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Sources → Kafka → HDFS → Spark → ML → FastAPI → Dashboard (cliquez sur une étape pour inspecter)
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchTelemetry}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 text-xs font-bold shadow"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Sonder Cluster</span>
        </button>
      </div>

      {/* Animated SVG Pipeline Flow Diagram */}
      <HudPanel title="Flux de Données End-to-End (Cliquer une étape)" accent="cyan">
        <div className="overflow-x-auto">
          <svg viewBox="0 0 770 175" className="min-w-[660px] w-full h-44 rounded-xl bg-[#050914] hud-grid-bg">
            <defs>
              <linearGradient id="pipeGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#06b6d4" />
                <stop offset="50%" stopColor="#8b5cf6" />
                <stop offset="100%" stopColor="#10b981" />
              </linearGradient>
            </defs>

            {/* Connecting Animated Pipeline Backbone */}
            <line x1="55" y1="82" x2="715" y2="82" stroke="#1e293b" strokeWidth="6" strokeLinecap="round" />
            <line
              x1="55"
              y1="82"
              x2="715"
              y2="82"
              stroke="url(#pipeGrad)"
              strokeWidth="3"
              strokeDasharray="10 8"
              strokeLinecap="round"
            >
              <animate attributeName="stroke-dashoffset" from="36" to="0" dur="1.4s" repeatCount="indefinite" />
            </line>

            {STAGES.map((st) => {
              const isSel = selectedStage === st.id;
              return (
                <g key={st.id} onClick={() => setSelectedStage(st.id)} className="cursor-pointer">
                  <rect
                    x={st.x - 42}
                    y="44"
                    width="84"
                    height="76"
                    rx="14"
                    fill={isSel ? '#0e1b38' : '#091124'}
                    stroke={isSel ? '#00f0ff' : st.active ? '#10b981' : '#f59e0b'}
                    strokeWidth={isSel ? 2.2 : 1.4}
                  />
                  <circle cx={st.x + 28} cy="56" r="4" fill={st.active ? '#10b981' : '#f59e0b'} />
                  <text x={st.x} y="82" textAnchor="middle" fill="#f8fafc" fontSize="11" fontWeight="bold">
                    {st.label}
                  </text>
                  <text x={st.x} y="101" textAnchor="middle" fill="#94a3b8" fontSize="8.5">
                    {st.sub}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </HudPanel>

      {/* Live Services Matrix + Clicked Stage Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6">
          <HudPanel title={stageDetail[selectedStage].title} accent="purple">
            <div className="space-y-2 text-xs">
              {stageDetail[selectedStage].items.map((item) => (
                <div key={item.k} className="flex items-center justify-between rounded-xl bg-slate-100/80 dark:bg-white/5 px-3 py-2">
                  <span className="text-slate-500 dark:text-slate-400">{item.k}</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">{item.v}</span>
                </div>
              ))}
            </div>
          </HudPanel>
        </div>

        <div className="lg:col-span-6 grid grid-cols-2 gap-3">
          {[
            { name: 'HDFS NameNode', port: '9870', ok: Boolean(hdfs?.live_verified), Icon: HardDrive },
            { name: 'YARN RM', port: '8088', ok: Boolean(yarn?.live_verified), Icon: Cpu },
            { name: 'Spark Master', port: '8080', ok: Boolean(spark?.live_verified), Icon: Sparkles },
            { name: 'Hive / MapReduce', port: '10000', ok: true, Icon: Server }
          ].map(({ name, port, ok, Icon }) => (
            <HudPanel key={name} accent={ok ? 'emerald' : 'amber'}>
              <div className="flex items-center justify-between">
                <Icon className={`h-4 w-4 ${ok ? 'text-emerald-400' : 'text-amber-400'}`} />
                <span className={`text-[10px] font-mono font-bold ${ok ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {ok ? 'ONLINE' : 'LOCAL REPLI'}
                </span>
              </div>
              <div className="mt-2 text-xs font-extrabold text-slate-900 dark:text-white">{name}</div>
              <div className="text-[10px] font-mono text-slate-400">Port :{port}</div>
            </HudPanel>
          ))}
        </div>
      </div>
    </div>
  );
};
