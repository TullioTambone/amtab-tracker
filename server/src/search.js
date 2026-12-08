// Ricerca fermate e linee con punteggio: ignora accenti e maiuscole, accetta parole parziali
// ("staz centr"), codice fermata e numero di linea ("12", "02/").
import { compareRouteNames, normalizeText, tokens } from './gtfs/text.js';
import { distanceM } from './geo.js';

export function tokenScore(qTokens, docTokens) {
  let score = 0;
  for (const q of qTokens) {
    let best = 0;
    for (const d of docTokens) {
      if (d === q) { best = 3; break; }
      if (d.startsWith(q)) best = Math.max(best, 2);
      else if (q.length >= 3 && d.includes(q)) best = Math.max(best, 1);
    }
    if (!best) return 0; // tutte le parole della ricerca devono trovare corrispondenza
    score += best;
  }
  return score;
}

export const publicStop = (s, gtfs) => ({
  id: s.id,
  code: s.code,
  name: s.name,
  lat: s.lat,
  lon: s.lon,
  routeIds: s.routeIds,
  ...(gtfs ? { routes: s.routeIds.map((id) => publicRouteShort(gtfs.routes.get(id))) } : {}),
});

export const publicRouteShort = (r) => ({ id: r.id, shortName: r.shortName, color: r.color, textColor: r.textColor });
export const publicRoute = (r) => ({ id: r.id, shortName: r.shortName, longName: r.longName, color: r.color, textColor: r.textColor });

export function searchStops(gtfs, q, { limit = 20, lat = null, lon = null } = {}) {
  const qn = normalizeText(q);
  if (!qn) return [];
  const qt = qn.split(' ');
  const scored = [];
  for (const s of gtfs.stops.values()) {
    let score = s.code && normalizeText(s.code) === qn ? 100 : tokenScore(qt, s._tokens);
    // "dazeglio" trova "D'Azeglio": confronto anche senza spazi.
    if (!score && qn.length >= 4 && s._compact.includes(qn.replaceAll(' ', ''))) score = 1;
    if (!score) continue;
    if (normalizeText(s.name).startsWith(qn)) score += 2;
    const dist = lat != null && lon != null ? distanceM(lat, lon, s.lat, s.lon) : null;
    scored.push({ s, score, dist });
  }
  scored.sort((a, b) => b.score - a.score || (a.dist ?? 0) - (b.dist ?? 0) || a.s.name.localeCompare(b.s.name, 'it'));
  return scored.slice(0, limit).map(({ s, dist }) => ({ ...publicStop(s), ...(dist != null ? { distanceM: Math.round(dist) } : {}) }));
}

export function searchRoutes(gtfs, q, { limit = 10 } = {}) {
  const qn = normalizeText(q);
  if (!qn) return [];
  const qt = qn.split(' ');
  const scored = [];
  for (const r of gtfs.routes.values()) {
    const sn = normalizeText(r.shortName);
    // "2" deve trovare "02" e "02/"
    const snNum = sn.replace(/^0+(?=\d)/, '');
    const qNum = qn.replace(/^0+(?=\d)/, '');
    let score = 0;
    if (sn === qn || snNum === qNum) score = 100;
    else if (sn.startsWith(qn) || snNum.startsWith(qNum)) score = 50;
    else score = tokenScore(qt, tokens(`${r.shortName} ${r.longName ?? ''}`));
    if (score) scored.push({ r, score });
  }
  scored.sort((a, b) => b.score - a.score || compareRouteNames(a.r.shortName, b.r.shortName));
  return scored.slice(0, limit).map(({ r }) => publicRoute(r));
}
