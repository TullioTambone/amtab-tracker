import { Link } from 'react-router-dom';
import { useCallback } from 'react';
import Icon from './Icon.jsx';
import ArrivalGroups from './ArrivalGroups.jsx';
import { getArrivals } from '../lib/api.js';
import { usePolling } from '../lib/usePolling.js';
import { groupArrivals } from '../lib/arrivals.js';
import { formatDistance, walkingMinutes } from '../lib/geo.js';
import { REFRESH } from '../config.js';

/** Card di una fermata con (opzionalmente) i prossimi bus, aggiornati in automatico. */
export default function StopCard({ stop, withArrivals = true, maxGroups = 3, fav, onToggleFav, onShowOnMap }) {
  const fetcher = useCallback((o) => getArrivals(stop.id, { ...o, limit: 30 }), [stop.id]);
  const { data, error } = usePolling(withArrivals ? fetcher : null, REFRESH.arrivals, [fetcher, withArrivals]);
  const groups = data ? groupArrivals(data) : [];

  return (
    <article className="card stop-card">
      <div className="stop-card-head">
        <Link to={`/fermata/${encodeURIComponent(stop.id)}`} state={{ stop }} className="stop-card-link">
          <span className="stop-pin" aria-hidden><Icon name="stop" size={18} /></span>
          <span className="stop-card-title">
            <strong>{stop.name}</strong>
            <small>
              {stop.distance != null && (
                <>
                  <Icon name="walk" size={14} /> {walkingMinutes(stop.distance)} min · {formatDistance(stop.distance)}
                  {' · '}
                </>
              )}
              {stop.code || stop.id}
            </small>
          </span>
        </Link>
        {onShowOnMap && Number.isFinite(stop.lat) && (
          <button className="icon-btn small" onClick={() => onShowOnMap(stop)} aria-label="Mostra sulla mappa">
            <Icon name="map" size={18} />
          </button>
        )}
        {onToggleFav && (
          <button className={`icon-btn star ${fav ? 'on' : ''}`} onClick={() => onToggleFav(stop)} aria-label={fav ? 'Rimuovi dai preferiti' : 'Aggiungi ai preferiti'} aria-pressed={!!fav}>
            <Icon name="star" filled={fav} size={20} />
          </button>
        )}
      </div>
      {withArrivals && (
        <Link to={`/fermata/${encodeURIComponent(stop.id)}`} state={{ stop }} className="stop-card-body">
          {!data && !error && <div className="skeleton-lines"><span /><span /></div>}
          {error && !data && <p className="muted small">Passaggi non disponibili al momento</p>}
          {data && groups.length === 0 && <p className="muted small">Nessun bus nei prossimi 90 minuti</p>}
          {groups.length > 0 && <ArrivalGroups groups={groups} max={maxGroups} compact />}
          {groups.length > maxGroups && <p className="more">+{groups.length - maxGroups} altre linee <Icon name="chevron" size={14} /></p>}
        </Link>
      )}
    </article>
  );
}
