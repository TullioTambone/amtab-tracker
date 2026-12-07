import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import TopBar from '../components/TopBar.jsx';
import StopCard from '../components/StopCard.jsx';
import Icon from '../components/Icon.jsx';
import Empty from '../components/Empty.jsx';
import { useGeolocation } from '../lib/useGeolocation.js';
import { useStops } from '../lib/hooks.js';
import { useFavorites, useRecents } from '../lib/storage.js';
import { sortByDistance } from '../lib/geo.js';
import { NEARBY, APP_NAME } from '../config.js';

function greeting() {
  const h = new Date().getHours();
  if (h < 6) return 'Buonanotte';
  if (h < 13) return 'Buongiorno';
  if (h < 18) return 'Buon pomeriggio';
  return 'Buonasera';
}

export default function HomePage() {
  const geo = useGeolocation();
  const { stops, error } = useStops();
  const { favs, isFav, toggle } = useFavorites();
  const { recents } = useRecents();

  const nearby = useMemo(() => {
    if (!stops || !geo.position) return [];
    const favIdSet = new Set(favs.map((f) => f.id));
    const sorted = sortByDistance(stops, geo.position.lat, geo.position.lon).filter((s) => !favIdSet.has(s.id));
    const inRadius = sorted.filter((s) => s.distance <= NEARBY.radius);
    // Se nel raggio non c'è nulla, mostra comunque le 3 più vicine
    return (inRadius.length ? inRadius : sorted.slice(0, 3)).slice(0, NEARBY.maxStops);
  }, [stops, geo.position, favs]);

  const withDist = (s) =>
    geo.position ? sortByDistance([s], geo.position.lat, geo.position.lon)[0] : s;

  const favIds = new Set(favs.map((f) => f.id));
  const recentsToShow = recents.filter((r) => !favIds.has(r.id)).slice(0, 3);

  return (
    <div className="page with-tabs">
      <TopBar title={APP_NAME} subtitle={greeting()} />
      <main className="scroll content">
        {favs.length > 0 && (
          <section>
            <h2 className="section-title"><Icon name="star" size={18} filled /> I tuoi preferiti</h2>
            <div className="stack">
              {favs.map((s) => (
                <StopCard key={s.id} stop={withDist(s)} fav onToggleFav={toggle} maxGroups={4} />
              ))}
            </div>
          </section>
        )}

        <section>
          <h2 className="section-title"><Icon name="near" size={18} /> Vicino a te</h2>
          {!geo.position && (
            <div className="card cta">
              <p>
                <strong>Quali bus passano qui vicino?</strong>
                <br />
                Attiva la posizione per vedere le fermate intorno a te e i prossimi passaggi.
              </p>
              <button className="btn primary" onClick={geo.locate} disabled={geo.pending}>
                <Icon name="locate" size={18} /> {geo.pending ? 'Cerco la tua posizione…' : 'Usa la mia posizione'}
              </button>
              {geo.error && <p className="error small">{geo.error}</p>}
              <Link to="/cerca" className="btn ghost">
                <Icon name="search" size={18} /> Oppure cerca una fermata
              </Link>
            </div>
          )}
          {geo.position && error && <Empty icon="stop" title="Fermate non disponibili" text={error.message} />}
          {geo.position && !stops && !error && <div className="card skeleton-card" />}
          {nearby.length > 0 && (
            <div className="stack">
              {nearby.map((s, i) => (
                <StopCard
                  key={s.id}
                  stop={s}
                  withArrivals={i < NEARBY.maxStopsWithArrivals}
                  fav={isFav(s.id)}
                  onToggleFav={toggle}
                />
              ))}
            </div>
          )}
        </section>

        {recentsToShow.length > 0 && (
          <section>
            <h2 className="section-title"><Icon name="clock" size={18} /> Viste di recente</h2>
            <div className="stack">
              {recentsToShow.map((s) => (
                <StopCard key={s.id} stop={withDist(s)} withArrivals={false} fav={isFav(s.id)} onToggleFav={toggle} />
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
