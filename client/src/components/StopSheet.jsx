import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import ArrivalGroups from './ArrivalGroups.jsx';
import { getArrivals } from '../lib/api.js';
import { usePolling } from '../lib/usePolling.js';
import { groupArrivals } from '../lib/arrivals.js';
import { useFavorites } from '../lib/storage.js';
import { REFRESH } from '../config.js';
import { nearestSponsor } from '../lib/sponsors.js';
import { SponsorRow } from './SponsorSheet.jsx';

/** Pannello in basso sulla mappa con i prossimi bus della fermata toccata. */
export default function StopSheet({ stop, onClose, onRoute, sponsors = [], onSponsor }) {
  const fetcher = useCallback((o) => getArrivals(stop.id, { ...o, limit: 30 }), [stop.id]);
  const { data, error } = usePolling(fetcher, REFRESH.arrivals, [fetcher]);
  const groups = data ? groupArrivals(data) : [];
  const { isFav, toggle } = useFavorites();
  const fav = isFav(stop.id);
  const near = onSponsor ? nearestSponsor(sponsors, stop.lat, stop.lon) : null;

  return (
    <div className="sheet" role="dialog" aria-label={`Fermata ${stop.name}`}>
      <div className="sheet-handle" />
      <div className="sheet-head">
        <div className="sheet-title">
          <strong>{stop.name}</strong>
          <small>Palina {stop.code || stop.id}</small>
        </div>
        <button className={`icon-btn star ${fav ? 'on' : ''}`} onClick={() => toggle(stop)} aria-label={fav ? 'Rimuovi dai preferiti' : 'Aggiungi ai preferiti'}>
          <Icon name="star" filled={fav} size={20} />
        </button>
        <button className="icon-btn" onClick={onClose} aria-label="Chiudi"><Icon name="close" size={20} /></button>
      </div>
      <div className="sheet-body">
        {near && <SponsorRow sponsor={near} onOpen={onSponsor} />}
        {!data && !error && <div className="skeleton-lines"><span /><span /><span /></div>}
        {error && !data && <p className="muted small">Passaggi non disponibili al momento</p>}
        {data && groups.length === 0 && <p className="muted small">Nessun bus nei prossimi 90 minuti</p>}
        {groups.length > 0 && <ArrivalGroups groups={groups} max={4} compact onRoute={onRoute} />}
      </div>
      <Link className="btn primary block" to={`/fermata/${encodeURIComponent(stop.id)}`} state={{ stop }}>
        Tutti i passaggi <Icon name="chevron" size={16} />
      </Link>
    </div>
  );
}
