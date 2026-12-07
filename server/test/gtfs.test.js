import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadGtfs } from '../src/gtfs/loader.js';
import { parseCsv } from '../src/gtfs/csv.js';
import { addDays, localYmd, serviceDayBase, parseGtfsTime } from '../src/gtfs/time.js';
import { searchRoutes, searchStops } from '../src/search.js';

const dir = fileURLToPath(new URL('../fixtures/gtfs', import.meta.url));
const g = await loadGtfs(dir);

test('parseCsv gestisce BOM, virgolette e CRLF', () => {
  const rows = parseCsv('﻿a,b\r\n"x, ""y""",01\r\n\r\n');
  assert.deepEqual(rows, [{ a: 'x, "y"', b: '01' }]);
});

test('orari GTFS e giorno di servizio con fuso Europe/Rome', () => {
  assert.equal(parseGtfsTime('25:10:00'), 90600);
  // 21/03/2026 ora solare (+01:00): mezzanotte locale = 23:00Z del giorno prima
  assert.equal(new Date(serviceDayBase('20260321', 'Europe/Rome')).toISOString(), '2026-03-20T23:00:00.000Z');
  // giorno del cambio d'ora (29/03/2026): base = mezzogiorno - 12h = 22:00Z... del 28 +1h? (mezzogiorno CEST = 10:00Z)
  assert.equal(new Date(serviceDayBase('20260329', 'Europe/Rome')).toISOString(), '2026-03-28T22:00:00.000Z');
  assert.equal(localYmd(Date.parse('2026-03-20T23:30:00Z'), 'Europe/Rome'), '20260321');
  assert.equal(addDays('20260301', -1), '20260228');
});

test('loader: fermate con id testuali, linee con "/", calendario da calendar_dates', () => {
  assert.ok(g.stops.has('01378004'));
  assert.equal(g.stops.get('01378004').name, "Napoli-D'Azeglio");
  assert.ok(g.routes.has('02/'));
  assert.equal(g.trips.get('7235').routeId, '33');
  assert.ok(g.activeServices('20260321').has('SERVICE_ID_2'));
  assert.equal(g.activeServices('20260322').size, 0);
  // indice fermata -> passaggi ordinati per orario
  const list = g.stopTrips.get('01378004');
  for (let i = 1; i < list.length; i++) {
    assert.ok(list[i - 1].trip.stopTimes.arr[list[i - 1].idx] <= list[i].trip.stopTimes.arr[list[i].idx]);
  }
  assert.ok(g.stops.get('01378004').routeIds.includes('33'));
  const info = g.routeInfo.get('02/');
  assert.ok(info.shapeIds.length > 0 && info.stopIds.length > 10);
});

test('toRoutingInput nel formato concordato', () => {
  const r = g.toRoutingInput();
  assert.ok(r.stops[0].stopId && 'lat' in r.stops[0]);
  assert.ok(r.trips.find((t) => t.tripId === '7235').serviceId);
  assert.ok(r.stopTimes.length > 1000 && typeof r.stopTimes[0].arr === 'number');
  assert.ok(r.serviceDates instanceof Map);
  assert.ok(r.shapes.get(r.trips.find((t) => t.tripId === '7235').shapeId));
  assert.equal(g.toRoutingInput(), r); // memoizzato
});

test('ricerca: accenti, parole parziali, senza spazi, numero linea', () => {
  assert.equal(searchStops(g, 'dazeglio')[0]?.id, '01378004');
  assert.equal(searchStops(g, "napoli d'azeg")[0]?.id, '01378004');
  assert.equal(searchStops(g, '01378004')[0]?.id, '01378004');
  const routes = searchRoutes(g, '2').map((r) => r.id);
  assert.deepEqual(routes.slice(0, 2), ['02', '02/']);
});
