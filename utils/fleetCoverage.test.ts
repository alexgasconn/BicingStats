import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getBikeCategory, getBikeCounts, getCoverageLevel, getFleetCoverageEvolution } from './fleetCoverage.ts';

test('distinguishes low coverage and applies exact percentage boundaries', () => {
  const cases: [number, string][] = [
    [0, '0%'], [1, '>0–<1%'], [10, '1–<3%'], [30, '3–<5%'],
    [50, '5–<10%'], [100, '10–<15%'], [150, '15–<25%'],
    [250, '25–<50%'], [500, '50–<90%'], [900, '90–100%'],
  ];
  for (const [found, label] of cases) {
    assert.equal(getCoverageLevel(found, 1000).label, label);
  }
  assert.equal(getCoverageLevel(1, 100).label, '1–<3%');
  assert.equal(getCoverageLevel(0, 0).label, '0%');
});

test('accumulates distinct bikes across periods using the highest ID from all loaded trips', () => {
  const trips = [
    { bikeId: '#0042', startDate: new Date(2024, 0, 1) },
    { bikeId: '42', startDate: new Date(2024, 0, 2) },
    { bikeId: '99', startDate: new Date(2024, 0, 3) },
    { bikeId: '87', startDate: new Date(2024, 0, 1) },
    { bikeId: '42', startDate: new Date(2024, 2, 1) },
    { bikeId: '45', startDate: new Date(2024, 2, 1) },
    { bikeId: '1000', startDate: new Date(2025, 0, 1) },
    { bikeId: '?', startDate: new Date(2024, 1, 1) },
    { bikeId: '9007199254740992', startDate: new Date(2024, 1, 2) },
  ];
  const monthly = getFleetCoverageEvolution(trips, '2024-01-02', '2024-03-31', 'month');
  assert.equal(monthly.maxId, 1000);
  assert.deepEqual(monthly.points, [
    { period: '2024-01', bikes: 3, percent: 0.3 },
    { period: '2024-02', bikes: 3, percent: 0.3 },
    { period: '2024-03', bikes: 4, percent: 0.4 },
  ]);
  const yearly = getFleetCoverageEvolution(trips, '2024-01-01', '2025-12-31', 'year');
  assert.deepEqual(yearly.points, [
    { period: '2024', bikes: 4, percent: 0.4 },
    { period: '2025', bikes: 5, percent: 0.5 },
  ]);
  assert.deepEqual(getFleetCoverageEvolution(trips, '2024-02-01', '2024-02-29', 'month').points, [
    { period: '2024-02', bikes: 3, percent: 0.3 },
  ]);
  assert.deepEqual(getFleetCoverageEvolution([], '2024-01-01', '2024-01-31', 'month'), {
    maxId: 0, points: [{ period: '2024-01', bikes: 0, percent: 0 }],
  });
});

test('maps prefixed and padded IDs to the same bike and ignores invalid IDs', () => {
  const counts = getBikeCounts([
    { id: '#0042', count: 2, mechanical: 2, electric: 0 },
    { id: '42', count: 3, mechanical: 0, electric: 3 },
    { id: 'abc', count: 1, mechanical: 1, electric: 0 },
    { id: '0', count: 1, mechanical: 1, electric: 0 },
    { id: '9007199254740992', count: 1, mechanical: 1, electric: 0 },
  ]);
  assert.deepEqual([...counts], [[42, { count: 5, mechanical: 2, electric: 3 }]]);
  assert.equal(getBikeCategory(counts.get(42)).label, 'Elèctrica');
  assert.equal(getBikeCategory({ mechanical: 1, electric: 0 }).label, 'Mecànica');
  assert.equal(getBikeCategory({ mechanical: 0, electric: 1 }).label, 'Elèctrica');
  assert.equal(getBikeCategory(undefined).label, 'No utilitzada');
});
