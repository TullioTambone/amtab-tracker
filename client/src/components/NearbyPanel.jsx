import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import StopCard from './StopCard.jsx';
import Icon from './Icon.jsx';
import { useGeolocation } from '../lib/useGeolocation.js';
import { useStops } from '../lib/hooks.js';
import { useFavorites } from '../lib/storage.js';
import { sortByDistance } from '../lib/geo.js';
import { NEARBY } from '../config.js';

const KEY = 'nearbyPanelOpen';

/**
 * Pannello richiudibile in basso sulla mappa: fermate preferite e fermate vicine
 * con i prossimi bus. Chiuso mostra solo una riga di riepilogo.
 */
export default function NearbyPanel({ onFocusStop }) {
  const [open, setOpenState] = useState(() => localStorage.getItem(KEY) === '1');
  const setOpen = (v) => {
    setOpenState(v);
    localStorage.setItem(KEY, v ? '1' : '0');
  };
  const geo = useGeolocation();
  const { stops } = useStops();
  const { favs, isFav, toggle } = useFavorites();

  const nearby = useMemo(() => {
    if (!stops || !geo.position) return [];
    const favIds = new Set(favs.map((f) => f.id));
    const sorted = sortByDistance(stops, geo.position.lat, geo.position.lon).filter((s) => !favIds.has(s.id));
    const inRadius = sorted.filter((s) => s.distance <= NEARBY.radius);
    return (inRadius.length ? inRadius : sorted.slice(0, 3)).slice(0, NEARBY.maxStops);
  }, [stops, geo.position, favs]);

  const withDist = (s) => (geo.position ? sortByDistance([s], geo.position.lat, geo.position.lon)[0] : s);

  const summary = [
    favs.length ? `${favs.length} ${favs.length === 1 ? 'preferita' : 'preferite'}` : null,
    geo.position ? `${nearby.length} vicine` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <section className={`nearby-panel ${open ? 'open' : ''}`} aria-label="Fermate vicine e preferite">
      <button className="np-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="np-grip" aria-hidden />
        <span className="np-title">
          <strong>Le tue fermate</strong>
          <small>{summary || (geo.position ? 'Nessuna fermata qui vicino' : 'Preferite e vicine a te')}</small>
        </span>
        <Icon name="chevron" size={20} className={`np-chev ${open ? 'up' : ''}`} />
      </button>

      {open && (
        <div className="np-body">
          {favs.length > 0 && (
            <>
              <h3 className="np-section"><Icon name="star" size={16} filled /> Preferite</h3>
              <div className="stack">
                {favs.map((s) => (
                  <StopCard key={s.id} stop={withDist(s)} fav onToggleFav={toggle} maxGroups={3} onShowOnMap={onFocusStop} />
                ))}
              </div>
            </>
          )}

          <h3 className="np-section"><Icon name="near" size={16} /> Vicino a te</h3>
          {!geo.position ? (
            <div className="np-cta">
              <p>Attiva la posizione per vedere le fermate intorno a te e quando passano i bus.</p>
              <button className="btn primary" onClick={geo.locate} disabled={geo.pending}>
                <Icon name="locate" size={18} /> {geo.pending ? 'Cerco la tua posizione…' : 'Usa la mia posizione'}
              </button>
              {geo.error && <p className="error small">{geo.error}</p>}
              <Link to="/cerca" className="btn ghost"><Icon name="search" size={18} /> Cerca una fermata</Link>
            </div>
          ) : (
            <div className="stack">
              {nearby.map((s, i) => (
                <StopCard
                  key={s.id}
                  stop={s}
                  withArrivals={i < NEARBY.maxStopsWithArrivals}
                  fav={isFav(s.id)}
                  onToggleFav={toggle}
                  onShowOnMap={onFocusStop}
                />
              ))}
            </div>
          )}
          {favs.length === 0 && geo.position && (
            <p className="muted small np-tip"><Icon name="star" size={14} /> Tocca la stella di una fermata per tenerla sempre qui.</p>
          )}
        </div>
      )}
    </section>
  );
}
