import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatDuration, leaveLabel, legChips, encodePlace, decodePlace } from './route.js';

test('formatDuration', () => {
  assert.equal(formatDuration(25 * 60), '25 min');
  assert.equal(formatDuration(65 * 60), '1 h 05 min');
  assert.equal(formatDuration(10), '1 min');
});

test('leaveLabel', () => {
  const now = Date.parse('2026-12-09T07:00:00Z');
  const clock = () => '09:30';
  assert.equal(leaveLabel('2026-12-09T06:59:00Z', clock, now), 'Esci ora');
  assert.equal(leaveLabel('2026-12-09T07:06:00Z', clock, now), 'Esci tra 6 min');
  assert.equal(leaveLabel('2026-12-09T08:30:00Z', clock, now), 'Esci alle 09:30');
});

test('legChips salta le camminate brevissime', () => {
  const it = { legs: [
    { mode: 'walk', durationSec: 30 },
    { mode: 'bus', routeShortName: '06', routeColor: 'C8102E' },
    { mode: 'walk', durationSec: 300 },
  ] };
  assert.deepEqual(legChips(it), [{ kind: 'bus', label: '06', color: 'C8102E' }, { kind: 'walk', min: 5 }]);
});

test('encode/decode luogo nell\'URL', () => {
  const p = { lat: 41.1171, lon: 16.8719, name: 'Teatro Petruzzelli, Bari' };
  assert.deepEqual(decodePlace(encodePlace(p)), p);
  assert.equal(decodePlace('x,y'), null);
});

