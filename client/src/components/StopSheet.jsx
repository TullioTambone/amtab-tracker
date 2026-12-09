import { useCallback, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import ArrivalGroups from './ArrivalGroups.jsx';
import { getArrivals } from '../lib/api.js';
import { usePolling } from '../lib/usePolling.js';
import { groupArrivals, normalizeArrivals } from '../lib/arrivals.js';
import ArrivalTimeline from './ArrivalTimeline.jsx';
import { useFavorites } from '../lib/storage.js';
import { REFRESH } from '../config.js';
import { nearestSponsor } from '../lib/sponsors.js';
import { SponsorRow } from './SponsorSheet.jsx';

/**
 * Pannello in basso sulla mappa con i prossimi bus della fermata toccata. Trascinato verso
 * l'alto (o con "Tutti i passaggi") si allarga e mostra tutti i passaggi in ordine di arrivo.
 */
export default function StopSheet({ stop, onClose, onRoute, sponsors = [], onSponsor }) {
  const fetcher = useCallback((o) => getArrivals(stop.id, { ...o, limit: 30 }), [stop.id]);
  const { data, error } = usePolling(fetcher, REFRESH.arrivals, [fetcher]);
  const groups = data ? groupArrivals(data) : [];
  const { isFav, toggle } = useFavorites();
  const fav = isFav(stop.id);
  const near = onSponsor ? nearestSponsor(sponsors, stop.lat, stop.lon) : null;
  const [expanded, setExpanded] = useState(false);
  const drag = useRef(null);
  const onUp = (e) => {
    const dy = drag.current == null ? 0 : drag.current - e.clientY;
    drag.current = null;
    if (Math.abs(dy) < 6) setExpanded((x) => !x); // tocco
    else if (dy > 30) setExpanded(true);
    else if (dy < -30) (expanded ? setExpanded(false) : onClose());
  };

  return (
    <div className={`sheet ${expanded ? 'expanded' : ''}`} role="dialog" aria-label={`Fermata ${stop.name}`}>
      <div
        className="sheet-grip"
        role="button"
        tabIndex={0}
        aria-label={expanded ? 'Riduci' : 'Mostra tutti i passaggi'}
        aria-expanded={expanded}
        onPointerDown={(e) => { drag.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerUp={onUp}
        onPointerCancel={() => { drag.current = null; }}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setExpanded((x) => !x); }}
      >
        <div className="sheet-handle" />
      </div>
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
        {!expanded && groups.length > 0 && <ArrivalGroups groups={groups} max={4} compact onRoute={onRoute} />}
        {expanded && (
          <>
            <Link className="btn primary block directions-btn" to={`/percorso?a=${encodeURIComponent(`${stop.lat},${stop.lon},${stop.name}`)}`}>
              <Icon name="route" size={18} /> Portami qui
            </Link>
            {data && <ArrivalTimeline arrivals={normalizeArrivals(data).slice(0, 25)} onRoute={onRoute} />}
          </>
        )}
      </div>
      {!expanded && groups.length > 0 && (
        <button className="btn primary block" onClick={() => setExpanded(true)}>
          Tutti i passaggi <Icon name="chevron" size={16} className="rot90" />
        </button>
      )}
    </div>
  );
}
