import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import type { BicingStats, BicingTrip, TariffRules } from '../types.ts';

test('uses one bike classification across all periods and filters', async () => {
  const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { useBicingStats } = await server.ssrLoadModule(path.join(process.cwd(), 'hooks', 'useBicingStats.ts'));
    const { classifyBikes } = await server.ssrLoadModule(path.join(process.cwd(), 'utils', 'bikeTypes.ts'));
    const trip = (id: string, bikeId: string, month: number, day: number, cost: number): BicingTrip => ({
      id, bikeId, startDate: new Date(2024, month, day, 8), endDate: new Date(2024, month, day, 8, 10),
      durationMinutes: 10, cost, service: 'Bicing',
    });
    const trips = [
      trip('1', '1117', 0, 1, 0), trip('2', '5399', 0, 1, 0),
      trip('3', '42', 0, 2, 0), trip('4', '42', 1, 1, 0.35),
    ];
    const tariff: TariffRules = { id: 'test', name: 'test', price: 0, baseMec: 0, baseElec: 0.35, midMec: 0, midElec: 0, maxPrice: 0 };
    const bikeTypes = classifyBikes(trips);
    const calculate = (end: string, filter: 'all' | 'mecanica' | 'electrica') => {
      const results: BicingStats[] = [];
      const Probe = () => {
        results.push(useBicingStats(trips, '2024-01-01', end, tariff, bikeTypes, filter));
        return null;
      };
      renderToStaticMarkup(React.createElement(Probe));
      return results[0];
    };

    const all = calculate('2024-02-01', 'all');
    for (const series of [all.tripsByDate, all.tripsByWeek, all.tripsByMonth, all.tripsByYear, all.tripsByHour, all.tripsByDay, all.tripsByMonthName]) {
      assert.equal(series.reduce((sum, item) => sum + item.count, 0), 4);
      for (const item of series) assert.equal(item.mechanical + item.electric, item.count);
    }
    assert.deepEqual(all.tripsByDate[0], { date: all.tripsByDate[0].date, isoDate: '2024-01-01', timestamp: new Date(2024, 0, 1).getTime(), count: 2, mechanical: 1, electric: 1 });
    assert.deepEqual(all.tripsByWeek[0], { week: '2024-W01', label: '2024-W01', count: 3, mechanical: 1, electric: 2 });
    assert.deepEqual(all.tripsByMonth.map(({ month, count, mechanical, electric }) => ({ month, count, mechanical, electric })), [
      { month: '2024-01', count: 3, mechanical: 1, electric: 2 },
      { month: '2024-02', count: 1, mechanical: 0, electric: 1 },
    ]);
    assert.deepEqual(all.tripsByDay[0], { day: 'Dil', fullDay: 'Dilluns', count: 2, mechanical: 1, electric: 1 });
    assert.deepEqual(all.tripsByHour[8], { hour: '08h', count: 4, mechanical: 1, electric: 3 });
    assert.deepEqual(all.tripsByMonthName[2], { month: 'Mar', count: 0, mechanical: 0, electric: 0 });
    const bike = all.allBikes.find(bike => bike.id === '42');
    assert.deepEqual({ mechanical: bike?.mechanical, electric: bike?.electric }, { mechanical: 0, electric: 2 });

    const january = calculate('2024-01-31', 'all');
    assert.equal(january.totalTrips, 3);
    assert.equal(january.allBikes.find(bike => bike.id === '42')?.electric, 1);
    const mechanical = calculate('2024-02-01', 'mecanica');
    const electric = calculate('2024-02-01', 'electrica');
    assert.deepEqual([mechanical.totalTrips, mechanical.tripsByHour[8].mechanical, mechanical.tripsByHour[8].electric], [1, 1, 0]);
    assert.deepEqual([electric.totalTrips, electric.tripsByHour[8].mechanical, electric.tripsByHour[8].electric], [3, 0, 3]);
  } finally {
    await server.close();
  }
});
