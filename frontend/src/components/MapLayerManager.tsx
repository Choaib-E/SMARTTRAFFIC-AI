import React from 'react';
import {
  Layers,
  TrainFront,
  Route as RouteIcon,
  Eye,
  EyeOff,
  RotateCcw,
  Radio,
  X
} from 'lucide-react';
import {
  ALL_OFF_INFRA_LAYERS,
  ALL_ON_INFRA_LAYERS,
  DEFAULT_INFRA_LAYERS,
  MapInfraLayersState,
  ROAD_CATEGORY_META,
  TRANSIT_LINE_META,
  TransitLineKey
} from '../config/transportLayers';

interface MapLayerManagerProps {
  layers: MapInfraLayersState;
  onChange: (next: MapInfraLayersState) => void;
  onClose?: () => void;
  realGpsAvailable?: boolean;
  className?: string;
}

const LINE_KEYS: TransitLineKey[] = ['T1', 'T2', 'T3', 'T4', 'BW1', 'BW2'];

export const MapLayerManager: React.FC<MapLayerManagerProps> = ({
  layers,
  onChange,
  onClose,
  realGpsAvailable = false,
  className = ''
}) => {
  const toggleLine = (key: TransitLineKey) => {
    onChange({
      ...layers,
      lines: { ...layers.lines, [key]: !layers.lines[key] }
    });
  };

  const toggleRoad = (key: keyof MapInfraLayersState['roads']) => {
    onChange({
      ...layers,
      roads: { ...layers.roads, [key]: !layers.roads[key] }
    });
  };

  return (
    <div
      className={`w-72 max-w-[calc(100vw-28px)] max-h-[66dvh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-white/15 bg-white/95 dark:bg-[#070d1c]/95 backdrop-blur-xl p-3.5 shadow-2xl text-xs text-slate-800 dark:text-slate-100 space-y-3 ${className}`}
    >
      {/* En-tête + actions globales */}
      <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-white/10 pb-2">
        <div className="flex items-center gap-1.5 font-extrabold uppercase tracking-wider text-[11px] text-sky-600 dark:text-cyan-400">
          <Layers className="h-3.5 w-3.5" />
          <span>Gestionnaire de Couches</span>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer les couches"
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Boutons rapides : Tout afficher / Tout masquer / Réinitialiser */}
      <div className="grid grid-cols-3 gap-1.5 text-[10px] font-bold">
        <button
          type="button"
          onClick={() => onChange(ALL_ON_INFRA_LAYERS)}
          className="inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 py-1.5 px-1.5 hover:bg-emerald-500/20"
        >
          <Eye className="h-3 w-3 shrink-0" />
          <span className="truncate">Tout afficher</span>
        </button>
        <button
          type="button"
          onClick={() => onChange(ALL_OFF_INFRA_LAYERS)}
          className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 py-1.5 px-1.5 hover:bg-slate-200 dark:hover:bg-slate-800"
        >
          <EyeOff className="h-3 w-3 shrink-0" />
          <span className="truncate">Tout masquer</span>
        </button>
        <button
          type="button"
          onClick={() => onChange(DEFAULT_INFRA_LAYERS)}
          className="inline-flex items-center justify-center gap-1 rounded-lg border border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-cyan-300 py-1.5 px-1.5 hover:bg-sky-500/20"
        >
          <RotateCcw className="h-3 w-3 shrink-0" />
          <span className="truncate">Réinit.</span>
        </button>
      </div>

      {/* Catégorie 1 : TRANSPORT PUBLIC */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <TrainFront className="h-3 w-3 text-amber-500" />
          <span>Transport Public (GTFS)</span>
        </div>

        <div className="space-y-1">
          {LINE_KEYS.map((key) => {
            const meta = TRANSIT_LINE_META[key];
            const active = layers.lines[key];
            return (
              <label
                key={key}
                className={`flex items-center justify-between rounded-xl border px-2.5 py-1.5 cursor-pointer transition-all ${
                  active
                    ? 'border-slate-200 dark:border-white/15 bg-slate-50/90 dark:bg-white/5'
                    : 'border-transparent opacity-60 hover:opacity-90'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={() => toggleLine(key)}
                    className="accent-cyan-500 h-3.5 w-3.5 shrink-0"
                  />
                  <span
                    className="h-2.5 w-4 rounded-sm shrink-0"
                    style={{
                      backgroundColor: meta.color,
                      border: meta.mode === 'busway' ? '1px dashed #ffffff' : undefined
                    }}
                  />
                  <span className="font-bold text-[11px] truncate">{meta.label}</span>
                </span>
                <span className="text-[9px] font-mono text-slate-400 shrink-0 ml-1">
                  {meta.mode === 'busway' ? 'BUSWAY' : 'TRAM'}
                </span>
              </label>
            );
          })}

          <label className="flex items-center justify-between rounded-xl border border-slate-200/80 dark:border-white/10 px-2.5 py-1.5 cursor-pointer bg-slate-50/70 dark:bg-white/5">
            <span className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={layers.stations}
                onChange={() => onChange({ ...layers, stations: !layers.stations })}
                className="accent-cyan-500 h-3.5 w-3.5"
              />
              <span className="h-2.5 w-2.5 rounded-full bg-sky-500 border border-white shrink-0" />
              <span className="font-semibold text-[11px]">Stations de transport (154)</span>
            </span>
          </label>

          <label className="flex items-center justify-between rounded-xl border border-slate-200/80 dark:border-white/10 px-2.5 py-1.5 cursor-pointer bg-slate-50/70 dark:bg-white/5">
            <span className="flex items-center gap-2 min-w-0">
              <input
                type="checkbox"
                checked={layers.vehicles}
                onChange={() => onChange({ ...layers, vehicles: !layers.vehicles })}
                className="accent-cyan-500 h-3.5 w-3.5 shrink-0"
              />
              <Radio className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
              <span className="font-semibold text-[11px] truncate">Véhicules en mouvement</span>
            </span>
            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300 shrink-0">
              {realGpsAvailable ? 'GPS LIVE' : 'SIMULÉ'}
            </span>
          </label>
        </div>
      </div>

      {/* Catégorie 2 : RÉSEAU ROUTIER */}
      <div className="space-y-1.5 pt-1 border-t border-slate-200/80 dark:border-white/10">
        <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <RouteIcon className="h-3 w-3 text-rose-500" />
          <span>Réseau Routier (OSM)</span>
        </div>

        <div className="space-y-1">
          {ROAD_CATEGORY_META.map((rc) => {
            const active = layers.roads[rc.key];
            return (
              <label
                key={rc.key}
                className={`flex items-center justify-between rounded-xl border px-2.5 py-1.5 cursor-pointer transition-all ${
                  active
                    ? 'border-slate-200 dark:border-white/15 bg-slate-50/90 dark:bg-white/5'
                    : 'border-transparent opacity-60 hover:opacity-90'
                }`}
              >
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={() => toggleRoad(rc.key)}
                    className="accent-cyan-500 h-3.5 w-3.5"
                  />
                  <span className="h-1.5 w-4 rounded-full shrink-0" style={{ backgroundColor: rc.color }} />
                  <span className="font-bold text-[11px]">{rc.label}</span>
                </span>
                <span className="text-[9px] text-slate-400 font-mono">{rc.width}</span>
              </label>
            );
          })}
        </div>
      </div>

      {/* Légende transparente Aller/Retour & Simulation */}
      <div className="rounded-xl bg-slate-100/80 dark:bg-white/5 p-2 text-[10px] text-slate-500 dark:text-slate-400 space-y-1">
        <div className="flex items-center justify-between">
          <span>Tracé plein : Aller · Pointillé léger : Retour</span>
        </div>
        <div className="text-[9px] text-amber-600 dark:text-amber-300 font-medium">
          {realGpsAvailable
            ? 'Positions véhicules issues du flux GPS opérateur.'
            : 'Positions tramways/busway estimées d’après les tracés & fréquences GTFS (aucun GPS temps réel).'}
        </div>
      </div>
    </div>
  );
};
