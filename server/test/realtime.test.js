import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadGtfs } from '../src/gtfs/loader.js';
import { normalizeTripUpdates, normalizeVehicles } from '../src/normalize.js';
import { BearingTracker, enrichVehicles, indexRealtime, stopArrivals } from '../src/realtime.js';

const fx = (f) => fileURLToPath(new URL(`../fixtures/${f}`, import.meta.url));
const g = await loadGtfs(fx('gtfs'));
const vehicles = normalizeVehicles(JSON.parse(readFileSync(fx('vehicle-positions.json'), 'utf8')));
const updates = normalizeTripUpdates(JSON.parse(readFileSync(fx('trip-updates.json'), 'utf8')));
const rtIndex = indexRealtime(vehicles, updates);
const NOW = 1774095772 * 1000; // timestamp del feed di esempio

test('enrichVehicles: linea, destinazione, prossima fermata, ritardo, direzione', () => {
  const list = enrichVehicles(vehicles, { gtfs: g, rtIndex, bearings: null, nowMs: NOW, maxAgeS: 600 });
  const v = list.find((x) => x.id === '4319');
  assert.equal(v.routeShortName, '33');
  assert.equal(v.headsign, 'Dep. Amtab');
  assert.equal(v.nextStopId, '01378005'); // fermo a 01378004 -> la prossima è la successiva
  assert.equal(typeof v.delaySeconds, 'number');
  assert.equal(typeof v.bearing, 'number');
  assert.equal(v.ageSeconds, 73);
});

test('enrichVehicles scarta i bus con posizione troppo vecchia', () => {
  const list = enrichVehicles(vehicles, { gtfs: g, rtIndex, nowMs: NOW + 3600_000, maxAgeS: 600 });
  assert.equal(list.length, 0);
});

test('enrichVehicles funziona anche senza GTFS', () => {
  const list = enrichVehicles(vehicles, { gtfs: null, rtIndex, nowMs: NOW, maxAgeS: 0 });
  assert.equal(list.length, 60);
  assert.equal(list[0].headsign, null);
});

test('stopArrivals: bus live fermo alla fermata = 0 minuti, poi orari programmati', () => {
  const arr = stopArrivals(g, '01378004', { rtIndex, nowMs: NOW, minutes: 120, limit: 10 });
  assert.ok(arr.length >= 2);
  const first = arr[0];
  assert.equal(first.tripId, '7235');
  assert.equal(first.realtime, true);
  assert.equal(first.vehicleId, '4319');
  assert.equal(first.stopsAway, 0);
  assert.equal(first.minutes, 0);
  assert.ok(arr.slice(1).every((a) => !a.realtime || a.vehicleId));
  for (let i = 1; i < arr.length; i++) assert.ok(arr[i - 1].estimatedTime <= arr[i].estimatedTime);
});

test('stopArrivals: il bus che ha già superato la fermata non compare', () => {
  // fermata precedente della corsa 7235 (già superata dal bus 4319)
  const trip = g.trips.get('7235');
  const prevStop = trip.stopTimes.stopIds[g.tripStopIndex(trip, 14)];
  const arr = stopArrivals(g, prevStop, { rtIndex, nowMs: NOW, minutes: 120 });
  assert.ok(!arr.some((a) => a.tripId === '7235'));
});

test('BearingTracker calcola la direzione dal movimento', () => {
  const b = new BearingTracker();
  b.update([{ id: 'x', lat: 41.1, lon: 16.8 }]);
  b.update([{ id: 'x', lat: 41.101, lon: 16.8 }]); // verso nord
  assert.equal(b.get('x'), 0);
  b.update([]);
  assert.equal(b.get('x'), null);
});
