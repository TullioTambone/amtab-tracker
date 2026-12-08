// Genera src/routing/places-bari.json: vie, piazze e luoghi di Bari e dintorni da OpenStreetMap (Overpass).
// Serve alla ricerca mentre si scrive, senza chiamare servizi esterni a ogni lettera.
// Uso (da server/):  node scripts/build-places.mjs      — rilanciarlo ogni tanto per le vie nuove.
// Dati © OpenStreetMap contributors, licenza ODbL.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BARI_BBOX as B } from '../src/routing/geocode.js';
import { distanceM } from '../src/geo.js';
import { normalizeText } from '../src/gtfs/text.js';

const bbox = `${B.minLat},${B.minLon},${B.maxLat},${B.maxLon}`;
const query = `[out:json][timeout:180];
(
  way["highway"]["name"]["highway"!~"^(platform|bus_stop|proposed|construction)$"](${bbox});
  nwr["amenity"~"^(school|university|college|hospital|clinic|townhall|library|theatre|cinema|place_of_worship|police|post_office|marketplace|courthouse|bus_station|ferry_terminal|arts_centre)$"]["name"](${bbox});
  nwr["tourism"~"^(museum|attraction|hotel|viewpoint)$"]["name"](${bbox});
  nwr["leisure"~"^(park|stadium|sports_centre|marina)$"]["name"](${bbox});
  nwr["historic"]["name"](${bbox});
  nwr["railway"~"^(station|halt)$"]["name"](${bbox});
  nwr["shop"="mall"]["name"](${bbox});
  node["place"~"^(city|town|village|suburb|quarter|neighbourhood|hamlet)$"]["name"](${bbox});
);
out center tags;`;

// I server Overpass pubblici sono spesso occupati: si prova il successivo.
async function overpass() {
  for (const url of ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter']) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'User-Agent': 'aquannpass/0.1 (PWA trasporti Bari)', 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(query)}`,
      });
      if (res.ok) return await res.json();
      console.warn(`${url}: HTTP ${res.status}`);
    } catch (err) {
      console.warn(`${url}: ${err.message}`);
    }
  }
  throw new Error('Nessun server Overpass disponibile, riprova più tardi');
}
const { elements } = await overpass();

const pt = (e) => (e.center ? { lat: e.center.lat, lon: e.center.lon } : { lat: e.lat, lon: e.lon });
const places = elements.filter((e) => e.tags.place);
const towns = places.filter((e) => /^(city|town|village)$/.test(e.tags.place));
const areas = places.filter((e) => !/^(city|town|village)$/.test(e.tags.place));
const nearest = (list, p, maxM = Infinity) => {
  let best = null;
  let bestD = maxM;
  for (const e of list) {
    const d = distanceM(p.lat, p.lon, e.lat, e.lon);
    if (d < bestD) { bestD = d; best = e; }
  }
  return best?.tags.name ?? null;
};
const detailOf = (p) => [...new Set([nearest(areas, p, 1500), nearest(towns, p)].filter(Boolean))].join(', ');
const round = (x) => Math.round(x * 1e5) / 1e5;

// Una via è fatta di tanti tratti: si raggruppano per nome, separando omonime distanti (altro comune o frazione).
const streets = new Map();
const out = [];
for (const e of elements) {
  const name = e.tags.name.trim();
  const p = pt(e);
  if (!Number.isFinite(p.lat)) continue;
  if (e.tags.highway) {
    const key = normalizeText(name);
    const clusters = streets.get(key) ?? [];
    const c = clusters.find((x) => distanceM(x.lat, x.lon, p.lat, p.lon) < 2500);
    if (c) c.pts.push(p);
    else clusters.push({ name, lat: p.lat, lon: p.lon, pts: [p] });
    streets.set(key, clusters);
  } else if (!e.tags.place || areas.includes(e) || towns.includes(e)) {
    const kind = e.tags.place ? 'area' : e.tags.amenity ?? e.tags.tourism ?? e.tags.leisure ?? (e.tags.historic ? 'historic' : null) ?? (e.tags.railway ? 'station' : 'mall');
    out.push([name, e.tags.place ? nearest(towns, p) ?? '' : detailOf(p), round(p.lat), round(p.lon), kind]);
  }
}
for (const clusters of streets.values()) {
  for (const c of clusters) {
    // Punto rappresentativo: il tratto più vicino al centro di tutti i tratti.
    const mid = { lat: c.pts.reduce((s, p) => s + p.lat, 0) / c.pts.length, lon: c.pts.reduce((s, p) => s + p.lon, 0) / c.pts.length };
    const p = c.pts.reduce((a, b) => (distanceM(mid.lat, mid.lon, a.lat, a.lon) <= distanceM(mid.lat, mid.lon, b.lat, b.lon) ? a : b));
    out.push([c.name, detailOf(p), round(p.lat), round(p.lon), 'street']);
  }
}

// Doppioni (stesso nome e quasi stesso punto, es. nodo + area dello stesso luogo).
const seen = new Set();
const unique = out.filter(([name, , lat, lon]) => {
  const k = `${normalizeText(name)}|${lat.toFixed(3)}|${lon.toFixed(3)}`;
  return seen.has(k) ? false : seen.add(k);
});
unique.sort((a, b) => a[0].localeCompare(b[0], 'it'));

const file = fileURLToPath(new URL('../src/routing/places-bari.json', import.meta.url));
writeFileSync(file, JSON.stringify({ source: '© OpenStreetMap contributors (ODbL)', generated: new Date().toISOString().slice(0, 10), fields: ['name', 'detail', 'lat', 'lon', 'kind'], places: unique }));
console.log(`${unique.length} luoghi (${[...streets.values()].flat().length} vie) → ${file}`);
