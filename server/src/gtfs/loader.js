// Caricamento del GTFS statico (zip o cartella) in strutture in memoria indicizzate.
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';
import { parseCsv } from './csv.js';
import { parseGtfsTime } from './time.js';
import { compareRouteNames, normalizeText, prettyName, tokens } from './text.js';

const FILES = ['agency', 'stops', 'routes', 'trips', 'stop_times', 'calendar', 'calendar_dates', 'shapes', 'feed_info'];

// I file grandi restano testo e vengono letti riga per riga con parseCsv(text, onRow).
const STREAMED = new Set(['stop_times', 'shapes']);

async function readTables(source) {
  const info = await stat(source);
  const tables = {};
  const put = (name, text) => { tables[name] = STREAMED.has(name) ? { text } : parseCsv(text); };
  if (info.isDirectory()) {
    const names = new Set(await readdir(source));
    for (const f of FILES) {
      if (names.has(`${f}.txt`)) put(f, await readFile(path.join(source, `${f}.txt`), 'utf8'));
    }
  } else {
    const wanted = new Set(FILES.map((f) => `${f}.txt`));
    const entries = unzipSync(new Uint8Array(await readFile(source)), {
      // Alcuni zip mettono i file in una sottocartella: confrontiamo solo il nome base.
      filter: (file) => wanted.has(file.name.split('/').pop()),
    });
    for (const [name, data] of Object.entries(entries)) {
      put(name.split('/').pop().replace(/\.txt$/, ''), strFromU8(data));
      delete entries[name];
    }
  }
  for (const f of ['stops', 'routes', 'trips', 'stop_times']) {
    if (!tables[f]) throw new Error(`GTFS non valido: manca ${f}.txt`);
  }
  return tables;
}

const color = (c) => (/^[0-9a-f]{6}$/i.test(c ?? '') ? `#${c.toUpperCase()}` : null);
const ymdValid = (s) => /^\d{8}$/.test(s ?? '');

export class GtfsData {
  constructor() {
    this.timezone = 'Europe/Rome';
    this.stops = new Map();
    this.routes = new Map();
    this.trips = new Map();
    this.stopTrips = new Map(); // stopId -> [{ trip, idx }] ordinati per orario
    this.serviceDates = new Map(); // YYYYMMDD -> Set(serviceId)
    this.shapes = new Map(); // shapeId -> [[lat, lon], ...]
    this.routeInfo = new Map(); // routeId -> { stopIds: [], shapeIds: [] }
    this.validFrom = null;
    this.validTo = null;
    this.loadedAt = new Date().toISOString();
    this.version = null;
  }

  /** Fermate della corsa con orari, nell'ordine di percorrenza. */
  tripStopIndex(trip, stopSequence) {
    const seq = trip.stopTimes.seq;
    for (let i = 0; i < seq.length; i++) if (seq[i] === stopSequence) return i;
    return -1;
  }

  activeServices(ymd) {
    return this.serviceDates.get(ymd) ?? EMPTY;
  }

  /**
   * Formato concordato con il modulo di calcolo percorso. Memoizzato: stessa istanza finché
   * non arriva una nuova versione del GTFS (il chiamante può confrontare per riferimento).
   * shapes: Map(shapeId -> [[lat, lon], ...]).
   */
  toRoutingInput() {
    if (!this._routingInput) this._routingInput = this.#buildRoutingInput();
    return this._routingInput;
  }

  #buildRoutingInput() {
    const stops = [...this.stops.values()].map((s) => ({ stopId: s.id, name: s.name, lat: s.lat, lon: s.lon }));
    const routes = [...this.routes.values()].map((r) => ({ routeId: r.id, shortName: r.shortName, longName: r.longName, color: r.color }));
    const trips = [];
    const stopTimes = [];
    for (const t of this.trips.values()) {
      trips.push({ tripId: t.id, routeId: t.routeId, serviceId: t.serviceId, headsign: t.headsign, directionId: t.directionId, shapeId: t.shapeId });
      const st = t.stopTimes;
      for (let i = 0; i < st.stopIds.length; i++) {
        stopTimes.push({ tripId: t.id, stopId: st.stopIds[i], seq: st.seq[i], arr: st.arr[i], dep: st.dep[i] });
      }
    }
    return { stops, trips, routes, stopTimes, serviceDates: this.serviceDates, shapes: this.shapes };
  }
}

const EMPTY = new Set();

export async function loadGtfs(source, { version = null } = {}) {
  const t = await readTables(source);
  const g = new GtfsData();
  g.version = version;
  const tz = t.agency?.find((a) => a.agency_timezone)?.agency_timezone;
  if (tz) g.timezone = tz;

  for (const r of t.stops) {
    if (!r.stop_id) continue;
    const lat = Number.parseFloat(r.stop_lat);
    const lon = Number.parseFloat(r.stop_lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    // location_type 1 = stazione "contenitore": non ha passaggi propri.
    if (r.location_type && r.location_type !== '0') continue;
    const name = prettyName(r.stop_name) || r.stop_id;
    g.stops.set(r.stop_id, {
      id: r.stop_id,
      code: r.stop_code || null,
      name,
      lat,
      lon,
      routeIds: [],
      _compact: normalizeText(name).replaceAll(' ', ''),
      _tokens: [...new Set(tokens(`${name} ${r.stop_desc ?? ''} ${r.stop_code ?? ''}`))],
    });
  }

  for (const r of t.routes) {
    if (!r.route_id) continue;
    g.routes.set(r.route_id, {
      id: r.route_id,
      shortName: r.route_short_name || r.route_id,
      longName: prettyName(r.route_long_name) || null,
      color: color(r.route_color),
      textColor: color(r.route_text_color),
      type: r.route_type ? Number(r.route_type) : null,
    });
  }

  for (const r of t.trips) {
    if (!r.trip_id || !g.routes.has(r.route_id)) continue;
    g.trips.set(r.trip_id, {
      id: r.trip_id,
      routeId: r.route_id,
      serviceId: r.service_id,
      headsign: prettyName(r.trip_headsign) || null,
      directionId: r.direction_id === '' || r.direction_id === undefined ? null : Number(r.direction_id),
      shapeId: r.shape_id || null,
      stopTimes: null,
    });
  }

  // stop_times: raggruppati per corsa e ordinati per stop_sequence.
  const byTrip = new Map();
  parseCsv(t.stop_times.text, (r) => {
    const trip = g.trips.get(r.trip_id);
    const stop = g.stops.get(r.stop_id);
    if (!trip || !stop) return;
    let arr = parseGtfsTime(r.arrival_time);
    let dep = parseGtfsTime(r.departure_time);
    if (Number.isNaN(arr)) arr = dep;
    if (Number.isNaN(dep)) dep = arr;
    let list = byTrip.get(trip);
    if (!list) byTrip.set(trip, (list = []));
    // stop.id: riuso la stringa della Map per non duplicare memoria
    list.push({ stopId: stop.id, seq: Number(r.stop_sequence), arr, dep, noPickup: r.pickup_type === '1' ? 1 : 0 });
  });
  t.stop_times = null;
  for (const [trip, list] of byTrip) {
    list.sort((a, b) => a.seq - b.seq);
    // Orari mancanti (fermate non "timepoint"): interpolazione lineare tra quelle note.
    interpolate(list);
    trip.stopTimes = {
      stopIds: list.map((x) => x.stopId),
      seq: Int32Array.from(list, (x) => x.seq),
      arr: Int32Array.from(list, (x) => x.arr),
      dep: Int32Array.from(list, (x) => x.dep),
      // 1 = non si può salire (es. capolinea di arrivo)
      noPickup: Uint8Array.from(list, (x) => x.noPickup),
    };
    list.forEach((x, idx) => {
      let a = g.stopTrips.get(x.stopId);
      if (!a) g.stopTrips.set(x.stopId, (a = []));
      a.push({ trip, idx });
    });
  }
  for (const [id, trip] of g.trips) if (!trip.stopTimes) g.trips.delete(id);
  for (const list of g.stopTrips.values()) list.sort((a, b) => a.trip.stopTimes.arr[a.idx] - b.trip.stopTimes.arr[b.idx]);

  // Calendario: calendar.txt (spesso vuoto per AMTAB) + eccezioni di calendar_dates.txt.
  const addDate = (ymd, sid) => {
    let s = g.serviceDates.get(ymd);
    if (!s) g.serviceDates.set(ymd, (s = new Set()));
    s.add(sid);
  };
  const DOW = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  for (const c of t.calendar ?? []) {
    if (!ymdValid(c.start_date) || !ymdValid(c.end_date)) continue;
    const start = Date.UTC(+c.start_date.slice(0, 4), +c.start_date.slice(4, 6) - 1, +c.start_date.slice(6, 8));
    const end = Date.UTC(+c.end_date.slice(0, 4), +c.end_date.slice(4, 6) - 1, +c.end_date.slice(6, 8));
    for (let d = start; d <= end; d += 86_400_000) {
      const dt = new Date(d);
      if (c[DOW[dt.getUTCDay()]] === '1') addDate(dt.toISOString().slice(0, 10).replaceAll('-', ''), c.service_id);
    }
  }
  for (const c of t.calendar_dates ?? []) {
    if (!ymdValid(c.date)) continue;
    if (c.exception_type === '1') addDate(c.date, c.service_id);
    else if (c.exception_type === '2') g.serviceDates.get(c.date)?.delete(c.service_id);
  }
  const dates = [...g.serviceDates.keys()].filter((d) => g.serviceDates.get(d).size).sort();
  g.validFrom = t.feed_info?.[0]?.feed_start_date || dates[0] || null;
  g.validTo = t.feed_info?.[0]?.feed_end_date || dates.at(-1) || null;

  // Shapes (opzionali), con coordinate arrotondate a ~1 m.
  const shapePts = new Map();
  parseCsv(t.shapes?.text ?? '', (r) => {
    const lat = Number.parseFloat(r.shape_pt_lat);
    const lon = Number.parseFloat(r.shape_pt_lon);
    if (!r.shape_id || !Number.isFinite(lat) || !Number.isFinite(lon)) return;
    let a = shapePts.get(r.shape_id);
    if (!a) shapePts.set(r.shape_id, (a = []));
    a.push([Number(r.shape_pt_sequence), Math.round(lat * 1e5) / 1e5, Math.round(lon * 1e5) / 1e5]);
  });
  t.shapes = null;
  for (const [id, pts] of shapePts) g.shapes.set(id, pts.sort((a, b) => a[0] - b[0]).map((p) => [p[1], p[2]]));

  // Per linea: fermate servite e percorsi. Per ogni direzione si prende la corsa con più fermate.
  const longest = new Map(); // routeId|dir -> trip
  const routeStops = new Map(); // routeId -> Set(stopId)
  const routeShapes = new Map();
  for (const trip of g.trips.values()) {
    const key = `${trip.routeId}|${trip.directionId ?? 0}`;
    const cur = longest.get(key);
    if (!cur || trip.stopTimes.stopIds.length > cur.stopTimes.stopIds.length) longest.set(key, trip);
    let rs = routeStops.get(trip.routeId);
    if (!rs) routeStops.set(trip.routeId, (rs = new Set()));
    for (const s of trip.stopTimes.stopIds) rs.add(s);
    if (trip.shapeId && g.shapes.has(trip.shapeId)) {
      let sh = routeShapes.get(trip.routeId);
      if (!sh) routeShapes.set(trip.routeId, (sh = new Set()));
      sh.add(trip.shapeId);
    }
  }
  for (const [routeId, set] of routeStops) {
    for (const s of set) g.stops.get(s).routeIds.push(routeId);
    const dirs = [...longest.entries()].filter(([k]) => k.startsWith(`${routeId}|`)).sort(([a], [b]) => a.localeCompare(b));
    const ordered = [];
    const seen = new Set();
    for (const [, trip] of dirs) for (const s of trip.stopTimes.stopIds) if (!seen.has(s)) { seen.add(s); ordered.push(s); }
    for (const s of set) if (!seen.has(s)) ordered.push(s);
    g.routeInfo.set(routeId, {
      stopIds: ordered,
      // Se mancano gli shape, si disegna la linea unendo le fermate della corsa più lunga per direzione.
      shapeIds: [...(routeShapes.get(routeId) ?? [])],
      fallbackShapes: dirs.map(([, trip]) => trip.stopTimes.stopIds.map((s) => [g.stops.get(s).lat, g.stops.get(s).lon])),
    });
  }
  for (const s of g.stops.values()) s.routeIds.sort((a, b) => compareRouteNames(g.routes.get(a).shortName, g.routes.get(b).shortName));

  return g;
}

function interpolate(list) {
  let lastKnown = -1;
  for (let i = 0; i < list.length; i++) {
    if (Number.isNaN(list[i].arr)) continue;
    if (lastKnown >= 0 && i - lastKnown > 1) {
      const a = list[lastKnown].dep, b = list[i].arr, steps = i - lastKnown;
      for (let k = 1; k < steps; k++) {
        const v = Math.round(a + ((b - a) * k) / steps);
        list[lastKnown + k].arr = v;
        list[lastKnown + k].dep = v;
      }
    }
    lastKnown = i;
  }
  // Orari mancanti in testa o in coda: copiamo il più vicino noto.
  const first = list.findIndex((x) => !Number.isNaN(x.arr));
  for (let i = 0; i < first; i++) list[i].arr = list[i].dep = list[first].arr;
  for (let i = lastKnown + 1; i < list.length && lastKnown >= 0; i++) list[i].arr = list[i].dep = list[lastKnown].dep;
}
