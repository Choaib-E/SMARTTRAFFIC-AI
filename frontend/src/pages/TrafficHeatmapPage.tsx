import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Flame,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Wind,
  ParkingSquare,
  ShieldAlert,
  Clock,
  Activity
} from 'lucide-react';
import { api } from '../services/api';
import { getCommuneCentroid } from '../config/casablancaCommunes';
import {
  AirQualityResponse,
  CommuneKPI,
  HeatmapCell,
  ParkingItem,
  RoadRiskSegment,
  TrafficFlowResponse
} from '../types';
import { DataOriginBadge, HudPanel } from '../components/ui';
import { MAP_PROVIDERS, type UnifiedBasemapId } from '../config/mapConfig';

type HeatmapLayerType =
  | 'traffic_density'
  | 'congestion_intensity'
  | 'accident_risk'
  | 'parking_distribution'
  | 'air_quality'
  | 'historical_patterns';

interface TrafficHeatmapPageProps {
  flow: TrafficFlowResponse | null;
}

const LAYERS: {
  id: HeatmapLayerType;
  label: string;
  origin: 'REAL' | 'PREDICTED' | 'HISTORICAL';
  Icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'congestion_intensity', label: 'Intensité Congestion', origin: 'HISTORICAL', Icon: Flame },
  { id: 'traffic_density', label: 'Densité Trafic', origin: 'HISTORICAL', Icon: Activity },
  { id: 'historical_patterns', label: 'Profils 7j × 24h', origin: 'HISTORICAL', Icon: Clock },
  { id: 'accident_risk', label: 'Risque Accident', origin: 'PREDICTED', Icon: ShieldAlert },
  { id: 'parking_distribution', label: 'Distribution Parkings', origin: 'REAL', Icon: ParkingSquare },
  { id: 'air_quality', label: 'Qualité de l\'Air', origin: 'REAL', Icon: Wind }
];

const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

export const TrafficHeatmapPage: React.FC<TrafficHeatmapPageProps> = ({ flow }) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const labelsRef = useRef<L.TileLayer | null>(null);
  const heatLayerRef = useRef<L.LayerGroup | null>(null);
  const [basemap, setBasemap] = useState<UnifiedBasemapId>('satellite');

  const [layer, setLayer] = useState<HeatmapLayerType>('congestion_intensity');
  const [selectedDayIdx, setSelectedDayIdx] = useState(0);
  const [hour, setHour] = useState(18);
  const [selectedCommune, setSelectedCommune] = useState('ALL');
  const [isPlaying, setIsPlaying] = useState(false);

  const [communes, setCommunes] = useState<CommuneKPI[]>([]);
  const [heatmapCells, setHeatmapCells] = useState<HeatmapCell[]>([]);
  const [parkings, setParkings] = useState<ParkingItem[]>([]);
  const [roadRisks, setRoadRisks] = useState<RoadRiskSegment[]>([]);
  const [airQuality, setAirQuality] = useState<AirQualityResponse | null>(null);

  useEffect(() => {
    api.getCommunesKPI().then(setCommunes).catch(() => {});
    api.getHeatmap().then(setHeatmapCells).catch(() => {});
    api.getParkings().then((r) => setParkings(r.parkings || [])).catch(() => {});
    api.getAccidentRisk().then((r) => setRoadRisks(r.segments_risk || [])).catch(() => {});
    api.getAirQuality().then(setAirQuality).catch(() => {});
  }, []);

  // Day-cycle animation
  useEffect(() => {
    if (!isPlaying) return;
    const t = setInterval(() => {
      setHour((h) => (h + 1) % 24);
    }, 900);
    return () => clearInterval(t);
  }, [isPlaying]);

  // Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    const map = L.map(mapContainerRef.current, {
      center: [33.5731, -7.5898],
      zoom: 12,
      zoomControl: false
    });
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    const p = MAP_PROVIDERS[basemap] || MAP_PROVIDERS.dark;
    tileRef.current = L.tileLayer(p.url, {
      attribution: p.attribution,
      maxZoom: p.maxZoom,
      subdomains: p.subdomains || 'abc'
    }).addTo(map);
    if (p.labelsOverlayUrl) {
      labelsRef.current = L.tileLayer(p.labelsOverlayUrl, {
        maxZoom: 19,
        subdomains: 'abc',
        pane: 'overlayPane'
      }).addTo(map);
    }
    heatLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !tileRef.current) return;
    const p = MAP_PROVIDERS[basemap] || MAP_PROVIDERS.dark;
    tileRef.current.setUrl(p.url);
    if (labelsRef.current) {
      map.removeLayer(labelsRef.current);
      labelsRef.current = null;
    }
    if (p.labelsOverlayUrl) {
      labelsRef.current = L.tileLayer(p.labelsOverlayUrl, {
        maxZoom: 19,
        subdomains: 'abc',
        pane: 'overlayPane'
      }).addTo(map);
    }
  }, [basemap]);

  const activeCell = useMemo(
    () => heatmapCells.find((c) => c.day_index === selectedDayIdx && c.hour === hour),
    [heatmapCells, selectedDayIdx, hour]
  );

  // Update Visual Heat Blobs on Map
  useEffect(() => {
    const group = heatLayerRef.current;
    if (!group) return;
    group.clearLayers();

    const segments = flow?.segments || [];
    const ttiMultiplier = activeCell ? Math.max(0.75, activeCell.avg_tti / 1.35) : 1;

    if (layer === 'parking_distribution') {
      parkings.forEach((p) => {
        const capKnown = typeof p.capacity === 'number' && p.capacity > 0;
        const circle = L.circleMarker([p.lat, p.lon], {
          radius: capKnown ? 9 : 6,
          color: capKnown ? '#10b981' : '#38bdf8',
          fillColor: capKnown ? '#10b981' : '#38bdf8',
          fillOpacity: 0.45,
          weight: 1.5
        }).bindPopup(`<strong>${p.name}</strong><br/>Capacité OSM: ${p.capacity ?? 'N/C'}`);
        circle.addTo(group);
      });
      return;
    }

    if (layer === 'air_quality') {
      const aqi = airQuality?.european_aqi ?? 28;
      const color = aqi > 60 ? '#f43f5e' : aqi > 40 ? '#f59e0b' : '#06b6d4';
      communes.forEach((c) => {
        if (selectedCommune !== 'ALL' && c.commune !== selectedCommune) return;
        const pt = getCommuneCentroid(c.commune);
        const localHeat = L.circle([pt.lat, pt.lon], {
          radius: 1750,
          color: color,
          fillColor: color,
          fillOpacity: 0.24,
          weight: 1
        }).bindPopup(
          `<strong>${c.commune}</strong><br/>AQI Casablanca (CAMS): ${aqi} (${airQuality?.aqi_label || '—'})`
        );
        localHeat.addTo(group);
      });
      return;
    }

    // Traffic Density / Congestion / Historical / Accident Risk
    communes.forEach((c) => {
      if (selectedCommune !== 'ALL' && c.commune !== selectedCommune) return;
      const pt = getCommuneCentroid(c.commune);
      const metric = c.overall_avg_tti * ttiMultiplier;
      const intensityColor =
        layer === 'accident_risk'
          ? metric > 1.55
            ? '#f43f5e'
            : '#f97316'
          : metric >= 1.55
          ? '#f43f5e'
          : metric >= 1.3
          ? '#f59e0b'
          : '#10b981';

      // Multi-ring soft heatmap effect
      [2100, 1300, 650].forEach((rad, idx) => {
        L.circle([pt.lat, pt.lon], {
          radius: rad,
          color: 'transparent',
          fillColor: intensityColor,
          fillOpacity: 0.14 + idx * 0.12
        }).addTo(group);
      });

      L.circleMarker([pt.lat, pt.lon], {
        radius: 5,
        color: '#ffffff',
        weight: 1,
        fillColor: intensityColor,
        fillOpacity: 0.9
      })
        .bindPopup(
          `<strong>${c.commune}</strong><br/>TTI ajusté (${hour}h): ${metric.toFixed(2)}x<br/>Vitesse moy hist.: ${c.overall_avg_speed_kmh} km/h`
        )
        .addTo(group);
    });

    // Corridor heat lines
    segments.forEach((seg) => {
      if (!seg.coordinates || seg.coordinates.length < 2) return;
      const rMatch = roadRisks.find((r) => r.road_name === seg.road_name);
      const score = layer === 'accident_risk' ? (rMatch?.risk_index ?? 30) / 100 : seg.congestion_ratio * ttiMultiplier;
      const col = score >= 0.55 ? '#f43f5e' : score >= 0.35 ? '#f97316' : '#00f0ff';
      L.polyline(seg.coordinates, {
        color: col,
        weight: 5,
        opacity: 0.72
      })
        .bindPopup(`<strong>${seg.road_name}</strong><br/>Vitesse: ${seg.current_speed_kmh} km/h`)
        .addTo(group);
    });
  }, [layer, hour, selectedDayIdx, selectedCommune, communes, flow, parkings, roadRisks, airQuality, activeCell]);

  const currentLayerMeta = LAYERS.find((l) => l.id === layer) || LAYERS[0];

  return (
    <div className="space-y-3 pb-24 md:pb-4">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-rose-500/25 bg-white dark:bg-[#070d1c]/95 px-4 py-3 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-rose-500 to-amber-500 text-white shadow-[0_0_16px_rgba(244,63,94,0.3)]">
            <Flame className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                Heatmap Spatio-Temporelle Casablanca
              </h1>
              <DataOriginBadge origin={currentLayerMeta.origin} label={currentLayerMeta.label} />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Visualisation dynamique sur 22 communes, 250 parkings OSM & grille horaire 7j × 24h
            </p>
          </div>
        </div>

        {/* Cycle Play/Pause + Basemap */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={basemap}
            onChange={(e) => setBasemap(e.target.value as UnifiedBasemapId)}
            aria-label="Mode cartographique Heatmap"
            className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
          >
            <option value="satellite">Satellite Hybride</option>
            <option value="classic">Plan Classique</option>
            <option value="dark">Dark Map</option>
            <option value="terrain">Terrain</option>
          </select>
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white px-3.5 py-1.5 text-xs font-bold shadow"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{isPlaying ? 'Pause Cycle 24h' : 'Animer Journée 24h'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setHour(18);
              setSelectedCommune('ALL');
              mapRef.current?.setView([33.5731, -7.5898], 12);
            }}
            className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 px-2.5 py-1.5 text-xs font-bold text-slate-600 dark:text-slate-300"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* 6 Layers Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {LAYERS.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setLayer(id)}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-bold transition-all ${
              layer === id
                ? 'bg-gradient-to-r from-rose-500 to-amber-500 text-white shadow'
                : 'bg-white dark:bg-[#0a1020] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Full-Screen Spatial Map + Floating Controls */}
      <div className="relative rounded-3xl overflow-hidden border border-slate-200 dark:border-rose-500/25 bg-[#050914] shadow-2xl h-[calc(100vh-260px)] min-h-[480px]">
        <div ref={mapContainerRef} className="h-full w-full z-10" />

        {/* Top-Left Time & Filter Floating HUD */}
        <div className="absolute top-3 left-3 z-20 w-72 max-w-[calc(100%-24px)]">
          <HudPanel
            title={`${DAYS[selectedDayIdx]} · ${String(hour).padStart(2, '0')}:00`}
            subtitle={activeCell ? `TTI moy: ${activeCell.avg_tti.toFixed(2)}x · ${activeCell.avg_speed_kmh} km/h` : 'Profil horaire'}
            accent="rose"
          >
            <div className="space-y-2.5 text-xs">
              <div>
                <div className="flex justify-between text-[11px] font-bold mb-1">
                  <span>Heure de la journée</span>
                  <span className="font-mono text-rose-400">{hour}h00</span>
                </div>
                <input type="range" min={0} max={23} value={hour} onChange={(e) => setHour(Number(e.target.value))} className="w-full accent-rose-500" />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={selectedDayIdx}
                  onChange={(e) => setSelectedDayIdx(Number(e.target.value))}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 py-1.5 text-[11px]"
                >
                  {DAYS.map((d, i) => (
                    <option key={d} value={i}>{d}</option>
                  ))}
                </select>
                <select
                  value={selectedCommune}
                  onChange={(e) => setSelectedCommune(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 py-1.5 text-[11px]"
                >
                  <option value="ALL">22 Communes</option>
                  {communes.map((c) => (
                    <option key={c.commune} value={c.commune}>{c.commune}</option>
                  ))}
                </select>
              </div>
            </div>
          </HudPanel>
        </div>

        {/* Bottom-Left Compact 7x24 Heat Strip */}
        {heatmapCells.length > 0 && (
          <div className="hidden lg:block absolute bottom-3 left-3 z-20 rounded-xl border border-white/15 bg-[#050914]/90 backdrop-blur-xl p-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-300 mb-1 flex items-center justify-between gap-4">
              <span>Matrice 7j × 24h (cliquer une cellule)</span>
              <span className="font-mono text-cyan-300">{DAYS[selectedDayIdx]} {hour}h</span>
            </div>
            <div className="grid grid-cols-24 gap-0.5">
              {heatmapCells
                .filter((c) => c.day_index === selectedDayIdx)
                .sort((a, b) => a.hour - b.hour)
                .map((c) => {
                  const ttiVal = c.avg_tti ?? 2.5;
                  const cellBg =
                    ttiVal >= 3.3
                      ? 'bg-rose-500'
                      : ttiVal >= 2.7
                      ? 'bg-orange-500'
                      : ttiVal >= 2.1
                      ? 'bg-amber-400'
                      : 'bg-emerald-500';
                  return (
                    <button
                      key={c.hour}
                      type="button"
                      onClick={() => setHour(c.hour)}
                      title={`${c.day_name || DAYS[c.day_index]} ${c.hour}h — TTI ${ttiVal.toFixed(2)}x (${c.avg_speed_kmh} km/h)`}
                      className={`h-5 w-4 rounded-sm transition-transform hover:scale-125 ${
                        c.hour === hour ? 'ring-2 ring-white' : ''
                      } ${cellBg}`}
                    />
                  );
                })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
