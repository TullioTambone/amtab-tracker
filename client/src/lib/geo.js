// Funzioni geografiche standard.

const EARTH_RADIUS_M = 6371008.8; // raggio medio terrestre (IUGG)

const toRad = (deg) => (deg * Math.PI) / 180;

/** Distanza in metri tra due punti (formula dell'emisenoverso / haversine). */
export function haversineDistance(lat1, lon1, lat2, lon2) {
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** "350 m" oppure "1,2 km". */
export function formatDistance(meters) {
  if (!Number.isFinite(meters)) return '';
  if (meters < 1000) return `${Math.round(meters / 10) * 10} m`;
  return `${(meters / 1000).toLocaleString('it-IT', { maximumFractionDigits: 1 })} km`;
}

/** Ordina una lista di oggetti {lat, lon} per distanza da un punto, aggiungendo `distance`. */
export function sortByDistance(items, lat, lon) {
  return items
    .map((it) => ({ ...it, distance: haversineDistance(lat, lon, it.lat, it.lon) }))
    .sort((a, b) => a.distance - b.distance);
}

/** Centro di Bari, usato come vista iniziale. */
export const BARI_CENTER = [41.1171, 16.8719];

/** Direzione iniziale (gradi da nord, 0-360) per andare dal punto 1 al punto 2. */
export function bearing(lat1, lon1, lat2, lon2) {
  const φ1 = toRad(lat1);
  const φ2 = toRad(lat2);
  const Δλ = toRad(lon2 - lon1);
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** Minuti a piedi, a 4,8 km/h con fattore 1,3 per il percorso reale rispetto alla linea d'aria. */
export function walkingMinutes(meters) {
  return Math.max(1, Math.round((meters * 1.3) / 80));
}
