import React, { useState } from 'react';
import { 
  Bell, 
  X, 
  AlertTriangle, 
  CloudRain, 
  CheckCircle2, 
  Server, 
  Trash2,
  ExternalLink,
  Radar
} from 'lucide-react';
import { Badge } from './ui/Badge';

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  type: 'incident' | 'weather' | 'system' | 'info' | 'geofence';
  read: boolean;
  actionTab?: string;
}

interface NotificationCenterProps {
  isOpen: boolean;
  onClose: () => void;
  setActiveTab: (tab: string) => void;
  notifications: NotificationItem[];
  onMarkAllRead: () => void;
  onMarkRead: (id: string) => void;
  onRemove: (id: string) => void;
  geofenceEnabled: boolean;
  onToggleGeofence: () => void;
  wsConnected: boolean;
  realtimeMode?: 'ws' | 'polling';
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  isOpen,
  onClose,
  setActiveTab,
  notifications,
  onMarkAllRead,
  onMarkRead,
  onRemove,
  geofenceEnabled,
  onToggleGeofence,
  wsConnected,
  realtimeMode = 'ws'
}) => {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const unreadCount = notifications.filter(n => !n.read).length;

  const handleNotificationClick = (item: NotificationItem) => {
    onMarkRead(item.id);
    if (item.actionTab) {
      setActiveTab(item.actionTab);
      onClose();
    }
  };

  if (!isOpen) return null;

  const filtered = notifications.filter(n => filter === 'all' || !n.read);

  const getIcon = (type: NotificationItem['type']) => {
    switch (type) {
      case 'incident':
        return <AlertTriangle className="h-4 w-4 text-rose-500" />;
      case 'geofence':
        return <Radar className="h-4 w-4 text-amber-500" />;
      case 'weather':
        return <CloudRain className="h-4 w-4 text-sky-500" />;
      case 'system':
        return <Server className="h-4 w-4 text-emerald-500" />;
      case 'info':
      default:
        return <CheckCircle2 className="h-4 w-4 text-indigo-500" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end animate-in fade-in duration-200">
      <div 
        className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs"
        onClick={onClose}
      />

      <div className="relative w-full max-w-sm sm:max-w-md h-full bg-white dark:bg-[#0a1020] border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col z-10">
        {/* Header */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Bell className="h-5 w-5 text-sky-600 dark:text-cyan-400" />
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Notifications & Alertes
            </h2>
            {unreadCount > 0 && (
              <Badge variant="rose" size="xs">
                {unreadCount} new
              </Badge>
            )}
          </div>
          <div className="flex items-center space-x-1">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="text-[11px] text-sky-600 dark:text-cyan-400 font-semibold hover:underline mr-2"
              >
                Tout marquer lu
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* WebSocket & Geofencing Controls */}
        <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/80 dark:bg-slate-900/60 flex items-center justify-between text-[11px]">
          <div className="flex items-center space-x-1.5">
            <span className={`h-2 w-2 rounded-full ${wsConnected ? 'bg-emerald-500 animate-pulse' : realtimeMode === 'polling' ? 'bg-sky-500 animate-pulse' : 'bg-amber-500'}`} />
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              {wsConnected ? 'Flux WebSocket Temps Réel' : realtimeMode === 'polling' ? 'Synchronisation REST Temps Réel (15s)' : 'Mode Polling REST'}
            </span>
          </div>
          <button
            type="button"
            onClick={onToggleGeofence}
            className={`px-2 py-1 rounded-lg font-bold flex items-center space-x-1 border transition-all ${
              geofenceEnabled
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                : 'border-slate-200 dark:border-slate-700 text-slate-500'
            }`}
          >
            <Radar className="h-3 w-3" />
            <span>Géofencing 500m : {geofenceEnabled ? 'ON' : 'OFF'}</span>
          </button>
        </div>

        {/* Filter bar */}
        <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/40 flex items-center justify-between text-xs">
          <div className="flex space-x-2">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-2.5 py-1 rounded-lg font-bold text-xs transition-colors ${
                filter === 'all'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Toutes ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('unread')}
              className={`px-2.5 py-1 rounded-lg font-bold text-xs transition-colors ${
                filter === 'unread'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Non lues ({unreadCount})
            </button>
          </div>
        </div>

        {/* Notification list */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {filtered.length === 0 ? (
            <div className="py-16 text-center text-xs text-slate-400 space-y-2">
              <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto opacity-70" />
              <p className="font-semibold text-slate-700 dark:text-slate-300">Aucune alerte</p>
              <p className="text-[11px]">Le réseau routier et les services fonctionnent normalement.</p>
            </div>
          ) : (
            filtered.map((item) => (
              <div
                key={item.id}
                onClick={() => handleNotificationClick(item)}
                className={`group p-3.5 rounded-2xl border transition-all cursor-pointer relative ${
                  item.read
                    ? 'border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900/30 text-slate-600 dark:text-slate-300'
                    : 'border-sky-300 dark:border-cyan-500/40 bg-sky-50/50 dark:bg-cyan-500/5 text-slate-900 dark:text-white shadow-xs'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start space-x-2.5">
                    <div className="mt-0.5 p-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 shadow-xs">
                      {getIcon(item.type)}
                    </div>
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="text-xs font-bold leading-tight">{item.title}</span>
                        {!item.read && (
                          <span className="h-2 w-2 rounded-full bg-sky-500 dark:bg-cyan-400 shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-normal">
                        {item.message}
                      </p>
                      <div className="flex items-center space-x-3 mt-2 text-[10px] text-slate-400">
                        <span>{item.timestamp}</span>
                        {item.actionTab && (
                          <span className="flex items-center space-x-0.5 text-sky-600 dark:text-cyan-400 font-semibold group-hover:underline">
                            <span>Voir</span>
                            <ExternalLink className="h-2.5 w-2.5" />
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); onRemove(item.id); }}
                    className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-500 transition-opacity"
                    title="Supprimer l'alerte"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
