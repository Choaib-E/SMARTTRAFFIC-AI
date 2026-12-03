import React from 'react';

interface HudPanelProps {
  title?: string;
  subtitle?: string;
  accent?: 'cyan' | 'purple' | 'amber' | 'emerald' | 'rose' | 'blue';
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

const ACCENT_BORDER: Record<NonNullable<HudPanelProps['accent']>, string> = {
  cyan: 'border-sky-400/30 dark:border-cyan-400/30 shadow-[0_8px_32px_rgba(0,240,255,0.08)]',
  purple: 'border-violet-400/30 dark:border-violet-400/30 shadow-[0_8px_32px_rgba(139,92,246,0.09)]',
  amber: 'border-amber-400/30 dark:border-amber-400/30 shadow-[0_8px_32px_rgba(245,158,11,0.09)]',
  emerald: 'border-emerald-400/30 dark:border-emerald-400/30 shadow-[0_8px_32px_rgba(16,185,129,0.09)]',
  rose: 'border-rose-400/30 dark:border-rose-400/30 shadow-[0_8px_32px_rgba(244,63,94,0.09)]',
  blue: 'border-blue-400/30 dark:border-blue-500/30 shadow-[0_8px_32px_rgba(37,99,235,0.09)]'
};

export const HudPanel: React.FC<HudPanelProps> = ({
  title,
  subtitle,
  accent = 'cyan',
  rightSlot,
  children,
  className = ''
}) => {
  return (
    <div
      className={`rounded-2xl border bg-white/85 dark:bg-[#070d1c]/82 backdrop-blur-xl transition-all duration-300 ${ACCENT_BORDER[accent]} ${className}`}
    >
      {(title || rightSlot) && (
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-slate-200/70 dark:border-white/10">
          <div className="min-w-0">
            {title && (
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-100 truncate">
                {title}
              </div>
            )}
            {subtitle && (
              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{subtitle}</div>
            )}
          </div>
          {rightSlot && <div className="shrink-0">{rightSlot}</div>}
        </div>
      )}
      <div className="p-3.5">{children}</div>
    </div>
  );
};
