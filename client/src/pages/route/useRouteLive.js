import { useCallback, useMemo } from 'react';
import { getRouteLive } from '../../lib/api.js';
import { usePolling } from '../../lib/usePolling.js';
import { liveLegsParam } from '../../lib/route.js';

const LIVE_REFRESH_MS = 15000;

/**
 * Stato live delle tappe in bus dell'itinerario: Map tripId -> stato
 * (status, stopsAway, stopsToAlight, vehicle, delaySeconds, boardTime, alightTime).
 */
export function useRouteLive(itinerary, { enabled = true } = {}) {
  const legs = liveLegsParam(itinerary);
  const fetcher = useCallback((o) => getRouteLive(legs, o), [legs]);
  const poll = usePolling(enabled && legs ? fetcher : null, LIVE_REFRESH_MS, [fetcher]);
  const byTrip = useMemo(() => {
    const m = new Map();
    if (Array.isArray(poll.data)) for (const l of poll.data) m.set(l.tripId, l);
    // finché non arriva la prima risposta, usa lo stato incluso nel calcolo del percorso
    if (!m.size) for (const l of itinerary?.legs ?? []) if (l.mode === 'bus' && l.realtime) m.set(l.tripId, l.realtime);
    return m;
  }, [poll.data, itinerary]);
  return { byTrip, lastUpdate: poll.lastUpdate, error: poll.error };
}
