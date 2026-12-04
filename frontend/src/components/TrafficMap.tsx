import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { TrafficSegment, IncidentItem, TransitNetwork, LocationSuggestion, CitizenReportItem, TrafficAnomalyItem } from '../types';
import { useTheme } from '../context/ThemeContext';
import { useGeolocation } from '../context/GeolocationContext';
import { api } from '../services/api';
import { 
  MAP_PROVIDERS, 
  CASABLANCA_GEO_CONFIG,
  GLOBAL_GEO_CONFIG,
  syncLeafletHybridOverlays
} from '../config/mapConfig';
import {
  computeSimulatedTransitVehicles,
  DEFAULT_INFRA_LAYERS,
  getLineDirections,
  type MapInfraLayersState,
  type TransitLineKey
} from '../config/transportLayers';
import { MapLayerManager } from './MapLayerManager';
import { 
  Layers, 
  Maximize2, 
  Minimize2,
  Navigation,
  Crosshair,
  Compass,
  X,
  Search,
  Moon,
  Satellite,
  Map as MapIcon,
  Mountain,
  TrainFront,
  Route as RouteIcon
} from 'lucide-react';

export interface RoutePointMarker {
  lat: number;
  lon: number;
  label?: string;
  address?: string;
}

export interface WaypointMarker extends RoutePointMarker {
  id: string;
}

interface TrafficMapProps {
  segments: TrafficSegment[];
  incidents: IncidentItem[];
  transit: TransitNetwork | null;
  selectedSegment?: TrafficSegment | null;
  onSelectSegment?: (seg: TrafficSegment | null) => void;
  heightClass?: string;
  showDetailsPanel?: boolean;
  showGlobalSearch?: boolean;
  activeRoutePolyline?: [number, number][];
  routeAlternatives?: { polyline: [number, number][]; color?: string; summary?: string }[];
  mapPickMode?: 'origin' | 'destination' | 'waypoint' | null;
  onMapClickPick?: (lat: number, lon: number) => void;
  onCancelPickMode?: () => void;
  originPoint?: RoutePointMarker | null;
  destinationPoint?: RoutePointMarker | null;
  waypointPoints?: WaypointMarker[];
  onMarkerDragEnd?: (type: 'origin' | 'destination' | 'waypoint', lat: number, lon: number, waypointId?: string) => void;
  citizenReports?: CitizenReportItem[];
  onVoteReport?: (reportId: string, voteType: 'CONFIRM' | 'RESOLVE') => void;
  anomalies?: TrafficAnomalyItem[];
}

export const TrafficMap: React.FC<TrafficMapProps> = ({
  segments,
  incidents,
  transit,
  selectedSegment: externalSelected,
  onSelectSegment,
  heightClass = "h-[650px]",
  showDetailsPanel = true,
  showGlobalSearch = true,
  activeRoutePolyline,
  routeAlternatives,
  mapPickMode = null,
  onMapClickPick,
  onCancelPickMode,
  originPoint = null,
  destinationPoint = null,
  waypointPoints = [],
  onMarkerDragEnd,
  citizenReports = [],
  onVoteReport,
  anomalies = []
}) => {
  const { theme } = useTheme();
  const { location, isLoading: isLocating, requestLocation } = useGeolocation();

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const roadsOverlayLayerRef = useRef<L.TileLayer | null>(null);
  const labelsOverlayLayerRef = useRef<L.TileLayer | null>(null);
  const layersRef = useRef<{
    roadBaseGroup: L.LayerGroup;
    motorwayGroup: L.LayerGroup;
    flowGroup: L.LayerGroup;
    incidentGroup: L.LayerGroup;
    transitGroup: L.LayerGroup;
    transitVehiclesGroup: L.LayerGroup;
    railGroup: L.LayerGroup;
    userLocationGroup: L.LayerGroup;
    routeGroup: L.LayerGroup;
    pointsGroup: L.LayerGroup;
    citizenReportsGroup: L.LayerGroup;
    anomalyGroup: L.LayerGroup;
  } | null>(null);

  const [activeProviderId, setActiveProviderId] = useState<'standard' | 'dark' | 'satellite' | 'terrain' | 'streets'>(
    theme === 'dark' ? 'dark' : 'standard'
  );
  const [showRoadBase, setShowRoadBase] = useState(true);
  const [showMotorways, setShowMotorways] = useState(true);
  const [showFlow, setShowFlow] = useState(true);
  const [showIncidents, setShowIncidents] = useState(true);
  const [showStations, setShowStations] = useState(true);
  const [showRail, setShowRail] = useState(true);
  const [layerOpacity, setLayerOpacity] = useState(0.9);
  const [internalSelected, setInternalSelected] = useState<TrafficSegment | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControlPanel, setShowControlPanel] = useState(false);
  const [infraLayers, setInfraLayers] = useState<MapInfraLayersState>(DEFAULT_INFRA_LAYERS);

  // État dynamique du viewport (Casablanca vs Exploration Mondiale)
  const [isInCasablancaView, setIsInCasablancaView] = useState(true);
  const [mapZoom, setMapZoom] = useState<number>(GLOBAL_GEO_CONFIG.defaultZoom);

  // Recherche géographique globale directement sur la carte
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<LocationSuggestion[]>([]);
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);

  const activeSegment = externalSelected !== undefined ? externalSelected : internalSelected;

  const handleSelect = (seg: TrafficSegment | null) => {
    setInternalSelected(seg);
    if (onSelectSegment) onSelectSegment(seg);
  };

  const handleRecenterCasablanca = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.flyTo(CASABLANCA_GEO_CONFIG.center, CASABLANCA_GEO_CONFIG.defaultZoom, { duration: 1.0 });
    }
  };

  const handleRecenterUser = async () => {
    let targetLoc = location;
    if (!targetLoc) {
      targetLoc = await requestLocation();
    }
    if (targetLoc && mapInstanceRef.current) {
      mapInstanceRef.current.flyTo([targetLoc.lat, targetLoc.lon], 15, { duration: 1.0 });
    }
  };

  // Recherche globale sur carte avec debounce
  useEffect(() => {
    if (!searchQuery || searchQuery.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      const results = await api.searchLocations(searchQuery, 5);
      setSearchResults(results);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleSelectSearchLocation = (loc: LocationSuggestion) => {
    setShowSearchDropdown(false);
    setSearchQuery(loc.display_name);
    if (mapInstanceRef.current) {
      mapInstanceRef.current.flyTo([loc.lat, loc.lon], 14, { duration: 1.1 });
      L.popup()
        .setLatLng([loc.lat, loc.lon])
        .setContent(`
          <div style="font-family: inherit; font-size: 12px; padding: 2px;">
            <strong style="color: #0284c7;">${loc.name}</strong>
            <div style="color: #64748b; font-size: 11px; margin-top: 2px;">${loc.display_name}</div>
            <div style="color: #94a3b8; font-size: 10px; margin-top: 4px;">${loc.lat.toFixed(4)}, ${loc.lon.toFixed(4)}</div>
          </div>
        `)
        .openOn(mapInstanceRef.current);
    }
  };

  // Synchronisation thème clair/sombre si l'utilisateur n'est pas en satellite/streets
  useEffect(() => {
    if (theme === 'dark' && activeProviderId === 'standard') {
      setActiveProviderId('dark');
    } else if (theme === 'light' && activeProviderId === 'dark') {
      setActiveProviderId('standard');
    }
  }, [theme]);

  // Initialisation de la carte Leaflet mondiale
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: GLOBAL_GEO_CONFIG.center,
      zoom: GLOBAL_GEO_CONFIG.defaultZoom,
      minZoom: GLOBAL_GEO_CONFIG.minZoom,
      maxZoom: GLOBAL_GEO_CONFIG.maxZoom,
      worldCopyJump: true,
      zoomControl: false,
      attributionControl: true
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);
    L.control.scale({ imperial: false, metric: true, position: 'bottomleft' }).addTo(map);

    const provider = MAP_PROVIDERS[activeProviderId] || MAP_PROVIDERS.standard;
    const tileLayer = L.tileLayer(provider.url, {
      attribution: provider.attribution,
      maxZoom: provider.maxZoom,
      subdomains: provider.subdomains || 'abc'
    }).addTo(map);

    tileLayerRef.current = tileLayer;

    syncLeafletHybridOverlays(L, map, provider, {
      roadsRef: roadsOverlayLayerRef,
      labelsRef: labelsOverlayLayerRef
    });

    const motorwayGroup = L.layerGroup().addTo(map);
    const roadBaseGroup = L.layerGroup().addTo(map);
    const flowGroup = L.layerGroup().addTo(map);
    const railGroup = L.layerGroup().addTo(map);
    const transitGroup = L.layerGroup().addTo(map);
    const transitVehiclesGroup = L.layerGroup().addTo(map);
    const incidentGroup = L.layerGroup().addTo(map);
    const routeGroup = L.layerGroup().addTo(map);
    const userLocationGroup = L.layerGroup().addTo(map);
    const pointsGroup = L.layerGroup().addTo(map);
    const citizenReportsGroup = L.layerGroup().addTo(map);
    const anomalyGroup = L.layerGroup().addTo(map);

    layersRef.current = {
      roadBaseGroup,
      motorwayGroup,
      flowGroup,
      incidentGroup,
      transitGroup,
      transitVehiclesGroup,
      railGroup,
      userLocationGroup,
      routeGroup,
      pointsGroup,
      citizenReportsGroup,
      anomalyGroup
    };

    map.on('moveend zoomend', () => {
      const c = map.getCenter();
      setMapZoom(map.getZoom());
      const inside =
        c.lat >= CASABLANCA_GEO_CONFIG.bounds[0][0] &&
        c.lat <= CASABLANCA_GEO_CONFIG.bounds[1][0] &&
        c.lng >= CASABLANCA_GEO_CONFIG.bounds[0][1] &&
        c.lng <= CASABLANCA_GEO_CONFIG.bounds[1][1];
      setIsInCasablancaView(inside);
    });

    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Gestion du mode sélection sur la carte ("Cliquer sur la carte")
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const container = map.getContainer();
    container.style.cursor = mapPickMode ? 'crosshair' : '';

    const handleClick = (e: L.LeafletMouseEvent) => {
      if (mapPickMode && onMapClickPick) {
        onMapClickPick(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
      }
    };

    map.on('click', handleClick);
    return () => {
      map.off('click', handleClick);
      container.style.cursor = '';
    };
  }, [mapPickMode, onMapClickPick]);

  // Bascule tuiles + couche labels hybride en mode Satellite
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !tileLayerRef.current) return;
    const provider = MAP_PROVIDERS[activeProviderId] || MAP_PROVIDERS.standard;
    tileLayerRef.current.setUrl(provider.url);
    tileLayerRef.current.options.maxZoom = provider.maxZoom;

    syncLeafletHybridOverlays(L, map, provider, {
      roadsRef: roadsOverlayLayerRef,
      labelsRef: labelsOverlayLayerRef
    });
  }, [activeProviderId]);

  // Couche Hiérarchie Routière OSM (Autoroutes, Voies rapides, Principales, Secondaires)
  useEffect(() => {
    if (!layersRef.current || !transit) return;
    const { motorwayGroup } = layersRef.current;
    motorwayGroup.clearLayers();
    if (!showMotorways) return;

    const addRoadCat = (
      ways: TransitNetwork['motorways'],
      enabled: boolean,
      color: string,
      weight: number,
      catLabel: string
    ) => {
      if (!enabled || !ways) return;
      ways.forEach((mw) => {
        if (mw.coordinates && mw.coordinates.length >= 2) {
          const line = L.polyline(mw.coordinates, {
            color,
            weight: mapZoom >= 13 ? weight + 0.8 : weight,
            opacity: Math.max(0.4, layerOpacity * 0.78),
            lineCap: 'round',
            lineJoin: 'round'
          });
          line.bindTooltip(`${catLabel} OSM : <strong>${mw.name || catLabel}</strong>`, { sticky: true });
          motorwayGroup.addLayer(line);
        }
      });
    };

    addRoadCat(transit.motorways, infraLayers.roads.motorways, '#ef4444', 4.2, 'Autoroute');
    addRoadCat(transit.trunk_roads, infraLayers.roads.trunk, '#f97316', 3.0, 'Voie rapide');
    addRoadCat(transit.primary_roads, infraLayers.roads.primary, '#eab308', 2.0, 'Route principale');
    addRoadCat(transit.secondary_roads, infraLayers.roads.secondary, '#38bdf8', 1.4, 'Route secondaire');
  }, [transit, showMotorways, mapZoom, layerOpacity, infraLayers]);

  // Couche Réseau Artériel Base
  useEffect(() => {
    if (!layersRef.current) return;
    const { roadBaseGroup } = layersRef.current;
    roadBaseGroup.clearLayers();
    if (!showRoadBase) return;

    segments.forEach((seg) => {
      const basePolyline = L.polyline(seg.coordinates, {
        color: activeProviderId === 'dark' ? '#334155' : '#94a3b8',
        weight: 8,
        opacity: Math.max(0.2, layerOpacity * 0.5),
        lineCap: 'round',
        lineJoin: 'round'
      });
      roadBaseGroup.addLayer(basePolyline);
    });
  }, [segments, showRoadBase, activeProviderId, layerOpacity]);

  // Couche Flux de Circulation
  useEffect(() => {
    if (!layersRef.current) return;
    const { flowGroup } = layersRef.current;
    flowGroup.clearLayers();
    if (!showFlow) return;

    const getColor = (level: string) => {
      switch (level) {
        case 'FLUID': return '#10b981';
        case 'MODERATE': return '#f59e0b';
        case 'HEAVY': return '#f97316';
        case 'CRITICAL': return '#dc2626';
        default: return '#0284c7';
      }
    };

    segments.forEach((seg) => {
      const isSelected = activeSegment?.segment_id === seg.segment_id;
      const polyline = L.polyline(seg.coordinates, {
        color: getColor(seg.congestion_level),
        weight: isSelected ? 8 : 5,
        opacity: isSelected ? 1.0 : layerOpacity,
        lineCap: 'round',
        lineJoin: 'round'
      });

      polyline.bindTooltip(`
        <div style="font-family: inherit; font-size: 12px; color: #0f172a; background: #ffffff; padding: 8px 12px; border-radius: 8px; border: 1px solid #cbd5e1; box-shadow: 0 4px 15px rgba(0,0,0,0.15);">
          <div style="font-weight: 800; color: #0284c7; font-size: 13px;">${seg.road_name}</div>
          <div style="margin-top: 3px;">Vitesse : <strong>${seg.current_speed_kmh} km/h</strong> (Libre: ${seg.free_flow_speed_kmh} km/h)</div>
          <div style="margin-top: 3px; display: flex; align-items: center; gap: 6px;">
            État : <span style="font-weight: 800; color: ${getColor(seg.congestion_level)};">${seg.congestion_level}</span>
            <span style="color: #64748b;">(TTI: ${(seg.free_flow_speed_kmh / Math.max(1, seg.current_speed_kmh)).toFixed(2)}x)</span>
          </div>
          <div style="margin-top: 3px; font-size: 10px; color: #64748b;">Source : ${seg.source_type} (${seg.coordinates.length} points OSM)</div>
        </div>
      `, { sticky: true, opacity: 0.98 });

      polyline.on('click', (e: L.LeafletMouseEvent) => {
        if (mapPickMode && onMapClickPick) {
          onMapClickPick(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
          return;
        }
        handleSelect(seg);
      });
      flowGroup.addLayer(polyline);
    });
  }, [segments, showFlow, activeSegment, layerOpacity]);

  // Couche Incidents & Chantiers
  useEffect(() => {
    if (!layersRef.current) return;
    const { incidentGroup } = layersRef.current;
    incidentGroup.clearLayers();
    if (!showIncidents) return;

    incidents.forEach((inc) => {
      if (inc.coordinates && inc.coordinates.length > 0) {
        const [lat, lon] = inc.coordinates[0];
        const customIcon = L.divIcon({
          html: `
            <div style="position: relative; width: 30px; height: 30px; display: flex; align-items: center; justify-content: center;">
              <div style="position: absolute; width: 26px; height: 26px; background: rgba(239, 68, 68, 0.35); border-radius: 50%; animation: ping 1.8s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>
              <div style="position: relative; width: 20px; height: 20px; background: #ef4444; border: 2px solid #ffffff; border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 0 12px rgba(239,68,68,0.85);">
                <span style="color: white; font-size: 11px; font-weight: 800;">!</span>
              </div>
            </div>
          `,
          className: 'custom-incident-pin',
          iconSize: [30, 30],
          iconAnchor: [15, 15]
        });

        const marker = L.marker([lat, lon], { icon: customIcon });
        marker.bindPopup(`
          <div style="font-family: inherit; font-size: 12px; color: #0f172a; padding: 4px; min-width: 220px;">
            <div style="display: flex; align-items: center; gap: 6px; margin-bottom: 6px;">
              <span style="background: #ef4444; color: white; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 800;">${inc.source_type}</span>
              <strong style="font-size: 13px;">${inc.road_name}</strong>
            </div>
            <p style="margin: 4px 0 8px 0; color: #475569; line-height: 1.4;">${inc.description}</p>
            <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 6px; padding: 6px 8px; font-size: 11px; color: #b91c1c; font-weight: 700;">
              Retard estimé : +${Math.round(inc.delay_seconds / 60)} minutes
            </div>
          </div>
        `);
        incidentGroup.addLayer(marker);
      }
    });
  }, [incidents, showIncidents]);

  // Couche Trains & Voies Ferrées ONCF (OSM PBF)
  useEffect(() => {
    if (!layersRef.current || !transit) return;
    const { railGroup } = layersRef.current;
    railGroup.clearLayers();
    if (!showRail) return;

    transit.railways?.forEach((rw) => {
      if (rw.coordinates && rw.coordinates.length >= 2) {
        const line = L.polyline(rw.coordinates, {
          color: '#a855f7',
          weight: 2.5,
          opacity: Math.max(0.3, layerOpacity * 0.7),
          dashArray: '6, 6'
        });
        if (rw.name) {
          line.bindTooltip(`Voie ferrée : <strong>${rw.name}</strong>`, { sticky: true });
        }
        railGroup.addLayer(line);
      }
    });

    transit.train_stations?.forEach((st) => {
      const icon = L.divIcon({
        html: `<div style="width: 16px; height: 16px; background: #7c3aed; border: 2px solid #ffffff; border-radius: 4px; display:flex; align-items:center; justify-content:center; color:white; font-size:9px; font-weight:900; box-shadow: 0 2px 6px rgba(124,58,237,0.6);">T</div>`,
        className: 'oncf-station-pin',
        iconSize: [16, 16],
        iconAnchor: [8, 8]
      });
      const marker = L.marker([st.lat, st.lon], { icon });
      marker.bindTooltip(`Gare ONCF : <strong>${st.name}</strong>`, { sticky: true });
      railGroup.addLayer(marker);
    });
  }, [transit, showRail, layerOpacity]);

  // Couche Casatramway & Casabusway (GTFS Officiel : 6 lignes Aller/Retour & 154 stations)
  useEffect(() => {
    if (!layersRef.current || !transit) return;
    const { transitGroup } = layersRef.current;
    transitGroup.clearLayers();
    if (!showStations) return;

    transit.lines?.forEach((line) => {
      const key = (line.route_id || line.route_short_name) as TransitLineKey;
      if (!infraLayers.lines[key]) return;
      const color = line.route_color ? (line.route_color.startsWith('#') ? line.route_color : `#${line.route_color}`) : '#0284c7';
      const dirs = getLineDirections(line);
      const headwayTxt = line.headway_info
        ? `<div style="font-size:10px; color:#475569;">Fréquence GTFS planifiée : ${line.headway_info.min_headway_min}–${line.headway_info.max_headway_min} min</div>`
        : '';

      dirs.forEach((dir) => {
        if (dir.coords && dir.coords.length > 1) {
          const isReturn = dir.directionId === 1;
          const linePoly = L.polyline(dir.coords, {
            color,
            weight: line.mode_type === 'busway' ? 3.5 : 4.2,
            opacity: layerOpacity * 0.92,
            dashArray: isReturn ? '6, 5' : line.mode_type === 'busway' || key.startsWith('BW') ? '10, 4' : undefined,
            lineCap: 'round',
            lineJoin: 'round'
          });
          linePoly.bindPopup(`
            <div style="font-size: 11px; color: #0f172a;">
              <div><strong style="color:${color};">${line.mode_type === 'busway' ? 'Casabusway' : 'Casatramway'} ${line.route_short_name}</strong> : ${line.route_long_name}</div>
              <div>Sens : <strong>${dir.label}</strong> (${dir.headsign})</div>
              ${headwayTxt}
            </div>
          `);
          transitGroup.addLayer(linePoly);
        }
      });
    });

    if (infraLayers.stations && mapZoom >= 11) {
      transit.stations.forEach((st) => {
        const stationIcon = L.divIcon({
          html: `<div style="width: 9px; height: 9px; background: #0284c7; border: 1.5px solid #ffffff; border-radius: 50%; box-shadow: 0 0 6px rgba(2,132,199,0.7);"></div>`,
          className: 'custom-station-pin',
          iconSize: [9, 9],
          iconAnchor: [4.5, 4.5]
        });
        const linesStr = st.lines?.length ? st.lines.join(' · ') : 'Réseau Casa Transport';
        const marker = L.marker([st.stop_lat, st.stop_lon], { icon: stationIcon });
        marker.bindPopup(`<strong>Station ${st.stop_name}</strong><br/>Ligne(s) : <b>${linesStr}</b><br/><span style="font-size:10px;color:#64748b;">Arrêt GTFS officiel</span>`);
        transitGroup.addLayer(marker);
      });
    }
  }, [transit, showStations, mapZoom, layerOpacity, infraLayers]);

  // Véhicules Tramway (T1-T4) & Busway (BW1-BW2) animés & orientés (SIMULÉ GTFS si pas de GPS live)
  useEffect(() => {
    if (!layersRef.current || !transit) return;
    const { transitVehiclesGroup } = layersRef.current;

    const renderVehicles = (sec: number) => {
      transitVehiclesGroup.clearLayers();
      if (!showStations || !infraLayers.vehicles) return;

      const vehicles = computeSimulatedTransitVehicles(transit, infraLayers, sec);
      vehicles.forEach((v) => {
        const iconHtml = `
          <div style="transform: rotate(${v.bearingDeg.toFixed(0)}deg); width: 24px; height: 24px; display:flex; align-items:center; justify-content:center;">
            <div style="width: 18px; height: 18px; border-radius: ${v.modeType === 'busway' ? '5px' : '999px'}; background: ${v.color}; border: 2px solid #ffffff; box-shadow: 0 2px 6px rgba(0,0,0,0.45); display:flex; align-items:center; justify-content:center;">
              <div style="width:0; height:0; border-left:4px solid transparent; border-right:4px solid transparent; border-bottom:7px solid #ffffff; margin-top:-2px;"></div>
            </div>
          </div>
        `;
        const marker = L.marker([v.lat, v.lon], {
          icon: L.divIcon({
            html: iconHtml,
            className: 'transit-vehicle-pin',
            iconSize: [24, 24],
            iconAnchor: [12, 12]
          })
        });
        marker.bindPopup(`
          <div style="font-size:11px; color:#0f172a; min-width:190px;">
            <span style="display:inline-block;padding:1px 6px;border-radius:4px;font-weight:800;color:#fff;background:${v.color};">${v.routeShortName}</span>
            <strong style="margin-left:4px;">${v.modeType === 'busway' ? 'Casabusway' : 'Casatramway'}</strong><br/>
            <div style="margin-top:3px;">Direction : <b>${v.directionLabel}</b> (${v.headsign})</div>
            <div>Station proche : <b>${v.nearestStation}</b></div>
            <div>Fréquence : ${v.headwayMin} min</div>
            <div style="margin-top:4px;font-size:10px;font-weight:700;color:#b45309;background:#fef3c7;padding:2px 6px;border-radius:4px;">${v.dataOrigin}</div>
          </div>
        `);
        transitVehiclesGroup.addLayer(marker);
      });
    };

    const start = performance.now();
    renderVehicles(0);
    if (!showStations || !infraLayers.vehicles) return;

    const timer = setInterval(() => {
      renderVehicles((performance.now() - start) / 1000);
    }, 1000);
    return () => clearInterval(timer);
  }, [transit, showStations, infraLayers]);

  // Couche Position Utilisateur (GPS)
  useEffect(() => {
    if (!layersRef.current) return;
    const { userLocationGroup } = layersRef.current;
    userLocationGroup.clearLayers();
    if (!location) return;

    const userIcon = L.divIcon({
      html: `
        <div style="position: relative; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center;">
          <div style="position: absolute; width: 28px; height: 28px; background: rgba(2, 132, 199, 0.35); border-radius: 50%; animation: ping 2s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>
          <div style="position: relative; width: 18px; height: 18px; background: #0284c7; border: 3px solid #ffffff; border-radius: 50%; box-shadow: 0 0 12px rgba(2, 132, 199, 0.8);"></div>
        </div>
      `,
      className: 'custom-user-pin',
      iconSize: [32, 32],
      iconAnchor: [16, 16]
    });

    const marker = L.marker([location.lat, location.lon], { icon: userIcon, zIndexOffset: 1000 });
    marker.bindPopup(`
      <div style="font-family: inherit; font-size: 12px; padding: 4px; min-width: 180px;">
        <strong style="color: #0284c7; font-size: 13px;">Votre Position GPS</strong>
        <p style="margin: 4px 0 0 0; color: #64748b; font-size: 11px;">
          ${location.isInsideCasablanca ? `Arrondissement : ${location.nearestCommune}` : `${location.lat.toFixed(4)}, ${location.lon.toFixed(4)}`}
        </p>
        <div style="margin-top: 4px; font-size: 10px; color: #94a3b8;">
          Précision : ±${Math.round(location.accuracy)} m
        </div>
      </div>
    `);

    const circle = L.circle([location.lat, location.lon], {
      radius: Math.min(location.accuracy, 500),
      color: '#0284c7',
      fillColor: '#0284c7',
      fillOpacity: 0.12,
      weight: 1
    });

    userLocationGroup.addLayer(circle);
    userLocationGroup.addLayer(marker);
  }, [location]);

  // Couche Tracés d'itinéraires actifs & alternatives
  useEffect(() => {
    if (!layersRef.current || !mapInstanceRef.current) return;
    const { routeGroup } = layersRef.current;
    routeGroup.clearLayers();

    const boundsPoints: L.LatLngTuple[] = [];

    if (routeAlternatives && routeAlternatives.length > 0) {
      routeAlternatives.forEach((alt, idx) => {
        if (alt.polyline && alt.polyline.length > 1) {
          const altPoly = L.polyline(alt.polyline, {
            color: alt.color || '#64748b',
            weight: 5,
            opacity: 0.65,
            dashArray: '8, 8',
            lineCap: 'round',
            lineJoin: 'round'
          });
          if (alt.summary) {
            altPoly.bindTooltip(`Alternative ${idx + 1} : <strong>${alt.summary}</strong>`, { sticky: true });
          }
          routeGroup.addLayer(altPoly);
          alt.polyline.forEach(p => boundsPoints.push(p as L.LatLngTuple));
        }
      });
    }

    if (activeRoutePolyline && activeRoutePolyline.length > 1) {
      const glowPoly = L.polyline(activeRoutePolyline, {
        color: '#0284c7',
        weight: 11,
        opacity: 0.3,
        lineCap: 'round',
        lineJoin: 'round'
      });
      const mainPoly = L.polyline(activeRoutePolyline, {
        color: '#0ea5e9',
        weight: 6,
        opacity: 0.96,
        lineCap: 'round',
        lineJoin: 'round'
      });

      routeGroup.addLayer(glowPoly);
      routeGroup.addLayer(mainPoly);
      activeRoutePolyline.forEach(p => boundsPoints.push(p as L.LatLngTuple));

      // Marqueurs de repli uniquement si originPoint/destinationPoint ne sont pas définis
      if (!originPoint && !destinationPoint) {
        const origPt = activeRoutePolyline[0];
        const destPt = activeRoutePolyline[activeRoutePolyline.length - 1];

        const startIcon = L.divIcon({
          html: `<div style="width: 14px; height: 14px; background: #10b981; border: 3px solid #ffffff; border-radius: 50%; box-shadow: 0 0 8px rgba(16,185,129,0.8);"></div>`,
          className: 'route-start-pin',
          iconSize: [14, 14],
          iconAnchor: [7, 7]
        });
        const endIcon = L.divIcon({
          html: `<div style="width: 14px; height: 14px; background: #ef4444; border: 3px solid #ffffff; border-radius: 50%; box-shadow: 0 0 8px rgba(239,68,68,0.8);"></div>`,
          className: 'route-end-pin',
          iconSize: [14, 14],
          iconAnchor: [7, 7]
        });

        routeGroup.addLayer(L.marker(origPt, { icon: startIcon }).bindTooltip("<strong>Départ</strong>"));
        routeGroup.addLayer(L.marker(destPt, { icon: endIcon }).bindTooltip("<strong>Arrivée</strong>"));
      }
    }

    if (boundsPoints.length > 1 && mapInstanceRef.current) {
      try {
        mapInstanceRef.current.fitBounds(L.latLngBounds(boundsPoints), { padding: [50, 50], maxZoom: 16 });
      } catch {
        // Ignore singular bounds
      }
    }
  }, [activeRoutePolyline, routeAlternatives, originPoint, destinationPoint]);

  // Couche Marqueurs Interactifs Départ / Destination / Étapes (Draggables & Popups)
  useEffect(() => {
    if (!layersRef.current || !mapInstanceRef.current) return;
    const { pointsGroup } = layersRef.current;
    pointsGroup.clearLayers();

    const boundsPoints: L.LatLngTuple[] = [];

    // Marqueur de Départ (Vert)
    if (originPoint && originPoint.lat && originPoint.lon) {
      const startIcon = L.divIcon({
        html: `
          <div style="position: relative; width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; cursor: grab;" title="Point de départ">
            <div style="position: absolute; width: 32px; height: 32px; background: rgba(16, 185, 129, 0.4); border-radius: 50%; animation: ping 2s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>
            <div style="position: relative; width: 24px; height: 24px; background: #10b981; border: 2.5px solid #ffffff; border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 0 12px rgba(16,185,129,0.85); color: white; font-weight: 900; font-size: 11px; font-family: system-ui, sans-serif;">
              D
            </div>
          </div>
        `,
        className: 'custom-origin-marker',
        iconSize: [36, 36],
        iconAnchor: [18, 18]
      });

      const startMarker = L.marker([originPoint.lat, originPoint.lon], {
        icon: startIcon,
        draggable: true,
        zIndexOffset: 850
      });

      startMarker.bindTooltip(`<strong>Départ</strong> : ${originPoint.label || originPoint.address || `${originPoint.lat.toFixed(4)}, ${originPoint.lon.toFixed(4)}`}`, {
        sticky: true
      });

      startMarker.bindPopup(`
        <div style="font-family: inherit; font-size: 12px; color: #0f172a; padding: 4px; min-width: 220px;">
          <div style="display: flex; align-items: center; gap: 6px; margin-bottom: 4px;">
            <span style="background: #10b981; color: white; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 800;">DÉPART</span>
            <strong style="color: #0f172a; font-size: 13px;">Point de départ</strong>
          </div>
          <p style="margin: 4px 0; color: #475569; font-size: 11px; line-height: 1.4;">${originPoint.address || originPoint.label || 'Emplacement sélectionné'}</p>
          <div style="color: #64748b; font-size: 10px; font-family: monospace; background: #f1f5f9; padding: 2px 6px; border-radius: 4px; display: inline-block;">
            ${originPoint.lat.toFixed(5)}, ${originPoint.lon.toFixed(5)}
          </div>
          <div style="margin-top: 6px; font-size: 10px; color: #0284c7; font-weight: 600;">
            ⇄ Déplacez ce marqueur pour modifier le départ
          </div>
        </div>
      `);

      startMarker.on('dragend', (e: any) => {
        const ll = e.target.getLatLng();
        if (onMarkerDragEnd) {
          onMarkerDragEnd('origin', Number(ll.lat.toFixed(6)), Number(ll.lng.toFixed(6)));
        }
      });

      pointsGroup.addLayer(startMarker);
      boundsPoints.push([originPoint.lat, originPoint.lon]);
    }

    // Marqueur de Destination (Rouge)
    if (destinationPoint && destinationPoint.lat && destinationPoint.lon) {
      const destIcon = L.divIcon({
        html: `
          <div style="position: relative; width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; cursor: grab;" title="Point d'arrivée">
            <div style="position: absolute; width: 32px; height: 32px; background: rgba(239, 68, 68, 0.4); border-radius: 50%; animation: ping 2s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>
            <div style="position: relative; width: 24px; height: 24px; background: #ef4444; border: 2.5px solid #ffffff; border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 0 12px rgba(239,68,68,0.85); color: white; font-weight: 900; font-size: 11px; font-family: system-ui, sans-serif;">
              A
            </div>
          </div>
        `,
        className: 'custom-dest-marker',
        iconSize: [36, 36],
        iconAnchor: [18, 18]
      });

      const destMarker = L.marker([destinationPoint.lat, destinationPoint.lon], {
        icon: destIcon,
        draggable: true,
        zIndexOffset: 850
      });

      destMarker.bindTooltip(`<strong>Destination</strong> : ${destinationPoint.label || destinationPoint.address || `${destinationPoint.lat.toFixed(4)}, ${destinationPoint.lon.toFixed(4)}`}`, {
        sticky: true
      });

      destMarker.bindPopup(`
        <div style="font-family: inherit; font-size: 12px; color: #0f172a; padding: 4px; min-width: 220px;">
          <div style="display: flex; align-items: center; gap: 6px; margin-bottom: 4px;">
            <span style="background: #ef4444; color: white; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 800;">ARRIVÉE</span>
            <strong style="color: #0f172a; font-size: 13px;">Destination</strong>
          </div>
          <p style="margin: 4px 0; color: #475569; font-size: 11px; line-height: 1.4;">${destinationPoint.address || destinationPoint.label || 'Emplacement sélectionné'}</p>
          <div style="color: #64748b; font-size: 10px; font-family: monospace; background: #f1f5f9; padding: 2px 6px; border-radius: 4px; display: inline-block;">
            ${destinationPoint.lat.toFixed(5)}, ${destinationPoint.lon.toFixed(5)}
          </div>
          <div style="margin-top: 6px; font-size: 10px; color: #0284c7; font-weight: 600;">
            ⇄ Déplacez ce marqueur pour modifier l'arrivée
          </div>
        </div>
      `);

      destMarker.on('dragend', (e: any) => {
        const ll = e.target.getLatLng();
        if (onMarkerDragEnd) {
          onMarkerDragEnd('destination', Number(ll.lat.toFixed(6)), Number(ll.lng.toFixed(6)));
        }
      });

      pointsGroup.addLayer(destMarker);
      boundsPoints.push([destinationPoint.lat, destinationPoint.lon]);
    }

    // Marqueurs d'Étapes (Numérotés)
    if (waypointPoints && waypointPoints.length > 0) {
      waypointPoints.forEach((wp, idx) => {
        const wpIcon = L.divIcon({
          html: `
            <div style="position: relative; width: 30px; height: 30px; display: flex; align-items: center; justify-content: center; cursor: grab;" title="Étape ${idx + 1}">
              <div style="width: 22px; height: 22px; background: #6366f1; border: 2px solid #ffffff; border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 0 8px rgba(99,102,241,0.8); color: white; font-weight: 800; font-size: 11px; font-family: system-ui, sans-serif;">
                ${idx + 1}
              </div>
            </div>
          `,
          className: 'custom-waypoint-marker',
          iconSize: [30, 30],
          iconAnchor: [15, 15]
        });

        const wpMarker = L.marker([wp.lat, wp.lon], {
          icon: wpIcon,
          draggable: true,
          zIndexOffset: 820
        });

        wpMarker.bindTooltip(`Étape ${idx + 1} : <strong>${wp.label || wp.address || ''}</strong>`, { sticky: true });

        wpMarker.on('dragend', (e: any) => {
          const ll = e.target.getLatLng();
          if (onMarkerDragEnd) {
            onMarkerDragEnd('waypoint', Number(ll.lat.toFixed(6)), Number(ll.lng.toFixed(6)), wp.id);
          }
        });

        pointsGroup.addLayer(wpMarker);
        boundsPoints.push([wp.lat, wp.lon]);
      });
    }

    // Si pas de tracé actif calculé mais que départ et destination sont posés, adapter la vue pour cadrer les deux points
    if ((!activeRoutePolyline || activeRoutePolyline.length === 0) && boundsPoints.length >= 2) {
      try {
        mapInstanceRef.current.fitBounds(L.latLngBounds(boundsPoints), { padding: [50, 50], maxZoom: 15 });
      } catch {}
    }
  }, [originPoint, destinationPoint, waypointPoints, onMarkerDragEnd, activeRoutePolyline]);

  // Handler global pour les votes communautaires depuis les popups Leaflet
  useEffect(() => {
    (window as any).__voteCitizenReport = (id: string, type: 'CONFIRM' | 'RESOLVE') => {
      if (onVoteReport) onVoteReport(id, type);
    };
    return () => {
      delete (window as any).__voteCitizenReport;
    };
  }, [onVoteReport]);

  // Couche Signalements Citoyens (Crowdsourcing)
  useEffect(() => {
    if (!layersRef.current) return;
    const { citizenReportsGroup } = layersRef.current;
    citizenReportsGroup.clearLayers();

    if (!citizenReports || citizenReports.length === 0) return;

    citizenReports.forEach((rep) => {
      let emoji = '⚠️';
      let color = '#f59e0b';
      let badgeBg = 'rgba(245, 158, 11, 0.4)';
      let typeLabel = 'Événement';

      switch (rep.report_type) {
        case 'ACCIDENT':
          emoji = '💥';
          color = '#ef4444';
          badgeBg = 'rgba(239, 68, 68, 0.4)';
          typeLabel = 'Accident';
          break;
        case 'JAM':
          emoji = '🚗';
          color = '#ea580c';
          badgeBg = 'rgba(234, 88, 12, 0.4)';
          typeLabel = 'Bouchon Sévère';
          break;
        case 'ROADWORKS':
          emoji = '🚧';
          color = '#d97706';
          badgeBg = 'rgba(217, 119, 6, 0.4)';
          typeLabel = 'Travaux';
          break;
        case 'ROAD_CLOSED':
          emoji = '⛔';
          color = '#dc2626';
          badgeBg = 'rgba(220, 38, 38, 0.4)';
          typeLabel = 'Route Fermée';
          break;
        case 'POTHOLE':
          emoji = '🕳️';
          color = '#854d0e';
          badgeBg = 'rgba(133, 77, 14, 0.4)';
          typeLabel = 'Nid-de-poule';
          break;
        case 'FLOODING':
          emoji = '🌊';
          color = '#0284c7';
          badgeBg = 'rgba(2, 132, 199, 0.4)';
          typeLabel = 'Inondation';
          break;
        case 'BROKEN_VEHICLE':
          emoji = '🚙';
          color = '#7c3aed';
          badgeBg = 'rgba(124, 58, 237, 0.4)';
          typeLabel = 'Panne';
          break;
        default:
          emoji = '⚠️';
          color = '#eab308';
          badgeBg = 'rgba(234, 179, 8, 0.4)';
          typeLabel = 'Danger';
      }

      const repIcon = L.divIcon({
        html: `
          <div style="position: relative; width: 34px; height: 34px; display: flex; align-items: center; justify-content: center; cursor: pointer;">
            <div style="position: absolute; width: 30px; height: 30px; background: ${badgeBg}; border-radius: 50%; opacity: 0.45; animation: ping 2.5s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>
            <div style="position: relative; width: 28px; height: 28px; background: ${color}; border: 2.5px solid #ffffff; border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 10px rgba(0,0,0,0.35); font-size: 13px;">
              ${emoji}
            </div>
          </div>
        `,
        className: 'custom-citizen-report-pin',
        iconSize: [34, 34],
        iconAnchor: [17, 17]
      });

      const marker = L.marker([rep.latitude, rep.longitude], { icon: repIcon, zIndexOffset: 700 });
      marker.bindTooltip(`<strong>${typeLabel}</strong> : ${rep.road_name || 'Signalement citoyen'}`, { sticky: true });

      marker.bindPopup(`
        <div style="min-width: 220px; font-family: system-ui, sans-serif; font-size: 12px; padding: 4px;">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;">
            <span style="font-weight: 800; color: ${color}; text-transform: uppercase; font-size: 11px;">${typeLabel}</span>
            <span style="font-size: 10px; padding: 2px 6px; border-radius: 9999px; background: #e2e8f0; font-weight: 700;">${rep.severity}</span>
          </div>
          <div style="font-weight: 700; color: #1e293b; margin-bottom: 4px;">${rep.road_name || 'Axe urbain'}</div>
          <p style="margin: 0 0 8px 0; color: #475569; font-size: 11px; line-height: 1.4;">${rep.description || 'Signalé par un usager de la communauté.'}</p>
          <div style="display: flex; align-items: center; justify-content: space-between; border-top: 1px solid #e2e8f0; padding-top: 8px;">
            <span style="font-size: 11px; color: #10b981; font-weight: 700;">👍 ${rep.confirmations_count} confirmation${rep.confirmations_count > 1 ? 's' : ''}</span>
            <div style="display: flex; gap: 4px;">
              <button onclick="window.__voteCitizenReport && window.__voteCitizenReport('${rep.id}', 'CONFIRM')" style="background: #10b981; color: white; border: none; padding: 3px 8px; border-radius: 6px; font-size: 10px; font-weight: 700; cursor: pointer;">Confirmer</button>
              <button onclick="window.__voteCitizenReport && window.__voteCitizenReport('${rep.id}', 'RESOLVE')" style="background: #ef4444; color: white; border: none; padding: 3px 8px; border-radius: 6px; font-size: 10px; font-weight: 700; cursor: pointer;">Résolu</button>
            </div>
          </div>
        </div>
      `);

      citizenReportsGroup.addLayer(marker);
    });
  }, [citizenReports]);

  // Couche Anomalies de Trafic Détectées par IA
  useEffect(() => {
    if (!layersRef.current) return;
    const { anomalyGroup } = layersRef.current;
    anomalyGroup.clearLayers();

    if (!anomalies || anomalies.length === 0) return;

    anomalies.forEach((anom) => {
      if (anom.location && anom.location.length > 0) {
        const center = anom.location[0];
        const pulseCircle = L.circle(center, {
          radius: 140,
          color: '#ef4444',
          fillColor: '#f43f5e',
          fillOpacity: 0.25,
          weight: 2,
          dashArray: '4, 4'
        });
        pulseCircle.bindTooltip(`⚡ <strong>Anomalie Détectée</strong> : -${anom.speed_drop_pct}% sur ${anom.road_name}`, { sticky: true });
        anomalyGroup.addLayer(pulseCircle);
      }
    });
  }, [anomalies]);

  useEffect(() => {
    if (mapInstanceRef.current) {
      setTimeout(() => mapInstanceRef.current?.invalidateSize(), 250);
    }
  }, [isFullscreen, heightClass]);

  return (
    <div className={`relative w-full ${isFullscreen ? 'fixed inset-0 z-50 h-screen rounded-none' : `${heightClass} rounded-2xl`} overflow-hidden border border-slate-200 dark:border-slate-800/80 bg-slate-100 dark:bg-[#060a14] shadow-panel transition-all duration-300`}>
      <div ref={mapContainerRef} className="w-full h-full" />

      {/* Bannière Interactive Pick-on-Map */}
      {mapPickMode && (
        <div 
          className="absolute top-4 left-1/2 -translate-x-1/2 z-[1100] rounded-2xl shadow-2xl flex items-center space-x-3 px-4 py-2.5 text-xs font-bold border backdrop-blur-md animate-in fade-in slide-in-from-top-3 max-w-[92vw] sm:max-w-none text-white pointer-events-auto select-none"
          style={{
            backgroundColor: mapPickMode === 'origin' ? '#059669' : mapPickMode === 'destination' ? '#dc2626' : '#4f46e5',
            borderColor: 'rgba(255, 255, 255, 0.35)'
          }}
        >
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-white"></span>
          </span>
          <span className="truncate">
            {mapPickMode === 'origin'
              ? 'Cliquez sur la carte pour choisir votre point de départ'
              : mapPickMode === 'destination'
              ? 'Cliquez sur la carte pour choisir votre destination'
              : 'Cliquez sur la carte pour ajouter une étape intermédiaire'}
          </span>
          {onCancelPickMode && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCancelPickMode();
              }}
              className="ml-2 rounded-lg bg-black/25 hover:bg-black/40 px-2.5 py-1 text-[11px] font-bold flex items-center space-x-1 transition-colors shrink-0"
              title="Annuler la sélection sur carte"
            >
              <X className="h-3 w-3" />
              <span>Annuler</span>
            </button>
          )}
        </div>
      )}

      {/* Top Left: Recherche Mondiale + Statut Zone + Actions */}
      <div className="absolute top-3 left-3 z-[1000] flex flex-col space-y-2 pointer-events-auto max-w-[205px] sm:max-w-[280px] md:max-w-[300px]">
        {showGlobalSearch && (
          <div className="relative">
            <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-[#0a1020]/95 px-2.5 py-1.5 backdrop-blur-md shadow-md">
              <Search className="h-3.5 w-3.5 text-slate-400 mr-2 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setShowSearchDropdown(true); }}
                onFocus={() => setShowSearchDropdown(true)}
                placeholder="Rechercher une ville, rue, gare..."
                className="w-full bg-transparent text-xs text-slate-900 dark:text-white outline-none placeholder:text-slate-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => { setSearchQuery(''); setSearchResults([]); setShowSearchDropdown(false); }}
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-white ml-1"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            {showSearchDropdown && searchResults.length > 0 && (
              <div className="mt-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl overflow-hidden max-h-48 overflow-y-auto">
                {searchResults.map((s, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelectSearchLocation(s)}
                    className="w-full text-left px-3 py-2 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 border-b border-slate-100 dark:border-slate-800 last:border-none"
                  >
                    <div className="font-bold text-slate-900 dark:text-white truncate">{s.name}</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{s.display_name}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex items-center space-x-2 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/95 dark:bg-[#0a1020]/95 px-3 py-1.5 backdrop-blur-md shadow-sm text-xs text-slate-900 dark:text-white">
          <Navigation className="h-3.5 w-3.5 text-sky-600 dark:text-cyan-400 shrink-0" />
          <span className="font-bold tracking-wide truncate">
            {isInCasablancaView ? 'Casablanca Métropole' : 'Exploration Mondiale'}
          </span>
          {isInCasablancaView && segments.length > 0 && (
            <span className="rounded bg-sky-50 dark:bg-cyan-500/10 px-1.5 py-0.5 text-[10px] font-mono text-sky-600 dark:text-cyan-400 border border-sky-200 dark:border-cyan-500/20">
              {segments.length} axes
            </span>
          )}
        </div>

        <div className="flex items-center space-x-1.5">
          <button
            type="button"
            onClick={handleRecenterCasablanca}
            className="flex items-center space-x-1 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/95 dark:bg-[#0a1020]/95 px-2.5 py-1.5 backdrop-blur-md text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:text-sky-600 dark:hover:text-cyan-400 shadow-sm"
            title="Recentrer sur Casablanca"
          >
            <Compass className="h-3.5 w-3.5" />
            <span>Casablanca</span>
          </button>

          <button
            type="button"
            onClick={handleRecenterUser}
            disabled={isLocating}
            className={`flex items-center space-x-1 rounded-xl border px-2.5 py-1.5 backdrop-blur-md text-[11px] font-semibold shadow-sm transition-all ${
              location
                ? 'border-emerald-500/40 bg-emerald-50/95 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'border-slate-200 dark:border-slate-800/80 bg-white/95 dark:bg-[#0a1020]/95 text-slate-700 dark:text-slate-300 hover:text-sky-600 dark:hover:text-cyan-400'
            }`}
            title="Centrer sur ma position GPS"
          >
            <Crosshair className={`h-3.5 w-3.5 ${isLocating ? 'animate-spin' : ''}`} />
            <span>{location ? 'Ma Pos.' : 'GPS'}</span>
          </button>
        </div>
      </div>

      {/* Top Right: Fournisseurs Tuiles, Couches & Plein Écran */}
      <div className="absolute top-3 right-3 z-[1000] flex flex-col items-end space-y-2 pointer-events-auto">
        <div className="flex items-center space-x-1 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/95 dark:bg-[#0a1020]/95 p-1 backdrop-blur-md shadow-sm">
          <div className="flex items-center rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setActiveProviderId('standard')}
              className={`flex items-center space-x-1 px-2 py-1 rounded-md transition-all ${
                activeProviderId === 'standard'
                  ? 'bg-white dark:bg-slate-800 text-sky-600 dark:text-cyan-400 shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="OpenStreetMap Standard"
            >
              <MapIcon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Rues</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveProviderId('dark')}
              className={`flex items-center space-x-1 px-2 py-1 rounded-md transition-all ${
                activeProviderId === 'dark'
                  ? 'bg-white dark:bg-slate-800 text-sky-600 dark:text-cyan-400 shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="Dark Canvas GIS"
            >
              <Moon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sombre</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveProviderId('satellite')}
              className={`flex items-center space-x-1 px-2 py-1 rounded-md transition-all ${
                activeProviderId === 'satellite'
                  ? 'bg-white dark:bg-slate-800 text-sky-600 dark:text-cyan-400 shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="Imagerie Satellite ESRI"
            >
              <Satellite className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Satellite</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveProviderId('terrain')}
              className={`hidden md:flex items-center space-x-1 px-2 py-1 rounded-md transition-all ${
                activeProviderId === 'terrain'
                  ? 'bg-white dark:bg-slate-800 text-sky-600 dark:text-cyan-400 shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="Carte Terrain Topographique"
            >
              <Mountain className="h-3.5 w-3.5" />
              <span>Terrain</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveProviderId('streets')}
              className={`hidden md:flex items-center space-x-1 px-2 py-1 rounded-md transition-all ${
                activeProviderId === 'streets'
                  ? 'bg-white dark:bg-slate-800 text-sky-600 dark:text-cyan-400 shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="Réseau Routier ESRI"
            >
              <RouteIcon className="h-3.5 w-3.5" />
              <span>Routes</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowControlPanel(!showControlPanel)}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
              showControlPanel
                ? 'bg-sky-50 dark:bg-slate-800 text-sky-600 dark:text-cyan-400'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title="Gestion des couches GIS"
          >
            <Layers className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            title={isFullscreen ? "Réduire" : "Plein écran"}
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>

        {/* Panneau des couches GIS détaillées */}
        {showControlPanel && (
          <div className="flex flex-col space-y-2 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/95 dark:bg-[#0a1020]/95 p-3.5 backdrop-blur-md shadow-xl text-xs min-w-[240px]">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-900 dark:text-white pb-2 border-b border-slate-100 dark:border-slate-800">
              <span className="flex items-center space-x-1.5">
                <Layers className="h-3.5 w-3.5 text-sky-600 dark:text-cyan-400" />
                <span>Couches SIG & Infrastructure</span>
              </span>
              <button type="button" onClick={() => setShowControlPanel(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <label className="flex items-center justify-between text-slate-700 dark:text-slate-300 cursor-pointer py-0.5">
              <span className="flex items-center space-x-2">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>Flux Trafic ({segments.length})</span>
              </span>
              <input type="checkbox" checked={showFlow} onChange={(e) => setShowFlow(e.target.checked)} className="rounded h-3.5 w-3.5" />
            </label>

            <label className="flex items-center justify-between text-slate-700 dark:text-slate-300 cursor-pointer py-0.5">
              <span className="flex items-center space-x-2">
                <span className="h-2 w-2 rounded-full bg-rose-500" />
                <span>Incidents & Travaux ({incidents.length})</span>
              </span>
              <input type="checkbox" checked={showIncidents} onChange={(e) => setShowIncidents(e.target.checked)} className="rounded h-3.5 w-3.5" />
            </label>

            <label className="flex items-center justify-between text-slate-700 dark:text-slate-300 cursor-pointer py-0.5">
              <span className="flex items-center space-x-2">
                <span className="h-2 w-2 rounded-full bg-orange-500" />
                <span>Autoroutes OSM ({transit?.motorways?.length || 0})</span>
              </span>
              <input type="checkbox" checked={showMotorways} onChange={(e) => setShowMotorways(e.target.checked)} className="rounded h-3.5 w-3.5" />
            </label>

            <label className="flex items-center justify-between text-slate-700 dark:text-slate-300 cursor-pointer py-0.5">
              <span className="flex items-center space-x-2">
                <span className="h-2 w-2 rounded-full bg-slate-400" />
                <span>Réseau Artériel Base</span>
              </span>
              <input type="checkbox" checked={showRoadBase} onChange={(e) => setShowRoadBase(e.target.checked)} className="rounded h-3.5 w-3.5" />
            </label>

            <label className="flex items-center justify-between text-slate-700 dark:text-slate-300 cursor-pointer py-0.5">
              <span className="flex items-center space-x-2">
                <span className="h-2 w-2 rounded-full bg-sky-500" />
                <span>Tram & Busway GTFS ({transit?.total_stations || 154} st.)</span>
              </span>
              <input type="checkbox" checked={showStations} onChange={(e) => setShowStations(e.target.checked)} className="rounded h-3.5 w-3.5" />
            </label>

            <label className="flex items-center justify-between text-slate-700 dark:text-slate-300 cursor-pointer py-0.5">
              <span className="flex items-center space-x-2">
                <TrainFront className="h-3 w-3 text-purple-500" />
                <span>Trains & Gares ONCF ({transit?.train_stations?.length || 0})</span>
              </span>
              <input type="checkbox" checked={showRail} onChange={(e) => setShowRail(e.target.checked)} className="rounded h-3.5 w-3.5" />
            </label>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex justify-between text-[10px] text-slate-500 mb-1">
                <span>Opacité des couches</span>
                <span className="font-mono">{Math.round(layerOpacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.3}
                max={1.0}
                step={0.1}
                value={layerOpacity}
                onChange={(e) => setLayerOpacity(parseFloat(e.target.value))}
                className="w-full h-1 accent-sky-600"
              />
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <MapLayerManager
                layers={infraLayers}
                onChange={setInfraLayers}
                transit={transit}
                onFocusLocation={(lat, lon) => mapInstanceRef.current?.flyTo([lat, lon], 15, { duration: 0.9 })}
                realGpsAvailable={Boolean(transit?.real_gps_available)}
                className="w-full border-0 shadow-none p-0 bg-transparent dark:bg-transparent max-h-64"
              />
            </div>
          </div>
        )}
      </div>

      {/* Bottom Left: Légende Dynamique */}
      <div className="absolute bottom-8 left-3 z-[1000] hidden sm:flex items-center space-x-3 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white/95 dark:bg-[#0a1020]/95 px-3 py-1.5 backdrop-blur-md shadow-sm text-[11px] pointer-events-auto">
        <span className="font-semibold text-slate-500 dark:text-slate-400">Trafic :</span>
        <span className="flex items-center space-x-1"><span className="h-2 w-2 rounded-full bg-emerald-500" /><span>Fluide</span></span>
        <span className="flex items-center space-x-1"><span className="h-2 w-2 rounded-full bg-amber-500" /><span>Dense</span></span>
        <span className="flex items-center space-x-1"><span className="h-2 w-2 rounded-full bg-orange-500" /><span>Saturé</span></span>
        <span className="flex items-center space-x-1"><span className="h-2 w-2 rounded-full bg-red-600" /><span>Critique</span></span>
      </div>

      {/* Panneau détails segment */}
      {showDetailsPanel && activeSegment && (
        <div className="absolute bottom-4 right-4 left-4 sm:left-auto sm:w-80 z-[1000] rounded-2xl border border-sky-500/40 dark:border-cyan-500/30 bg-white/95 dark:bg-[#0a1020]/95 p-4 backdrop-blur-xl shadow-2xl text-xs pointer-events-auto">
          <div className="flex items-start justify-between pb-2 mb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <span className="rounded bg-sky-50 dark:bg-cyan-500/10 px-1.5 py-0.5 text-[9px] font-mono text-sky-600 dark:text-cyan-400 font-bold border border-sky-200 dark:border-cyan-500/20">
                {activeSegment.source_type} • {activeSegment.coordinates.length} pts OSM
              </span>
              <h3 className="font-extrabold text-sm text-slate-900 dark:text-white mt-1">
                {activeSegment.road_name}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => handleSelect(null)}
              className="text-slate-400 hover:text-slate-800 dark:hover:text-white p-1 rounded-lg"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 mb-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-2.5">
              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-sans block">Vitesse Courante</span>
              <span className="text-base font-extrabold text-slate-900 dark:text-white">{activeSegment.current_speed_kmh}</span>
              <span className="text-[10px] text-slate-400 font-sans ml-1">km/h</span>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-2.5">
              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-sans block">Vitesse Libre</span>
              <span className="text-base font-extrabold text-slate-700 dark:text-slate-300">{activeSegment.free_flow_speed_kmh}</span>
              <span className="text-[10px] text-slate-400 font-sans ml-1">km/h</span>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-950/60 p-2.5 text-xs">
            <span className="text-slate-600 dark:text-slate-400">Indice Congestion (TTI) :</span>
            <span className="font-mono font-bold text-sky-600 dark:text-cyan-400">
              {(activeSegment.free_flow_speed_kmh / Math.max(1, activeSegment.current_speed_kmh)).toFixed(2)}x
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
