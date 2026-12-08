import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activeSponsors, nearestSponsor } from './sponsors.js';

const bar = { id: 'bar', name: 'Bar', lat: 41.1189, lon: 16.8701 };
const old = { id: 'old', name: 'Scaduto', lat: 41.1189, lon: 16.8701, until: '2020-01-01' };

test('scarta voci scadute o incomplete', () => {
  assert.deepEqual(activeSponsors([bar, old, { id: 'x' }, null], '2026-12-08').map((s) => s.id), ['bar']);
  assert.deepEqual(activeSponsors({ not: 'a list' }), []);
});

test('sponsor più vicino entro il raggio', () => {
  const near = nearestSponsor([bar], 41.1180, 16.8701, 300); // ~100 m
  assert.equal(near.id, 'bar');
  assert.ok(near.distance > 90 && near.distance < 110);
  assert.equal(nearestSponsor([bar], 41.13, 16.87, 300), null); // ~1,2 km
});
