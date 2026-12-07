// Pianificazione del viaggio porta a porta: piedi -> bus (con eventuali cambi) -> piedi.
import { raptor } from './raptor.js';
import { haversine, walkSecs } from './timetable.js';
import { prevDate, serviceMidnightMs, toServiceTime } from './time.js';

const DEFAULTS = {
  maxWalkM: 800, // raggio iniziale per cercare fermate all'inizio e alla fine
  maxRounds: 4, // al massimo 4 bus (3 cambi)
  alternatives: 3, // ripete la ricerca partendo dopo il primo bus trovato
  variants: 2, // ricerche extra escludendo le linee già proposte, per offrire strade diverse
  maxResults: 8,
  directWalkMaxM: 2500, // oltre, la soluzione "solo a piedi" non viene proposta
};

export function createPlanner(tt) {
  const activeCache = new Map();
  const active = (date) => {
    let a = activeCache.get(date);
    if (!a) {
      if (activeCache.size > 8) activeCache.clear();
      activeCache.set(date, (a = tt.activeTrips(date)));
    }
    return a;
  };

  /**
   * @param {{lat:number,lon:number,name?:string}} from
   * @param {{lat:number,lon:number,name?:string}} to
   * @param {number} timeMs  istante di partenza desiderato
   * @param {(tripId:string, boardStopId:string, alightStopId:string) => object|null} [realtimeFor]  dati live di una tappa
   */
  function plan(from, to, timeMs, opts = {}, realtimeFor = () => null) {
    const o = { ...DEFAULTS, ...opts };
    // Ritardi live (tripId -> secondi), applicati solo alle partenze da "adesso" in poi.
    let delays = null;
    if (o.delays?.size) {
      delays = new Map();
      for (const [tripId, sec] of o.delays) {
        const ti = tt.tripIdx.get(tripId);
        if (ti !== undefined && Number.isFinite(sec) && Math.abs(sec) < 3600) delays.set(ti, Math.round(sec));
      }
    }
    const { date, secs } = toServiceTime(timeMs);
    const yesterday = prevDate(date);
    const days = [
      { date, off: 0, active: active(date) },
      // corse del giorno precedente con orari oltre le 24:00
      { date: yesterday, off: -86400, active: active(yesterday) },
    ];
    const midnight = serviceMidnightMs(date);
    const toIso = (s) => new Date(midnight + s * 1000).toISOString();

    const access = tt.nearbyStops(from.lat, from.lon, o.maxWalkM);
    const egress = tt.nearbyStops(to.lat, to.lon, o.maxWalkM);
    const directM = haversine(from.lat, from.lon, to.lat, to.lon);

    const found = [];
    let t0 = secs;
    for (let i = 0; i < o.alternatives; i++) {
      const res = raptor(tt, { access, egress, t0, days, maxRounds: o.maxRounds, delays });
      if (!res.length) break;
      found.push(...res);
      // prossima ricerca: subito dopo la partenza del primo bus della soluzione più veloce
      const firstRide = res[res.length - 1].legs.find((l) => l.type === 'ride');
      const p = tt.patterns[firstRide.pattern];
      t0 = p.dep[firstRide.row * p.stops.length + firstRide.boardPos] + firstRide.off + 60 - access.find((a) => a.stop === p.stops[firstRide.boardPos]).dur;
    }

    // Strade alternative: stessa ora di partenza, ma senza le linee delle soluzioni già trovate.
    const banned = new Set();
    for (let i = 0; i < o.variants && found.length; i++) {
      for (const r of found) for (const l of r.legs) if (l.type === 'ride') banned.add(tt.patterns[l.pattern].routeId);
      const res = raptor(tt, { access, egress, t0: secs, days, maxRounds: o.maxRounds, bannedRoutes: banned, delays });
      if (!res.length) break;
      // Tiene solo alternative ragionevoli: al massimo 20 minuti (o +50%) più lente della migliore.
      const bestArr = Math.min(...found.map((r) => r.arrival));
      const ok = res.filter((r) => r.arrival <= bestArr + Math.max(20 * 60, (bestArr - secs) * 0.5));
      if (!ok.length) break;
      found.push(...ok.map((r) => ({ ...r, variant: true })));
    }

    let itineraries = found.map((r) => buildItinerary(tt, r, from, to, toIso, realtimeFor));
    const seen = new Set();
    itineraries = itineraries.filter((it) => {
      const sig = it.legs.map((l) => (l.mode === 'bus' ? `${l.tripId}:${l.from.stopId}:${l.to.stopId}` : 'w')).join('|');
      if (seen.has(sig)) return false;
      seen.add(sig);
      return true;
    });

    const walkDur = walkSecs(directM);
    const walkOnly = directM <= o.directWalkMaxM
      ? walkItinerary(from, to, timeMs, directM, walkDur)
      : null;
    if (walkOnly) itineraries.push(walkOnly);

    // Scarta soluzioni dominate (partono prima, arrivano dopo e con più cambi).
    itineraries = itineraries.filter((a) => a.variant || !itineraries.some((b) => b !== a && !b.variant && dominates(b, a)));
    itineraries.sort((a, b) => a.arrivalTime.localeCompare(b.arrivalTime) || a.transfers - b.transfers);

    return {
      from, to,
      requestedTime: new Date(timeMs).toISOString(),
      serviceDate: date,
      hasService: days[0].active.some((x) => x) || days[1].active.some((x) => x),
      itineraries: itineraries.slice(0, o.maxResults),
    };
  }

  return { plan };
}

function dominates(b, a) {
  const notWorse = b.departureTime >= a.departureTime && b.arrivalTime <= a.arrivalTime
    && b.transfers <= a.transfers && b.walkMeters <= a.walkMeters + 200;
  const better = b.departureTime > a.departureTime || b.arrivalTime < a.arrivalTime || b.transfers < a.transfers;
  return notWorse && better;
}

const place = (p, fallback) => ({ name: p.name || fallback, lat: p.lat, lon: p.lon });
const stopPlace = (s) => ({ stopId: s.stopId, name: s.name, lat: s.lat, lon: s.lon });

function walkItinerary(from, to, timeMs, dist, dur) {
  const dep = new Date(timeMs).toISOString();
  const arr = new Date(timeMs + dur * 1000).toISOString();
  return {
    departureTime: dep,
    arrivalTime: arr,
    durationSec: dur,
    transfers: 0,
    walkMeters: Math.round(dist * 1.3),
    walkOnly: true,
    legs: [{ mode: 'walk', from: place(from, 'Partenza'), to: place(to, 'Destinazione'), departureTime: dep, arrivalTime: arr, durationSec: dur, distanceM: Math.round(dist * 1.3) }],
  };
}

function buildItinerary(tt, r, from, to, toIso, realtimeFor) {
  const legs = [];
  let walkM = 0;
  const rides = r.legs.filter((l) => l.type === 'ride');

  // Si parte "il più tardi possibile": l'orario di uscita è il primo bus meno il tempo a piedi.
  for (const l of r.legs) {
    if (l.type === 'access') {
      const firstRide = rides[0];
      const p = tt.patterns[firstRide.pattern];
      const boardT = p.dep[firstRide.row * p.stops.length + firstRide.boardPos] + firstRide.off;
      walkM += Math.round(l.dist * 1.3);
      if (l.dist > 15) {
        legs.push(walkLeg(place(from, 'Partenza'), stopPlace(tt.stops[l.toStop]), boardT - l.dur - 60, l.dur, l.dist, toIso));
      }
    } else if (l.type === 'walk') {
      const prevArr = Date.parse(legs[legs.length - 1].arrivalTime);
      const startS = (prevArr - Date.parse(toIso(0))) / 1000;
      walkM += Math.round(l.dist * 1.3);
      legs.push(walkLeg(stopPlace(tt.stops[l.fromStop]), stopPlace(tt.stops[l.toStop]), startS, l.dur, l.dist, toIso));
    } else {
      legs.push(busLeg(tt, l, toIso, realtimeFor));
    }
  }

  let lastStop = tt.stops[r.stop];
  let egressDist = r.egress.dist;
  // Un trasbordo a piedi seguito dall'ultimo tratto a piedi: si unisce in un'unica camminata.
  if (legs[legs.length - 1].mode === 'walk' && legs.length > 1) {
    const w = legs.pop();
    walkM -= w.distanceM;
    lastStop = tt.stops[tt.stopIdx.get(w.from.stopId)];
    egressDist = haversine(lastStop.lat, lastStop.lon, to.lat, to.lon);
  }
  const lastArr = Date.parse(legs[legs.length - 1].arrivalTime);
  const startS = (lastArr - Date.parse(toIso(0))) / 1000;
  walkM += Math.round(egressDist * 1.3);
  if (egressDist > 15) legs.push(walkLeg(stopPlace(lastStop), place(to, 'Destinazione'), startS, walkSecs(egressDist), egressDist, toIso));

  const departureTime = legs[0].departureTime;
  const arrivalTime = legs[legs.length - 1].arrivalTime;
  return {
    departureTime,
    arrivalTime,
    durationSec: Math.round((Date.parse(arrivalTime) - Date.parse(departureTime)) / 1000),
    transfers: rides.length - 1,
    walkMeters: walkM,
    walkOnly: false,
    variant: !!r.variant, // strada alternativa con linee diverse
    legs,
  };
}

function walkLeg(fromP, toP, startS, dur, dist, toIso) {
  return {
    mode: 'walk',
    from: fromP,
    to: toP,
    departureTime: toIso(startS),
    arrivalTime: toIso(startS + dur),
    durationSec: dur,
    distanceM: Math.round(dist * 1.3),
  };
}

function busLeg(tt, l, toIso, realtimeFor) {
  const p = tt.patterns[l.pattern];
  const n = p.stops.length;
  const trip = tt.trips[p.trips[l.row]];
  const route = tt.routes.get(trip.routeId) ?? {};
  const stops = [];
  for (let i = l.boardPos; i <= l.alightPos; i++) {
    const s = tt.stops[p.stops[i]];
    const t = (i === l.boardPos ? p.dep : p.arr)[l.row * n + i] + l.off;
    stops.push({ ...stopPlace(s), time: toIso(t) });
  }
  const rt = realtimeFor(trip.tripId, tt.stops[p.stops[l.boardPos]].stopId, tt.stops[p.stops[l.alightPos]].stopId);
  const path = shapeSlice(tt.shapes?.get?.(trip.shapeId), stops);
  return {
    mode: 'bus',
    routeId: trip.routeId,
    routeShortName: route.shortName ?? trip.routeId,
    routeLongName: route.longName ?? null,
    routeColor: route.color ?? null,
    tripId: trip.tripId,
    headsign: trip.headsign ?? null,
    from: stopPlace(tt.stops[p.stops[l.boardPos]]),
    to: stopPlace(tt.stops[p.stops[l.alightPos]]),
    departureTime: stops[0].time,
    arrivalTime: stops[stops.length - 1].time,
    durationSec: Math.round((Date.parse(stops[stops.length - 1].time) - Date.parse(stops[0].time)) / 1000),
    numStops: stops.length - 1,
    stops,
    // Tracciato lungo le strade (da shapes.txt) tra salita e discesa; null se non disponibile.
    path,
    realtime: rt,
  };
}

/** Indice del punto dello shape più vicino a (lat, lon), cercando da `from` in avanti. */
function nearestIdx(shape, lat, lon, from) {
  let best = -1, bestD = Infinity;
  for (let i = from; i < shape.length; i++) {
    const d = (shape[i][0] - lat) ** 2 + ((shape[i][1] - lon) * 0.75) ** 2; // cos(41°) ≈ 0,75
    if (d < bestD) { bestD = d; best = i; }
  }
  return { idx: best, distM: Math.sqrt(bestD) * 111_320 };
}

/** Porzione dello shape che passa per le fermate della tappa, in ordine. */
export function shapeSlice(shape, stops) {
  if (!Array.isArray(shape) || shape.length < 2 || stops.length < 2) return null;
  // Segue le fermate una per una per non confondere andata e ritorno sulle stesse strade.
  let cursor = 0;
  const idx = [];
  for (const s of stops) {
    const n = nearestIdx(shape, s.lat, s.lon, cursor);
    if (n.idx < 0 || n.distM > 150) return null; // shape incoerente con le fermate
    idx.push(n.idx);
    cursor = n.idx;
  }
  const out = shape.slice(idx[0], idx[idx.length - 1] + 1).map(([lat, lon]) => [lat, lon]);
  return out.length >= 2 ? out : null;
}
