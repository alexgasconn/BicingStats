import type { BicingTrip } from '../types';
import type { Station } from './stations';
import { calculateGeography } from './geography';
import { localDateKey } from './tripAnalysis';

export function calculateStationStats(trips: BicingTrip[], stations: Station[], startDate: string, endDate: string) {
  const filtered = trips.filter(trip => {
    const date = localDateKey(trip.startDate);
    return date >= startDate && date <= endDate;
  });
  const geo = calculateGeography(filtered, stations);
  const activity = new Map<string, {
    trips: number; days: Set<string>; connections: Set<string>; firstUsed: Date; lastUsed: Date;
  }>();
  const hours = Array.from({ length: 24 }, (_, hour) => ({
    hour: `${String(hour).padStart(2, '0')}h`, starts: 0, ends: 0,
  }));
  const months = new Map<string, { starts: number; ends: number; discovered: Set<string> }>();
  const firstSeen = new Map<string, string>();
  let tripsWithStations = 0;
  for (const trip of filtered) {
    const startId = trip.stations?.startId, endId = trip.stations?.endId;
    if (!startId && !endId) continue;
    tripsWithStations++;
    const date = localDateKey(trip.startDate);
    const monthKey = date.slice(0, 7);
    const month = months.get(monthKey) || { starts: 0, ends: 0, discovered: new Set<string>() };
    if (startId) {
      hours[trip.startDate.getHours()].starts++;
      month.starts++;
    }
    if (endId) {
      hours[trip.endDate.getHours()].ends++;
      month.ends++;
    }
    months.set(monthKey, month);
    for (const id of new Set([startId, endId])) {
      if (!id) continue;
      const item = activity.get(id) || {
        trips: 0, days: new Set<string>(), connections: new Set<string>(),
        firstUsed: trip.startDate, lastUsed: trip.startDate,
      };
      item.trips++;
      item.days.add(date);
      if (trip.startDate < item.firstUsed) item.firstUsed = trip.startDate;
      if (trip.startDate > item.lastUsed) item.lastUsed = trip.startDate;
      const other = id === startId ? endId : startId;
      if (other && other !== id) item.connections.add(other);
      activity.set(id, item);
      const first = firstSeen.get(id);
      if (!first || monthKey < first) firstSeen.set(id, monthKey);
    }
  }
  for (const [id, month] of firstSeen) months.get(month)!.discovered.add(id);
  const rows = geo.usage.map(item => {
    const detail = activity.get(item.id)!;
    return {
      ...item, movements: item.starts + item.ends, trips: detail.trips, days: detail.days.size,
      connections: detail.connections.size, firstUsed: detail.firstUsed, lastUsed: detail.lastUsed,
    };
  });
  const evolution: { month: string; stations: number; discovered: number; starts: number; ends: number }[] = [];
  const [startYear, startMonth] = startDate.split('-').map(Number);
  const [endYear, endMonth] = endDate.split('-').map(Number);
  let accumulated = 0;
  for (let index = startYear * 12 + startMonth - 1; startDate <= endDate && index <= endYear * 12 + endMonth - 1; index++) {
    const key = `${String(Math.floor(index / 12)).padStart(4, '0')}-${String(index % 12 + 1).padStart(2, '0')}`;
    const month = months.get(key);
    const discovered = month?.discovered.size || 0;
    accumulated += discovered;
    evolution.push({ month: key, stations: accumulated, discovered, starts: month?.starts || 0, ends: month?.ends || 0 });
  }
  const catalogIds = new Set(stations.map(station => station.id));
  const usedCatalog = rows.filter(row => catalogIds.has(row.id)).length;
  const starts = rows.reduce((sum, row) => sum + row.starts, 0);
  const ends = rows.reduce((sum, row) => sum + row.ends, 0);
  const movements = starts + ends;
  const usedIds = new Set(rows.map(row => row.id));
  const neighbourhoodTotals = new Map<string, { name: string; total: number; used: number }>();
  for (const station of new Map(stations.map(station => [station.id, station])).values()) {
    if (!station.neighbourhood) continue;
    const area = neighbourhoodTotals.get(station.neighbourhood) || { name: station.neighbourhood, total: 0, used: 0 };
    area.total++;
    if (usedIds.has(station.id)) area.used++;
    neighbourhoodTotals.set(area.name, area);
  }
  const areaMovements = new Map(geo.neighbourhoods.map(area => [area.name, area.count]));
  const neighbourhoodCoverage = [...neighbourhoodTotals.values()].map(area => ({
    ...area, coverage: area.used / area.total * 100,
    movements: areaMovements.get(area.name) || 0,
    movementShare: movements ? (areaMovements.get(area.name) || 0) / movements * 100 : 0,
  })).sort((a, b) => b.movements - a.movements || a.name.localeCompare(b.name));
  return {
    rows, hours, evolution, neighbourhoods: geo.neighbourhoods, neighbourhoodCoverage,
    unknownNeighbourhoodMovements: movements - geo.neighbourhoods.reduce((sum, area) => sum + area.count, 0),
    tripsWithStations, totalTrips: filtered.length,
    starts, ends,
    repeated: rows.filter(row => row.trips > 1).length,
    catalogTotal: catalogIds.size, usedCatalog,
    coverage: catalogIds.size ? usedCatalog / catalogIds.size * 100 : null,
  };
}
