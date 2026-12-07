// Ricerca fermate e linee, tollerante ad accenti, maiuscole e ordine delle parole.

export const normalize = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9/ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

import { haversineDistance } from './geo.js';

/**
 * Cerca fermate. Con `near` ({lat, lon}) i risultati ugualmente pertinenti
 * sono ordinati per distanza e ricevono il campo `distance`.
 */
export function searchStops(stops, query, limit = 50, near = null) {
  const q = normalize(query);
  if (!q) return [];
  const words = q.split(' ');
  const scored = [];
  for (const stop of stops) {
    const name = normalize(stop.name);
    const code = normalize(stop.code);
    let score;
    if (code && code === q) score = 0;
    else if (code && code.startsWith(q)) score = 1;
    else if (name.startsWith(q)) score = 2;
    else if (name.split(' ').some((w) => w.startsWith(q))) score = 3;
    else if (words.every((w) => name.includes(w))) score = 4;
    else continue;
    const distance = near ? haversineDistance(near.lat, near.lon, stop.lat, stop.lon) : null;
    scored.push({ stop, score, distance });
  }
  scored.sort(
    (a, b) =>
      a.score - b.score ||
      (near ? a.distance - b.distance : 0) ||
      a.stop.name.localeCompare(b.stop.name, 'it'),
  );
  return scored.slice(0, limit).map((s) => (near ? { ...s.stop, distance: s.distance } : s.stop));
}

export function searchRoutes(routes, query, limit = 8) {
  const q = normalize(query);
  if (!q) return [];
  const out = [];
  for (const r of routes) {
    const short = normalize(r.shortName || r.id);
    const long = normalize(r.longName);
    let score;
    if (short === q || short === `${q}/`) score = 0;
    else if (short.startsWith(q)) score = 1;
    else if (q.length >= 3 && q.split(' ').every((w) => long.includes(w))) score = 2;
    else continue;
    out.push({ r, score });
  }
  out.sort((a, b) => a.score - b.score || String(a.r.shortName).localeCompare(String(b.r.shortName), 'it', { numeric: true }));
  return out.slice(0, limit).map((x) => x.r);
}
