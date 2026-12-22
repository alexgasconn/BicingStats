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

test('summarizes station visits, repeated trips and neighbourhood percentages without inflating coverage', async () => {
  const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, ws: false }, appType: 'custom' });
  try {
    const { calculateStationStats } = await server.ssrLoadModule(path.join(process.cwd(), 'utils', 'stationStats.ts'));
    const stations = [
      { id: '1', name: 'A', lat: 41.4, lon: 2.1, altitude: null, district: null, neighbourhood: 'Centre' },
      { id: '2', name: 'B', lat: 41.4, lon: 2.2, altitude: null, district: null, neighbourhood: 'Centre' },
      { id: '3', name: 'C', lat: 41.4, lon: 2.3, altitude: null, district: null, neighbourhood: 'Nord' },
    ];
    const trip = (id: string, startId: string | null, endId: string | null, month = 0): BicingTrip => ({
      id, bikeId: '123', startDate: new Date(2024, month, 5, 23, 55), endDate: new Date(2024, month, 6, 0, 5),
      durationMinutes: 10, cost: 0, service: 'Bicing',
      stations: { startId, endId, startName: null, endName: null, bikeModel: null, propulsionType: null },
    });
    const trips = [
      trip('1', '1', '1'), trip('2', '1', '999'), trip('3', null, '3', 2),
      trip('4', null, null), trip('outside', '2', '3', 5),
    ].reverse();
    const stats = calculateStationStats(trips, stations, '2024-01-01', '2024-03-31');
    assert.deepEqual([stats.totalTrips, stats.tripsWithStations, stats.starts, stats.ends, stats.repeated], [4, 3, 2, 3, 1]);
    assert.deepEqual([stats.usedCatalog, stats.catalogTotal, stats.coverage], [2, 3, 2 / 3 * 100]);
    const row = stats.rows.find((item: { id: string }) => item.id === '1');
    assert.deepEqual([row.movements, row.trips, row.days, row.connections], [3, 2, 1, 1]);
    assert.deepEqual([stats.hours[23].starts, stats.hours[0].ends], [2, 3]);
    assert.deepEqual(stats.evolution, [
      { month: '2024-01', stations: 2, discovered: 2, starts: 2, ends: 2 },
      { month: '2024-02', stations: 2, discovered: 0, starts: 0, ends: 0 },
      { month: '2024-03', stations: 3, discovered: 1, starts: 0, ends: 1 },
    ]);
    assert.deepEqual(stats.neighbourhoodCoverage, [
      { name: 'Centre', total: 2, used: 1, coverage: 50, movements: 3, movementShare: 60 },
      { name: 'Nord', total: 1, used: 1, coverage: 100, movements: 1, movementShare: 20 },
    ]);
    assert.equal(stats.unknownNeighbourhoodMovements, 1);
    const narrowed = calculateStationStats(trips, stations, '2024-03-01', '2024-03-31');
    assert.deepEqual(narrowed.rows.map((item: { id: string }) => item.id), ['3']);
    assert.deepEqual(narrowed.evolution, [{ month: '2024-03', stations: 1, discovered: 1, starts: 0, ends: 1 }]);
    const revisited = calculateStationStats([trip('later', '1', '3', 2), ...trips], stations, '2024-01-01', '2024-03-31');
    const returning = revisited.rows.find((item: { id: string }) => item.id === '1');
    assert.deepEqual([returning.days, returning.firstUsed.getMonth(), returning.lastUsed.getMonth()], [2, 0, 2]);
    assert.deepEqual(revisited.evolution.map((point: { discovered: number }) => point.discovered), [2, 0, 1]);
  } finally {
    await server.close();
  }
});

test('keeps stations with no catalog and handles an empty station period without fabricated percentages', async () => {
  const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, ws: false }, appType: 'custom' });
  try {
    const { calculateStationStats } = await server.ssrLoadModule(path.join(process.cwd(), 'utils', 'stationStats.ts'));
    const empty = calculateStationStats([], [], '2024-01-01', '2024-02-29');
    assert.equal(empty.coverage, null);
    assert.deepEqual(empty.rows, []);
    assert.deepEqual(empty.neighbourhoodCoverage, []);
    assert.equal(empty.unknownNeighbourhoodMovements, 0);
    assert.ok(empty.evolution.every((point: { stations: number; discovered: number }) => point.stations === 0 && point.discovered === 0));
    const trips: BicingTrip[] = [{
      id: 'old', bikeId: '123', startDate: new Date(2024, 0, 2), endDate: new Date(2024, 0, 2, 0, 10),
      durationMinutes: 10, cost: 0, service: 'Bicing',
      stations: { startId: '999', endId: null, startName: 'Antiga', endName: null, bikeModel: null, propulsionType: null },
    }];
    const stats = calculateStationStats(trips, [], '2024-01-01', '2024-02-29');
    assert.equal(stats.rows[0].name, 'Antiga');
    assert.equal(stats.coverage, null);
    assert.equal(stats.unknownNeighbourhoodMovements, 1);
  } finally {
    await server.close();
  }
});
