/**
 * SmartTraffic AI — Configuration Cartographique Centralisée (Casablanca, Maroc & Monde)
 *
 * Modes cartographiques vérifiés (sans clé API requise) :
 * 1. Satellite Hybride : Imagerie ESRI World Imagery + couche labels transparente (Carto Vector Symbols / PNG Labels)
 * 2. Plan Classique    : OpenStreetMap / Carto Voyager (rues, quartiers, bâtiments, noms)
 * 3. Dark Map          : Carto Dark Matter / ESRI Dark Canvas
 * 4. Terrain           : OpenTopoMap (relief topographique, courbes de niveau, routes & lieux)
 */

export type UnifiedBasemapId = 'satellite' | 'classic' | 'dark' | 'terrain';

export interface MapTileProvider {
  id: UnifiedBasemapId | 'standard' | 'streets';
  name: string;
  url: string;
  labelsOverlayUrl?: string;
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
  cartoDarkLabels: 'https://{s}.basemaps.cartocdn.com/dark_only_labels/{z}/{x}/{y}.png',
  cartoLightLabels: 'https://{s}.basemaps.cartocdn.com/light_only_labels/{z}/{x}/{y}.png',
  esriPlacesOverlay: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'
};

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
    url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap &copy; CARTO',
    maxZoom: 19,
    subdomains: 'abc'
  },
  dark: {
    id: 'dark',
    name: 'Dark Map',
    url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap &copy; CARTO',
    maxZoom: 19,
    subdomains: 'abc'
  },
  satellite: {
    id: 'satellite',
    name: 'Satellite Hybride',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    labelsOverlayUrl: HYBRID_LABEL_OVERLAYS.cartoDarkLabels,
    attribution: '&copy; Esri, Maxar, Earthstar Geographics · Labels &copy; OpenStreetMap / CARTO',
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
  dark: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
  classic: 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json'
};
