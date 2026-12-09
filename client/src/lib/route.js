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
  if (Array.isArray(leg.path) && leg.path.length > 1) return leg.path; // lungo le strade (bus e, quando arriva, a piedi)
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

// --- Etichette, stato live e guida passo passo --------------------------------

/** Etichette utili per scegliere: "Il più veloce", "Meno cambi", "Meno a piedi", "Altra linea". */
export function itineraryTags(list) {
  const bus = list.filter((it) => !it.walkOnly);
  if (!bus.length) return list.map(() => []);
  const minArr = Math.min(...list.map((it) => Date.parse(it.arrivalTime)));
  const minTr = Math.min(...bus.map((it) => it.transfers));
  const maxTr = Math.max(...bus.map((it) => it.transfers));
  const minWalk = Math.min(...bus.map((it) => it.walkMeters));
  const maxWalk = Math.max(...bus.map((it) => it.walkMeters));
  let fastestGiven = false;
  return list.map((it) => {
    const t = [];
    if (!fastestGiven && it.walkOnly && Date.parse(it.arrivalTime) === minArr) { fastestGiven = true; return ['Il più veloce', 'Solo a piedi']; }
    if (it.walkOnly) return ['Solo a piedi'];
    if (!fastestGiven && Date.parse(it.arrivalTime) === minArr) { t.push('Il più veloce'); fastestGiven = true; }
    if (minTr < maxTr && it.transfers === minTr) t.push(it.transfers === 0 ? 'Senza cambi' : 'Meno cambi');
    if (maxWalk - minWalk > 150 && it.walkMeters === minWalk) t.push('Meno a piedi');
    if (it.variant) t.push('Altra linea');
    return t;
  });
}

/** Parametro `legs` per /api/route/live: "trip:salita:discesa,...". */
export function liveLegsParam(itinerary) {
  return (itinerary?.legs ?? [])
    .filter((l) => l.mode === 'bus' && l.tripId && l.from?.stopId && l.to?.stopId)
    .map((l) => `${l.tripId}:${l.from.stopId}:${l.to.stopId}`)
    .join(',');
}

/** Testo breve sullo stato live di una tappa in bus. */
export function liveText(live) {
  if (!live) return null;
  if (live.status === 'approaching') {
    if (live.stopsAway === 0) return 'Il bus sta arrivando alla fermata';
    return `Il bus è a ${live.stopsAway} ${live.stopsAway === 1 ? 'fermata' : 'fermate'}`;
  }
  if (live.status === 'riding') return live.stopsToAlight <= 0 ? 'Prossima fermata: scendi' : `Mancano ${live.stopsToAlight} ${live.stopsToAlight === 1 ? 'fermata' : 'fermate'}`;
  if (live.status === 'passed') return 'Questo bus è già passato';
  if (live.status === 'live') return 'Bus in servizio';
  return null;
}

/**
 * Passi della guida: per ogni tratto a piedi un passo "walk", per ogni bus "wait" (aspetta alla
 * fermata) e "ride" (a bordo), più "arrive" alla fine. `legIndex` punta alla tappa dell'itinerario.
 */
export function buildSteps(itinerary) {
  const steps = [];
  (itinerary?.legs ?? []).forEach((l, i) => {
    if (l.mode === 'bus') {
      steps.push({ kind: 'wait', legIndex: i });
      steps.push({ kind: 'ride', legIndex: i });
    } else {
      steps.push({ kind: 'walk', legIndex: i });
    }
  });
  steps.push({ kind: 'arrive', legIndex: (itinerary?.legs?.length ?? 1) - 1 });
  return steps;
}

const R = 6371008.8;
const rad = (d) => (d * Math.PI) / 180;
function dist(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const NAV = { arrivedM: 35, nearStopM: 60, onBusM: 60 };

/**
 * Decide se passare automaticamente al passo successivo.
 * @param step  passo corrente
 * @param leg   tappa dell'itinerario del passo
 * @param ctx   { position:{lat,lon}|null, live: stato live della tappa bus|null }
 */
export function shouldAdvance(step, leg, { position, live }) {
  if (!step || step.kind === 'arrive') return false;
  if (step.kind === 'walk') return !!position && dist(position, leg.to) <= NAV.arrivedM;
  if (step.kind === 'wait') {
    // Il bus ha lasciato la fermata di salita e tu sei vicino al bus (o lontano dalla fermata).
    if (live?.status !== 'riding' && live?.status !== 'passed') return false;
    if (!position) return false;
    const nearBus = live.vehicle && dist(position, live.vehicle) <= NAV.onBusM;
    const leftStop = dist(position, leg.from) > NAV.nearStopM * 2;
    return !!(nearBus || leftStop);
  }
  if (step.kind === 'ride') {
    if (position && dist(position, leg.to) <= NAV.nearStopM) return true;
    return live?.status === 'passed';
  }
  return false;
}

/** Distanza in metri tra due punti {lat, lon}. */
export { dist as distanceM };
