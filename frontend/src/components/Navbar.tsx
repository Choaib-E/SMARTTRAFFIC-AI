import React from 'react';
import { 
  Activity, 
  Map, 
  BrainCircuit, 
  Navigation, 
  BarChart3, 
  ShieldAlert, 
  CloudSun,
  Radio
} from 'lucide-react';
import { WeatherCurrent } from '../types';

interface NavbarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  weather: WeatherCurrent | null;
}

export const Navbar: React.FC<NavbarProps> = ({ activeTab, setActiveTab, weather }) => {
  const navItems = [
    { id: 'dashboard', label: 'Vue Globale', icon: Activity },
    { id: 'map', label: 'Carte Trafic', icon: Map },
    { id: 'predictions', label: 'Prédictions IA', icon: BrainCircuit },
    { id: 'routes', label: 'Itinéraires', icon: Navigation },
    { id: 'analytics', label: 'Analytique & Big Data', icon: BarChart3 },
    { id: 'admin', label: 'Supervision Système', icon: ShieldAlert },
  ];

  return (
    <header className="sticky top-0 z-50 border-b border-slate-800 bg-slate-950/80 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
        {/* Brand / Logo */}
        <div className="flex items-center space-x-3 cursor-pointer" onClick={() => setActiveTab('dashboard')}>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-sky-600 to-indigo-500 shadow-lg shadow-sky-500/20">
            <Radio className="h-5 w-5 text-white animate-pulse" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span className="text-lg font-bold tracking-tight text-white">SmartTraffic</span>
              <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-400 border border-sky-500/30">AI</span>
            </div>
            <p className="text-xs text-slate-400">Casablanca Intelligent Traffic</p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="hidden lg:flex items-center space-x-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center space-x-2 rounded-lg px-3 py-2 text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-sky-500/10 text-sky-400 border border-sky-500/20 shadow-sm'
                    : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                }`}
              >
                <Icon className={`h-4 w-4 ${isActive ? 'text-sky-400' : 'text-slate-500'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Live Weather & Status Badge */}
        <div className="flex items-center space-x-3">
          {weather && (
            <div className="hidden sm:flex items-center space-x-2 rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-1.5 text-xs">
              <CloudSun className="h-4 w-4 text-amber-400" />
              <span className="font-semibold text-slate-200">{weather.temperature_c}°C</span>
              <span className="text-slate-500">|</span>
              <span className="text-slate-400 truncate max-w-[120px]">{weather.condition}</span>
            </div>
          )}

          <div className="flex items-center space-x-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-400 shadow-sm shadow-emerald-500/20">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
            <span>LIVE</span>
          </div>
        </div>
      </div>

      {/* Mobile Bar */}
      <div className="flex lg:hidden overflow-x-auto border-t border-slate-800 px-2 py-1.5 no-scrollbar">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex shrink-0 items-center space-x-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all ${
                isActive ? 'bg-sky-500/20 text-sky-300' : 'text-slate-400'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </header>
  );
};
