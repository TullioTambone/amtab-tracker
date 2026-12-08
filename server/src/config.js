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
    pollIntervalMs: int(env.POLL_INTERVAL_MS, 10_000),
    fetchTimeoutMs: int(env.FETCH_TIMEOUT_MS, 8_000),
    // Oltre questa età i dati in cache vengono segnalati come "stale".
    staleAfterMs: int(env.STALE_AFTER_MS, 60_000),
    // GTFS statico: file zip (o cartella) locale + URL da cui aggiornarlo.
    gtfsPath: env.GTFS_PATH || '',
    gtfsUrl: env.GTFS_URL ?? (env.FEED_SOURCE === 'fixtures' ? '' : 'https://www.amtabservizio.it/gtfs/google_transit.zip'),
    gtfsRefreshMs: int(env.GTFS_REFRESH_MS, 6 * 3600_000),
    // Bus con posizione più vecchia di così non vengono mostrati (0 = mostra tutti).
    vehicleMaxAgeS: Number.isFinite(Number(env.VEHICLE_MAX_AGE_S)) && env.VEHICLE_MAX_AGE_S !== undefined && env.VEHICLE_MAX_AGE_S !== '' ? Number(env.VEHICLE_MAX_AGE_S) : 600,
    corsOrigin: env.CORS_ORIGIN || '',
    // Cartella della build del frontend da servire (opzionale).
    clientDist: env.CLIENT_DIST || '',
    // Geocoding: "photon" (default, adatto alla ricerca mentre si digita) o "nominatim".
    geocoder: env.GEOCODER === 'nominatim' ? 'nominatim' : 'photon',
    // I servizi OSM chiedono un User-Agent che identifichi l'app (meglio con un contatto).
    geocoderUserAgent: env.GEOCODER_USER_AGENT || 'aquannpass/0.1 (PWA trasporti Bari; aquannpass@gmail.com)',
  };
}
