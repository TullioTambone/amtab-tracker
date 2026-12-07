// Endpoint del calcolo percorso:
//   GET /route?from=lat,lon&to=lat,lon[&time=ISO][&fromName=..][&toName=..]
//   GET /geocode?q=testo[&lat=..&lon=..]
import express from 'express';
import { Timetable } from './timetable.js';
import { createPlanner } from './planner.js';
import { createGeocoder, searchStops, BARI_BBOX } from './geocode.js';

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
 * @param {{data?: any[]}} [deps.tripUpdates]       cache GTFS-RT per arricchire i bus con il ritardo live
 * @param {ReturnType<typeof createGeocoder>} [deps.geocoder]
 * @param {() => number} [deps.clock]  "adesso" (in modalità fixtures segue l'orario dei feed di esempio)
 */
export function createRoutingRouter({ getRoutingInput, tripUpdates, geocoder = createGeocoder(), clock = Date.now }) {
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

  const realtimeFor = (tripId) => {
    const tu = tripUpdates?.data?.find?.((x) => x.tripId === tripId);
    if (!tu) return null;
    const delay = tu.delay ?? tu.stopTimeUpdates?.[0]?.arrival?.delay ?? tu.stopTimeUpdates?.[0]?.departure?.delay ?? null;
    return { delaySec: delay, vehicleId: tu.vehicleId ?? null, updatedAt: tu.timestamp ?? null };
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
    const result = c.planner.plan(from, to, timeMs, {}, realtimeFor);
    res.set('Cache-Control', 'no-store').json(result);
  });

  router.get('/geocode', async (req, res, next) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    if (q.length < 2) return res.json([]);
    const near = parsePoint(`${req.query.lat},${req.query.lon}`) ?? undefined;
    const stops = current()?.tt ? searchStops(current().tt.stops, q) : [];
    try {
      const places = await geocoder.search(q, near);
      res.set('Cache-Control', 'public, max-age=3600').json([...places, ...stops]);
    } catch (err) {
      // Servizio esterno non disponibile: restituiamo almeno le fermate.
      console.warn('[geocode]', err.message);
      if (stops.length) return res.set('X-Geocoder-Error', '1').json(stops);
      next(Object.assign(new Error('Ricerca luoghi non disponibile'), { status: 502 }));
    }
  });

  // eslint-disable-next-line no-unused-vars
  router.use((err, req, res, next) => {
    res.status(err.status ?? 500).json({ error: err.status ? err.message : 'Errore interno' });
  });

  return router;
}
