import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { retroStyle, splitLabels as split, RETRO_PALETTE as P } from '../map/retroStyle.js';

const base = {
  version: 8,
  sources: { openmaptiles: { type: 'vector', url: 'x' } },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#f8f4f0' } },
    { id: 'water', type: 'fill', source: 'openmaptiles', 'source-layer': 'water', paint: { 'fill-color': '#a0c8f0' } },
    { id: 'building', type: 'fill', source: 'openmaptiles', 'source-layer': 'building', paint: { 'fill-color': '#ddd' } },
    { id: 'building-top', type: 'fill', source: 'openmaptiles', 'source-layer': 'building', paint: {} },
    { id: 'highway-primary', type: 'line', source: 'openmaptiles', 'source-layer': 'transportation', paint: { 'line-width': 1 } },
    { id: 'highway-primary-casing', type: 'line', source: 'openmaptiles', 'source-layer': 'transportation', paint: { 'line-width': 2 } },
    { id: 'road_oneway', type: 'symbol', source: 'openmaptiles', 'source-layer': 'transportation', layout: {} },
    { id: 'label_city', type: 'symbol', source: 'openmaptiles', 'source-layer': 'place', layout: { 'text-field': '{name}' }, paint: {} },
  ],
};

test('retroStyle: palette, strade spesse, meno dettagli, originale intatto', () => {
  const r = retroStyle(base, { patterns: false });
  const by = Object.fromEntries(r.layers.map((l) => [l.id, l]));
  assert.equal(by.background.paint['background-color'], P.grass);
  assert.equal(by.water.paint['fill-color'], P.water);
  assert.equal(by.building.paint['fill-color'], P.building);
  assert.ok(!by['building-top'] && !by.road_oneway);
  assert.equal(by['highway-primary'].paint['line-color'], P.roadMid);
  assert.equal(by['highway-primary-casing'].paint['line-color'], P.casing);
  assert.equal(by['highway-primary'].paint['line-width'][0], 'interpolate');
  assert.equal(by.label_city.paint['text-halo-color'], P.halo);
  assert.equal(base.layers[0].paint['background-color'], '#f8f4f0');
});

test('splitLabels: scritte separate dalla base', async () => {
  const { splitLabels } = await import('../map/retroStyle.js');
  const r = splitLabels(retroStyle(base));
  assert.ok(r.base.layers.every((l) => l.type !== 'symbol'));
  assert.deepEqual(r.labels.layers.map((l) => l.id), ['label_city']);
  assert.equal(r.base.sources, r.labels.sources);
});

test('retroStyle: texture pixel e scritte maiuscole', async () => {
  const { patternImage, PATTERN_NAMES } = await import('../map/retroPatterns.js');
  const r = retroStyle(base);
  const by = Object.fromEntries(r.layers.map((l) => [l.id, l]));
  assert.equal(by.background.paint['background-pattern'], 'px-grass');
  assert.equal(by.water.paint['fill-pattern'], 'px-water');
  assert.equal(by.building.paint['fill-pattern'], 'px-roof');
  assert.ok(by['building-retro-edge']);
  assert.equal(by.label_city.layout['text-transform'], 'uppercase');
  // ogni texture usata dallo stile esiste ed è 16x16 RGBA opaca
  const used = r.layers.flatMap((l) => [l.paint['fill-pattern'], l.paint['background-pattern']]).filter(Boolean);
  for (const name of new Set([...used, ...PATTERN_NAMES])) {
    const img = patternImage(name);
    assert.ok(img, name);
    assert.equal(img.data.length, 16 * 16 * 4);
    for (let i = 0; i < img.data.length; i += 4) assert.notDeepEqual([...img.data.slice(i, i + 3)], [255, 0, 255], `${name}: colore mancante`);
  }
  assert.equal(patternImage('nope'), null);
});

test('retroStyle: lo stile risultante è valido per MapLibre (altrimenti la mappa resta vuota)', () => {
  const st = { ...base, glyphs: 'https://x/{fontstack}/{range}.pbf' };
  for (const patterns of [true, false]) {
    const r = retroStyle(st, { patterns });
    assert.deepEqual(validateStyleMin(r).map((e) => e.message), []);
    const { base: b, labels } = split(r);
    assert.deepEqual(validateStyleMin(b).map((e) => e.message), []);
    assert.deepEqual(validateStyleMin(labels).map((e) => e.message), []);
  }
});
