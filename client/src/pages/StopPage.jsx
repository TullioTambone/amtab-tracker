import { useEffect, useState, useCallback } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { MapContainer, TileLayer, CircleMarker } from 'react-leaflet';
import AppBar from '../components/AppBar.jsx';
import RouteBadge from '../components/RouteBadge.jsx';
import { getArrivals, getStop } from '../lib/api.js';
import { usePolling } from '../lib/usePolling.js';
import { formatAgo, formatClock, formatDelay, formatWait, minutesUntil } from '../lib/time.js';

const REFRESH_MS = 30000;

export default function StopPage() {
  const { id } = useParams();
  const location = useLocation();
  const [stop, setStop] = useState(location.state?.stop ?? null);
  const [stopError, setStopError] = useState(null);

  useEffect(() => {
    if (stop?.id === id) return;
    getStop(id).then(setStop).catch(setStopError);
  }, [id, stop?.id]);

  const fetchArrivals = useCallback((opts) => getArrivals(id, opts), [id]);
  const { data, error, loading, lastUpdate, refresh } = usePolling(fetchArrivals, REFRESH_MS, [fetchArrivals]);

  const now = Date.now();
  const arrivals = (Array.isArray(data) ? data : [])
    .map((a) => ({ ...a, when: a.estimatedTime || a.scheduledTime }))
    .filter((a) => {
      const m = minutesUntil(a.when, now);
      return m != null && m >= -1;
    })
    .sort((a, b) => Date.parse(a.when) - Date.parse(b.when))
    .slice(0, 20);

  return (
    <div className="page">
      <AppBar
        title="Dettagli fermata"
        back
        actions={
          <button className="icon-btn" aria-label="Aggiorna" onClick={refresh}>
            ⟳
          </button>
        }
      />
      <main className="scroll">
        <section className="stop-header">
          {stop ? (
            <>
              <h2>{stop.name}</h2>
              <div className="stop-meta">
                <span className="code-pill">Codice: {stop.code || stop.id}</span>
                <a
                  className="coords"
                  href={`https://www.openstreetmap.org/?mlat=${stop.lat}&mlon=${stop.lon}#map=18/${stop.lat}/${stop.lon}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  📍 {Number(stop.lat).toFixed(4)}, {Number(stop.lon).toFixed(4)}
                </a>
              </div>
              {stop.description && <p>{stop.description}</p>}
            </>
          ) : stopError ? (
            <h2>Fermata {id}</h2>
          ) : (
            <span className="spinner" />
          )}
        </section>

        {stop && Number.isFinite(stop.lat) && (
          <div className="mini-map">
            <MapContainer center={[stop.lat, stop.lon]} zoom={17} zoomControl={false} dragging={false} scrollWheelZoom={false} doubleClickZoom={false} touchZoom={false} attributionControl={false} className="map">
              <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
              <CircleMarker center={[stop.lat, stop.lon]} radius={9} pathOptions={{ color: '#fff', weight: 3, fillColor: '#e65100', fillOpacity: 1 }} />
            </MapContainer>
          </div>
        )}

        <div className="section-row">
          <h2 className="section">Prossimi bus</h2>
          <small>{loading ? 'Aggiornamento…' : `Aggiornato: ${formatAgo(lastUpdate)}`}</small>
        </div>

        {error && !data && <p className="warn pad">Impossibile caricare i passaggi. Riprova tra poco.</p>}
        {data && arrivals.length === 0 && (
          <div className="empty boxed">
            <div className="empty-icon">ℹ️</div>
            <p>Nessun bus previsto a breve</p>
          </div>
        )}

        <ul className="list arrivals">
          {arrivals.map((a, i) => {
            const mins = minutesUntil(a.when, now);
            const delay = a.realtime ? formatDelay(a.delaySeconds) : '';
            return (
              <li key={`${a.tripId}-${i}`} className="arrival">
                <RouteBadge label={a.routeShortName || a.routeId} color={a.routeColor} size="lg" />
                <div className="arrival-text">
                  <strong>{a.headsign || a.routeLongName || `Linea ${a.routeShortName || a.routeId}`}</strong>
                  <small>
                    Previsto {formatClock(a.scheduledTime)}
                    {delay && <span className={a.delaySeconds > 60 ? 'late' : 'ontime'}> · {delay}</span>}
                  </small>
                </div>
                <div className="arrival-eta">
                  <strong>{formatClock(a.when)}</strong>
                  <small className={a.realtime ? 'live' : 'sched'}>
                    {a.realtime && <span className="live-dot" aria-label="tempo reale" />}
                    {formatWait(mins)}
                  </small>
                </div>
              </li>
            );
          })}
        </ul>
        {arrivals.length > 0 && (
          <p className="legend">
            <span className="live-dot" /> tempo reale · gli altri orari sono da tabella
          </p>
        )}
      </main>
    </div>
  );
}
