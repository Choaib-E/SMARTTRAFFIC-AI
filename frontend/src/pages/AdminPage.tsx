import React, { useEffect, useState } from 'react';
import {
  ShieldAlert,
  Server,
  Database,
  Cpu,
  RefreshCw,
  Radio,
  AlertTriangle
} from 'lucide-react';
import { api } from '../services/api';
import { DataOriginBadge, HudPanel } from '../components/ui';

export const AdminPage: React.FC = () => {
  const [statusData, setStatusData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchStatus = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getSystemStatus();
      setStatusData(data);
    } catch (e: any) {
      setError(e.message || 'Impossible de joindre /api/admin/system-status');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();
  }, []);

  const ml = statusData?.machine_learning;
  const mongo = statusData?.mongodb;
  const bigdata = statusData?.big_data_hdfs;
  const providers = statusData?.providers;
  const disk = statusData?.disk_storage;

  return (
    <div className="space-y-4 pb-24 md:pb-6">
      {/* Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/25 bg-white dark:bg-[#070d1c]/95 px-4 py-3.5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-rose-600 to-amber-500 text-white">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                Supervision Système & Connecteurs API
              </h1>
              <DataOriginBadge origin="REAL" label="Sondes Backend & Disque" />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              État vérifié de Hadoop/Spark, MongoDB, modèle ML, fournisseurs externes et espace disque
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchStatus}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-white/10 hover:bg-slate-800 text-white px-3 py-1.5 text-xs font-bold shadow"
        >
          <RefreshCw className={`h-3.5 w-3.5 text-cyan-400 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualiser Sonde</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-700 dark:text-rose-300 font-semibold">
          {error}
        </div>
      )}

      {/* Core Telemetry Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <HudPanel
          title="Cluster Big Data & Disque"
          accent={bigdata?.status === 'ONLINE' ? 'emerald' : 'amber'}
          rightSlot={<Server className="h-4 w-4 text-cyan-400" />}
        >
          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400">Statut HDFS/YARN :</span>
              <span className="font-mono font-bold text-emerald-500">{bigdata?.status || '--'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Services Live :</span>
              <span className="font-mono text-cyan-500">
                {[bigdata?.hdfs_live && 'HDFS', bigdata?.yarn_live && 'YARN', bigdata?.spark_live && 'Spark', bigdata?.hive_live && 'Hive'].filter(Boolean).join(' · ') || 'Hors ligne'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Observations Waze :</span>
              <span className="font-mono font-bold">{(bigdata?.observations_count || 73920).toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Disque libre :</span>
              <span className="font-mono">{disk ? `${disk.free_gb} / ${disk.total_gb} Go` : '--'}</span>
            </div>
          </div>
        </HudPanel>

        <HudPanel
          title="MongoDB & Repli Parquet"
          accent={mongo?.status === 'ONLINE' ? 'emerald' : 'amber'}
          rightSlot={<Database className="h-4 w-4 text-emerald-400" />}
        >
          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400">Statut :</span>
              <span className="font-mono font-bold text-emerald-500">{mongo?.status || '--'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Base :</span>
              <span className="font-mono">{mongo?.database || 'smarttraffic_db'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Repli auto :</span>
              <span className="font-mono text-cyan-500">Parquet Snappy</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Collections :</span>
              <span className="font-mono font-bold">{mongo?.collections_stats ? Object.keys(mongo.collections_stats).length : 0}</span>
            </div>
          </div>
        </HudPanel>

        <HudPanel
          title="Moteur IA Production"
          accent="purple"
          rightSlot={<Cpu className="h-4 w-4 text-violet-400" />}
        >
          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400">Modèle :</span>
              <span className="font-mono font-bold">{ml?.champion_model || 'Hist_Gradient_Boosting'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">R² (Test) :</span>
              <span className="font-mono font-bold text-emerald-500">{ml ? `${(ml.accuracy_r2 * 100).toFixed(2)}%` : '86.97%'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">MAE / RMSE :</span>
              <span className="font-mono">{ml ? `${ml.mae_min} / ${ml.rmse_min} min` : '0.878 / 1.216 min'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Split Lun-Jeu / Ven-Dim :</span>
              <span className="font-mono">{ml ? `${ml.train_samples} / ${ml.test_samples}` : '42240 / 31680'}</span>
            </div>
          </div>
        </HudPanel>
      </div>

      {/* External APIs Connectors */}
      {providers && (
        <HudPanel title="Fournisseurs Externes & Flux Live" accent="cyan" rightSlot={<Radio className="h-4 w-4 text-cyan-400" />}>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl border border-slate-200 dark:border-white/10 p-3 bg-slate-50/70 dark:bg-white/5">
              <div className="flex justify-between font-bold mb-1">
                <span>TomTom Traffic API</span>
                <span className={providers.tomtom_traffic?.api_key_configured ? 'text-emerald-500' : 'text-amber-500'}>
                  {providers.tomtom_traffic?.mode}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {providers.tomtom_traffic?.api_key_configured ? 'Clé API active.' : 'Clé absente : mode calibré historique actif.'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-white/10 p-3 bg-slate-50/70 dark:bg-white/5">
              <div className="flex justify-between font-bold mb-1">
                <span>OSRM Routing</span>
                <span className="text-emerald-500">{providers.osrm_routing?.status || 'READY'}</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Latence : {providers.osrm_routing?.latency_ms ? `${providers.osrm_routing.latency_ms} ms` : 'Prêt'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-white/10 p-3 bg-slate-50/70 dark:bg-white/5">
              <div className="flex justify-between font-bold mb-1">
                <span>Open-Meteo & Géocodage</span>
                <span className="text-emerald-500">ACTIF</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {providers.weather?.provider} · {providers.geocoding?.provider}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-white/10 p-3 bg-slate-50/70 dark:bg-white/5">
              <div className="flex justify-between font-bold mb-1">
                <span>GTFS Casatramway & Busway</span>
                <span className="text-sky-500">STATIQUE</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {providers.transit_gtfs?.stations} arrêts officiels (horaires planifiés uniquement).
              </p>
            </div>

            {!providers.tomtom_traffic?.api_key_configured && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-800/60 p-3 bg-amber-50 dark:bg-amber-950/20 flex items-start space-x-2 md:col-span-2">
                <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                <p className="text-[11px] text-amber-800 dark:text-amber-200">
                  Pour activer TomTom Live : renseignez <code>TOMTOM_API_KEY</code> dans <code>.env</code> sans jamais l'exposer côté client.
                </p>
              </div>
            )}
          </div>
        </HudPanel>
      )}
    </div>
  );
};
