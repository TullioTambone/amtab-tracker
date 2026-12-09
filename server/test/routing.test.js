import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { loadGtfs } from '../src/gtfs/loader.js';
import { Timetable } from '../src/routing/timetable.js';
import { createPlanner, shapeSlice } from '../src/routing/planner.js';
import { createRoutingRouter } from '../src/routing/router.js';
import { createGeocoder, createPlaceIndex, searchStops } from '../src/routing/geocode.js';
import { createWalker } from '../src/routing/walk.js';
import { legLive } from '../src/routing/live.js';
import { indexRealtime } from '../src/realtime.js';
import { serviceMidnightMs, toServiceTime, prevDate } from '../src/routing/time.js';

const dir = fileURLToPath(new URL('../fixtures/gtfs-mini', import.meta.url));
const gtfsData = await loadGtfs(dir);
const input = gtfsData.toRoutingInput();
const planner = createPlanner(new Timetable(input));
const local = (s) => new Date(s).toISOString().slice(11, 16); // orari UTC per confronto
const FROM = { lat: 41.0995, lon: 16.8598, name: 'Casa' };
const TO = { lat: 41.1203, lon: 16.8905, name: 'Mare' };

test('fuso orario Europe/Rome', () => {
  assert.equal(new Date(serviceMidnightMs('20261209')).toISOString(), '2026-12-08T23:00:00.000Z');
  assert.equal(new Date(serviceMidnightMs('20260701')).toISOString(), '2026-06-30T22:00:00.000Z');
  assert.deepEqual(toServiceTime(Date.parse('2026-12-09T05:55:00Z')), { date: '20261209', secs: 6 * 3600 + 55 * 60 });
  assert.equal(prevDate('20270101'), '20261231');
});

test('percorso con cambio a piedi tra due linee', () => {
  const r = planner.plan(FROM, TO, Date.parse('2026-12-09T05:55:00Z')); // 06:55 a Bari
  const it = r.itineraries.find((x) => !x.walkOnly);
  assert.ok(it, 'trovato un itinerario in bus');
  assert.deepEqual(it.legs.map((l) => l.mode), ['walk', 'bus', 'walk', 'bus', 'walk']);
  const [, a, , b] = it.legs;
  assert.equal(a.routeShortName, 'A');
  assert.equal(a.from.stopId, 'S1');
  assert.equal(a.to.stopId, 'S3');
  assert.equal(local(a.departureTime), '06:10'); // 07:10 locali: con la A delle 07:00 si arriva alla stessa ora, meglio uscire dopo
  assert.equal(b.routeShortName, 'B');
  assert.equal(local(b.departureTime), '06:20'); // la B delle 07:05 parte prima dell'arrivo della A
  assert.equal(b.stops.length, 3);
  assert.equal(it.transfers, 1);
  assert.ok(it.departureTime < a.departureTime, 'si esce di casa prima del bus');
});

test('restituisce alternative successive', () => {
  const r = planner.plan(FROM, TO, Date.parse('2026-12-09T05:55:00Z'));
  const bus = r.itineraries.filter((x) => !x.walkOnly);
  assert.ok(bus.length >= 2);
  assert.ok(bus[0].arrivalTime < bus[1].arrivalTime);
});

test('corse dopo mezzanotte del giorno di servizio precedente', () => {
  // 10/12 00:20 locali: la corsa ANIGHT del 9/12 parte alle 24:30
  const r = planner.plan(FROM, { lat: 41.1101, lon: 16.8701 }, Date.parse('2026-12-09T23:20:00Z'));
  const bus = r.itineraries.find((x) => !x.walkOnly)?.legs.find((l) => l.mode === 'bus');
  assert.equal(bus?.tripId, 'ANIGHT');
  assert.equal(bus.departureTime, '2026-12-09T23:30:00.000Z');
});

test('nessun servizio: solo a piedi se vicino', () => {
  const r = planner.plan(FROM, TO, Date.parse('2026-12-20T08:00:00Z'));
  assert.equal(r.hasService, false);
  assert.ok(r.itineraries.every((x) => x.walkOnly));
});

test('ricerca fermate locale', () => {
  const res = searchStops(input.stops, 'lungomare');
  assert.equal(res[0].stopId, 'S5');
  assert.equal(res[0].type, 'stop');
});

const NOW = Date.parse('2026-12-09T06:05:00Z'); // 07:05 a Bari
const liveCtx = () => ({
  gtfs: gtfsData,
  nowMs: NOW,
  rtIndex: indexRealtime(
    [{ id: '4301', label: '4301', tripId: 'A1', lat: 41.0999, lon: 16.8599, currentStopSequence: 1, currentStatus: 2, timestamp: '2026-12-09T06:04:30Z' }],
    [{ tripId: 'A1', delay: 120, stopTimeUpdates: [] }],
  ),
});

test('legLive: bus in arrivo, a bordo, già passato', () => {
  let l = legLive(liveCtx(), 'A1', 'S1', 'S3');
  assert.equal(l.status, 'approaching');
  assert.equal(l.stopsAway, 0);
  assert.equal(l.boardTime, '2026-12-09T06:12:00.000Z'); // 07:10 + 2 min
  l = legLive(liveCtx(), 'A1', 'S2', 'S3');
  assert.equal(l.stopsAway, 1);
  const ctx = liveCtx();
  ctx.rtIndex.get('A1').vehicle.currentStopSequence = 2;
  assert.equal(legLive(ctx, 'A1', 'S1', 'S3').status, 'riding');
  assert.equal(legLive(ctx, 'A1', 'S1', 'S3').stopsToAlight, 1);
  ctx.rtIndex.get('A1').vehicle.currentStopSequence = 3;
  assert.equal(legLive(ctx, 'A1', 'S1', 'S2').status, 'passed');
  assert.equal(legLive(liveCtx(), 'A3', 'S1', 'S3')?.status, 'scheduled');
  assert.equal(legLive(liveCtx(), 'NOPE', 'S1', 'S3'), null);
});

test('alternative con linee diverse (variant)', () => {
  const r = planner.plan(FROM, TO, Date.parse('2026-12-09T05:55:00Z'));
  assert.ok(r.itineraries.every((it) => typeof it.variant === 'boolean'));
});

async function withRouter(deps, fn) {
  const app = express();
  app.use('/api', createRoutingRouter(deps));
  const server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  try { await fn(`http://127.0.0.1:${server.address().port}/api`); } finally { server.close(); }
}

test('GET /api/route: validazione, 503 e risposta', async () => {
  let ready = null;
  const deps = {
    getRoutingInput: () => ready,
    getLiveContext: () => liveCtx(),
    geocoder: { search: async () => [] },
  };
  await withRouter(deps, async (base) => {
    let r = await fetch(`${base}/route?from=abc&to=1,2`);
    assert.equal(r.status, 400);
    r = await fetch(`${base}/route?from=45,9&to=41.12,16.89`);
    assert.equal(r.status, 400, 'Milano fuori area');
    r = await fetch(`${base}/route?from=41.0995,16.8598&to=41.1203,16.8905`);
    assert.equal(r.status, 503);
    ready = input;
    r = await fetch(`${base}/route?from=41.0995,16.8598&to=41.1203,16.8905&time=2026-12-09T05:55:00Z&toName=Mare`);
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.to.name, 'Mare');
    const bus = j.itineraries[0].legs.find((l) => l.mode === 'bus');
    assert.equal(bus.realtime.status, 'approaching');
    assert.equal(bus.realtime.delaySeconds, 120);
    assert.equal(bus.realtime.vehicle.id, '4301');

    r = await fetch(`${base}/route/live?legs=A1:S1:S3,B3:S3B:S5`);
    const live = await r.json();
    assert.equal(live[0].status, 'approaching');
    assert.equal(live[1].status, 'scheduled');
    r = await fetch(`${base}/route/live?legs=bad`);
    assert.equal(r.status, 400);
  });
});

test('GET /api/geocode: luoghi + fermate, e fallback se il servizio cade', async () => {
  const calls = [];
  const fetchImpl = async (url, opts) => {
    calls.push({ url: String(url), ua: opts.headers['User-Agent'] });
    return { ok: true, json: async () => ({ features: [
      { geometry: { coordinates: [16.8719, 41.1255] }, properties: { name: 'Teatro Petruzzelli', street: 'Corso Cavour', city: 'Bari', osm_value: 'theatre' } },
      { geometry: { coordinates: [9.19, 45.46] }, properties: { name: 'Fuori area' } },
    ] }) };
  };
  const geocoder = createGeocoder({ fetchImpl });
  await withRouter({ getRoutingInput: () => input, geocoder, places: createPlaceIndex([]) }, async (base) => {
    let j = await (await fetch(`${base}/geocode?q=petruzzelli`)).json();
    assert.equal(j.length, 1);
    assert.equal(j[0].name, 'Teatro Petruzzelli');
    assert.equal(j[0].detail, 'Corso Cavour, Bari');
    assert.match(calls[0].url, /photon\.komoot\.io.*bbox=/);
    assert.match(calls[0].ua, /aquannpass/);
    await fetch(`${base}/geocode?q=Petruzzelli`); // dalla cache
    assert.equal(calls.length, 1);
  });
  const broken = createGeocoder({ fetchImpl: async () => ({ ok: false, status: 503 }) });
  await withRouter({ getRoutingInput: () => input, geocoder: broken, places: createPlaceIndex([]) }, async (base) => {
    let r = await fetch(`${base}/geocode?q=lungomare`);
    assert.equal(r.status, 200);
    assert.equal((await r.json())[0].stopId, 'S5');
    r = await fetch(`${base}/geocode?q=zzzz`);
    assert.equal(r.status, 502);
  });
});

test("geocode: vie dall'indice locale, servizio esterno solo col numero civico", async () => {
  const calls = [];
  const geocoder = { search: async (q) => { calls.push(q); return [{ type: 'place', name: 'Via Sparano da Bari 10', lat: 41.123, lon: 16.869 }]; } };
  const places = createPlaceIndex([
    ['Via Sparano da Bari', 'Bari', 41.1237, 16.8695, 'street'],
    ['Corso Cavour', 'Bari', 41.1227, 16.8727, 'street'],
    ['Corso Conte di Cavour', 'Modugno', 41.082, 16.781, 'street'],
  ]);
  await withRouter({ getRoutingInput: () => input, geocoder, places }, async (base) => {
    let j = await (await fetch(`${base}/geocode?q=cavour`)).json();
    assert.deepEqual(j.filter((p) => p.type === 'place').map((p) => p.name), ['Corso Cavour', 'Corso Conte di Cavour'], 'più vicina a Bari prima');
    j = await (await fetch(`${base}/geocode?q=via%20spar`)).json();
    assert.equal(j[0].name, 'Via Sparano da Bari');
    assert.equal(calls.length, 0, 'niente servizio esterno mentre si scrive');
    j = await (await fetch(`${base}/geocode?q=via%20sparano%2010`)).json();
    assert.deepEqual(calls, ['via sparano 10']);
    assert.deepEqual(j.map((p) => p.name).slice(0, 2), ['Via Sparano da Bari 10', 'Via Sparano da Bari']);
  });
});

test('geocode: se Photon non risponde usa Nominatim', async () => {
  const urls = [];
  const fetchImpl = async (url) => {
    urls.push(String(url));
    if (String(url).includes('photon')) throw new Error('This operation was aborted');
    return { ok: true, json: async () => [{ name: 'Via Giuseppe Re David', display_name: 'Via Giuseppe Re David, Municipio 2, Bari', lat: '41.1149925', lon: '16.8750106', type: 'residential' }] };
  };
  let t = 0;
  const geo = createGeocoder({ fetchImpl, now: () => t });
  const res = await geo.search('via giuseppe re david 115');
  assert.equal(res.length, 1);
  assert.equal(res[0].name, 'Via Giuseppe Re David');
  assert.match(urls[1], /nominatim\.openstreetmap\.org/);
  // Photon giù: le ricerche successive vanno dritte a Nominatim, senza aspettare il timeout.
  await geo.search('via sparano');
  assert.equal(urls.filter((u) => u.includes('photon')).length, 1);
  t = 6 * 60 * 1000; // passata la pausa si riprova Photon
  await geo.search('corso cavour');
  assert.equal(urls.filter((u) => u.includes('photon')).length, 2);
});

test('geocode Nominatim: indirizzo con civico diventa "Via numero"', async () => {
  const fetchImpl = async () => ({ ok: true, json: async () => [{ name: '', display_name: '100, Corso Cavour, Quartiere Umbertino, Bari', lat: '41.12', lon: '16.87' }] });
  const [p] = await createGeocoder({ provider: 'nominatim', fetchImpl }).search('corso cavour 100');
  assert.equal(p.name, 'Corso Cavour 100');
  assert.equal(p.detail, 'Quartiere Umbertino, Bari');
});

test('shapeSlice taglia il tracciato tra salita e discesa', () => {
  const shape = [[41.100, 16.860], [41.102, 16.862], [41.105, 16.865], [41.108, 16.868], [41.110, 16.870]];
  const stops = [{ lat: 41.1021, lon: 16.8621 }, { lat: 41.1081, lon: 16.8679 }];
  assert.deepEqual(shapeSlice(shape, stops), [[41.102, 16.862], [41.105, 16.865], [41.108, 16.868]]);
  assert.equal(shapeSlice(shape, [{ lat: 41.2, lon: 16.9 }, stops[1]]), null, 'fermata lontana dallo shape');
  assert.equal(shapeSlice(undefined, stops), null);
});

test('ritardi live: si prende il bus in ritardo invece di aspettare il successivo', () => {
  // 07:13 a Bari: la A delle 07:10 (A1) è passata da S1 secondo l'orario, ma ha 5 minuti di ritardo.
  const t = Date.parse('2026-12-09T06:13:00Z');
  const S3 = { lat: 41.1101, lon: 16.8701 };
  const noLive = planner.plan(FROM, S3, t).itineraries.find((x) => !x.walkOnly);
  assert.equal(noLive.legs.find((l) => l.mode === 'bus').tripId, 'A2');
  const live = planner.plan(FROM, S3, t, { delays: new Map([['A1', 300]]) }).itineraries.find((x) => !x.walkOnly);
  const a = live.legs.find((l) => l.mode === 'bus');
  assert.equal(a.tripId, 'A1');
  assert.equal(a.departureTime, '2026-12-09T06:15:00.000Z'); // 07:10 + 5 min
});

test('percorso a piedi: tracciato dal router, cache, linea retta se non risponde', async () => {
  const calls = [];
  let fail = false;
  const fetchImpl = async (url) => {
    calls.push(String(url));
    if (fail) throw new Error('This operation was aborted');
    return { ok: true, json: async () => ({ code: 'Ok', routes: [{ distance: 812.4, duration: 600.2, geometry: { coordinates: [[16.87, 41.11], [16.871, 41.112], [16.872, 41.115]] } }] }) };
  };
  let t = 0;
  const walker = createWalker({ fetchImpl, now: () => t });
  await withRouter({ getRoutingInput: () => null, walker }, async (base) => {
    let r = await fetch(`${base}/walk?from=41.11,16.87&to=41.115,16.872`);
    const w = await r.json();
    assert.deepEqual(w.path, [[41.11, 16.87], [41.112, 16.871], [41.115, 16.872]]);
    assert.equal(w.distanceM, 812);
    assert.match(calls[0], /\/route\/v1\/foot\/16\.87,41\.11;16\.872,41\.115\?/);
    await fetch(`${base}/walk?from=41.11,16.87&to=41.115,16.872`);
    assert.equal(calls.length, 1, 'seconda richiesta dalla cache');
    assert.equal((await fetch(`${base}/walk?from=41.11,16.87&to=41.2,16.95`)).status, 400, 'oltre 3 km');
    fail = true;
    r = await fetch(`${base}/walk?from=41.12,16.87&to=41.121,16.871`);
    assert.equal((await r.json()).path, null);
    await fetch(`${base}/walk?from=41.13,16.87&to=41.131,16.871`);
    assert.equal(calls.length, 2, 'dopo un errore il router viene saltato per un po\'');
  });
});
