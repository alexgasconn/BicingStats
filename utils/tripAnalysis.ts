import type { BicingTrip } from '../types';
import { getBikeType, normalizeBikeId } from './bikeTypes';
import type { BikeTypes } from './bikeTypes';

export type DetailSelection =
  | { kind: 'bike'; id: string; title: string }
  | { kind: 'station'; id: string; title: string }
  | { kind: 'route'; startId: string; endId: string; title: string }
  | { kind: 'day'; date: string; title: string };

export const localDateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export function selectDetailTrips(trips: BicingTrip[], selection: DetailSelection): BicingTrip[] {
  return trips.filter(trip => {
    if (selection.kind === 'bike') {
      const id = normalizeBikeId(trip.bikeId);
      return id !== null && id === normalizeBikeId(selection.id);
    }
    if (selection.kind === 'day') return localDateKey(trip.startDate) === selection.date;
    if (selection.kind === 'station') {
      return trip.stations?.startId === selection.id || trip.stations?.endId === selection.id;
    }
    return trip.stations?.startId === selection.startId && trip.stations?.endId === selection.endId;
  });
}

export function calculateStationBikeMatrix(trips: BicingTrip[], bikeTypes: BikeTypes, stationId: string) {
  const matrix = {
    starts: { mechanical: 0, electric: 0, unknown: 0 },
    ends: { mechanical: 0, electric: 0, unknown: 0 },
  };
  for (const trip of trips) {
    const bikeId = normalizeBikeId(trip.bikeId);
    const type = bikeId ? getBikeType(bikeId, bikeTypes) : null;
    if (trip.stations?.startId === stationId) {
      if (type === 'Mecànica') matrix.starts.mechanical++;
      else if (type === 'Elèctrica') matrix.starts.electric++;
      else matrix.starts.unknown++;
    }
    if (trip.stations?.endId === stationId) {
      if (type === 'Mecànica') matrix.ends.mechanical++;
      else if (type === 'Elèctrica') matrix.ends.electric++;
      else matrix.ends.unknown++;
    }
  }
  return matrix;
}

export function analyzeTrips(trips: BicingTrip[], bikeTypes: BikeTypes, stationId?: string) {
  const hours = Array.from({ length: 24 }, (_, hour) => ({
    hour: `${String(hour).padStart(2, '0')}h`, count: 0, electric: 0, mechanical: 0, unknown: 0,
    starts: 0, ends: 0,
  }));
  const bikes = new Map<string, number>();
  const routes = new Map<string, { start: string; end: string; count: number }>();
  let electric = 0, mechanical = 0, unknown = 0, totalMinutes = 0, knownCost = 0, knownCosts = 0;
  let starts = 0, ends = 0;
  for (const trip of trips) {
    const hour = hours[trip.startDate.getHours()];
    if (!hour) continue;
    hour.count++;
    const id = normalizeBikeId(trip.bikeId);
    if (id === null) {
      unknown++;
      hour.unknown++;
    } else {
      bikes.set(id, (bikes.get(id) || 0) + 1);
      if (getBikeType(id, bikeTypes) === 'Elèctrica') {
        electric++;
        hour.electric++;
      } else {
        mechanical++;
        hour.mechanical++;
      }
    }
    totalMinutes += trip.durationMinutes;
    if (trip.cost !== null && Number.isFinite(trip.cost)) {
      knownCost += trip.cost;
      knownCosts++;
    }
    if (stationId && trip.stations?.startId === stationId) {
      starts++;
      hour.starts++;
    }
    if (stationId && trip.stations?.endId === stationId) {
      ends++;
      const endHour = hours[trip.endDate.getHours()];
      if (endHour) endHour.ends++;
    }
    const s = trip.stations;
    if (s?.startId && s.endId) {
      const key = JSON.stringify([s.startId, s.endId]);
      const route = routes.get(key) || { start: s.startName || `#${s.startId}`, end: s.endName || `#${s.endId}`, count: 0 };
      route.count++;
      routes.set(key, route);
    }
  }
  const peak = Math.max(...hours.map(hour => hour.count));
  const maxStarts = Math.max(...hours.map(hour => hour.starts));
  const maxEnds = Math.max(...hours.map(hour => hour.ends));
  return {
    hours, electric, mechanical, unknown, totalMinutes, knownCost, knownCosts, starts, ends,
    peakHours: peak ? hours.filter(hour => hour.count === peak).map(hour => hour.hour) : [],
    peakStarts: maxStarts ? hours.filter(hour => hour.starts === maxStarts).map(hour => hour.hour) : [],
    peakEnds: maxEnds ? hours.filter(hour => hour.ends === maxEnds).map(hour => hour.hour) : [],
    bikes: [...bikes].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count || Number(a.id) - Number(b.id)),
    routes: [...routes.values()].sort((a, b) => b.count - a.count),
  };
}
