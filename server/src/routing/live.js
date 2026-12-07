// Stato live di una tappa in bus di un itinerario: dov'è il bus, quante fermate mancano
// alla salita, ritardo e orari stimati di salita e discesa.
import { tripProgress } from '../realtime.js';

/**
 * @param {object} ctx  { gtfs, rtIndex, nowMs }
 * @returns {object|null} null se la corsa non esiste nel GTFS
 */
export function legLive(ctx, tripId, boardStopId, alightStopId) {
  const { gtfs, rtIndex, nowMs } = ctx;
  const trip = gtfs?.trips.get(tripId);
  if (!trip) return null;
  const ids = trip.stopTimes.stopIds;
  const boardIdx = ids.indexOf(boardStopId);
  const alightIdx = ids.indexOf(alightStopId, Math.max(0, boardIdx + 1));
  const rt = rtIndex?.get(tripId) ?? null;
  const prog = rt ? tripProgress(gtfs, trip, rt, nowMs) : null;

  const out = {
    tripId,
    status: 'scheduled', // nessun dato live: vale l'orario programmato
    delaySeconds: prog?.delay ?? null,
    delaySource: prog?.delaySource ?? null,
    vehicle: null,
    stopsAway: null, // fermate che il bus deve ancora fare prima della salita
    stopsToAlight: null, // fermate che mancano alla discesa (quando il bus ha passato la salita)
    nextStopName: null,
    boardTime: null,
    alightTime: null,
  };
  if (!prog) return out;

  const v = rt.vehicle;
  if (v && Number.isFinite(v.lat) && Number.isFinite(v.lon)) {
    out.vehicle = { id: v.id, label: v.label ?? v.id, lat: v.lat, lon: v.lon, timestamp: v.timestamp ?? null };
  }
  const delayMs = (prog.delay ?? 0) * 1000;
  if (boardIdx >= 0) out.boardTime = new Date(prog.base + trip.stopTimes.dep[boardIdx] * 1000 + delayMs).toISOString();
  if (alightIdx >= 0) out.alightTime = new Date(prog.base + trip.stopTimes.arr[alightIdx] * 1000 + delayMs).toISOString();

  const n = prog.nextIdx;
  if (n >= 0) {
    out.nextStopName = gtfs.stops.get(ids[n])?.name ?? null;
    if (boardIdx >= 0 && n <= boardIdx) {
      out.status = 'approaching';
      out.stopsAway = boardIdx - n; // 0 = la prossima fermata è quella di salita
    } else if (alightIdx >= 0 && n <= alightIdx) {
      out.status = 'riding';
      out.stopsToAlight = alightIdx - n;
    } else {
      out.status = 'passed';
    }
  } else if (out.vehicle || out.delaySeconds != null) {
    out.status = 'live';
  }
  return out;
}
