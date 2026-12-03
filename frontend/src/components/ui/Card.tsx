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
    default: 'border border-slate-200/90 dark:border-slate-800/90 bg-white/95 dark:bg-[#0a1020]/93 backdrop-blur-md shadow-sm dark:shadow-panel',
    subtle: 'border border-slate-200/75 dark:border-slate-800/70 bg-slate-50/88 dark:bg-slate-900/78 backdrop-blur-sm',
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
