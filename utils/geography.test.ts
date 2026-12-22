import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createServer } from 'vite';
import type { BicingTrip } from '../types.ts';

test('calculates geographically covered trips, directed routes and station visits without inventing missing data', async () => {
  const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, ws: false }, appType: 'custom' });
  try {
    const { calculateGeography, straightLineKm } = await server.ssrLoadModule(path.join(process.cwd(), 'utils', 'geography.ts'));
    const { parseStationFeed } = await server.ssrLoadModule(path.join(process.cwd(), 'utils', 'stations.ts'));
    const stations = parseStationFeed({ data: { stations: [
      { station_id: '1', name: 'A', lat: 41.4, lon: 2.1, altitude: 10, cross_street: '02-Eixample/05-Fort Pienc' },
      { station_id: '2', name: 'B', lat: 41.4, lon: 2.11, altitude: 30, cross_street: '02-Eixample/06-Dreta' },
    ] } });
    const base = { startDate: new Date(), endDate: new Date(), bikeId: '1', durationMinutes: 10, cost: 0, service: 'Bicing' };
    const detail = (startId: string, endId: string) => ({ startId, endId, startName: null, endName: null, bikeModel: null, propulsionType: null });
    const trips: BicingTrip[] = [
      { ...base, id: '1', stations: detail('1', '2') }, { ...base, id: '2', stations: detail('1', '2') },
      { ...base, id: '3', stations: detail('2', '1') }, { ...base, id: '4', stations: detail('1', '999') },
      { ...base, id: '5' }, { ...base, id: '6', stations: { ...detail('1', '2'), endId: null } },
    ];
    const geo = calculateGeography(trips, stations);
    assert.deepEqual([geo.withDetails, geo.withCoordinates, geo.withHeights], [4, 3, 3]);
    assert.deepEqual([geo.ascent, geo.descent], [40, 20]);
    assert.ok(Math.abs(geo.distance - straightLineKm(stations[0], stations[1]) * 3) < 1e-10);
    assert.deepEqual(geo.routes.map((route: { count: number }) => route.count), [2, 1, 1]);
    assert.deepEqual(geo.mapRoutes.map((route: { startId: string; endId: string; count: number }) =>
      [route.startId, route.endId, route.count]), [['1', '2', 2], ['2', '1', 1]]);
    assert.deepEqual(geo.usage.find((s: { id: string }) => s.id === '1')?.starts, 4);
    assert.throws(() => parseStationFeed({ data: { stations: [] } }));
  } finally {
    await server.close();
  }
});

test('excludes missing and coincident endpoints from drawable routes without removing them from route statistics', async () => {
  const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, ws: false }, appType: 'custom' });
  try {
    const { calculateGeography } = await server.ssrLoadModule(path.join(process.cwd(), 'utils', 'geography.ts'));
    const stations = [
      { id: '1', name: 'A', lat: 41.4, lon: 2.1, altitude: null, district: null, neighbourhood: null },
      { id: '2', name: 'B', lat: 41.4, lon: 2.1, altitude: null, district: null, neighbourhood: null },
    ];
    const trips: BicingTrip[] = ['1', '2', '999'].map((endId, index) => ({
      id: String(index), bikeId: '1', startDate: new Date(), endDate: new Date(),
      durationMinutes: 10, cost: 0, service: 'Bicing',
      stations: { startId: '1', endId, startName: null, endName: null, bikeModel: null, propulsionType: null },
    }));
    const geo = calculateGeography(trips, stations);
    assert.equal(geo.routes.length, 3);
    assert.deepEqual(geo.mapRoutes, []);
    assert.deepEqual(calculateGeography([], stations).mapRoutes, []);
  } finally {
    await server.close();
  }
});
