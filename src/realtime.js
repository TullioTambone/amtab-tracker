// Unisce GTFS statico e feed realtime: arricchimento dei bus e prossimi passaggi alle fermate.
import { bearingDeg, distanceM } from './geo.js';
import { addDays, localYmd, serviceDayBase } from './gtfs/time.js';

// GTFS-RT VehicleStopStatus
const STOPPED_AT = 1;

/** Ricorda l'ultima posizione di ogni bus per stimarne la direzione di marcia (AMTAB non invia Bearing). */
export class BearingTracker {
  constructor({ minMoveM = 15 } = {}) {
    this.minMoveM = minMoveM;
    this.last = new Map(); // vehicleId -> { lat, lon, bearing }
  }

  update(vehicles) {
    const seen = new Set();
    for (const v of vehicles) {
      if (!v.id) continue;
      seen.add(v.id);
      const prev = this.last.get(v.id);
      if (!prev) { this.last.set(v.id, { lat: v.lat, lon: v.lon, bearing: null }); continue; }
      if (distanceM(prev.lat, prev.lon, v.lat, v.lon) >= this.minMoveM) {
        this.last.set(v.id, { lat: v.lat, lon: v.lon, bearing: bearingDeg(prev.lat, prev.lon, v.lat, v.lon) });
      }
    }
    for (const id of this.last.keys()) if (!seen.has(id)) this.last.delete(id);
  }

  get(id) {
    return this.last.get(id)?.bearing ?? null;
  }
}

/** Indice tripId -> { vehicle, update } dai feed realtime normalizzati. */
export function indexRealtime(vehicles = [], tripUpdates = []) {
  const byTrip = new Map();
  const slot = (id) => {
    let s = byTrip.get(id);
    if (!s) byTrip.set(id, (s = { vehicle: null, update: null }));
    return s;
  };
  for (const v of vehicles) if (v.tripId) slot(v.tripId).vehicle = v;
  for (const u of tripUpdates) if (u.tripId) slot(u.tripId).update = u;
  return byTrip;
}

const isoMs = (iso) => (iso ? Date.parse(iso) : NaN);

/** Giorno di servizio di una corsa realtime: StartDate se c'è, altrimenti ieri/oggi, il più vicino ad "ora". */
function serviceDayFor(gtfs, trip, rt, nowMs, refIdx = 0) {
  if (rt?.vehicle?.startDate && /^\d{8}$/.test(rt.vehicle.startDate)) return rt.vehicle.startDate;
  const today = localYmd(nowMs, gtfs.timezone);
  let best = today;
  let bestDiff = Infinity;
  for (const d of [addDays(today, -1), today]) {
    if (!gtfs.activeServices(d).has(trip.serviceId)) continue;
    const t = serviceDayBase(d, gtfs.timezone) + trip.stopTimes.arr[refIdx] * 1000;
    const diff = Math.abs(t - nowMs);
    if (diff < bestDiff) { bestDiff = diff; best = d; }
  }
  return best;
}

/**
 * Stato di una corsa in tempo reale: prossima fermata (indice), ritardo stimato e giorno di servizio.
 * Restituisce null se non ci sono dati utili.
 */
export function tripProgress(gtfs, trip, rt, nowMs) {
  if (!trip || !rt) return null;
  const st = trip.stopTimes;
  const v = rt.vehicle;
  const u = rt.update;
  const stu = u?.stopTimeUpdates?.[0] ?? null;

  let nextIdx = -1;
  let atStop = false;
  if (v?.currentStopSequence != null) {
    const i = gtfs.tripStopIndex(trip, v.currentStopSequence);
    if (i >= 0) { nextIdx = i; atStop = v.currentStatus === STOPPED_AT; }
  }
  if (nextIdx < 0 && stu?.stopSequence != null) nextIdx = gtfs.tripStopIndex(trip, stu.stopSequence);
  if (nextIdx < 0 && v?.stopId) nextIdx = st.stopIds.indexOf(v.stopId);

  const day = serviceDayFor(gtfs, trip, rt, nowMs, Math.max(nextIdx, 0));
  const base = serviceDayBase(day, gtfs.timezone);

  // Ritardo: dal TripUpdate AMTAB se presente, altrimenti stimato dalla posizione del bus.
  // Se il TripUpdate dà l'orario previsto assoluto alla fermata, lo confrontiamo con il NOSTRO orario
  // programmato: è più robusto del campo Delay se le versioni dell'orario differiscono.
  let delay = null;
  let delaySource = null;
  const stuIdx = stu?.stopSequence != null ? gtfs.tripStopIndex(trip, stu.stopSequence) : -1;
  const stuTime = isoMs(stu?.arrival?.time ?? stu?.departure?.time);
  if (stuIdx >= 0 && Number.isFinite(stuTime)) {
    delay = Math.round((stuTime - (base + st.arr[stuIdx] * 1000)) / 1000);
    delaySource = 'trip-update';
  } else {
    delay = u?.delay ?? stu?.arrival?.delay ?? stu?.departure?.delay ?? null;
    if (delay != null) delaySource = 'trip-update';
  }
  const ts = isoMs(v?.timestamp);
  if (delay == null && nextIdx >= 0 && Number.isFinite(ts)) {
    const schedNext = base + st.arr[nextIdx] * 1000;
    if (atStop) {
      delay = Math.round((ts - schedNext) / 1000);
    } else {
      // Tra la fermata precedente e la prossima: il ritardo è compreso tra questi due limiti.
      const lower = (ts - schedNext) / 1000;
      const upper = nextIdx > 0 ? (ts - (base + st.dep[nextIdx - 1] * 1000)) / 1000 : lower;
      delay = Math.round(lower > 0 ? lower : upper < 0 ? upper : 0);
    }
    delaySource = 'position';
  }
  if (nextIdx < 0 && delay == null) return null;
  return { nextIdx, atStop, delay, delaySource, day, base };
}

/** Arricchisce i bus con dati del GTFS statico e stime. */
export function enrichVehicles(vehicles, { gtfs, rtIndex, bearings, nowMs, maxAgeS }) {
  const out = [];
  for (const v of vehicles) {
    const ts = isoMs(v.timestamp);
    const ageSeconds = Number.isFinite(ts) ? Math.max(0, Math.round((nowMs - ts) / 1000)) : null;
    // Bus "fantasma": posizione non aggiornata da troppo tempo.
    if (maxAgeS && ageSeconds != null && ageSeconds > maxAgeS) continue;

    const trip = gtfs?.trips.get(v.tripId) ?? null;
    // Il realtime a volte usa route_id diversi dallo statico (es. "CPJ" vs "PJ"): vince trips.txt.
    const routeId = trip?.routeId ?? v.routeId;
    const route = gtfs?.routes.get(routeId) ?? null;
    const prog = trip ? tripProgress(gtfs, trip, rtIndex.get(v.tripId), nowMs) : null;

    let nextStop = null;
    if (prog && prog.nextIdx >= 0) {
      // Se è fermo alla fermata, la "prossima" è quella dopo.
      const i = prog.atStop ? prog.nextIdx + 1 : prog.nextIdx;
      if (i < trip.stopTimes.stopIds.length) nextStop = gtfs.stops.get(trip.stopTimes.stopIds[i]) ?? null;
    }
    if (!nextStop && v.stopId && gtfs) nextStop = gtfs.stops.get(v.stopId) ?? null;

    let bearing = v.bearing ?? bearings?.get(v.id) ?? null;
    if (bearing == null && nextStop) bearing = bearingDeg(v.lat, v.lon, nextStop.lat, nextStop.lon);

    out.push({
      ...v,
      routeId,
      routeShortName: route?.shortName ?? routeId ?? null,
      routeLongName: route?.longName ?? null,
      routeColor: route?.color ?? null,
      routeTextColor: route?.textColor ?? null,
      headsign: trip?.headsign ?? null,
      delaySeconds: prog?.delay ?? null,
      nextStopId: nextStop?.id ?? null,
      nextStopName: nextStop?.name ?? null,
      bearing,
      ageSeconds,
    });
  }
  return out;
}

/**
 * Prossimi passaggi a una fermata: orario programmato + correzione realtime.
 * - corse con bus live: ritardo propagato alle fermate successive, scartate se il bus è già passato
 * - corse senza dati live: orario programmato (realtime=false)
 */
export function stopArrivals(gtfs, stopId, { rtIndex, nowMs, minutes = 90, limit = 20, pastGraceS = 60, includeTerminus = false }) {
  const entries = gtfs.stopTrips.get(stopId);
  if (!entries) return [];
  const tz = gtfs.timezone;
  const today = localYmd(nowMs, tz);
  const from = nowMs - pastGraceS * 1000;
  const to = nowMs + minutes * 60_000;
  const progressCache = new Map();
  const out = [];

  for (const day of [addDays(today, -1), today]) {
    const services = gtfs.activeServices(day);
    if (!services.size) continue;
    const base = serviceDayBase(day, tz);
    // Margine per i ritardi: consideriamo anche corse programmate fino a 60 minuti fa.
    const schedFrom = from - 60 * 60_000;
    for (const { trip, idx } of entries) {
      if (!services.has(trip.serviceId)) continue;
      const st = trip.stopTimes;
      const sched = base + st.arr[idx] * 1000;
      if (sched < schedFrom || sched > to) continue;
      const isTerminus = idx === st.stopIds.length - 1 || st.noPickup[idx] === 1;
      // Al capolinea di arrivo non si sale: di default non lo mostriamo.
      if (isTerminus && !includeTerminus) continue;

      const rt = rtIndex.get(trip.id);
      let prog = null;
      if (rt) {
        if (!progressCache.has(trip.id)) progressCache.set(trip.id, tripProgress(gtfs, trip, rt, nowMs));
        prog = progressCache.get(trip.id);
        // Il realtime si riferisce a un altro giorno di servizio (stesso trip_id): ignoriamolo qui.
        if (prog && prog.day !== day) prog = null;
      }

      let est = sched;
      let realtime = false;
      let stopsAway = null;
      if (prog) {
        if (prog.nextIdx >= 0) {
          if (idx < prog.nextIdx) continue; // già passato
          stopsAway = idx - prog.nextIdx;
        }
        if (prog.delay != null) est = sched + prog.delay * 1000;
        realtime = true;
        // Bus in ritardo che non è ancora arrivato: non può essere "nel passato".
        // Vale anche per il bus fermo proprio a questa fermata: "in arrivo / ora".
        if (est < nowMs) est = nowMs;
      } else if (sched < from) {
        continue;
      }
      if (est < from || est > to) continue;

      const route = gtfs.routes.get(trip.routeId);
      out.push({
        routeId: trip.routeId,
        routeShortName: route?.shortName ?? trip.routeId,
        routeLongName: route?.longName ?? null,
        routeColor: route?.color ?? null,
        routeTextColor: route?.textColor ?? null,
        tripId: trip.id,
        headsign: trip.headsign,
        scheduledTime: new Date(sched).toISOString(),
        estimatedTime: new Date(est).toISOString(),
        delaySeconds: prog?.delay ?? null,
        realtime,
        vehicleId: rt?.vehicle && prog ? rt.vehicle.id : null,
        stopsAway,
        minutes: Math.max(0, Math.round((est - nowMs) / 60_000)),
        terminus: isTerminus,
      });
    }
  }
  out.sort((a, b) => Date.parse(a.estimatedTime) - Date.parse(b.estimatedTime));
  return out.slice(0, limit);
}
