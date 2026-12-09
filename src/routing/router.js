// Endpoint del calcolo percorso:
//   GET /route?from=lat,lon&to=lat,lon[&time=ISO][&fromName=..][&toName=..]
//   GET /geocode?q=testo[&lat=..&lon=..]
//   GET /walk?from=lat,lon&to=lat,lon   tracciato a piedi lungo le strade ({ path } o { path: null })
import express from 'express';
import { Timetable } from './timetable.js';
import { createPlanner } from './planner.js';
import { createGeocoder, createPlaceIndex, searchStops, BARI_BBOX } from './geocode.js';
import { legLive } from './live.js';
import { createWalker } from './walk.js';
import { distanceM } from '../geo.js';
import { tripProgress } from '../realtime.js';

const parsePoint = (v) => {
  if (typeof v !== 'string') return null;
  const [lat, lon] = v.split(',').map(Number);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { lat, lon };
};

// Margine attorno all'area servita: origine/destinazione fuori sono rifiutate.
const SERVICE_AREA = { minLat: BARI_BBOX.minLat - 0.05, maxLat: BARI_BBOX.maxLat + 0.05, minLon: BARI_BBOX.minLon - 0.05, maxLon: BARI_BBOX.maxLon + 0.05 };
const inArea = (p) => p.lat >= SERVICE_AREA.minLat && p.lat <= SERVICE_AREA.maxLat && p.lon >= SERVICE_AREA.minLon && p.lon <= SERVICE_AREA.maxLon;

/**
 * @param {object} deps
 * @param {() => object|null} deps.getRoutingInput  restituisce l'input del routing (GtfsData.toRoutingInput()) o null se non pronto
 * @param {() => ({gtfs, rtIndex, nowMs})|null} [deps.getLiveContext]  GTFS + indice realtime per lo stato live dei bus
 * @param {ReturnType<typeof createGeocoder>} [deps.geocoder]
 * @param {ReturnType<typeof createPlaceIndex>} [deps.places]  vie e luoghi locali per i suggerimenti immediati
 * @param {ReturnType<typeof createWalker>} [deps.walker]  percorsi a piedi lungo le strade
 * @param {() => number} [deps.clock]  "adesso" (in modalità fixtures segue l'orario dei feed di esempio)
 */
export function createRoutingRouter({ getRoutingInput, getLiveContext, geocoder = createGeocoder(), places = createPlaceIndex(), walker = createWalker(), clock = Date.now }) {
  const router = express.Router();
  let cached = { input: null, tt: null, planner: null };

  const current = () => {
    const input = getRoutingInput?.();
    if (!input) return null;
    if (cached.input !== input) {
      const t = Date.now();
      const tt = new Timetable(input);
      cached = { input, tt, planner: createPlanner(tt) };
      console.log(`[routing] indici costruiti in ${Date.now() - t} ms`, tt.stats);
    }
    return cached;
  };

  const realtimeFor = (tripId, boardStopId, alightStopId) => {
    const ctx = getLiveContext?.();
    if (!ctx?.gtfs) return null;
    const live = legLive(ctx, tripId, boardStopId, alightStopId);
    return live && live.status !== 'scheduled' ? live : null;
  };

  // Ritardi live di tutte le corse in servizio (tripId -> secondi), per instradare con gli orari reali.
  const liveDelays = () => {
    const ctx = getLiveContext?.();
    if (!ctx?.gtfs || !ctx.rtIndex) return null;
    const m = new Map();
    for (const [tripId, rt] of ctx.rtIndex) {
      const trip = ctx.gtfs.trips.get(tripId);
      if (!trip) continue;
      const p = tripProgress(ctx.gtfs, trip, rt, ctx.nowMs);
      if (p?.delay != null) m.set(tripId, p.delay);
    }
    return m;
  };

  router.get('/route', (req, res) => {
    const from = parsePoint(req.query.from);
    const to = parsePoint(req.query.to);
    if (!from || !to) return res.status(400).json({ error: 'Parametri from e to obbligatori nel formato lat,lon' });
    if (!inArea(from) || !inArea(to)) return res.status(400).json({ error: 'Partenza o destinazione fuori dall\'area servita da AMTAB' });
    const timeMs = req.query.time ? Date.parse(req.query.time) : clock();
    if (!Number.isFinite(timeMs)) return res.status(400).json({ error: 'Parametro time non valido (atteso ISO 8601)' });

    const c = current();
    if (!c) return res.status(503).set('Retry-After', '10').json({ error: 'Orari non ancora caricati' });

    if (req.query.fromName) from.name = String(req.query.fromName).slice(0, 120);
    if (req.query.toName) to.name = String(req.query.toName).slice(0, 120);
    // I ritardi live contano solo se si parte adesso (entro un'ora).
    const nearNow = Math.abs(timeMs - clock()) < 3600_000;
    const result = c.planner.plan(from, to, timeMs, { delays: nearNow ? liveDelays() : null }, realtimeFor);
    res.set('Cache-Control', 'no-store').json(result);
  });

  // GET /route/live?legs=tripId:boardStopId:alightStopId,...  stato live delle tappe in bus
  router.get('/route/live', (req, res) => {
    const ctx = getLiveContext?.();
    if (!ctx?.gtfs) return res.status(503).set('Retry-After', '10').json({ error: 'Dati non ancora disponibili' });
    const legs = String(req.query.legs ?? '').split(',').filter(Boolean).slice(0, 6).map((x) => x.split(':'));
    if (!legs.length || legs.some((l) => l.length !== 3 || l.some((v) => !v))) {
      return res.status(400).json({ error: 'Parametro legs nel formato tripId:fermataSalita:fermataDiscesa' });
    }
    res.set('Cache-Control', 'no-store').json(legs.map(([t, b, a]) => legLive(ctx, t, b, a) ?? { tripId: t, status: 'unknown' }));
  });

  router.get('/walk', async (req, res) => {
    const from = parsePoint(req.query.from);
    const to = parsePoint(req.query.to);
    if (!from || !to) return res.status(400).json({ error: 'Parametri from e to obbligatori nel formato lat,lon' });
    // Solo tratti a piedi plausibili dentro l'area servita: niente uso del router come servizio generico.
    if (!inArea(from) || !inArea(to) || distanceM(from.lat, from.lon, to.lat, to.lon) > 3000) return res.status(400).json({ error: 'Tratto a piedi non valido' });
    const r = await walker.route(from, to);
    res.set('Cache-Control', r ? 'public, max-age=86400' : 'no-store').json(r ?? { path: null });
  });

  router.get('/geocode', async (req, res, next) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    if (q.length < 2) return res.json([]);
    const near = parsePoint(`${req.query.lat},${req.query.lon}`) ?? undefined;
    const stops = current()?.tt ? searchStops(current().tt.stops, q) : [];
    // Vie e luoghi dall'indice locale: immediati. Il servizio esterno serve solo per il numero civico
    // ("via sparano 10") o se l'indice non trova nulla.
    const civic = /\d/.test(q);
    const local = places.search(civic ? q.replace(/\d+\w?/g, ' ') : q, near);
    if (local.length && !civic) return res.set('Cache-Control', 'public, max-age=3600').json([...local, ...stops]);
    try {
      const found = await geocoder.search(q, near);
      res.set('Cache-Control', 'public, max-age=3600').json([...found, ...local.filter((l) => !found.some((f) => f.name === l.name)), ...stops].slice(0, 16));
    } catch (err) {
      // Servizio esterno non disponibile: restituiamo almeno vie locali e fermate.
      console.warn('[geocode]', err.message);
      if (local.length || stops.length) return res.set('X-Geocoder-Error', '1').json([...local, ...stops]);
      next(Object.assign(new Error('Ricerca luoghi non disponibile'), { status: 502 }));
    }
  });

  // eslint-disable-next-line no-unused-vars
  router.use((err, req, res, next) => {
    res.status(err.status ?? 500).json({ error: err.status ? err.message : 'Errore interno' });
  });

  return router;
}
