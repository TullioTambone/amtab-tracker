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
 * Sfondi mappa per tema. CARTO (stile minimal) richiede attribuzione ed è gratuito
 * per uso non commerciale/limitato; per sostituirlo basta cambiare gli URL qui.
 * Alternativa: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'.
 */
const CARTO_ATTR =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>';
export const MAP_TILES = {
  light: { url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', attribution: CARTO_ATTR },
  dark: { url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', attribution: CARTO_ATTR },
};
