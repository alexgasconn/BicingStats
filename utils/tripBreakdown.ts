import type { TripTypeCounts } from '../types';

export const addTripType = (counts: Record<string, TripTypeCounts>, key: string, isElectric: boolean) => {
  const entry = counts[key] ?? (counts[key] = { mechanical: 0, electric: 0 });
  if (isElectric) entry.electric++;
  else entry.mechanical++;
};

export const getTripTypeCounts = (counts: Record<string, TripTypeCounts>, key: string): TripTypeCounts =>
  counts[key] ?? { mechanical: 0, electric: 0 };
