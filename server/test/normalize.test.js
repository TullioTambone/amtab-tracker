import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeTripUpdates, normalizeVehicles, feedTimestamp } from '../src/normalize.js';

const load = (f) => JSON.parse(readFileSync(new URL(`../fixtures/${f}`, import.meta.url), 'utf8'));

test('normalizeVehicles converte il feed AMTAB', () => {
  const feed = load('vehicle-positions.json');
  const v = normalizeVehicles(feed);
  assert.equal(v.length, 60);
  assert.deepEqual(v[0], {
    id: '4319', label: '4319', routeId: '33', tripId: '7235', startDate: '20260321',
    lat: 41.1643524, lon: 16.7422352, bearing: null, speed: 43.027,
    currentStopSequence: 15, stopId: '01378004', currentStatus: 1,
    timestamp: new Date(1774095699 * 1000).toISOString(),
  });
  assert.equal(feedTimestamp(feed), 1774095772);
});

test('normalizeTripUpdates legge TripUpdate/StopTimeUpdates (PascalCase)', () => {
  const t = normalizeTripUpdates(load('trip-updates.json'));
  assert.equal(t.length, 60);
  assert.equal(t[0].tripId, '7235');
  assert.equal(t[0].delay, 3);
  assert.deepEqual(t[0].stopTimeUpdates[0], {
    stopSequence: 15, stopId: '01378004',
    arrival: { delay: 3, time: new Date(1774095711 * 1000).toISOString() },
    departure: { delay: 3, time: new Date(1774095711 * 1000).toISOString() },
    scheduleRelationship: 0,
  });
});

test('scarta entità senza posizione o cancellate e rifiuta feed malformati', () => {
  const feed = { Header: {}, Entities: [
    { Id: 'a', Vehicle: { Position: null } },
    { Id: 'b', IsDeleted: true, Vehicle: { Position: { Latitude: 1, Longitude: 2 } } },
    { Id: 'c', Vehicle: { Position: { Latitude: 1, Longitude: 2 } } },
  ] };
  const v = normalizeVehicles(feed);
  assert.equal(v.length, 1);
  assert.equal(v[0].id, 'c');
  assert.throws(() => normalizeVehicles({ foo: 1 }));
  assert.throws(() => normalizeTripUpdates(null));
});
