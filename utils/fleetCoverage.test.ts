import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getBikeCategory, getBikeCounts, getCoverageLevel } from './fleetCoverage.ts';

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

test('maps prefixed and padded IDs to the same bike and ignores invalid IDs', () => {
  const counts = getBikeCounts([
    { id: '#0042', count: 2, mechanical: 2, electric: 0 },
    { id: '42', count: 3, mechanical: 0, electric: 3 },
    { id: 'abc', count: 1, mechanical: 1, electric: 0 },
    { id: '0', count: 1, mechanical: 1, electric: 0 },
    { id: '9007199254740992', count: 1, mechanical: 1, electric: 0 },
  ]);
  assert.deepEqual([...counts], [[42, { count: 5, mechanical: 2, electric: 3 }]]);
  assert.equal(getBikeCategory(counts.get(42)).label, 'Tipus mixt');
  assert.equal(getBikeCategory({ mechanical: 1, electric: 0 }).label, 'Mecànica');
  assert.equal(getBikeCategory({ mechanical: 0, electric: 1 }).label, 'Elèctrica');
  assert.equal(getBikeCategory(undefined).label, 'No utilitzada');
});
