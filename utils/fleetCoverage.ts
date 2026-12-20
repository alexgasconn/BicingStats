import type { BicingTrip, TripTypeCounts } from '../types';

const numericBikeId = (id: string) => {
  const number = Number(id.replace(/\D/g, ''));
  return number > 0 && Number.isSafeInteger(number) ? number : null;
};

export const coverageLevels = [
  { min: 0, label: '0%', className: 'bg-gray-50 text-gray-500 border-gray-200' },
  { min: 0, label: '>0–<1%', className: 'bg-rose-100 text-rose-900 border-rose-300' },
  { min: 1, label: '1–<3%', className: 'bg-red-200 text-red-900 border-red-300' },
  { min: 3, label: '3–<5%', className: 'bg-orange-200 text-orange-900 border-orange-300' },
  { min: 5, label: '5–<10%', className: 'bg-amber-200 text-amber-900 border-amber-300' },
  { min: 10, label: '10–<15%', className: 'bg-yellow-200 text-yellow-900 border-yellow-300' },
  { min: 15, label: '15–<25%', className: 'bg-yellow-300 text-yellow-950 border-yellow-400' },
  { min: 25, label: '25–<50%', className: 'bg-lime-200 text-lime-900 border-lime-300' },
  { min: 50, label: '50–<90%', className: 'bg-lime-400 text-lime-950 border-lime-500' },
  { min: 90, label: '90–100%', className: 'bg-green-600 text-white border-green-700' },
] as const;

export const getCoverageLevel = (found: number, total: number) => {
  const percent = total > 0 ? (found / total) * 100 : 0;
  if (percent <= 0) return coverageLevels[0];
  return [...coverageLevels].reverse().find(level => percent >= level.min) ?? coverageLevels[0];
};

export const getBikeCounts = (bikes: ({ id: string; count: number } & TripTypeCounts)[]) => {
  const counts = new Map<number, { count: number } & TripTypeCounts>();
  bikes.forEach(bike => {
    const id = numericBikeId(bike.id);
    if (id !== null) {
      const current = counts.get(id) ?? { count: 0, mechanical: 0, electric: 0 };
      counts.set(id, {
        count: current.count + bike.count,
        mechanical: current.mechanical + bike.mechanical,
        electric: current.electric + bike.electric,
      });
    }
  });
  return counts;
};

export const getFleetCoverageEvolution = (
  trips: Pick<BicingTrip, 'bikeId' | 'startDate'>[],
  start: string,
  end: string,
  period: 'year' | 'month',
) => {
  const idsByPeriod = new Map<string, Set<number>>();
  let maxId = 0;
  for (const trip of trips) {
    const id = numericBikeId(trip.bikeId);
    if (id === null) continue;
    maxId = Math.max(maxId, id);
    if (!Number.isFinite(trip.startDate.getTime())) continue;
    const year = String(trip.startDate.getFullYear()).padStart(4, '0');
    const month = String(trip.startDate.getMonth() + 1).padStart(2, '0');
    const day = String(trip.startDate.getDate()).padStart(2, '0');
    const date = `${year}-${month}-${day}`;
    if (date > end) continue;
    const key = period === 'year' ? year : `${year}-${month}`;
    if (!idsByPeriod.has(key)) idsByPeriod.set(key, new Set());
    idsByPeriod.get(key)!.add(id);
  }

  const points: { period: string; bikes: number; percent: number }[] = [];
  if (!start || !end || start > end) return { maxId, points };
  const [startYear, startMonth] = start.split('-').map(Number);
  const [endYear, endMonth] = end.split('-').map(Number);
  if (!Number.isInteger(startYear) || !Number.isInteger(startMonth) ||
      !Number.isInteger(endYear) || !Number.isInteger(endMonth) ||
      startMonth < 1 || startMonth > 12 || endMonth < 1 || endMonth > 12) return { maxId, points };
  const first = period === 'year' ? startYear : startYear * 12 + startMonth - 1;
  const last = period === 'year' ? endYear : endYear * 12 + endMonth - 1;
  const groupedPeriods = [...idsByPeriod.entries()].sort(([a], [b]) => a.localeCompare(b));
  const accumulated = new Set<number>();
  let groupIndex = 0;
  for (let current = first; current <= last; current++) {
    const key = period === 'year'
      ? String(current).padStart(4, '0')
      : `${String(Math.floor(current / 12)).padStart(4, '0')}-${String(current % 12 + 1).padStart(2, '0')}`;
    while (groupIndex < groupedPeriods.length && groupedPeriods[groupIndex][0] <= key) {
      groupedPeriods[groupIndex][1].forEach(id => accumulated.add(id));
      groupIndex++;
    }
    const bikes = accumulated.size;
    points.push({ period: key, bikes, percent: maxId ? bikes / maxId * 100 : 0 });
  }
  return { maxId, points };
};

export const bikeCategories = {
  unused: { label: 'No utilitzada', className: 'bg-gray-200 text-gray-500' },
  mechanical: { label: 'Mecànica', className: 'bg-red-600 text-white' },
  electric: { label: 'Elèctrica', className: 'bg-yellow-400 text-gray-900' },
} as const;

export const getBikeCategory = (counts?: TripTypeCounts) => {
  if (!counts || (!counts.mechanical && !counts.electric)) return bikeCategories.unused;
  return counts.electric ? bikeCategories.electric : bikeCategories.mechanical;
};
