// Costruisce gli indici per RAPTOR a partire dal GTFS statico normalizzato.
// Input (prodotto dal loader GTFS del backend, GtfsData.toRoutingInput()):
//   { stops:[{stopId,name,lat,lon}], trips:[{tripId,routeId,serviceId,headsign}],
//     routes:[{routeId,shortName,longName,color}], stopTimes:[{tripId,stopId,seq,arr,dep}],
//     serviceDates: Map('YYYYMMDD' -> Set(serviceId)) }
// Orari in secondi dalla mezzanotte del giorno di servizio (possono superare 86400).

import { SpatialGrid, haversine } from './geo.js';

export const WALK = {
  speedMps: 1.2, // ~4,3 km/h
  detour: 1.3, // le strade non sono in linea d'aria
  transferRadiusM: 400,
};

export const walkSecs = (distM) => Math.round((distM * WALK.detour) / WALK.speedMps);

export class Timetable {
  constructor(input) {
    const { stops, trips, routes, stopTimes, serviceDates } = input;
    this.stops = stops.filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lon));
    this.stopIdx = new Map(this.stops.map((s, i) => [s.stopId, i]));
    this.routes = new Map(routes.map((r) => [r.routeId, r]));
    this.trips = trips;
    this.shapes = input.shapes instanceof Map ? input.shapes : null;
    this.tripIdx = new Map(trips.map((t, i) => [t.tripId, i]));
    this.serviceDates = serviceDates instanceof Map ? serviceDates : new Map(Object.entries(serviceDates ?? {}).map(([k, v]) => [k, new Set(v)]));

    // Fermate di ogni corsa, ordinate per stop_sequence.
    const byTrip = new Map();
    for (const st of stopTimes) {
      const ti = this.tripIdx.get(st.tripId);
      const si = this.stopIdx.get(st.stopId);
      if (ti === undefined || si === undefined) continue;
      let l = byTrip.get(ti);
      if (!l) byTrip.set(ti, (l = []));
      l.push({ si, seq: +st.seq, arr: st.arr ?? st.dep, dep: st.dep ?? st.arr });
    }

    // Raggruppa le corse con la stessa sequenza di fermate in "pattern" (route RAPTOR).
    const patByKey = new Map();
    for (const [ti, l] of byTrip) {
      if (l.length < 2) continue;
      l.sort((a, b) => a.seq - b.seq);
      const key = `${trips[ti].routeId}|${l.map((x) => x.si).join(',')}`;
      let p = patByKey.get(key);
      if (!p) patByKey.set(key, (p = { routeId: trips[ti].routeId, stops: l.map((x) => x.si), rows: [] }));
      p.rows.push({ ti, l });
    }

    this.patterns = [];
    for (const p of patByKey.values()) {
      p.rows.sort((a, b) => a.l[0].dep - b.l[0].dep);
      const n = p.stops.length;
      const m = p.rows.length;
      const arr = new Int32Array(n * m);
      const dep = new Int32Array(n * m);
      p.rows.forEach((r, j) => r.l.forEach((x, i) => { arr[j * n + i] = x.arr; dep[j * n + i] = x.dep; }));
      this.patterns.push({
        routeId: p.routeId,
        stops: Int32Array.from(p.stops),
        trips: Int32Array.from(p.rows.map((r) => r.ti)),
        arr,
        dep,
      });
    }

    // Per ogni fermata: pattern che la servono e posizione nel pattern.
    this.stopPatterns = this.stops.map(() => []);
    this.patterns.forEach((p, pi) => p.stops.forEach((s, pos) => this.stopPatterns[s].push([pi, pos])));

    // Trasbordi a piedi tra fermate vicine.
    this.grid = new SpatialGrid(this.stops);
    this.transfers = this.stops.map((s, i) =>
      this.grid
        .near(s.lat, s.lon, WALK.transferRadiusM)
        .filter((x) => x.idx !== i)
        .map((x) => ({ to: x.idx, dist: Math.round(x.dist), dur: walkSecs(x.dist) })),
    );
  }

  /** Fermate raggiungibili a piedi da un punto. Allarga il raggio se non trova nulla. */
  nearbyStops(lat, lon, radiusM = 800, maxRadiusM = 2000) {
    let r = radiusM;
    let found = this.grid.near(lat, lon, r);
    while (found.length === 0 && r < maxRadiusM) {
      r = Math.min(maxRadiusM, r * 1.6);
      found = this.grid.near(lat, lon, r);
    }
    return found.slice(0, 40).map((x) => ({ stop: x.idx, dist: Math.round(x.dist), dur: walkSecs(x.dist) }));
  }

  /** Bitmap delle corse attive in una data di servizio. */
  activeTrips(date) {
    const services = this.serviceDates.get(date);
    const a = new Uint8Array(this.trips.length);
    if (!services) return a;
    this.trips.forEach((t, i) => { if (services.has(t.serviceId)) a[i] = 1; });
    return a;
  }

  get stats() {
    return { stops: this.stops.length, trips: this.trips.length, patterns: this.patterns.length, dates: this.serviceDates.size };
  }
}

export { haversine };
