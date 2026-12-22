import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createServer } from 'vite';
import type { BicingTrip } from '../types.ts';

test('selects bikes, local days, stations and directed routes and summarizes original costs', async () => {
  const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, ws: false }, appType: 'custom' });
  try {
    const { selectDetailTrips, analyzeTrips, calculateStationBikeMatrix } = await server.ssrLoadModule(path.join(process.cwd(), 'utils', 'tripAnalysis.ts'));
    const { classifyBikes } = await server.ssrLoadModule(path.join(process.cwd(), 'utils', 'bikeTypes.ts'));
    const station = (startId: string | null, endId: string | null) => ({
      startId, endId, startName: null, endName: null, bikeModel: null, propulsionType: null,
    });
    const make = (id: string, bikeId: string, startDate: Date, endDate: Date, cost: number | null, start: string | null, end: string | null): BicingTrip => ({
      id, bikeId, startDate, endDate, durationMinutes: 10, cost, service: 'Bicing', stations: station(start, end),
    });
    const trips = [
      make('1', '#0042', new Date(2024, 0, 1, 23), new Date(2024, 0, 2, 0), 0.35, '1', '2'),
      make('2', '42', new Date(2024, 0, 2, 8), new Date(2024, 0, 2, 8, 10), null, '2', '1'),
      make('3', '1117', new Date(2024, 0, 2, 8), new Date(2024, 0, 2, 8, 10), 0, '1', '1'),
      make('4', '?', new Date(2024, 0, 2, 9), new Date(2024, 0, 2, 9, 10), null, '1', null),
    ];
    const ids = (selection: object) => selectDetailTrips(trips, selection).map((trip: BicingTrip) => trip.id);
    assert.deepEqual(ids({ kind: 'bike', id: '42' }), ['1', '2']);
    assert.deepEqual(ids({ kind: 'day', date: '2024-01-02' }), ['2', '3', '4']);
    assert.deepEqual(ids({ kind: 'station', id: '1' }), ['1', '2', '3', '4']);
    assert.deepEqual(ids({ kind: 'route', startId: '1', endId: '2' }), ['1']);
    assert.deepEqual(ids({ kind: 'route', startId: '2', endId: '1' }), ['2']);
    const summary = analyzeTrips(trips, classifyBikes(trips), '1');
    assert.deepEqual([summary.electric, summary.mechanical, summary.unknown], [2, 1, 1]);
    assert.deepEqual([summary.starts, summary.ends], [3, 2]);
    assert.equal(summary.hours[23].starts, 1);
    assert.equal(summary.hours[0].ends, 0);
    assert.equal(summary.hours[8].ends, 2);
    assert.deepEqual(summary.peakHours, ['08h']);
    assert.deepEqual(summary.peakEnds, ['08h']);
    assert.equal(summary.knownCosts, 2);
    assert.equal(summary.knownCost, 0.35);
    assert.deepEqual(summary.bikes, [{ id: '42', count: 2 }, { id: '1117', count: 1 }]);
    const bikeTypes = {
      '42': { type: 'Elèctrica', evidence: 'known' },
      '1117': { type: 'Mecànica', evidence: 'known' },
    } as const;
    assert.deepEqual(calculateStationBikeMatrix(trips, bikeTypes, '1'), {
      starts: { mechanical: 1, electric: 1, unknown: 1 },
      ends: { mechanical: 1, electric: 1, unknown: 0 },
    });
  } finally {
    await server.close();
  }
});
