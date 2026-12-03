import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { CommuneKPI, TrafficSegment } from '../types';
import { getCommuneCentroid } from '../config/casablancaCommunes';
import { MAP_PROVIDERS, type UnifiedBasemapId } from '../config/mapConfig';

export type LabMapMetric = 'speed' | 'tti' | 'congestion';

interface CommunesLabMapProps {
  communes: CommuneKPI[];
  segments: TrafficSegment[];
  selectedCommune: CommuneKPI | null;
  onSelectCommune: (c: CommuneKPI) => void;
  metric: LabMapMetric;
  basemap: UnifiedBasemapId;
  showCommunesLayer: boolean;
  showRoadsLayer: boolean;
  showLabels: boolean;
  heightClass?: string;
}

function getMetricColor(c: CommuneKPI, metric: LabMapMetric): string {
  if (metric === 'speed') {
    if (c.overall_avg_speed_kmh >= 34) return '#10b981';
    if (c.overall_avg_speed_kmh >= 26) return '#0ea5e9';
    if (c.overall_avg_speed_kmh >= 22) return '#f59e0b';
    return '#ef4444';
  }
  if (metric === 'congestion') {
    const pct = c.evening_peak?.congestion_pct ?? 50;
    if (pct >= 65) return '#dc2626';
    if (pct >= 45) return '#f97316';
    if (pct >= 30) return '#f59e0b';
    return '#10b981';
  }
  // TTI
  if (c.overall_avg_tti >= 3.3) return '#dc2626';
  if (c.overall_avg_tti >= 2.5) return '#f97316';
  return '#f59e0b';
}

export const CommunesLabMap: React.FC<CommunesLabMapProps> = ({
  communes,
  segments,
  selectedCommune,
  onSelectCommune,
  metric,
  basemap,
  showCommunesLayer,
  showRoadsLayer,
  showLabels,
  heightClass = 'h-[430px]'
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const labelsTileRef = useRef<L.TileLayer | null>(null);
  const roadsGroupRef = useRef<L.LayerGroup | null>(null);
  const communesGroupRef = useRef<L.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelectCommune);
  onSelectRef.current = onSelectCommune;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [33.5731, -7.5898],
      zoom: 12,
      zoomControl: false
    });
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    L.control.scale({ imperial: false, metric: true, position: 'bottomleft' }).addTo(map);

    const p = MAP_PROVIDERS[basemap] || MAP_PROVIDERS.classic;
    tileRef.current = L.tileLayer(p.url, {
      attribution: p.attribution,
      maxZoom: p.maxZoom,
      subdomains: p.subdomains || 'abc'
    }).addTo(map);

    if (p.labelsOverlayUrl) {
      labelsTileRef.current = L.tileLayer(p.labelsOverlayUrl, {
        maxZoom: 19,
        subdomains: 'abc',
        pane: 'overlayPane'
      }).addTo(map);
    }

    roadsGroupRef.current = L.layerGroup().addTo(map);
    communesGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !tileRef.current) return;
    const p = MAP_PROVIDERS[basemap] || MAP_PROVIDERS.classic;
    tileRef.current.setUrl(p.url);
    tileRef.current.options.maxZoom = p.maxZoom;

    if (labelsTileRef.current) {
      map.removeLayer(labelsTileRef.current);
      labelsTileRef.current = null;
    }
    if (p.labelsOverlayUrl) {
      labelsTileRef.current = L.tileLayer(p.labelsOverlayUrl, {
        maxZoom: 19,
        subdomains: 'abc',
        pane: 'overlayPane'
      }).addTo(map);
    }
  }, [basemap]);

  // Real Road Corridors Layer
  useEffect(() => {
    const group = roadsGroupRef.current;
    if (!group) return;
    group.clearLayers();
    if (!showRoadsLayer) return;

    segments.forEach((seg) => {
      if (!seg.coordinates || seg.coordinates.length < 2) return;
      const col =
        seg.congestion_level === 'CRITICAL'
          ? '#ef4444'
          : seg.congestion_level === 'HEAVY'
          ? '#f97316'
          : seg.congestion_level === 'MODERATE'
          ? '#f59e0b'
          : '#10b981';

      L.polyline(seg.coordinates, {
        color: col,
        weight: 4,
        opacity: 0.78
      })
        .bindPopup(
          `<div style="font-family:sans-serif;font-size:12px;">
            <strong>${seg.road_name}</strong><br/>
            Vitesse: <b>${seg.current_speed_kmh} km/h</b> · Flux libre: ${seg.free_flow_speed_kmh} km/h<br/>
            Saturation: <b>${Math.round(seg.congestion_ratio * 100)}%</b> (${seg.source_type})
          </div>`
        )
        .addTo(group);
    });
  }, [segments, showRoadsLayer]);

  // Real 22 Communes Layer with genuine centroid coords & metric coloring
  useEffect(() => {
    const group = communesGroupRef.current;
    if (!group) return;
    group.clearLayers();
    if (!showCommunesLayer) return;

    communes.forEach((c) => {
      const pt = getCommuneCentroid(c.commune);
      const col = getMetricColor(c, metric);
      const isSelected = selectedCommune?.commune === c.commune;

      // Soft territory influence halo
      L.circle([pt.lat, pt.lon], {
        radius: isSelected ? 1450 : 1050,
        color: col,
        fillColor: col,
        fillOpacity: isSelected ? 0.28 : 0.14,
        weight: isSelected ? 2 : 1
      }).addTo(group);

      const marker = L.circleMarker([pt.lat, pt.lon], {
        radius: isSelected ? 10 : 7,
        color: '#ffffff',
        weight: isSelected ? 2.5 : 1.5,
        fillColor: col,
        fillOpacity: 0.95
      });

      if (showLabels) {
        marker.bindTooltip(
          `<span style="font-weight:700;font-size:10px;">${c.commune}</span>`,
          {
            permanent: true,
            direction: 'top',
            offset: [0, -8],
            className: 'bg-white/90 dark:bg-slate-900/90 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded px-1.5 py-0.5 shadow-sm'
          }
        );
      }

      marker.bindPopup(
        `<div style="font-family:sans-serif;font-size:12px;min-width:200px;">
          <strong style="font-size:13px;">${c.commune}</strong><br/>
          Vitesse moy. : <b>${c.overall_avg_speed_kmh} km/h</b><br/>
          TTI moyen : <b>${c.overall_avg_tti.toFixed(2)}×</b><br/>
          Pic soir (${c.evening_peak?.hour ?? 18}h) : <b>${c.evening_peak?.avg_speed_kmh ?? '--'} km/h</b> (${c.evening_peak?.congestion_pct ?? '--'}% perte)<br/>
          Observations : <b>${(c.observations_count ?? 3360).toLocaleString()}</b>
        </div>`
      );

      marker.on('click', () => onSelectRef.current(c));
      marker.addTo(group);
    });
  }, [communes, metric, selectedCommune, showCommunesLayer, showLabels]);

  return (
    <div
      ref={containerRef}
      className={`w-full rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 ${heightClass}`}
      aria-label="Carte Géographique des 22 Communes de Casablanca"
    />
  );
};
