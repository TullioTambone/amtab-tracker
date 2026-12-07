import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, Popup, CircleMarker, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import AppBar from '../components/AppBar.jsx';
import { getVehicles, getAllStops, getRoutes } from '../lib/api.js';
import { usePolling } from '../lib/usePolling.js';
import { useGeolocation } from '../lib/useGeolocation.js';
import { BARI_CENTER } from '../lib/geo.js';
import { formatAgo } from '../lib/time.js';

const REFRESH_MS = 10000; // IPOTESI: il feed AMTAB si aggiorna ogni ~10-30 s
const STOPS_MIN_ZOOM = 16;

const iconCache = new Map();
function busIcon(label, color) {
  const key = `${label}|${color ?? ''}`;
  if (!iconCache.has(key)) {
    const bg = color ? `#${String(color).replace('#', '')}` : '#1565c0';
    iconCache.set(
      key,
      L.divIcon({
        className: 'bus-marker',
        html: `<span style="background:${bg}">${label || '?'}</span>`,
        iconSize: [34, 34],
        iconAnchor: [17, 17],
        popupAnchor: [0, -16],
      }),
    );
  }
  return iconCache.get(key);
}

function ZoomWatcher({ onZoom }) {
  const map = useMapEvents({ zoomend: () => onZoom(map.getZoom()), moveend: () => onZoom(map.getZoom()) });
  return null;
}

function FlyTo({ target }) {
  const map = useMap();
  useEffect(() => {
    if (target) map.flyTo([target.lat, target.lon], 16);
  }, [target, map]);
  return null;
}

function VisibleStops({ stops }) {
  const map = useMap();
  const navigate = useNavigate();
  const [bounds, setBounds] = useState(() => map.getBounds());
  useMapEvents({ moveend: () => setBounds(map.getBounds()) });
  const visible = useMemo(
    () => stops.filter((s) => bounds.contains([s.lat, s.lon])).slice(0, 300),
    [stops, bounds],
  );
  return visible.map((s) => (
    <CircleMarker
      key={s.id}
      center={[s.lat, s.lon]}
      radius={6}
      pathOptions={{ color: '#fff', weight: 2, fillColor: '#e65100', fillOpacity: 1 }}
      eventHandlers={{ click: () => navigate(`/fermata/${encodeURIComponent(s.id)}`, { state: { stop: s } }) }}
    />
  ));
}

export default function MapPage() {
  const { data, error, loading, lastUpdate, refresh } = usePolling(getVehicles, REFRESH_MS);
  const [routes, setRoutes] = useState({});
  const [stops, setStops] = useState([]);
  const [selectedRoute, setSelectedRoute] = useState(null);
  const [zoom, setZoom] = useState(13);
  const [, forceTick] = useState(0);
  const geo = useGeolocation();

  // Linee (colori e nomi) e fermate: caricate una volta, non bloccanti
  useEffect(() => {
    getRoutes()
      .then((list) => setRoutes(Object.fromEntries(list.map((r) => [r.id, r]))))
      .catch(() => {});
    getAllStops().then(setStops).catch(() => {});
  }, []);

  // Aggiorna "x min fa"
  useEffect(() => {
    const t = setInterval(() => forceTick((n) => n + 1), 15000);
    return () => clearInterval(t);
  }, []);

  const vehicles = useMemo(() => (Array.isArray(data) ? data.filter((v) => Number.isFinite(v.lat) && Number.isFinite(v.lon)) : []), [data]);
  const routeLabel = (id) => routes[id]?.shortName || id;

  const routeCounts = useMemo(() => {
    const m = new Map();
    for (const v of vehicles) if (v.routeId) m.set(v.routeId, (m.get(v.routeId) ?? 0) + 1);
    return [...m.entries()].sort((a, b) =>
      String(routeLabel(a[0])).localeCompare(String(routeLabel(b[0])), 'it', { numeric: true }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vehicles, routes]);

  const shown = selectedRoute ? vehicles.filter((v) => v.routeId === selectedRoute) : vehicles;

  return (
    <div className="page map-page">
      <AppBar
        title="AMTAB Bari Tracker"
        actions={
          <button className="icon-btn" aria-label="Aggiorna" onClick={refresh}>
            ⟳
          </button>
        }
      />

      <div className="map-wrap">
        <MapContainer center={BARI_CENTER} zoom={13} zoomControl={false} className="map">
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            maxZoom={19}
          />
          <ZoomWatcher onZoom={setZoom} />
          <FlyTo target={geo.position} />
          {zoom >= STOPS_MIN_ZOOM && <VisibleStops stops={stops} />}
          {shown.map((v) => (
            <Marker key={v.id} position={[v.lat, v.lon]} icon={busIcon(routeLabel(v.routeId), routes[v.routeId]?.color)}>
              <Popup>
                <strong>Linea {routeLabel(v.routeId)}</strong>
                <br />
                Bus {v.label || v.id}
                {v.speed != null && <> · {Number(v.speed).toFixed(0)} km/h</>}
                {v.timestamp && (
                  <>
                    <br />
                    <small>Posizione: {formatAgo(new Date(v.timestamp))}</small>
                  </>
                )}
              </Popup>
            </Marker>
          ))}
          {geo.position && (
            <CircleMarker
              center={[geo.position.lat, geo.position.lon]}
              radius={8}
              pathOptions={{ color: '#fff', weight: 3, fillColor: '#2979ff', fillOpacity: 1 }}
            />
          )}
        </MapContainer>

        <button className="fab locate" aria-label="La mia posizione" onClick={geo.locate} disabled={geo.pending}>
          ◎
        </button>
        <Link to="/cerca" className="fab search" aria-label="Cerca fermata">
          🔍
        </Link>
        {zoom < STOPS_MIN_ZOOM && stops.length > 0 && <div className="map-hint">Avvicina la mappa per vedere le fermate</div>}
      </div>

      <div className="route-strip" role="listbox" aria-label="Filtra per linea">
        {routeCounts.length === 0 ? (
          <div className="empty-inline">{error ? 'Impossibile caricare i bus' : loading ? 'Caricamento posizioni bus…' : 'Nessun bus disponibile al momento'}</div>
        ) : (
          routeCounts.map(([id, n]) => (
            <button
              key={id}
              role="option"
              aria-selected={selectedRoute === id}
              className={`route-chip ${selectedRoute === id ? 'selected' : ''}`}
              onClick={() => setSelectedRoute(selectedRoute === id ? null : id)}
            >
              <strong>Linea {routeLabel(id)}</strong>
              <small>{n} bus</small>
            </button>
          ))
        )}
      </div>

      <footer className="status-bar">
        <div>
          <small>Ultimo aggiornamento</small>
          <div>{formatAgo(lastUpdate)}</div>
        </div>
        <div className="status-right">
          {geo.error && <small className="warn">{geo.error}</small>}
          {error && <small className="warn">Errore di rete</small>}
          {loading ? <span className="spinner" aria-label="Caricamento" /> : <span className={error ? 'dot err' : 'dot ok'} />}
          <span className="count">{shown.length} bus</span>
        </div>
      </footer>
    </div>
  );
}
