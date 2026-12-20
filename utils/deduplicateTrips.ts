import type { BicingTrip } from '../types';
import { normalizeBikeId } from './bikeTypes';

const costRank = (trip: BicingTrip) => trip.cost === null ? 0 : trip.cost > 0 ? 2 : 1;

export const deduplicateTrips = (trips: BicingTrip[]): BicingTrip[] => {
  const byId = new Map<string, BicingTrip>();
  const withoutId: BicingTrip[] = [];

  for (const trip of trips) {
    if (!trip.id || trip.id.startsWith('row-')) {
      withoutId.push(trip);
      continue;
    }
    const existing = byId.get(trip.id);
    if (!existing || costRank(trip) > costRank(existing)) byId.set(trip.id, trip);
  }

  const result: BicingTrip[] = [];
  const byBikeAndStart = new Map<string, number>();
  for (const trip of [...byId.values(), ...withoutId]) {
    const bike = normalizeBikeId(trip.bikeId);
    const time = trip.startDate.getTime();
    const key = bike && Number.isFinite(time) ? `${bike}:${time}` : null;
    const index = key === null ? undefined : byBikeAndStart.get(key);
    if (index !== undefined) {
      if (costRank(trip) > costRank(result[index])) result[index] = trip;
    } else {
      if (key !== null) byBikeAndStart.set(key, result.length);
      result.push(trip);
    }
  }
  return result.map((trip, index) => !trip.id || trip.id.startsWith('row-') ? { ...trip, id: `row-${index}` } : trip);
};
