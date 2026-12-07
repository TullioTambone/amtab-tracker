// Normalizzazione testo per la ricerca: minuscole, senza accenti, punteggiatura -> spazio.
export function normalizeText(s) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export const tokens = (s) => {
  const n = normalizeText(s);
  return n ? n.split(' ') : [];
};

/** Confronto "naturale" per i numeri di linea: 2 < 2/ < 10 < 12 < A. */
export function compareRouteNames(a, b) {
  return String(a ?? '').localeCompare(String(b ?? ''), 'it', { numeric: true, sensitivity: 'base' });
}

/** Nome fermata leggibile: AMTAB usa spesso il MAIUSCOLO. */
export function prettyName(s) {
  const str = String(s ?? '').trim().replace(/\s+/g, ' ');
  if (!str || str !== str.toUpperCase()) return str;
  return str.toLowerCase().replace(/(^|[\s\-/'(.])(\p{L})/gu, (m, sep, ch) => sep + ch.toUpperCase());
}
