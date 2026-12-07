import { useEffect, useState } from 'react';
import { getAllStops, getRoutes } from './api.js';

/** Tutte le fermate (cache in memoria). */
export function useStops() {
  const [state, setState] = useState({ stops: null, error: null });
  useEffect(() => {
    let alive = true;
    getAllStops()
      .then((stops) => alive && setState({ stops, error: null }))
      .catch((error) => alive && setState({ stops: null, error }));
    return () => { alive = false; };
  }, []);
  return state;
}

/** Linee indicizzate per id. */
export function useRoutes() {
  const [routes, setRoutes] = useState({ list: [], byId: {} });
  useEffect(() => {
    let alive = true;
    getRoutes()
      .then((list) => alive && setRoutes({ list, byId: Object.fromEntries(list.map((r) => [r.id, r])) }))
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  return routes;
}

/** Forza un nuovo render ogni `ms` (per i "tra x min"). */
export function useNow(ms = 15000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}
