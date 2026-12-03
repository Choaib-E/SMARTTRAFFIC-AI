import type { TransitLine, TransitNetwork } from '../types';

export type TransitLineKey = 'T1' | 'T2' | 'T3' | 'T4' | 'BW1' | 'BW2';

export interface MapInfraLayersState {
  lines: Record<TransitLineKey, boolean>;
  stations: boolean;
  vehicles: boolean;
  roads: {
    motorways: boolean;
    trunk: boolean;
    primary: boolean;
    secondary: boolean;
  };
}

export const DEFAULT_INFRA_LAYERS: MapInfraLayersState = {
  lines: {
    T1: true,
    T2: true,
    T3: true,
    T4: true,
    BW1: true,
    BW2: true
  },
  stations: true,
  vehicles: true,
  roads: {
    motorways: true,
    trunk: true,
    primary: false,
    secondary: false
  }
};

export const ALL_ON_INFRA_LAYERS: MapInfraLayersState = {
  lines: { T1: true, T2: true, T3: true, T4: true, BW1: true, BW2: true },
  stations: true,
  vehicles: true,
  roads: { motorways: true, trunk: true, primary: true, secondary: true }
};

export const ALL_OFF_INFRA_LAYERS: MapInfraLayersState = {
  lines: { T1: false, T2: false, T3: false, T4: false, BW1: false, BW2: false },
  stations: false,
  vehicles: false,
  roads: { motorways: false, trunk: false, primary: false, secondary: false }
};

export const TRANSIT_LINE_META: Record<
  TransitLineKey,
  { label: string; mode: 'tramway' | 'busway'; color: string; routeName: string }
> = {
  T1: { label: 'Tramway T1', mode: 'tramway', color: '#EF7C00', routeName: 'Sidi Moumen ↔ Lissasfa' },
  T2: { label: 'Tramway T2', mode: 'tramway', color: '#EAB308', routeName: 'Bernoussi ↔ Ain Diab' },
  T3: { label: 'Tramway T3', mode: 'tramway', color: '#A8677D', routeName: 'Casa Port ↔ Hay Al Wahda' },
  T4: { label: 'Tramway T4', mode: 'tramway', color: '#5693C1', routeName: 'Parc Ligue Arabe ↔ Mohammed Erradi' },
  BW1: { label: 'Busway BW1', mode: 'busway', color: '#05780F', routeName: 'Omar Al Khayam ↔ Salmia 2' },
  BW2: { label: 'Busway BW2', mode: 'busway', color: '#10B981', routeName: 'Ouled Azzouz ↔ Oulmes' }
};

export const ROAD_CATEGORY_META = [
  { key: 'motorways' as const, label: 'Autoroutes', color: '#EF4444', width: '4.5px', source: 'OSM (A1 / A3 / A5)' },
  { key: 'trunk' as const, label: 'Voies rapides', color: '#F97316', width: '3.2px', source: 'OSM trunk' },
  { key: 'primary' as const, label: 'Routes principales', color: '#EAB308', width: '2.2px', source: 'OSM primary' },
  { key: 'secondary' as const, label: 'Routes secondaires', color: '#38BDF8', width: '1.6px', source: 'OSM secondary' }
];

export interface SimulatedTransitVehicle {
  vehicleId: string;
  routeId: TransitLineKey;
  routeShortName: string;
  routeLongName: string;
  modeType: 'tramway' | 'busway';
  directionId: number;
  directionLabel: string;
  headsign: string;
  lat: number;
  lon: number;
  bearingDeg: number;
  color: string;
  nearestStation: string;
  headwayMin: number;
  dataOrigin: 'SIMULÉE (GTFS)';
}

function calcBearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const p1 = toRad(lat1);
  const p2 = toRad(lat2);
  const dl = toRad(lon2 - lon1);
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function findNearestStation(
  lat: number,
  lon: number,
  stations: TransitNetwork['stations'],
  routeId: string
): string {
  const candidates = stations.filter((s) => !s.lines?.length || s.lines.includes(routeId));
  const pool = candidates.length > 0 ? candidates : stations;
  let bestName = 'Casablanca Réseau';
  let bestDist = Infinity;
  for (let i = 0; i < pool.length; i++) {
    const st = pool[i];
    const d = (st.stop_lat - lat) ** 2 + (st.stop_lon - lon) ** 2;
    if (d < bestDist) {
      bestDist = d;
      bestName = st.stop_name;
    }
  }
  return bestName;
}

export function getLineDirections(line: TransitLine): { directionId: number; label: string; headsign: string; coords: [number, number][] }[] {
  if (line.directions && line.directions.length > 0) {
    return line.directions.map((d) => ({
      directionId: d.direction_id,
      label: d.direction_label,
      headsign: d.headsign || d.direction_label,
      coords: d.polyline
    }));
  }
  const paths =
    line.polylines_all_directions && line.polylines_all_directions.length > 0
      ? line.polylines_all_directions
      : line.polyline && line.polyline.length > 1
      ? [line.polyline]
      : [];
  return paths.map((coords, idx) => ({
    directionId: idx,
    label: idx === 0 ? 'Aller' : 'Retour',
    headsign: idx === 0 ? 'Aller' : 'Retour',
    coords
  }));
}

/**
 * Calcule des positions véhicules estimées à partir des tracés GTFS et fréquences horaires officielles.
 * Architecture prête à être substituée par un flux GPS véhicule temps réel si raccordé ultérieurement.
 */
export function computeSimulatedTransitVehicles(
  transit: TransitNetwork | null,
  layerState: MapInfraLayersState,
  elapsedSec: number
): SimulatedTransitVehicle[] {
  if (!transit || !layerState.vehicles) return [];
  const out: SimulatedTransitVehicle[] = [];

  for (const line of transit.lines || []) {
    const key = (line.route_id || line.route_short_name) as TransitLineKey;
    if (!layerState.lines[key]) continue;

    const dirs = getLineDirections(line);
    const modeType: 'tramway' | 'busway' = line.mode_type || (key.startsWith('BW') ? 'busway' : 'tramway');
    const color = line.route_color?.startsWith('#') ? line.route_color : `#${line.route_color || '0284c7'}`;
    const headway = line.headway_info?.min_headway_min ?? (modeType === 'busway' ? 8 : 6);
    const cycleSec = Math.max(45, headway * 12);

    dirs.forEach((dir) => {
      const pts = dir.coords;
      if (!pts || pts.length < 2) return;

      // 2 véhicules actifs par sens pour couverture réaliste sans surcharge visuelle
      for (let vIdx = 0; vIdx < 2; vIdx++) {
        const phase = ((elapsedSec / cycleSec) + vIdx * 0.5 + dir.directionId * 0.25) % 1;
        const fIdx = phase * (pts.length - 1);
        const i0 = Math.min(Math.floor(fIdx), pts.length - 2);
        const frac = fIdx - i0;
        const p0 = pts[i0];
        const p1 = pts[i0 + 1];
        const lat = p0[0] + (p1[0] - p0[0]) * frac;
        const lon = p0[1] + (p1[1] - p0[1]) * frac;
        const bearingDeg = calcBearingDeg(p0[0], p0[1], p1[0], p1[1]);

        out.push({
          vehicleId: `${key}-D${dir.directionId}-V${vIdx + 1}`,
          routeId: key,
          routeShortName: line.route_short_name || key,
          routeLongName: line.route_long_name || '',
          modeType,
          directionId: dir.directionId,
          directionLabel: dir.label,
          headsign: dir.headsign,
          lat,
          lon,
          bearingDeg,
          color,
          nearestStation: findNearestStation(lat, lon, transit.stations || [], key),
          headwayMin: headway,
          dataOrigin: 'SIMULÉE (GTFS)'
        });
      }
    });
  }

  return out;
}
