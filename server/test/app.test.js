import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { FeedCache, fileJsonLoader } from '../src/feedCache.js';
import { normalizeTripUpdates, normalizeVehicles } from '../src/normalize.js';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';

const fx = (f) => fileURLToPath(new URL(`../fixtures/${f}`, import.meta.url));
const quiet = { info() {}, warn() {} };

async function withServer(caches, fn) {
  const app = createApp({ ...caches, config: loadConfig({ FEED_SOURCE: 'fixtures' }) });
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
    assert.equal(r.status, 200);
    assert.equal((await r.json()).status, 'ok');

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
