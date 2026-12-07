// Colori delle linee: normalizzazione e testo leggibile sopra.

export function hex(c) {
  if (!c) return null;
  const s = String(c).replace('#', '').trim();
  return /^[0-9a-f]{6}$/i.test(s) ? `#${s.toLowerCase()}` : null;
}

/** Luminanza relativa WCAG. */
export function luminance(color) {
  const h = hex(color);
  if (!h) return 0;
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(h.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Testo bianco o nero, quello a contrasto maggiore. */
export function textOn(bg, explicit) {
  const e = hex(explicit);
  if (e && e !== hex(bg)) return e;
  return luminance(bg) > 0.4 ? '#15171a' : '#ffffff';
}

/** Colore della linea: quello GTFS se valido e non bianco, altrimenti null (usa il tema). */
export function routeColor(c) {
  const h = hex(c);
  if (!h || h === '#ffffff' || h === '#000000') return null;
  return h;
}
