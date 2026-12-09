// Percorsi a piedi lungo le strade dal router pubblico FOSSGIS (OSRM, profilo "foot", dati OSM).
// Regole d'uso: massimo 1 richiesta al secondo, User-Agent identificativo, niente uso intensivo.
// Per questo il client chiede solo i tratti dell'itinerario che sta guardando, e i risultati restano in cache.
// ponytail: servizio pubblico gratuito; con molto traffico serve un grafo strade locale o un'istanza OSRM propria.
import { TtlCache, throttle } from './geocode.js';

export function createWalker({
  userAgent = 'aquannpass/0.1 (PWA trasporti Bari)',
  fetchImpl = globalThis.fetch,
  baseUrl = 'https://routing.openstreetmap.de/routed-foot/route/v1/foot',
  timeoutMs = 4000,
  pauseMs = 5 * 60 * 1000,
  now = Date.now,
} = {}) {
  const cache = new TtlCache(2000, 7 * 24 * 3600 * 1000);
  const queue = throttle(1100);
  let downUntil = 0;

  async function fetchPath(from, to) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const r = await fetchImpl(`${baseUrl}/${from.lon},${from.lat};${to.lon},${to.lat}?overview=full&geometries=geojson`, {
        headers: { 'User-Agent': userAgent, Accept: 'application/json' },
        signal: ctrl.signal,
      });
      if (!r.ok) throw new Error(`Router a piedi HTTP ${r.status}`);
      const j = await r.json();
      const route = j.routes?.[0];
      if (j.code !== 'Ok' || !route?.geometry?.coordinates?.length) return null;
      return {
        path: route.geometry.coordinates.map(([lon, lat]) => [lat, lon]),
        distanceM: Math.round(route.distance),
        durationSec: Math.round(route.duration),
      };
    } finally {
      clearTimeout(t);
    }
  }

  /** Tracciato a piedi da `from` a `to`, oppure null se il servizio non è disponibile (il client resta sulla linea retta). */
  async function route(from, to) {
    const r5 = (x) => x.toFixed(5);
    const key = `${r5(from.lat)},${r5(from.lon)};${r5(to.lat)},${r5(to.lon)}`;
    const hit = cache.get(key);
    if (hit !== undefined) return hit;
    if (now() < downUntil) return null;
    try {
      const res = await queue(() => fetchPath(from, to));
      cache.set(key, res);
      return res;
    } catch (err) {
      // Dopo un errore lo saltiamo per un po', invece di far aspettare il timeout a ogni richiesta.
      downUntil = now() + pauseMs;
      console.warn('[walk]', err.message, '→ linee rette per', pauseMs / 1000, 's');
      return null;
    }
  }

  return { route };
}
