import type {
  TrafficSegment,
  IncidentItem,
  CitizenReportItem,
  ParkingItem
} from '../types';

export type TwinVisualMode =
  | 'live_traffic'
  | 'traffic_density'
  | 'average_speed'
  | 'congestion'
  | 'accident_risk'
  | 'air_quality'
  | 'public_transport'
  | 'parking'
  | 'predicted_traffic';

export interface TwinCameraTarget {
  x: number;
  z: number;
  distance?: number;
  label?: string;
}

export interface TwinSelectionEvent {
  type: 'road' | 'incident' | 'parking' | 'intersection';
  title: string;
  subtitle?: string;
  segment?: TrafficSegment;
  incident?: IncidentItem | CitizenReportItem;
  parking?: ParkingItem;
  metrics?: Record<string, string | number>;
}

const CASA_LAT = 33.5731;
const CASA_LON = -7.5898;
const LAT_TO_UNIT = 1110.0;
const LON_TO_UNIT = 1110.0 * Math.cos((CASA_LAT * Math.PI) / 180);

export function projectToScene(lat: number, lon: number): [number, number] {
  const x = (lon - CASA_LON) * LON_TO_UNIT;
  const z = -(lat - CASA_LAT) * LAT_TO_UNIT;
  return [x, z];
}
