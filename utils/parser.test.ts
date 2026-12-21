import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { parseCSV } from './parser.ts';

test('reads the app Excel export without confusing bike IDs with trip IDs or calculated costs', () => {
  const sheet = XLSX.utils.aoa_to_sheet([
    ['Data Inici', 'Data Fi', 'Durada (min)', 'Bici ID', 'Tipus', 'Cost Calc. (€)', 'Cost Original (€)'],
    ['20/12/2026, 12:10:15', '20/12/2026, 12:23:15', 13, '1234', 'Mecànica', '0.35', '0.00'],
    ['21/12/2026 10:00:00', '21/12/2026 10:05:00', 5, '1234', 'Mecànica', '0.00', 'N/D'],
  ]);
  const trips = parseCSV(XLSX.utils.sheet_to_csv(sheet));
  assert.equal(trips.length, 2);
  assert.deepEqual(trips.map(trip => trip.id), ['row-1', 'row-2']);
  assert.deepEqual(trips.map(trip => trip.bikeId), ['1234', '1234']);
  assert.deepEqual(trips.map(trip => trip.cost), [0, null]);
  assert.equal(trips[0].durationMinutes, 13);
  assert.equal(trips[0].startDate.getHours(), 12);
  assert.equal(trips[0].endDate.getMinutes(), 23);
});

test('preserves Smou liquidation IDs and quoted values', () => {
  const trips = parseCSV('Número liquidació,Data inici,Matrícula,Import\n42,"01/02/2024, 08:15:00",1234,"1,50"');
  assert.equal(trips[0].id, '42');
  assert.equal(trips[0].cost, 1.5);
  assert.equal(trips[0].startDate.getHours(), 8);
});

test('does not invent original costs when only calculated costs or empty values are available', () => {
  const calculatedOnly = parseCSV('Data inici;Matrícula;Cost Calc.\n01/02/2024 08:15;1234;0.35');
  const missing = parseCSV('Data inici;Matrícula;Import\n01/02/2024 08:15;1234;\n02/02/2024 08:15;1234;0');
  assert.equal(calculatedOnly[0].cost, null);
  assert.deepEqual(missing.map(trip => trip.cost), [null, 0]);
});

test('preserves station information when reimporting an app export', () => {
  const sheet = XLSX.utils.aoa_to_sheet([
    ['Número liquidació', 'Data Inici', 'Data Fi', 'Durada (min)', 'Bici ID', 'Estació origen ID', 'Estació origen nom', 'Estació destí ID', 'Estació destí nom', 'Model bici', 'Propulsió bici', 'Cost Original (€)'],
    ['123', '21/12/2026 10:00:00', '21/12/2026 10:10:00', 10, '42', '1', 'Origen', '2', 'Destí', 'BOOST', 'ELECTRIC', '0.35'],
  ]);
  const [trip] = parseCSV(XLSX.utils.sheet_to_csv(sheet));
  assert.equal(trip.id, '123');
  assert.deepEqual(trip.stations, { startId: '1', endId: '2', startName: 'Origen', endName: 'Destí', bikeModel: 'BOOST', propulsionType: 'ELECTRIC' });
});

test('preserves bicycle model when station IDs are missing', () => {
  const [trip] = parseCSV('Data inici;Matrícula;Model bici;Propulsió bici\n01/02/2024 08:15;7688;BOOST;ELECTRIC');
  assert.equal(trip.stations?.bikeModel, 'BOOST');
  assert.equal(trip.stations?.propulsionType, 'ELECTRIC');
});
