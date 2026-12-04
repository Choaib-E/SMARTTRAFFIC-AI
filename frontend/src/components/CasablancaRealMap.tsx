import React, { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Search, X, Layers } from 'lucide-react';
import {
  TrafficSegment,
  IncidentItem,
  TransitNetwork,
  CitizenReportItem,
  ParkingItem,
  RoadRiskSegment,
  RoadGraphResponse,
  LocationSuggestion
} from '../types';
import type { TwinVisualMode, TwinSelectionEvent } from '../config/twinProjection';
import { CASABLANCA_COMMUNE_CENTROIDS } from '../config/casablancaCommunes';
import { MAPLIBRE_VECTOR_STYLES, MAP_PROVIDERS, type UnifiedBasemapId } from '../config/mapConfig';
import {
  computeSimulatedTransitVehicles,
  DEFAULT_INFRA_LAYERS,
  getLineDirections,
  type MapInfraLayersState,
  type TransitLineKey
} from '../config/transportLayers';
import { api } from '../services/api';
import { TrafficMap } from './TrafficMap';
import { MapLayerManager } from './MapLayerManager';

export type RealBasemapId = UnifiedBasemapId;

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface MapCameraFocus {
  lat: number;
  lon: number;
  zoom?: number;
  label?: string;
}

export interface RealMapLayerToggles {
  showTrafficFlow: boolean;
  showVehicles: boolean;
  showOsmGraph: boolean;
  showRoundabouts: boolean;
  showTransit: boolean;
  showParkings: boolean;
  showIncidents: boolean;
  showBuildings3D: boolean;
}

interface CasablancaRealMapProps {
  segments: TrafficSegment[];
  incidents?: IncidentItem[];
  citizenReports?: CitizenReportItem[];
  transit?: TransitNetwork | null;
  parkings?: ParkingItem[];
  roadRisks?: RoadRiskSegment[];
  roadGraph?: RoadGraphResponse | null;
  airQualityAqi?: number | null;
  mode: TwinVisualMode;
  basemap?: RealBasemapId;
  viewDimension?: '2d' | '3d';
  cameraFocus?: MapCameraFocus | null;
  resetSignal?: number;
  isPlaying?: boolean;
  speedMultiplier?: number;
  detourPolylines?: [number, number][][];
  layerToggles?: Partial<RealMapLayerToggles>;
  showSearchBar?: boolean;
  heightClass?: string;
  onSelectEntity?: (sel: TwinSelectionEvent | null) => void;
}

const DEFAULT_TOGGLES: RealMapLayerToggles = {
  showTrafficFlow: true,
  showVehicles: true,
  showOsmGraph: true,
  showRoundabouts: true,
  showTransit: true,
  showParkings: false,
  showIncidents: true,
  showBuildings3D: true
};

// Cache style Hybrid Satellite en mémoire pour éviter tout téléchargement répétitif
let cachedHybridSatStyle: maplibregl.StyleSpecification | null = null;

async function buildMapStyle(basemap: RealBasemapId): Promise<string | maplibregl.StyleSpecification> {
  if (basemap === 'dark') return MAPLIBRE_VECTOR_STYLES.dark;
  if (basemap === 'classic') return MAPLIBRE_VECTOR_STYLES.classic;

  if (basemap === 'terrain') {
    return {
      version: 8,
      sources: {
        opentopo: {
          type: 'raster',
          tiles: [
            'https://a.tile.opentopomap.org/{z}/{x}/{y}.png',
            'https://b.tile.opentopomap.org/{z}/{x}/{y}.png',
            'https://c.tile.opentopomap.org/{z}/{x}/{y}.png'
          ],
          tileSize: 256,
          attribution: MAP_PROVIDERS.terrain.attribution
        }
      },
      layers: [{ id: 'terrain-base', type: 'raster', source: 'opentopo', maxzoom: 17 }]
    };
  }

  // Satellite Hybride : Imagerie ESRI + Labels vectoriels Protomaps (rues, avenues, quartiers, places, POIs)
  // avec repli automatique vers Carto Dark Only Labels raster si le style vectoriel échoue.
  if (cachedHybridSatStyle) return cachedHybridSatStyle;

  try {
    const resp = await fetch(MAPLIBRE_VECTOR_STYLES.dark);
    if (resp.ok) {
      const darkStyle = await resp.json();
      const symbolLayers = (darkStyle.layers || [])
        .filter((lyr: any) => lyr.type === 'symbol')
        .map((lyr: any) => ({
          ...lyr,
          paint: {
            ...(lyr.paint || {}),
            'text-color': '#ffffff',
            'text-halo-color': '#050914',
            'text-halo-width': 2,
            'text-halo-blur': 0.5
          }
        }));

      const hybridSpec: maplibregl.StyleSpecification = {
        version: 8,
        sprite: darkStyle.sprite,
        glyphs: darkStyle.glyphs,
        sources: {
          ...(darkStyle.sources || {}),
          esri_sat: {
            type: 'raster',
            tiles: [MAP_PROVIDERS.satellite.url],
            tileSize: 256,
            attribution: MAP_PROVIDERS.satellite.attribution
          }
        },
        layers: [
          { id: 'esri-sat-base', type: 'raster', source: 'esri_sat', maxzoom: 18 },
          ...symbolLayers
        ]
      };
      cachedHybridSatStyle = hybridSpec;
      return hybridSpec;
    }
  } catch {
    // Fallback below
  }

  return {
    version: 8,
    sources: {
      esri_sat: {
        type: 'raster',
        tiles: [MAP_PROVIDERS.satellite.url],
        tileSize: 256,
        attribution: MAP_PROVIDERS.satellite.attribution
      },
      ...(MAP_PROVIDERS.satellite.roadsOverlayUrl
        ? {
            esri_roads: {
              type: 'raster',
              tiles: [MAP_PROVIDERS.satellite.roadsOverlayUrl],
              tileSize: 256
            }
          }
        : {}),
      ...(MAP_PROVIDERS.satellite.labelsOverlayUrl
        ? {
            esri_labels: {
              type: 'raster',
              tiles: [MAP_PROVIDERS.satellite.labelsOverlayUrl],
              tileSize: 256
            }
          }
        : {})
    },
    layers: [
      { id: 'esri-sat-base', type: 'raster', source: 'esri_sat', maxzoom: 18 },
      ...(MAP_PROVIDERS.satellite.roadsOverlayUrl
        ? [{ id: 'satellite-hybrid-roads', type: 'raster' as const, source: 'esri_roads', maxzoom: 18 }]
        : []),
      ...(MAP_PROVIDERS.satellite.labelsOverlayUrl
        ? [{ id: 'satellite-hybrid-labels', type: 'raster' as const, source: 'esri_labels', maxzoom: 18 }]
        : [])
    ]
  };
}

function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}

function computeSegmentColor(
  seg: TrafficSegment,
  mode: TwinVisualMode,
  riskMap: Map<string, RoadRiskSegment>,
  aqi: number | null | undefined
): string {
  if (seg.road_closure) return '#ef4444';
  switch (mode) {
    case 'average_speed':
      if (seg.current_speed_kmh >= 48) return '#00f0ff';
      if (seg.current_speed_kmh >= 32) return '#3b82f6';
      if (seg.current_speed_kmh >= 20) return '#f59e0b';
      return '#f43f5e';
    case 'congestion':
    case 'traffic_density':
      if (seg.congestion_ratio >= 0.55) return '#ef4444';
      if (seg.congestion_ratio >= 0.35) return '#f97316';
      if (seg.congestion_ratio >= 0.18) return '#fbbf24';
      return '#10b981';
    case 'accident_risk': {
      const score = riskMap.get(seg.road_name)?.risk_index ?? seg.congestion_ratio * 65;
      if (score >= 60) return '#f43f5e';
      if (score >= 35) return '#f97316';
      return '#10b981';
    }
    case 'air_quality': {
      const a = aqi ?? 28;
      if (a > 60) return '#f43f5e';
      if (a > 40 || seg.congestion_ratio > 0.45) return '#f59e0b';
      return '#06b6d4';
    }
    case 'predicted_traffic':
      if (seg.congestion_level === 'CRITICAL') return '#e879f9';
      if (seg.congestion_level === 'HEAVY') return '#a855f7';
      if (seg.congestion_level === 'MODERATE') return '#6366f1';
      return '#38bdf8';
    case 'live_traffic':
    default:
      if (seg.congestion_level === 'CRITICAL' || seg.congestion_ratio >= 0.6) return '#ef4444';
      if (seg.congestion_level === 'HEAVY' || seg.congestion_ratio >= 0.4) return '#f97316';
      if (seg.congestion_level === 'MODERATE' || seg.congestion_ratio >= 0.22) return '#f59e0b';
      return '#10b981';
  }
}

export const CasablancaRealMap: React.FC<CasablancaRealMapProps> = ({
  segments,
  incidents = [],
  citizenReports = [],
  transit,
  parkings = [],
  roadRisks = [],
  roadGraph,
  airQualityAqi,
  mode,
  basemap = 'satellite',
  viewDimension = '2d',
  cameraFocus,
  resetSignal = 0,
  isPlaying = true,
  speedMultiplier = 1,
  detourPolylines = [],
  layerToggles,
  showSearchBar = true,
  heightClass = 'h-[580px]',
  onSelectEntity
}) => {
  const [webglOk] = useState<boolean>(() => hasWebGL());
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [styleLoadedSeq, setStyleLoadedSeq] = useState(0);

  // Geographic search bar state (rues, avenues, quartiers)
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<LocationSuggestion[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [infraLayers, setInfraLayers] = useState<MapInfraLayersState>(DEFAULT_INFRA_LAYERS);
  const [showLayerMgr, setShowLayerMgr] = useState(false);

  const toggles = useMemo<RealMapLayerToggles>(
    () => ({
      ...DEFAULT_TOGGLES,
      ...layerToggles,
      showParkings: layerToggles?.showParkings ?? mode === 'parking',
      showTransit: layerToggles?.showTransit ?? (mode === 'public_transport' || mode === 'live_traffic')
    }),
    [layerToggles, mode]
  );

  // Latest mutable refs so map click handlers never duplicate across renders
  const dataRef = useRef({ segments, parkings, transit, infraLayers });
  dataRef.current = { segments, parkings, transit, infraLayers };
  const playRef = useRef(isPlaying);
  const speedRef = useRef(speedMultiplier);
  const selectCbRef = useRef(onSelectEntity);
  playRef.current = isPlaying;
  speedRef.current = speedMultiplier;
  selectCbRef.current = onSelectEntity;

  interface VehicleTrack {
    coords: [number, number][];
    progress: number;
    speedFactor: number;
    color: string;
    stopped: boolean;
  }
  const vehiclesRef = useRef<VehicleTrack[]>([]);

  // Debounced OSM/Photon geographic search
  useEffect(() => {
    if (!showSearchBar || searchQuery.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const res = await api.searchLocations(searchQuery.trim(), 5);
        setSearchResults(res);
      } catch {
        setSearchResults([]);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [searchQuery, showSearchBar]);

  // 1. Initialize MapLibre GL map centered strictly on Casablanca
  useEffect(() => {
    if (!webglOk || !containerRef.current || mapRef.current) return;
    let cancelled = false;

    buildMapStyle(basemap).then((initialStyle) => {
      if (cancelled || !containerRef.current || mapRef.current) return;

      const map = new maplibregl.Map({
        container: containerRef.current,
        style: initialStyle,
        center: [-7.5898, 33.5731],
        zoom: 12.4,
        minZoom: 2,
        maxZoom: 19,
        pitch: viewDimension === '3d' ? 52 : 0,
        bearing: viewDimension === '3d' ? -14 : 0,
        pixelRatio: Math.min(window.devicePixelRatio || 1, 1.75),
        canvasContextAttributes: { antialias: true }
      });

      map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
      map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');

      map.on('style.load', () => {
        setStyleLoadedSeq((s) => s + 1);
      });

      mapRef.current = map;
    });

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [webglOk]);

  // 2. Switch basemap mode cleanly
  const firstBasemapRef = useRef(true);
  useEffect(() => {
    if (firstBasemapRef.current) {
      firstBasemapRef.current = false;
      return;
    }
    const map = mapRef.current;
    if (!map) return;
    let cancelled = false;
    buildMapStyle(basemap).then((spec) => {
      if (!cancelled && mapRef.current) {
        mapRef.current.setStyle(spec);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [basemap]);

  // 3. Smooth 2D <-> 3D transition & focus presets
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (cameraFocus) {
      map.easeTo({
        center: [cameraFocus.lon, cameraFocus.lat],
        zoom: cameraFocus.zoom ?? 14.3,
        pitch: viewDimension === '3d' ? 54 : 0,
        bearing: viewDimension === '3d' ? -14 : 0,
        duration: 750
      });
    } else {
      map.easeTo({
        center: [-7.5898, 33.5731],
        zoom: 12.4,
        pitch: viewDimension === '3d' ? 52 : 0,
        bearing: viewDimension === '3d' ? -14 : 0,
        duration: 700
      });
    }
  }, [viewDimension, cameraFocus, resetSignal]);

  // 4. Attach interaction handlers once per style.load (never leaked!)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleLoadedSeq === 0) return;

    const onRoadClick = (e: maplibregl.MapLayerMouseEvent) => {
      const f = e.features?.[0];
      if (!f?.properties) return;
      const seg = dataRef.current.segments.find((s) => s.segment_id === f.properties.segment_id);
      new maplibregl.Popup({ closeButton: true, maxWidth: '280px' })
        .setLngLat(e.lngLat)
        .setHTML(
          `<div style="font-family:sans-serif;font-size:12px;color:#0f172a;">
            <strong>${escapeHtml(f.properties.road_name)}</strong><br/>
            Vitesse: <b>${escapeHtml(f.properties.speed)} km/h</b> (Libre: ${escapeHtml(f.properties.free_flow)})<br/>
            Congestion: <b>${escapeHtml(f.properties.congestion_pct)}%</b> · ${escapeHtml(f.properties.level)}<br/>
            <span style="font-size:10px;color:#475569;">Origine: ${escapeHtml(f.properties.source_type)}</span>
          </div>`
        )
        .addTo(map);
      if (seg) {
        selectCbRef.current?.({
          type: 'road',
          title: seg.road_name,
          subtitle: `${seg.road_type || 'Artère OSM'} · ${seg.source_type}`,
          segment: seg,
          metrics: {
            Vitesse: `${seg.current_speed_kmh} km/h`,
            'Flux libre': `${seg.free_flow_speed_kmh} km/h`,
            Saturation: `${Math.round(seg.congestion_ratio * 100)}%`,
            État: seg.road_closure ? 'FERMÉE' : seg.congestion_level
          }
        });
      }
    };

    const onParkingClick = (e: maplibregl.MapLayerMouseEvent) => {
      const f = e.features?.[0];
      if (!f?.properties) return;
      const p = dataRef.current.parkings.find((x) => String(x.osm_id) === String(f.properties.osm_id));
      new maplibregl.Popup({ closeButton: true })
        .setLngLat(e.lngLat)
        .setHTML(
          `<div style="font-family:sans-serif;font-size:12px;color:#0f172a;">
            <strong>${escapeHtml(f.properties.name)}</strong><br/>
            ${escapeHtml(f.properties.status)}<br/>
            Capacité OSM: <b>${escapeHtml(f.properties.capacity)}</b><br/>
            <span style="font-size:10px;color:#475569;">Disponibilité live: Non raccordée (REAL OSM)</span>
          </div>`
        )
        .addTo(map);
      if (p) {
        selectCbRef.current?.({
          type: 'parking',
          title: p.name || `Parking OSM #${p.osm_id}`,
          subtitle: f.properties.status,
          parking: p,
          metrics: {
            'Capacité OSM': String(p.capacity ?? 'N/C'),
            'Disponibilité live': 'Non raccordée'
          }
        });
      }
    };

    const onIncidentClick = (e: maplibregl.MapLayerMouseEvent) => {
      const f = e.features?.[0];
      if (!f?.properties) return;
      new maplibregl.Popup({ closeButton: true })
        .setLngLat(e.lngLat)
        .setHTML(
          `<div style="font-family:sans-serif;font-size:12px;color:#0f172a;">
            <strong style="color:#e11d48;">${escapeHtml(f.properties.title)}</strong><br/>
            ${escapeHtml(f.properties.desc || '')}<br/>
            <span style="font-size:10px;color:#475569;">Origine: ${escapeHtml(f.properties.origin)}</span>
          </div>`
        )
        .addTo(map);
      selectCbRef.current?.({
        type: 'incident',
        title: f.properties.title,
        subtitle: f.properties.desc
      });
    };

    const onRoundaboutClick = (e: maplibregl.MapLayerMouseEvent) => {
      const f = e.features?.[0];
      if (!f?.properties) return;
      new maplibregl.Popup({ closeButton: true })
        .setLngLat(e.lngLat)
        .setHTML(
          `<div style="font-family:sans-serif;font-size:12px;color:#0f172a;">
            <strong>${escapeHtml(f.properties.name)}</strong><br/>
            Type OSM: ${escapeHtml(f.properties.highway)}<br/>
            <span style="font-size:10px;color:#475569;">Intersection réelle (${e.lngLat.lat.toFixed(4)}, ${e.lngLat.lng.toFixed(4)})</span>
          </div>`
        )
        .addTo(map);
      selectCbRef.current?.({
        type: 'intersection',
        title: f.properties.name,
        subtitle: `Carrefour OSM · ${f.properties.highway}`
      });
    };

    const onTransitLineClick = (e: maplibregl.MapLayerMouseEvent) => {
      const f = e.features?.[0];
      if (!f?.properties) return;
      new maplibregl.Popup({ closeButton: true, maxWidth: '280px' })
        .setLngLat(e.lngLat)
        .setHTML(
          `<div style="font-family:sans-serif;font-size:12px;color:#0f172a;">
            <span style="display:inline-block;padding:1px 6px;border-radius:4px;font-size:10px;font-weight:800;color:#fff;background:${escapeHtml(f.properties.color)}">${escapeHtml(f.properties.route_short_name)}</span>
            <strong style="margin-left:4px;">${escapeHtml(f.properties.mode_label)}</strong><br/>
            <div style="margin-top:3px;font-weight:600;">${escapeHtml(f.properties.route_long_name)}</div>
            <div style="font-size:11px;color:#334155;">Sens : <b>${escapeHtml(f.properties.direction_label)}</b> (${escapeHtml(f.properties.headsign)})</div>
            <div style="font-size:10px;color:#475569;">Fréquence GTFS : ${escapeHtml(f.properties.headway)}</div>
          </div>`
        )
        .addTo(map);
    };

    const onStationClick = (e: maplibregl.MapLayerMouseEvent) => {
      const f = e.features?.[0];
      if (!f?.properties) return;
      new maplibregl.Popup({ closeButton: true, maxWidth: '260px' })
        .setLngLat(e.lngLat)
        .setHTML(
          `<div style="font-family:sans-serif;font-size:12px;color:#0f172a;">
            <strong>Station ${escapeHtml(f.properties.name)}</strong><br/>
            Lignes : <b>${escapeHtml(f.properties.lines_label || 'Réseau Casatramway')}</b><br/>
            <span style="font-size:10px;color:#475569;">Arrêt GTFS officiel Casablanca</span>
          </div>`
        )
        .addTo(map);
    };

    const onTransitVehicleClick = (e: maplibregl.MapLayerMouseEvent) => {
      const f = e.features?.[0];
      if (!f?.properties) return;
      new maplibregl.Popup({ closeButton: true, maxWidth: '280px' })
        .setLngLat(e.lngLat)
        .setHTML(
          `<div style="font-family:sans-serif;font-size:12px;color:#0f172a;">
            <span style="display:inline-block;padding:1px 6px;border-radius:4px;font-size:10px;font-weight:800;color:#fff;background:${escapeHtml(f.properties.color)}">${escapeHtml(f.properties.route)}</span>
            <strong style="margin-left:4px;">${escapeHtml(f.properties.mode_label)}</strong><br/>
            Direction : <b>${escapeHtml(f.properties.direction_label)}</b> (${escapeHtml(f.properties.headsign)})<br/>
            Station proche : <b>${escapeHtml(f.properties.nearest_station)}</b><br/>
            Fréquence GTFS : ${escapeHtml(f.properties.headway_min)} min<br/>
            <span style="display:inline-block;margin-top:4px;font-size:10px;font-weight:700;color:#b45309;background:#fef3c7;padding:1px 5px;border-radius:4px;">${escapeHtml(f.properties.data_origin)}</span>
          </div>`
        )
        .addTo(map);
    };

    map.on('click', 'lyr-traffic-roads', onRoadClick);
    map.on('click', 'lyr-parkings', onParkingClick);
    map.on('click', 'lyr-incidents', onIncidentClick);
    map.on('click', 'lyr-roundabouts', onRoundaboutClick);
    map.on('click', 'lyr-transit-lines-aller', onTransitLineClick);
    map.on('click', 'lyr-transit-lines-retour', onTransitLineClick);
    map.on('click', 'lyr-transit-stations', onStationClick);
    map.on('click', 'lyr-transit-vehicles', onTransitVehicleClick);

    const interactiveIds = [
      'lyr-traffic-roads',
      'lyr-parkings',
      'lyr-incidents',
      'lyr-roundabouts',
      'lyr-transit-lines-aller',
      'lyr-transit-lines-retour',
      'lyr-transit-stations',
      'lyr-transit-vehicles'
    ];
    const onEnter = () => { map.getCanvas().style.cursor = 'pointer'; };
    const onLeave = () => { map.getCanvas().style.cursor = ''; };
    interactiveIds.forEach((lid) => {
      map.on('mouseenter', lid, onEnter);
      map.on('mouseleave', lid, onLeave);
    });

    return () => {
      map.off('click', 'lyr-traffic-roads', onRoadClick);
      map.off('click', 'lyr-parkings', onParkingClick);
      map.off('click', 'lyr-incidents', onIncidentClick);
      map.off('click', 'lyr-roundabouts', onRoundaboutClick);
      map.off('click', 'lyr-transit-lines-aller', onTransitLineClick);
      map.off('click', 'lyr-transit-lines-retour', onTransitLineClick);
      map.off('click', 'lyr-transit-stations', onStationClick);
      map.off('click', 'lyr-transit-vehicles', onTransitVehicleClick);
      interactiveIds.forEach((lid) => {
        map.off('mouseenter', lid, onEnter);
        map.off('mouseleave', lid, onLeave);
      });
    };
  }, [styleLoadedSeq]);

  // 5. Update GeoJSON Data & Custom Layers on style/data change
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;

    const riskMap = new Map<string, RoadRiskSegment>();
    roadRisks.forEach((r) => riskMap.set(r.road_name, r));

    // Real 3D OSM Buildings extrusion (when protomaps vector source is loaded in Dark, Classic or Hybrid Satellite)
    try {
      const style = map.getStyle();
      const hasProtomaps = style?.sources && 'protomaps' in style.sources;
      const beforeSymbol = (style?.layers || []).find((l: any) => l.type === 'symbol')?.id;
      if (hasProtomaps && !map.getLayer('casa-3d-buildings')) {
        map.addLayer(
          {
            id: 'casa-3d-buildings',
            source: 'protomaps',
            'source-layer': 'buildings',
            type: 'fill-extrusion',
            minzoom: 13.5,
            paint: {
              'fill-extrusion-color':
                basemap === 'dark' ? '#172542' : basemap === 'satellite' ? '#38bdf8' : '#cbd5e1',
              'fill-extrusion-height': ['coalesce', ['get', 'height'], 14],
              'fill-extrusion-base': ['coalesce', ['get', 'min_height'], 0],
              'fill-extrusion-opacity':
                viewDimension === '3d' && toggles.showBuildings3D ? (basemap === 'satellite' ? 0.35 : 0.7) : 0
            }
          },
          beforeSymbol
        );
      } else if (map.getLayer('casa-3d-buildings')) {
        map.setPaintProperty(
          'casa-3d-buildings',
          'fill-extrusion-opacity',
          viewDimension === '3d' && toggles.showBuildings3D ? (basemap === 'satellite' ? 0.35 : 0.7) : 0
        );
      }
    } catch {
      // Ignore on pure raster terrain mode
    }

    const upsertSource = (id: string, data: GeoJSON.GeoJSON) => {
      const existing = map.getSource(id) as maplibregl.GeoJSONSource | undefined;
      if (existing) existing.setData(data);
      else map.addSource(id, { type: 'geojson', data });
    };

    // Air Quality Heat Layer
    const aqFeatures: GeoJSON.Feature[] =
      mode === 'air_quality'
        ? Object.entries(CASABLANCA_COMMUNE_CENTROIDS).map(([name, pt]) => ({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [pt.lon, pt.lat] },
            properties: { commune: name, aqi: airQualityAqi ?? 28 }
          }))
        : [];
    upsertSource('src-air-quality', { type: 'FeatureCollection', features: aqFeatures });
    if (!map.getLayer('lyr-air-heat')) {
      map.addLayer({
        id: 'lyr-air-heat',
        type: 'heatmap',
        source: 'src-air-quality',
        paint: {
          'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 10, 32, 15, 68],
          'heatmap-opacity': 0.52,
          'heatmap-color': [
            'interpolate',
            ['linear'],
            ['heatmap-density'],
            0, 'rgba(6,182,212,0)',
            0.35, 'rgba(6,182,212,0.45)',
            0.7, 'rgba(245,158,11,0.65)',
            1, 'rgba(244,63,94,0.8)'
          ]
        }
      });
    }

    // Real OSM Secondary/Primary Edges
    const graphEdgeFeatures: GeoJSON.Feature[] =
      toggles.showOsmGraph && roadGraph?.edges
        ? roadGraph.edges.map((e) => ({
            type: 'Feature',
            geometry: {
              type: 'LineString',
              coordinates: e.coordinates.map(([lat, lon]) => [lon, lat])
            },
            properties: { name: e.name, highway: e.highway }
          }))
        : [];
    upsertSource('src-osm-graph', { type: 'FeatureCollection', features: graphEdgeFeatures });
    if (!map.getLayer('lyr-osm-graph')) {
      map.addLayer({
        id: 'lyr-osm-graph',
        type: 'line',
        source: 'src-osm-graph',
        paint: { 'line-color': '#38bdf8', 'line-width': 1.3, 'line-opacity': 0.3 }
      });
    }

    // Real OSM Roundabouts & Intersections
    const roundaboutFeatures: GeoJSON.Feature[] =
      toggles.showRoundabouts && roadGraph?.roundabouts
        ? roadGraph.roundabouts.map((r) => ({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [r.lon, r.lat] },
            properties: { id: r.id, name: r.name, highway: r.highway }
          }))
        : [];
    upsertSource('src-roundabouts', { type: 'FeatureCollection', features: roundaboutFeatures });
    if (!map.getLayer('lyr-roundabouts')) {
      map.addLayer({
        id: 'lyr-roundabouts',
        type: 'circle',
        source: 'src-roundabouts',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 2.5, 15, 5],
          'circle-color': '#0ea5e9',
          'circle-stroke-width': 1,
          'circle-stroke-color': '#ffffff',
          'circle-opacity': 0.8
        }
      });
    }

    // Traffic Corridors
    const roadFeatures: GeoJSON.Feature[] = toggles.showTrafficFlow
      ? segments
          .filter((s) => s.coordinates && s.coordinates.length >= 2)
          .map((seg) => ({
            type: 'Feature',
            geometry: { type: 'LineString', coordinates: seg.coordinates.map(([lat, lon]) => [lon, lat]) },
            properties: {
              segment_id: seg.segment_id,
              road_name: seg.road_name,
              color: computeSegmentColor(seg, mode, riskMap, airQualityAqi),
              width: seg.road_closure ? 6.5 : mode === 'congestion' ? 4 + seg.congestion_ratio * 3.5 : 4.2,
              speed: seg.current_speed_kmh,
              free_flow: seg.free_flow_speed_kmh,
              congestion_pct: Math.round(seg.congestion_ratio * 100),
              level: seg.road_closure ? 'FERMÉE' : seg.congestion_level,
              source_type: seg.source_type
            }
          }))
      : [];
    upsertSource('src-traffic-roads', { type: 'FeatureCollection', features: roadFeatures });

    if (!map.getLayer('lyr-traffic-casing')) {
      map.addLayer({
        id: 'lyr-traffic-casing',
        type: 'line',
        source: 'src-traffic-roads',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['+', ['get', 'width'], 3.5],
          'line-opacity': 0.24,
          'line-blur': 2.5
        }
      });
    }
    if (!map.getLayer('lyr-traffic-roads')) {
      map.addLayer({
        id: 'lyr-traffic-roads',
        type: 'line',
        source: 'src-traffic-roads',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['get', 'width'],
          'line-opacity': 0.92
        }
      });
    }

    // Alternative Detours
    const detourFeatures: GeoJSON.Feature[] = detourPolylines
      .filter((p) => p.length >= 2)
      .map((poly, idx) => ({
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: poly.map(([lat, lon]) => [lon, lat]) },
        properties: { idx: idx + 1 }
      }));
    upsertSource('src-detours', { type: 'FeatureCollection', features: detourFeatures });
    if (!map.getLayer('lyr-detours')) {
      map.addLayer({
        id: 'lyr-detours',
        type: 'line',
        source: 'src-detours',
        paint: { 'line-color': '#00f0ff', 'line-width': 4, 'line-dasharray': [2, 1.5], 'line-opacity': 0.92 }
      });
    }

    // Hiérarchie Réseau Routier OSM (Autoroutes, Voies rapides, Principales, Secondaires)
    const osmRoadFeatures: GeoJSON.Feature[] = [];
    const pushOsmRoads = (
      ways: TransitNetwork['motorways'],
      enabled: boolean,
      color: string,
      width: number,
      cat: string
    ) => {
      if (!enabled || !ways) return;
      for (const w of ways) {
        if (!w.coordinates || w.coordinates.length < 2) continue;
        osmRoadFeatures.push({
          type: 'Feature',
          geometry: { type: 'LineString', coordinates: w.coordinates.map(([lat, lon]) => [lon, lat]) },
          properties: { name: w.name || cat, color, width, cat }
        });
      }
    };
    pushOsmRoads(transit?.motorways, infraLayers.roads.motorways, '#ef4444', 4.2, 'Autoroute');
    pushOsmRoads(transit?.trunk_roads, infraLayers.roads.trunk, '#f97316', 3.0, 'Voie rapide');
    pushOsmRoads(transit?.primary_roads, infraLayers.roads.primary, '#eab308', 2.1, 'Route principale');
    pushOsmRoads(transit?.secondary_roads, infraLayers.roads.secondary, '#38bdf8', 1.5, 'Route secondaire');

    upsertSource('src-osm-roads-hierarchy', { type: 'FeatureCollection', features: osmRoadFeatures });
    if (!map.getLayer('lyr-osm-roads-hierarchy')) {
      map.addLayer({
        id: 'lyr-osm-roads-hierarchy',
        type: 'line',
        source: 'src-osm-roads-hierarchy',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['get', 'width'],
          'line-opacity': 0.78
        }
      });
    }

    // Transit GTFS Routes (T1-T4 & BW1-BW2) avec différenciation Aller / Retour
    const allerFeatures: GeoJSON.Feature[] = [];
    const retourFeatures: GeoJSON.Feature[] = [];
    if (toggles.showTransit && transit?.lines) {
      transit.lines.forEach((line) => {
        const key = (line.route_id || line.route_short_name) as TransitLineKey;
        if (!infraLayers.lines[key]) return;
        const color = line.route_color?.startsWith('#') ? line.route_color : `#${line.route_color || '0284c7'}`;
        const modeLabel = line.mode_type === 'busway' || key.startsWith('BW') ? 'Casabusway' : 'Casatramway';
        const headway = line.headway_info
          ? `${line.headway_info.min_headway_min}–${line.headway_info.max_headway_min} min`
          : 'Planifié GTFS';
        const dirs = getLineDirections(line);
        dirs.forEach((d) => {
          if (!d.coords || d.coords.length < 2) return;
          const feat: GeoJSON.Feature = {
            type: 'Feature',
            geometry: { type: 'LineString', coordinates: d.coords.map(([lat, lon]) => [lon, lat]) },
            properties: {
              route_id: key,
              route_short_name: line.route_short_name,
              route_long_name: line.route_long_name,
              mode_label: modeLabel,
              direction_label: d.label,
              headsign: d.headsign,
              headway,
              color
            }
          };
          if (d.directionId === 1) retourFeatures.push(feat);
          else allerFeatures.push(feat);
        });
      });
    }
    upsertSource('src-transit-lines-aller', { type: 'FeatureCollection', features: allerFeatures });
    if (!map.getLayer('lyr-transit-lines-aller')) {
      map.addLayer({
        id: 'lyr-transit-lines-aller',
        type: 'line',
        source: 'src-transit-lines-aller',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': mode === 'public_transport' ? 4.8 : 3.2,
          'line-opacity': 0.94
        }
      });
    }

    upsertSource('src-transit-lines-retour', { type: 'FeatureCollection', features: retourFeatures });
    if (!map.getLayer('lyr-transit-lines-retour')) {
      map.addLayer({
        id: 'lyr-transit-lines-retour',
        type: 'line',
        source: 'src-transit-lines-retour',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': mode === 'public_transport' ? 3.8 : 2.5,
          'line-dasharray': [2.2, 1.4],
          'line-opacity': 0.86
        }
      });
    }

    const transitStationFeatures: GeoJSON.Feature[] =
      toggles.showTransit && infraLayers.stations && transit?.stations
        ? transit.stations.map((st) => ({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [st.stop_lon, st.stop_lat] },
            properties: {
              name: st.stop_name,
              lines_label: st.lines?.length ? st.lines.join(' · ') : 'Réseau Casa Transport'
            }
          }))
        : [];
    upsertSource('src-transit-stations', { type: 'FeatureCollection', features: transitStationFeatures });
    if (!map.getLayer('lyr-transit-stations')) {
      map.addLayer({
        id: 'lyr-transit-stations',
        type: 'circle',
        source: 'src-transit-stations',
        minzoom: 11,
        paint: {
          'circle-radius': mode === 'public_transport' ? 4.8 : 3.5,
          'circle-color': '#ffffff',
          'circle-stroke-width': 1.8,
          'circle-stroke-color': '#0284c7'
        }
      });
    }
    if (!map.getLayer('lyr-transit-station-labels')) {
      map.addLayer({
        id: 'lyr-transit-station-labels',
        type: 'symbol',
        source: 'src-transit-stations',
        minzoom: 13.5,
        layout: {
          'text-field': ['get', 'name'],
          'text-size': 10.5,
          'text-offset': [0, 1.1],
          'text-anchor': 'top',
          'text-allow-overlap': false
        },
        paint: {
          'text-color': basemap === 'classic' ? '#0f172a' : '#fef08a',
          'text-halo-color': basemap === 'classic' ? '#ffffff' : '#050914',
          'text-halo-width': 1.6
        }
      });
    }

    // Véhicules Tramway & Busway orientés selon la direction du tracé GTFS
    if (!map.hasImage('transit-arrow-glyph')) {
      const sz = 28;
      const c = document.createElement('canvas');
      c.width = sz;
      c.height = sz;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(sz / 2, 2);
        ctx.lineTo(sz - 5, sz - 5);
        ctx.lineTo(sz / 2, sz - 10);
        ctx.lineTo(5, sz - 5);
        ctx.closePath();
        ctx.fill();
        map.addImage('transit-arrow-glyph', ctx.getImageData(0, 0, sz, sz));
      }
    }
    const initTransitVeh = computeSimulatedTransitVehicles(transit || null, infraLayers, 0);
    upsertSource('src-transit-vehicles', {
      type: 'FeatureCollection',
      features: toggles.showTransit
        ? initTransitVeh.map((v) => ({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [v.lon, v.lat] },
            properties: {
              route: v.routeShortName,
              mode_label: v.modeType === 'busway' ? 'Busway' : 'Tramway',
              direction_label: v.directionLabel,
              headsign: v.headsign,
              nearest_station: v.nearestStation,
              headway_min: v.headwayMin,
              color: v.color,
              bearing: v.bearingDeg,
              data_origin: v.dataOrigin
            }
          }))
        : []
    });
    if (!map.getLayer('lyr-transit-vehicles-halo')) {
      map.addLayer({
        id: 'lyr-transit-vehicles-halo',
        type: 'circle',
        source: 'src-transit-vehicles',
        paint: {
          'circle-radius': 9,
          'circle-color': ['get', 'color'],
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff',
          'circle-opacity': 0.95
        }
      });
    }
    if (!map.getLayer('lyr-transit-vehicles')) {
      map.addLayer({
        id: 'lyr-transit-vehicles',
        type: 'symbol',
        source: 'src-transit-vehicles',
        layout: {
          'icon-image': 'transit-arrow-glyph',
          'icon-size': 0.52,
          'icon-rotate': ['get', 'bearing'],
          'icon-rotation-alignment': 'map',
          'icon-allow-overlap': true,
          'text-field': ['get', 'route'],
          'text-size': 9,
          'text-offset': [0, -1.4],
          'text-allow-overlap': false
        },
        paint: {
          'text-color': '#ffffff',
          'text-halo-color': '#050914',
          'text-halo-width': 1.4
        }
      });
    }

    // Parkings OSM
    const parkingFeatures: GeoJSON.Feature[] =
      toggles.showParkings && parkings.length
        ? parkings.map((p) => {
            const capKnown = typeof p.capacity === 'number' && p.capacity > 0;
            return {
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [p.lon, p.lat] },
              properties: {
                osm_id: String(p.osm_id),
                name: p.name || `Parking OSM #${p.osm_id}`,
                capacity: p.capacity ?? 'Non renseignée',
                color: capKnown ? '#10b981' : '#38bdf8',
                status: capKnown ? 'Capacité OSM connue' : 'Capacité OSM inconnue'
              }
            };
          })
        : [];
    upsertSource('src-parkings', { type: 'FeatureCollection', features: parkingFeatures });
    if (!map.getLayer('lyr-parkings')) {
      map.addLayer({
        id: 'lyr-parkings',
        type: 'circle',
        source: 'src-parkings',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 4.5, 16, 8],
          'circle-color': ['get', 'color'],
          'circle-stroke-width': 1.5,
          'circle-stroke-color': '#ffffff'
        }
      });
    }

    // Incidents & Citizen Reports
    const incidentFeatures: GeoJSON.Feature[] = [];
    if (toggles.showIncidents) {
      incidents.forEach((inc) => {
        if (inc.coordinates?.[0]) {
          incidentFeatures.push({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [inc.coordinates[0][1], inc.coordinates[0][0]] },
            properties: {
              title: inc.road_name || 'Incident Trafic',
              desc: inc.description,
              origin: inc.source_type
            }
          });
        }
      });
      citizenReports.forEach((rep) => {
        incidentFeatures.push({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [rep.longitude, rep.latitude] },
          properties: {
            title: `${rep.report_type} — ${rep.road_name || 'Casablanca'}`,
            desc: rep.description || 'Signalement citoyen actif',
            origin: 'REAL'
          }
        });
      });
    }
    upsertSource('src-incidents', { type: 'FeatureCollection', features: incidentFeatures });
    if (!map.getLayer('lyr-incidents')) {
      map.addLayer({
        id: 'lyr-incidents',
        type: 'circle',
        source: 'src-incidents',
        paint: {
          'circle-radius': 7.5,
          'circle-color': '#f43f5e',
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff',
          'circle-opacity': 0.92
        }
      });
    }

    // Vehicles
    upsertSource('src-vehicles', { type: 'FeatureCollection', features: [] });
    if (!map.getLayer('lyr-vehicles')) {
      map.addLayer({
        id: 'lyr-vehicles',
        type: 'circle',
        source: 'src-vehicles',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 2.5, 15, 4.5],
          'circle-color': ['get', 'color'],
          'circle-stroke-width': 1,
          'circle-stroke-color': '#050914'
        }
      });
    }

    const tracks: VehicleTrack[] = [];
    if (toggles.showVehicles && toggles.showTrafficFlow) {
      segments.forEach((seg) => {
        if (!seg.coordinates || seg.coordinates.length < 2) return;
        const coordsLonLat = seg.coordinates.map(([lat, lon]) => [lon, lat] as [number, number]);
        const count = seg.road_closure ? 2 : Math.max(2, Math.min(7, Math.round(2 + seg.congestion_ratio * 5)));
        const speedNorm = seg.road_closure ? 0 : Math.max(0.02, (seg.current_speed_kmh / 95) * 0.14);
        const col = seg.road_closure ? '#f43f5e' : seg.congestion_ratio >= 0.45 ? '#fbbf24' : '#67e8f9';
        for (let k = 0; k < count; k++) {
          tracks.push({
            coords: coordsLonLat,
            progress: k / count,
            speedFactor: speedNorm,
            color: col,
            stopped: seg.road_closure || seg.current_speed_kmh <= 2
          });
        }
      });
    }
    vehiclesRef.current = tracks;
  }, [styleLoadedSeq, segments, incidents, citizenReports, transit, parkings, roadRisks, roadGraph, airQualityAqi, mode, detourPolylines, toggles, basemap, viewDimension, infraLayers]);

  // 6. Integrated-GPU Friendly Animation Loop (~24 FPS, skips when paused)
  useEffect(() => {
    if (!webglOk) return;
    let rafId = 0;
    let lastTick = performance.now();
    let lastDraw = 0;
    let lastTransitUpdate = 0;

    const step = (now: number) => {
      rafId = requestAnimationFrame(step);
      if (!playRef.current || now - lastDraw < 42) return;
      lastDraw = now;

      const dt = Math.min((now - lastTick) / 1000, 0.15);
      lastTick = now;

      const map = mapRef.current;
      const src = map?.getSource('src-vehicles') as maplibregl.GeoJSONSource | undefined;
      const tracks = vehiclesRef.current;
      if (src && tracks.length) {
        const mult = speedRef.current;
        const features: GeoJSON.Feature[] = [];
        for (let i = 0; i < tracks.length; i++) {
          const t = tracks[i];
          if (!t.stopped && mult > 0) {
            t.progress = (t.progress + t.speedFactor * mult * dt) % 1;
          }
          const fIdx = t.progress * (t.coords.length - 1);
          const i0 = Math.min(Math.floor(fIdx), t.coords.length - 2);
          const frac = fIdx - i0;
          const p0 = t.coords[i0];
          const p1 = t.coords[i0 + 1];
          features.push({
            type: 'Feature',
            geometry: {
              type: 'Point',
              coordinates: [p0[0] + (p1[0] - p0[0]) * frac, p0[1] + (p1[1] - p0[1]) * frac]
            },
            properties: { color: t.color }
          });
        }
        src.setData({ type: 'FeatureCollection', features });
      }

      if (map && now - lastTransitUpdate >= 450) {
        lastTransitUpdate = now;
        const tSrc = map.getSource('src-transit-vehicles') as maplibregl.GeoJSONSource | undefined;
        if (tSrc) {
          const simList = computeSimulatedTransitVehicles(
            dataRef.current.transit || null,
            dataRef.current.infraLayers,
            (now / 1000) * Math.max(0.5, speedRef.current)
          );
          tSrc.setData({
            type: 'FeatureCollection',
            features: simList.map((v) => ({
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [v.lon, v.lat] },
              properties: {
                route: v.routeShortName,
                mode_label: v.modeType === 'busway' ? 'Busway' : 'Tramway',
                direction_label: v.directionLabel,
                headsign: v.headsign,
                nearest_station: v.nearestStation,
                headway_min: v.headwayMin,
                color: v.color,
                bearing: v.bearingDeg,
                data_origin: v.dataOrigin
              }
            }))
          });
        }
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [webglOk]);

  if (!webglOk) {
    return (
      <TrafficMap
        segments={segments}
        incidents={incidents}
        transit={transit || null}
        citizenReports={citizenReports}
        heightClass={heightClass}
        onSelectSegment={(seg) =>
          onSelectEntity?.(seg ? { type: 'road', title: seg.road_name, segment: seg } : null)
        }
      />
    );
  }

  return (
    <div className={`relative w-full overflow-hidden rounded-2xl bg-[#0b1220] ${heightClass}`}>
      <div ref={containerRef} className="h-full w-full" aria-label="Carte Géographique Interactive Casablanca" />

      {/* Integrated Search Input for Streets, Boulevards & Neighborhoods */}
      {showSearchBar && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 w-64 sm:w-80 pointer-events-auto">
          <div className="flex items-center rounded-xl border border-slate-200/80 dark:border-white/15 bg-white/92 dark:bg-[#070d1c]/90 backdrop-blur-xl px-2.5 py-1.5 shadow-lg">
            <Search className="h-3.5 w-3.5 text-sky-500 dark:text-cyan-400 shrink-0 mr-2" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setShowDropdown(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setShowDropdown(true);
              }}
              placeholder="Rechercher rue, avenue, quartier..."
              className="w-full bg-transparent text-[11px] font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchResults([]);
                  setShowDropdown(false);
                }}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {showDropdown && searchResults.length > 0 && (
            <div className="mt-1 rounded-xl border border-slate-200 dark:border-white/15 bg-white/95 dark:bg-[#070d1c]/95 backdrop-blur-xl shadow-2xl overflow-hidden max-h-52 overflow-y-auto">
              {searchResults.map((loc, idx) => (
                <button
                  key={`${loc.lat}-${loc.lon}-${idx}`}
                  type="button"
                  onClick={() => {
                    setShowDropdown(false);
                    setSearchQuery(loc.name);
                    mapRef.current?.flyTo({ center: [loc.lon, loc.lat], zoom: 15, duration: 900 });
                    if (mapRef.current) {
                      new maplibregl.Popup({ closeButton: true })
                        .setLngLat([loc.lon, loc.lat])
                        .setHTML(`<div style="font-family:sans-serif;font-size:12px;color:#0f172a;"><strong>${escapeHtml(loc.name)}</strong><br/><span style="font-size:10px;color:#475569;">${escapeHtml(loc.display_name)}</span></div>`)
                        .addTo(mapRef.current);
                    }
                  }}
                  className="w-full text-left px-3 py-2 text-[11px] hover:bg-sky-50 dark:hover:bg-white/10 border-b border-slate-100 dark:border-white/5 last:border-0"
                >
                  <div className="font-bold text-slate-900 dark:text-white truncate">{loc.name}</div>
                  <div className="text-[10px] text-slate-400 truncate">{loc.display_name}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Gestionnaire de Couches Transport & Réseau Routier */}
      <div className="absolute top-3 right-12 z-30 flex flex-col items-end pointer-events-auto">
        <button
          type="button"
          onClick={() => setShowLayerMgr((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold backdrop-blur-xl shadow-lg transition-all ${
            showLayerMgr
              ? 'border-cyan-400 bg-cyan-500 text-slate-950'
              : 'border-slate-200/80 dark:border-white/15 bg-white/92 dark:bg-[#070d1c]/90 text-slate-800 dark:text-slate-100'
          }`}
          title="Gérer les lignes Tramway/Busway, véhicules & réseau routier"
        >
          <Layers className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Couches T1-BW2 & Routes</span>
          <span className="sm:hidden">Couches</span>
        </button>

        {showLayerMgr && (
          <MapLayerManager
            layers={infraLayers}
            onChange={setInfraLayers}
            onClose={() => setShowLayerMgr(false)}
            transit={transit}
            onFocusLocation={(lat, lon) => mapRef.current?.flyTo({ center: [lon, lat], zoom: 14.5, duration: 900 })}
            realGpsAvailable={Boolean(transit?.real_gps_available)}
            className="mt-1.5"
          />
        )}
      </div>
    </div>
  );
};
