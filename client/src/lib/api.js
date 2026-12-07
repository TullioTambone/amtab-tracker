// Client per le API del backend Node.js (stessa origine, prefisso /api).
// IPOTESI sul contratto: vedi README del client.

const BASE = import.meta.env?.VITE_API_BASE ?? '/api';

async function get(path, { signal } = {}) {
  const res = await fetch(`${BASE}${path}`, { signal, headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Errore ${res.status} su ${path}`);
  return res.json();
}

export const getVehicles = (opts) => get('/vehicles', opts);
export const getRoutes = (opts) => get('/routes', opts);
export const getStop = (id, opts) => get(`/stops/${encodeURIComponent(id)}`, opts);
export const getArrivals = (id, opts) => get(`/stops/${encodeURIComponent(id)}/arrivals`, opts);

// Tutte le fermate vengono scaricate una volta e tenute in memoria:
// la ricerca e l'ordinamento per distanza avvengono nel browser.
let stopsPromise = null;
export function getAllStops() {
  if (!stopsPromise) {
    stopsPromise = get('/stops').catch((e) => {
      stopsPromise = null;
      throw e;
    });
  }
  return stopsPromise;
}
