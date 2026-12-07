import { useMemo, useRef } from 'react';
import { getVehicles } from './api.js';
import { usePolling } from './usePolling.js';
import { bearing, haversineDistance } from './geo.js';
import { REFRESH } from '../config.js';

/**
 * Posizioni dei bus aggiornate periodicamente. Se il backend non fornisce la
 * direzione, la calcola dallo spostamento rispetto alla posizione precedente.
 */
export function useLiveVehicles() {
  const poll = usePolling(getVehicles, REFRESH.vehicles);
  const prev = useRef(new Map());

  const vehicles = useMemo(() => {
    const list = Array.isArray(poll.data) ? poll.data : [];
    const out = [];
    for (const v of list) {
      if (!Number.isFinite(v.lat) || !Number.isFinite(v.lon)) continue;
      const p = prev.current.get(v.id);
      let dir = Number.isFinite(v.bearing) ? v.bearing : p?.dir ?? null;
      if (!Number.isFinite(v.bearing) && p && haversineDistance(p.lat, p.lon, v.lat, v.lon) > 8) {
        dir = bearing(p.lat, p.lon, v.lat, v.lon);
      }
      out.push({ ...v, dir });
    }
    prev.current = new Map(out.map((v) => [v.id, { lat: v.lat, lon: v.lon, dir: v.dir }]));
    return out;
  }, [poll.data]);

  return { ...poll, vehicles };
}
