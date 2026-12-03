import React, { useState } from 'react';
import { 
  Gauge, 
  Activity, 
  AlertTriangle, 
  Sparkles, 
  TrendingUp, 
  ArrowRight,
  Radio,
  Navigation,
  Flame,
  Filter,
  Download,
  Share2
} from 'lucide-react';
import { TrafficFlowResponse, IncidentItem, TransitNetwork, TrafficSegment, CitizenReportItem, TrafficAnomalyItem } from '../types';
import { TrafficMap } from '../components/TrafficMap';
import { Card, Badge, Button } from '../components/ui';

interface DashboardPageProps {
  flow: TrafficFlowResponse | null;
  incidents: IncidentItem[];
  transit: TransitNetwork | null;
  setActiveTab: (tab: string) => void;
  citizenReports?: CitizenReportItem[];
  anomalies?: TrafficAnomalyItem[];
  onVoteReport?: (reportId: string, voteType: 'CONFIRM' | 'RESOLVE') => void;
  onOpenReportModal?: () => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  flow,
  incidents,
  transit,
  setActiveTab,
  citizenReports = [],
  anomalies = [],
  onVoteReport,
  onOpenReportModal
}) => {
  const [selectedSegment, setSelectedSegment] = useState<TrafficSegment | null>(null);
  const [segmentFilter, setSegmentFilter] = useState<'all' | 'congested' | 'fluid'>('all');
  const [downloadNotice, setDownloadNotice] = useState(false);

  const avgSpeed = flow ? flow.average_speed_kmh : '--';
  const congestionPct = flow ? Math.round(flow.overall_congestion_ratio * 100) : 0;
  const flowSource = flow?.source_type || 'CHARGEMENT';

  // Hotspots calculés dynamiquement depuis les segments
  const sortedHotspots = flow?.segments
    ? [...flow.segments].sort((a, b) => b.congestion_ratio - a.congestion_ratio).slice(0, 3)
    : [];
  const topHotspot = sortedHotspots[0]?.road_name?.split(' (')[0] || 'En attente';

  // Retard moyen réel des incidents
  const avgIncidentDelayMin = incidents.length > 0
    ? Math.round(incidents.reduce((acc, i) => acc + (i.delay_seconds || 0), 0) / incidents.length / 60)
    : 0;

  // Réseau GTFS réel
  const totalStations = transit?.total_stations ?? '--';
  const linesCount = transit?.lines_count ?? 6;

  // Filtrage des segments pour la carte ou la liste
  const displayedSegments = (flow?.segments || []).filter((s) => {
    if (segmentFilter === 'congested') return s.congestion_ratio > 0.35 || s.congestion_level !== 'FLUID';
    if (segmentFilter === 'fluid') return s.congestion_level === 'FLUID';
    return true;
  });

  const exportCsv = () => {
    if (!flow?.segments) return;
    const header = 'id,axe,vitesse_actuelle_kmh,vitesse_libre_kmh,congestion_ratio,niveau\n';
    const rows = flow.segments.map(s => 
      `"${s.segment_id}","${s.road_name}",${s.current_speed_kmh},${s.free_flow_speed_kmh},${s.congestion_ratio},"${s.congestion_level}"`
    ).join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `smarttraffic_flux_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setDownloadNotice(true);
    setTimeout(() => setDownloadNotice(false), 3000);
  };

  return (
    <div className="space-y-6 pb-24 md:pb-6">
      {/* Control Center Status Ticker */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-gradient-to-r dark:from-[#0a1020] dark:via-[#0e172c] dark:to-[#14203d] p-4 sm:p-6 shadow-sm dark:shadow-panel transition-colors">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={flowSource === 'LIVE' ? 'emerald' : 'amber'} size="sm" dot>
              Source Flux : {flowSource === 'LIVE' ? 'TomTom LIVE' : 'HISTORICAL (Calibrage Waze 73.9k)'}
            </Badge>
            <Badge variant="sky" size="sm">
              <Sparkles className="h-3 w-3 mr-1 inline" />
              <span>ML HistGradientBoosting (R² 87%)</span>
            </Badge>
          </div>

          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Centre de Commande & Surveillance du Trafic
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Supervision de {flow?.total_segments || 15} axes OSM • Réseau Casatramway/Busway ({totalStations} arrêts) • Gares ONCF ({transit?.train_stations?.length || 14})
          </p>
        </div>

        {/* Quick Actions */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenReportModal && (
            <Button
              variant="outline"
              size="sm"
              onClick={onOpenReportModal}
              leftIcon={<AlertTriangle className="h-3.5 w-3.5 text-amber-500" />}
            >
              Signaler Incident ({citizenReports.length})
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={exportCsv}
            leftIcon={<Download className="h-3.5 w-3.5" />}
          >
            Exporter Flux CSV
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setActiveTab('routes')}
            leftIcon={<Navigation className="h-3.5 w-3.5 text-sky-600 dark:text-cyan-400" />}
          >
            Itinéraires
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={() => setActiveTab('predictions')}
            rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
          >
            Simulateur IA
          </Button>
        </div>
      </div>

      {downloadNotice && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300 font-semibold animate-in fade-in">
          Fichier CSV des flux de circulation téléchargé avec succès.
        </div>
      )}

      {/* Primary KPI Telemetry Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card variant="default">
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">Vitesse Moyenne</span>
            <div className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20">
              <Gauge className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 sm:mt-3 flex items-baseline space-x-1.5">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white font-mono">{avgSpeed}</span>
            <span className="text-xs font-semibold text-slate-400">km/h</span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[10px] sm:text-[11px] text-slate-400 border-t border-slate-100 dark:border-slate-800/60 pt-2">
            <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-semibold truncate">
              <TrendingUp className="h-3 w-3" />
              <span>{congestionPct < 25 ? 'Flux fluide' : congestionPct < 45 ? 'Trafic modéré' : 'Chargé'}</span>
            </span>
            <span className="font-mono text-slate-400 hidden sm:inline">{flow?.total_segments || 0} axes</span>
          </div>
        </Card>

        <Card variant="default">
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">Taux Congestion</span>
            <div className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20">
              <Activity className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 sm:mt-3 flex items-baseline space-x-1.5">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white font-mono">{congestionPct}%</span>
            <Badge
              variant={congestionPct > 50 ? 'rose' : congestionPct > 25 ? 'amber' : 'emerald'}
              size="xs"
            >
              {congestionPct > 50 ? 'Dense' : congestionPct > 25 ? 'Modéré' : 'Fluide'}
            </Badge>
          </div>
          <div className="mt-2 flex items-center justify-between text-[10px] sm:text-[11px] text-slate-400 border-t border-slate-100 dark:border-slate-800/60 pt-2">
            <span className="truncate">Point chaud :</span>
            <span className="text-slate-700 dark:text-slate-300 font-semibold truncate max-w-[110px]">{topHotspot}</span>
          </div>
        </Card>

        <Card variant="default">
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">Perturbations</span>
            <div className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-xl bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 sm:mt-3 flex items-baseline space-x-1.5">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white font-mono">{incidents.length}</span>
            <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">zones</span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[10px] sm:text-[11px] text-slate-400 border-t border-slate-100 dark:border-slate-800/60 pt-2">
            <span>Retard moyen :</span>
            <span className="font-mono text-rose-600 dark:text-rose-300 font-bold">+{avgIncidentDelayMin} min</span>
          </div>
        </Card>

        <Card variant="default">
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">Transport GTFS</span>
            <div className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-xl bg-sky-50 dark:bg-cyan-500/10 text-sky-600 dark:text-cyan-400 border border-sky-200 dark:border-cyan-500/20">
              <Radio className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 sm:mt-3 flex items-baseline space-x-1.5">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white font-mono">{totalStations}</span>
            <span className="text-xs font-semibold text-sky-600 dark:text-cyan-400">arrêts</span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[10px] sm:text-[11px] text-slate-400 border-t border-slate-100 dark:border-slate-800/60 pt-2">
            <span>Lignes GTFS :</span>
            <span className="font-mono text-slate-700 dark:text-slate-300 font-bold">{linesCount} (T1-T4, BW1-2)</span>
          </div>
        </Card>
      </div>

      {/* Main Operational Section: Map + Live Feed & Hotspots */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="lg:col-span-3 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center space-x-2">
              <span className="h-2 w-2 rounded-full bg-sky-600 dark:bg-cyan-400" />
              <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white tracking-wide uppercase">
                Cartographie Télémétrique & Réseaux OSM / GTFS
              </h2>
            </div>

            {/* Segment Filter pills */}
            <div className="flex items-center space-x-1.5 bg-slate-100 dark:bg-slate-900/60 p-1 rounded-xl border border-slate-200/80 dark:border-slate-800 text-[11px]">
              <button
                type="button"
                onClick={() => setSegmentFilter('all')}
                className={`px-2.5 py-0.5 rounded-lg font-bold transition-all ${
                  segmentFilter === 'all'
                    ? 'bg-white dark:bg-slate-800 text-sky-600 dark:text-cyan-400 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Tous ({flow?.segments?.length || 0})
              </button>
              <button
                type="button"
                onClick={() => setSegmentFilter('congested')}
                className={`px-2.5 py-0.5 rounded-lg font-bold transition-all ${
                  segmentFilter === 'congested'
                    ? 'bg-white dark:bg-slate-800 text-amber-600 dark:text-amber-400 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Ralentis
              </button>
              <button
                type="button"
                onClick={() => setSegmentFilter('fluid')}
                className={`px-2.5 py-0.5 rounded-lg font-bold transition-all ${
                  segmentFilter === 'fluid'
                    ? 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Fluides
              </button>
            </div>
          </div>

          <TrafficMap
            segments={displayedSegments}
            incidents={incidents}
            transit={transit}
            selectedSegment={selectedSegment}
            onSelectSegment={setSelectedSegment}
            heightClass="h-[480px] sm:h-[620px]"
            citizenReports={citizenReports}
            onVoteReport={onVoteReport}
            anomalies={anomalies}
          />
        </div>

        <div className="space-y-4">
          {/* Détection des Points Chauds de Congestion */}
          {sortedHotspots.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0a1020]/90 p-4 shadow-sm">
              <div className="flex items-center space-x-2 mb-3 text-xs font-bold text-slate-900 dark:text-white uppercase">
                <Flame className="h-4 w-4 text-amber-500" />
                <span>Axes Plus Chargés</span>
              </div>
              <div className="space-y-2">
                {sortedHotspots.map((hs) => (
                  <button
                    key={hs.segment_id}
                    type="button"
                    onClick={() => setSelectedSegment(hs)}
                    className="w-full text-left rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-2.5 hover:border-sky-400 transition-all text-xs"
                  >
                    <div className="flex justify-between font-bold text-slate-800 dark:text-slate-100">
                      <span className="truncate pr-2">{hs.road_name}</span>
                      <span className="font-mono text-amber-600 dark:text-amber-400">{Math.round(hs.congestion_ratio * 100)}%</span>
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5 font-mono">
                      {hs.current_speed_kmh} / {hs.free_flow_speed_kmh} km/h ({hs.source_type})
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Incidents / Scénarios signalés */}
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <span className="h-2 w-2 rounded-full bg-rose-500" />
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white tracking-wide uppercase">
                Incidents & Travaux
              </h3>
            </div>
            <Badge variant="rose" size="xs">
              {incidents.length} ACTIFS
            </Badge>
          </div>

          <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
            {incidents.length > 0 ? (
              incidents.map((inc) => (
                <div
                  key={inc.incident_id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0a1020]/90 p-3.5 backdrop-blur-md shadow-sm hover:border-rose-500/40 transition-all text-xs"
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-extrabold text-slate-900 dark:text-white text-[13px] truncate pr-2">{inc.road_name}</span>
                    <span className="font-mono text-[10px] font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 px-1.5 py-0.5 rounded border border-rose-200 dark:border-rose-500/20 shrink-0">
                      +{Math.round(inc.delay_seconds / 60)} min
                    </span>
                  </div>
                  <p className="text-slate-500 dark:text-slate-400 leading-relaxed text-[11px] mb-2">{inc.description}</p>
                  <div className="flex items-center justify-between text-[10px] text-slate-400 dark:text-slate-500 border-t border-slate-100 dark:border-slate-800/50 pt-2 font-mono">
                    <span>Sévérité : {inc.magnitude}/3</span>
                    <span className={inc.source_type === 'LIVE' ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                      {inc.source_type === 'LIVE' ? 'TomTom LIVE' : `Mode ${inc.source_type}`}
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-6 text-center text-xs text-slate-500">
                Aucun incident signalé sur les axes surveillés.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
