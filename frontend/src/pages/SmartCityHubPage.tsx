import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Wind,
  ParkingSquare,
  TrainFront,
  ShieldAlert,
  Siren,
  History,
  Accessibility,
  Play,
  Pause,
  Building2,
  MapPin,
  Layers,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Box,
  Map as MapIcon,
  AlertCircle,
  RefreshCw,
  Info
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend
} from 'recharts';
import { api } from '../services/api';
import {
  AccessibilityResponse,
  AirQualityResponse,
  AccidentRiskResponse,
  CitizenReportItem,
  CityComparisonResponse,
  EmergencyRouteResponse,
  HistoricalExplorerResponse,
  IncidentItem,
  ParkingItem,
  ParkingsResponse,
  RoadQualityResponse,
  TransitLine,
  TransitNetwork
} from '../types';
import { DataOriginBadge, HudPanel } from '../components/ui';
import {
  CASABLANCA_GEO_CONFIG,
  MAP_PROVIDERS,
  syncLeafletHybridOverlays,
  type UnifiedBasemapId
} from '../config/mapConfig';
import {
  computeSimulatedTransitVehicles,
  DEFAULT_INFRA_LAYERS,
  getLineDirections,
  type MapInfraLayersState,
  type TransitLineKey
} from '../config/transportLayers';
import { MapLayerManager } from '../components/MapLayerManager';

const CasablancaRealMap = lazy(() =>
  import('../components/CasablancaRealMap').then((m) => ({ default: m.CasablancaRealMap }))
);

type HubVisualTab = 'air' | 'parking' | 'transit' | 'safety' | 'emergency' | 'explorer';

interface SmartCityHubPageProps {
  transit?: TransitNetwork | null;
  citizenReports?: CitizenReportItem[];
  incidents?: IncidentItem[];
}

const CASABLANCA_ZONES = [
  { label: 'Centre-Ville / Casa Port', lat: 33.596, lon: -7.613 },
  { label: 'Maârif / Twin Center', lat: 33.586, lon: -7.632 },
  { label: 'Anfa / Corniche', lat: 33.599, lon: -7.665 },
  { label: 'Sidi Belyout', lat: 33.593, lon: -7.619 },
  { label: 'Aïn Sebaâ', lat: 33.611, lon: -7.535 },
  { label: 'Hay Hassani / CHU', lat: 33.575, lon: -7.622 }
];

const COMMUNES_LIST = [
  '', 'Ain Chock', 'Ain Sebaa', 'Al Fida', 'Anfa', 'Assoukhour Assawda',
  "Ben M'Sick", 'El Maarif', 'Hay Hassani', 'Hay Mohammadi', 'Mers Sultan',
  'Moulay Rachid', 'Sbata', 'Sidi Belyout', 'Sidi Bernoussi', 'Sidi Moumen', 'Sidi Othman'
];

const POLLUTANT_META: Record<'pm10' | 'pm2_5' | 'no2' | 'o3', { label: string; unit: string; threshold: number }> = {
  pm10: { label: 'Particules PM10', unit: 'µg/m³', threshold: 45 },
  pm2_5: { label: 'Particules fines PM2.5', unit: 'µg/m³', threshold: 25 },
  no2: { label: 'Dioxyde d’azote NO₂', unit: 'µg/m³', threshold: 40 },
  o3: { label: 'Ozone O₃', unit: 'µg/m³', threshold: 100 }
};

export const SmartCityHubPage: React.FC<SmartCityHubPageProps> = ({
  transit: propTransit,
  citizenReports = [],
  incidents = []
}) => {
  const [subTab, setSubTab] = useState<HubVisualTab>('air');
  const mapDivRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const roadsRef = useRef<L.TileLayer | null>(null);
  const labelsRef = useRef<L.TileLayer | null>(null);
  const overlayGroupRef = useRef<L.LayerGroup | null>(null);

  const [basemap, setBasemap] = useState<UnifiedBasemapId>('satellite');
  const [mapMode3D, setMapMode3D] = useState(false);
  const [showHybridLabels, setShowHybridLabels] = useState(true);
  const [showMonitoringZones, setShowMonitoringZones] = useState(true);
  const [showLegend, setShowLegend] = useState(false);
  const [mobileLayersOpen, setMobileLayersOpen] = useState(false);
  const [mobilePanelExpanded, setMobilePanelExpanded] = useState(true);
  const [tileErrorNotice, setTileErrorNotice] = useState(false);
  const [infraLayers, setInfraLayers] = useState<MapInfraLayersState>(DEFAULT_INFRA_LAYERS);

  // Loading & error states
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [emergencyLoading, setEmergencyLoading] = useState(false);
  const [explorerLoading, setExplorerLoading] = useState(false);

  // Loaded data states
  const [airQuality, setAirQuality] = useState<AirQualityResponse | null>(null);
  const [selectedPollutant, setSelectedPollutant] = useState<'pm10' | 'pm2_5' | 'no2' | 'o3'>('pm10');
  const [parkingsData, setParkingsData] = useState<ParkingsResponse | null>(null);
  const [selectedParking, setSelectedParking] = useState<ParkingItem | null>(null);
  const [parkingRadius, setParkingRadius] = useState(2000);
  const [parkingZoneIdx, setParkingZoneIdx] = useState<number>(0);

  const [transit, setTransit] = useState<TransitNetwork | null>(propTransit || null);
  const [selectedLine, setSelectedLine] = useState<TransitLine | null>(null);
  const [animateTransit, setAnimateTransit] = useState(true);
  const [tramTick, setTramTick] = useState(0);

  const [accidentRisk, setAccidentRisk] = useState<AccidentRiskResponse | null>(null);
  const [roadQuality, setRoadQuality] = useState<RoadQualityResponse | null>(null);
  const [accessibility, setAccessibility] = useState<AccessibilityResponse | null>(null);
  const [emergencyRoute, setEmergencyRoute] = useState<EmergencyRouteResponse | null>(null);
  const [origZoneIdx, setOrigZoneIdx] = useState(0);
  const [destZoneIdx, setDestZoneIdx] = useState(5);

  const [expCommune, setExpCommune] = useState('');
  const [expDay, setExpDay] = useState('');
  const [expHourMin, setExpHourMin] = useState(6);
  const [expHourMax, setExpHourMax] = useState(22);
  const [historicalData, setHistoricalData] = useState<HistoricalExplorerResponse | null>(null);
  const [cityComparison, setCityComparison] = useState<CityComparisonResponse | null>(null);
  const [focusZoneIdx, setFocusZoneIdx] = useState<number>(0);

  const loadAllHubData = useCallback(async () => {
    setLoadingInitial(true);
    setLoadError(null);
    try {
      const results = await Promise.allSettled([
        api.getAirQuality(),
        api.getParkings(),
        propTransit ? Promise.resolve(propTransit) : api.getTransitNetwork(),
        api.getAccidentRisk(),
        api.getRoadQuality(),
        api.getAccessibility(),
        api.getCityComparison(),
        api.getHistoricalExplorer({ hourMin: 6, hourMax: 22 })
      ]);

      const [airR, parkR, transitR, accR, rqR, pmrR, compR, histR] = results;
      if (airR.status === 'fulfilled') setAirQuality(airR.value);
      if (parkR.status === 'fulfilled') setParkingsData(parkR.value);
      if (transitR.status === 'fulfilled') setTransit(transitR.value);
      if (accR.status === 'fulfilled') setAccidentRisk(accR.value);
      if (rqR.status === 'fulfilled') setRoadQuality(rqR.value);
      if (pmrR.status === 'fulfilled') setAccessibility(pmrR.value);
      if (compR.status === 'fulfilled') setCityComparison(compR.value);
      if (histR.status === 'fulfilled') setHistoricalData(histR.value);

      if (results.every((r) => r.status === 'rejected')) {
        setLoadError('Impossible de joindre les APIs Smart City. Vérifiez le serveur FastAPI.');
      }
    } finally {
      setLoadingInitial(false);
    }
  }, [propTransit]);

  useEffect(() => {
    loadAllHubData();
  }, [loadAllHubData]);

  useEffect(() => {
    if (propTransit) setTransit(propTransit);
  }, [propTransit]);

  useEffect(() => {
    if (subTab !== 'transit' || !animateTransit || mapMode3D) return;
    const t = setInterval(() => setTramTick((n) => (n + 1) % 100), 900);
    return () => clearInterval(t);
  }, [subTab, animateTransit, mapMode3D]);

  // Map initialization for spatial tabs (2D Hybride Leaflet)
  useEffect(() => {
    if (subTab === 'explorer' || mapMode3D) {
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
      }
      return;
    }
    if (!mapDivRef.current || leafletMapRef.current) return;

    setTileErrorNotice(false);
    const map = L.map(mapDivRef.current, {
      center: CASABLANCA_GEO_CONFIG.center,
      zoom: 12,
      minZoom: 10,
      maxZoom: 18,
      zoomControl: false
    });
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    L.control.scale({ imperial: false, metric: true, position: 'bottomleft' }).addTo(map);

    const p = MAP_PROVIDERS[basemap] || MAP_PROVIDERS.satellite;
    const baseLayer = L.tileLayer(p.url, {
      attribution: p.attribution,
      maxZoom: p.maxZoom,
      subdomains: p.subdomains || 'abc'
    });
    baseLayer.on('tileerror', () => setTileErrorNotice(true));
    baseLayer.addTo(map);
    tileRef.current = baseLayer;

    syncLeafletHybridOverlays(
      L,
      map,
      p,
      { roadsRef, labelsRef },
      showHybridLabels,
      () => setTileErrorNotice(true)
    );

    overlayGroupRef.current = L.layerGroup().addTo(map);
    leafletMapRef.current = map;

    return () => {
      map.remove();
      leafletMapRef.current = null;
    };
  }, [subTab, mapMode3D]);

  // Sync Basemap & Hybrid Labels toggle without recreating the map
  useEffect(() => {
    const map = leafletMapRef.current;
    if (!map || !tileRef.current) return;
    setTileErrorNotice(false);
    const p = MAP_PROVIDERS[basemap] || MAP_PROVIDERS.satellite;
    tileRef.current.setUrl(p.url);
    tileRef.current.options.maxZoom = p.maxZoom;
    syncLeafletHybridOverlays(
      L,
      map,
      p,
      { roadsRef, labelsRef },
      showHybridLabels,
      () => setTileErrorNotice(true)
    );
  }, [basemap, showHybridLabels]);

  // Sync Spatial Overlay Layers cleanly
  useEffect(() => {
    const group = overlayGroupRef.current;
    if (!group || mapMode3D) return;
    group.clearLayers();

    if (subTab === 'air') {
      const val = airQuality?.pollutants?.[selectedPollutant] ?? null;
      const meta = POLLUTANT_META[selectedPollutant];
      const color =
        val === null ? '#64748b' : val > meta.threshold * 1.25 ? '#f43f5e' : val > meta.threshold * 0.6 ? '#f59e0b' : '#10b981';

      CASABLANCA_ZONES.forEach((z) => {
        if (showMonitoringZones) {
          // Rayon explicite 900 m (sans cercles opaques redondants) indiquant la couverture de référence CAMS locale
          L.circle([z.lat, z.lon], {
            radius: 900,
            color,
            fillColor: color,
            fillOpacity: 0.12,
            weight: 1.5,
            dashArray: '5 5'
          })
            .bindPopup(
              `<strong>${z.label}</strong><br/>Indicateur : ${meta.label}<br/>Valeur : <strong>${val ?? 'N/D'} ${meta.unit}</strong><br/>Rayon : 900 m (modèle régional CAMS ~11 km)`
            )
            .addTo(group);
        }

        L.circleMarker([z.lat, z.lon], {
          radius: 6.5,
          color: '#ffffff',
          weight: 2,
          fillColor: color,
          fillOpacity: 0.95
        })
          .bindTooltip(`${z.label} · ${val ?? 'N/D'} ${meta.unit}`, { direction: 'top' })
          .addTo(group);
      });
    }

    if (subTab === 'parking') {
      const z = CASABLANCA_ZONES[parkingZoneIdx] || CASABLANCA_ZONES[0];
      if (showMonitoringZones) {
        L.circle([z.lat, z.lon], {
          radius: parkingRadius,
          color: '#06b6d4',
          fillColor: '#06b6d4',
          fillOpacity: 0.06,
          weight: 1.5,
          dashArray: '4 6'
        })
          .bindTooltip(`Zone de recherche parking : ${z.label} (${parkingRadius} m)`)
          .addTo(group);
      }

      (parkingsData?.parkings || []).forEach((p) => {
        const capKnown = typeof p.capacity === 'number' && p.capacity > 0;
        const fill = capKnown ? '#10b981' : '#38bdf8';
        const m = L.circleMarker([p.lat, p.lon], {
          radius: capKnown ? 7.5 : 5,
          color: '#ffffff',
          weight: 1.2,
          fillColor: fill,
          fillOpacity: 0.9
        }).bindPopup(
          `<strong>${p.name}</strong><br/>Capacité OSM : ${capKnown ? p.capacity + ' places' : 'Non renseignée'}<br/>Occupation temps réel : Non raccordée`
        );
        m.on('click', () => setSelectedParking(p));
        m.addTo(group);
      });
    }

    // Couche Réseau Routier OSM (Autoroutes, Voies rapides, Principales, Secondaires)
    if (transit) {
      const addRoads = (
        ways: TransitNetwork['motorways'],
        enabled: boolean,
        color: string,
        weight: number,
        label: string
      ) => {
        if (!enabled || !ways) return;
        ways.forEach((w) => {
          if (w.coordinates && w.coordinates.length >= 2) {
            L.polyline(w.coordinates, { color, weight, opacity: 0.72, lineCap: 'round' })
              .bindTooltip(`${label} : <strong>${w.name || label}</strong>`, { sticky: true })
              .addTo(group);
          }
        });
      };
      addRoads(transit.motorways, infraLayers.roads.motorways, '#ef4444', 4.2, 'Autoroute');
      addRoads(transit.trunk_roads, infraLayers.roads.trunk, '#f97316', 3.0, 'Voie rapide');
      addRoads(transit.primary_roads, infraLayers.roads.primary, '#eab308', 2.0, 'Route principale');
      addRoads(transit.secondary_roads, infraLayers.roads.secondary, '#38bdf8', 1.4, 'Route secondaire');
    }

    if (subTab === 'transit' && transit) {
      transit.lines.forEach((line) => {
        const key = (line.route_id || line.route_short_name) as TransitLineKey;
        if (!infraLayers.lines[key]) return;
        const isSel = selectedLine?.route_id === line.route_id;
        const color = line.route_color?.startsWith('#') ? line.route_color : `#${line.route_color || '0284c7'}`;
        const dirs = getLineDirections(line);

        dirs.forEach((d) => {
          if (!d.coords || d.coords.length < 2) return;
          const isReturn = d.directionId === 1;
          L.polyline(d.coords, {
            color,
            weight: isSel ? 7 : selectedLine ? 2.5 : 4.5,
            opacity: isSel ? 1 : selectedLine ? 0.35 : 0.9,
            dashArray: isReturn ? '6, 5' : line.mode_type === 'busway' || key.startsWith('BW') ? '10, 4' : undefined
          })
            .bindPopup(
              `<strong>${line.mode_type === 'busway' ? 'Casabusway' : 'Casatramway'} ${line.route_short_name}</strong><br/>${line.route_long_name}<br/>Sens : <b>${d.label}</b> (${d.headsign})`
            )
            .on('click', () => setSelectedLine(line))
            .addTo(group);
        });
      });

      if (infraLayers.stations) {
        (transit.stations || []).slice(0, 154).forEach((st) => {
          const linesStr = st.lines?.length ? st.lines.join(' · ') : 'Casatramway / Busway';
          L.circleMarker([st.stop_lat, st.stop_lon], {
            radius: 4,
            color: '#ffffff',
            fillColor: '#0284c7',
            fillOpacity: 0.95,
            weight: 1.2
          })
            .bindPopup(`<strong>Station ${st.stop_name}</strong><br/>Ligne(s) : <b>${linesStr}</b><br/><span style="font-size:10px;color:#64748b;">Arrêt GTFS officiel</span>`)
            .addTo(group);
        });
      }

      if (infraLayers.vehicles && animateTransit) {
        const simVehicles = computeSimulatedTransitVehicles(transit, infraLayers, tramTick * 1.4);
        simVehicles.forEach((v) => {
          const html = `
            <div style="transform: rotate(${v.bearingDeg.toFixed(0)}deg); width: 22px; height: 22px; display:flex; align-items:center; justify-content:center;">
              <div style="width: 17px; height: 17px; border-radius: ${v.modeType === 'busway' ? '5px' : '999px'}; background: ${v.color}; border: 2px solid #ffffff; box-shadow: 0 2px 6px rgba(0,0,0,0.45); display:flex; align-items:center; justify-content:center;">
                <div style="width:0; height:0; border-left:3.5px solid transparent; border-right:3.5px solid transparent; border-bottom:6px solid #ffffff; margin-top:-1px;"></div>
              </div>
            </div>
          `;
          L.marker([v.lat, v.lon], {
            icon: L.divIcon({ html, className: 'hub-transit-veh', iconSize: [22, 22], iconAnchor: [11, 11] })
          })
            .bindPopup(
              `<strong>${v.modeType === 'busway' ? 'Busway' : 'Tramway'} ${v.routeShortName}</strong><br/>Direction : <b>${v.directionLabel}</b> (${v.headsign})<br/>Station proche : <b>${v.nearestStation}</b><br/><span style="font-size:10px;color:#b45309;font-weight:700;">${v.dataOrigin}</span>`
            )
            .addTo(group);
        });
      }
    }

    if (subTab === 'safety') {
      citizenReports.forEach((r) => {
        L.circleMarker([r.latitude, r.longitude], {
          radius: 8,
          color: '#ffffff',
          fillColor: '#f43f5e',
          fillOpacity: 0.95,
          weight: 1.5
        })
          .bindPopup(`<strong>${r.report_type} (Signalement Citoyen)</strong><br/>${r.road_name || 'Casablanca'}<br/>${r.description || ''}`)
          .addTo(group);
      });
      incidents.forEach((inc) => {
        if (inc.coordinates?.[0]) {
          L.circleMarker(inc.coordinates[0], {
            radius: 7,
            color: '#ffffff',
            fillColor: '#f97316',
            fillOpacity: 0.9,
            weight: 1.5
          })
            .bindPopup(`<strong>Incident</strong><br/>${inc.road_name}: ${inc.description}`)
            .addTo(group);
        }
      });
      (accessibility?.points || []).forEach((pt) => {
        L.circleMarker([pt.lat, pt.lon], {
          radius: 5,
          color: '#ffffff',
          fillColor: '#10b981',
          fillOpacity: 0.85,
          weight: 1
        })
          .bindPopup(`<strong>Point PMR : ${pt.name}</strong><br/>Accessibilité : ${pt.wheelchair}`)
          .addTo(group);
      });
    }

    if (subTab === 'emergency' && emergencyRoute?.routes) {
      emergencyRoute.routes.forEach((r, idx) => {
        if (r.polyline?.length >= 2) {
          L.polyline(r.polyline, {
            color: idx === 0 ? '#f43f5e' : '#38bdf8',
            weight: idx === 0 ? 6 : 3.5,
            opacity: 0.92
          })
            .bindTooltip(
              `Corridor ${idx === 0 ? 'Prioritaire' : 'Alternatif'} · ${r.duration_min} min · ${r.distance_km} km`
            )
            .addTo(group);
        }
      });
    }
  }, [
    subTab,
    mapMode3D,
    airQuality,
    selectedPollutant,
    showMonitoringZones,
    parkingsData,
    parkingRadius,
    parkingZoneIdx,
    transit,
    selectedLine,
    animateTransit,
    tramTick,
    citizenReports,
    incidents,
    accessibility,
    emergencyRoute,
    infraLayers
  ]);

  const flyToZone = (idx: number) => {
    setFocusZoneIdx(idx);
    const z = CASABLANCA_ZONES[idx];
    if (z && leafletMapRef.current) {
      leafletMapRef.current.flyTo([z.lat, z.lon], 14, { duration: 0.9 });
    }
  };

  const resetCasablancaView = () => {
    if (leafletMapRef.current) {
      leafletMapRef.current.flyTo(CASABLANCA_GEO_CONFIG.center, 12, { duration: 0.8 });
    }
  };

  const loadProximityParkings = async (idx: number, rad: number) => {
    setParkingZoneIdx(idx);
    setParkingRadius(rad);
    const z = CASABLANCA_ZONES[idx];
    if (z) {
      const res = await api.getParkings(z.lat, z.lon, rad).catch(() => null);
      if (res) setParkingsData(res);
      if (leafletMapRef.current) {
        leafletMapRef.current.flyTo([z.lat, z.lon], rad <= 1000 ? 14 : 13, { duration: 0.8 });
      }
    }
  };

  const runEmergency = async () => {
    const o = CASABLANCA_ZONES[origZoneIdx];
    const d = CASABLANCA_ZONES[destZoneIdx];
    if (o && d) {
      setEmergencyLoading(true);
      try {
        const res = await api.getEmergencyRoute(o.lat, o.lon, d.lat, d.lon);
        setEmergencyRoute(res);
      } catch {
        setEmergencyRoute(null);
      } finally {
        setEmergencyLoading(false);
      }
    }
  };

  const runHistorical = async () => {
    setExplorerLoading(true);
    try {
      const res = await api.getHistoricalExplorer({
        commune: expCommune || undefined,
        dayOfWeek: expDay || undefined,
        hourMin: expHourMin,
        hourMax: expHourMax
      });
      setHistoricalData(res);
    } catch {
      // keep previous state if transient failure
    } finally {
      setExplorerLoading(false);
    }
  };

  const distanceToZoneMeters = useMemo(() => {
    if (!selectedParking) return null;
    if (selectedParking.distance_m !== undefined) return Math.round(selectedParking.distance_m);
    const z = CASABLANCA_ZONES[parkingZoneIdx] || CASABLANCA_ZONES[0];
    const dLat = ((selectedParking.lat - z.lat) * Math.PI) / 180;
    const dLon = ((selectedParking.lon - z.lon) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((z.lat * Math.PI) / 180) * Math.cos((selectedParking.lat * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
    return Math.round(6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }, [selectedParking, parkingZoneIdx]);

  const activePollutantMeta = POLLUTANT_META[selectedPollutant];

  return (
    <div className="space-y-4 pb-24 md:pb-6">
      {/* Header Unifié Smart City Hub */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/25 bg-white/92 dark:bg-[#070d1c]/90 backdrop-blur-xl px-4 py-3.5 shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-emerald-500 to-cyan-500 text-white shadow">
            <Building2 className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight truncate">
                Smart City Hub — Casablanca
              </h1>
              <DataOriginBadge
                origin={subTab === 'transit' ? 'SIMULATED' : subTab === 'safety' ? 'PREDICTED' : 'REAL'}
                compact
              />
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
              Satellite Hybride ESRI + Rues/Quartiers · Air CAMS · Parkings OSM · GTFS · Risques & Secours
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {subTab !== 'explorer' && (
            <div className="inline-flex rounded-xl border border-slate-200 dark:border-white/15 bg-slate-100/90 dark:bg-slate-900 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setMapMode3D(false)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition-all ${
                  !mapMode3D ? 'bg-white dark:bg-cyan-500 text-slate-900 dark:text-slate-950 shadow-xs' : 'text-slate-500 dark:text-slate-300'
                }`}
              >
                <MapIcon className="h-3 w-3" />
                <span>2D Hybride</span>
              </button>
              <button
                type="button"
                onClick={() => setMapMode3D(true)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition-all ${
                  mapMode3D ? 'bg-white dark:bg-cyan-500 text-slate-900 dark:text-slate-950 shadow-xs' : 'text-slate-500 dark:text-slate-300'
                }`}
              >
                <Box className="h-3 w-3" />
                <span>3D & Rotation</span>
              </button>
            </div>
          )}

          <select
            value={basemap}
            onChange={(e) => setBasemap(e.target.value as UnifiedBasemapId)}
            aria-label="Fond de carte Smart City"
            className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
          >
            <option value="satellite">Satellite Hybride</option>
            <option value="classic">Plan Classique (OSM)</option>
            <option value="dark">Dark Map (ESRI)</option>
            <option value="terrain">Relief Topographique</option>
          </select>
        </div>
      </div>

      {/* Erreur globale éventuelle */}
      {loadError && (
        <div className="rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50/95 dark:bg-rose-950/60 p-3.5 flex items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-200">
          <span className="flex items-center gap-2 font-semibold">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {loadError}
          </span>
          <button
            type="button"
            onClick={loadAllHubData}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 text-white px-3 py-1 font-bold"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Réessayer</span>
          </button>
        </div>
      )}

      {/* Sous-modules Smart City */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {[
          { id: 'air', label: "Qualité de l'Air", Icon: Wind },
          { id: 'parking', label: `Smart Parking (${parkingsData?.count ?? 250})`, Icon: ParkingSquare },
          { id: 'transit', label: 'Transport Public GTFS', Icon: TrainFront },
          { id: 'safety', label: 'Risques & PMR', Icon: ShieldAlert },
          { id: 'emergency', label: 'Corridor Urgence', Icon: Siren },
          { id: 'explorer', label: 'Timeline & Villes', Icon: History }
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id as HubVisualTab)}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-bold transition-all min-h-[40px] ${
              subTab === id
                ? 'bg-emerald-600 dark:bg-cyan-500 text-white dark:text-slate-950 shadow'
                : 'bg-white/90 dark:bg-[#0a1020]/90 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* VIEWPORT CARTE PRINCIPALE + PANNEAU CONTEXTUEL */}
      {subTab !== 'explorer' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Carte Principale Dominant l'écran */}
          <div className="lg:col-span-8 relative rounded-3xl overflow-hidden border border-slate-200 dark:border-cyan-500/25 bg-[#050914] shadow-2xl h-[56dvh] min-h-[340px] sm:h-[520px] lg:h-[610px]">
            {mapMode3D ? (
              <Suspense
                fallback={
                  <div className="h-full w-full flex items-center justify-center bg-[#070d1c] text-cyan-300 text-xs font-mono">
                    Chargement de la scène 3D Casablanca (MapLibre GL)...
                  </div>
                }
              >
                <CasablancaRealMap
                  segments={[]}
                  incidents={incidents}
                  citizenReports={citizenReports}
                  transit={transit}
                  parkings={parkingsData?.parkings || []}
                  roadRisks={accidentRisk?.segments_risk || []}
                  airQualityAqi={airQuality?.european_aqi}
                  mode={subTab === 'parking' ? 'parking' : subTab === 'transit' ? 'public_transport' : 'live_traffic'}
                  basemap={basemap}
                  viewDimension="3d"
                  heightClass="h-full rounded-none"
                />
              </Suspense>
            ) : (
              <div ref={mapDivRef} className="h-full w-full z-10" />
            )}

            {/* Alerte erreur réseau tuiles si hors-ligne */}
            {tileErrorNotice && !mapMode3D && (
              <div className="absolute top-14 left-1/2 -translate-x-1/2 z-30 rounded-xl bg-amber-950/90 border border-amber-500/40 px-3 py-1.5 text-[11px] text-amber-200 shadow-lg flex items-center gap-2">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>Certaines tuiles satellites sont momentanément indisponibles.</span>
              </div>
            )}

            {/* Contrôles Supérieurs Adaptatifs (Desktop + Tiroir Tactile Mobile) */}
            {!mapMode3D && (
              <div className="absolute top-3 left-3 right-3 z-20 flex flex-wrap items-start justify-between gap-2 pointer-events-none">
                {/* Sélecteur Polluant / Transit selon onglet */}
                <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
                  {subTab === 'air' &&
                    (['pm10', 'pm2_5', 'no2', 'o3'] as const).map((pol) => (
                      <button
                        key={pol}
                        type="button"
                        onClick={() => setSelectedPollutant(pol)}
                        className={`rounded-lg px-2.5 py-1.5 text-[11px] font-mono font-bold backdrop-blur-md transition-all ${
                          selectedPollutant === pol
                            ? 'bg-cyan-500 text-slate-950 shadow'
                            : 'bg-[#050914]/85 text-slate-100 border border-white/15 hover:border-cyan-400/50'
                        }`}
                      >
                        {pol.toUpperCase()}: {airQuality?.pollutants?.[pol] ?? '—'}
                      </button>
                    ))}

                  {subTab === 'transit' && (
                    <div className="flex items-center gap-2">
                      <DataOriginBadge origin="SIMULATED" label="Positions estimées GTFS" />
                      <button
                        type="button"
                        onClick={() => setAnimateTransit((a) => !a)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#050914]/90 border border-white/15 px-2.5 py-1.5 text-[11px] font-bold text-white"
                      >
                        {animateTransit ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                        <span>{animateTransit ? 'Pause' : 'Animer'}</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Menu Couches Hybrides & Zones Rapides */}
                <div className="relative pointer-events-auto">
                  <button
                    type="button"
                    onClick={() => setMobileLayersOpen((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-[#050914]/88 backdrop-blur-xl px-3 py-1.5 text-[11px] font-bold text-white shadow-lg"
                  >
                    <Layers className="h-3.5 w-3.5 text-cyan-400" />
                    <span>Couches & Zones</span>
                  </button>

                  {mobileLayersOpen && (
                    <div className="mt-1.5 w-72 max-w-[85vw] max-h-[65dvh] overflow-y-auto rounded-2xl border border-white/15 bg-[#070d1c]/95 backdrop-blur-xl p-3 text-xs text-slate-200 shadow-2xl space-y-2.5 right-0 absolute">
                      <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-cyan-300">
                          Contrôle Cartographique
                        </span>
                        <button
                          type="button"
                          onClick={resetCasablancaView}
                          className="inline-flex items-center gap-1 text-[10px] text-sky-400 hover:text-sky-300 font-bold"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Recentrer
                        </button>
                      </div>

                      <label className="flex items-center justify-between gap-2 cursor-pointer py-0.5">
                        <span>Labels & Rues Hybrides</span>
                        <input
                          type="checkbox"
                          checked={showHybridLabels}
                          onChange={(e) => setShowHybridLabels(e.target.checked)}
                          className="accent-cyan-400 h-4 w-4"
                        />
                      </label>

                      {(subTab === 'air' || subTab === 'parking') && (
                        <label className="flex items-center justify-between gap-2 cursor-pointer py-0.5">
                          <span>Cercles zones ({subTab === 'air' ? '900 m' : `${parkingRadius} m`})</span>
                          <input
                            type="checkbox"
                            checked={showMonitoringZones}
                            onChange={(e) => setShowMonitoringZones(e.target.checked)}
                            className="accent-cyan-400 h-4 w-4"
                          />
                        </label>
                      )}

                      <div className="pt-1 border-t border-white/10">
                        <div className="text-[10px] font-bold text-slate-400 mb-1">Aller vers un quartier :</div>
                        <select
                          value={focusZoneIdx}
                          onChange={(e) => flyToZone(Number(e.target.value))}
                          className="w-full rounded-lg border border-white/15 bg-slate-900 px-2 py-1.5 text-[11px] text-white"
                        >
                          {CASABLANCA_ZONES.map((z, i) => (
                            <option key={z.label} value={i}>
                              {z.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="pt-1.5 border-t border-white/10">
                        <MapLayerManager
                          layers={infraLayers}
                          onChange={setInfraLayers}
                          transit={transit}
                          onFocusLocation={(lat, lon) => leafletMapRef.current?.flyTo([lat, lon], 14.5, { duration: 0.9 })}
                          realGpsAvailable={Boolean(transit?.real_gps_available)}
                          className="w-full border-0 shadow-none p-0 bg-transparent dark:bg-transparent text-slate-200 max-h-none"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Légende Repliable Unifiée (bas gauche, au-dessus de l'échelle) */}
            {!mapMode3D && (
              <div className="absolute bottom-8 left-3 z-20 max-w-[calc(100%-70px)] sm:max-w-xs">
                <button
                  type="button"
                  onClick={() => setShowLegend((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#050914]/88 backdrop-blur-xl px-2.5 py-1.5 text-[10px] font-bold text-slate-100 shadow"
                >
                  <Info className="h-3 w-3 text-cyan-400" />
                  <span>Légende & Signification zones</span>
                  {showLegend ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
                </button>

                {showLegend && (
                  <div className="mt-1.5 rounded-xl border border-white/15 bg-[#050914]/92 backdrop-blur-xl p-2.5 text-[10px] text-slate-200 space-y-1.5 shadow-xl">
                    {subTab === 'air' && (
                      <>
                        <div className="font-bold text-cyan-300">Cercles pointillés (rayon 900 m)</div>
                        <p className="text-slate-300 leading-snug">
                          Périmètres d’observation autour de 6 pôles urbains. Source : modèle atmosphérique régional Open-Meteo / CAMS (~11 km).
                        </p>
                        <div className="flex flex-wrap gap-2 pt-0.5">
                          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-400" /> Bas</span>
                          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-400" /> Modéré</span>
                          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-rose-500" /> Élevé</span>
                        </div>
                      </>
                    )}
                    {subTab === 'parking' && (
                      <>
                        <div className="font-bold text-emerald-300">Parkings OSM & Rayon ({parkingRadius} m)</div>
                        <div className="flex flex-wrap gap-2">
                          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-400" /> Capacité OSM connue</span>
                          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-sky-400" /> Capacité non renseignée</span>
                        </div>
                      </>
                    )}
                    {subTab === 'transit' && (
                      <div className="text-slate-300">
                        Tracé & 154 stations issus du GTFS Casatramway / Casabusway. Mouvement estimé à partir des horaires théoriques.
                      </div>
                    )}
                    {subTab === 'safety' && (
                      <div className="flex flex-wrap gap-2">
                        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-rose-500" /> Citoyens</span>
                        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-orange-400" /> Incidents</span>
                        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-400" /> Points PMR</span>
                      </div>
                    )}
                    {subTab === 'emergency' && (
                      <div className="flex flex-wrap gap-2">
                        <span className="flex items-center gap-1"><span className="h-2 w-3 rounded bg-rose-500" /> Corridor prioritaire</span>
                        <span className="flex items-center gap-1"><span className="h-2 w-3 rounded bg-sky-400" /> Alternative</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Panneau Contextuel Repliable sur Mobile & Aligné sur Desktop */}
          <div className="lg:col-span-4 space-y-3">
            <button
              type="button"
              onClick={() => setMobilePanelExpanded((v) => !v)}
              className="w-full lg:hidden flex items-center justify-between rounded-xl border border-slate-200 dark:border-white/15 bg-white/92 dark:bg-[#070d1c]/90 px-4 py-2.5 text-xs font-bold text-slate-800 dark:text-slate-100 shadow-xs"
            >
              <span>Détails & Indicateurs ({subTab.toUpperCase()})</span>
              {mobilePanelExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>

            <div className={`${mobilePanelExpanded ? 'block' : 'hidden'} lg:block space-y-3`}>
              {subTab === 'air' && (
                <HudPanel
                  title={`Indice AQI Européen : ${airQuality?.european_aqi ?? '—'} EAQI`}
                  subtitle={`${airQuality?.aqi_label || (loadingInitial ? 'Chargement...' : 'Indisponible')} · Horaires 24h`}
                  accent="cyan"
                  rightSlot={
                    <DataOriginBadge origin={airQuality?.source_type === 'UNAVAILABLE' ? 'HISTORICAL' : 'REAL'} compact />
                  }
                >
                  {loadingInitial && !airQuality ? (
                    <div className="h-56 rounded-xl bg-slate-200/60 dark:bg-slate-800/50 animate-pulse" />
                  ) : !airQuality || !airQuality.hourly_24h?.length ? (
                    <div className="py-10 text-center text-xs text-slate-400">Aucune donnée atmosphérique disponible.</div>
                  ) : (
                    <>
                      <div className="grid grid-cols-3 gap-2 mb-3 text-center">
                        <div className="rounded-xl bg-slate-100/90 dark:bg-white/5 p-2">
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">Valeur</div>
                          <div className="text-sm font-black font-mono text-slate-900 dark:text-white">
                            {airQuality.pollutants?.[selectedPollutant] ?? '—'} {activePollutantMeta.unit}
                          </div>
                        </div>
                        <div className="rounded-xl bg-slate-100/90 dark:bg-white/5 p-2">
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">Période</div>
                          <div className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-0.5">24h glissantes</div>
                        </div>
                        <div className="rounded-xl bg-slate-100/90 dark:bg-white/5 p-2">
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">Source</div>
                          <div className="text-xs font-bold text-cyan-600 dark:text-cyan-400 mt-0.5">Open-Meteo CAMS</div>
                        </div>
                      </div>
                      <div className="h-48 sm:h-52 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={airQuality.hourly_24h}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                            <XAxis dataKey="time" tick={{ fontSize: 10 }} minTickGap={16} />
                            <YAxis tick={{ fontSize: 10 }} width={32} />
                            <Tooltip />
                            <Area
                              type="monotone"
                              dataKey={selectedPollutant}
                              name={`${activePollutantMeta.label} (${activePollutantMeta.unit})`}
                              stroke="#06b6d4"
                              fill="#06b6d4"
                              fillOpacity={0.22}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                      <p className="mt-2 text-[10px] text-slate-500 dark:text-slate-400">{airQuality.disclaimer}</p>
                    </>
                  )}
                </HudPanel>
              )}

              {subTab === 'parking' && (
                <HudPanel
                  title={selectedParking ? selectedParking.name : 'Smart Parking Casablanca'}
                  subtitle={`${parkingsData?.count ?? 0} parkings · OpenStreetMap Overpass`}
                  accent="emerald"
                  rightSlot={<DataOriginBadge origin="REAL" compact />}
                >
                  <div className="space-y-3 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        value={parkingZoneIdx}
                        onChange={(e) => loadProximityParkings(Number(e.target.value), parkingRadius)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-xs"
                      >
                        {CASABLANCA_ZONES.map((z, i) => (
                          <option key={z.label} value={i}>
                            {z.label}
                          </option>
                        ))}
                      </select>
                      <select
                        value={parkingRadius}
                        onChange={(e) => loadProximityParkings(parkingZoneIdx, Number(e.target.value))}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-xs"
                      >
                        <option value={1000}>Rayon : 1 000 m</option>
                        <option value={2000}>Rayon : 2 000 m</option>
                        <option value={4000}>Rayon : 4 000 m</option>
                      </select>
                    </div>

                    {loadingInitial && !parkingsData ? (
                      <div className="h-24 rounded-xl bg-slate-200/60 dark:bg-slate-800/50 animate-pulse" />
                    ) : !parkingsData?.parkings?.length ? (
                      <div className="py-6 text-center text-slate-400">Aucun parking OSM trouvé dans ce rayon.</div>
                    ) : selectedParking ? (
                      <div className="rounded-xl bg-slate-100/90 dark:bg-white/5 p-3 space-y-1.5">
                        <div className="font-bold text-slate-900 dark:text-white">{selectedParking.name}</div>
                        <div className="grid grid-cols-2 gap-2 text-[11px]">
                          <div>Capacité OSM : <strong>{selectedParking.capacity ?? 'Inconnue'} places</strong></div>
                          <div>Distance : <strong>{distanceToZoneMeters} m</strong></div>
                          <div>Source : <strong>OSM PBF / Overpass</strong></div>
                          <div>Live : <strong className="text-amber-500">Sans capteur</strong></div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Sélectionnez un point sur la carte pour afficher la capacité (places), la distance (m) et la source OSM.
                      </p>
                    )}
                  </div>
                </HudPanel>
              )}

              {subTab === 'transit' && (
                <HudPanel
                  title="Réseau Casatramway & Busway"
                  subtitle={`${transit?.lines_count ?? 0} lignes · ${transit?.total_stations ?? 0} stations · GTFS Statique`}
                  accent="purple"
                  rightSlot={<DataOriginBadge origin="SIMULATED" compact />}
                >
                  {loadingInitial && !transit ? (
                    <div className="h-44 rounded-xl bg-slate-200/60 dark:bg-slate-800/50 animate-pulse" />
                  ) : !transit?.lines?.length ? (
                    <div className="py-8 text-center text-xs text-slate-400">Aucune ligne GTFS chargée.</div>
                  ) : (
                    <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                      {transit.lines.map((line) => (
                        <button
                          key={line.route_id}
                          type="button"
                          onClick={() => setSelectedLine(selectedLine?.route_id === line.route_id ? null : line)}
                          className={`w-full flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-bold transition-all ${
                            selectedLine?.route_id === line.route_id
                              ? 'border-cyan-400 bg-cyan-500/15 text-slate-900 dark:text-white'
                              : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <span className="flex items-center gap-2 shrink-0">
                            <span className="h-3 w-3 rounded-full" style={{ backgroundColor: line.route_color }} />
                            <span>{line.route_short_name}</span>
                          </span>
                          <span className="text-[10px] font-normal truncate max-w-[165px] text-slate-500 dark:text-slate-400">
                            {line.route_long_name}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </HudPanel>
              )}

              {subTab === 'safety' && (
                <HudPanel
                  title="Risques Routiers & Accessibilité PMR"
                  subtitle={`${accidentRisk?.evaluated_segments ?? 0} axes · ${accessibility?.total_documented_points ?? 0} pts PMR · Source OSM/ML`}
                  accent="rose"
                  rightSlot={<DataOriginBadge origin="PREDICTED" compact />}
                >
                  {loadingInitial && !accidentRisk ? (
                    <div className="h-48 rounded-xl bg-slate-200/60 dark:bg-slate-800/50 animate-pulse" />
                  ) : !(accidentRisk?.segments_risk?.length) ? (
                    <div className="py-8 text-center text-xs text-slate-400">Aucun segment évalué disponible.</div>
                  ) : (
                    <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                      {accidentRisk.segments_risk.slice(0, 8).map((r, i) => (
                        <div key={i} className="rounded-xl border border-slate-200 dark:border-slate-800 p-2.5 text-xs">
                          <div className="flex justify-between font-bold gap-2">
                            <span className="truncate">{r.road_name}</span>
                            <span className={r.risk_index >= 55 ? 'text-rose-500 shrink-0' : 'text-amber-500 shrink-0'}>
                              {r.risk_index}/100
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {r.contributing_factors?.join(' · ')}
                          </div>
                        </div>
                      ))}
                      {roadQuality && (
                        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-2.5 text-[11px] flex items-center justify-between">
                          <span className="flex items-center gap-1.5 font-bold text-emerald-600 dark:text-emerald-400">
                            <Accessibility className="h-3.5 w-3.5" />
                            Défauts voirie actifs
                          </span>
                          <span className="font-mono font-bold">{roadQuality.total_road_defects}</span>
                        </div>
                      )}
                    </div>
                  )}
                </HudPanel>
              )}

              {subTab === 'emergency' && (
                <HudPanel
                  title="Corridor Prioritaire Secours"
                  subtitle="Aide à la décision · Source OSRM + restrictions"
                  accent="rose"
                >
                  <div className="space-y-3 text-xs">
                    <select
                      value={origZoneIdx}
                      onChange={(e) => setOrigZoneIdx(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2"
                    >
                      {CASABLANCA_ZONES.map((z, i) => (
                        <option key={z.label} value={i}>
                          Départ : {z.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={destZoneIdx}
                      onChange={(e) => setDestZoneIdx(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2"
                    >
                      {CASABLANCA_ZONES.map((z, i) => (
                        <option key={z.label} value={i}>
                          Destination : {z.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={emergencyLoading}
                      onClick={runEmergency}
                      className="w-full rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white py-2.5 font-bold shadow"
                    >
                      {emergencyLoading ? 'Calcul OSRM en cours...' : 'Calculer Corridor Prioritaire'}
                    </button>
                    {emergencyRoute?.routes?.[0] ? (
                      <div className="rounded-xl bg-slate-100 dark:bg-white/5 p-3 font-mono text-[11px] space-y-1">
                        <div>Durée estimée : <strong>{emergencyRoute.routes[0].duration_min} min</strong></div>
                        <div>Distance : <strong>{emergencyRoute.routes[0].distance_km} km</strong></div>
                        <div className="text-[10px] text-slate-500 font-sans">Source : OSRM / Aide décisionnelle uniquement</div>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-400">
                        Sélectionnez deux pôles de Casablanca puis lancez le calcul d’itinéraire prioritaire.
                      </p>
                    )}
                  </div>
                </HudPanel>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* HISTORICAL TIMELINE EXPLORER & MULTI-CITY COMPARISON */
        <div className="space-y-4">
          <HudPanel
            title="Explorateur Historique Waze (73 920 Profils)"
            subtitle={historicalData?.limitation || 'Profils horaires agrégés par commune · Source Parquet HDFS'}
            accent="cyan"
            rightSlot={<DataOriginBadge origin="HISTORICAL" compact />}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 mb-4 text-xs">
              <select
                value={expCommune}
                onChange={(e) => setExpCommune(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2"
              >
                {COMMUNES_LIST.map((c) => (
                  <option key={c || 'ALL'} value={c}>
                    {c || 'Toutes communes (22)'}
                  </option>
                ))}
              </select>
              <select
                value={expDay}
                onChange={(e) => setExpDay(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2"
              >
                {['', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'].map((d) => (
                  <option key={d || 'ALL_DAYS'} value={d}>
                    {d || 'Tous les jours'}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={0}
                max={23}
                value={expHourMin}
                onChange={(e) => setExpHourMin(Number(e.target.value))}
                aria-label="Heure début"
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2"
              />
              <input
                type="number"
                min={0}
                max={23}
                value={expHourMax}
                onChange={(e) => setExpHourMax(Number(e.target.value))}
                aria-label="Heure fin"
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2"
              />
              <button
                type="button"
                disabled={explorerLoading}
                onClick={runHistorical}
                className="rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-60 text-white font-bold px-3 py-2"
              >
                {explorerLoading ? 'Chargement...' : 'Mettre à jour'}
              </button>
            </div>

            {loadingInitial && !historicalData ? (
              <div className="h-64 rounded-xl bg-slate-200/60 dark:bg-slate-800/50 animate-pulse" />
            ) : !historicalData?.hourly_summary?.length ? (
              <div className="py-10 text-center text-xs text-slate-400">Aucune série horaire trouvée pour ce filtre.</div>
            ) : (
              <div className="h-60 sm:h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={historicalData.hourly_summary}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                    <XAxis dataKey="hour" tickFormatter={(v) => `${v}h`} tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} width={34} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="avg_speed_kmh" name="Vitesse Moyenne (km/h)" fill="#06b6d4" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="avg_travel_time_min" name="Temps Parcours (min)" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </HudPanel>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {(cityComparison?.cities || []).map((c) => (
              <HudPanel
                key={c.city}
                title={c.city}
                accent={c.status === 'DATA_VERIFIED' ? 'emerald' : 'blue'}
                rightSlot={<DataOriginBadge origin={c.status === 'DATA_VERIFIED' ? 'REAL' : 'HISTORICAL'} label={c.status} compact />}
              >
                {c.status === 'DATA_VERIFIED' ? (
                  <div className="text-xs space-y-1 font-mono">
                    <div>Vitesse : <strong>{c.avg_speed_kmh} km/h</strong></div>
                    <div>TTI moy : <strong>{c.avg_tti}×</strong></div>
                    <div>Transit : <strong>{c.transit_lines} lignes / {c.transit_stations} arrêts</strong></div>
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    <span>{c.note}</span>
                  </div>
                )}
              </HudPanel>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
