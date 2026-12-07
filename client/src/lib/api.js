// Client per le API del backend Node.js (stessa origine, prefisso /api).
// Contratto: vedi client/README.md.

const BASE = import.meta.env?.VITE_API_BASE ?? '/api';

export class ApiError extends Error {
  constructor(status, path) {
    super(status === 503 ? 'Dati in caricamento, riprova tra poco' : `Errore ${status}`);
    this.status = status;
    this.path = path;
  }
}

async function get(path, { signal, live = false } = {}) {
  // I dati in tempo reale non devono mai arrivare da una cache del browser.
  const res = await fetch(`${BASE}${path}`, { signal, cache: live ? 'no-store' : 'default', headers: { Accept: 'application/json' } });
  if (!res.ok) throw new ApiError(res.status, path);
  return res.json();
}

const enc = encodeURIComponent;

export const getVehicles = (opts) => get('/vehicles', { ...opts, live: true });
export const getStop = (id, opts) => get(`/stops/${enc(id)}`, opts);
export const getArrivals = (id, opts = {}) => get(`/stops/${enc(id)}/arrivals${opts.limit ? `?limit=${opts.limit}` : ''}`, { ...opts, live: true });
export const getRoute = (id, opts) => get(`/routes/${enc(id)}`, opts);

// Dati che cambiano raramente: scaricati una volta e tenuti in memoria.
function once(path) {
  let p = null;
  return () => {
    if (!p) p = get(path).catch((e) => { p = null; throw e; });
    return p;
  };
}
export const getAllStops = once('/stops');
export const getRoutes = once('/routes');

// --- Calcolo percorso ---------------------------------------------------------

/** Luoghi e fermate che corrispondono al testo. `near` (opzionale) dà priorità ai risultati vicini. */
export function geocode(q, { near, signal } = {}) {
  const p = new URLSearchParams({ q });
  if (near) { p.set('lat', near.lat); p.set('lon', near.lon); }
  return get(`/geocode?${p}`, { signal });
}

/** Itinerari da `from` a `to` ({lat, lon, name?}); `time` ISO opzionale (default: adesso). */
export function planRoute(from, to, { time, signal } = {}) {
  const p = new URLSearchParams({ from: `${from.lat},${from.lon}`, to: `${to.lat},${to.lon}` });
  if (from.name) p.set('fromName', from.name);
  if (to.name) p.set('toName', to.name);
  if (time) p.set('time', time);
  return get(`/route?${p}`, { signal });
}

/** Stato live delle tappe in bus di un itinerario (`legs` da liveLegsParam). */
export const getRouteLive = (legs, opts) => get(`/route/live?legs=${encodeURIComponent(legs)}`, opts);
