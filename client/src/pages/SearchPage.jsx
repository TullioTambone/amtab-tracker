import { useMemo, useState, useDeferredValue } from 'react';
import { useNavigate } from 'react-router-dom';
import TopBar from '../components/TopBar.jsx';
import StopListItem from '../components/StopListItem.jsx';
import RouteBadge from '../components/RouteBadge.jsx';
import Icon from '../components/Icon.jsx';
import Empty from '../components/Empty.jsx';
import { useStops, useRoutes } from '../lib/hooks.js';
import { searchStops, searchRoutes } from '../lib/search.js';
import { useGeolocation } from '../lib/useGeolocation.js';
import { useRecents } from '../lib/storage.js';
import AdsLink from '../components/AdsLink.jsx';
import PlaceResults, { usePlaces } from '../components/PlaceResults.jsx';

export default function SearchPage() {
  const { stops, error } = useStops();
  const routes = useRoutes();
  const geo = useGeolocation();
  const { recents, push, clear } = useRecents();
  const navigate = useNavigate();
  const [query, setQuery] = useState(() => sessionStorage.getItem('q') ?? '');
  const q = useDeferredValue(query);

  const setQ = (v) => {
    setQuery(v);
    sessionStorage.setItem('q', v);
  };

  const stopResults = useMemo(() => {
    if (!stops) return [];
    return searchStops(stops, q, 60, geo.position);
  }, [stops, q, geo.position]);

  const routeResults = useMemo(() => searchRoutes(routes.list, q), [routes.list, q]);
  const { places, busy: placesBusy } = usePlaces(q, geo.position);

  return (
    <div className="page with-tabs">
      <TopBar title="Cerca" />
      <div className="searchbar">
        <Icon name="search" size={20} className="muted" />
        <input
          type="search"
          inputMode="search"
          enterKeyHint="search"
          placeholder="Fermata, via o numero di linea"
          value={query}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Cerca fermata o linea"
          autoFocus={!query}
        />
        {query && (
          <button className="icon-btn small" aria-label="Cancella ricerca" onClick={() => setQ('')}>
            <Icon name="close" size={18} />
          </button>
        )}
      </div>

      <main className="scroll content">
        {error && <Empty icon="stop" title="Impossibile caricare le fermate" text={error.message} />}

        {!q && !error && (
          <>
            {recents.length > 0 ? (
              <section>
                <div className="section-row">
                  <h2 className="section-title"><Icon name="clock" size={18} /> Recenti</h2>
                  <button className="link-btn" onClick={clear}>Cancella</button>
                </div>
                <ul className="list">
                  {recents.map((s) => <StopListItem key={s.id} stop={s} routesById={routes.byId} onOpen={push} />)}
                </ul>
              </section>
            ) : (
              <Empty icon="search" title="Cosa cerchi?" text="Scrivi il nome di una fermata o di una via, il codice della palina o il numero di una linea." />
            )}
            {routes.list.length > 0 && (
              <section>
                <h2 className="section-title"><Icon name="bus" size={18} /> Tutte le linee</h2>
                <div className="badge-grid">
                  {routes.list.map((r) => (
                    <RouteBadge key={r.id} label={r.shortName} color={r.color} textColor={r.textColor} size="lg" onClick={() => navigate(`/?linea=${encodeURIComponent(r.id)}`)} />
                  ))}
                </div>
              </section>
            )}
            <AdsLink className="list-item ads-card">
                <Icon name="near" size={20} className="muted" />
                <span className="li-text">
                  <strong>Hai un'attività a Bari?</strong>
                  <small>Fatti trovare da chi aspetta il bus: scrivici</small>
                </span>
                <Icon name="chevron" size={18} className="muted" />
            </AdsLink>
          </>
        )}

        {q && routeResults.length > 0 && (
          <section>
            <h2 className="section-title">Linee</h2>
            <ul className="list">
              {routeResults.map((r) => (
                <li key={r.id}>
                  <button className="list-item" onClick={() => navigate(`/?linea=${encodeURIComponent(r.id)}`)}>
                    <RouteBadge label={r.shortName} color={r.color} textColor={r.textColor} />
                    <span className="li-text">
                      <strong>Linea {String(r.shortName).replace(/\/$/, '')}</strong>
                      <small>{r.longName}</small>
                    </span>
                    <Icon name="map" size={18} className="muted" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {q && stops && (
          <section>
            {routeResults.length > 0 && stopResults.length > 0 && <h2 className="section-title">Fermate</h2>}
            {stopResults.length === 0 ? (
              routeResults.length === 0 && places.length === 0 && (placesBusy
                ? <p className="muted small">Cerco vie e luoghi…</p>
                : <Empty icon="stop" title="Nessun risultato" text="Controlla come è scritto, oppure prova con una parte del nome o della via." />)
            ) : (
              <ul className="list">
                {stopResults.map((s) => <StopListItem key={s.id} stop={s} routesById={routes.byId} onOpen={push} />)}
              </ul>
            )}
          </section>
        )}

        {q && places.length > 0 && (
          <PlaceResults places={places} stops={stops} routesById={routes.byId} onOpen={push} />
        )}
      </main>
    </div>
  );
}
