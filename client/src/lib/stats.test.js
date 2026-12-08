import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countParams } from './stats.js';

const web = { location: { hostname: 'aquannpass.it', host: 'aquannpass.it' }, navigator: {}, screen: { width: 390 } };

test('conta solo il percorso, mai coordinate o parametri', () => {
  const p = countParams({ path: '/percorso', referrer: 'https://www.google.com/search?q=bus+bari' }, web);
  assert.equal(p.get('p'), '/percorso');
  assert.equal(p.get('r'), 'https://www.google.com/search');
  assert.equal(p.get('q'), null);
  assert.ok(!String(p).includes('41.'));
});

test('niente conteggi da localhost, provenienza interna ignorata, eventi marcati', () => {
  assert.equal(countParams({ path: '/' }, { ...web, location: { hostname: 'localhost', host: 'localhost:3124' } }), null);
  const e = countParams({ path: 'sponsor/x/mappa', event: true, referrer: 'https://aquannpass.it/cerca' }, web);
  assert.equal(e.get('e'), 'true');
  assert.equal(e.get('r'), null);
});
