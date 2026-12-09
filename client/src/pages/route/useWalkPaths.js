import { useEffect, useMemo, useState } from 'react';
import { getWalk } from '../../lib/api.js';

const cache = new Map(); // "lat,lon;lat,lon" -> Promise<path|null>
const key = (l) => `${l.from.lat},${l.from.lon};${l.to.lat},${l.to.lon}`;

/**
 * Itinerario con i tratti a piedi lungo le strade (leg.path). Finché il tracciato non arriva,
 * o se il servizio non risponde, i tratti restano in linea retta.
 */
export function useWalkPaths(itinerary) {
  const [paths, setPaths] = useState({});
  useEffect(() => {
    if (!itinerary) return undefined;
    let alive = true;
    for (const l of itinerary.legs) {
      if (l.mode !== 'walk') continue;
      const k = key(l);
      if (!cache.has(k)) {
        const p = getWalk(l.from, l.to).then((r) => r.path).catch(() => null);
        cache.set(k, p);
        p.then((path) => { if (!path) cache.delete(k); }); // riprova la prossima volta
      }
      cache.get(k).then((path) => alive && path && setPaths((m) => ({ ...m, [k]: path })));
    }
    return () => { alive = false; };
  }, [itinerary]);
  return useMemo(
    () => itinerary && { ...itinerary, legs: itinerary.legs.map((l) => (l.mode === 'walk' && paths[key(l)] ? { ...l, path: paths[key(l)] } : l)) },
    [itinerary, paths],
  );
}
