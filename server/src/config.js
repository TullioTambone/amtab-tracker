// Configurazione da variabili d'ambiente, con default sensati.
const BASE = 'https://avl.amtab.it/WSExportGTFS_RT/api/gtfs';

const int = (v, def) => {
  const n = Number.parseInt(v ?? '', 10);
  return Number.isFinite(n) && n > 0 ? n : def;
};

export function loadConfig(env = process.env) {
  return {
    port: int(env.PORT, 3000),
    // "live" scarica da AMTAB, "fixtures" legge i file di esempio in server/fixtures (utile in dev/offline).
    feedSource: env.FEED_SOURCE === 'fixtures' ? 'fixtures' : 'live',
    // Nota: "VechiclePosition" è scritto così (sic) nell'API AMTAB.
    vehiclePositionsUrl: env.VEHICLE_POSITIONS_URL || `${BASE}/VechiclePosition`,
    tripUpdatesUrl: env.TRIP_UPDATES_URL || `${BASE}/TripUpdates`,
    pollIntervalMs: int(env.POLL_INTERVAL_MS, 15_000),
    fetchTimeoutMs: int(env.FETCH_TIMEOUT_MS, 8_000),
    // Oltre questa età i dati in cache vengono segnalati come "stale".
    staleAfterMs: int(env.STALE_AFTER_MS, 60_000),
    corsOrigin: env.CORS_ORIGIN || '',
    // Cartella della build del frontend da servire (opzionale).
    clientDist: env.CLIENT_DIST || '',
  };
}
