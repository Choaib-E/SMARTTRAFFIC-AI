import React from 'react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'subtle' | 'elevated' | 'glass';
  interactive?: boolean;
}

export const Card: React.FC<CardProps> = ({
  children,
  variant = 'default',
  interactive = false,
  className = '',
  ...props
}) => {
  const variantStyles = {
    default: 'border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0a1020]/90 shadow-sm dark:shadow-panel',
    subtle: 'border border-slate-200/60 dark:border-slate-800/50 bg-slate-50/60 dark:bg-slate-900/40',
    elevated: 'border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0e172c] shadow-lg dark:shadow-2xl',
    glass: 'glass-panel'
  };

  const interactiveStyles = interactive
    ? 'hover:border-sky-400 dark:hover:border-cyan-500/50 hover:shadow-md transition-all duration-200 cursor-pointer'
    : '';

  return (
    <div
      className={`rounded-2xl p-4 sm:p-5 transition-colors ${variantStyles[variant]} ${interactiveStyles} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};
