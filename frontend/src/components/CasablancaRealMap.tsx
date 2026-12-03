import React, { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  TrafficSegment,
  IncidentItem,
  TransitNetwork,
  CitizenReportItem,
  ParkingItem,
  RoadRiskSegment,
  RoadGraphResponse
} from '../types';
import type { TwinVisualMode, TwinSelectionEvent } from '../config/twinProjection';
import { CASABLANCA_COMMUNE_CENTROIDS } from '../config/casablancaCommunes';
import { TrafficMap } from './TrafficMap';

export type RealBasemapId = 'dark_vector' | 'voyager_vector' | 'osm_raster' | 'satellite_raster';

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

function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}

function getStyleSpec(basemap: RealBasemapId): string | maplibregl.StyleSpecification {
  if (basemap === 'dark_vector') {
    return 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';
  }
  if (basemap === 'voyager_vector') {
    return 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json';
  }
  if (basemap === 'satellite_raster') {
    return {
      version: 8,
      sources: {
        esri_sat: {
          type: 'raster',
          tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
          tileSize: 256,
          attribution: '&copy; Esri, Maxar, Earthstar Geographics'
        }
      },
      layers: [{ id: 'esri-sat-base', type: 'raster', source: 'esri_sat', maxzoom: 18 }]
    };
  }
  return {
    version: 8,
    sources: {
      osm_std: {
        type: 'raster',
        tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
        tileSize: 256,
        attribution: '&copy; OpenStreetMap contributors'
      }
    },
    layers: [{ id: 'osm-std-base', type: 'raster', source: 'osm_std', maxzoom: 19 }]
  };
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
  basemap = 'dark_vector',
  viewDimension = '2d',
  cameraFocus,
  resetSignal = 0,
  isPlaying = true,
  speedMultiplier = 1,
  detourPolylines = [],
  layerToggles,
  heightClass = 'h-[580px]',
  onSelectEntity
}) => {
  const [webglOk] = useState<boolean>(() => hasWebGL());
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [styleLoadedSeq, setStyleLoadedSeq] = useState(0);

  const toggles = useMemo<RealMapLayerToggles>(
    () => ({
      ...DEFAULT_TOGGLES,
      ...layerToggles,
      showParkings: layerToggles?.showParkings ?? (mode === 'parking'),
      showTransit: layerToggles?.showTransit ?? (mode === 'public_transport' || mode === 'live_traffic')
    }),
    [layerToggles, mode]
  );

  const playRef = useRef(isPlaying);
  const speedRef = useRef(speedMultiplier);
  const selectCbRef = useRef(onSelectEntity);
  playRef.current = isPlaying;
  speedRef.current = speedMultiplier;
  selectCbRef.current = onSelectEntity;

  interface VehicleTrack {
    coords: [number, number][]; // [lon, lat]
    progress: number;
    speedFactor: number;
    color: string;
    stopped: boolean;
  }
  const vehiclesRef = useRef<VehicleTrack[]>([]);

  // 1. Initialize MapLibre GL real geographic map centered strictly on Casablanca
  useEffect(() => {
    if (!webglOk || !containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: getStyleSpec(basemap),
      center: [-7.5898, 33.5731], // Casablanca [lon, lat]
      zoom: 12.2,
      minZoom: 2,
      maxZoom: 19,
      pitch: viewDimension === '3d' ? 52 : 0,
      bearing: viewDimension === '3d' ? -16 : 0,
      antialias: true
    });

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
    map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');

    map.on('style.load', () => {
      setStyleLoadedSeq((s) => s + 1);
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [webglOk]);

  // 2. Switch basemap style cleanly
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setStyle(getStyleSpec(basemap));
  }, [basemap]);

  // 3. Smooth 2D (pitch 0) <-> 3D tilted (pitch 54) + focus presets + reset
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (cameraFocus) {
      map.easeTo({
        center: [cameraFocus.lon, cameraFocus.lat],
        zoom: cameraFocus.zoom ?? 14.2,
        pitch: viewDimension === '3d' ? 54 : 0,
        bearing: viewDimension === '3d' ? -16 : 0,
        duration: 850
      });
    } else {
      map.easeTo({
        center: [-7.5898, 33.5731],
        zoom: 12.2,
        pitch: viewDimension === '3d' ? 52 : 0,
        bearing: viewDimension === '3d' ? -16 : 0,
        duration: 750
      });
    }
  }, [viewDimension, cameraFocus, resetSignal]);

  // 4. Add/Update Real Geographic Sources & Layers whenever style reloads or data/mode changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;

    const riskMap = new Map<string, RoadRiskSegment>();
    roadRisks.forEach((r) => riskMap.set(r.road_name, r));

    // A. Real OSM 3D Buildings extrusion when vector style has 'protomaps' buildings
    try {
      const style = map.getStyle();
      const hasProtomaps = style?.sources && 'protomaps' in style.sources;
      if (hasProtomaps && !map.getLayer('casa-3d-buildings')) {
        map.addLayer({
          id: 'casa-3d-buildings',
          source: 'protomaps',
          'source-layer': 'buildings',
          type: 'fill-extrusion',
          minzoom: 13,
          paint: {
            'fill-extrusion-color': basemap === 'dark_vector' ? '#172542' : '#cbd5e1',
            'fill-extrusion-height': ['coalesce', ['get', 'height'], 14],
            'fill-extrusion-base': ['coalesce', ['get', 'min_height'], 0],
            'fill-extrusion-opacity': viewDimension === '3d' && toggles.showBuildings3D ? 0.72 : 0
          }
        });
      } else if (map.getLayer('casa-3d-buildings')) {
        map.setPaintProperty(
          'casa-3d-buildings',
          'fill-extrusion-opacity',
          viewDimension === '3d' && toggles.showBuildings3D ? 0.72 : 0
        );
      }
    } catch {
      // ignore if raster basemap
    }

    const upsertSource = (id: string, data: GeoJSON.GeoJSON) => {
      const existing = map.getSource(id) as maplibregl.GeoJSONSource | undefined;
      if (existing) existing.setData(data);
      else map.addSource(id, { type: 'geojson', data });
    };

    // B. Air Quality Geographic Heatmap (Commune observations / CAMS)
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
          'heatmap-opacity': 0.55,
          'heatmap-color': [
            'interpolate',
            ['linear'],
            ['heatmap-density'],
            0,
            'rgba(6,182,212,0)',
            0.35,
            'rgba(6,182,212,0.45)',
            0.7,
            'rgba(245,158,11,0.65)',
            1,
            'rgba(244,63,94,0.8)'
          ]
        }
      });
    }

    // C. Real OSM Secondary/Primary Network & Roundabouts (casablanca_road_graph.json)
    const graphEdgeFeatures: GeoJSON.Feature[] =
      toggles.showOsmGraph && roadGraph?.edges
        ? roadGraph.edges.map((e) => ({
            type: 'Feature',
            geometry: {
              type: 'LineString',
              coordinates: e.coordinates.map(([lat, lon]) => [lon, lat])
            },
            properties: {
              name: e.name,
              highway: e.highway,
              maxspeed: e.maxspeed || 'N/C'
            }
          }))
        : [];
    upsertSource('src-osm-graph', { type: 'FeatureCollection', features: graphEdgeFeatures });
    if (!map.getLayer('lyr-osm-graph')) {
      map.addLayer({
        id: 'lyr-osm-graph',
        type: 'line',
        source: 'src-osm-graph',
        paint: {
          'line-color': '#38bdf8',
          'line-width': 1.4,
          'line-opacity': 0.28
        }
      });
    }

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
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 2.5, 15, 5.5],
          'circle-color': '#0ea5e9',
          'circle-stroke-width': 1,
          'circle-stroke-color': '#ffffff',
          'circle-opacity': 0.78
        }
      });
    }

    // D. Real Casablanca Traffic Corridors (Flow / Congestion / Risk / Predicted / Simulated)
    const roadFeatures: GeoJSON.Feature[] = toggles.showTrafficFlow
      ? segments
          .filter((s) => s.coordinates && s.coordinates.length >= 2)
          .map((seg) => ({
            type: 'Feature',
            geometry: {
              type: 'LineString',
              coordinates: seg.coordinates.map(([lat, lon]) => [lon, lat])
            },
            properties: {
              segment_id: seg.segment_id,
              road_name: seg.road_name,
              color: computeSegmentColor(seg, mode, riskMap, airQualityAqi),
              width: seg.road_closure ? 6.5 : mode === 'congestion' ? 4 + seg.congestion_ratio * 4 : 4.5,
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
          'line-width': ['+', ['get', 'width'], 4],
          'line-opacity': 0.22,
          'line-blur': 3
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

    // E. Alternative Detour Routes (Simulator)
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
        paint: {
          'line-color': '#00f0ff',
          'line-width': 4,
          'line-dasharray': [2, 1.5],
          'line-opacity': 0.92
        }
      });
    }

    // F. Public Transport Routes & Stations (GTFS Casatramway + Busway)
    const transitLineFeatures: GeoJSON.Feature[] =
      toggles.showTransit && transit?.lines
        ? transit.lines
            .map((line) => {
              const raw = line.polyline || line.polylines_all_directions?.[0];
              if (!raw || raw.length < 2) return null;
              return {
                type: 'Feature',
                geometry: { type: 'LineString', coordinates: raw.map(([lat, lon]) => [lon, lat]) },
                properties: {
                  name: `${line.route_short_name} — ${line.route_long_name}`,
                  color: line.route_color || '#f43f5e'
                }
              } as GeoJSON.Feature;
            })
            .filter(Boolean) as GeoJSON.Feature[]
        : [];
    upsertSource('src-transit-lines', { type: 'FeatureCollection', features: transitLineFeatures });
    if (!map.getLayer('lyr-transit-lines')) {
      map.addLayer({
        id: 'lyr-transit-lines',
        type: 'line',
        source: 'src-transit-lines',
        paint: {
          'line-color': ['get', 'color'],
          'line-width': mode === 'public_transport' ? 4.5 : 2.2,
          'line-opacity': mode === 'public_transport' ? 0.95 : 0.65
        }
      });
    }

    const transitStationFeatures: GeoJSON.Feature[] =
      toggles.showTransit && transit?.stations
        ? transit.stations.map((st) => ({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [st.stop_lon, st.stop_lat] },
            properties: { name: st.stop_name }
          }))
        : [];
    upsertSource('src-transit-stations', { type: 'FeatureCollection', features: transitStationFeatures });
    if (!map.getLayer('lyr-transit-stations')) {
      map.addLayer({
        id: 'lyr-transit-stations',
        type: 'circle',
        source: 'src-transit-stations',
        minzoom: 11.5,
        paint: {
          'circle-radius': mode === 'public_transport' ? 4.5 : 3,
          'circle-color': '#ffffff',
          'circle-stroke-width': 1.5,
          'circle-stroke-color': '#e11d48'
        }
      });
    }

    // G. Smart Parkings (250 real OSM parkings)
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

    // H. Incidents & Citizen Reports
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
          'circle-radius': 8,
          'circle-color': '#f43f5e',
          'circle-stroke-width': 2.5,
          'circle-stroke-color': '#ffffff',
          'circle-opacity': 0.92
        }
      });
    }

    // I. Animated Vehicles GeoJSON Source (initialized empty, animated cleanly in RAF)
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

    // Build Vehicle Tracks strictly on real [lon, lat] polylines
    const tracks: VehicleTrack[] = [];
    if (toggles.showVehicles && toggles.showTrafficFlow) {
      segments.forEach((seg) => {
        if (!seg.coordinates || seg.coordinates.length < 2) return;
        const coordsLonLat = seg.coordinates.map(([lat, lon]) => [lon, lat] as [number, number]);
        const count = seg.road_closure ? 2 : Math.max(2, Math.min(8, Math.round(2 + seg.congestion_ratio * 6)));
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

    // Bind click interactions once per style load
    const handleRoadClick = (e: maplibregl.MapLayerMouseEvent) => {
      const f = e.features?.[0];
      if (!f?.properties) return;
      const seg = segments.find((s) => s.segment_id === f.properties.segment_id);
      new maplibregl.Popup({ closeButton: true, maxWidth: '280px' })
        .setLngLat(e.lngLat)
        .setHTML(
          `<div style="font-family:sans-serif;font-size:12px;color:#0f172a;">
            <strong>${f.properties.road_name}</strong><br/>
            Vitesse: <b>${f.properties.speed} km/h</b> (Libre: ${f.properties.free_flow})<br/>
            Congestion: <b>${f.properties.congestion_pct}%</b> · ${f.properties.level}<br/>
            <span style="font-size:10px;color:#475569;">Source: ${f.properties.source_type}</span>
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

    const handleParkingClick = (e: maplibregl.MapLayerMouseEvent) => {
      const f = e.features?.[0];
      if (!f?.properties) return;
      const p = parkings.find((x) => String(x.osm_id) === String(f.properties.osm_id));
      new maplibregl.Popup({ closeButton: true })
        .setLngLat(e.lngLat)
        .setHTML(
          `<div style="font-family:sans-serif;font-size:12px;color:#0f172a;">
            <strong>${f.properties.name}</strong><br/>
            ${f.properties.status}<br/>
            Capacité OSM: <b>${f.properties.capacity}</b><br/>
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

    const handleIncidentClick = (e: maplibregl.MapLayerMouseEvent) => {
      const f = e.features?.[0];
      if (!f?.properties) return;
      new maplibregl.Popup({ closeButton: true })
        .setLngLat(e.lngLat)
        .setHTML(
          `<div style="font-family:sans-serif;font-size:12px;color:#0f172a;">
            <strong style="color:#e11d48;">${f.properties.title}</strong><br/>
            ${f.properties.desc || ''}<br/>
            <span style="font-size:10px;color:#475569;">Source: ${f.properties.origin}</span>
          </div>`
        )
        .addTo(map);
      selectCbRef.current?.({
        type: 'incident',
        title: f.properties.title,
        subtitle: f.properties.desc
      });
    };

    const handleRoundaboutClick = (e: maplibregl.MapLayerMouseEvent) => {
      const f = e.features?.[0];
      if (!f?.properties) return;
      new maplibregl.Popup({ closeButton: true })
        .setLngLat(e.lngLat)
        .setHTML(
          `<div style="font-family:sans-serif;font-size:12px;color:#0f172a;">
            <strong>${f.properties.name}</strong><br/>
            Type OSM: ${f.properties.highway}<br/>
            <span style="font-size:10px;color:#475569;">Intersection réelle OSM (${e.lngLat.lat.toFixed(4)}, ${e.lngLat.lng.toFixed(4)})</span>
          </div>`
        )
        .addTo(map);
      selectCbRef.current?.({
        type: 'intersection',
        title: f.properties.name,
        subtitle: `Carrefour OSM · ${f.properties.highway}`
      });
    };

    map.off('click', 'lyr-traffic-roads', handleRoadClick);
    map.on('click', 'lyr-traffic-roads', handleRoadClick);
    map.off('click', 'lyr-parkings', handleParkingClick);
    map.on('click', 'lyr-parkings', handleParkingClick);
    map.off('click', 'lyr-incidents', handleIncidentClick);
    map.on('click', 'lyr-incidents', handleIncidentClick);
    map.off('click', 'lyr-roundabouts', handleRoundaboutClick);
    map.on('click', 'lyr-roundabouts', handleRoundaboutClick);

    ['lyr-traffic-roads', 'lyr-parkings', 'lyr-incidents', 'lyr-roundabouts'].forEach((lid) => {
      map.on('mouseenter', lid, () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', lid, () => {
        map.getCanvas().style.cursor = '';
      });
    });

    return () => {
      map.off('click', 'lyr-traffic-roads', handleRoadClick);
      map.off('click', 'lyr-parkings', handleParkingClick);
      map.off('click', 'lyr-incidents', handleIncidentClick);
      map.off('click', 'lyr-roundabouts', handleRoundaboutClick);
    };
  }, [styleLoadedSeq, segments, incidents, citizenReports, transit, parkings, roadRisks, roadGraph, airQualityAqi, mode, detourPolylines, toggles, basemap, viewDimension]);

  // 5. GPU-Friendly Vehicle Animation Loop (throttled ~28 FPS for integrated GPUs)
  useEffect(() => {
    if (!webglOk) return;
    let rafId = 0;
    let lastTick = performance.now();
    let lastDraw = 0;

    const step = (now: number) => {
      rafId = requestAnimationFrame(step);
      if (now - lastDraw < 36) return; // ~28 FPS smooth without hammering integrated GPU
      lastDraw = now;

      const dt = Math.min((now - lastTick) / 1000, 0.12);
      lastTick = now;

      const map = mapRef.current;
      const src = map?.getSource('src-vehicles') as maplibregl.GeoJSONSource | undefined;
      const tracks = vehiclesRef.current;
      if (!src || !tracks.length) return;

      const mult = playRef.current ? speedRef.current : 0;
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
        const lon = p0[0] + (p1[0] - p0[0]) * frac;
        const lat = p0[1] + (p1[1] - p0[1]) * frac;
        features.push({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [lon, lat] },
          properties: { color: t.color }
        });
      }
      src.setData({ type: 'FeatureCollection', features });
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [webglOk]);

  // WebGL unavailable -> transparent fallback to real Leaflet TrafficMap
  if (!webglOk) {
    return (
      <TrafficMap
        segments={segments}
        incidents={incidents}
        transit={transit || null}
        citizenReports={citizenReports}
        heightClass={heightClass}
        onSelectSegment={(seg) =>
          onSelectEntity?.(
            seg
              ? {
                  type: 'road',
                  title: seg.road_name,
                  segment: seg
                }
              : null
          )
        }
      />
    );
  }

  return (
    <div
      ref={containerRef}
      className={`relative w-full overflow-hidden rounded-2xl bg-[#0b1220] ${heightClass}`}
      aria-label="Carte Géographique Interactive Casablanca 2D/3D"
    />
  );
};
