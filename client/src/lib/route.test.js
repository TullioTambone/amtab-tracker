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


import { itineraryTags, liveLegsParam, liveText, buildSteps, shouldAdvance } from './route.js';

const it = (arr, transfers, walkMeters, extra = {}) => ({ arrivalTime: arr, transfers, walkMeters, walkOnly: false, legs: [], ...extra });

test('itineraryTags', () => {
  const tags = itineraryTags([
    it('2026-12-09T08:00:00Z', 1, 300),
    it('2026-12-09T08:05:00Z', 0, 800),
    it('2026-12-09T08:06:00Z', 1, 200, { variant: true }),
    { walkOnly: true, arrivalTime: '2026-12-09T08:30:00Z', legs: [] },
  ]);
  assert.deepEqual(tags, [['Il più veloce'], ['Senza cambi'], ['Meno a piedi', 'Altra linea'], ['Solo a piedi']]);
});

const busLeg = { mode: 'bus', tripId: 'T1', from: { stopId: 'A', lat: 41.1, lon: 16.86 }, to: { stopId: 'B', lat: 41.11, lon: 16.87 } };
const walkLeg = { mode: 'walk', from: { lat: 41.099, lon: 16.859 }, to: { stopId: 'A', lat: 41.1, lon: 16.86 } };

test('liveLegsParam e liveText', () => {
  assert.equal(liveLegsParam({ legs: [walkLeg, busLeg] }), 'T1:A:B');
  assert.equal(liveText({ status: 'approaching', stopsAway: 3 }), 'Il bus è a 3 fermate');
  assert.equal(liveText({ status: 'approaching', stopsAway: 0 }), 'Il bus sta arrivando alla fermata');
  assert.equal(liveText({ status: 'riding', stopsToAlight: 1 }), 'Mancano 1 fermata');
  assert.equal(liveText({ status: 'scheduled' }), null);
});

test('buildSteps e avanzamento automatico', () => {
  const steps = buildSteps({ legs: [walkLeg, busLeg] });
  assert.deepEqual(steps.map((s) => s.kind), ['walk', 'wait', 'ride', 'arrive']);
  // a piedi: arrivato quando sei a meno di 35 m dalla fermata
  assert.equal(shouldAdvance(steps[0], walkLeg, { position: { lat: 41.0995, lon: 16.8595 } }), false);
  assert.equal(shouldAdvance(steps[0], walkLeg, { position: { lat: 41.1001, lon: 16.8601 } }), true);
  // attesa: il bus è ripartito e sei vicino al bus
  const live = { status: 'riding', vehicle: { lat: 41.1003, lon: 16.8603 } };
  assert.equal(shouldAdvance(steps[1], busLeg, { position: { lat: 41.1, lon: 16.86 }, live: { status: 'approaching' } }), false);
  assert.equal(shouldAdvance(steps[1], busLeg, { position: { lat: 41.1003, lon: 16.8603 }, live }), true);
  // a bordo: vicino alla fermata di discesa
  assert.equal(shouldAdvance(steps[2], busLeg, { position: { lat: 41.1099, lon: 16.8699 } }), true);
  assert.equal(shouldAdvance(steps[3], busLeg, {}), false);
});

test('itineraryTags: a piedi più veloce', () => {
  const tags = itineraryTags([{ walkOnly: true, arrivalTime: '2026-12-09T08:00:00Z', legs: [] }, it('2026-12-09T08:10:00Z', 0, 300)]);
  assert.deepEqual(tags, [['Il più veloce', 'Solo a piedi'], []]);
});
