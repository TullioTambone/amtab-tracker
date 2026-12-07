import RouteBadge from './RouteBadge.jsx';
import Wait from './Wait.jsx';
import { formatDelay } from '../lib/time.js';

/**
 * Elenco "linea → destinazione → prossimi passaggi".
 * `max` limita i gruppi mostrati (per le card compatte).
 */
export default function ArrivalGroups({ groups, max, compact = false, onRoute }) {
  const shown = max ? groups.slice(0, max) : groups;
  return (
    <ul className={`arrival-groups ${compact ? 'compact' : ''}`}>
      {shown.map((g) => {
        const delay = g.next.realtime ? formatDelay(g.next.delaySeconds) : '';
        return (
          <li key={g.key} className="arrival-group">
            <RouteBadge
              label={g.shortName}
              color={g.color}
              textColor={g.textColor}
              size={compact ? 'sm' : 'md'}
              onClick={onRoute ? () => onRoute(g.routeId) : undefined}
            />
            <div className="ag-text">
              <span className="ag-dest">{g.headsign ? `→ ${g.headsign}` : `Linea ${g.shortName}`}</span>
              {!compact && (
                <span className="ag-sub">
                  {g.next.realtime ? (
                    <>
                      <span className={g.next.delaySeconds > 90 ? 'late' : 'ontime'}>{delay}</span>
                      {g.next.stopsAway != null && ` · ${stopsAwayText(g.next.stopsAway)}`}
                    </>
                  ) : (
                    'da orario'
                  )}
                  {g.times.length > 1 && (
                    <>
                      {' · poi '}
                      {g.times.slice(1).map((t, i) => (
                        <span key={i}>
                          {i > 0 && ', '}
                          <Wait arrival={t} compact />
                        </span>
                      ))}
                    </>
                  )}
                </span>
              )}
            </div>
            <Wait arrival={g.next} />
          </li>
        );
      })}
    </ul>
  );
}

export function stopsAwayText(n) {
  if (n <= 0) return 'in fermata';
  return n === 1 ? 'a 1 fermata' : `a ${n} fermate`;
}
