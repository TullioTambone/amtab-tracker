import RouteBadge from './RouteBadge.jsx';
import Wait from './Wait.jsx';
import { stopsAwayText } from './ArrivalGroups.jsx';
import { formatClock, formatDelay } from '../lib/time.js';

/** Passaggi di una fermata in ordine di arrivo (già normalizzati con normalizeArrivals). */
export default function ArrivalTimeline({ arrivals, onRoute }) {
  return (
    <>
      <ul className="card timeline">
        {arrivals.map((a, i) => (
          <li key={`${a.tripId}-${i}`}>
            <span className="tl-time">{formatClock(a.when)}</span>
            <RouteBadge label={a.routeShortName || a.routeId} color={a.routeColor} textColor={a.routeTextColor} size="sm" onClick={onRoute ? () => onRoute(a.routeId) : undefined} />
            <span className="tl-dest">
              {a.headsign ? `→ ${a.headsign}` : `Linea ${a.routeShortName || a.routeId}`}
              {a.realtime && a.delaySeconds != null && <small className={a.delaySeconds > 90 ? 'late' : 'ontime'}> {formatDelay(a.delaySeconds)}</small>}
              {a.realtime && a.stopsAway != null && <small className="muted"> · {stopsAwayText(a.stopsAway)}</small>}
            </span>
            <Wait arrival={a} />
          </li>
        ))}
      </ul>
      <p className="legend">
        <span className="live-dot" /> posizione del bus in tempo reale · gli altri orari sono quelli programmati
      </p>
    </>
  );
}
