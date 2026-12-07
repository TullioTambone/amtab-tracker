// Conversione dei feed AMTAB (GTFS-RT in JSON, chiavi PascalCase) in oggetti camelCase per il frontend.
// Struttura AMTAB: { Header: { GtfsRealtimeVersion, incrementality, Timestamp }, Entities: [...] }

const toIso = (unixSeconds) =>
  Number.isFinite(unixSeconds) && unixSeconds > 0 ? new Date(unixSeconds * 1000).toISOString() : null;

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v) => (v === null || v === undefined || v === '' ? null : String(v));

function entities(feed) {
  if (!feed || typeof feed !== 'object') throw new Error('Feed non valido: atteso un oggetto JSON');
  const list = feed.Entities ?? feed.Entity ?? feed.entity;
  if (!Array.isArray(list)) throw new Error('Feed non valido: manca Entities[]');
  return list;
}

export function feedTimestamp(feed) {
  return num(feed?.Header?.Timestamp);
}

export function normalizeVehicles(feed) {
  const out = [];
  for (const e of entities(feed)) {
    const v = e?.Vehicle;
    if (!v || e.IsDeleted) continue;
    const pos = v.Position;
    const lat = num(pos?.Latitude);
    const lon = num(pos?.Longitude);
    if (lat === null || lon === null) continue;
    out.push({
      id: str(v.Vehicle?.Id) ?? str(e.Id),
      label: str(v.Vehicle?.Label) ?? str(v.Vehicle?.Id) ?? str(e.Id),
      routeId: str(v.Trip?.RouteId),
      tripId: str(v.Trip?.TripId),
      startDate: str(v.Trip?.StartDate),
      lat,
      lon,
      // AMTAB oggi non invia Bearing: resta null finché non compare nel feed.
      bearing: num(pos?.Bearing),
      // IPOTESI: velocità in km/h (valori osservati 0-61; in m/s sarebbero irrealistici per un bus urbano).
      speed: num(pos?.Speed),
      currentStopSequence: num(v.CurrentStopSequence),
      stopId: str(v.StopId),
      // GTFS-RT VehicleStopStatus: 0 INCOMING_AT, 1 STOPPED_AT, 2 IN_TRANSIT_TO
      currentStatus: num(v.CurrentStatus),
      timestamp: toIso(num(v.Timestamp)),
    });
  }
  return out;
}

const stopEvent = (ev) =>
  ev ? { delay: num(ev.Delay), time: toIso(num(ev.Time)) } : null;

export function normalizeTripUpdates(feed) {
  const out = [];
  for (const e of entities(feed)) {
    const tu = e?.TripUpdate;
    if (!tu || e.IsDeleted) continue;
    out.push({
      id: str(e.Id),
      tripId: str(tu.Trip?.TripId),
      routeId: str(tu.Trip?.RouteId),
      vehicleId: str(tu.Vehicle?.Id),
      // Ritardo complessivo della corsa in secondi (GTFS-RT TripUpdate.delay)
      delay: num(tu.Delay),
      timestamp: toIso(num(tu.Timestamp)),
      stopTimeUpdates: (Array.isArray(tu.StopTimeUpdates) ? tu.StopTimeUpdates : []).map((s) => ({
        stopSequence: num(s?.StopSequence),
        stopId: str(s?.StopId),
        arrival: stopEvent(s?.Arrival),
        departure: stopEvent(s?.Departure),
        // 0 SCHEDULED, 1 SKIPPED, 2 NO_DATA
        scheduleRelationship: num(s?.schedule_relationship ?? s?.ScheduleRelationship),
      })),
    });
  }
  return out;
}
