import React, { useState } from 'react';
import { 
  Activity, 
  Map, 
  BrainCircuit, 
  Navigation, 
  BarChart3, 
  ShieldAlert,
  Menu,
  User,
  X,
  Database,
  Search,
  Bell,
  Building2,
  Layers,
  Box,
  Sliders,
  Flame
} from 'lucide-react';

interface BottomNavProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onOpenAuth?: () => void;
  onOpenCommandPalette?: () => void;
  onOpenNotifications?: () => void;
  unreadCount?: number;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  setActiveTab,
  onOpenAuth,
  onOpenCommandPalette,
  onOpenNotifications,
  unreadCount = 2
}) => {
  const [moreOpen, setMoreOpen] = useState(false);

  const mainNavItems = [
    { id: 'dashboard', label: 'Contrôle', icon: Activity },
    { id: 'digitaltwin', label: 'Carte 3D', icon: Box },
    { id: 'simulator', label: 'Simuler', icon: Sliders },
    { id: 'routes', label: 'Trajets', icon: Navigation },
  ];

  return (
    <>
      {moreOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm md:hidden flex items-end animate-in fade-in duration-200"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="w-full rounded-t-3xl border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0a1020] p-5 pb-24 space-y-3 shadow-2xl max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-center -mt-2 mb-2">
              <div className="h-1.5 w-12 rounded-full bg-slate-300 dark:bg-slate-700" />
            </div>

            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Modules Avancés & Outils</span>
                <p className="text-[11px] text-slate-400">Casablanca Smart Mobility Platform</p>
              </div>
              <button 
                type="button" 
                onClick={() => setMoreOpen(false)} 
                className="text-slate-400 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              {onOpenCommandPalette && (
                <button
                  type="button"
                  onClick={() => { setMoreOpen(false); onOpenCommandPalette(); }}
                  className="flex items-center space-x-2.5 rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/60"
                >
                  <Search className="h-4 w-4 text-sky-500" />
                  <span>Recherche (⌘K)</span>
                </button>
              )}

              {onOpenNotifications && (
                <button
                  type="button"
                  onClick={() => { setMoreOpen(false); onOpenNotifications(); }}
                  className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/60"
                >
                  <div className="flex items-center space-x-2.5">
                    <Bell className="h-4 w-4 text-amber-500" />
                    <span>Alertes</span>
                  </div>
                  {unreadCount > 0 && (
                    <span className="rounded-full bg-rose-500 px-1.5 py-0.2 text-[10px] font-bold text-white">
                      {unreadCount}
                    </span>
                  )}
                </button>
              )}
            </div>

            <div className="space-y-1.5 pt-2">
              <button
                type="button"
                onClick={() => { setActiveTab('heatmap'); setMoreOpen(false); }}
                className={`flex w-full items-center justify-between rounded-xl p-3 text-xs font-semibold transition-all ${
                  activeTab === 'heatmap'
                    ? 'bg-sky-50 dark:bg-cyan-500/10 text-sky-600 dark:text-cyan-400 border border-sky-200 dark:border-cyan-500/30'
                    : 'text-slate-700 dark:text-slate-300 border border-slate-200/60 dark:border-slate-800/60'
                }`}
              >
                <div className="flex items-center space-x-3">
                  <Flame className="h-4 w-4 text-rose-500" />
                  <div className="text-left">
                    <p className="font-bold">Heatmap 24h</p>
                    <p className="text-[10px] text-slate-400">Congestion, risques, parkings, air</p>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => { setActiveTab('predictions'); setMoreOpen(false); }}
                className={`flex w-full items-center justify-between rounded-xl p-3 text-xs font-semibold transition-all ${
                  activeTab === 'predictions'
                    ? 'bg-sky-50 dark:bg-cyan-500/10 text-sky-600 dark:text-cyan-400 border border-sky-200 dark:border-cyan-500/30'
                    : 'text-slate-700 dark:text-slate-300 border border-slate-200/60 dark:border-slate-800/60'
                }`}
              >
                <div className="flex items-center space-x-3">
                  <BrainCircuit className="h-4 w-4 text-violet-500" />
                  <div className="text-left">
                    <p className="font-bold">Prédictions IA & SHAP</p>
                    <p className="text-[10px] text-slate-400">Timeline & propagation 3D</p>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => { setActiveTab('map'); setMoreOpen(false); }}
                className={`flex w-full items-center justify-between rounded-xl p-3 text-xs font-semibold transition-all ${
                  activeTab === 'map'
                    ? 'bg-sky-50 dark:bg-cyan-500/10 text-sky-600 dark:text-cyan-400 border border-sky-200 dark:border-cyan-500/30'
                    : 'text-slate-700 dark:text-slate-300 border border-slate-200/60 dark:border-slate-800/60'
                }`}
              >
                <div className="flex items-center space-x-3">
                  <Map className="h-4 w-4 text-emerald-500" />
                  <div className="text-left">
                    <p className="font-bold">Carte Monde Leaflet</p>
                    <p className="text-[10px] text-slate-400">OSM, Satellite ESRI & Signalements</p>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => { setActiveTab('smartcity'); setMoreOpen(false); }}
                className={`flex w-full items-center justify-between rounded-xl p-3 text-xs font-semibold transition-all ${
                  activeTab === 'smartcity'
                    ? 'bg-sky-50 dark:bg-cyan-500/10 text-sky-600 dark:text-cyan-400 border border-sky-200 dark:border-cyan-500/30'
                    : 'text-slate-700 dark:text-slate-300 border border-slate-200/60 dark:border-slate-800/60'
                }`}
              >
                <div className="flex items-center space-x-3">
                  <Building2 className="h-4 w-4 text-emerald-500" />
                  <div className="text-left">
                    <p className="font-bold">Smart City Hub</p>
                    <p className="text-[10px] text-slate-400">Air, Parkings OSM, Risques, Secours</p>
                  </div>
                </div>
                <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-500/10 px-2 py-0.5 rounded-full">
                  NEW
                </span>
              </button>

              <button
                type="button"
                onClick={() => { setActiveTab('mlops'); setMoreOpen(false); }}
                className={`flex w-full items-center justify-between rounded-xl p-3 text-xs font-semibold transition-all ${
                  activeTab === 'mlops'
                    ? 'bg-sky-50 dark:bg-cyan-500/10 text-sky-600 dark:text-cyan-400 border border-sky-200 dark:border-cyan-500/30'
                    : 'text-slate-700 dark:text-slate-300 border border-slate-200/60 dark:border-slate-800/60'
                }`}
              >
                <div className="flex items-center space-x-3">
                  <Layers className="h-4 w-4 text-indigo-500" />
                  <div className="text-left">
                    <p className="font-bold">Data & MLOps</p>
                    <p className="text-[10px] text-slate-400">SHAP, GNN, MLflow, Qualité 15/15</p>
                  </div>
                </div>
                <span className="text-[10px] font-mono text-indigo-600 dark:text-cyan-400 font-bold bg-indigo-50 dark:bg-cyan-500/10 px-2 py-0.5 rounded-full">
                  XAI
                </span>
              </button>

              <button
                type="button"
                onClick={() => { setActiveTab('bigdata'); setMoreOpen(false); }}
                className={`flex w-full items-center justify-between rounded-xl p-3 text-xs font-semibold transition-all ${
                  activeTab === 'bigdata'
                    ? 'bg-sky-50 dark:bg-cyan-500/10 text-sky-600 dark:text-cyan-400 border border-sky-200 dark:border-cyan-500/30'
                    : 'text-slate-700 dark:text-slate-300 border border-slate-200/60 dark:border-slate-800/60'
                }`}
              >
                <div className="flex items-center space-x-3">
                  <Database className="h-4 w-4 text-indigo-500" />
                  <div className="text-left">
                    <p className="font-bold">Cluster Big Data</p>
                    <p className="text-[10px] text-slate-400">Hadoop, YARN, Spark, Hive</p>
                  </div>
                </div>
                <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-500/10 px-2 py-0.5 rounded-full">
                  ACTIF
                </span>
              </button>

              <button
                type="button"
                onClick={() => { setActiveTab('analytics'); setMoreOpen(false); }}
                className={`flex w-full items-center justify-between rounded-xl p-3 text-xs font-semibold transition-all ${
                  activeTab === 'analytics'
                    ? 'bg-sky-50 dark:bg-cyan-500/10 text-sky-600 dark:text-cyan-400 border border-sky-200 dark:border-cyan-500/30'
                    : 'text-slate-700 dark:text-slate-300 border border-slate-200/60 dark:border-slate-800/60'
                }`}
              >
                <div className="flex items-center space-x-3">
                  <BarChart3 className="h-4 w-4 text-amber-500" />
                  <div className="text-left">
                    <p className="font-bold">Analytique & HDFS</p>
                    <p className="text-[10px] text-slate-400">73 920 obs, 22 communes</p>
                  </div>
                </div>
                <span className="text-[10px] font-mono text-slate-500 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">
                  74k
                </span>
              </button>

              <button
                type="button"
                onClick={() => { setActiveTab('admin'); setMoreOpen(false); }}
                className={`flex w-full items-center justify-between rounded-xl p-3 text-xs font-semibold transition-all ${
                  activeTab === 'admin'
                    ? 'bg-sky-50 dark:bg-cyan-500/10 text-sky-600 dark:text-cyan-400 border border-sky-200 dark:border-cyan-500/30'
                    : 'text-slate-700 dark:text-slate-300 border border-slate-200/60 dark:border-slate-800/60'
                }`}
              >
                <div className="flex items-center space-x-3">
                  <ShieldAlert className="h-4 w-4 text-rose-500" />
                  <div className="text-left">
                    <p className="font-bold">Supervision & Fournisseurs</p>
                    <p className="text-[10px] text-slate-400">APIs Waze, OSRM, OpenMeteo</p>
                  </div>
                </div>
              </button>

              {onOpenAuth && (
                <button
                  type="button"
                  onClick={() => { setMoreOpen(false); onOpenAuth(); }}
                  className="flex w-full items-center space-x-3 rounded-xl p-3 text-xs font-semibold text-slate-700 dark:text-slate-300 border border-slate-200/60 dark:border-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-900"
                >
                  <User className="h-4 w-4 text-sky-500" />
                  <div className="text-left">
                    <p className="font-bold">Mon Compte & Favoris</p>
                    <p className="text-[10px] text-slate-400">Connexion JWT & préférences</p>
                  </div>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Bottom Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 flex min-h-16 items-center justify-around border-t border-slate-200 dark:border-slate-800/80 bg-white/95 dark:bg-[#060a14]/95 backdrop-blur-xl px-1 sm:px-2 pt-1 md:hidden transition-colors pb-safe">
        {mainNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => { setMoreOpen(false); setActiveTab(item.id); }}
              className={`flex flex-col items-center justify-center flex-1 h-full py-1 transition-all ${
                isActive
                  ? 'text-sky-600 dark:text-cyan-400 font-bold'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <div className={`p-1 rounded-xl transition-all ${isActive ? 'bg-sky-50 dark:bg-cyan-500/10' : ''}`}>
                <Icon className="h-5 w-5" />
              </div>
              <span className="text-[10px] mt-0.5 tracking-tight">{item.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setMoreOpen(!moreOpen)}
          className={`flex flex-col items-center justify-center flex-1 h-full py-1 transition-all relative ${
            moreOpen || ['analytics', 'bigdata', 'admin', 'smartcity', 'mlops', 'heatmap', 'predictions', 'map'].includes(activeTab)
              ? 'text-sky-600 dark:text-cyan-400 font-bold'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <div className={`p-1 rounded-xl relative ${moreOpen ? 'bg-sky-50 dark:bg-cyan-500/10' : ''}`}>
            <Menu className="h-5 w-5" />
            {unreadCount > 0 && !moreOpen && (
              <span className="absolute top-0.5 right-0.5 h-2 w-2 rounded-full bg-rose-500" />
            )}
          </div>
          <span className="text-[10px] mt-0.5 tracking-tight">Plus</span>
        </button>
      </nav>
    </>
  );
};
