import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { importSmou } from './smou.ts';
import { parseCSV } from './parser.ts';

const trips = [
  { id: 1, date: '2024-01-01T12:00:00.000Z', display: '01/01/2024 12:00' },
  { id: 2, date: '2024-01-02T12:00:00.000Z', display: '02/01/2024 12:00' },
  { id: 3, date: '2024-01-03T12:00:00.000Z', display: '03/01/2024 12:00' },
  { id: 4, date: '2024-01-04T12:00:00.000Z', display: '04/01/2024 12:00' },
];

async function exerciseImport(truncate: 'list' | 'export' | 'export-error' | 'permanent-error') {
  const originalFetch = globalThis.fetch;
  const exports: number[] = [];
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith('/oauth/token')) {
      return Response.json({ access_token: 'test-token' });
    }
    const start = Date.parse(url.searchParams.get('startDateMin')!);
    const end = Date.parse(url.searchParams.get('startDateMax')!);
    const inRange = trips.filter(trip => {
      const time = Date.parse(trip.date);
      return time >= start && time <= end;
    });
    const isWide = end - start > 3 * 24 * 60 * 60 * 1000;
    if (url.pathname.endsWith('/tickets')) {
      const returned = truncate === 'list' && isWide ? inRange.slice(0, 1) : inRange;
      return Response.json(returned.map(trip => ({
        ticketId: trip.id, plateNumber: '123', startDate: trip.date,
        stopDate: new Date(Date.parse(trip.date) + 600_000).toISOString(), parkTime: 600,
      })));
    }
    if (url.pathname.endsWith('/tickets/xls')) {
      exports.push(inRange.length);
      if ((truncate === 'export-error' && isWide) || truncate === 'permanent-error') {
        return new Response(null, { status: 500 });
      }
      const returned = truncate === 'export' && isWide ? inRange.slice(0, 1) : inRange;
      const sheet = XLSX.utils.aoa_to_sheet([
        ['Número liquidació', 'Data inici', 'Matrícula'],
        ...returned.map(trip => [trip.id, trip.display, 'bike']),
      ]);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, sheet, 'Trips');
      const bytes = XLSX.write(workbook, { type: 'buffer', bookType: 'xls' });
      return new Response(bytes);
    }
    throw new Error('Unexpected request');
  };
  try {
    const progress: number[] = [];
    const result = await importSmou('test@example.com', 'password',
      new Date('2024-01-01T00:00:00.000Z'), new Date('2024-01-04T23:59:59.999Z'),
      percent => progress.push(percent));
    const parsed = result.contents.flatMap(parseCSV);
    assert.deepEqual(parsed.map(trip => trip.id).sort(), ['1', '2', '3', '4']);
    assert.equal(progress[0], 0);
    assert.equal(progress[progress.length - 1], 100);
    assert.ok(progress.every((value, index) => index === 0 || value >= progress[index - 1]));
    if (truncate === 'permanent-error') {
      assert.equal(result.unknownCosts, 4);
      assert.ok(parsed.every(trip => trip.cost === null && trip.durationMinutes === 10));
    } else {
      assert.equal(result.unknownCosts, 0);
    }
    return exports;
  } finally {
    globalThis.fetch = originalFetch;
  }
}

test('subdivides a truncated ticket list before exporting', async () => {
  assert.deepEqual(await exerciseImport('list'), [2, 2]);
});

test('subdivides when the export contains fewer trips than the list', async () => {
  assert.deepEqual(await exerciseImport('export'), [4, 2, 2]);
});

test('retries a failing export with smaller intervals', async () => {
  assert.deepEqual(await exerciseImport('export-error'), [4, 2, 2]);
});

test('preserves trips with unknown costs when short exports keep failing', async () => {
  assert.deepEqual(await exerciseImport('permanent-error'), [4, 2, 1, 1, 2, 1, 1]);
});

test('processes separate intervals in parallel with at most six requests', async () => {
  const originalFetch = globalThis.fetch;
  let active = 0;
  let maximum = 0;
  let requests = 0;
  globalThis.fetch = async (input) => {
    if (new URL(String(input)).pathname.endsWith('/oauth/token')) {
      return Response.json({ access_token: 'test-token' });
    }
    active++;
    requests++;
    maximum = Math.max(maximum, active);
    await new Promise(resolve => setTimeout(resolve, 5));
    active--;
    return Response.json([]);
  };
  try {
    const progress: number[] = [];
    const result = await importSmou('test@example.com', 'password',
      new Date(2018, 0, 1), new Date(2023, 11, 31, 23, 59, 59, 999),
      percent => progress.push(percent));
    assert.deepEqual(result.contents, []);
    assert.equal(maximum, 6);
    assert.equal(requests, 18);
    assert.equal(progress[progress.length - 1], 100);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
