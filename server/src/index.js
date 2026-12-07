import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from './config.js';
import { FeedCache, fileJsonLoader, httpJsonLoader } from './feedCache.js';
import { normalizeTripUpdates, normalizeVehicles } from './normalize.js';
import { createApp } from './app.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const fixtures = path.join(here, '..', 'fixtures');
const config = loadConfig();

const live = config.feedSource === 'live';
const common = { intervalMs: config.pollIntervalMs, staleAfterMs: config.staleAfterMs };

const vehicles = new FeedCache({
  name: 'vehicles',
  load: live
    ? httpJsonLoader(config.vehiclePositionsUrl, config.fetchTimeoutMs)
    : fileJsonLoader(path.join(fixtures, 'vehicle-positions.json')),
  normalize: normalizeVehicles,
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

vehicles.start();
tripUpdates.start();

const app = createApp({ vehicles, tripUpdates, config });
const server = app.listen(config.port, () => {
  console.log(`AMTAB server su http://localhost:${config.port} (sorgente: ${config.feedSource}, polling ${config.pollIntervalMs} ms)`);
});

const shutdown = () => {
  vehicles.stop();
  tripUpdates.stop();
  server.close(() => process.exit(0));
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
