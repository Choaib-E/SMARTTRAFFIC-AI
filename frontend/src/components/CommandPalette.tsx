import React, { useState, useEffect } from 'react';
import { 
  Search, 
  MapPin, 
  Activity, 
  Map, 
  BrainCircuit, 
  Navigation, 
  BarChart3, 
  Database, 
  ShieldAlert, 
  Sun, 
  Moon, 
  Crosshair, 
  RefreshCw,
  ArrowRight,
  Sparkles,
  Building2,
  Layers,
  Box,
  Sliders,
  Flame
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useGeolocation } from '../context/GeolocationContext';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  setActiveTab: (tab: string) => void;
  onRefresh?: () => void;
}

interface CommandItem {
  id: string;
  title: string;
  subtitle?: string;
  category: 'Navigation' | 'Communes' | 'Actions';
  icon: React.ReactNode;
  action: () => void;
}

const CASABLANCA_COMMUNES = [
  'Maârif',
  'Sidi Belyout',
  'Anfa',
  'Aïn Sebaâ',
  'Hay Hassani',
  'Aïn Chock',
  'Sidi Bernoussi',
  'Roche Noire',
  'Gauthier',
  'Habous',
  'Bourgogne',
  'CIL',
  'Californie',
  'Mohammedia',
  'Bouskoura'
];

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  setActiveTab,
  onRefresh
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const { theme, toggleTheme } = useTheme();
  const { requestLocation } = useGeolocation();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        // Toggle palette
        if (isOpen) onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const commands: CommandItem[] = [
    // Navigation
    {
      id: 'nav-dashboard',
      title: 'Vue Contrôle & KPIs',
      subtitle: 'Dashboard temps réel, vitesse moyenne, alertes',
      category: 'Navigation',
      icon: <Activity className="h-4 w-4 text-sky-500" />,
      action: () => { setActiveTab('dashboard'); onClose(); }
    },
    {
      id: 'nav-map',
      title: 'Carte Trafic Haute Résolution',
      subtitle: 'Réseau routier, Casatramway GTFS, Gares ONCF',
      category: 'Navigation',
      icon: <Map className="h-4 w-4 text-emerald-500" />,
      action: () => { setActiveTab('map'); onClose(); }
    },
    {
      id: 'nav-predictions',
      title: 'Studio IA & Prédictions',
      subtitle: 'Modèle HistGradientBoosting (R² 86.97%)',
      category: 'Navigation',
      icon: <BrainCircuit className="h-4 w-4 text-indigo-500" />,
      action: () => { setActiveTab('predictions'); onClose(); }
    },
    {
      id: 'nav-routes',
      title: 'Planificateur Itinéraires Multimodaux',
      subtitle: 'Voiture, Casatramway, Vélo, Marche à pied',
      category: 'Navigation',
      icon: <Navigation className="h-4 w-4 text-cyan-500" />,
      action: () => { setActiveTab('routes'); onClose(); }
    },
    {
      id: 'nav-analytics',
      title: 'Analytique & Big Data',
      subtitle: '73 920 observations, métriques par commune',
      category: 'Navigation',
      icon: <BarChart3 className="h-4 w-4 text-amber-500" />,
      action: () => { setActiveTab('analytics'); onClose(); }
    },
    {
      id: 'nav-digitaltwin',
      title: 'Jumeau Numérique 3D (9 Modes)',
      subtitle: 'Trafic, Densité, Vitesse, Risque, Air, Tram, Parkings',
      category: 'Navigation',
      icon: <Box className="h-4 w-4 text-cyan-400" />,
      action: () => { setActiveTab('digitaltwin'); onClose(); }
    },
    {
      id: 'nav-simulator',
      title: 'Simulateur de Trafic Interactif',
      subtitle: '8 scénarios, propagation réseau BPR & délestages',
      category: 'Navigation',
      icon: <Sliders className="h-4 w-4 text-amber-400" />,
      action: () => { setActiveTab('simulator'); onClose(); }
    },
    {
      id: 'nav-heatmap',
      title: 'Heatmap Spatio-Temporelle 24h',
      subtitle: 'Animation journée 00h–23h, 6 couches & grille 7×24',
      category: 'Navigation',
      icon: <Flame className="h-4 w-4 text-rose-400" />,
      action: () => { setActiveTab('heatmap'); onClose(); }
    },
    {
      id: 'nav-smartcity',
      title: 'Smart City Hub Casablanca',
      subtitle: 'Qualité de l\'Air, 250 Parkings OSM, PMR, Risques & Secours',
      category: 'Navigation',
      icon: <Building2 className="h-4 w-4 text-emerald-500" />,
      action: () => { setActiveTab('smartcity'); onClose(); }
    },
    {
      id: 'nav-mlops',
      title: 'Data Engineering, SHAP & MLOps',
      subtitle: 'Catalogue SHA-256, Qualité 15/15, GNN, MLflow, Kafka & PostGIS',
      category: 'Navigation',
      icon: <Layers className="h-4 w-4 text-indigo-500" />,
      action: () => { setActiveTab('mlops'); onClose(); }
    },
    {
      id: 'nav-bigdata',
      title: 'Cluster Big Data (Hadoop / Spark / Hive)',
      subtitle: 'HDFS, YARN ResourceManager, Jobs MapReduce',
      category: 'Navigation',
      icon: <Database className="h-4 w-4 text-rose-500" />,
      action: () => { setActiveTab('bigdata'); onClose(); }
    },
    {
      id: 'nav-admin',
      title: 'Supervision & Fournisseurs',
      subtitle: 'Waze, OpenStreetMap, ESRI, OSRM, Open-Meteo',
      category: 'Navigation',
      icon: <ShieldAlert className="h-4 w-4 text-slate-500" />,
      action: () => { setActiveTab('admin'); onClose(); }
    },

    // Actions
    {
      id: 'action-theme',
      title: theme === 'dark' ? 'Basculer en Mode Clair' : 'Basculer en Mode Sombre',
      subtitle: 'Changer le thème visuel de l’application',
      category: 'Actions',
      icon: theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-indigo-500" />,
      action: () => { toggleTheme(); onClose(); }
    },
    {
      id: 'action-gps',
      title: 'Actualiser ma position GPS',
      subtitle: 'Géolocalisation précise dans Casablanca',
      category: 'Actions',
      icon: <Crosshair className="h-4 w-4 text-emerald-500" />,
      action: () => { requestLocation(); onClose(); }
    },
    {
      id: 'action-refresh',
      title: 'Rafraîchir les flux temps réel',
      subtitle: 'Réinterroger le backend FastAPI',
      category: 'Actions',
      icon: <RefreshCw className="h-4 w-4 text-sky-500" />,
      action: () => { if (onRefresh) onRefresh(); onClose(); }
    },

    // Communes
    ...CASABLANCA_COMMUNES.map((commune) => ({
      id: `commune-${commune.toLowerCase()}`,
      title: `Explorer ${commune}`,
      subtitle: `Voir le trafic et prédictions pour ${commune}`,
      category: 'Communes' as const,
      icon: <MapPin className="h-4 w-4 text-slate-400" />,
      action: () => {
        setActiveTab('analytics');
        onClose();
      }
    }))
  ];

  const filteredCommands = commands.filter((cmd) => {
    const matchTitle = cmd.title.toLowerCase().includes(query.toLowerCase());
    const matchSub = cmd.subtitle?.toLowerCase().includes(query.toLowerCase());
    const matchCat = cmd.category.toLowerCase().includes(query.toLowerCase());
    return matchTitle || matchSub || matchCat;
  });

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % Math.max(1, filteredCommands.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + filteredCommands.length) % Math.max(1, filteredCommands.length));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredCommands[selectedIndex]) {
        filteredCommands[selectedIndex].action();
      }
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 p-4 animate-in fade-in duration-150">
      <div 
        className="fixed inset-0 bg-slate-950/60 dark:bg-black/75 backdrop-blur-sm"
        onClick={onClose}
      />

      <div 
        className="relative w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0a1020] shadow-2xl dark:shadow-panel overflow-hidden z-10 flex flex-col"
        onKeyDown={handleKeyDown}
      >
        {/* Search Input Bar */}
        <div className="flex items-center px-4 py-3.5 border-b border-slate-200 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/40">
          <Search className="h-5 w-5 text-slate-400 mr-3 shrink-0" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher une vue, une commune de Casablanca, une action..."
            className="w-full bg-transparent text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          <span className="hidden sm:inline-flex items-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-0.5 text-[10px] font-mono font-bold text-slate-500">
            ESC
          </span>
        </div>

        {/* Results List */}
        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {filteredCommands.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              Aucun résultat pour "{query}". Essayez "Carte", "Maârif" ou "Hadoop".
            </div>
          ) : (
            filteredCommands.map((item, index) => {
              const isSelected = index === selectedIndex;
              return (
                <div
                  key={item.id}
                  onClick={item.action}
                  onMouseEnter={() => setSelectedIndex(index)}
                  className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-sky-500/10 dark:bg-cyan-500/15 border border-sky-500/30 dark:border-cyan-500/30 text-sky-900 dark:text-cyan-100'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-900/50 text-slate-700 dark:text-slate-300 border border-transparent'
                  }`}
                >
                  <div className="flex items-center space-x-3 truncate">
                    <div className="p-1.5 rounded-lg bg-white dark:bg-slate-800 shadow-xs border border-slate-200/60 dark:border-slate-700/60">
                      {item.icon}
                    </div>
                    <div className="truncate">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {item.title}
                      </p>
                      {item.subtitle && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {item.subtitle}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center space-x-2 shrink-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                      {item.category}
                    </span>
                    {isSelected && (
                      <ArrowRight className="h-3.5 w-3.5 text-sky-600 dark:text-cyan-400" />
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer shortcuts */}
        <div className="flex items-center justify-between px-4 py-2 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/60 text-[11px] text-slate-400">
          <div className="flex items-center space-x-2">
            <Sparkles className="h-3.5 w-3.5 text-sky-500" />
            <span>SmartTraffic Command Center</span>
          </div>
          <div className="hidden sm:flex items-center space-x-3">
            <span>↑↓ Navigation</span>
            <span>↵ Ouvrir</span>
          </div>
        </div>
      </div>
    </div>
  );
};
