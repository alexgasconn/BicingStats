import type { BicingTrip } from '../types';
import type { Station } from './stations';

export interface MapRoute {
  startId: string;
  endId: string;
  start: string;
  end: string;
  count: number;
  startStation: Station;
  endStation: Station;
}

export function straightLineKm(a: Station, b: Station): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function calculateGeography(trips: BicingTrip[], stations: Station[]) {
  const stationMap = new Map(stations.map(station => [station.id, station]));
  const usage = new Map<string, { id: string; name: string; starts: number; ends: number; station?: Station }>();
  const routes = new Map<string, { startId: string; endId: string; start: string; end: string; count: number }>();
  const neighbourhoods = new Map<string, number>();
  let withDetails = 0, withCoordinates = 0, withHeights = 0, distance = 0, ascent = 0, descent = 0;
  const bump = (id: string, name: string | null, kind: 'starts' | 'ends') => {
    const station = stationMap.get(id);
    const item = usage.get(id) || { id, name: name || station?.name || `Estació ${id}`, starts: 0, ends: 0, station };
    item[kind]++;
    usage.set(id, item);
    if (station?.neighbourhood) {
      neighbourhoods.set(station.neighbourhood, (neighbourhoods.get(station.neighbourhood) || 0) + 1);
    }
  };
  for (const trip of trips) {
    const s = trip.stations;
    if (!s) continue;
    if (s.startId) bump(s.startId, s.startName, 'starts');
    if (s.endId) bump(s.endId, s.endName, 'ends');
    if (!s.startId || !s.endId) continue;
    withDetails++;
    const a = stationMap.get(s.startId), b = stationMap.get(s.endId);
    const key = JSON.stringify([s.startId, s.endId]);
    const route = routes.get(key) || { startId: s.startId, endId: s.endId, start: s.startName || a?.name || `Estació ${s.startId}`, end: s.endName || b?.name || `Estació ${s.endId}`, count: 0 };
    route.count++;
    routes.set(key, route);
    if (!a || !b) continue;
    withCoordinates++;
    distance += straightLineKm(a, b);
    if (a.altitude !== null && b.altitude !== null) {
      withHeights++;
      const difference = b.altitude - a.altitude;
      if (difference > 0) ascent += difference;
      else descent -= difference;
    }
  }
  const sortedRoutes = [...routes.values()].sort((a, b) => b.count - a.count);
  const mapRoutes: MapRoute[] = sortedRoutes.flatMap(route => {
    const startStation = stationMap.get(route.startId), endStation = stationMap.get(route.endId);
    if (!startStation || !endStation ||
        (startStation.lat === endStation.lat && startStation.lon === endStation.lon)) return [];
    return [{ ...route, startStation, endStation }];
  });
  return {
    usage: [...usage.values()].sort((a, b) => b.starts + b.ends - a.starts - a.ends),
    routes: sortedRoutes,
    mapRoutes,
    neighbourhoods: [...neighbourhoods].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    withDetails, withCoordinates, withHeights, distance, ascent, descent,
  };
}
