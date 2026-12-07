import express from 'express';
import { existsSync } from 'node:fs';
import path from 'node:path';

function sendFeed(res, cache, items) {
  const s = cache.status();
  if (!s.ready) {
    return res.status(503).set('Retry-After', '5').json({
      error: 'Dati non ancora disponibili',
      lastError: s.lastError,
    });
  }
  res.set({
    'Cache-Control': 'no-store',
    'X-Feed-Timestamp': s.feedTimestamp ?? '',
    'X-Fetched-At': s.fetchedAt ?? '',
    'X-Data-Stale': String(s.stale),
  });
  res.json(items);
}

const pick = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

export function createApp({ vehicles, tripUpdates, config }) {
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

  const api = express.Router();

  api.get('/health', (req, res) => {
    const v = vehicles.status();
    const t = tripUpdates.status();
    const ok = v.ready && t.ready && !v.stale && !t.stale;
    res.status(ok ? 200 : 503).json({
      status: ok ? 'ok' : 'degraded',
      source: config.feedSource,
      pollIntervalMs: config.pollIntervalMs,
      feeds: { vehicles: v, tripUpdates: t },
    });
  });

  // GET /api/vehicles?routeId=33
  api.get('/vehicles', (req, res) => {
    const routeId = pick(req.query.routeId);
    let items = vehicles.data ?? [];
    if (routeId) items = items.filter((x) => x.routeId === routeId);
    sendFeed(res, vehicles, items);
  });

  // GET /api/trip-updates?routeId=33&tripId=7235&stopId=01378004
  api.get('/trip-updates', (req, res) => {
    const routeId = pick(req.query.routeId);
    const tripId = pick(req.query.tripId);
    const stopId = pick(req.query.stopId);
    let items = tripUpdates.data ?? [];
    if (routeId) items = items.filter((x) => x.routeId === routeId);
    if (tripId) items = items.filter((x) => x.tripId === tripId);
    if (stopId) items = items.filter((x) => x.stopTimeUpdates.some((s) => s.stopId === stopId));
    sendFeed(res, tripUpdates, items);
  });

  api.use((req, res) => res.status(404).json({ error: 'Endpoint non trovato' }));
  app.use('/api', api);

  // Opzionale: serve la build del frontend (React PWA) dallo stesso processo, utile su Hostinger.
  if (config.clientDist && existsSync(config.clientDist)) {
    const dist = path.resolve(config.clientDist);
    app.use(express.static(dist, { index: false, maxAge: '1h' }));
    app.get('*', (req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'Errore interno' });
  });

  return app;
}
