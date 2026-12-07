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

async function get(path, { signal } = {}) {
  const res = await fetch(`${BASE}${path}`, { signal, headers: { Accept: 'application/json' } });
  if (!res.ok) throw new ApiError(res.status, path);
  return res.json();
}

const enc = encodeURIComponent;

export const getVehicles = (opts) => get('/vehicles', opts);
export const getStop = (id, opts) => get(`/stops/${enc(id)}`, opts);
export const getArrivals = (id, opts = {}) => get(`/stops/${enc(id)}/arrivals${opts.limit ? `?limit=${opts.limit}` : ''}`, opts);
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
