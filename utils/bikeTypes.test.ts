import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createServer } from 'vite';
import type { BicingTrip } from '../types.ts';

test('deduplicates paid trips and classifies each bike using all available evidence', async () => {
  const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  try {
    const { deduplicateTrips } = await server.ssrLoadModule(path.join(process.cwd(), 'utils', 'deduplicateTrips.ts'));
    const { classifyBikes, getBikeType, readBikeTypes, writeBikeTypes } = await server.ssrLoadModule(path.join(process.cwd(), 'utils', 'bikeTypes.ts'));
    const trip = (id: string, bikeId: string, minute: number, cost: number | null, durationMinutes = 10): BicingTrip => ({
      id, bikeId, startDate: new Date(2024, 0, 1, 10, minute),
      endDate: new Date(2024, 0, 1, 10, minute + durationMinutes),
      durationMinutes, cost, service: 'Bicing',
    });
    const free = trip('1', '#0042', 0, 0);
    const paid = trip('2', '42', 0, 0.35);
    const later = trip('3', '42', 1, 0);
    const missing = trip('4', '?', 0, 0);
    const differentMissing = trip('5', '?', 0, 0.35);
    for (const pair of [[free, paid], [paid, free]]) {
      assert.deepEqual(deduplicateTrips([...pair, later, missing, differentMissing]), [paid, later, missing, differentMissing]);
    }
    assert.equal(deduplicateTrips([trip('6', '123', 0, null), trip('6', '123', 0, 0.35)])[0].cost, 0.35);
    const stations = { startId: '1', endId: '2', startName: 'A', endName: 'B', bikeModel: null, propulsionType: null };
    const merged = deduplicateTrips([{ ...free, stations }, paid]);
    assert.equal(merged[0].cost, 0.35);
    assert.deepEqual(merged[0].stations, stations);
    const withModel = { ...stations, bikeModel: 'BOOST', propulsionType: 'ELECTRIC' };
    const mergedModel = deduplicateTrips([{ ...paid, stations }, { ...free, stations: withModel }]);
    assert.deepEqual(mergedModel[0].stations, withModel);

    const types = classifyBikes([free, paid, later, trip('7', '0957', 0, 0.35), trip('8', '5399', 0, 0), trip('9', '43', 0, 0), trip('10', '44', 0, null), trip('11', '45', 0, 1.25, 31), trip('13', '46', 0, 0.33), trip('14', '47', 0, 0.33, 0), trip('15', '48', 0, 0, 0)]);
    assert.equal(getBikeType('0042', types), 'Elèctrica');
    assert.equal(getBikeType('957', types), 'Mecànica');
    assert.equal(getBikeType('5399', types), 'Elèctrica');
    assert.equal(getBikeType('43', types), 'Mecànica');
    assert.equal(getBikeType('44', types), 'Elèctrica');
    assert.equal(getBikeType('45', types), 'Elèctrica');
    assert.equal(getBikeType('46', types), 'Elèctrica');
    assert.equal(getBikeType('47', types), 'Elèctrica');
    assert.equal(getBikeType('48', types), 'Elèctrica');

    const detail = (bikeId: string, cost: number, bikeModel: string | null, propulsionType: string | null): BicingTrip => ({
      ...trip(`detail-${bikeId}`, bikeId, 0, cost),
      stations: { ...stations, bikeModel, propulsionType },
    });
    const savedMechanical = classifyBikes([trip('free', '7688', 0, 0)]);
    const detailTrips = [
      detail('7688', 0, 'BOOST', null),
      detail('957', 0, null, 'electric_assist'),
      detail('5399', 0.35, 'ICONIC', 'HUMAN'),
      detail('49', 0, 'unknown', null),
    ];
    const detailedTypes = classifyBikes(detailTrips, savedMechanical);
    assert.equal(getBikeType('7688', detailedTypes), 'Elèctrica');
    assert.equal(getBikeType('957', detailedTypes), 'Elèctrica');
    assert.equal(getBikeType('5399', detailedTypes), 'Mecànica');
    assert.equal(getBikeType('49', detailedTypes), 'Mecànica');
    const conflict = [detail('7688', 0, 'BOOST', null), detail('7688', 0, 'ICONIC', 'HUMAN')];
    assert.equal(getBikeType('7688', classifyBikes(conflict)), 'Elèctrica');
    assert.equal(getBikeType('7688', classifyBikes(conflict.reverse())), 'Elèctrica');

    let data = '';
    const storage = {
      setItem: (_key: string, value: string) => { data = value; },
      getItem: () => data || null,
    };
    writeBikeTypes(storage, types);
    const restored = readBikeTypes(storage);
    assert.equal(getBikeType('42', classifyBikes([later], restored)), 'Elèctrica');
    assert.equal(getBikeType('44', classifyBikes([trip('12', '44', 1, 0)], restored)), 'Mecànica');
    writeBikeTypes(storage, detailedTypes);
    assert.deepEqual(readBikeTypes(storage), detailedTypes);
    assert.equal(getBikeType('957', classifyBikes([trip('later', '957', 1, 0)], readBikeTypes(storage))), 'Elèctrica');
    data = '{invalid';
    assert.throws(() => readBikeTypes(storage));
  } finally {
    await server.close();
  }
});
