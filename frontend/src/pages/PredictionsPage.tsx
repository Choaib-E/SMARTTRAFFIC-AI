import React, { useState, useEffect } from 'react';
import { 
  BrainCircuit, 
  Clock, 
  MapPin, 
  Navigation, 
  Sparkles, 
  ShieldCheck, 
  Gauge, 
  Activity,
  ArrowRight,
  TrendingUp,
  BarChart2,
  Sliders,
  CheckCircle2,
  Info,
  Crosshair,
  Download,
  Share2,
  AlertTriangle,
  Layers,
  GitBranch
} from 'lucide-react';
import { api } from '../services/api';
import { PredictionResult, MLForecastResponse, MLMetrics, TrafficAnomalyItem, MLRegistryResponse } from '../types';
import { useGeolocation } from '../context/GeolocationContext';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { Card, Badge, Button } from '../components/ui';

const CASABLANCA_COMMUNES = [
  "Ahl Laghlam", "Ain Chock", "Ain Sebaa", "Al Fida", "Al Idrissia", 
  "Anfa", "Assoukhour Assawda", "Ben Msick", "Bou Chentouf", 
  "Echchallalate", "El Maarif", "Hay Hassani", "Hay Mohammadi", 
  "Lissasfa", "Mers Sultan", "Moulay Rachid", "Moulay Youssef", 
  "Sidi Belyout", "Sidi Bernoussi", "Sidi Maarouf", "Sidi Moumen", 
  "Sidi Othmane"
];

const DAYS = [
  { id: "monday", label: "Lundi" },
  { id: "tuesday", label: "Mardi" },
  { id: "wednesday", label: "Mercredi" },
  { id: "thursday", label: "Jeudi" },
  { id: "friday", label: "Vendredi" },
  { id: "saturday", label: "Samedi" },
  { id: "sunday", label: "Dimanche" }
];

export const PredictionsPage: React.FC = () => {
  const { location, requestLocation, isLoading: isLocating } = useGeolocation();

  const [orig, setOrig] = useState("El Maarif");
  const [dest, setDest] = useState("Anfa");
  const [hour, setHour] = useState(8);
  const [day, setDay] = useState("monday");

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PredictionResult | null>(null);
  const [forecast, setForecast] = useState<MLForecastResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<MLMetrics | null>(null);
  const [anomalies, setAnomalies] = useState<TrafficAnomalyItem[]>([]);
  const [registry, setRegistry] = useState<MLRegistryResponse | null>(null);
  const [shareToast, setShareToast] = useState<string | null>(null);

  useEffect(() => {
    api.getMLMetrics().then(setMetrics).catch(console.error);
    api.getTrafficAnomalies().then(setAnomalies).catch(() => {});
    api.getMLRegistry().then(setRegistry).catch(() => {});
    handlePredict();
  }, []);

  const handlePredict = async (customOrig?: string) => {
    setLoading(true);
    setError(null);
    try {
      const payload = {
        commune_orig: customOrig || orig,
        commune_dest: dest,
        hour: hour,
        day_of_week: day
      };
      const [res, fc] = await Promise.all([
        api.predictTraffic(payload),
        api.predictForecast(payload).catch(() => null)
      ]);
      setResult(res);
      setForecast(fc);
    } catch (err: any) {
      setError(err.message || "Erreur de prédiction");
    } finally {
      setLoading(false);
    }
  };

  const handleUseLocation = async () => {
    let loc = location;
    if (!loc) {
      loc = await requestLocation();
    }
    if (loc && loc.nearestCommune) {
      setOrig(loc.nearestCommune);
      handlePredict(loc.nearestCommune);
    }
  };

  const handleSharePrediction = () => {
    if (!result) return;
    const text = `SmartTraffic AI : Trajet ${orig} → ${dest} à ${hour}h00 : ${result.predicted_travel_time_min} min (Vitesse: ${result.predicted_speed_kmh} km/h, TTI: ${result.predicted_tti}x).`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setShareToast("Résumé de la prédiction copié !");
      setTimeout(() => setShareToast(null), 3000);
    }
  };

  const championMetrics = metrics?.models_comparison?.[metrics.champion_model] || {
    r2_score: 0.8697,
    mae_minutes: 0.878,
    rmse_minutes: 1.216,
    speed_mae_kmh: 3.5
  };

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      {/* Studio Header Banner */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-gradient-to-r dark:from-[#0a1020] dark:via-[#0e172c] dark:to-[#14203d] p-5 sm:p-6 shadow-sm dark:shadow-panel transition-colors">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center space-x-2 rounded-full border border-sky-500/30 bg-sky-50 dark:bg-cyan-500/10 px-3 py-1 text-xs font-semibold text-sky-600 dark:text-cyan-400 mb-2">
              <BrainCircuit className="h-3.5 w-3.5" />
              <span>Studio d'Inférence Prédictive</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Prédiction du Temps de Parcours & Congestion
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
              Modèle d'ensemble entraîné sur 73 920 trajectoires historiques de Casablanca. Inférence en temps réel avec intervalle de confiance à 95% (±1.96σ).
            </p>
          </div>

          {/* Model Badge */}
          <div className="flex items-center space-x-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3 text-xs font-mono">
            <div>
              <span className="text-[10px] text-slate-500 uppercase block font-sans">Modèle Déployé</span>
              <span className="text-sky-600 dark:text-cyan-400 font-bold">{metrics?.champion_model || 'Hist_Gradient_Boosting'}</span>
            </div>
            <div className="border-l border-slate-200 dark:border-slate-800 pl-3">
              <span className="text-[10px] text-slate-500 uppercase block font-sans">Précision R²</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-bold">{(championMetrics.r2_score * 100).toFixed(1)}%</span>
            </div>
          </div>
        </div>
      </div>

      {shareToast && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300 font-semibold animate-in fade-in">
          {shareToast}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Interactive Simulation Form */}
        <Card variant="default" className="space-y-4 sm:space-y-5">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-xs font-bold text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
              <Sliders className="h-4 w-4 text-sky-600 dark:text-cyan-400" />
              <span>Paramètres de Trajectoire</span>
            </h2>

            <button
              type="button"
              onClick={handleUseLocation}
              disabled={isLocating}
              className="text-[11px] text-sky-600 dark:text-cyan-400 hover:underline flex items-center gap-1 font-semibold"
            >
              <Crosshair className={`h-3 w-3 ${isLocating ? 'animate-spin' : ''}`} />
              <span>Ma position</span>
            </button>
          </div>

          {/* Origine */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center justify-between">
              <span>Commune de Départ</span>
              <span className="text-[10px] text-sky-600 dark:text-cyan-400 font-mono">22 Communes</span>
            </label>
            <select
              value={orig}
              onChange={(e) => setOrig(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-sky-500 dark:focus:border-cyan-500 transition-colors"
            >
              {CASABLANCA_COMMUNES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          {/* Destination */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center justify-between">
              <span>Commune d'Arrivée</span>
              <span className="text-[10px] text-sky-600 dark:text-cyan-400 font-mono">Casablanca Agglo</span>
            </label>
            <select
              value={dest}
              onChange={(e) => setDest(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-sky-500 dark:focus:border-cyan-500 transition-colors"
            >
              {CASABLANCA_COMMUNES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          {/* Heure de Départ avec Slider */}
          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              <span>Créneau Horaire</span>
              <span className="font-mono text-sky-600 dark:text-cyan-400 font-bold bg-sky-50 dark:bg-cyan-500/10 px-2 py-0.5 rounded border border-sky-200 dark:border-cyan-500/20">
                {String(hour).padStart(2, '0')}:00
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="23"
              value={hour}
              onChange={(e) => setHour(parseInt(e.target.value))}
              className="w-full accent-sky-600 dark:accent-cyan-400 cursor-pointer h-1.5 bg-slate-200 dark:bg-slate-800 rounded-lg"
            />
            <div className="flex justify-between text-[10px] text-slate-400 mt-1 font-mono">
              <span>00h</span>
              <span>08h</span>
              <span>12h</span>
              <span>18h</span>
              <span>23h</span>
            </div>
          </div>

          {/* Jour de Semaine */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Jour</label>
            <div className="grid grid-cols-4 gap-1.5">
              {DAYS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDay(d.id)}
                  className={`rounded-lg py-1.5 text-xs font-semibold transition-all ${
                    day === d.id
                      ? 'bg-sky-600 dark:bg-cyan-500 text-white dark:text-black shadow-xs'
                      : 'bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {d.label.slice(0, 3)}
                </button>
              ))}
            </div>
          </div>

          {/* Bouton Inférence */}
          <Button
            variant="primary"
            size="lg"
            onClick={() => handlePredict()}
            isLoading={loading}
            className="w-full"
            leftIcon={<Sparkles className="h-4 w-4" />}
          >
            Lancer la Prédiction
          </Button>

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-300">
              {error}
            </div>
          )}
        </Card>

        {/* Right Columns: Prediction Telemetry Results (2 cols) */}
        <div className="lg:col-span-2 space-y-4 sm:space-y-6">
          {result ? (
            <div className="space-y-4 sm:space-y-6">
              {/* Primary Output Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                {/* Temps Prédit */}
                <div className="rounded-2xl border border-sky-500/40 dark:border-cyan-500/30 bg-white dark:bg-[#0a1020]/95 p-4 sm:p-5 backdrop-blur-md shadow-xs">
                  <span className="text-[10px] sm:text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide block">
                    Temps Estimé
                  </span>
                  <div className="mt-2 flex items-baseline space-x-2">
                    <span className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white font-mono">
                      {result.predicted_travel_time_min}
                    </span>
                    <span className="text-sm font-semibold text-sky-600 dark:text-cyan-400">min</span>
                  </div>
                  <div className="mt-2 text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 font-mono">
                    <Clock className="h-3.5 w-3.5 text-sky-600 dark:text-cyan-400" />
                    <span>Flux libre : {result.free_flow_time_min} min</span>
                  </div>
                </div>

                {/* Vitesse Estimée */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0a1020]/90 p-4 sm:p-5 backdrop-blur-md shadow-xs">
                  <span className="text-[10px] sm:text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide block">
                    Vitesse Prédite
                  </span>
                  <div className="mt-2 flex items-baseline space-x-2">
                    <span className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white font-mono">
                      {result.predicted_speed_kmh}
                    </span>
                    <span className="text-sm font-semibold text-slate-400">km/h</span>
                  </div>
                  <div className="mt-2 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                    Distance : <strong>{result.distance_km} km</strong>
                  </div>
                </div>

                {/* Niveau Congestion & TTI */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0a1020]/90 p-4 sm:p-5 backdrop-blur-md shadow-xs">
                  <span className="text-[10px] sm:text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide block">
                    Indice TTI
                  </span>
                  <div className="mt-2 flex items-baseline space-x-2">
                    <span className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white font-mono">
                      {result.predicted_tti}x
                    </span>
                    <Badge
                      variant={
                        result.congestion_level === 'CRITICAL' ? 'rose' :
                        result.congestion_level === 'HEAVY' ? 'rose' :
                        result.congestion_level === 'MODERATE' ? 'amber' :
                        'emerald'
                      }
                      size="xs"
                    >
                      {result.congestion_level}
                    </Badge>
                  </div>
                  <div className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                    Retard estimé : +{(result.predicted_travel_time_min - result.free_flow_time_min).toFixed(1)} min
                  </div>
                </div>
              </div>

              {/* Statistical Confidence Interval Card */}
              <Card variant="default" className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                      Incertitude Statistique & Intervalle de Confiance à 95%
                    </h3>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400 font-bold">
                      ±{result.confidence_interval_95.margin_min} min
                    </span>
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={handleSharePrediction}
                      leftIcon={<Share2 className="h-3 w-3" />}
                    >
                      Partager
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 sm:gap-3 text-center font-mono py-2 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-100 dark:border-slate-800/60">
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase block font-sans">Borne Min</span>
                    <span className="text-sm sm:text-base font-extrabold text-slate-700 dark:text-slate-300">{result.confidence_interval_95.lower_min} min</span>
                  </div>
                  <div className="border-x border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] text-sky-600 dark:text-cyan-400 uppercase block font-sans font-bold">Valeur Estimée</span>
                    <span className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">{result.predicted_travel_time_min} min</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase block font-sans">Borne Max</span>
                    <span className="text-sm sm:text-base font-extrabold text-rose-600 dark:text-rose-300">{result.confidence_interval_95.upper_min} min</span>
                  </div>
                </div>

                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  L'intervalle de confiance est calculé formellement sur la distribution des résidus de l'ensemble de validation (1.96 × sigma_résiduel). 95% des trajets réels observés sur cet axe à cette heure se situent dans cette fourchette.
                </p>
              </Card>

              {/* Multi-Horizon Forecast (+15m, +30m, +60m, +2h, +3h) & Courbe 24h */}
              {forecast && (
                <Card variant="default" className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                      <TrendingUp className="h-4 w-4 text-sky-600 dark:text-cyan-400" />
                      <span>Prévision Multi-Horizons & Courbe 24h</span>
                    </h3>
                    <Badge variant="emerald" size="xs">
                      Heure optimale : {String(forecast.best_departure_hour).padStart(2, '0')}h00
                    </Badge>
                  </div>

                  {/* Explication IA lisible */}
                  <div className="rounded-xl border border-sky-200 dark:border-cyan-500/30 bg-sky-50/70 dark:bg-cyan-950/20 p-3 text-xs text-slate-700 dark:text-slate-200">
                    <strong className="text-sky-700 dark:text-cyan-300">Analyse IA :</strong> {forecast.ai_explanation}
                  </div>

                  {/* Explicabilité Locale des Features */}
                  {forecast.feature_contributions && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3 space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-200">
                        <span className="flex items-center gap-1.5">
                          <Layers className="h-3.5 w-3.5 text-indigo-500" />
                          <span>Explicabilité IA : Décomposition des Facteurs d'Influence</span>
                        </span>
                        <span className="font-mono text-sky-600 dark:text-cyan-400">
                          Total : {forecast.feature_contributions.predicted_total_min} min
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                        {forecast.feature_contributions.factors.map((f, idx) => (
                          <div key={idx} className="p-2 rounded-lg bg-white dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-bold text-slate-800 dark:text-slate-200 truncate">{f.feature}</div>
                              <div className="text-[10px] text-slate-500 truncate">{f.value_label}</div>
                            </div>
                            <span className={`font-mono font-extrabold shrink-0 ${
                              f.direction === 'up' ? 'text-rose-600 dark:text-rose-400' :
                              f.direction === 'down' ? 'text-emerald-600 dark:text-emerald-400' :
                              'text-slate-700 dark:text-slate-300'
                            }`}>
                              {f.direction === 'baseline' ? `${f.impact_min} m` : `${f.impact_min > 0 ? '+' : ''}${f.impact_min} m`}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Cartes +15m à +3h */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center font-mono">
                    {forecast.horizons.map((h) => (
                      <div key={h.horizon_label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-2.5">
                        <div className="text-[10px] text-slate-500 font-sans font-bold">{h.horizon_label}</div>
                        <div className="text-sm font-extrabold text-slate-900 dark:text-white mt-0.5">{h.predicted_travel_time_min} min</div>
                        <div className="text-[10px] text-sky-600 dark:text-cyan-400">{h.predicted_speed_kmh} km/h</div>
                      </div>
                    ))}
                  </div>

                  {/* Courbe 24h */}
                  <div className="h-48 w-full pt-2">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={forecast.hourly_curve}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                        <XAxis dataKey="hour" tickFormatter={(v) => `${v}h`} tick={{ fontSize: 10 }} />
                        <YAxis tick={{ fontSize: 10 }} unit="m" width={36} />
                        <Tooltip
                          formatter={(val: any) => [`${val} min`, 'Temps estimé']}
                          labelFormatter={(l) => `Créneau ${l}h00`}
                        />
                        <Area type="monotone" dataKey="predicted_travel_time_min" stroke="#0284c7" fill="#0ea5e9" fillOpacity={0.2} strokeWidth={2} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </Card>
              )}

              {/* Model Comparative Metrics Grid */}
              <Card variant="default" className="space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                    <BarChart2 className="h-4 w-4 text-sky-600 dark:text-cyan-400" />
                    <span>Benchmark des Modèles Entraînés</span>
                  </h3>
                  <span className="text-[10px] text-slate-400 font-mono">Validation 31 680 points</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
                  {metrics?.models_comparison && Object.entries(metrics.models_comparison).map(([mName, mData]: any) => (
                    <div 
                      key={mName}
                      className={`rounded-xl p-3 border ${
                        mName === metrics.champion_model 
                          ? 'border-sky-500/40 dark:border-cyan-500/40 bg-sky-50 dark:bg-cyan-500/10' 
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5 font-sans">
                        <span className="font-bold text-slate-900 dark:text-white text-[11px] truncate">{mName.replace('_', ' ')}</span>
                        {mName === metrics.champion_model && (
                          <Badge variant="sky" size="xs">BEST</Badge>
                        )}
                      </div>
                      <div className="space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                        <div className="flex justify-between">
                          <span>R² Score :</span>
                          <span className="font-bold text-slate-900 dark:text-white">{(mData.r2_score * 100).toFixed(1)}%</span>
                        </div>
                        <div className="flex justify-between">
                          <span>MAE :</span>
                          <span className="text-slate-700 dark:text-slate-300">{mData.mae_minutes.toFixed(3)} min</span>
                        </div>
                        <div className="flex justify-between">
                          <span>RMSE :</span>
                          <span className="text-slate-700 dark:text-slate-300">{mData.rmse_minutes.toFixed(3)} min</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>

              {/* Détection d'Anomalies & Registre MLOps / GNN */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card variant="default" className="space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 text-rose-500" />
                      <span>Détection d'Anomalies ({anomalies.length})</span>
                    </h3>
                    <Badge variant={anomalies.length > 0 ? 'rose' : 'emerald'} size="xs">
                      {anomalies.length > 0 ? 'ACTIVES' : 'NORMAL'}
                    </Badge>
                  </div>
                  {anomalies.length > 0 ? (
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1 text-xs">
                      {anomalies.map((a) => (
                        <div key={a.anomaly_id} className="p-2.5 rounded-xl border border-rose-200 dark:border-rose-900/40 bg-rose-50/50 dark:bg-rose-950/20 space-y-1">
                          <div className="flex items-center justify-between font-bold">
                            <span className="text-slate-900 dark:text-white truncate pr-2">{a.road_name}</span>
                            <span className="font-mono text-rose-600 dark:text-rose-400 shrink-0">-{a.speed_drop_pct}%</span>
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-slate-500">
                            <span>{a.probable_cause}</span>
                            <span className="font-mono">Score {(a.anomaly_score * 100).toFixed(0)}%</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 py-4 text-center">
                      Aucune rupture anormale de vitesse détectée par rapport aux profils historiques.
                    </p>
                  )}
                </Card>

                {registry && (
                  <Card variant="default" className="space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                      <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                        <GitBranch className="h-4 w-4 text-indigo-500" />
                        <span>Registre MLOps & Recherche GNN</span>
                      </h3>
                      <Badge variant="sky" size="xs">{registry.versions.length} versions</Badge>
                    </div>
                    <div className="space-y-1.5 text-[11px]">
                      {registry.versions.map((v) => (
                        <div key={v.version} className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 flex items-center justify-between">
                          <div>
                            <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{v.version}</span>
                            <span className="ml-2 font-semibold text-slate-600 dark:text-slate-400">{v.model_name}</span>
                          </div>
                          <Badge variant={v.status === 'PRODUCTION_CHAMPION' ? 'emerald' : 'slate'} size="xs">
                            {v.status === 'PRODUCTION_CHAMPION' ? 'PROD' : 'ARCHIVÉ'}
                          </Badge>
                        </div>
                      ))}
                    </div>
                    <div className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/40 text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
                      <strong>GNN Spatio-Temporel ({registry.spatial_gnn_research.candidate_models.join(', ')}) :</strong> {registry.spatial_gnn_research.limitation_reason}
                    </div>
                  </Card>
                )}
              </div>
            </div>
          ) : (
            <Card variant="default" className="p-12 text-center">
              <BrainCircuit className="h-10 w-10 text-sky-600 dark:text-cyan-400 mx-auto animate-pulse" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-3">Prêt pour l'inférence</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
                Sélectionnez une commune d'origine ou votre position pour obtenir les prédictions d'intelligence artificielle.
              </p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};
