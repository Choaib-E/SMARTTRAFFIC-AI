/**
 * SmartTraffic AI — Configuration Cartographique Centralisée (Casablanca, Maroc)
 * 
 * Fournisseurs de tuiles cartographiques fiables, haute résolution et sans filigrane 'API KEY REQUIRED' :
 * 1. OpenStreetMap Standard (OSM) : Vraie carte routière complète avec noms des rues, avenues, quartiers.
 * 2. ESRI World Imagery (Satellite) : Véritable imagerie satellite mondiale haute précision.
 * 3. ESRI Dark Gray Canvas (Dark) : Cartographie sombre professionnelle sans filigrane ni blocage.
 * 4. ESRI World Street Map (Routière détaillée) : Réseau routier, rocades, autoroutes urbaines et boulevards.
 */

export interface MapTileProvider {
  id: 'standard' | 'dark' | 'satellite' | 'streets';
  name: string;
  url: string;
  attribution: string;
  maxZoom: number;
  subdomains?: string | string[];
}

export const GLOBAL_GEO_CONFIG = {
  center: [33.5731, -7.5898] as [number, number], // Démarrage par défaut sur Casablanca
  defaultZoom: 12,
  minZoom: 2, // Navigation mondiale illimitée
  maxZoom: 19
};

export const CASABLANCA_GEO_CONFIG = {
  // Centre exact de la métropole de Casablanca
  center: [33.5731, -7.5898] as [number, number],
  defaultZoom: 12,
  minZoom: 2,
  maxZoom: 19,
  // Limites informatives de la zone Casablanca
  bounds: [
    [33.4000, -7.7800], // Sud-Ouest (Bouskoura, Nouaceur, Dar Bouazza)
    [33.7200, -7.3500]  // Nord-Est (Mohammedia, Tit Mellil, Ain Sebaa)
  ] as [[number, number], [number, number]]
};

export const MAP_PROVIDERS: Record<string, MapTileProvider> = {
  // 1. OpenStreetMap Standard : Référence mondiale ouverte pour voir les vraies rues, noms de lieux et quartiers
  standard: {
    id: 'standard',
    name: 'OpenStreetMap Rues',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributeurs',
    maxZoom: 19
  },
  // 2. ESRI Dark Canvas : Fond sombre épuré pour centre de contrôle GIS, sans aucun filigrane API key
  dark: {
    id: 'dark',
    name: 'Dark Canvas GIS',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; <a href="https://www.esri.com/">Esri</a>, HERE, Garmin, &copy; OpenStreetMap',
    maxZoom: 16
  },
  // 3. ESRI Satellite Haute Résolution : Véritable vue satellite pour explorer la morphologie urbaine
  satellite: {
    id: 'satellite',
    name: 'Satellite Haute Résolution',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; <a href="https://www.esri.com/">Esri</a>, Maxar, Earthstar Geographics',
    maxZoom: 18
  },
  // 4. ESRI World Street Map : Vue routière détaillée avec tous les axes primaires et secondaires
  streets: {
    id: 'streets',
    name: 'Réseau Routier ESRI',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; <a href="https://www.esri.com/">Esri</a>, DeLorme, NAVTEQ',
    maxZoom: 18
  }
};
