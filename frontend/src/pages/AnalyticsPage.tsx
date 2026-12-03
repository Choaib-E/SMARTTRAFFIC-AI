import React, { useEffect, useState } from 'react';
import { 
  BarChart3, 
  Award, 
  Clock, 
  ArrowDownUp, 
  Filter, 
  CloudRain, 
  ShieldAlert,
  Download,
  CheckCircle2,
  TrendingDown,
  Construction,
  FileText,
  Printer,
  Play
} from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar } from 'recharts';
import { api } from '../services/api';
import { CommuneKPI, CityBarometerPoint, MLMetrics, WhatIfSimulationResponse, ExecutiveReportData } from '../types';
import { Button, Badge, Card } from '../components/ui';

const DAY_LABELS: Record<string, string> = {
  monday: 'Lundi',
  tuesday: 'Mardi',
  wednesday: 'Mercredi',
  thursday: 'Jeudi',
  friday: 'Vendredi',
  saturday: 'Samedi',
  sunday: 'Dimanche'
};

export const AnalyticsPage: React.FC = () => {
  const [communes, setCommunes] = useState<CommuneKPI[]>([]);
  const [barometer, setBarometer] = useState<CityBarometerPoint[]>([]);
  const [metrics, setMetrics] = useState<MLMetrics | null>(null);
  const [heatmap, setHeatmap] = useState<any[]>([]);
  const [accidents, setAccidents] = useState<any>(null);
  const [weatherHist, setWeatherHist] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Filtres interactifs
  const [communeFilter, setCommuneFilter] = useState('');
  const [selectedHeatmapDay, setSelectedHeatmapDay] = useState('all');
  const [downloadNotice, setDownloadNotice] = useState(false);

  // Simulateur Urbain What-If & Rapport Exécutif Collectivités
  const [whatIfAxis, setWhatIfAxis] = useState('Boulevard Zerktouni');
  const [whatIfHour, setWhatIfHour] = useState(8);
  const [whatIfIncrease, setWhatIfIncrease] = useState(20);
  const [simResult, setSimResult] = useState<WhatIfSimulationResponse | null>(null);
  const [simLoading, setSimLoading] = useState(false);
  const [execReport, setExecReport] = useState<ExecutiveReportData | null>(null);

  useEffect(() => {
    async function loadData() {
      try {
        const [cData, bData, mData, hData, accData, wData, repData] = await Promise.all([
          api.getCommunesKPI(),
          api.getCityBarometer(),
          api.getMLMetrics(),
          api.getHeatmap().catch(() => []),
          api.getAccidentsSummary().catch(() => null),
          api.getWeatherHistorical().catch(() => null),
          api.getExecutiveReport().catch(() => null)
        ]);
        setCommunes(cData);
        setBarometer(bData);
        setMetrics(mData);
        setHeatmap(hData);
        setAccidents(accData);
        setWeatherHist(wData);
        setExecReport(repData);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const handleRunWhatIf = async () => {
    setSimLoading(true);
    try {
      const res = await api.simulateWhatIf([whatIfAxis], whatIfHour, whatIfIncrease);
      setSimResult(res);
    } catch (e) {
      console.error('Erreur simulation What-If :', e);
    } finally {
      setSimLoading(false);
    }
  };

  const filteredCommunes = communes.filter((c) =>
    c.commune.toLowerCase().includes(communeFilter.toLowerCase())
  );

  const heatmapDays = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].filter(
    (d) => selectedHeatmapDay === 'all' || d === selectedHeatmapDay
  );

  const exportCommunesCsv = () => {
    if (communes.length === 0) return;
    const header = 'commune,vitesse_moy_kmh,tti_moyen,pointe_matin,pointe_soir,axe_critique\n';
    const rows = communes.map((c) => {
      const morning = c.morning_peak?.hour !== undefined ? `${c.morning_peak.hour}h` : '';
      const evening = c.evening_peak?.hour !== undefined ? `${c.evening_peak.hour}h` : '';
      const crit = c.critical_routes?.[0]?.destination || '';
      return `"${c.commune}",${c.overall_avg_speed_kmh},${c.overall_avg_tti},"${morning}","${evening}","${crit}"`;
    }).join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `smarttraffic_communes_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setDownloadNotice(true);
    setTimeout(() => setDownloadNotice(false), 3000);
  };

  return (
    <div className="space-y-6 pb-24 md:pb-6">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-gradient-to-r dark:from-[#0a1020] dark:via-[#0e172c] dark:to-[#14203d] p-5 sm:p-6 shadow-sm dark:shadow-panel transition-colors">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2 text-indigo-600 dark:text-cyan-400 mb-1.5">
              <BarChart3 className="h-5 w-5" />
              <span className="text-xs font-bold uppercase tracking-wider">Big Data Historique & Spark Parquet (73 920 obs.)</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Analytique Territoriale & Baromètre — Casablanca
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Données historiques Waze (22 communes), Open-Meteo 2024 (8 784h) et statistiques nationales d'accidents (2022–2024).
            </p>
          </div>
          <div className="flex items-center space-x-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={exportCommunesCsv}
              leftIcon={<Download className="h-4 w-4" />}
            >
              Export CSV
            </Button>
            <Badge variant="amber" size="sm">
              HISTORICAL ANALYTICS
            </Badge>
          </div>
        </div>
      </div>

      {downloadNotice && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300 font-semibold animate-in fade-in">
          Fichier CSV du baromètre des communes exporté avec succès.
        </div>
      )}

      {/* Model Benchmark Cards */}
      {metrics && (
        <Card variant="default">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-4 flex items-center gap-2">
            <Award className="h-4 w-4 text-amber-500" />
            <span>Benchmark Réel des Modèles Machine Learning (Validation Test 31 680 obs.)</span>
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {Object.entries(metrics.models_comparison).map(([name, m]) => {
              const isChampion = name === metrics.champion_model;
              return (
                <div
                  key={name}
                  className={`rounded-xl border p-4 transition-all ${
                    isChampion
                      ? 'border-emerald-500/50 bg-emerald-50/70 dark:bg-emerald-950/20 shadow-xs'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">{name}</span>
                    {isChampion && (
                      <Badge variant="emerald" size="xs">
                        CHAMPION
                      </Badge>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs mt-3 font-mono">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 font-sans">Score R²</span>
                      <p className="text-base font-extrabold text-slate-900 dark:text-white">{(m.r2_score * 100).toFixed(2)}%</p>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 font-sans">RMSE</span>
                      <p className="text-base font-extrabold text-slate-900 dark:text-white">{m.rmse_minutes} min</p>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 font-sans">MAE Temps</span>
                      <p className="text-sm font-bold text-slate-700 dark:text-slate-300">{m.mae_minutes} min</p>
                    </div>
                    {m.speed_mae_kmh && (
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 font-sans">MAE Vitesse</span>
                        <p className="text-sm font-bold text-slate-700 dark:text-slate-300">{m.speed_mae_kmh} km/h</p>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Baromètre 24h Graphique Recharts */}
      <Card variant="default">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
            <Clock className="h-4 w-4 text-sky-500" />
            <span>Baromètre Horaire 24H — Vitesse Moyenne Casablanca</span>
          </h2>
          <span className="text-xs text-slate-500 font-mono">{loading ? 'Chargement...' : '24 tranches horaires'}</span>
        </div>

        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={barometer}>
              <CartesianGrid strokeDasharray="3 3" stroke="#64748b" opacity={0.2} />
              <XAxis dataKey="hour" tickFormatter={(h) => `${h}h`} tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} unit=" km/h" width={60} />
              <Tooltip
                formatter={(val: any, name: any) => [
                  name === 'city_avg_speed_kmh' ? `${val} km/h` : `${Math.round(val * 100)}%`,
                  name === 'city_avg_speed_kmh' ? 'Vitesse moyenne' : 'Congestion'
                ]}
                labelFormatter={(h) => `Heure : ${h}h00`}
              />
              <Area type="monotone" dataKey="city_avg_speed_kmh" stroke="#0284c7" fill="#0ea5e9" fillOpacity={0.22} strokeWidth={2.5} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Heatmap Jour x Heure (7 x 24) */}
      {heatmap.length > 0 && (
        <Card variant="default">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
              Matrice de Congestion Hebdomadaire (TTI Moyen Jour × Heure)
            </h2>
            <select
              value={selectedHeatmapDay}
              onChange={(e) => setSelectedHeatmapDay(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-800 dark:text-white outline-none"
            >
              <option value="all">Tous les jours (7 jours)</option>
              {Object.entries(DAY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto no-scrollbar">
            <div className="min-w-[680px] space-y-1.5">
              {heatmapDays.map((day) => {
                const cells = heatmap.filter((h) => h.day_of_week === day);
                return (
                  <div key={day} className="grid grid-cols-[90px_repeat(24,minmax(0,1fr))] gap-1 items-center text-[10px]">
                    <span className="font-bold text-slate-700 dark:text-slate-300">{DAY_LABELS[day] || day}</span>
                    {cells.map((c) => {
                      const bg =
                        c.avg_tti >= 1.5 ? 'bg-rose-500 text-white' :
                        c.avg_tti >= 1.3 ? 'bg-orange-400 text-white' :
                        c.avg_tti >= 1.15 ? 'bg-amber-300 text-slate-900' :
                        'bg-emerald-500/80 text-white';
                      return (
                        <div
                          key={c.hour}
                          title={`${DAY_LABELS[day]} ${c.hour}h : TTI ${c.avg_tti}x | ${c.avg_speed_kmh} km/h`}
                          className={`rounded py-1 text-center font-mono font-bold ${bg}`}
                        >
                          {c.hour}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </Card>
      )}

      {/* Classement des 22 Communes avec Filtre + Mode Carte Responsive sur Mobile */}
      <Card variant="default">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
            <ArrowDownUp className="h-4 w-4 text-emerald-500" />
            <span>Classement des {communes.length} Communes de Casablanca</span>
          </h2>
          <div className="relative w-full sm:w-64">
            <Filter className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={communeFilter}
              onChange={(e) => setCommuneFilter(e.target.value)}
              placeholder="Filtrer une commune..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white outline-none focus:border-sky-500"
            />
          </div>
        </div>

        {/* Desktop Table View */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
            <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400 uppercase text-[10px]">
              <tr>
                <th className="py-3 px-4">Commune</th>
                <th className="py-3 px-4">Vitesse Moy.</th>
                <th className="py-3 px-4">Indice TTI</th>
                <th className="py-3 px-4">Pointe Matin</th>
                <th className="py-3 px-4">Pointe Soir</th>
                <th className="py-3 px-4">Axe le plus lent</th>
                <th className="py-3 px-4">Arrêts Tram/Bus</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
              {filteredCommunes.map((c) => (
                <tr key={c.commune} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                  <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">{c.commune}</td>
                  <td className="py-3 px-4 text-emerald-600 dark:text-emerald-400 font-bold font-mono">{c.overall_avg_speed_kmh} km/h</td>
                  <td className="py-3 px-4 text-amber-600 dark:text-amber-400 font-mono">{c.overall_avg_tti}x</td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                    {c.morning_peak && c.morning_peak.hour !== undefined ? `${c.morning_peak.hour}h00 (${c.morning_peak.avg_speed_kmh} km/h)` : '-'}
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                    {c.evening_peak && c.evening_peak.hour !== undefined ? `${c.evening_peak.hour}h00 (${c.evening_peak.avg_speed_kmh} km/h)` : '-'}
                  </td>
                  <td className="py-3 px-4 text-slate-500 dark:text-slate-400 truncate max-w-[150px]">
                    {c.critical_routes && c.critical_routes.length > 0
                      ? `→ ${c.critical_routes[0].destination} (${c.critical_routes[0].avg_speed_kmh} km/h)`
                      : '-'}
                  </td>
                  <td className="py-3 px-4 font-mono text-[11px]">
                    {c.metadata ? `${c.metadata.tram_stations ?? 0} T / ${c.metadata.bus_stations ?? 0} B` : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards View (<640px) */}
        <div className="sm:hidden space-y-3">
          {filteredCommunes.map((c) => (
            <div key={c.commune} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 text-xs space-y-2">
              <div className="flex items-center justify-between font-bold">
                <span className="text-slate-900 dark:text-white">{c.commune}</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-mono">{c.overall_avg_speed_kmh} km/h</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-slate-600 dark:text-slate-400">
                <div>TTI: <span className="font-bold text-amber-600">{c.overall_avg_tti}x</span></div>
                <div>Matin: {c.morning_peak?.hour !== undefined ? `${c.morning_peak.hour}h` : '-'}</div>
              </div>
              {c.critical_routes?.[0] && (
                <div className="text-[10px] text-slate-500 truncate pt-1 border-t border-slate-200/60 dark:border-slate-800/60">
                  Axe lent : → {c.critical_routes[0].destination} ({c.critical_routes[0].avg_speed_kmh} km/h)
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>

      {/* Statistiques Nationales Accidents (2022-2024) & Météo Historique 2024 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {accidents && accidents.years && (
          <Card variant="default">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase flex items-center gap-2 mb-2">
              <ShieldAlert className="h-4 w-4 text-rose-500" />
              <span>Accidents Routiers (Maroc National 2022–2024)</span>
            </h2>
            <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 rounded-lg p-2.5 mb-3">
              {accidents.limitation}
            </p>
            <div className="grid grid-cols-3 gap-3 text-center text-xs">
              {accidents.years.map((y: any) => (
                <div key={y.year} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3">
                  <div className="font-extrabold text-sky-600 dark:text-cyan-400 text-sm">{y.year}</div>
                  <div className="text-base font-extrabold text-slate-900 dark:text-white mt-1">
                    {(y.metrics['Total Accidents']?.total || 0).toLocaleString()}
                  </div>
                  <div className="text-[10px] text-slate-500">accidents</div>
                  <div className="text-[10px] text-rose-500 font-bold mt-1">
                    {y.metrics['Tués']?.total || 0} décès
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        {weatherHist && weatherHist.months && (
          <Card variant="default">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase flex items-center gap-2 mb-3">
              <CloudRain className="h-4 w-4 text-sky-500" />
              <span>Climatologie Casablanca 2024 ({weatherHist.total_observations} h Open-Meteo)</span>
            </h2>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weatherHist.months}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#64748b" opacity={0.2} />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} width={35} />
                  <Tooltip />
                  <Bar dataKey="avg_temp_c" name="Température moy. (°C)" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="total_precip_mm" name="Précipitations (mm)" fill="#0284c7" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        )}
      </div>

      {/* Simulateur Urbain What-If & Rapport Exécutif Collectivités */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card variant="default" className="space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase flex items-center gap-2">
              <Construction className="h-4 w-4 text-amber-500" />
              <span>Simulateur Urbain « What-If » (Fermeture / Travaux)</span>
            </h2>
            <Badge variant="amber" size="xs">EXPÉRIMENTAL</Badge>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">Axe neutralisé</label>
              <select
                value={whatIfAxis}
                onChange={(e) => setWhatIfAxis(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 font-semibold outline-none"
              >
                <option value="Boulevard Zerktouni">Boulevard Zerktouni</option>
                <option value="Boulevard d'Anfa">Boulevard d'Anfa</option>
                <option value="Boulevard Mohammed V">Boulevard Mohammed V</option>
                <option value="Route d'El Jadida">Route d'El Jadida</option>
                <option value="Autoroute Urbaine A3">Autoroute Urbaine A3</option>
                <option value="Rocade Sud">Rocade Sud</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">Heure ({whatIfHour}h00)</label>
              <input
                type="range"
                min={6}
                max={22}
                value={whatIfHour}
                onChange={(e) => setWhatIfHour(Number(e.target.value))}
                className="w-full accent-amber-500 mt-2"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">Report (+{whatIfIncrease}%)</label>
              <input
                type="range"
                min={5}
                max={50}
                step={5}
                value={whatIfIncrease}
                onChange={(e) => setWhatIfIncrease(Number(e.target.value))}
                className="w-full accent-rose-500 mt-2"
              />
            </div>
          </div>

          <Button
            variant="primary"
            size="sm"
            onClick={handleRunWhatIf}
            isLoading={simLoading}
            leftIcon={<Play className="h-3.5 w-3.5" />}
          >
            Lancer la Simulation d'Impact
          </Button>

          {simResult && (
            <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/40 text-amber-800 dark:text-amber-200">
                {simResult.summary}
              </div>
              <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
                {simResult.impacted_segments.slice(0, 6).map((seg, i) => (
                  <div key={i} className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <span className="font-semibold truncate pr-2">{seg.road_name}</span>
                    <span className="font-mono text-[11px] shrink-0">
                      {seg.initial_speed_kmh} → <strong className="text-rose-600 dark:text-rose-400">{seg.projected_speed_kmh} km/h</strong> (-{seg.speed_loss_pct}%)
                    </span>
                  </div>
                ))}
              </div>
              <div className="space-y-1">
                <div className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">Délestages Recommandés :</div>
                {simResult.recommended_detours.map((d, idx) => (
                  <div key={idx} className="text-[11px] text-slate-600 dark:text-slate-300 flex justify-between">
                    <span>• {d.detour_name}</span>
                    <span className="font-mono">{d.capacity_available}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>

        {/* Espace Décisionnel Collectivités & Export PDF/CSV */}
        <Card variant="default" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase flex items-center gap-2">
              <FileText className="h-4 w-4 text-sky-500" />
              <span>Espace Décisionnel Collectivités</span>
            </h2>
            <div className="flex items-center space-x-2 print:hidden">
              <a
                href={api.exportCommunesCsvUrl()}
                download
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold hover:border-sky-500 flex items-center space-x-1"
              >
                <Download className="h-3 w-3" />
                <span>CSV API</span>
              </a>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold flex items-center space-x-1"
              >
                <Printer className="h-3 w-3" />
                <span>Rapport PDF</span>
              </button>
            </div>
          </div>

          {execReport ? (
            <div className="space-y-3 text-xs">
              <div className="text-[11px] font-semibold text-slate-500">
                Destinataire : <strong className="text-slate-800 dark:text-slate-200">{execReport.target_entity}</strong>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
                  <div className="text-[10px] text-slate-400">Vitesse Ville</div>
                  <div className="text-sm font-extrabold font-mono text-sky-600">{execReport.key_metrics.city_avg_speed_kmh} km/h</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
                  <div className="text-[10px] text-slate-400">TTI Moyen</div>
                  <div className="text-sm font-extrabold font-mono text-amber-600">{execReport.key_metrics.city_avg_tti}x</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
                  <div className="text-[10px] text-slate-400">Observations</div>
                  <div className="text-sm font-extrabold font-mono text-emerald-600">{execReport.key_metrics.historical_observations_count.toLocaleString()}</div>
                </div>
              </div>
              <div>
                <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200 mb-1.5">Recommandations Stratégiques :</div>
                <ul className="space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                  {execReport.strategic_recommendations.map((rec, idx) => (
                    <li key={idx} className="flex items-start space-x-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{rec}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500 py-4">Chargement du rapport décisionnel...</p>
          )}
        </Card>
      </div>
    </div>
  );
};
