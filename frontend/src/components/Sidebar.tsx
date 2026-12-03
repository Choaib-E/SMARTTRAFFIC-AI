import React from 'react';
import { 
  Activity, 
  Map, 
  BrainCircuit, 
  Navigation, 
  BarChart3, 
  ShieldAlert, 
  ChevronLeft, 
  ChevronRight, 
  Radio, 
  Database, 
  Sliders,
  Search,
  Sparkles,
  Building2,
  Layers,
  Box,
  Flame,
  X
} from 'lucide-react';
import { Tooltip } from './ui/Tooltip';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  collapsed: boolean;
  setCollapsed: (c: boolean) => void;
  onOpenCommandPalette?: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  collapsed,
  setCollapsed,
  onOpenCommandPalette,
  mobileOpen = false,
  onCloseMobile
}) => {
  const navItems = [
    { id: 'dashboard', label: 'Vue Contrôle', icon: Activity, badge: 'LIVE', badgeColor: 'emerald' },
    { id: 'digitaltwin', label: 'Carte 2D / 3D', icon: Box, badge: 'OSM', badgeColor: 'sky' },
    { id: 'simulator', label: 'Simulateur', icon: Sliders, badge: 'SIM', badgeColor: 'amber' },
    { id: 'heatmap', label: 'Heatmap 24h', icon: Flame, badge: '7×24', badgeColor: 'rose' },
    { id: 'predictions', label: 'IA & SHAP', icon: BrainCircuit, badge: 'R² 87%', badgeColor: 'sky' },
    { id: 'routes', label: 'Itinéraires', icon: Navigation, badge: null, badgeColor: null },
    { id: 'smartcity', label: 'Smart City Hub', icon: Building2, badge: 'OSM', badgeColor: 'emerald' },
    { id: 'analytics', label: 'Data Viz Lab', icon: BarChart3, badge: 'LAB', badgeColor: 'slate' },
    { id: 'mlops', label: 'Data & MLOps', icon: Layers, badge: 'SHAP', badgeColor: 'indigo' },
    { id: 'bigdata', label: 'Big Data Flow', icon: Database, badge: 'HADOOP', badgeColor: 'indigo' },
    { id: 'map', label: 'Carte Monde', icon: Map, badge: null, badgeColor: null },
    { id: 'admin', label: 'Supervision', icon: ShieldAlert, badge: null, badgeColor: null },
  ];

  const handleSelectTab = (tabId: string) => {
    setActiveTab(tabId);
    onCloseMobile?.();
  };

  const sidebarContent = (isMobileDrawer: boolean) => {
    const isCollapsed = isMobileDrawer ? false : collapsed;
    return (
      <>
        {/* Brand Header */}
        <div className="flex h-14 sm:h-16 items-center justify-between px-4 border-b border-slate-200/60 dark:border-white/10">
          <div
            onClick={() => handleSelectTab('dashboard')}
            className="flex items-center space-x-3 cursor-pointer overflow-hidden group"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-sky-500 to-indigo-600 dark:from-cyan-500 dark:to-blue-600 shadow-md dark:shadow-glow-cyan group-hover:scale-105 transition-transform">
              <Radio className="h-5 w-5 text-white dark:text-black" />
            </div>
            {!isCollapsed && (
              <div className="flex flex-col truncate">
                <div className="flex items-center space-x-1.5">
                  <span className="font-extrabold tracking-tight text-slate-900 dark:text-white text-base">SmartTraffic</span>
                  <span className="rounded bg-sky-500/15 dark:bg-cyan-500/15 px-1 py-0.2 text-[10px] font-bold text-sky-700 dark:text-cyan-300 border border-sky-500/30 dark:border-cyan-500/30">AI</span>
                </div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono tracking-wider">CASABLANCA V2</span>
              </div>
            )}
          </div>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Fermer le menu"
              className="h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 dark:border-white/15 bg-white/70 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 flex"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCollapsed(!collapsed)}
              className="h-7 w-7 items-center justify-center rounded-lg border border-slate-200/80 dark:border-white/15 bg-white/60 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors flex shadow-xs"
              title={collapsed ? 'Développer le menu' : 'Réduire le menu'}
            >
              {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </button>
          )}
        </div>

        {/* Quick search shortcut button inside sidebar when expanded */}
        {!isCollapsed && onOpenCommandPalette && (
          <div className="p-3 pb-1">
            <button
              type="button"
              onClick={() => {
                onCloseMobile?.();
                onOpenCommandPalette();
              }}
              className="w-full flex items-center justify-between rounded-xl border border-slate-200/70 dark:border-white/10 bg-white/65 dark:bg-slate-900/60 px-3 py-2 text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-all shadow-xs"
            >
              <span className="flex items-center space-x-2">
                <Search className="h-3.5 w-3.5 text-slate-400" />
                <span>Commande rapide</span>
              </span>
              <kbd className="rounded bg-white/80 dark:bg-slate-800 px-1.5 py-0.2 text-[10px] font-mono text-slate-400 border border-slate-200 dark:border-slate-700">
                ⌘K
              </kbd>
            </button>
          </div>
        )}

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 p-3 overflow-y-auto">
          <div className={`px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 ${isCollapsed ? 'text-center' : ''}`}>
            {isCollapsed ? '•••' : 'Navigation'}
          </div>

          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;

            const buttonNode = (
              <button
                type="button"
                onClick={() => handleSelectTab(item.id)}
                className={`group relative flex w-full items-center rounded-xl px-3 py-2.5 text-xs font-semibold transition-all duration-200 min-h-[42px] ${
                  isActive
                    ? 'bg-sky-500/15 dark:bg-gradient-to-r dark:from-cyan-500/20 dark:to-blue-600/15 text-sky-700 dark:text-cyan-300 border border-sky-500/30 dark:border-cyan-400/35 shadow-xs'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-white/65 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white border border-transparent'
                } ${isCollapsed ? 'justify-center' : 'justify-between'}`}
              >
                <div className="flex items-center space-x-3 truncate">
                  <Icon className={`h-4 w-4 shrink-0 transition-transform group-hover:scale-110 ${isActive ? 'text-sky-600 dark:text-cyan-300' : 'text-slate-500 dark:text-slate-400'}`} />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </div>

                {!isCollapsed && item.badge && (
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono font-bold ${
                    item.badge === 'LIVE'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                      : item.badge === 'R² 87%'
                      ? 'bg-sky-500/15 text-sky-700 dark:text-cyan-300 border border-sky-500/30'
                      : 'bg-slate-200/75 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border border-slate-300/60 dark:border-slate-700'
                  }`}>
                    {item.badge}
                  </span>
                )}

                {isActive && (
                  <span className="absolute left-0 top-2 bottom-2 w-1 bg-sky-600 dark:bg-cyan-400 rounded-r-full" />
                )}
              </button>
            );

            if (isCollapsed) {
              return (
                <Tooltip key={item.id} content={item.label} position="right" className="w-full justify-center">
                  {buttonNode}
                </Tooltip>
              );
            }

            return <React.Fragment key={item.id}>{buttonNode}</React.Fragment>;
          })}
        </nav>

        {/* Infrastructure Telemetry Footer */}
        {!isCollapsed ? (
          <div className="p-3 border-t border-slate-200/60 dark:border-white/10 bg-white/30 dark:bg-slate-950/35">
            <div className="rounded-xl border border-slate-200/70 dark:border-white/10 bg-white/75 dark:bg-slate-900/70 p-3 space-y-2 shadow-xs">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-600 dark:text-slate-300 flex items-center gap-1.5 font-medium">
                  <Database className="h-3 w-3 text-sky-600 dark:text-cyan-400" />
                  <span>Hadoop / Spark</span>
                </span>
                <span className="font-mono text-emerald-600 dark:text-emerald-400 font-bold">READY</span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-600 dark:text-slate-300 flex items-center gap-1.5 font-medium">
                  <Sliders className="h-3 w-3 text-indigo-600 dark:text-blue-400" />
                  <span>Modèle IA</span>
                </span>
                <span className="font-mono text-sky-600 dark:text-cyan-400 font-semibold">HistGB 87%</span>
              </div>
              <div className="h-1 w-full bg-slate-200/70 dark:bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-gradient-to-r from-sky-500 to-indigo-500 dark:from-cyan-500 dark:to-blue-500 w-full" />
              </div>
            </div>
          </div>
        ) : (
          <div className="p-3 border-t border-slate-200/60 dark:border-white/10 flex justify-center">
            <Tooltip content="Infrastructure Big Data opérationnelle" position="right">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 dark:bg-emerald-400 glow-live" />
            </Tooltip>
          </div>
        )}
      </>
    );
  };

  return (
    <>
      {/* Desktop / Tablet Translucent Sidebar */}
      <aside
        className={`relative hidden md:flex flex-col border-r border-slate-200/60 dark:border-white/10 bg-white/62 dark:bg-[#060b18]/66 backdrop-blur-lg transition-all duration-300 z-30 shrink-0 select-none ${
          collapsed ? 'w-20' : 'w-64'
        }`}
      >
        {sidebarContent(false)}
      </aside>

      {/* Mobile Slide-Over Hamburger Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-[1500] md:hidden flex bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={onCloseMobile}
        >
          <aside
            className="relative flex h-full w-72 max-w-[85vw] flex-col border-r border-slate-200/70 dark:border-white/15 bg-white/88 dark:bg-[#060b18]/90 backdrop-blur-xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent(true)}
          </aside>
        </div>
      )}
    </>
  );
};
