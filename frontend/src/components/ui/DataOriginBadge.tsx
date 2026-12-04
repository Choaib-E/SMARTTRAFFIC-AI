import React from 'react';
import {
  Radio,
  BrainCircuit,
  FlaskConical,
  Database,
  TrainFront,
  Gauge,
  AlertCircle
} from 'lucide-react';

export type DataOriginType =
  | 'REAL'
  | 'LIVE'
  | 'PREDICTED'
  | 'SIMULATED'
  | 'HISTORICAL'
  | 'GTFS'
  | 'ESTIMATED'
  | 'UNAVAILABLE';

interface DataOriginBadgeProps {
  origin: DataOriginType;
  label?: string;
  compact?: boolean;
  className?: string;
}

const ORIGIN_META: Record<
  DataOriginType,
  {
    tag: string;
    defaultDesc: string;
    classes: string;
    dotColor: string;
    Icon: React.FC<{ className?: string }>;
  }
> = {
  REAL: {
    tag: 'REAL',
    defaultDesc: 'Source réelle vérifiée',
    classes:
      'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/40 shadow-[0_0_12px_rgba(16,185,129,0.2)]',
    dotColor: 'bg-emerald-400',
    Icon: Radio
  },
  LIVE: {
    tag: 'LIVE',
    defaultDesc: 'Flux temps réel actif',
    classes:
      'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/45 shadow-[0_0_12px_rgba(16,185,129,0.22)]',
    dotColor: 'bg-emerald-400',
    Icon: Radio
  },
  PREDICTED: {
    tag: 'PREDICTED',
    defaultDesc: 'Inférence IA HistGradientBoosting / SHAP',
    classes:
      'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/40 shadow-[0_0_12px_rgba(139,92,246,0.25)]',
    dotColor: 'bg-violet-400',
    Icon: BrainCircuit
  },
  SIMULATED: {
    tag: 'SIMULATED',
    defaultDesc: 'Moteur de simulation ou trajectoire estimée sans capteur',
    classes:
      'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40 shadow-[0_0_12px_rgba(245,158,11,0.25)]',
    dotColor: 'bg-amber-400',
    Icon: FlaskConical
  },
  ESTIMATED: {
    tag: 'ESTIMATED',
    defaultDesc: 'Valeur calculée par modèle statistique / WLTP / GTFS',
    classes:
      'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/40',
    dotColor: 'bg-orange-400',
    Icon: Gauge
  },
  GTFS: {
    tag: 'GTFS',
    defaultDesc: 'Données planifiées officielles Casatramway / Busway',
    classes:
      'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/40',
    dotColor: 'bg-sky-400',
    Icon: TrainFront
  },
  HISTORICAL: {
    tag: 'HISTORICAL',
    defaultDesc: 'Profils Waze 73.9k / OSM PBF / Archives',
    classes:
      'bg-cyan-500/15 text-sky-700 dark:text-cyan-300 border-cyan-500/40 shadow-[0_0_12px_rgba(0,240,255,0.2)]',
    dotColor: 'bg-cyan-400',
    Icon: Database
  },
  UNAVAILABLE: {
    tag: 'UNAVAILABLE',
    defaultDesc: 'Source externe non raccordée ou indisponible',
    classes:
      'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-400/40',
    dotColor: 'bg-slate-400',
    Icon: AlertCircle
  }
};

export const DataOriginBadge: React.FC<DataOriginBadgeProps> = ({
  origin,
  label,
  compact = false,
  className = ''
}) => {
  const meta = ORIGIN_META[origin] || ORIGIN_META.HISTORICAL;
  const Icon = meta.Icon;

  return (
    <span
      title={meta.defaultDesc}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider backdrop-blur-md ${meta.classes} ${className}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${meta.dotColor} ${
          origin === 'REAL' || origin === 'LIVE' ? 'animate-pulse' : ''
        }`}
      />
      <Icon className="h-3 w-3 shrink-0" />
      <span>{meta.tag}</span>
      {!compact && label && <span className="font-medium normal-case opacity-90">· {label}</span>}
    </span>
  );
};
