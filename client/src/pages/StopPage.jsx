import { useEffect, useState, useCallback } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { MapContainer, TileLayer, CircleMarker } from 'react-leaflet';
import TopBar from '../components/TopBar.jsx';
import RouteBadge from '../components/RouteBadge.jsx';
import ArrivalGroups, { stopsAwayText } from '../components/ArrivalGroups.jsx';
import Icon from '../components/Icon.jsx';
import Empty from '../components/Empty.jsx';
import { getArrivals, getStop } from '../lib/api.js';
import { usePolling } from '../lib/usePolling.js';
import { groupArrivals, normalizeArrivals } from '../lib/arrivals.js';
import { formatAgo, formatClock, formatDelay } from '../lib/time.js';
import { useFavorites, useRecents } from '../lib/storage.js';
import { useNow } from '../lib/hooks.js';
import { useGeolocation } from '../lib/useGeolocation.js';
import { haversineDistance, formatDistance, walkingMinutes } from '../lib/geo.js';
import { useTheme } from '../theme/useTheme.js';
import { MAP_TILES, REFRESH } from '../config.js';
import Wait from '../components/Wait.jsx';
import { cssVar } from '../theme/cssVar.js';

export default function StopPage() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [stop, setStop] = useState(location.state?.stop?.id === id ? location.state.stop : null);
  const [stopError, setStopError] = useState(null);
  const [view, setView] = useState(() => localStorage.getItem('stopView') || 'lines');
  const { isFav, toggle } = useFavorites();
  const { push } = useRecents();
  const geo = useGeolocation();
  const { theme } = useTheme();
  const now = useNow(15000);

  // Dati completi della fermata (con l'elenco delle linee che vi passano)
  useEffect(() => {
    let alive = true;
    getStop(id)
      .then((s) => alive && setStop((prev) => ({ ...prev, ...s })))
      .catch((e) => alive && setStopError(e));
    return () => { alive = false; };
  }, [id]);

  useEffect(() => {
    if (stop?.name) push(stop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stop?.id, stop?.name]);

  const fetchArrivals = useCallback((o) => getArrivals(id, { ...o, limit: 40 }), [id]);
  const { data, error, loading, lastUpdate, refresh } = usePolling(fetchArrivals, REFRESH.arrivals, [fetchArrivals]);

  const groups = data ? groupArrivals(data, { now }) : [];
  const timeline = data ? normalizeArrivals(data, now).slice(0, 25) : [];
  const setV = (v) => {
    setView(v);
    localStorage.setItem('stopView', v);
  };
  const toRouteMap = (routeId) => navigate(`/mappa?linea=${encodeURIComponent(routeId)}&fermata=${encodeURIComponent(id)}`);

  const dist = geo.position && stop && Number.isFinite(stop.lat) ? haversineDistance(geo.position.lat, geo.position.lon, stop.lat, stop.lon) : null;
  const fav = isFav(id);

  return (
    <div className="page">
      <TopBar
        title={stop?.name ?? (stopError ? `Fermata ${id}` : 'Fermata')}
        subtitle={stop ? `Palina ${stop.code || stop.id}${dist != null ? ` · ${walkingMinutes(dist)} min a piedi (${formatDistance(dist)})` : ''}` : null}
        back
        actions={
          stop && (
            <button className={`icon-btn star ${fav ? 'on' : ''}`} onClick={() => toggle(stop)} aria-label={fav ? 'Rimuovi dai preferiti' : 'Aggiungi ai preferiti'} aria-pressed={fav}>
              <Icon name="star" filled={fav} />
            </button>
          )
        }
      />
      <main className="scroll content">
        {stop && Number.isFinite(stop.lat) && (
          <Link to={`/mappa?fermata=${encodeURIComponent(id)}`} className="mini-map card" aria-label="Apri sulla mappa">
            <MapContainer center={[stop.lat, stop.lon]} zoom={17} zoomControl={false} dragging={false} scrollWheelZoom={false} doubleClickZoom={false} touchZoom={false} keyboard={false} attributionControl={false} className="map">
              <TileLayer key={theme} url={MAP_TILES[theme].url} />
              <CircleMarker center={[stop.lat, stop.lon]} radius={9} pathOptions={{ color: '#fff', weight: 3, fillColor: cssVar('--map-stop'), fillOpacity: 1 }} />
            </MapContainer>
            <span className="mini-map-label"><Icon name="map" size={16} /> Vedi sulla mappa</span>
          </Link>
        )}

        {stop && Number.isFinite(stop.lat) && (
          <Link className="btn primary block directions-btn" to={`/percorso?a=${encodeURIComponent(`${stop.lat},${stop.lon},${stop.name}`)}`}>
            <Icon name="route" size={18} /> Portami qui
          </Link>
        )}

        {stop?.routes?.length > 0 && (
          <section>
            <h2 className="section-title small">Linee che passano qui</h2>
            <div className="badge-row">
              {stop.routes.map((r) => (
                <RouteBadge key={r.id} label={r.shortName} color={r.color} textColor={r.textColor} onClick={() => toRouteMap(r.id)} />
              ))}
            </div>
          </section>
        )}

        <section>
          <div className="section-row">
            <h2 className="section-title">Prossimi bus</h2>
            <button className="link-btn" onClick={refresh} aria-label="Aggiorna">
              {loading ? <span className="spinner sm" /> : <Icon name="refresh" size={16} />} {formatAgo(lastUpdate)}
            </button>
          </div>

          {data && timeline.length > 0 && (
            <div className="segmented" role="tablist">
              <button role="tab" aria-selected={view === 'lines'} className={view === 'lines' ? 'on' : ''} onClick={() => setV('lines')}>Per linea</button>
              <button role="tab" aria-selected={view === 'time'} className={view === 'time' ? 'on' : ''} onClick={() => setV('time')}>In ordine di arrivo</button>
            </div>
          )}

          {!data && !error && <div className="card skeleton-card" />}
          {error && !data && <Empty icon="clock" title="Orari non disponibili" text={error.message} />}
          {data && timeline.length === 0 && <Empty icon="clock" title="Nessun bus a breve" text="Non ci sono passaggi previsti nei prossimi 90 minuti." />}

          {view === 'lines' && groups.length > 0 && (
            <div className="card"><ArrivalGroups groups={groups} onRoute={toRouteMap} /></div>
          )}

          {view === 'time' && timeline.length > 0 && (
            <ul className="card timeline">
              {timeline.map((a, i) => (
                <li key={`${a.tripId}-${i}`}>
                  <span className="tl-time">{formatClock(a.when)}</span>
                  <RouteBadge label={a.routeShortName || a.routeId} color={a.routeColor} textColor={a.routeTextColor} size="sm" onClick={() => toRouteMap(a.routeId)} />
                  <span className="tl-dest">
                    {a.headsign ? `→ ${a.headsign}` : `Linea ${a.routeShortName || a.routeId}`}
                    {a.realtime && a.delaySeconds != null && <small className={a.delaySeconds > 90 ? 'late' : 'ontime'}> {formatDelay(a.delaySeconds)}</small>}
                    {a.realtime && a.stopsAway != null && <small className="muted"> · {stopsAwayText(a.stopsAway)}</small>}
                  </span>
                  <Wait arrival={a} />
                </li>
              ))}
            </ul>
          )}

          {timeline.length > 0 && (
            <p className="legend">
              <span className="live-dot" /> posizione del bus in tempo reale · gli altri orari sono quelli programmati
            </p>
          )}
        </section>
      </main>
    </div>
  );
}
