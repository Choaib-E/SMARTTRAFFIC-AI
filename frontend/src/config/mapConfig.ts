import type L from 'leaflet';

/**
 * SmartTraffic AI — Configuration Cartographique Centralisée (Casablanca, Maroc & Monde)
 *
 * Modes cartographiques vérifiés et autorisés (aucune clé API secrète requise côté client) :
 * 1. Satellite Hybride : Imagerie ESRI World Imagery + couches de référence ESRI (Routes + Quartiers/Communes)
 * 2. Plan Classique    : OpenStreetMap Standard / ESRI World Street Map
 * 3. Dark Map          : ESRI World Dark Gray Canvas + couche labels Dark Gray Reference
 * 4. Terrain           : OpenTopoMap (courbes de niveau, routes & lieux)
 *
 *Note : Les anciens endpoints raster CARTO (`basemaps.cartocdn.com`) affichent désormais un filigrane
 *"API KEY REQUIRED" et ont été remplacés par des fournisseurs ouverts sans filigrane.
 */

export type UnifiedBasemapId = 'satellite' | 'classic' | 'dark' | 'terrain';

export interface MapTileProvider {
  id: UnifiedBasemapId | 'standard' | 'streets';
  name: string;
  url: string;
  labelsOverlayUrl?: string;
  roadsOverlayUrl?: string;
  attribution: string;
  maxZoom: number;
  subdomains?: string | string[];
}

export const GLOBAL_GEO_CONFIG = {
  center: [33.5731, -7.5898] as [number, number],
  defaultZoom: 12,
  minZoom: 2,
  maxZoom: 19
};

export const CASABLANCA_GEO_CONFIG = {
  center: [33.5731, -7.5898] as [number, number],
  defaultZoom: 12,
  minZoom: 2,
  maxZoom: 19,
  bounds: [
    [33.4000, -7.7800],
    [33.7200, -7.3500]
  ] as [[number, number], [number, number]]
};

export const HYBRID_LABEL_OVERLAYS = {
  esriPlacesOverlay:
    'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
  esriRoadsOverlay:
    'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
  esriDarkReference:
    'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}'
};

const ENV_CUSTOM_SATELLITE =
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_MAP_CUSTOM_SATELLITE_URL) || '';
const ENV_CUSTOM_LABELS =
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_MAP_CUSTOM_LABELS_URL) || '';

export const MAP_PROVIDERS: Record<string, MapTileProvider> = {
  standard: {
    id: 'standard',
    name: 'Plan Classique',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributeurs',
    maxZoom: 19
  },
  classic: {
    id: 'classic',
    name: 'Plan Classique',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributeurs',
    maxZoom: 19
  },
  dark: {
    id: 'dark',
    name: 'Dark Map',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    labelsOverlayUrl: HYBRID_LABEL_OVERLAYS.esriDarkReference,
    attribution: '&copy; Esri, HERE, Garmin, &copy; OpenStreetMap',
    maxZoom: 16
  },
  satellite: {
    id: 'satellite',
    name: 'Satellite Hybride',
    url:
      ENV_CUSTOM_SATELLITE ||
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    roadsOverlayUrl: HYBRID_LABEL_OVERLAYS.esriRoadsOverlay,
    labelsOverlayUrl: ENV_CUSTOM_LABELS || HYBRID_LABEL_OVERLAYS.esriPlacesOverlay,
    attribution: '&copy; Esri, Maxar, Earthstar Geographics · Routes & Labels &copy; Esri / OpenStreetMap',
    maxZoom: 18
  },
  terrain: {
    id: 'terrain',
    name: 'Terrain Topographique',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap, SRTM · Style: &copy; OpenTopoMap (CC-BY-SA)',
    maxZoom: 17,
    subdomains: 'abc'
  },
  streets: {
    id: 'streets',
    name: 'Routes ESRI',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri, HERE, Garmin, &copy; OpenStreetMap',
    maxZoom: 18
  }
};

export const MAPLIBRE_VECTOR_STYLES = {
  dark: 'https://tiles.openfreemap.org/styles/dark',
  classic: 'https://tiles.openfreemap.org/styles/liberty'
};

/**
 * Attache ou met à jour proprement les couches de superposition hybrides (rues + lieux/quartiers)
 * sur une carte Leaflet sans exposer de clé API et sans duplication.
 */
export function syncLeafletHybridOverlays(
  leafletLib: typeof L,
  map: L.Map,
  provider: MapTileProvider,
  refs: {
    roadsRef: { current: L.TileLayer | null };
    labelsRef: { current: L.TileLayer | null };
  },
  showHybridLabels: boolean = true,
  onTileError?: () => void
): void {
  if (refs.roadsRef.current) {
    map.removeLayer(refs.roadsRef.current);
    refs.roadsRef.current = null;
  }
  if (refs.labelsRef.current) {
    map.removeLayer(refs.labelsRef.current);
    refs.labelsRef.current = null;
  }
  if (!showHybridLabels) return;

  if (provider.roadsOverlayUrl) {
    const roads = leafletLib.tileLayer(provider.roadsOverlayUrl, {
      maxZoom: provider.maxZoom,
      pane: 'overlayPane',
      opacity: 0.88
    });
    if (onTileError) roads.on('tileerror', onTileError);
    roads.addTo(map);
    refs.roadsRef.current = roads;
  }

  if (provider.labelsOverlayUrl) {
    const labels = leafletLib.tileLayer(provider.labelsOverlayUrl, {
      maxZoom: provider.maxZoom,
      pane: 'overlayPane',
      opacity: 0.96
    });
    if (onTileError) labels.on('tileerror', onTileError);
    labels.addTo(map);
    refs.labelsRef.current = labels;
  }
}
