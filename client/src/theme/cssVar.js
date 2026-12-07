/** Valore attuale di una variabile CSS del tema (per Leaflet, che non accetta var()). */
export function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
