// Funzioni pure per mostrare gli itinerari calcolati dal backend (/api/route).

/** "25 min", "1 h 05 min". */
export function formatDuration(sec) {
  if (!Number.isFinite(sec)) return '';
  const m = Math.max(1, Math.round(sec / 60));
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
}

/** Testo breve per la partenza: "Esci ora", "Esci tra 6 min", "Esci alle 18:40". */
export function leaveLabel(departureIso, formatClock, now = Date.now()) {
  const m = Math.round((Date.parse(departureIso) - now) / 60000);
  if (m <= 0) return 'Esci ora';
  if (m < 60) return `Esci tra ${m} min`;
  return `Esci alle ${formatClock(departureIso)}`;
}

/** Riassunto delle tappe per la riga compatta: [{kind:'walk', min}|{kind:'bus', label, color}]. */
export function legChips(itinerary) {
  return itinerary.legs
    .filter((l) => l.mode === 'bus' || l.durationSec >= 60)
    .map((l) => (l.mode === 'bus'
      ? { kind: 'bus', label: l.routeShortName, color: l.routeColor }
      : { kind: 'walk', min: Math.round(l.durationSec / 60) }));
}

/** Punti [lat, lon] di una tappa, per disegnarla sulla mappa. */
export function legPath(leg) {
  if (leg.mode === 'bus' && Array.isArray(leg.path) && leg.path.length > 1) return leg.path; // lungo le strade
  if (leg.mode === 'bus' && Array.isArray(leg.stops) && leg.stops.length > 1) return leg.stops.map((s) => [s.lat, s.lon]);
  return [[leg.from.lat, leg.from.lon], [leg.to.lat, leg.to.lon]];
}

/** "lat,lon,nome" <-> {lat, lon, name} per tenere partenza e arrivo nell'URL (link condivisibili). */
export function encodePlace(p) {
  if (!p) return '';
  return `${p.lat.toFixed(6)},${p.lon.toFixed(6)}${p.name ? `,${p.name}` : ''}`;
}
export function decodePlace(s) {
  if (!s) return null;
  const [lat, lon, ...rest] = s.split(',');
  const p = { lat: Number(lat), lon: Number(lon) };
  if (!Number.isFinite(p.lat) || !Number.isFinite(p.lon)) return null;
  const name = rest.join(',').trim();
  if (name) p.name = name;
  return p;
}
