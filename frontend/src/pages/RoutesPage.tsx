import React, { useState, useEffect, useRef } from 'react';
import { 
  Navigation, 
  MapPin, 
  ArrowUpDown,
  Crosshair,
  Search,
  Car,
  Footprints,
  Bike,
  Sparkles,
  Compass,
  CheckCircle2,
  Info,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Share2,
  Bookmark,
  Pause,
  Play,
  Square,
  AlertTriangle,
  History,
  Loader2,
  X,
  Leaf,
  Download,
  TrainFront,
  Volume2
} from 'lucide-react';
import { api, API_BASE } from '../services/api';
import {
  RouteResponse,
  LocationSuggestion,
  TrafficSegment,
  IncidentItem,
  TransitNetwork,
  CitizenReportItem,
  TrafficAnomalyItem,
  EcoCalculationResult,
  MultimodalRouteResponse
} from '../types';
import { useGeolocation } from '../context/GeolocationContext';
import { TrafficMap } from '../components/TrafficMap';

interface WaypointItem {
  id: string;
  query: string;
  lat: number;
  lon: number;
}

interface SavedFavorite {
  id: string;
  label: string;
  origQuery: string;
  origLat: number;
  origLon: number;
  destQuery: string;
  destLat: number;
  destLon: number;
}

const POPULAR_CASABLANCA_LOCATIONS = [
  { name: "Twin Center (Maârif)", lat: 33.5852, lon: -7.6321 },
  { name: "Morocco Mall (Ain Diab)", lat: 33.5780, lon: -7.7050 },
  { name: "Gare Casa-Voyageurs", lat: 33.5906, lon: -7.5923 },
  { name: "Gare Casa-Port", lat: 33.6000, lon: -7.6150 },
  { name: "Technopark Casablanca", lat: 33.5450, lon: -7.6360 },
  { name: "Mosquée Hassan II", lat: 33.6080, lon: -7.6320 },
  { name: "Sidi Maarouf (Nearshore)", lat: 33.5256, lon: -7.6369 },
  { name: "Aéroport Mohammed V", lat: 33.3675, lon: -7.5899 }
];

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

interface RoutesPageProps {
  flowSegments?: TrafficSegment[];
  incidents?: IncidentItem[];
  transitData?: TransitNetwork | null;
  citizenReports?: CitizenReportItem[];
  anomalies?: TrafficAnomalyItem[];
  onVoteReport?: (reportId: string, voteType: 'CONFIRM' | 'RESOLVE') => void;
}

export const RoutesPage: React.FC<RoutesPageProps> = ({
  flowSegments = [],
  incidents = [],
  transitData: externalTransit = null,
  citizenReports = [],
  anomalies = [],
  onVoteReport
}) => {
  const { location, requestLocation, isLoading: isLocating } = useGeolocation();

  // Origine & Destination
  const [origQuery, setOrigQuery] = useState("Twin Center, Casablanca");
  const [origCoords, setOrigCoords] = useState<{ lat: number; lon: number }>({ lat: 33.5852, lon: -7.6321 });
  const [origSuggestions, setOrigSuggestions] = useState<LocationSuggestion[]>([]);
  const [showOrigDropdown, setShowOrigDropdown] = useState(false);

  const [destQuery, setDestQuery] = useState("Morocco Mall, Casablanca");
  const [destCoords, setDestCoords] = useState<{ lat: number; lon: number }>({ lat: 33.5780, lon: -7.7050 });
  const [destSuggestions, setDestSuggestions] = useState<LocationSuggestion[]>([]);
  const [showDestDropdown, setShowDestDropdown] = useState(false);

  // Étapes intermédiaires (Waypoints)
  const [waypoints, setWaypoints] = useState<WaypointItem[]>([]);
  const [newStopQuery, setNewStopQuery] = useState('');
  const [newStopSuggestions, setNewStopSuggestions] = useState<LocationSuggestion[]>([]);
  const [showAddStop, setShowAddStop] = useState(false);

  // Sélection sur la carte
  const [mapPickMode, setMapPickMode] = useState<'origin' | 'destination' | 'waypoint' | null>(null);
  const [isGeocodingOrigin, setIsGeocodingOrigin] = useState(false);
  const [isGeocodingDest, setIsGeocodingDest] = useState(false);

  // Préférences & Modes
  const [travelMode, setTravelMode] = useState<'driving' | 'walking' | 'cycling'>('driving');
  const [preference, setPreference] = useState<'fastest' | 'shortest' | 'avoid_traffic'>('fastest');
  const [routingMode, setRoutingMode] = useState<'auto' | 'traffic_aware' | 'shortest_distance'>('auto');

  // Résultats
  const [loading, setLoading] = useState(false);
  const [routeData, setRouteData] = useState<RouteResponse | null>(null);
  const [selectedRouteIdx, setSelectedRouteIdx] = useState(0);
  const [transitData, setTransitData] = useState<TransitNetwork | null>(externalTransit);
  const [shareToast, setShareToast] = useState<string | null>(null);

  // Favoris & Historique récent (localStorage)
  const [favorites, setFavorites] = useState<SavedFavorite[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('smarttraffic_favorites') || '[]');
    } catch { return []; }
  });
  const [recentRoutes, setRecentRoutes] = useState<SavedFavorite[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('smarttraffic_recent_routes') || '[]');
    } catch { return []; }
  });

  // Navigation GPS Turn-by-Turn réelle (watchPosition + détection de déviation + synthèse vocale)
  const [isNavigating, setIsNavigating] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [voiceGuidanceEnabled, setVoiceGuidanceEnabled] = useState(true);
  const [liveGpsStatus, setLiveGpsStatus] = useState<'SIMULATED_PREVIEW' | 'GPS_ACTIVE' | 'GPS_UNAVAILABLE'>('SIMULATED_PREVIEW');
  const [remainingDistKm, setRemainingDistKm] = useState<number | null>(null);
  const [currentSpeedKmh, setCurrentSpeedKmh] = useState<number | null>(null);
  const [deviationWarning, setDeviationWarning] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);

  // POI Proximité
  const [nearbyCategory, setNearbyCategory] = useState<'fuel' | 'parking' | 'hospital' | 'pharmacy' | 'restaurant' | 'transit'>('fuel');
  const [nearbyPlaces, setNearbyPlaces] = useState<any[]>([]);
  const [showNearby, setShowNearby] = useState(false);

  // Éco-Routing & Empreinte Carbone
  const [vehicleType, setVehicleType] = useState<'gasoline' | 'diesel' | 'hybrid' | 'electric'>('gasoline');
  const [ecoResult, setEcoResult] = useState<EcoCalculationResult | null>(null);

  // Routage Multimodal Combiné (Voiture + Tramway + Marche)
  const [multimodalResult, setMultimodalResult] = useState<MultimodalRouteResponse | null>(null);
  const [loadingMultimodal, setLoadingMultimodal] = useState(false);
  const [showMultimodal, setShowMultimodal] = useState(false);

  // Langue de synthèse vocale
  const [voiceLang, setVoiceLang] = useState<'fr-FR' | 'en-US' | 'ar-MA'>('fr-FR');
  const [exportingFormat, setExportingFormat] = useState<'gpx' | 'kml' | null>(null);

  // Chargement initial + lecture deep-link URL (?origLat=...&destLat=...)
  useEffect(() => {
    if (!externalTransit) {
      api.getTransitNetwork().then(setTransitData).catch(() => {});
    } else {
      setTransitData(externalTransit);
    }

    const params = new URLSearchParams(window.location.search);
    const oLat = parseFloat(params.get('origLat') || '');
    const oLon = parseFloat(params.get('origLon') || '');
    const dLat = parseFloat(params.get('destLat') || '');
    const dLon = parseFloat(params.get('destLon') || '');
    if (!isNaN(oLat) && !isNaN(oLon) && !isNaN(dLat) && !isNaN(dLon)) {
      const oQ = params.get('origName') || `${oLat.toFixed(4)}, ${oLon.toFixed(4)}`;
      const dQ = params.get('destName') || `${dLat.toFixed(4)}, ${dLon.toFixed(4)}`;
      setOrigCoords({ lat: oLat, lon: oLon });
      setOrigQuery(oQ);
      setDestCoords({ lat: dLat, lon: dLon });
      setDestQuery(dQ);
      handleCalculateRoute({ lat: oLat, lon: oLon }, { lat: dLat, lon: dLon }, travelMode, preference, routingMode, []);
    } else {
      handleCalculateRoute(origCoords, destCoords, travelMode, preference, routingMode, []);
    }

    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  // Autocomplétion Origine
  useEffect(() => {
    if (!origQuery || origQuery.length < 2 || !showOrigDropdown) return;
    const timer = setTimeout(async () => {
      const res = await api.searchLocations(origQuery, 5);
      setOrigSuggestions(res);
    }, 300);
    return () => clearTimeout(timer);
  }, [origQuery, showOrigDropdown]);

  // Autocomplétion Destination
  useEffect(() => {
    if (!destQuery || destQuery.length < 2 || !showDestDropdown) return;
    const timer = setTimeout(async () => {
      const res = await api.searchLocations(destQuery, 5);
      setDestSuggestions(res);
    }, 300);
    return () => clearTimeout(timer);
  }, [destQuery, showDestDropdown]);

  // Autocomplétion Nouvel Arrêt
  useEffect(() => {
    if (!newStopQuery || newStopQuery.length < 2) {
      setNewStopSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      const res = await api.searchLocations(newStopQuery, 5);
      setNewStopSuggestions(res);
    }, 300);
    return () => clearTimeout(timer);
  }, [newStopQuery]);

  const handleUseMyLocation = async () => {
    let loc = location;
    if (!loc) loc = await requestLocation();
    if (loc) {
      setOrigCoords({ lat: loc.lat, lon: loc.lon });
      const rev = await api.reverseGeocode(loc.lat, loc.lon);
      setOrigQuery(rev?.road ? `${rev.road}, ${rev.city || ''}` : `Ma position GPS (${loc.nearestCommune || 'Localisé'})`);
      setShowOrigDropdown(false);
    }
  };

  const handleInvert = () => {
    const tQ = origQuery;
    const tC = origCoords;
    setOrigQuery(destQuery);
    setOrigCoords(destCoords);
    setDestQuery(tQ);
    setDestCoords(tC);
    handleCalculateRoute(destCoords, tC, travelMode, preference, routingMode, waypoints);
  };

  const handleMapClickPick = async (lat: number, lon: number) => {
    const currentMode = mapPickMode;
    setMapPickMode(null);

    if (currentMode === 'origin') {
      setOrigCoords({ lat, lon });
      setIsGeocodingOrigin(true);
      setOrigQuery(`Point (${lat.toFixed(4)}, ${lon.toFixed(4)})...`);
      try {
        const rev = await api.reverseGeocode(lat, lon);
        const label = rev?.road ? `${rev.road}, ${rev.city || 'Casablanca'}` : (rev?.display_name || `Point (${lat.toFixed(4)}, ${lon.toFixed(4)})`);
        setOrigQuery(label);
      } catch {
        setOrigQuery(`Point (${lat.toFixed(4)}, ${lon.toFixed(4)})`);
      } finally {
        setIsGeocodingOrigin(false);
      }
      handleCalculateRoute({ lat, lon }, destCoords, travelMode, preference, routingMode, waypoints);
    } else if (currentMode === 'destination') {
      setDestCoords({ lat, lon });
      setIsGeocodingDest(true);
      setDestQuery(`Point (${lat.toFixed(4)}, ${lon.toFixed(4)})...`);
      try {
        const rev = await api.reverseGeocode(lat, lon);
        const label = rev?.road ? `${rev.road}, ${rev.city || 'Casablanca'}` : (rev?.display_name || `Point (${lat.toFixed(4)}, ${lon.toFixed(4)})`);
        setDestQuery(label);
      } catch {
        setDestQuery(`Point (${lat.toFixed(4)}, ${lon.toFixed(4)})`);
      } finally {
        setIsGeocodingDest(false);
      }
      handleCalculateRoute(origCoords, { lat, lon }, travelMode, preference, routingMode, waypoints);
    } else if (currentMode === 'waypoint') {
      let label = `Étape (${lat.toFixed(4)}, ${lon.toFixed(4)})`;
      try {
        const rev = await api.reverseGeocode(lat, lon);
        if (rev?.road) label = `${rev.road}, ${rev.city || 'Casablanca'}`;
        else if (rev?.display_name) label = rev.display_name;
      } catch {}
      const next = [...waypoints, { id: `wp_${Date.now()}`, query: label, lat, lon }];
      setWaypoints(next);
      handleCalculateRoute(origCoords, destCoords, travelMode, preference, routingMode, next);
    }
  };

  const handleMarkerDragEnd = async (
    type: 'origin' | 'destination' | 'waypoint',
    lat: number,
    lon: number,
    waypointId?: string
  ) => {
    if (type === 'origin') {
      setOrigCoords({ lat, lon });
      setIsGeocodingOrigin(true);
      try {
        const rev = await api.reverseGeocode(lat, lon);
        const label = rev?.road ? `${rev.road}, ${rev.city || 'Casablanca'}` : (rev?.display_name || `Point (${lat.toFixed(4)}, ${lon.toFixed(4)})`);
        setOrigQuery(label);
      } catch {
        setOrigQuery(`Point (${lat.toFixed(4)}, ${lon.toFixed(4)})`);
      } finally {
        setIsGeocodingOrigin(false);
      }
      handleCalculateRoute({ lat, lon }, destCoords, travelMode, preference, routingMode, waypoints);
    } else if (type === 'destination') {
      setDestCoords({ lat, lon });
      setIsGeocodingDest(true);
      try {
        const rev = await api.reverseGeocode(lat, lon);
        const label = rev?.road ? `${rev.road}, ${rev.city || 'Casablanca'}` : (rev?.display_name || `Point (${lat.toFixed(4)}, ${lon.toFixed(4)})`);
        setDestQuery(label);
      } catch {
        setDestQuery(`Point (${lat.toFixed(4)}, ${lon.toFixed(4)})`);
      } finally {
        setIsGeocodingDest(false);
      }
      handleCalculateRoute(origCoords, { lat, lon }, travelMode, preference, routingMode, waypoints);
    } else if (type === 'waypoint' && waypointId) {
      let label = `Étape (${lat.toFixed(4)}, ${lon.toFixed(4)})`;
      try {
        const rev = await api.reverseGeocode(lat, lon);
        if (rev?.road) label = `${rev.road}, ${rev.city || 'Casablanca'}`;
        else if (rev?.display_name) label = rev.display_name;
      } catch {}
      const next = waypoints.map(w => w.id === waypointId ? { ...w, lat, lon, query: label } : w);
      setWaypoints(next);
      handleCalculateRoute(origCoords, destCoords, travelMode, preference, routingMode, next);
    }
  };

  const addWaypoint = (s: LocationSuggestion) => {
    const next = [...waypoints, { id: `wp_${Date.now()}`, query: s.name, lat: s.lat, lon: s.lon }];
    setWaypoints(next);
    setNewStopQuery('');
    setNewStopSuggestions([]);
    setShowAddStop(false);
    handleCalculateRoute(origCoords, destCoords, travelMode, preference, routingMode, next);
  };

  const removeWaypoint = (id: string) => {
    const next = waypoints.filter(w => w.id !== id);
    setWaypoints(next);
    handleCalculateRoute(origCoords, destCoords, travelMode, preference, routingMode, next);
  };

  const moveWaypoint = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= waypoints.length) return;
    const copy = [...waypoints];
    const tmp = copy[idx];
    copy[idx] = copy[target];
    copy[target] = tmp;
    setWaypoints(copy);
    handleCalculateRoute(origCoords, destCoords, travelMode, preference, routingMode, copy);
  };

  const handleCalculateRoute = async (
    orig = origCoords,
    dest = destCoords,
    mode = travelMode,
    pref = preference,
    rMode = routingMode,
    wps = waypoints
  ) => {
    setLoading(true);
    try {
      const res = await api.calculateRoute({
        origLat: orig.lat,
        origLon: orig.lon,
        destLat: dest.lat,
        destLon: dest.lon,
        waypoints: wps.map(w => ({ lat: w.lat, lon: w.lon, address: w.query })),
        travelMode: mode,
        preference: pref,
        routingMode: rMode
      });
      setRouteData(res);
      setSelectedRouteIdx(0);

      // Enregistrer dans recherches récentes
      if (res.routes && res.routes.length > 0) {
        const entry: SavedFavorite = {
          id: `rec_${Date.now()}`,
          label: `${origQuery.split(',')[0]} → ${destQuery.split(',')[0]}`,
          origQuery,
          origLat: orig.lat,
          origLon: orig.lon,
          destQuery,
          destLat: dest.lat,
          destLon: dest.lon
        };
        setRecentRoutes(prev => {
          const updated = [entry, ...prev.filter(x => x.label !== entry.label)].slice(0, 5);
          localStorage.setItem('smarttraffic_recent_routes', JSON.stringify(updated));
          return updated;
        });
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const saveCurrentAsFavorite = async () => {
    const entry: SavedFavorite = {
      id: `fav_${Date.now()}`,
      label: `${origQuery.split(',')[0]} → ${destQuery.split(',')[0]}`,
      origQuery,
      origLat: origCoords.lat,
      origLon: origCoords.lon,
      destQuery,
      destLat: destCoords.lat,
      destLon: destCoords.lon
    };
    const updated = [entry, ...favorites.filter(f => f.label !== entry.label)].slice(0, 8);
    setFavorites(updated);
    localStorage.setItem('smarttraffic_favorites', JSON.stringify(updated));
    // Sync MongoDB si authentifié
    api.saveFavoriteRoute(
      entry.label,
      { lat: entry.origLat, lon: entry.origLon, address: entry.origQuery },
      { lat: entry.destLat, lon: entry.destLon, address: entry.destQuery }
    ).catch(() => {});
    setShareToast('Itinéraire ajouté aux favoris !');
    setTimeout(() => setShareToast(null), 3000);
  };

  const handleShareRoute = async () => {
    const url = new URL(window.location.origin);
    url.searchParams.set('tab', 'routes');
    url.searchParams.set('origLat', String(origCoords.lat));
    url.searchParams.set('origLon', String(origCoords.lon));
    url.searchParams.set('origName', origQuery);
    url.searchParams.set('destLat', String(destCoords.lat));
    url.searchParams.set('destLon', String(destCoords.lon));
    url.searchParams.set('destName', destQuery);
    try {
      await navigator.clipboard.writeText(url.toString());
      setShareToast('Lien de partage copié dans le presse-papiers !');
    } catch {
      setShareToast(`Lien : ${url.toString()}`);
    }
    setTimeout(() => setShareToast(null), 3500);
  };

  const activeRoute = routeData?.routes?.[selectedRouteIdx];

  // Calcul automatique de l'empreinte carbone dès que l'itinéraire ou la motorisation change
  useEffect(() => {
    if (!activeRoute || travelMode !== 'driving') {
      setEcoResult(null);
      return;
    }
    api
      .calculateEcoFootprint(activeRoute.distance_km, activeRoute.duration_min, vehicleType)
      .then(setEcoResult)
      .catch(() => setEcoResult(null));
  }, [activeRoute?.distance_km, activeRoute?.duration_min, vehicleType, travelMode]);

  const handleCalculateMultimodal = async () => {
    setLoadingMultimodal(true);
    setShowMultimodal(true);
    try {
      const res = await api.calculateMultimodal(
        { lat: origCoords.lat, lon: origCoords.lon, address: origQuery },
        { lat: destCoords.lat, lon: destCoords.lon, address: destQuery }
      );
      setMultimodalResult(res);
    } catch (e) {
      console.error('Erreur calcul multimodal :', e);
    } finally {
      setLoadingMultimodal(false);
    }
  };

  const handleExportRoute = async (format: 'gpx' | 'kml') => {
    setExportingFormat(format);
    try {
      const res = await fetch(`${API_BASE}/routes/export/${format}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin: { lat: origCoords.lat, lon: origCoords.lon, address: origQuery },
          destination: { lat: destCoords.lat, lon: destCoords.lon, address: destQuery },
          waypoints: waypoints.map((w) => ({ lat: w.lat, lon: w.lon, address: w.query })),
          travel_mode: travelMode,
          route_name: `${origQuery} -> ${destQuery}`,
          polyline: activePolyline,
          distance_km: activeRoute?.distance_km,
          duration_min: activeRoute?.duration_min
        })
      });
      if (!res.ok) throw new Error('Export indisponible');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `smarttraffic_${origQuery.slice(0, 12)}_${destQuery.slice(0, 12)}.${format}`.replace(/\s+/g, '_');
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setShareToast(`Tracé exporté avec succès au format .${format.toUpperCase()} !`);
      setTimeout(() => setShareToast(null), 3500);
    } catch {
      setShareToast(`Impossible d'exporter en .${format.toUpperCase()} pour ce trajet.`);
      setTimeout(() => setShareToast(null), 3500);
    } finally {
      setExportingFormat(null);
    }
  };

  const activePolyline =
    showMultimodal && multimodalResult
      ? multimodalResult.legs.flatMap((leg) => leg.polyline)
      : activeRoute?.polyline;
  const routeAlternatives = routeData?.routes
    ?.map((r, i) => ({
      polyline: r.polyline,
      summary: r.summary,
      color: i === 1 ? '#8b5cf6' : '#f59e0b'
    }))
    .filter((_, i) => i !== selectedRouteIdx);

  // Guidage Vocal Multilingue (Web Speech API)
  const speakInstruction = (text: string) => {
    if (!voiceGuidanceEnabled || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const voices = window.speechSynthesis.getVoices();
      if (voiceLang === 'ar-MA') {
        const arVoice = voices.find((v) => v.lang.startsWith('ar'));
        u.lang = arVoice ? arVoice.lang : 'fr-FR';
      } else {
        u.lang = voiceLang;
      }
      u.rate = 1.0;
      window.speechSynthesis.speak(u);
    } catch {
      // Ignore speech error
    }
  };

  const startNavigation = () => {
    setIsNavigating(true);
    setIsPaused(false);
    setActiveStepIndex(0);
    setDeviationWarning(null);
    setRemainingDistKm(activeRoute?.distance_km || null);
    const steps = activeRoute?.steps;
    if (steps && steps.length > 0) {
      speakInstruction(`Démarrage du guidage. ${steps[0].instruction}`);
    }

    // Activation GPS Temps Réel (watchPosition)
    if (typeof window !== 'undefined' && navigator.geolocation) {
      setLiveGpsStatus('GPS_ACTIVE');
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          const uLat = pos.coords.latitude;
          const uLon = pos.coords.longitude;
          if (pos.coords.speed !== null && !isNaN(pos.coords.speed)) {
            setCurrentSpeedKmh(Math.round(pos.coords.speed * 3.6));
          }
          const dEnd = haversineMeters(uLat, uLon, destCoords.lat, destCoords.lon);
          setRemainingDistKm(Number((dEnd / 1000).toFixed(2)));

          // Vérification écart vis-à-vis de la polyline (> 180 m -> alerte déviation + recalcul)
          if (activePolyline && activePolyline.length > 0) {
            let minD = Infinity;
            for (let i = 0; i < activePolyline.length; i += Math.max(1, Math.floor(activePolyline.length / 40))) {
              const dist = haversineMeters(uLat, uLon, activePolyline[i][0], activePolyline[i][1]);
              if (dist < minD) minD = dist;
            }
            if (minD > 180) {
              setDeviationWarning(`Écart détecté (${Math.round(minD)} m hors tracé). Recalcul suggéré.`);
            } else {
              setDeviationWarning(null);
            }
          }
        },
        () => {
          // Ne jamais prétendre que le GPS live suit l'utilisateur si indisponible
          setLiveGpsStatus('GPS_UNAVAILABLE');
        },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
      );
    } else {
      setLiveGpsStatus('GPS_UNAVAILABLE');
    }
  };

  const stopNavigation = () => {
    setIsNavigating(false);
    setIsPaused(false);
    setDeviationWarning(null);
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  };

  const nextStep = () => {
    const steps = activeRoute?.steps;
    if (steps && activeStepIndex < steps.length - 1) {
      const nIdx = activeStepIndex + 1;
      setActiveStepIndex(nIdx);
      speakInstruction(steps[nIdx].instruction);
    } else {
      speakInstruction("Vous êtes arrivé à destination.");
      stopNavigation();
    }
  };

  const prevStep = () => {
    const steps = activeRoute?.steps;
    if (steps && activeStepIndex > 0) {
      const pIdx = activeStepIndex - 1;
      setActiveStepIndex(pIdx);
      speakInstruction(steps[pIdx].instruction);
    }
  };

  const fetchNearby = async (cat: 'fuel' | 'parking' | 'hospital' | 'pharmacy' | 'restaurant' | 'transit') => {
    setNearbyCategory(cat);
    setShowNearby(true);
    const lat = location?.lat || origCoords.lat;
    const lon = location?.lon || origCoords.lon;
    const places = await api.getNearbyPlaces(lat, lon, cat, 6);
    setNearbyPlaces(places);
  };

  return (
    <div className="space-y-6 pb-24 md:pb-6">
      {/* En-tête Principal */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-gradient-to-r dark:from-[#0a1020] dark:via-[#0e172c] dark:to-[#14203d] p-5 sm:p-6 shadow-sm dark:shadow-panel transition-colors">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2 text-sky-600 dark:text-cyan-400 mb-1.5">
              <Navigation className="h-4 w-4" />
              <span className="text-xs font-bold uppercase tracking-wider">Moteur Dual : Casablanca IA & Monde OSRM</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Planification Multimodale & Navigation Pas-à-Pas
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Détection géographique automatique : Traffic-Aware + ML HistGradientBoosting dans Casablanca, distance minimale OSRM partout ailleurs.
            </p>
          </div>

          {routeData && (
            <div className={`px-3.5 py-2.5 rounded-xl border text-xs font-bold flex items-center space-x-2 shrink-0 ${
              routeData.source_type === 'UNAVAILABLE'
                ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                : routeData.routing_strategy === 'CASABLANCA_TRAFFIC_AWARE'
                ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-300 dark:border-sky-800 text-sky-700 dark:text-sky-300'
                : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
            }`}>
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>
                {routeData.source_type === 'UNAVAILABLE'
                  ? 'Routage hors ligne / indisponible'
                  : routeData.routing_strategy === 'CASABLANCA_TRAFFIC_AWARE'
                  ? 'Zone Casablanca : Traffic-Aware + ML'
                  : 'Mode Mondial : Distance Minimale OSRM'}
              </span>
            </div>
          )}
        </div>
      </div>

      {shareToast && (
        <div className="rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
          {shareToast}
        </div>
      )}

      {/* Mobile Quick Action Bar */}
      <div className="flex lg:hidden items-center justify-between p-2.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
        <span className="font-bold text-slate-700 dark:text-slate-300 truncate pr-2">
          {activeRoute ? `${activeRoute.summary} (${Math.round(activeRoute.duration_min)} min)` : 'Itinéraire Multimodal'}
        </span>
        <button
          type="button"
          onClick={() => {
            const el = document.getElementById('routes-map-section');
            el?.scrollIntoView({ behavior: 'smooth' });
          }}
          className="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-bold text-xs shrink-0 shadow-xs"
        >
          Voir la carte ↓
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Colonne Gauche : Planificateur Complet (5 colonnes) */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1427] p-5 shadow-sm space-y-4">
            {/* Mode de transport réel distinct (OSM-de car / bike / foot) */}
            <div className="flex items-center justify-between p-1 bg-slate-100 dark:bg-slate-800/60 rounded-xl">
              {[
                { id: 'driving', label: 'Voiture', icon: Car },
                { id: 'cycling', label: 'Vélo', icon: Bike },
                { id: 'walking', label: 'Marche', icon: Footprints }
              ].map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setTravelMode(m.id as any);
                      handleCalculateRoute(origCoords, destCoords, m.id as any, preference, routingMode, waypoints);
                    }}
                    className={`flex-1 flex items-center justify-center space-x-1.5 py-2 text-xs font-bold rounded-lg transition-all ${
                      travelMode === m.id
                        ? 'bg-white dark:bg-sky-600 text-sky-600 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Champ Origine */}
            <div className="relative">
              <div className="flex flex-wrap items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 gap-1">
                <span className="flex items-center space-x-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 inline-block shadow-sm shadow-emerald-500/50" />
                  <span>Départ</span>
                  {mapPickMode === 'origin' && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold animate-pulse">
                      Sélection sur carte active
                    </span>
                  )}
                </span>
                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() => {
                      const next = mapPickMode === 'origin' ? null : 'origin';
                      setMapPickMode(next);
                      if (next && typeof window !== 'undefined' && window.innerWidth < 1024) {
                        document.getElementById('routes-map-section')?.scrollIntoView({ behavior: 'smooth' });
                      }
                    }}
                    className={`inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all shadow-sm ${
                      mapPickMode === 'origin'
                        ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30 hover:bg-rose-500/20'
                        : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/20'
                    }`}
                  >
                    {mapPickMode === 'origin' ? (
                      <>
                        <X className="h-3 w-3" />
                        <span>Annuler sélection</span>
                      </>
                    ) : (
                      <>
                        <MapPin className="h-3 w-3 text-emerald-500" />
                        <span>Choisir sur carte</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleUseMyLocation}
                    disabled={isLocating}
                    className="text-[11px] text-sky-600 dark:text-sky-400 hover:underline flex items-center space-x-1 font-semibold px-1 py-1"
                  >
                    <Crosshair className={`h-3 w-3 ${isLocating ? 'animate-spin' : ''}`} />
                    <span>GPS</span>
                  </button>
                </div>
              </div>
              
              <div className="relative">
                <input
                  type="text"
                  value={origQuery}
                  onChange={(e) => { setOrigQuery(e.target.value); setShowOrigDropdown(true); }}
                  onFocus={() => setShowOrigDropdown(true)}
                  placeholder="Ville, adresse, monument dans le monde..."
                  className={`w-full px-3.5 py-2.5 pl-9 pr-8 rounded-xl border text-slate-900 dark:text-white text-sm outline-none transition-all ${
                    mapPickMode === 'origin'
                      ? 'border-emerald-500 ring-2 ring-emerald-500/20 bg-emerald-50/20 dark:bg-emerald-950/20'
                      : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:ring-2 focus:ring-sky-500'
                  }`}
                />
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
                {isGeocodingOrigin && (
                  <div className="absolute right-3 top-3 flex items-center">
                    <Loader2 className="h-4 w-4 text-emerald-500 animate-spin" />
                  </div>
                )}
                {!isGeocodingOrigin && origQuery && (
                  <button
                    type="button"
                    onClick={() => { setOrigQuery(''); setOrigCoords(null); }}
                    className="absolute right-2.5 top-2.5 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    title="Effacer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {origCoords && (
                <div className="mt-1 flex items-center space-x-1.5 text-[10px] text-emerald-600 dark:text-emerald-400 font-mono">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span>Position : {origCoords.lat.toFixed(5)}, {origCoords.lon.toFixed(5)}</span>
                </div>
              )}

              {showOrigDropdown && origSuggestions.length > 0 && (
                <div className="absolute z-50 left-0 right-0 mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl overflow-hidden max-h-52 overflow-y-auto">
                  {origSuggestions.map((s, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setOrigQuery(s.display_name);
                        setOrigCoords({ lat: s.lat, lon: s.lon });
                        setShowOrigDropdown(false);
                      }}
                      className="w-full text-left px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 border-b border-slate-100 dark:border-slate-800 last:border-none text-xs"
                    >
                      <div className="font-bold text-slate-900 dark:text-white">{s.name}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{s.display_name}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Étapes intermédiaires (Waypoints) */}
            {waypoints.length > 0 && (
              <div className="space-y-1.5 pl-3 border-l-2 border-sky-500/40">
                {waypoints.map((wp, i) => (
                  <div key={wp.id} className="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-800">
                    <span className="truncate font-semibold text-slate-700 dark:text-slate-200 max-w-[200px]">
                      Étape {i + 1} : {wp.query}
                    </span>
                    <div className="flex items-center space-x-1 shrink-0">
                      <button type="button" onClick={() => moveWaypoint(i, -1)} disabled={i === 0} className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"><ArrowUp className="h-3 w-3" /></button>
                      <button type="button" onClick={() => moveWaypoint(i, 1)} disabled={i === waypoints.length - 1} className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"><ArrowDown className="h-3 w-3" /></button>
                      <button type="button" onClick={() => removeWaypoint(wp.id)} className="p-1 text-rose-500 hover:text-rose-600"><Trash2 className="h-3 w-3" /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Barre Ajout d'étape + Inversion */}
            <div className="flex items-center justify-between -my-1">
              <button
                type="button"
                onClick={() => setShowAddStop(!showAddStop)}
                className="text-[11px] font-bold text-sky-600 dark:text-cyan-400 hover:underline flex items-center space-x-1"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Ajouter une étape</span>
              </button>

              <button
                type="button"
                onClick={handleInvert}
                title="Inverser départ et destination"
                className="p-1.5 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 shadow-sm"
              >
                <ArrowUpDown className="h-3.5 w-3.5" />
              </button>
            </div>

            {showAddStop && (
              <div className="relative rounded-xl border border-dashed border-sky-400 dark:border-cyan-500/40 p-2.5 bg-sky-50/40 dark:bg-cyan-950/10">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">Nouvelle étape</span>
                  <button
                    type="button"
                    onClick={() => setMapPickMode(mapPickMode === 'waypoint' ? null : 'waypoint')}
                    className="text-[10px] text-sky-600 dark:text-cyan-400 hover:underline"
                  >
                    Ou cliquer sur carte
                  </button>
                </div>
                <input
                  type="text"
                  value={newStopQuery}
                  onChange={(e) => setNewStopQuery(e.target.value)}
                  placeholder="Rechercher un point d'arrêt..."
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs outline-none"
                />
                {newStopSuggestions.length > 0 && (
                  <div className="mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg max-h-40 overflow-y-auto">
                    {newStopSuggestions.map((s, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => addWaypoint(s)}
                        className="w-full text-left px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs border-b last:border-none border-slate-100 dark:border-slate-800"
                      >
                        <div className="font-bold">{s.name}</div>
                        <div className="text-[10px] text-slate-500 truncate">{s.display_name}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Champ Destination */}
            <div className="relative">
              <div className="flex flex-wrap items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 gap-1">
                <span className="flex items-center space-x-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500 inline-block shadow-sm shadow-rose-500/50" />
                  <span>Destination</span>
                  {mapPickMode === 'destination' && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[10px] font-bold animate-pulse">
                      Sélection sur carte active
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const next = mapPickMode === 'destination' ? null : 'destination';
                    setMapPickMode(next);
                    if (next && typeof window !== 'undefined' && window.innerWidth < 1024) {
                      document.getElementById('routes-map-section')?.scrollIntoView({ behavior: 'smooth' });
                    }
                  }}
                  className={`inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all shadow-sm ${
                    mapPickMode === 'destination'
                      ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30 hover:bg-rose-500/20'
                      : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/30 hover:bg-rose-500/20'
                  }`}
                >
                  {mapPickMode === 'destination' ? (
                    <>
                      <X className="h-3 w-3" />
                      <span>Annuler sélection</span>
                    </>
                  ) : (
                    <>
                      <MapPin className="h-3 w-3 text-rose-500" />
                      <span>Choisir sur carte</span>
                    </>
                  )}
                </button>
              </div>
              
              <div className="relative">
                <input
                  type="text"
                  value={destQuery}
                  onChange={(e) => { setDestQuery(e.target.value); setShowDestDropdown(true); }}
                  onFocus={() => setShowDestDropdown(true)}
                  placeholder="Ex: Morocco Mall, Marrakech, Versailles..."
                  className={`w-full px-3.5 py-2.5 pl-9 pr-8 rounded-xl border text-slate-900 dark:text-white text-sm outline-none transition-all ${
                    mapPickMode === 'destination'
                      ? 'border-rose-500 ring-2 ring-rose-500/20 bg-rose-50/20 dark:bg-rose-950/20'
                      : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:ring-2 focus:ring-sky-500'
                  }`}
                />
                <MapPin className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
                {isGeocodingDest && (
                  <div className="absolute right-3 top-3 flex items-center">
                    <Loader2 className="h-4 w-4 text-rose-500 animate-spin" />
                  </div>
                )}
                {!isGeocodingDest && destQuery && (
                  <button
                    type="button"
                    onClick={() => { setDestQuery(''); setDestCoords(null); }}
                    className="absolute right-2.5 top-2.5 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    title="Effacer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {destCoords && (
                <div className="mt-1 flex items-center space-x-1.5 text-[10px] text-rose-600 dark:text-rose-400 font-mono">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                  <span>Position : {destCoords.lat.toFixed(5)}, {destCoords.lon.toFixed(5)}</span>
                </div>
              )}

              {showDestDropdown && destSuggestions.length > 0 && (
                <div className="absolute z-50 left-0 right-0 mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl overflow-hidden max-h-52 overflow-y-auto">
                  {destSuggestions.map((s, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setDestQuery(s.display_name);
                        setDestCoords({ lat: s.lat, lon: s.lon });
                        setShowDestDropdown(false);
                      }}
                      className="w-full text-left px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 border-b border-slate-100 dark:border-slate-800 last:border-none text-xs"
                    >
                      <div className="font-bold text-slate-900 dark:text-white">{s.name}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{s.display_name}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Préférence & Override Mode */}
            <div className="space-y-2.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">Critère d'Optimisation</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'fastest', label: 'Plus rapide' },
                    { id: 'shortest', label: 'Plus court' },
                    { id: 'avoid_traffic', label: 'Éviter trafic' }
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setPreference(opt.id as any);
                        handleCalculateRoute(origCoords, destCoords, travelMode, opt.id as any, routingMode, waypoints);
                      }}
                      className={`py-1.5 px-2 text-center rounded-xl text-xs font-bold border transition-all ${
                        preference === opt.id
                          ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-300'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">Stratégie Géographique</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'auto', label: 'Auto Zone' },
                    { id: 'traffic_aware', label: 'Trafic IA' },
                    { id: 'shortest_distance', label: 'Distance Pur' }
                  ].map((rm) => (
                    <button
                      key={rm.id}
                      type="button"
                      onClick={() => {
                        setRoutingMode(rm.id as any);
                        handleCalculateRoute(origCoords, destCoords, travelMode, preference, rm.id as any, waypoints);
                      }}
                      className={`py-1.5 px-2 text-center rounded-xl text-[11px] font-bold border transition-all ${
                        routingMode === rm.id
                          ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-300'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {rm.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Barre Actions principales (Calcul, Multimodal, Export GPX/KML, Partager, Favori) */}
            <div className="space-y-2">
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowMultimodal(false);
                    handleCalculateRoute();
                  }}
                  disabled={loading}
                  className="flex-1 py-3 px-4 bg-sky-600 hover:bg-sky-500 active:scale-[0.99] text-white rounded-xl font-bold text-sm shadow-md flex items-center justify-center space-x-2"
                >
                  <Navigation className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                  <span>{loading ? 'Calcul en cours...' : 'Calculer Itinéraire'}</span>
                </button>

                <button
                  type="button"
                  onClick={saveCurrentAsFavorite}
                  title="Enregistrer en favori"
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:text-amber-500"
                >
                  <Bookmark className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={handleShareRoute}
                  title="Copier le lien de partage"
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:text-sky-500"
                >
                  <Share2 className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={handleCalculateMultimodal}
                  disabled={loadingMultimodal}
                  className={`py-2 px-2 rounded-xl border font-bold flex items-center justify-center space-x-1 transition-all ${
                    showMultimodal
                      ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-emerald-500'
                  }`}
                >
                  <TrainFront className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                  <span className="truncate">{loadingMultimodal ? 'Calcul...' : 'P+R + Tram'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleExportRoute('gpx')}
                  disabled={exportingFormat !== null}
                  className="py-2 px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-sky-500 font-bold flex items-center justify-center space-x-1"
                >
                  <Download className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                  <span>{exportingFormat === 'gpx' ? '...' : 'Export GPX'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleExportRoute('kml')}
                  disabled={exportingFormat !== null}
                  className="py-2 px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-indigo-500 font-bold flex items-center justify-center space-x-1"
                >
                  <Download className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                  <span>{exportingFormat === 'kml' ? '...' : 'Export KML'}</span>
                </button>
              </div>
            </div>

            {/* Raccourcis Casablanca */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">
                Pôles Casablanca :
              </span>
              <div className="flex flex-wrap gap-1.5">
                {POPULAR_CASABLANCA_LOCATIONS.map((loc, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      setDestQuery(loc.name);
                      setDestCoords({ lat: loc.lat, lon: loc.lon });
                      handleCalculateRoute(origCoords, { lat: loc.lat, lon: loc.lon });
                    }}
                    className="text-[11px] px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 hover:bg-sky-50 hover:text-sky-600 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 font-medium"
                  >
                    {loc.name.split(' (')[0]}
                  </button>
                ))}
              </div>
            </div>

            {/* Favoris & Récents */}
            {(favorites.length > 0 || recentRoutes.length > 0) && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                {favorites.length > 0 && (
                  <div>
                    <span className="text-[10px] font-bold uppercase text-amber-500 flex items-center gap-1 mb-1">
                      <Bookmark className="h-3 w-3" /> Favoris
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {favorites.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => {
                            setOrigQuery(f.origQuery);
                            setOrigCoords({ lat: f.origLat, lon: f.origLon });
                            setDestQuery(f.destQuery);
                            setDestCoords({ lat: f.destLat, lon: f.destLon });
                            handleCalculateRoute({ lat: f.origLat, lon: f.origLon }, { lat: f.destLat, lon: f.destLon });
                          }}
                          className="text-[11px] px-2 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-amber-700 dark:text-amber-300 font-semibold truncate max-w-[200px]"
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {recentRoutes.length > 0 && (
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1 mb-1">
                      <History className="h-3 w-3" /> Récents
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {recentRoutes.slice(0, 3).map((rec) => (
                        <button
                          key={rec.id}
                          type="button"
                          onClick={() => {
                            setOrigQuery(rec.origQuery);
                            setOrigCoords({ lat: rec.origLat, lon: rec.origLon });
                            setDestQuery(rec.destQuery);
                            setDestCoords({ lat: rec.destLat, lon: rec.destLon });
                            handleCalculateRoute({ lat: rec.origLat, lon: rec.origLon }, { lat: rec.destLat, lon: rec.destLon });
                          }}
                          className="text-[11px] px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 truncate max-w-[200px]"
                        >
                          {rec.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Module Éco-Routing & Empreinte Carbone */}
          {activeRoute && travelMode === 'driving' && (
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2 font-extrabold text-emerald-700 dark:text-emerald-300">
                  <Leaf className="h-4 w-4" />
                  <span>Éco-Routing & Bilan Carbone Estimé</span>
                </div>
                <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400">Norme WLTP</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {[
                  { id: 'gasoline', label: 'Essence' },
                  { id: 'diesel', label: 'Diesel' },
                  { id: 'hybrid', label: 'Hybride' },
                  { id: 'electric', label: 'Électrique' }
                ].map((vt) => (
                  <button
                    key={vt.id}
                    type="button"
                    onClick={() => setVehicleType(vt.id as any)}
                    className={`py-1.5 px-1 rounded-lg font-bold text-[11px] border transition-all ${
                      vehicleType === vt.id
                        ? 'border-emerald-500 bg-emerald-600 text-white'
                        : 'border-emerald-200 dark:border-emerald-800/60 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {vt.label}
                  </button>
                ))}
              </div>

              {ecoResult && (
                <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                  <div className="p-2 rounded-xl bg-white dark:bg-slate-900/70 border border-emerald-100 dark:border-emerald-900/40">
                    <div className="text-[10px] text-slate-400">Émissions CO₂</div>
                    <div className="text-sm font-extrabold font-mono text-slate-900 dark:text-white">{ecoResult.total_co2_kg} kg</div>
                    <div className="text-[10px] text-emerald-600 font-semibold">{ecoResult.co2_grams_per_km} g/km</div>
                  </div>
                  <div className="p-2 rounded-xl bg-white dark:bg-slate-900/70 border border-emerald-100 dark:border-emerald-900/40">
                    <div className="text-[10px] text-slate-400">Consommation</div>
                    <div className="text-sm font-extrabold font-mono text-slate-900 dark:text-white">{ecoResult.estimated_consumption} {ecoResult.consumption_unit}</div>
                    <div className="text-[10px] text-slate-500">~{ecoResult.fuel_cost_mad} MAD</div>
                  </div>
                  <div className="p-2 rounded-xl bg-white dark:bg-slate-900/70 border border-emerald-100 dark:border-emerald-900/40">
                    <div className="text-[10px] text-slate-400">Gain vs Essence</div>
                    <div className="text-sm font-extrabold font-mono text-emerald-600 dark:text-emerald-400">
                      {ecoResult.savings_vs_gasoline_pct > 0 ? `-${ecoResult.savings_vs_gasoline_pct}%` : 'Réf.'}
                    </div>
                    <div className="text-[10px] text-slate-400">{ecoResult.tree_offset_hours}h arbre</div>
                  </div>
                </div>
              )}
              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                Estimation théorique basée sur les facteurs WLTP et le mix électrique ONEE Maroc (hors télémétrie OBD).
              </p>
            </div>
          )}

          {/* Panneau Routage Multimodal Combiné (Voiture + Tramway + Marche) */}
          {showMultimodal && multimodalResult && (
            <div className="rounded-2xl border-2 border-emerald-500/70 bg-white dark:bg-[#0c1427] p-4 space-y-3 text-xs shadow-md">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2 font-extrabold text-emerald-600 dark:text-emerald-400">
                  <TrainFront className="h-4 w-4" />
                  <span>Itinéraire Intermodal P+R + Tramway</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMultimodal(false)}
                  className="text-[11px] font-bold text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  Fermer
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 dark:bg-slate-900/60 p-2 rounded-xl">
                <div>
                  <div className="text-[10px] text-slate-400">Durée totale</div>
                  <div className="font-extrabold text-slate-900 dark:text-white">{multimodalResult.total_duration_min} min</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Coût global</div>
                  <div className="font-extrabold text-emerald-600">{multimodalResult.total_cost_mad} MAD</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Empreinte CO₂</div>
                  <div className="font-extrabold text-sky-600">{multimodalResult.co2_emissions_kg} kg</div>
                </div>
              </div>
              <div className="space-y-2">
                {multimodalResult.legs.map((leg, i) => (
                  <div key={i} className="p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-1">
                    <div className="flex items-center justify-between font-bold">
                      <span className="text-sky-600 dark:text-cyan-400">
                        {i + 1}. {leg.mode === 'DRIVING' ? 'Voiture' : leg.mode === 'TRANSIT' ? `Transport Collectif ${leg.transit_line || ''}` : 'Marche'}
                      </span>
                      <span className="font-mono">{leg.duration_min} min · {leg.distance_km} km</span>
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300">{leg.instructions[0]}</div>
                  </div>
                ))}
              </div>

              {/* Détails Walking / Attente / Correspondances / PMR + Comparateur multi-modes */}
              {(multimodalResult.walking_time_min != null || multimodalResult.stations_used?.length) && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center bg-slate-50/90 dark:bg-slate-900/60 p-2 rounded-xl text-[10px]">
                  <div>
                    <div className="text-slate-400">Marche</div>
                    <div className="font-bold">{multimodalResult.walking_time_min ?? '--'} min</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Attente GTFS</div>
                    <div className="font-bold">~{multimodalResult.waiting_time_min ?? '--'} min</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Correspondances</div>
                    <div className="font-bold">{multimodalResult.transfers_count ?? 1}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Accessibilité PMR</div>
                    <div className={`font-bold ${multimodalResult.pmr_accessible ? 'text-emerald-500' : 'text-amber-500'}`}>
                      {multimodalResult.pmr_accessible ? 'Vérifiée OSM' : 'Partielle / N/C'}
                    </div>
                  </div>
                </div>
              )}

              {multimodalResult.mode_comparison && multimodalResult.mode_comparison.length > 0 && (
                <div className="overflow-x-auto rounded-xl border border-slate-200/70 dark:border-slate-800">
                  <table className="w-full text-[10px] text-left">
                    <thead className="bg-slate-100 dark:bg-slate-900/90 text-slate-500">
                      <tr>
                        <th className="px-2 py-1.5">Mode</th>
                        <th className="px-2 py-1.5">Durée</th>
                        <th className="px-2 py-1.5">Coût</th>
                        <th className="px-2 py-1.5">CO₂</th>
                        <th className="px-2 py-1.5">Corresp.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {multimodalResult.mode_comparison.map((mc) => (
                        <tr key={mc.option} className="border-t border-slate-200/60 dark:border-slate-800/70">
                          <td className="px-2 py-1.5 font-bold">{mc.option}</td>
                          <td className="px-2 py-1.5 font-mono">{mc.duration_min}m</td>
                          <td className="px-2 py-1.5 font-mono">{mc.cost_mad} MAD</td>
                          <td className="px-2 py-1.5 font-mono">{mc.co2_kg} kg</td>
                          <td className="px-2 py-1.5 font-mono">{mc.transfers}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <p className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">
                Note : Horaires et cadences basés sur les données GTFS statiques Casa Transports (sans suivi GPS temps réel des rames).
              </p>
            </div>
          )}

          {/* Insight ML Macro Corridor */}
          {routeData?.ml_corridor_insight && (
            <div className="rounded-2xl border border-sky-200 dark:border-sky-800/60 bg-sky-50/70 dark:bg-sky-950/20 p-4 text-xs space-y-1">
              <div className="font-extrabold text-sky-700 dark:text-cyan-300 flex items-center justify-between">
                <span>Estimation Corridor ML ({routeData.ml_corridor_insight.origin_commune} → {routeData.ml_corridor_insight.destination_commune})</span>
                <span className="font-mono">TTI {routeData.ml_corridor_insight.predicted_corridor_tti}x</span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                {routeData.ml_corridor_insight.note}
              </p>
            </div>
          )}

          {/* Liste des Itinéraires & Alternatives */}
          {routeData?.error_detail && (
            <div className="rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-4 text-xs text-rose-700 dark:text-rose-300 font-semibold">
              {routeData.error_detail}
            </div>
          )}

          {routeData && routeData.routes && routeData.routes.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Itinéraires Disponibles ({routeData.routes.length})
                </h2>
                {!isNavigating && activeRoute && (
                  <button
                    type="button"
                    onClick={startNavigation}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-xs shadow flex items-center space-x-1.5"
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    <span>Démarrer Guidage GPS</span>
                  </button>
                )}
              </div>

              {routeData.routes.map((r, idx) => {
                const isSelected = selectedRouteIdx === idx;
                return (
                  <div
                    key={idx}
                    onClick={() => setSelectedRouteIdx(idx)}
                    className={`cursor-pointer rounded-2xl border p-4 transition-all ${
                      isSelected
                        ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-950/40 shadow-md ring-1 ring-sky-500'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1427] hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2 gap-2">
                      <div className="flex items-center space-x-2 min-w-0">
                        <span className={`px-2 py-0.5 rounded text-[11px] font-extrabold shrink-0 ${
                          idx === 0 ? 'bg-sky-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}>
                          {r.strategy_label || `Option ${idx + 1}`}
                        </span>
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                          {r.summary}
                        </span>
                      </div>
                      {isSelected && <CheckCircle2 className="h-4 w-4 text-sky-500 shrink-0" />}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-800/60 text-center">
                      <div>
                        <div className="text-[10px] text-slate-400">Durée</div>
                        <div className="text-sm font-extrabold text-slate-900 dark:text-white">{Math.round(r.duration_min)} min</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">Distance</div>
                        <div className="text-sm font-extrabold text-slate-900 dark:text-white">{r.distance_km} km</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">Retard</div>
                        <div className={`text-sm font-extrabold ${r.delay_min > 2 ? 'text-amber-500' : 'text-emerald-500'}`}>
                          +{Math.round(r.delay_min)} min
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">Incidents</div>
                        <div className="text-sm font-extrabold text-slate-700 dark:text-slate-300">{r.incidents_count ?? 0}</div>
                      </div>
                    </div>

                    {r.ai_explanation && (
                      <div className="mt-2 pt-2 border-t border-slate-200/50 dark:border-slate-800/60 text-[11px] text-slate-600 dark:text-slate-400 flex items-center justify-between gap-2">
                        <span>{r.ai_explanation}</span>
                        {r.time_saved_min && r.time_saved_min > 0 ? (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold shrink-0">
                            -{r.time_saved_min} min
                          </span>
                        ) : null}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Colonne Droite : Navigation Turn-by-Turn HUD + Carte + Feuille de route + POI Nearby (7 colonnes) */}
        <div id="routes-map-section" className="lg:col-span-7 space-y-4">
          {isNavigating && activeRoute?.steps && activeRoute.steps.length > 0 && (
            <div className="rounded-2xl border-2 border-sky-500 bg-sky-600 text-white p-4 shadow-xl space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center space-x-2">
                  <Navigation className="h-5 w-5 text-white" />
                  <span className="text-xs font-black uppercase tracking-wider bg-white/20 px-2 py-0.5 rounded">
                    Étape {activeStepIndex + 1}/{activeRoute.steps.length}
                  </span>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                    liveGpsStatus === 'GPS_ACTIVE' ? 'bg-emerald-500 text-white' : 'bg-amber-500 text-black'
                  }`}>
                    {liveGpsStatus === 'GPS_ACTIVE' ? 'GPS Temps Réel Actif' : 'GPS indisponible (Aperçu manuel)'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center space-x-1.5">
                  <select
                    value={voiceLang}
                    onChange={(e) => setVoiceLang(e.target.value as any)}
                    aria-label="Langue du guidage vocal"
                    className="p-1.5 rounded bg-white/20 text-white text-xs font-bold outline-none cursor-pointer"
                  >
                    <option value="fr-FR" className="text-slate-900">FR</option>
                    <option value="en-US" className="text-slate-900">EN</option>
                    <option value="ar-MA" className="text-slate-900">AR</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setVoiceGuidanceEnabled(!voiceGuidanceEnabled)}
                    className="p-1.5 rounded bg-white/20 hover:bg-white/30 text-xs font-bold px-2 flex items-center gap-1"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>{voiceGuidanceEnabled ? 'Voix ON' : 'Muet'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPaused(!isPaused)}
                    className="p-1.5 rounded bg-white/20 hover:bg-white/30 text-xs font-bold px-2 flex items-center gap-1"
                  >
                    {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                    <span>{isPaused ? 'Reprendre' : 'Pause'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={stopNavigation}
                    className="p-1.5 rounded bg-rose-600 hover:bg-rose-700 text-xs font-bold px-2.5 flex items-center gap-1"
                  >
                    <Square className="h-3.5 w-3.5" />
                    <span>Arrêter</span>
                  </button>
                </div>
              </div>

              <div className="text-lg font-black tracking-tight">
                {activeRoute.steps[activeStepIndex]?.instruction}
              </div>

              <div className="text-xs text-white/90 flex flex-wrap items-center justify-between gap-2">
                <span>Manœuvre : <strong>{Math.round(activeRoute.steps[activeStepIndex]?.distance_m || 0)} m</strong> ({activeRoute.steps[activeStepIndex]?.road_name})</span>
                <span>
                  Restant : <strong>{remainingDistKm ?? activeRoute.distance_km} km</strong>
                  {currentSpeedKmh !== null ? ` · Vitesse : ${currentSpeedKmh} km/h` : ''}
                </span>
              </div>

              {deviationWarning && (
                <div className="rounded-xl bg-amber-400 text-slate-950 p-2 text-xs font-bold flex items-center justify-between">
                  <span className="flex items-center gap-1.5"><AlertTriangle className="h-4 w-4" />{deviationWarning}</span>
                  <button
                    type="button"
                    onClick={() => handleCalculateRoute()}
                    className="px-2.5 py-1 rounded-lg bg-slate-950 text-white text-[11px]"
                  >
                    Recalculer
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-white/20">
                <button
                  type="button"
                  onClick={prevStep}
                  disabled={activeStepIndex === 0}
                  className="px-3 py-1.5 rounded-lg bg-white/20 hover:bg-white/30 text-xs font-bold disabled:opacity-40"
                >
                  ← Étape Précédente
                </button>
                <button
                  type="button"
                  onClick={nextStep}
                  className="px-4 py-1.5 rounded-lg bg-white text-sky-700 hover:bg-sky-50 text-xs font-black shadow"
                >
                  {activeStepIndex === activeRoute.steps.length - 1 ? 'Terminer' : 'Étape Suivante →'}
                </button>
              </div>
            </div>
          )}

          {/* Carte Interactive (sans boutons superposés en collision) */}
          <div id="routes-map-section" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1427] p-2 shadow-sm overflow-hidden scroll-mt-20">
            <TrafficMap
              segments={routeData?.in_casablanca ? flowSegments : []}
              incidents={routeData?.in_casablanca ? incidents : []}
              transit={transitData}
              heightClass="h-[340px] sm:h-[480px] md:h-[580px]"
              showDetailsPanel={false}
              showGlobalSearch={false}
              activeRoutePolyline={activePolyline}
              routeAlternatives={routeAlternatives}
              mapPickMode={mapPickMode}
              onMapClickPick={handleMapClickPick}
              originPoint={origCoords ? { lat: origCoords.lat, lon: origCoords.lon, label: origQuery || 'Point de départ', address: origQuery } : null}
              destinationPoint={destCoords ? { lat: destCoords.lat, lon: destCoords.lon, label: destQuery || 'Point d\'arrivée', address: destQuery } : null}
              waypointPoints={waypoints.map((w, i) => ({ id: w.id, lat: w.lat, lon: w.lon, label: `Étape ${i + 1}`, address: w.query }))}
              onCancelPickMode={() => setMapPickMode(null)}
              onMarkerDragEnd={handleMarkerDragEnd}
              citizenReports={citizenReports}
              anomalies={anomalies}
              onVoteReport={onVoteReport}
            />
          </div>

          {/* Feuille de Route Turn-by-Turn */}
          {activeRoute && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1427] p-4 text-xs text-slate-600 dark:text-slate-400 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <Info className="h-5 w-5 text-sky-500 shrink-0" />
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">{activeRoute.summary}</div>
                    <div>
                      Tracé GPS réel : <strong>{activePolyline?.length || 0}</strong> points · <strong>{activeRoute.steps?.length || 0}</strong> manœuvres
                    </div>
                  </div>
                </div>
                <span className="font-bold text-sky-600 dark:text-sky-400 text-right">
                  {routeData?.routing_strategy === 'CASABLANCA_TRAFFIC_AWARE' ? 'Casablanca Traffic-Aware' : 'Réseau Routier OSRM'}
                </span>
              </div>

              {activeRoute.steps && activeRoute.steps.length > 0 && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="font-bold text-slate-800 dark:text-slate-200 mb-2">
                    Instructions Turn-by-Turn :
                  </div>
                  <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                    {activeRoute.steps.map((st, i) => (
                      <div
                        key={i}
                        onClick={() => { if (isNavigating) setActiveStepIndex(i); }}
                        className={`p-2 rounded-lg flex items-center justify-between cursor-pointer ${
                          isNavigating && activeStepIndex === i
                            ? 'bg-sky-500/15 border border-sky-500 text-sky-700 dark:text-sky-300 font-bold'
                            : 'bg-slate-50 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div className="flex items-center space-x-2">
                          <span className="w-5 h-5 rounded-full bg-slate-200 dark:bg-slate-800 text-[10px] flex items-center justify-center font-bold shrink-0">
                            {i + 1}
                          </span>
                          <span>{st.instruction}</span>
                        </div>
                        <span className="text-[10px] text-slate-400 font-mono shrink-0 ml-2">
                          {Math.round(st.distance_m)}m
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Découverte POI Proximité */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1427] p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <span className="font-extrabold text-slate-900 dark:text-white flex items-center space-x-1.5">
                <Compass className="h-4 w-4 text-sky-500" />
                <span>Services & Commodités à Proximité</span>
              </span>
              <div className="flex flex-wrap gap-1">
                {([
                  { id: 'fuel', label: 'Carburant' },
                  { id: 'parking', label: 'Parking' },
                  { id: 'hospital', label: 'Hôpital' },
                  { id: 'pharmacy', label: 'Pharmacie' },
                  { id: 'restaurant', label: 'Resto' },
                  { id: 'transit', label: 'Transport' }
                ] as const).map(cat => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => fetchNearby(cat.id)}
                    className={`px-2 py-1 rounded text-[11px] font-bold ${
                      nearbyCategory === cat.id && showNearby
                        ? 'bg-sky-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            {showNearby && nearbyPlaces.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                {nearbyPlaces.map((p, idx) => (
                  <div key={idx} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 flex justify-between items-center border border-slate-100 dark:border-slate-800">
                    <div className="min-w-0 pr-2">
                      <div className="font-bold text-slate-900 dark:text-white truncate">{p.name}</div>
                      <div className="text-[10px] text-slate-500 truncate">{p.display_name}</div>
                    </div>
                    <div className="flex items-center space-x-2 shrink-0">
                      <span className="text-[11px] font-bold text-sky-600 dark:text-sky-400 font-mono">{p.distance_km} km</span>
                      <button
                        type="button"
                        onClick={() => {
                          setDestQuery(p.name);
                          setDestCoords({ lat: p.lat, lon: p.lon });
                          handleCalculateRoute(origCoords, { lat: p.lat, lon: p.lon });
                        }}
                        className="px-2 py-1 rounded bg-sky-600 text-white text-[10px] font-bold hover:bg-sky-500"
                      >
                        Y aller
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
