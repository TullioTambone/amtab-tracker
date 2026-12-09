// Configurazione dell'app. I colori sono in src/theme/theme.css.

export const APP_NAME = 'aquannpass';

/** Aggiornamenti periodici (ms). */
export const REFRESH = {
  vehicles: 5000, // posizioni bus (il server legge il feed AMTAB ogni 10 s)
  arrivals: 30000, // passaggi in fermata
};

/** Raggio (m) e numero massimo delle fermate "vicino a te". */
export const NEARBY = { radius: 700, maxStops: 6, maxStopsWithArrivals: 4 };

/** Una posizione più vecchia di così viene mostrata come "non aggiornata". */
export const STALE_VEHICLE_MS = 3 * 60 * 1000;

/** Email per chi vuole pubblicizzarsi nell'app. Vuota = i link "Pubblicizza la tua attività" non compaiono. */
export const CONTACT_EMAIL = 'aquannpass@gmail.com';

/** Zoom da cui la mappa mostra le fermate. */
export const STOPS_MIN_ZOOM = 14;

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

/**
 * Stili mappa selezionabili dall'utente (pulsante "Stile mappa" sulla mappa).
 * - raster: tile immagine (Leaflet TileLayer).
 * - vector: stile MapLibre GL (caricato solo quando serve). Gli stili OpenFreeMap sono
 *   gratuiti, senza chiave e senza limiti dichiarati; attribuzione obbligatoria.
 * `style` può essere una funzione del tema ('light' | 'dark').
 * `pixelRatio` < 1 disegna la mappa a bassa risoluzione; `transform: 'retro'` ridisegna lo stile
 *   con palette e strade spesse (src/map/retroStyle.js): insieme danno l'effetto "8-bit".
 * `crispLabels` disegna le scritte in un secondo livello a piena risoluzione, sopra la base pixelata.
 */
/** Fonte dei dati di orari e bus in tempo reale, mostrata sulle mappe. */
export const AMTAB_ATTRIBUTION = 'Dati: <a href="http://www.amtab.it/it/openmobilitydata" target="_blank" rel="noreferrer">AMTAB S.p.A.</a>';

const OFM = 'https://tiles.openfreemap.org/styles';
export const OFM_ATTRIBUTION =
  '<a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>';

export const MAP_STYLES = [
  { id: 'auto', name: 'Minimal', desc: 'Pulita, chiara o scura come l\'app', kind: 'vector', style: (t) => `${OFM}/${t === 'dark' ? 'dark' : 'positron'}`, swatch: ['#f2f2f2', '#d9d9d9', '#2b2b2b'] },
  { id: 'liberty', name: 'Dettagliata', desc: 'Strade, parchi, negozi e palazzi', kind: 'vector', style: `${OFM}/liberty`, swatch: ['#f8f4f0', '#b8d8a0', '#e9ac77'] },
  { id: 'bright', name: 'Colorata', desc: 'Colori vivaci, ottima al sole', kind: 'vector', style: `${OFM}/bright`, swatch: ['#f8f4f0', '#a0c8f0', '#fc8'] },
  { id: 'fiord', name: 'Notte blu', desc: 'Scura con toni blu', kind: 'vector', style: `${OFM}/fiord`, swatch: ['#45516e', '#38435c', '#8ea3c4'] },
  { id: 'retro', name: '8-bit', desc: 'Pixel e colori da videogioco', kind: 'vector', style: `${OFM}/bright`, transform: 'retro', pixelRatio: 0.55, crispLabels: true, className: 'map-retro', swatch: ['#79c850', '#2f6fd6', '#ffb43c'] },
  { id: 'classic', name: 'Classica OSM', desc: 'Le tile standard di OpenStreetMap', kind: 'raster', swatch: ['#f2efe9', '#aad3df', '#e892a2'] },
];
export const DEFAULT_MAP_STYLE = 'auto';
