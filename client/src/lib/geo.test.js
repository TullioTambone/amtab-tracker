import { test } from 'node:test';
import assert from 'node:assert/strict';
import { haversineDistance, formatDistance, sortByDistance } from './geo.js';
import { searchStops } from './search.js';
import { minutesUntil, formatDelay, formatWait } from './time.js';

test('haversine: stesso punto = 0', () => {
  assert.equal(haversineDistance(41.1, 16.8, 41.1, 16.8), 0);
});

test('haversine: 1 grado di latitudine ≈ 111,2 km', () => {
  const d = haversineDistance(41, 16.87, 42, 16.87);
  assert.ok(Math.abs(d - 111195) < 50, `distanza ${d}`);
});

test('haversine: Bari Centrale → Basilica di San Nicola ≈ 1,6 km', () => {
  const d = haversineDistance(41.1177, 16.8697, 41.1307, 16.8701);
  assert.ok(d > 1400 && d < 1600, `distanza ${d}`);
});

test('formatDistance', () => {
  assert.equal(formatDistance(347), '350 m');
  assert.equal(formatDistance(1234), '1,2 km');
});

test('sortByDistance', () => {
  const r = sortByDistance([{ id: 'b', lat: 41.2, lon: 16.8 }, { id: 'a', lat: 41.11, lon: 16.87 }], 41.1171, 16.8719);
  assert.deepEqual(r.map((x) => x.id), ['a', 'b']);
});

test('searchStops: codice, nome, accenti', () => {
  const stops = [
    { id: '1', code: '01378004', name: 'Piazza Moro' },
    { id: '2', code: '01384102', name: 'Via Città di Bitonto' },
  ];
  assert.equal(searchStops(stops, '01378')[0].id, '1');
  assert.equal(searchStops(stops, 'citta bitonto')[0].id, '2');
  assert.equal(searchStops(stops, '').length, 0);
});

test('time helpers', () => {
  const now = Date.parse('2026-12-07T10:00:00Z');
  assert.equal(minutesUntil('2026-12-07T10:05:30Z', now), 5);
  assert.equal(formatDelay(180), '+3 min');
  assert.equal(formatDelay(10), 'in orario');
  assert.equal(formatWait(0), 'In arrivo');
  assert.equal(formatWait(75), '1 h 15 min');
});
