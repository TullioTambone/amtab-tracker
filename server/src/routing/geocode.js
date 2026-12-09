// Ricerca luoghi (geocoding) gratuita basata su OpenStreetMap.
// - "photon" (komoot, default): pensato anche per la ricerca mentre si digita.
//   Se non risponde in fretta o non trova nulla, si ripiega su Nominatim.
// - "nominatim": la policy d'uso vieta l'autocompletamento; qui è solo la riserva, con 1 richiesta/s e cache.
// ponytail: due servizi pubblici gratuiti; con molto traffico serve un provider con chiave (es. Geoapify).
// Entrambi i servizi pubblici chiedono uso moderato: cache, 1 richiesta/s e User-Agent identificativo.
// In produzione con molto traffico conviene un'istanza propria o un provider a pagamento.

import { readFileSync } from 'node:fs';
import { normalizeText, tokens } from '../gtfs/text.js';
import { tokenScore } from '../search.js';
import { distanceM } from '../geo.js';

export const BARI_BBOX = { minLon: 16.65, minLat: 40.98, maxLon: 17.05, maxLat: 41.22 };
const BARI_CENTER = { lat: 41.1171, lon: 16.8719 };

export class TtlCache {
  constructor(max = 500, ttlMs = 24 * 3600 * 1000) { this.max = max; this.ttl = ttlMs; this.m = new Map(); }
  get(k) {
    const e = this.m.get(k);
    if (!e) return undefined;
    if (Date.now() > e.exp) { this.m.delete(k); return undefined; }
    this.m.delete(k); this.m.set(k, e); // LRU
    return e.v;
  }
  set(k, v) {
    this.m.set(k, { v, exp: Date.now() + this.ttl });
    if (this.m.size > this.max) this.m.delete(this.m.keys().next().value);
  }
}

/** Serializza le chiamate rispettando un intervallo minimo. */
export function throttle(minGapMs) {
  let chain = Promise.resolve();
  let last = 0;
  return (fn) => {
    const run = chain.then(async () => {
      const wait = last + minGapMs - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      last = Date.now();
      return fn();
    });
    chain = run.catch(() => {});
    return run;
  };
}

const inBbox = (p, b) => p.lat >= b.minLat && p.lat <= b.maxLat && p.lon >= b.minLon && p.lon <= b.maxLon;

function photonLabel(pr) {
  const street = pr.street ? `${pr.street}${pr.housenumber ? ` ${pr.housenumber}` : ''}` : null;
  const name = pr.name || street || pr.district || pr.city || 'Luogo';
  const parts = [street !== name ? street : null, pr.district, pr.city].filter(Boolean);
  return { name, detail: [...new Set(parts)].join(', ') };
}

export function createGeocoder({
  provider = 'photon',
  userAgent = 'aquannpass/0.1 (PWA trasporti Bari)',
  fetchImpl = globalThis.fetch,
  timeoutMs = 6000,
  photonTimeoutMs = 2500,
  bbox = BARI_BBOX,
  photonPauseMs = 5 * 60 * 1000,
  now = Date.now,
} = {}) {
  const cache = new TtlCache();
  // Dopo un errore Photon viene saltato per un po': altrimenti ogni ricerca (in coda, una alla volta)
  // aspetta l'intero timeout prima di ripiegare su Nominatim.
  let photonDownUntil = 0;
  const photonQueue = throttle(300);
  const nominatimQueue = throttle(1100);

  async function getJson(url, ms = timeoutMs) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    try {
      const r = await fetchImpl(url, { headers: { 'User-Agent': userAgent, Accept: 'application/json', 'Accept-Language': 'it' }, signal: ctrl.signal });
      if (!r.ok) throw new Error(`Geocoder HTTP ${r.status}`);
      return await r.json();
    } finally {
      clearTimeout(t);
    }
  }

  async function photon(q, near) {
    const u = new URL('https://photon.komoot.io/api/');
    u.searchParams.set('q', q);
    u.searchParams.set('limit', '8');
    u.searchParams.set('bbox', `${bbox.minLon},${bbox.minLat},${bbox.maxLon},${bbox.maxLat}`);
    u.searchParams.set('lat', String(near.lat));
    u.searchParams.set('lon', String(near.lon));
    const j = await getJson(u, photonTimeoutMs);
    return (j.features ?? []).map((f) => {
      const [lon, lat] = f.geometry.coordinates;
      const { name, detail } = photonLabel(f.properties ?? {});
      return { type: 'place', name, detail, lat, lon, kind: f.properties?.osm_value ?? null };
    });
  }

  async function nominatim(q) {
    const u = new URL('https://nominatim.openstreetmap.org/search');
    u.searchParams.set('q', q);
    u.searchParams.set('format', 'jsonv2');
    u.searchParams.set('limit', '8');
    u.searchParams.set('countrycodes', 'it');
    u.searchParams.set('viewbox', `${bbox.minLon},${bbox.maxLat},${bbox.maxLon},${bbox.minLat}`);
    u.searchParams.set('bounded', '1');
    const j = await getJson(u);
    return j.map((x) => {
      const parts = x.display_name.split(',').map((p) => p.trim());
      // Indirizzo con civico: "100, Corso Cavour, Quartiere…" → "Corso Cavour 100"
      const civic = !x.name && /^\d+\w?$/.test(parts[0]);
      return {
        type: 'place',
        name: civic ? `${parts[1]} ${parts[0]}` : x.name || parts[0],
        detail: parts.slice(civic ? 2 : 1, civic ? 4 : 3).join(', '),
        lat: +x.lat,
        lon: +x.lon,
        kind: x.type ?? null,
      };
    });
  }

  /** Cerca luoghi a Bari e dintorni. Lancia un errore se il servizio esterno non risponde. */
  async function search(q, near = BARI_CENTER) {
    const key = `${provider}:${q.toLowerCase()}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const clean = (res) => res.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon) && inBbox(p, bbox));
    let out = [];
    if (provider !== 'nominatim' && now() >= photonDownUntil) {
      try {
        out = clean(await photonQueue(() => photon(q, near)));
      } catch (err) {
        photonDownUntil = now() + photonPauseMs;
        console.warn('[geocode] photon:', err.message, '→ nominatim per', photonPauseMs / 1000, 's');
      }
    }
    // Photon lento, giù o senza risultati: riserva Nominatim (se fallisce anche lui, l'errore sale).
    if (!out.length) out = clean(await nominatimQueue(() => nominatim(q)));
    cache.set(key, out);
    return out;
  }

  return { search, provider };
}

const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Fermate AMTAB che corrispondono al testo (per nome o codice), per suggerimenti immediati. */
export function searchStops(stops, q, limit = 5) {
  const words = norm(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const out = [];
  for (const s of stops) {
    const n = norm(s.name);
    if (s.stopId === q.trim() || words.every((w) => n.includes(w))) {
      out.push({ s, score: n.startsWith(words[0]) ? 0 : 1 });
    }
  }
  return out
    .sort((a, b) => a.score - b.score || a.s.name.localeCompare(b.s.name))
    .slice(0, limit)
    .map(({ s }) => ({ type: 'stop', stopId: s.stopId, name: s.name, detail: 'Fermata AMTAB', lat: s.lat, lon: s.lon }));
}

/**
 * Indice locale di vie e luoghi (places-bari.json, generato da scripts/build-places.mjs):
 * risponde subito mentre si scrive, senza servizi esterni.
 */
export function createPlaceIndex(rows = loadPlaceRows()) {
  const items = rows.map(([name, detail, lat, lon, kind]) => ({ name, detail, lat, lon, kind, _tokens: tokens(name), _norm: normalizeText(name) }));
  return {
    size: items.length,
    search(q, near = BARI_CENTER, limit = 8) {
      const qt = tokens(q);
      if (!qt.length) return [];
      const qn = qt.join(' ');
      const scored = [];
      for (const p of items) {
        let score = tokenScore(qt, p._tokens);
        if (!score) continue;
        if (p._norm.startsWith(qn)) score += 2;
        scored.push({ p, score, d: distanceM(near.lat, near.lon, p.lat, p.lon) });
      }
      scored.sort((a, b) => b.score - a.score || a.d - b.d);
      return scored.slice(0, limit).map(({ p }) => ({ type: 'place', name: p.name, detail: p.detail, lat: p.lat, lon: p.lon, kind: p.kind }));
    },
  };
}

function loadPlaceRows() {
  try {
    return JSON.parse(readFileSync(new URL('./places-bari.json', import.meta.url), 'utf8')).places;
  } catch (err) {
    console.warn('[geocode] indice luoghi non disponibile:', err.message);
    return [];
  }
}
