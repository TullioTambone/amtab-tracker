import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupArrivals } from './arrivals.js';
import { bearing, walkingMinutes } from './geo.js';
import { textOn, routeColor } from './color.js';
import { searchRoutes, searchStops } from './search.js';

const now = Date.parse('2026-12-07T10:00:00Z');
const at = (m) => new Date(now + m * 60000).toISOString();

test('groupArrivals: una riga per linea+destinazione, ordinate per primo passaggio', () => {
  const g = groupArrivals(
    [
      { routeId: '2', routeShortName: '2', headsign: 'San Paolo', scheduledTime: at(12) },
      { routeId: '1', routeShortName: '1', headsign: 'Poggiofranco', scheduledTime: at(4), estimatedTime: at(6), realtime: true },
      { routeId: '2', routeShortName: '2', headsign: 'San Paolo', scheduledTime: at(3) },
      { routeId: '2', routeShortName: '2', headsign: 'Stazione', scheduledTime: at(20) },
      { routeId: '1', routeShortName: '1', headsign: 'Poggiofranco', scheduledTime: at(-10) },
    ],
    { now },
  );
  assert.deepEqual(g.map((x) => `${x.shortName}>${x.headsign}:${x.times.map((t) => t.mins).join(',')}`), [
    '2>San Paolo:3,12',
    '1>Poggiofranco:6',
    '2>Stazione:20',
  ]);
});

test('bearing: nord = 0, est ≈ 90', () => {
  assert.ok(Math.abs(bearing(41, 16, 41.01, 16)) < 0.01);
  assert.ok(Math.abs(bearing(41, 16, 41, 16.01) - 90) < 0.1);
});

test('walkingMinutes', () => {
  assert.equal(walkingMinutes(400), 7);
  assert.equal(walkingMinutes(10), 1);
});

test('colori linea: testo leggibile', () => {
  assert.equal(textOn('#ffeb3b'), '#15171a');
  assert.equal(textOn('#c62828'), '#ffffff');
  assert.equal(routeColor('FFFFFF'), null);
  assert.equal(routeColor('1565C0'), '#1565c0');
});

test('searchRoutes e searchStops con distanza', () => {
  const routes = [{ id: '2/', shortName: '2/' }, { id: '21', shortName: '21' }, { id: '12', shortName: '12', longName: 'Stazione - Japigia' }];
  assert.deepEqual(searchRoutes(routes, '2').map((r) => r.id), ['2/', '21']);
  assert.deepEqual(searchRoutes(routes, 'japigia').map((r) => r.id), ['12']);
  const stops = [
    { id: 'a', code: '1', name: 'Via Roma', lat: 41.2, lon: 16.8 },
    { id: 'b', code: '2', name: 'Via Roma', lat: 41.11, lon: 16.87 },
  ];
  const r = searchStops(stops, 'roma', 10, { lat: 41.1171, lon: 16.8719 });
  assert.equal(r[0].id, 'b');
  assert.ok(r[0].distance < 1000);
});
