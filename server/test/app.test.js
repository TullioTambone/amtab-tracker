import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { FeedCache, fileJsonLoader } from '../src/feedCache.js';
import { normalizeTripUpdates, normalizeVehicles } from '../src/normalize.js';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { GtfsStore } from '../src/gtfs/store.js';

const NOW = 1774095772 * 1000;

const fx = (f) => fileURLToPath(new URL(`../fixtures/${f}`, import.meta.url));
const quiet = { info() {}, warn() {} };

async function withServer(caches, fn) {
  const app = createApp({ ...caches, clock: () => NOW, config: loadConfig({ FEED_SOURCE: 'fixtures' }) });
  const server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try { await fn(base); } finally { server.close(); }
}

const makeCaches = (vLoad, tLoad) => ({
  vehicles: new FeedCache({ name: 'v', load: vLoad, normalize: normalizeVehicles, intervalMs: 1e6, staleAfterMs: 60_000, logger: quiet }),
  tripUpdates: new FeedCache({ name: 't', load: tLoad, normalize: normalizeTripUpdates, intervalMs: 1e6, staleAfterMs: 60_000, logger: quiet }),
});

test('API servono i dati in cache con filtri', async () => {
  const c = makeCaches(fileJsonLoader(fx('vehicle-positions.json')), fileJsonLoader(fx('trip-updates.json')));
  await Promise.all([c.vehicles.refresh(), c.tripUpdates.refresh()]);
  await withServer(c, async (base) => {
    let r = await fetch(`${base}/api/vehicles`);
    assert.equal(r.status, 200);
    assert.equal((await r.json()).length, 60);
    assert.equal(r.headers.get('x-data-stale'), 'false');

    r = await fetch(`${base}/api/vehicles?routeId=33`);
    const v33 = await r.json();
    assert.ok(v33.length > 0 && v33.every((x) => x.routeId === '33'));

    r = await fetch(`${base}/api/trip-updates?stopId=01378004`);
    const t = await r.json();
    assert.ok(t.length > 0 && t.every((x) => x.stopTimeUpdates.some((s) => s.stopId === '01378004')));

    r = await fetch(`${base}/api/health`);
    assert.equal(r.status, 503); // senza GTFS lo stato è "degraded"
    assert.equal((await r.json()).status, 'degraded');

    r = await fetch(`${base}/api/stops`);
    assert.equal(r.status, 503);

    r = await fetch(`${base}/api/nope`);
    assert.equal(r.status, 404);
  });
});

test('503 finché il primo download non riesce; mantiene i dati vecchi se un refresh fallisce', async () => {
  let fail = true;
  const good = fileJsonLoader(fx('vehicle-positions.json'));
  const c = makeCaches(async () => { if (fail) throw new Error('boom'); return good(); }, fileJsonLoader(fx('trip-updates.json')));
  await c.vehicles.refresh();
  await withServer(c, async (base) => {
    let r = await fetch(`${base}/api/vehicles`);
    assert.equal(r.status, 503);
    assert.equal((await r.json()).lastError, 'boom');

    fail = false;
    await c.vehicles.refresh();
    fail = true;
    await c.vehicles.refresh();
    r = await fetch(`${base}/api/vehicles`);
    assert.equal(r.status, 200);
    assert.equal((await r.json()).length, 60);
    assert.equal(c.vehicles.status().consecutiveFailures, 1);
  });
});

test('API GTFS: fermate, arrivi, linee, percorso, ricerca', async () => {
  const c = makeCaches(fileJsonLoader(fx('vehicle-positions.json')), fileJsonLoader(fx('trip-updates.json')));
  await Promise.all([c.vehicles.refresh(), c.tripUpdates.refresh()]);
  const gtfsStore = new GtfsStore({ localPath: fx('gtfs'), logger: quiet });
  assert.equal(await gtfsStore.loadLocal(), true);
  await withServer({ ...c, gtfsStore }, async (base) => {
    const j = async (p, status = 200) => {
      const r = await fetch(`${base}${p}`);
      assert.equal(r.status, status, p);
      return r.json();
    };
    assert.equal((await j('/api/health')).status, 'ok');
    const stops = await j('/api/stops');
    assert.ok(stops.length > 100 && stops[0].routeIds);
    const stop = await j('/api/stops/01378004');
    assert.deepEqual(stop.routes.map((r) => r.id), ['33']);
    await j('/api/stops/nope', 404);
    const arr = await j('/api/stops/01378004/arrivals?limit=2');
    assert.equal(arr.length, 2);
    assert.equal(arr[0].vehicleId, '4319');
    const routes = await j('/api/routes');
    assert.ok(routes.findIndex((r) => r.id === '02') < routes.findIndex((r) => r.id === '33'));
    const r02 = await j(`/api/routes/${encodeURIComponent('02/')}`);
    assert.equal(r02.shortName, '02/');
    assert.ok(r02.shapes.length >= 1 && r02.shapes[0][0].length === 2);
    assert.ok(r02.stops.length > 10);
    await j('/api/routes/XYZ', 404);
    const tt = await j(`/api/routes/${encodeURIComponent('02/')}/timetable?date=20260320`);
    assert.equal(tt.date, '20260320');
    assert.ok(tt.directions.length >= 1);
    const d0 = tt.directions[0];
    assert.ok(d0.trips.length > 0 && d0.trips.every((row) => row.length === d0.stops.length));
    const firsts = d0.trips.map((row) => row.find((x) => x !== null));
    assert.ok(firsts.every((x, i) => i === 0 || x >= firsts[i - 1]), 'corse in ordine di orario');
    assert.equal((await j(`/api/routes/${encodeURIComponent('02/')}/timetable?date=20990101`)).directions.length, 0);
    await j('/api/routes/XYZ/timetable', 404);
    const s = await j('/api/search?q=dazeglio');
    assert.equal(s.stops[0].id, '01378004');
    assert.equal(s.stops[0].routes[0].shortName, '33');
    const v = await j('/api/vehicles?routeId=33');
    assert.ok(v.every((x) => x.routeShortName === '33' && 'headsign' in x));
  });
});
