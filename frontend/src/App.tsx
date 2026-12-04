import React, { useEffect, useState, useRef } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { GeolocationProvider, useGeolocation } from './context/GeolocationContext';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { PageBackground } from './components/PageBackground';
import { getPageBackground } from './config/pageBackgrounds';
import { AuthModal } from './components/AuthModal';
import { CommandPalette } from './components/CommandPalette';
import { NotificationCenter, NotificationItem } from './components/NotificationCenter';
import { CitizenReportModal } from './components/CitizenReportModal';
import { MobilityAssistantDrawer } from './components/MobilityAssistantDrawer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DashboardPage } from './pages/DashboardPage';
import { TrafficMap } from './components/TrafficMap';
import { PredictionsPage } from './pages/PredictionsPage';
import { RoutesPage } from './pages/RoutesPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { AnimatePresence } from 'framer-motion';
import { PageTransitionShell } from './components/ui';
import { AdminPage } from './pages/AdminPage';
import { BigDataControlCenterPage } from './pages/BigDataControlCenterPage';
import { SmartCityHubPage } from './pages/SmartCityHubPage';
import { DataMLOpsPage } from './pages/DataMLOpsPage';
import { DigitalTwinPage } from './pages/DigitalTwinPage';
import { TrafficSimulatorPage } from './pages/TrafficSimulatorPage';
import { TrafficHeatmapPage } from './pages/TrafficHeatmapPage';
import { api, getTrafficWsUrl, isExternalWsConfigured } from './services/api';
import {
  TrafficFlowResponse,
  IncidentItem,
  TransitNetwork,
  WeatherCurrent,
  UserProfile,
  CitizenReportItem,
  CitizenReportCreate,
  TrafficAnomalyItem
} from './types';
import { AlertTriangle, Crosshair } from 'lucide-react';

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'notif-sys-1',
    title: 'Pipeline Big Data & ML prêt',
    message: 'Hadoop HDFS, YARN, Spark, Hive et le modèle HistGradientBoosting (R² 86.97%) sont actifs.',
    timestamp: 'Initialisation',
    type: 'system',
    read: true,
    actionTab: 'bigdata'
  }
];

const MainLayout: React.FC = () => {
  const { location } = useGeolocation();

  const [activeTab, setActiveTab] = useState('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 && window.innerWidth < 1100 : false
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [flow, setFlow] = useState<TrafficFlowResponse | null>(null);
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [transit, setTransit] = useState<TransitNetwork | null>(null);
  const [weather, setWeather] = useState<WeatherCurrent | null>(null);
  const [citizenReports, setCitizenReports] = useState<CitizenReportItem[]>([]);
  const [anomalies, setAnomalies] = useState<TrafficAnomalyItem[]>([]);

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);

  // Crowdsourcing & Signalement sur carte
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [mapReportPickMode, setMapReportPickMode] = useState(false);
  const [pickedReportCoords, setPickedReportCoords] = useState<{ lat: number; lon: number } | null>(null);

  // Notifications Temps Réel (WebSocket natif ou Polling HTTP adaptatif en Serverless)
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const [wsConnected, setWsConnected] = useState(false);
  const [realtimeMode, setRealtimeMode] = useState<'ws' | 'polling'>('ws');
  const [geofenceEnabled, setGeofenceEnabled] = useState(true);
  const alertedIdsRef = useRef<Set<string>>(new Set());

  const pushNotification = (notif: NotificationItem) => {
    setNotifications((prev) => {
      if (prev.some((n) => n.id === notif.id)) return prev;
      return [notif, ...prev].slice(0, 30);
    });
  };

  const loadData = async () => {
    setIsRefreshing(true);
    try {
      const [flowData, incData, transitData, weatherData, reportsData, anomaliesData] = await Promise.all([
        api.getTrafficFlow().catch(() => null),
        api.getTrafficIncidents().catch(() => []),
        api.getTransitNetwork().catch(() => null),
        api.getWeather().catch(() => null),
        api.getCitizenReports().catch(() => []),
        api.getTrafficAnomalies().catch(() => [])
      ]);
      if (flowData) setFlow(flowData);
      setIncidents(incData);
      if (transitData) setTransit(transitData);
      if (weatherData) setWeather(weatherData);
      setCitizenReports(reportsData);
      setAnomalies(anomaliesData);

      // Ajouter les anomalies critiques détectées dans le centre de notifications
      anomaliesData.slice(0, 2).forEach((anom) => {
        pushNotification({
          id: `anom-${anom.anomaly_id}`,
          title: `Anomalie IA — ${anom.road_name}`,
          message: `Chute de vitesse de -${anom.speed_drop_pct}% (${anom.current_speed_kmh} km/h vs ${anom.historical_avg_speed_kmh} km/h). ${anom.probable_cause}.`,
          timestamp: 'Détection temps réel',
          type: 'incident',
          read: false,
          actionTab: 'predictions'
        });
      });

      setLastUpdated(new Date());
    } catch (err) {
      console.error('Erreur chargement données :', err);
    } finally {
      setIsRefreshing(false);
    }
  };

  // Connexion temps réel hybride : WebSocket natif (/api/traffic/ws ou service WS dédié)
  // ou bascule automatique sur polling HTTP adaptatif en environnement Vercel Serverless
  useEffect(() => {
    let ws: WebSocket | null = null;
    let heartbeatTimer: any = null;
    let reconnectTimer: any = null;
    let pollingTimer: any = null;
    let unmounted = false;

    const startAdaptivePolling = (intervalMs = 15000) => {
      setRealtimeMode('polling');
      setWsConnected(false);
      if (pollingTimer) clearInterval(pollingTimer);
      pollingTimer = setInterval(async () => {
        if (unmounted) return;
        try {
          const [reportsData, flowData] = await Promise.all([
            api.getCitizenReports().catch(() => null),
            api.getTrafficFlow().catch(() => null)
          ]);
          if (reportsData) setCitizenReports(reportsData);
          if (flowData) setFlow(flowData);
        } catch {
          // Ignore transient polling hiccup
        }
      }, intervalMs);
    };

    const connectWs = () => {
      if (unmounted) return;
      try {
        const wsUrl = getTrafficWsUrl();
        ws = new WebSocket(wsUrl);

        ws.onopen = () => {
          setRealtimeMode('ws');
          setWsConnected(true);
          heartbeatTimer = setInterval(() => {
            if (ws && ws.readyState === WebSocket.OPEN) {
              ws.send('ping');
            }
          }, 25000);
        };

        ws.onmessage = (evt) => {
          if (evt.data === 'pong') return;
          try {
            const msg = JSON.parse(evt.data);
            if (msg.event === 'NEW_CITIZEN_REPORT' && msg.payload) {
              const rep: CitizenReportItem = msg.payload;
              setCitizenReports((prev) => [rep, ...prev.filter((r) => r.id !== rep.id)]);
              pushNotification({
                id: `ws-rep-${rep.id}`,
                title: `Nouveau signalement : ${rep.report_type}`,
                message: `${rep.road_name || 'Casablanca'} — ${rep.description || 'Signalé par un usager.'}`,
                timestamp: 'À l’instant (WebSocket)',
                type: 'incident',
                read: false,
                actionTab: 'map'
              });
            } else if ((msg.event === 'REPORT_VOTE_UPDATED' || msg.event === 'REPORT_WORKFLOW_UPDATED') && msg.payload) {
              const updated: CitizenReportItem = msg.payload;
              setCitizenReports((prev) =>
                updated.status !== 'RESOLVED' && updated.status !== 'EXPIRED'
                  ? [updated, ...prev.filter((r) => r.id !== updated.id)]
                  : prev.filter((r) => r.id !== updated.id)
              );
            }
          } catch {
            // Ignore non-JSON frames
          }
        };

        ws.onclose = () => {
          setWsConnected(false);
          if (heartbeatTimer) clearInterval(heartbeatTimer);
          if (!unmounted) {
            reconnectTimer = setTimeout(connectWs, 8000);
          }
        };

        ws.onerror = () => {
          setWsConnected(false);
        };
      } catch {
        setWsConnected(false);
      }
    };

    const initRealtime = async () => {
      if (isExternalWsConfigured()) {
        connectWs();
        return;
      }
      const status = await api.getRealtimeStatus();
      if (unmounted) return;
      if (status.websocket_supported && !getTrafficWsUrl().includes('.vercel.app')) {
        connectWs();
      } else {
        startAdaptivePolling(status.recommended_poll_interval_ms || 15000);
      }
    };

    initRealtime();
    return () => {
      unmounted = true;
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (pollingTimer) clearInterval(pollingTimer);
      if (ws) ws.close();
    };
  }, []);

  // Moniteur de Géofencing (< 500 m d'un signalement ou incident actif)
  useEffect(() => {
    if (!geofenceEnabled || !location) return;

    citizenReports.forEach((rep) => {
      const dist = haversineMeters(location.lat, location.lon, rep.latitude, rep.longitude);
      if (dist <= 500 && !alertedIdsRef.current.has(rep.id)) {
        alertedIdsRef.current.add(rep.id);
        const title = `Alerte Proximité (${Math.round(dist)} m) : ${rep.report_type}`;
        const body = `${rep.road_name || 'À proximité'} — ${rep.description || 'Prudence recommandée.'}`;
        pushNotification({
          id: `geo-${rep.id}`,
          title,
          message: body,
          timestamp: 'Géofencing GPS',
          type: 'geofence',
          read: false,
          actionTab: 'map'
        });

        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          try {
            new Notification(title, { body });
          } catch {}
        }
      }
    });
  }, [location, citizenReports, geofenceEnabled]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    if (tabParam && ['dashboard', 'digitaltwin', 'simulator', 'heatmap', 'map', 'predictions', 'routes', 'analytics', 'smartcity', 'mlops', 'bigdata', 'admin'].includes(tabParam)) {
      setActiveTab(tabParam);
    }
    api.getMe().then((u) => { if (u) setUser(u); }).catch(() => {});
    loadData();
    const interval = setInterval(loadData, 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleCreateCitizenReport = async (payload: CitizenReportCreate) => {
    const created = await api.createCitizenReport(payload);
    setCitizenReports((prev) => [created, ...prev.filter((r) => r.id !== created.id)]);
  };

  const handleVoteCitizenReport = async (reportId: string, voteType: 'CONFIRM' | 'RESOLVE') => {
    try {
      const updated = await api.voteCitizenReport(reportId, voteType);
      setCitizenReports((prev) =>
        updated.status === 'ACTIVE'
          ? prev.map((r) => (r.id === updated.id ? updated : r))
          : prev.filter((r) => r.id !== updated.id)
      );
    } catch (e) {
      console.error('Erreur vote signalement :', e);
    }
  };

  const handleToggleGeofence = async () => {
    const next = !geofenceEnabled;
    setGeofenceEnabled(next);
    if (next && typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch {}
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="relative flex h-[100dvh] w-full overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)] font-sans transition-colors duration-250">
      <PageBackground activeTab={activeTab} />

      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        collapsed={sidebarCollapsed}
        setCollapsed={setSidebarCollapsed}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="relative z-10 flex flex-1 flex-col min-w-0 overflow-hidden">
        <Header
          weather={weather}
          onRefresh={loadData}
          isRefreshing={isRefreshing}
          lastUpdated={lastUpdated}
          user={user}
          onOpenAuth={() => setAuthModalOpen(true)}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          onOpenNotifications={() => setNotificationsOpen(true)}
          onOpenAssistant={() => setAssistantOpen(true)}
          unreadNotificationsCount={unreadCount}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          backgroundCaption={getPageBackground(activeTab).caption}
        />

        <main className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-4 sm:px-6 sm:py-6 md:px-8 pb-24 md:pb-8">
          <div className="mx-auto max-w-7xl">
            <ErrorBoundary fallbackTitle="Erreur dans le tableau de bord">
              <AnimatePresence mode="wait">
                <PageTransitionShell key={activeTab}>
                  {activeTab === 'dashboard' && (
                    <DashboardPage
                      flow={flow}
                      incidents={incidents}
                      transit={transit}
                      weather={weather}
                      setActiveTab={setActiveTab}
                      citizenReports={citizenReports}
                      anomalies={anomalies}
                      onVoteReport={handleVoteCitizenReport}
                      onOpenReportModal={() => {
                        setPickedReportCoords(null);
                        setReportModalOpen(true);
                      }}
                    />
                  )}

                  {activeTab === 'digitaltwin' && (
                    <DigitalTwinPage
                      flow={flow}
                      incidents={incidents}
                      citizenReports={citizenReports}
                      transit={transit}
                      setActiveTab={setActiveTab}
                    />
                  )}

                  {activeTab === 'simulator' && <TrafficSimulatorPage flow={flow} />}
                  {activeTab === 'heatmap' && <TrafficHeatmapPage flow={flow} />}

                  {activeTab === 'map' && (
                    <div className="space-y-4 pb-20 md:pb-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <h1 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                            Cartographie Haute Résolution — Monde & Casablanca
                          </h1>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            OpenStreetMap / ESRI • Casatramway GTFS (T1-T4, BW1-BW2) • Gares ONCF • Signalements Citoyens ({citizenReports.length})
                          </p>
                        </div>
                        <div className="flex items-center space-x-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setMapReportPickMode(!mapReportPickMode)}
                            className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center space-x-1.5 border transition-all ${
                              mapReportPickMode
                                ? 'bg-amber-600 text-white border-amber-500 shadow'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-amber-500'
                            }`}
                          >
                            <Crosshair className="h-3.5 w-3.5" />
                            <span>{mapReportPickMode ? 'Cliquer sur la carte...' : 'Pointer sur carte'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPickedReportCoords(null);
                              setReportModalOpen(true);
                            }}
                            className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold flex items-center space-x-1.5 shadow"
                          >
                            <AlertTriangle className="h-3.5 w-3.5" />
                            <span>Signaler Incident</span>
                          </button>
                        </div>
                      </div>
                      <TrafficMap
                        segments={flow?.segments || []}
                        incidents={incidents}
                        transit={transit}
                        heightClass="h-[calc(100dvh-235px)] min-h-[340px] sm:min-h-[480px]"
                        citizenReports={citizenReports}
                        onVoteReport={handleVoteCitizenReport}
                        anomalies={anomalies}
                        mapPickMode={mapReportPickMode ? 'waypoint' : null}
                        onCancelPickMode={() => setMapReportPickMode(false)}
                        onMapClickPick={(lat, lon) => {
                          setMapReportPickMode(false);
                          setPickedReportCoords({ lat, lon });
                          setReportModalOpen(true);
                        }}
                      />
                    </div>
                  )}

                  {activeTab === 'predictions' && <PredictionsPage flow={flow} />}
                  {activeTab === 'routes' && (
                    <RoutesPage
                      flowSegments={flow?.segments || []}
                      incidents={incidents}
                      transitData={transit}
                      citizenReports={citizenReports}
                      anomalies={anomalies}
                      onVoteReport={handleVoteCitizenReport}
                    />
                  )}
                  {activeTab === 'analytics' && <AnalyticsPage />}
                  {activeTab === 'smartcity' && (
                    <SmartCityHubPage
                      transit={transit}
                      citizenReports={citizenReports}
                      incidents={incidents}
                    />
                  )}
                  {activeTab === 'mlops' && <DataMLOpsPage />}
                  {activeTab === 'bigdata' && <BigDataControlCenterPage />}
                  {activeTab === 'admin' && <AdminPage />}
                </PageTransitionShell>
              </AnimatePresence>
            </ErrorBoundary>
          </div>
        </main>

        <BottomNav
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          onOpenAuth={() => setAuthModalOpen(true)}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          onOpenNotifications={() => setNotificationsOpen(true)}
          unreadCount={unreadCount}
        />

        <CommandPalette
          isOpen={commandPaletteOpen}
          onClose={() => setCommandPaletteOpen(false)}
          setActiveTab={setActiveTab}
          onRefresh={loadData}
        />

        <NotificationCenter
          isOpen={notificationsOpen}
          onClose={() => setNotificationsOpen(false)}
          setActiveTab={setActiveTab}
          notifications={notifications}
          onMarkAllRead={() => setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))}
          onMarkRead={(id) => setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)))}
          onRemove={(id) => setNotifications((prev) => prev.filter((n) => n.id !== id))}
          geofenceEnabled={geofenceEnabled}
          onToggleGeofence={handleToggleGeofence}
          wsConnected={wsConnected}
          realtimeMode={realtimeMode}
        />

        <CitizenReportModal
          isOpen={reportModalOpen}
          onClose={() => setReportModalOpen(false)}
          onSubmit={handleCreateCitizenReport}
          initialCoords={pickedReportCoords}
        />

        <AuthModal
          isOpen={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          user={user}
          onAuthChange={setUser}
        />

        <MobilityAssistantDrawer
          isOpen={assistantOpen}
          onClose={() => setAssistantOpen(false)}
        />
      </div>
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <GeolocationProvider>
        <MainLayout />
      </GeolocationProvider>
    </ThemeProvider>
  );
};
