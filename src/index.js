import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from './config.js';
import { FeedCache, fileJsonLoader, httpJsonLoader } from './feedCache.js';
import { feedTimestamp, normalizeTripUpdates, normalizeVehicles } from './normalize.js';
import { GtfsStore } from './gtfs/store.js';
import { BearingTracker, indexRealtime } from './realtime.js';
import { createApp } from './app.js';
import { createRoutingRouter } from './routing/router.js';
import { createGeocoder } from './routing/geocode.js';
import { createWalker } from './routing/walk.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const fixtures = path.join(root, 'fixtures');
// --fixtures funziona anche su Windows/PowerShell, dove FEED_SOURCE=... inline non va.
const config = loadConfig(process.argv.includes('--fixtures') ? { ...process.env, FEED_SOURCE: 'fixtures' } : process.env);
const live = config.feedSource === 'live';

// In modalità fixtures l'orologio parte dall'orario dei feed di esempio, così fermate e ritardi sono coerenti.
const startedAt = Date.now();
let clock = Date.now;
const bearings = new BearingTracker();
const common = { intervalMs: config.pollIntervalMs, staleAfterMs: config.staleAfterMs };

const vehicles = new FeedCache({
  name: 'vehicles',
  load: live
    ? httpJsonLoader(config.vehiclePositionsUrl, config.fetchTimeoutMs)
    : fileJsonLoader(path.join(fixtures, 'vehicle-positions.json')),
  normalize: normalizeVehicles,
  onUpdate: (data, raw) => {
    bearings.update(data);
    if (!live && clock === Date.now) {
      const base = (feedTimestamp(raw) ?? 0) * 1000;
      clock = () => base + (Date.now() - startedAt);
    }
  },
  ...common,
});

const tripUpdates = new FeedCache({
  name: 'trip-updates',
  load: live
    ? httpJsonLoader(config.tripUpdatesUrl, config.fetchTimeoutMs)
    : fileJsonLoader(path.join(fixtures, 'trip-updates.json')),
  normalize: normalizeTripUpdates,
  ...common,
});

const gtfsStore = new GtfsStore({
  localPath: config.gtfsPath
    ? path.resolve(config.gtfsPath)
    : live ? path.join(root, 'data', 'google_transit.zip') : path.join(fixtures, 'gtfs'),
  url: config.gtfsUrl || null,
  refreshMs: config.gtfsRefreshMs,
});

vehicles.start();
tripUpdates.start();
gtfsStore.start();

// Calcolo percorso: usa gli orari dello store GTFS (input memoizzato, cambia solo con un nuovo GTFS).
const routing = createRoutingRouter({
  getRoutingInput: () => gtfsStore.get()?.toRoutingInput() ?? null,
  getLiveContext: () => {
    const gtfs = gtfsStore.get();
    if (!gtfs) return null;
    return { gtfs, rtIndex: indexRealtime(vehicles.data ?? [], tripUpdates.data ?? []), nowMs: clock() };
  },
  geocoder: createGeocoder({ provider: config.geocoder, userAgent: config.geocoderUserAgent }),
  walker: createWalker({ userAgent: config.geocoderUserAgent }),
  clock: () => clock(),
});

const app = createApp({ vehicles, tripUpdates, gtfsStore, bearings, clock: () => clock(), config, extend: (api) => api.use(routing) });
const server = app.listen(config.port, () => {
  console.log(`AMTAB server su http://localhost:${config.port} (sorgente: ${config.feedSource}, polling ${config.pollIntervalMs} ms)`);
});

const shutdown = () => {
  vehicles.stop();
  tripUpdates.stop();
  gtfsStore.stop();
  server.close(() => process.exit(0));
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
