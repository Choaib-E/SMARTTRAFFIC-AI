import React from 'react';
import { Radio, BrainCircuit, FlaskConical, Database } from 'lucide-react';

export type DataOriginType = 'REAL' | 'PREDICTED' | 'SIMULATED' | 'HISTORICAL';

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
    defaultDesc: 'Moteur de simulation graphe routier',
    classes:
      'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40 shadow-[0_0_12px_rgba(245,158,11,0.25)]',
    dotColor: 'bg-amber-400',
    Icon: FlaskConical
  },
  HISTORICAL: {
    tag: 'HISTORICAL',
    defaultDesc: 'Profils Waze 73.9k / OSM PBF',
    classes:
      'bg-cyan-500/15 text-sky-700 dark:text-cyan-300 border-cyan-500/40 shadow-[0_0_12px_rgba(0,240,255,0.2)]',
    dotColor: 'bg-cyan-400',
    Icon: Database
  }
};

export const DataOriginBadge: React.FC<DataOriginBadgeProps> = ({
  origin,
  label,
  compact = false,
  className = ''
}) => {
  const meta = ORIGIN_META[origin];
  const Icon = meta.Icon;

  return (
    <span
      title={meta.defaultDesc}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider backdrop-blur-md ${meta.classes} ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotColor} ${origin === 'REAL' ? 'animate-pulse' : ''}`} />
      <Icon className="h-3 w-3 shrink-0" />
      <span>{meta.tag}</span>
      {!compact && label && <span className="font-medium normal-case opacity-90">· {label}</span>}
    </span>
  );
};
