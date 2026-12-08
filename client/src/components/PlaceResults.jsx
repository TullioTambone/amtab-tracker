import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import StopListItem from './StopListItem.jsx';
import { geocode } from '../lib/api.js';
import { sortByDistance } from '../lib/geo.js';
import { encodePlace } from '../lib/route.js';

/** Vie e luoghi che corrispondono al testo (dopo una breve pausa nella digitazione). */
export function usePlaces(q, near) {
  const [state, setState] = useState({ places: [], busy: false });
  const text = q.trim();
  useEffect(() => {
    if (text.length < 4) { setState({ places: [], busy: false }); return undefined; }
    setState((s) => ({ ...s, busy: true }));
    const ctrl = new AbortController();
    // Pausa lunga: la riserva Nominatim non va chiamata a ogni lettera.
    const t = setTimeout(() => {
      geocode(text, { near, signal: ctrl.signal })
        .then((r) => setState({ places: r.filter((p) => p.type === 'place').slice(0, 5), busy: false }))
        .catch((e) => { if (e.name !== 'AbortError') setState({ places: [], busy: false }); });
    }, 600);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [text, near?.lat, near?.lon]); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}

/** Elenco di vie/luoghi; toccandone uno si vedono le fermate vicine e il percorso fino a lì. */
export default function PlaceResults({ places, stops, routesById, onOpen }) {
  const [place, setPlace] = useState(null);
  useEffect(() => setPlace(null), [places]);

  const nearStops = useMemo(
    () => (place && stops ? sortByDistance(stops, place.lat, place.lon).slice(0, 5) : []),
    [place, stops],
  );

  if (place) {
    return (
      <section>
        <div className="section-row">
          <h2 className="section-title"><Icon name="near" size={18} /> {place.name}</h2>
          <button className="link-btn" onClick={() => setPlace(null)}>Indietro</button>
        </div>
        {place.detail && <p className="muted small place-detail">{place.detail}</p>}
        <Link className="btn primary block" to={`/percorso?a=${encodeURIComponent(encodePlace(place))}`}>
          <Icon name="route" size={18} /> Percorso fino a qui
        </Link>
        <p className="muted small place-hint">Bus e tratti a piedi, dalla tua posizione fino all'indirizzo.</p>
        <h3 className="section-title"><Icon name="stop" size={18} /> Fermate più vicine</h3>
        <ul className="list">
          {nearStops.map((s) => <StopListItem key={s.id} stop={s} routesById={routesById} onOpen={onOpen} />)}
        </ul>
      </section>
    );
  }

  return (
    <section>
      <h2 className="section-title"><Icon name="near" size={18} /> Vie e luoghi</h2>
      <ul className="list">
        {places.map((p, i) => (
          <li key={`${p.lat},${p.lon},${i}`}>
            <button className="list-item" onClick={() => setPlace(p)}>
              <span className="stop-pin" aria-hidden><Icon name="near" size={18} /></span>
              <span className="li-text">
                <strong>{p.name}</strong>
                {p.detail && <small>{p.detail}</small>}
              </span>
              <Icon name="chevron" size={18} className="muted" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
