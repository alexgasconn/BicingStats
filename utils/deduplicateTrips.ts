import type { BicingTrip } from '../types';
import { normalizeBikeId } from './bikeTypes';

const costRank = (trip: BicingTrip) => trip.cost === null ? 0 : trip.cost > 0 ? 2 : 1;

const mergeDuplicates = (a: BicingTrip, b: BicingTrip): BicingTrip => {
  const preferred = costRank(b) > costRank(a) ? b : a;
  const other = preferred === b ? a : b;
  const stations = preferred.stations?.startId && preferred.stations.endId ? preferred.stations : other.stations || preferred.stations;
  const alternate = stations === preferred.stations ? other.stations : preferred.stations;
  return stations ? { ...preferred, stations: {
    ...stations,
    bikeModel: stations.bikeModel ?? alternate?.bikeModel ?? null,
    propulsionType: stations.propulsionType ?? alternate?.propulsionType ?? null,
  } } : preferred;
};

export const deduplicateTrips = (trips: BicingTrip[]): BicingTrip[] => {
  const byId = new Map<string, BicingTrip>();
  const withoutId: BicingTrip[] = [];

  for (const trip of trips) {
    if (!trip.id || trip.id.startsWith('row-')) {
      withoutId.push(trip);
      continue;
    }
    const existing = byId.get(trip.id);
    byId.set(trip.id, existing ? mergeDuplicates(existing, trip) : trip);
  }

  const result: BicingTrip[] = [];
  const byBikeAndStart = new Map<string, number>();
  for (const trip of [...byId.values(), ...withoutId]) {
    const bike = normalizeBikeId(trip.bikeId);
    const time = trip.startDate.getTime();
    const key = bike && Number.isFinite(time) ? `${bike}:${time}` : null;
    const index = key === null ? undefined : byBikeAndStart.get(key);
    if (index !== undefined) {
      result[index] = mergeDuplicates(result[index], trip);
    } else {
      if (key !== null) byBikeAndStart.set(key, result.length);
      result.push(trip);
    }
  }
  return result.map((trip, index) => !trip.id || trip.id.startsWith('row-') ? { ...trip, id: `row-${index}` } : trip);
};
