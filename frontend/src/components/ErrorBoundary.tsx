import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallbackTitle?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("SmartTraffic UI ErrorBoundary caught an error:", error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center min-h-[300px] p-6 text-center rounded-2xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/50 dark:bg-rose-950/20 backdrop-blur-md">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 mb-4">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white mb-1">
            {this.props.fallbackTitle || "Une anomalie d'affichage est survenue"}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mb-4 font-mono">
            {this.state.error?.message || "Erreur inattendue dans le module de visualisation"}
          </p>
          <button
            type="button"
            onClick={this.handleReset}
            className="flex items-center space-x-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-2 text-xs font-bold shadow-md hover:opacity-90 active:scale-95 transition-all"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Réessayer l'affichage</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
