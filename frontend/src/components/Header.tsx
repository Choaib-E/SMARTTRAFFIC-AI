import React, { useState, useEffect } from 'react';
import { 
  CloudSun, 
  Clock, 
  RefreshCw,
  Sun,
  Moon,
  Crosshair,
  CheckCircle2,
  AlertCircle,
  WifiOff,
  Download,
  User,
  Search,
  Bell,
  Menu,
  MapPin,
  Bot
} from 'lucide-react';
import { WeatherCurrent, UserProfile } from '../types';
import { useTheme } from '../context/ThemeContext';
import { useGeolocation } from '../context/GeolocationContext';

interface HeaderProps {
  weather: WeatherCurrent | null;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  lastUpdated: Date;
  user?: UserProfile | null;
  onOpenAuth?: () => void;
  onOpenCommandPalette?: () => void;
  onOpenNotifications?: () => void;
  onOpenAssistant?: () => void;
  unreadNotificationsCount?: number;
  onOpenMobileMenu?: () => void;
  backgroundCaption?: string;
}

export const Header: React.FC<HeaderProps> = ({
  weather,
  onRefresh,
  isRefreshing = false,
  user,
  onOpenAuth,
  onOpenCommandPalette,
  onOpenNotifications,
  onOpenAssistant,
  unreadNotificationsCount = 2,
  onOpenMobileMenu,
  backgroundCaption
}) => {
  const { theme, toggleTheme } = useTheme();
  const { location, isLoading: isLocating, error: locError, requestLocation } = useGeolocation();
  const [timeStr, setTimeStr] = useState<string>('');
  const [showLocNotice, setShowLocNotice] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [installPrompt, setInstallPrompt] = useState<any>(null);

  useEffect(() => {
    const update = () => {
      const now = new Date();
      setTimeStr(now.toLocaleTimeString('fr-FR', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    };
    update();
    const interval = setInterval(update, 1000);

    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e);
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    return () => {
      clearInterval(interval);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, []);

  const handleLocateClick = async () => {
    await requestLocation();
    setShowLocNotice(true);
    setTimeout(() => setShowLocNotice(false), 4000);
  };

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  return (
    <header className="sticky top-0 z-30 flex h-14 sm:h-16 w-full items-center justify-between gap-2 border-b border-slate-200/60 dark:border-white/10 bg-white/62 dark:bg-[#060b18]/64 px-2.5 sm:px-6 backdrop-blur-lg transition-colors">
      {/* Left: Mobile Drawer Button, Operational Context & Quick Search */}
      <div className="flex items-center space-x-1.5 sm:space-x-3 min-w-0">
        {onOpenMobileMenu && (
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Ouvrir le menu de navigation"
            className="flex md:hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 dark:border-white/15 bg-white/75 dark:bg-slate-900/70 text-slate-700 dark:text-slate-200 shadow-xs"
          >
            <Menu className="h-4 w-4" />
          </button>
        )}

        <div className="flex items-center space-x-1.5 sm:space-x-2 shrink-0">
          {isOnline ? (
            <>
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
              </span>
              <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Live
              </span>
            </>
          ) : (
            <span className="flex items-center space-x-1 text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
              <WifiOff className="h-3.5 w-3.5" />
              <span>Offline</span>
            </span>
          )}
        </div>

        <span className="hidden sm:inline text-slate-300 dark:text-slate-700">/</span>

        {/* Global Command Search trigger button */}
        {onOpenCommandPalette && (
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="flex items-center space-x-1.5 sm:space-x-2 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 px-2.5 sm:px-3 py-1.5 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-slate-700 transition-all shadow-xs min-w-0 max-w-[130px] sm:max-w-none shrink-0"
          >
            <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            <span className="hidden md:inline text-slate-400 truncate">Rechercher...</span>
            <span className="inline md:hidden text-slate-400 truncate">Chercher</span>
            <kbd className="hidden sm:inline-flex items-center rounded bg-white dark:bg-slate-800 px-1.5 py-0.2 text-[10px] font-mono font-semibold text-slate-400 border border-slate-200 dark:border-slate-700 shrink-0">
              ⌘K
            </kbd>
          </button>
        )}

        {backgroundCaption && (
          <div className="hidden 2xl:flex items-center gap-1.5 rounded-full border border-slate-200/70 dark:border-white/10 bg-white/55 dark:bg-slate-900/50 px-2.5 py-1 text-[10px] font-semibold text-slate-600 dark:text-slate-300 truncate max-w-[230px]">
            <MapPin className="h-3 w-3 text-sky-600 dark:text-cyan-400 shrink-0" />
            <span className="truncate">{backgroundCaption}</span>
          </div>
        )}
      </div>

      {/* Right: Telemetry & Actions */}
      <div className="flex items-center space-x-1 sm:space-x-2.5 shrink-0">
        <div className="hidden lg:flex items-center space-x-1.5 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/50 px-2.5 py-1 text-xs font-mono text-slate-700 dark:text-slate-300">
          <Clock className="h-3.5 w-3.5 text-sky-600 dark:text-cyan-400" />
          <span>{timeStr || '12:00:00'}</span>
          <span className="text-[10px] text-slate-400 font-sans">GMT+1</span>
        </div>

        {weather && (
          <div className="hidden xl:flex items-center space-x-2 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-900/50 px-2.5 py-1 text-xs text-slate-700 dark:text-slate-300">
            <CloudSun className="h-4 w-4 text-amber-500 dark:text-amber-400" />
            <span className="font-semibold text-slate-900 dark:text-white">{weather.temperature_c}°C</span>
            <span className="text-slate-300 dark:text-slate-600">|</span>
            <span className="text-slate-500 dark:text-slate-400">{weather.condition}</span>
          </div>
        )}

        {installPrompt && (
          <button
            type="button"
            onClick={handleInstallPwa}
            className="hidden sm:flex h-9 items-center space-x-1.5 rounded-xl border border-sky-500/40 bg-sky-50 dark:bg-cyan-500/10 px-2.5 text-xs font-bold text-sky-600 dark:text-cyan-400"
            title="Installer l'application PWA"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Installer</span>
          </button>
        )}

        {/* GPS Button */}
        <button
          type="button"
          onClick={handleLocateClick}
          disabled={isLocating}
          className={`flex h-9 items-center space-x-1.5 rounded-xl border px-2 sm:px-2.5 text-xs font-semibold transition-all ${
            location
              ? 'border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
          title="Ma position GPS"
        >
          <Crosshair className={`h-4 w-4 ${isLocating ? 'animate-spin text-sky-600 dark:text-cyan-400' : ''}`} />
          <span className="hidden sm:inline">
            {location ? (location.nearestCommune || 'Localisé') : 'GPS'}
          </span>
        </button>

        {/* Mobility AI Assistant Button */}
        {onOpenAssistant && (
          <button
            type="button"
            onClick={onOpenAssistant}
            className="flex h-9 items-center space-x-1.5 rounded-xl border border-indigo-500/40 bg-indigo-500/10 hover:bg-indigo-500/20 px-2 sm:px-2.5 text-xs font-bold text-indigo-700 dark:text-cyan-300 transition-all shrink-0"
            title="Assistant IA de Mobilité"
          >
            <Bot className="h-4 w-4 shrink-0" />
            <span className="hidden lg:inline">Assistant IA</span>
          </button>
        )}

        {/* Notification Bell */}
        {onOpenNotifications && (
          <button
            type="button"
            onClick={onOpenNotifications}
            className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-all shadow-xs"
            title="Notifications et alertes de trafic"
          >
            <Bell className="h-4 w-4" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[9px] font-bold text-white shadow-xs">
                {unreadNotificationsCount}
              </span>
            )}
          </button>
        )}

        {/* User Account / Auth */}
        {onOpenAuth && (
          <button
            type="button"
            onClick={onOpenAuth}
            className={`hidden sm:flex h-9 items-center space-x-1.5 rounded-xl border px-2.5 text-xs font-semibold transition-all ${
              user
                ? 'border-sky-500/40 bg-sky-50 dark:bg-cyan-500/10 text-sky-600 dark:text-cyan-400'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
            title={user ? user.full_name : 'Compte / Connexion'}
          >
            <User className="h-4 w-4" />
            <span className="hidden xl:inline">{user ? user.full_name.split(' ')[0] : 'Compte'}</span>
          </button>
        )}

        {/* Theme Toggle Button */}
        <button
          type="button"
          onClick={toggleTheme}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-all shadow-xs"
          title={theme === 'dark' ? "Passer en Mode Clair" : "Passer en Mode Sombre"}
          aria-label="Basculer le thème"
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4 text-amber-400" />
          ) : (
            <Moon className="h-4 w-4 text-indigo-600" />
          )}
        </button>

        {/* Refresh Button */}
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors disabled:opacity-50 shadow-xs"
            title="Rafraîchir les données"
          >
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin text-sky-600 dark:text-cyan-400' : ''}`} />
          </button>
        )}
      </div>

      {showLocNotice && (
        <div className="absolute top-18 right-4 z-50 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-xl text-xs max-w-xs animate-in fade-in duration-200">
          {location ? (
            <div className="flex items-start space-x-2 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Position GPS active</p>
                <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">
                  {location.isInsideCasablanca
                    ? `Près de ${location.nearestCommune} (±${Math.round(location.accuracy)}m)`
                    : `Position hors Casablanca (±${Math.round(location.accuracy)}m)`}
                </p>
              </div>
            </div>
          ) : locError ? (
            <div className="flex items-start space-x-2 text-rose-500">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Erreur GPS</p>
                <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">{locError}</p>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </header>
  );
};
