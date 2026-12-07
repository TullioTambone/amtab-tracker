// API finta per sviluppare il frontend senza backend: `npm run mock` (porta 3000).
// Dati inventati, coordinate realistiche su Bari. Segue il contratto descritto nel README.
import http from 'node:http';

const PORT = Number(process.env.PORT) || 3000;

const routes = [
  { id: '1', shortName: '1', longName: 'Stazione Centrale - Poggiofranco', color: '1565C0', textColor: 'FFFFFF' },
  { id: '2/', shortName: '2/', longName: 'Piazza Moro - San Paolo', color: 'E30613', textColor: 'FFFFFF' },
  { id: '12', shortName: '12', longName: 'Stazione - Japigia', color: '2E7D32', textColor: 'FFFFFF' },
  { id: '33', shortName: '33', longName: 'Santo Spirito - Stazione', color: 'FFC107', textColor: '000000' },
];

const stops = [
  { id: '01378004', code: '01378004', name: 'Piazza Aldo Moro', lat: 41.1182, lon: 16.8697 },
  { id: '01384102', code: '01384102', name: 'Corso Cavour', lat: 41.1232, lon: 16.8737 },
  { id: '01387001', code: '01387001', name: 'Via Sparano', lat: 41.1210, lon: 16.8695 },
  { id: '01390010', code: '01390010', name: 'Policlinico', lat: 41.1124, lon: 16.8605 },
  { id: '01390020', code: '01390020', name: 'Città dei Ragazzi', lat: 41.1040, lon: 16.8800 },
  { id: '01390030', code: '01390030', name: 'Japigia - Via Caldarola', lat: 41.1050, lon: 16.8990 },
  { id: '01390040', code: '01390040', name: 'Lungomare Nazario Sauro', lat: 41.1225, lon: 16.8830 },
  { id: '01390050', code: '01390050', name: 'Teatro Petruzzelli', lat: 41.1230, lon: 16.8740 },
];

// Percorso finto per linea: un anello intorno a un centro diverso.
const shapeFor = (ri) => Array.from({ length: 41 }, (_, k) => {
  const a = (k / 40) * 2 * Math.PI;
  return [41.112 + 0.012 * (ri % 2 ? 1 : 0.7) * Math.sin(a) + ri * 0.002, 16.872 + 0.022 * Math.cos(a) - ri * 0.003];
});
const shapes = Object.fromEntries(routes.map((r, i) => [r.id, shapeFor(i)]));
const routeStops = Object.fromEntries(routes.map((r, i) => [r.id, stops.filter((_, k) => (k + i) % 2 === 0)]));
const stopRoutes = (id) => routes.filter((r) => routeStops[r.id].some((s) => s.id === id));

const t0 = Date.now();
function vehicles() {
  const s = (Date.now() - t0) / 1000;
  return Array.from({ length: 12 }, (_, i) => {
    const ri = i % routes.length;
    const r = routes[ri];
    const path = shapes[r.id];
    const pos = ((s / 240 + i / 12) % 1) * (path.length - 1);
    const k = Math.floor(pos), f = pos - k;
    const [a, b] = [path[k], path[k + 1]];
    return {
      id: String(4300 + i), label: String(4300 + i), routeId: r.id, routeShortName: r.shortName,
      routeColor: r.color, routeTextColor: r.textColor, tripId: String(7000 + i),
      headsign: r.longName.split(' - ')[1], delaySeconds: ((i * 53) % 400) - 60,
      nextStopId: stops[i % stops.length].id, nextStopName: stops[i % stops.length].name,
      lat: a[0] + (b[0] - a[0]) * f, lon: a[1] + (b[1] - a[1]) * f,
      bearing: null, speed: 15 + (i * 7) % 30,
      timestamp: new Date(Date.now() - (i === 11 ? 400000 : (i % 5) * 20000)).toISOString(),
    };
  });
}

function arrivals(stopId) {
  const seed = [...stopId].reduce((n, c) => n + c.charCodeAt(0), 0);
  return Array.from({ length: 8 }, (_, i) => {
    const r = routes[(seed + i) % routes.length];
    const sched = Date.now() + ((i * 7 + (seed % 5)) * 60 - 30) * 1000;
    const realtime = i < 4;
    const delay = realtime ? ((seed + i * 97) % 420) - 60 : null;
    return {
      routeId: r.id, routeShortName: r.shortName, routeLongName: r.longName, routeColor: r.color, routeTextColor: r.textColor,
      vehicleId: realtime ? String(4300 + i) : null,
      tripId: `T${i}`, headsign: r.longName.split(' - ')[1],
      scheduledTime: new Date(sched).toISOString(),
      estimatedTime: realtime ? new Date(sched + delay * 1000).toISOString() : null,
      delaySeconds: delay, realtime, stopsAway: realtime ? i + 1 : null,
    };
  });
}

const json = (res, code, body) => {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
  res.end(JSON.stringify(body));
};

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  let m;
  if (p === '/api/vehicles') return json(res, 200, vehicles());
  if (p === '/api/routes') return json(res, 200, routes);
  if (p === '/api/stops') {
    const q = (url.searchParams.get('q') || '').toLowerCase();
    const all = stops.map((s) => ({ ...s, routeIds: stopRoutes(s.id).map((r) => r.id) }));
    return json(res, 200, q ? all.filter((s) => s.name.toLowerCase().includes(q) || s.code.includes(q)) : all);
  }
  if ((m = p.match(/^\/api\/routes\/(.+)$/))) {
    const r = routes.find((x) => x.id === decodeURIComponent(m[1]));
    return r ? json(res, 200, { ...r, shapes: [shapes[r.id]], stops: routeStops[r.id] }) : json(res, 404, { error: 'Linea non trovata' });
  }
  if ((m = p.match(/^\/api\/stops\/([^/]+)\/arrivals$/))) return json(res, 200, arrivals(decodeURIComponent(m[1])));
  if ((m = p.match(/^\/api\/stops\/([^/]+)$/))) {
    const s = stops.find((x) => x.id === decodeURIComponent(m[1]));
    return s ? json(res, 200, { ...s, routes: stopRoutes(s.id) }) : json(res, 404, { error: 'Fermata non trovata' });
  }
  json(res, 404, { error: 'Not found' });
}).listen(PORT, () => console.log(`API finta su http://localhost:${PORT}/api`));
