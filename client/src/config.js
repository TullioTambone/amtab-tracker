// Configurazione dell'app. I colori sono in src/theme/theme.css.

export const APP_NAME = 'AMTAB Bari';

/** Aggiornamenti periodici (ms). */
export const REFRESH = {
  vehicles: 10000, // posizioni bus
  arrivals: 30000, // passaggi in fermata
};

/** Raggio (m) e numero massimo delle fermate "vicino a te". */
export const NEARBY = { radius: 700, maxStops: 6, maxStopsWithArrivals: 4 };

/** Una posizione più vecchia di così viene mostrata come "non aggiornata". */
export const STALE_VEHICLE_MS = 3 * 60 * 1000;

/** Zoom da cui la mappa mostra le fermate. */
export const STOPS_MIN_ZOOM = 16;

/**
 * Sfondi mappa per tema. Tile standard di OpenStreetMap: gratuite e senza chiave
 * (policy: uso moderato, attribuzione obbligatoria). Il tema scuro usa le stesse tile
 * scurite via CSS (classe .tiles-dark in styles.css).
 * Nota: i basemap CARTO usati prima ora restituiscono "API KEY REQUIRED".
 * Per cambiare provider basta modificare gli URL qui (es. un servizio con chiave in produzione).
 */
const OSM = {
  url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  maxZoom: 19,
};
export const MAP_TILES = {
  light: OSM,
  dark: { ...OSM, className: 'tiles-dark' },
};
