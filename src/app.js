import express from 'express';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { enrichVehicles, indexRealtime, stopArrivals } from './realtime.js';
import { publicRoute, publicRouteShort, publicStop, searchRoutes, searchStops } from './search.js';
import { compareRouteNames } from './gtfs/text.js';
import { localYmd } from './gtfs/time.js';

const pick = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const intParam = (v, def, min, max) => {
  const n = Number.parseInt(v ?? '', 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};
const floatParam = (v) => {
  const n = Number.parseFloat(v ?? '');
  return Number.isFinite(n) ? n : null;
};

function feedHeaders(res, cache) {
  const s = cache.status();
  res.set({
    'Cache-Control': 'no-store',
    'X-Feed-Timestamp': s.feedTimestamp ?? '',
    'X-Fetched-At': s.fetchedAt ?? '',
    'X-Data-Stale': String(s.stale),
  });
}

function notReady(res, what, lastError) {
  return res.status(503).set('Retry-After', '5').json({ error: `${what} non ancora disponibili`, lastError });
}

/**
 * @param {object} deps
 * @param {import('./feedCache.js').FeedCache} deps.vehicles
 * @param {import('./feedCache.js').FeedCache} deps.tripUpdates
 * @param {import('./gtfs/store.js').GtfsStore} [deps.gtfsStore]
 * @param {import('./realtime.js').BearingTracker} [deps.bearings]
 * @param {() => number} [deps.clock] ms epoch "ora" (sostituibile nei test / modalità fixtures)
 * @param {(app: import('express').Express) => void} [deps.extend] per montare router aggiuntivi (es. calcolo percorso)
 */
export function createApp({ vehicles, tripUpdates, gtfsStore = null, bearings = null, clock = Date.now, config, extend }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true);

  if (config.corsOrigin) {
    app.use('/api', (req, res, next) => {
      res.set('Access-Control-Allow-Origin', config.corsOrigin);
      res.set('Vary', 'Origin');
      next();
    });
  }

  const gtfs = () => gtfsStore?.get() ?? null;
  const rt = () => indexRealtime(vehicles.data ?? [], tripUpdates.data ?? []);
  const requireGtfs = (req, res, next) => {
    if (gtfs()) return next();
    notReady(res, 'Dati GTFS (fermate e orari)', gtfsStore?.status().lastError ?? null);
  };
  // Fermate, linee e orari cambiano solo con una nuova versione del GTFS.
  const staticCache = (req, res, next) => {
    res.set('Cache-Control', 'public, max-age=300');
    const v = gtfs()?.version;
    if (v) res.set('X-Gtfs-Version', v);
    next();
  };

  const api = express.Router();

  api.get('/health', (req, res) => {
    const v = vehicles.status();
    const t = tripUpdates.status();
    const g = gtfsStore?.status() ?? { ready: false };
    const ok = v.ready && t.ready && !v.stale && !t.stale && g.ready;
    res.status(ok ? 200 : 503).json({
      status: ok ? 'ok' : 'degraded',
      source: config.feedSource,
      pollIntervalMs: config.pollIntervalMs,
      now: new Date(clock()).toISOString(),
      feeds: { vehicles: v, tripUpdates: t },
      gtfs: g,
    });
  });

  // GET /api/vehicles?routeId=33
  api.get('/vehicles', (req, res) => {
    if (!vehicles.status().ready) return notReady(res, 'Dati', vehicles.status().lastError);
    const routeId = pick(req.query.routeId);
    let items = enrichVehicles(vehicles.data, {
      gtfs: gtfs(), rtIndex: rt(), bearings, nowMs: clock(), maxAgeS: config.vehicleMaxAgeS,
    });
    if (routeId) items = items.filter((x) => x.routeId === routeId);
    feedHeaders(res, vehicles);
    res.json(items);
  });

  // GET /api/trip-updates?routeId=33&tripId=7235&stopId=01378004
  api.get('/trip-updates', (req, res) => {
    if (!tripUpdates.status().ready) return notReady(res, 'Dati', tripUpdates.status().lastError);
    const routeId = pick(req.query.routeId);
    const tripId = pick(req.query.tripId);
    const stopId = pick(req.query.stopId);
    const g = gtfs();
    let items = tripUpdates.data.map((u) => ({ ...u, routeId: g?.trips.get(u.tripId)?.routeId ?? u.routeId }));
    if (routeId) items = items.filter((x) => x.routeId === routeId);
    if (tripId) items = items.filter((x) => x.tripId === tripId);
    if (stopId) items = items.filter((x) => x.stopTimeUpdates.some((s) => s.stopId === stopId));
    feedHeaders(res, tripUpdates);
    res.json(items);
  });

  // GET /api/stops?q=&lat=&lon=&limit=   senza q: tutte le fermate
  api.get('/stops', requireGtfs, staticCache, (req, res) => {
    const g = gtfs();
    const q = pick(req.query.q);
    if (!q) return res.json([...g.stops.values()].map((s) => publicStop(s)));
    res.json(searchStops(g, q, {
      limit: intParam(req.query.limit, 20, 1, 100), lat: floatParam(req.query.lat), lon: floatParam(req.query.lon),
    }));
  });

  // GET /api/stops/:id -> fermata con tutte le linee che ci passano
  api.get('/stops/:id', requireGtfs, staticCache, (req, res) => {
    const g = gtfs();
    const s = g.stops.get(req.params.id);
    if (!s) return res.status(404).json({ error: 'Fermata non trovata' });
    res.json(publicStop(s, g));
  });

  // GET /api/stops/:id/arrivals?limit=20&minutes=90&terminus=1
  api.get('/stops/:id/arrivals', requireGtfs, (req, res) => {
    const g = gtfs();
    if (!g.stops.has(req.params.id)) return res.status(404).json({ error: 'Fermata non trovata' });
    const items = stopArrivals(g, req.params.id, {
      rtIndex: rt(),
      nowMs: clock(),
      limit: intParam(req.query.limit, 20, 1, 100),
      minutes: intParam(req.query.minutes, 90, 5, 24 * 60),
      includeTerminus: req.query.terminus === '1',
    });
    res.set('Cache-Control', 'no-store');
    res.json(items);
  });

  // GET /api/routes
  api.get('/routes', requireGtfs, staticCache, (req, res) => {
    const list = [...gtfs().routes.values()].sort((a, b) => compareRouteNames(a.shortName, b.shortName));
    res.json(list.map(publicRoute));
  });

  // GET /api/routes/:id/timetable?date=YYYYMMDD -> corse del giorno per direzione.
  // Va prima della rotta generica /routes/:id, che altrimenti catturerebbe anche "/timetable".
  api.get(/^\/routes\/(.+)\/timetable$/, requireGtfs, staticCache, (req, res) => {
    const g = gtfs();
    const id = decodeURIComponent(req.params[0]);
    if (!g.routes.has(id)) return res.status(404).json({ error: 'Linea non trovata' });
    const date = /^\d{8}$/.test(req.query.date ?? '') ? req.query.date : localYmd(clock(), g.timezone);
    res.json({ date, validFrom: g.validFrom, validTo: g.validTo, directions: routeTimetable(g, id, date) });
  });

  // GET /api/routes/:id -> percorso (shapes) e fermate della linea. Gli id possono contenere "/" (es. "02/").
  api.get(/^\/routes\/(.+)$/, requireGtfs, staticCache, (req, res) => {
    const g = gtfs();
    const id = decodeURIComponent(req.params[0]);
    const r = g.routes.get(id);
    if (!r) return res.status(404).json({ error: 'Linea non trovata' });
    const info = g.routeInfo.get(id) ?? { stopIds: [], shapeIds: [], fallbackShapes: [] };
    const shapes = info.shapeIds.length ? info.shapeIds.map((sid) => g.shapes.get(sid)) : info.fallbackShapes;
    res.json({
      ...publicRoute(r),
      shapes,
      stops: info.stopIds.map((sid) => {
        const s = g.stops.get(sid);
        return { id: s.id, name: s.name, lat: s.lat, lon: s.lon };
      }),
    });
  });

  // GET /api/search?q=&lat=&lon=  -> { stops, routes }
  api.get('/search', requireGtfs, (req, res) => {
    const q = pick(req.query.q);
    if (!q) return res.json({ stops: [], routes: [] });
    const g = gtfs();
    res.json({
      stops: searchStops(g, q, { limit: intParam(req.query.limit, 15, 1, 50), lat: floatParam(req.query.lat), lon: floatParam(req.query.lon) })
        .map((s) => ({ ...s, routes: s.routeIds.map((id) => publicRouteShort(g.routes.get(id))) })),
      routes: searchRoutes(g, q),
    });
  });

  extend?.(api);
  api.use((req, res) => res.status(404).json({ error: 'Endpoint non trovato' }));
  app.use('/api', api);

  // Opzionale: serve la build del frontend (React PWA) dallo stesso processo, utile su Hostinger.
  if (config.clientDist && existsSync(config.clientDist)) {
    const dist = path.resolve(config.clientDist);
    app.use(
      express.static(dist, {
        index: false,
        setHeaders(res, file) {
          const name = path.basename(file);
          // File con hash nel nome (assets/): non cambiano mai, cache lunga.
          if (file.includes(`${path.sep}assets${path.sep}`)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          // Pagina, service worker e manifest: sempre ricontrollati, così gli aggiornamenti arrivano subito.
          else if (/^(index\.html|sw\.js|registerSW\.js|workbox-.*\.js|manifest\.webmanifest)$/.test(name)) res.setHeader('Cache-Control', 'no-cache');
          else res.setHeader('Cache-Control', 'public, max-age=3600');
        },
      }),
    );
    app.get('*', (req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(dist, 'index.html'));
    });
  }

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'Errore interno' });
  });

  return app;
}

/**
 * Corse attive della linea nel giorno, raggruppate per direzione. Ogni corsa è un array di
 * orari (secondi dall'inizio del giorno di servizio, null se non passa) allineato a `stops`.
 */
export function routeTimetable(g, routeId, ymd) {
  const active = g.activeServices(ymd);
  const byDir = new Map();
  for (const t of g.trips.values()) {
    if (t.routeId !== routeId || !active.has(t.serviceId)) continue;
    const d = t.directionId ?? 0;
    if (!byDir.has(d)) byDir.set(d, []);
    byDir.get(d).push(t);
  }
  return [...byDir.entries()].sort(([a], [b]) => a - b).map(([dir, trips]) => {
    // Ordine fermate: corsa più lunga, poi le fermate delle altre corse non ancora viste.
    // ponytail: le fermate extra finiscono in coda; basta finché le varianti sono rare.
    const longest = trips.reduce((a, b) => (b.stopTimes.stopIds.length > a.stopTimes.stopIds.length ? b : a));
    const stopIds = [...new Set([longest, ...trips].flatMap((t) => t.stopTimes.stopIds))];
    const pos = new Map(stopIds.map((s, i) => [s, i]));
    const rows = trips.map((t) => {
      const row = new Array(stopIds.length).fill(null);
      const st = t.stopTimes;
      // Linee circolari: se la fermata si ripete conta il primo passaggio.
      for (let i = st.stopIds.length - 1; i >= 0; i--) row[pos.get(st.stopIds[i])] = st.dep[i];
      return row;
    }).sort((a, b) => Math.min(...a.filter((x) => x !== null)) - Math.min(...b.filter((x) => x !== null)));
    const heads = new Map();
    for (const t of trips) if (t.headsign) heads.set(t.headsign, (heads.get(t.headsign) ?? 0) + 1);
    return {
      id: dir,
      headsign: [...heads].sort((a, b) => b[1] - a[1])[0]?.[0] ?? g.stops.get(stopIds.at(-1)).name,
      stops: stopIds.map((s) => ({ id: s, name: g.stops.get(s).name })),
      trips: rows,
    };
  });
}
