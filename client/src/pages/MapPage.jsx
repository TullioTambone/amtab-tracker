import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { lineUrl } from './TimetablePage.jsx';
import { MapContainer, CircleMarker, Polyline, Circle, useMap, useMapEvents } from 'react-leaflet';
import BaseLayer from '../components/BaseLayer.jsx';
import BusLayer from '../components/BusLayer.jsx';
import FitShapes from '../components/FitShapes.jsx';
import StopSheet from '../components/StopSheet.jsx';
import VehicleSheet from '../components/VehicleSheet.jsx';
import RouteBadge from '../components/RouteBadge.jsx';
import ThemeToggle from '../components/ThemeToggle.jsx';
import Icon from '../components/Icon.jsx';
import LiveStatus from '../components/LiveStatus.jsx';
import MapStyleSheet from '../components/MapStyleSheet.jsx';
import NearbyPanel from '../components/NearbyPanel.jsx';
import InstallButton from '../components/InstallButton.jsx';
import SponsorSheet, { SponsorMarkers } from '../components/SponsorSheet.jsx';
import { useSponsors, adsMailto } from '../lib/sponsors.js';
import AdsLink from '../components/AdsLink.jsx';
import { getRoute } from '../lib/api.js';
import { useLiveVehicles } from '../lib/useLiveVehicles.js';
import { useGeolocation } from '../lib/useGeolocation.js';
import { useRoutes, useStops } from '../lib/hooks.js';
import { routeColor } from '../lib/color.js';
import { BARI_CENTER } from '../lib/geo.js';
import { useTheme } from '../theme/useTheme.js';
import { cssVar } from '../theme/cssVar.js';
import { STOPS_MIN_ZOOM } from '../config.js';

function MapEvents({ onView, onClick }) {
  const map = useMapEvents({
    moveend: () => onView({ zoom: map.getZoom(), bounds: map.getBounds() }),
    zoomend: () => onView({ zoom: map.getZoom(), bounds: map.getBounds() }),
    click: onClick,
  });
  useEffect(() => {
    onView({ zoom: map.getZoom(), bounds: map.getBounds() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

function Fly({ to, zoom = 16 }) {
  const map = useMap();
  useEffect(() => {
    if (to) map.flyTo([to[0], to[1]], Math.max(map.getZoom(), zoom), { duration: 0.8 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [to]);
  return null;
}

export default function MapPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const lineId = params.get('linea');
  const stopParam = params.get('fermata');

  const { vehicles, error, loading, lastUpdate } = useLiveVehicles();
  const routes = useRoutes();
  const { stops } = useStops();
  const geo = useGeolocation();
  const { theme } = useTheme();

  const [view, setView] = useState({ zoom: 14, bounds: null });
  const [selectedVehicle, setSelectedVehicle] = useState(null);
  const [selectedStop, setSelectedStop] = useState(null);
  const [follow, setFollow] = useState(false);
  const [routeDetail, setRouteDetail] = useState(null);
  const [flyTo, setFlyTo] = useState(null);
  const [stylesOpen, setStylesOpen] = useState(false);
  const sponsors = useSponsors();
  const [sponsor, setSponsor] = useState(null);
  const [, tick] = useState(0);

  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 15000);
    return () => clearInterval(t);
  }, []);

  // Linea selezionata: percorso e fermate (se il backend li fornisce)
  useEffect(() => {
    setRouteDetail(null);
    if (!lineId) return;
    const c = new AbortController();
    getRoute(lineId, { signal: c.signal }).then(setRouteDetail).catch(() => {});
    return () => c.abort();
  }, [lineId]);

  // Fermata richiesta da URL
  useEffect(() => {
    if (!stopParam || !stops) return;
    const s = stops.find((x) => x.id === stopParam);
    if (s) {
      setSelectedStop(s);
      setFlyTo([s.lat, s.lon]);
    }
  }, [stopParam, stops]);

  const setLine = (id) => {
    const next = new URLSearchParams(params);
    if (id) next.set('linea', id);
    else next.delete('linea');
    setParams(next, { replace: true });
    setSelectedVehicle(null);
    setFollow(false);
  };

  const shown = lineId ? vehicles.filter((v) => v.routeId === lineId) : vehicles;
  const vehicle = selectedVehicle ? vehicles.find((v) => v.id === selectedVehicle) : null;

  // Linee con bus attivi, per i filtri rapidi
  const activeLines = useMemo(() => {
    const m = new Map();
    for (const v of vehicles) if (v.routeId) m.set(v.routeId, (m.get(v.routeId) ?? 0) + 1);
    return [...m.entries()]
      .map(([id, n]) => {
        const r = routes.byId[id] || {};
        const v = vehicles.find((x) => x.routeId === id);
        return { id, n, shortName: r.shortName ?? v?.routeShortName ?? id, color: r.color ?? v?.routeColor, textColor: r.textColor ?? v?.routeTextColor };
      })
      .sort((a, b) => String(a.shortName).localeCompare(String(b.shortName), 'it', { numeric: true }));
  }, [vehicles, routes.byId]);

  const line = lineId ? { ...(routes.byId[lineId] || {}), ...(routeDetail || {}), id: lineId } : null;
  const lineColor = routeColor(line?.color) ?? cssVar('--primary');
  const shapes = routeDetail?.shapes ?? (routeDetail?.shape ? [routeDetail.shape] : []);

  const visibleStops = useMemo(() => {
    if (lineId && routeDetail?.stops) return routeDetail.stops;
    if (!stops || view.zoom < STOPS_MIN_ZOOM || !view.bounds) return [];
    // ponytail: tetto 1000 marker (canvas regge bene); clustering se le fermate crescono molto
    return stops.filter((s) => view.bounds.contains([s.lat, s.lon])).slice(0, 1000);
  }, [stops, view, lineId, routeDetail]);

  const stopColor = lineId ? lineColor : cssVar('--map-stop');
  const surface = cssVar('--surface') || '#fff';

  return (
    <div className="page with-tabs map-page">
      <div className={`map-wrap ${adsMailto() ? 'with-ads' : ''}`}>
        <MapContainer center={BARI_CENTER} zoom={14} zoomControl={false} className="map" preferCanvas>
          <BaseLayer />
          <MapEvents onView={setView} onClick={() => { setSelectedStop(null); setSelectedVehicle(null); setSponsor(null); setFollow(false); }} />
          <Fly to={flyTo} />
          {shapes.length > 0 && <FitShapes shapes={shapes} />}
          {shapes.map((s, i) => (
            <Polyline key={i} positions={s} pathOptions={{ color: lineColor, weight: 5, opacity: 0.75 }} />
          ))}
          {visibleStops.map((s) => (
            <CircleMarker
              key={s.id}
              center={[s.lat, s.lon]}
              radius={selectedStop?.id === s.id ? 9 : view.zoom >= 16 ? 6 : view.zoom === 15 ? 4.5 : 3.5}
              bubblingMouseEvents={false}
              pathOptions={{ color: surface, weight: view.zoom >= 16 ? 2 : 1, fillColor: stopColor, fillOpacity: 1 }}
              eventHandlers={{
                click: () => {
                  setStylesOpen(false);
                  setSelectedVehicle(null);
                  setFollow(false);
                  setSelectedStop(stops?.find((x) => x.id === s.id) ?? s);
                },
              }}
            />
          ))}
          {geo.position && (
            <>
              {geo.position.accuracy < 300 && (
                <Circle center={[geo.position.lat, geo.position.lon]} radius={geo.position.accuracy} pathOptions={{ color: cssVar('--map-me'), weight: 1, fillOpacity: 0.1 }} />
              )}
              <CircleMarker center={[geo.position.lat, geo.position.lon]} radius={8} pathOptions={{ color: '#fff', weight: 3, fillColor: cssVar('--map-me'), fillOpacity: 1 }} />
            </>
          )}
          {!lineId && view.zoom >= STOPS_MIN_ZOOM && (
            <SponsorMarkers sponsors={sponsors} onSelect={(sp) => { setStylesOpen(false); setSelectedStop(null); setSelectedVehicle(null); setSponsor(sp); }} />
          )}
          <BusLayer
            vehicles={shown}
            routesById={routes.byId}
            selectedId={selectedVehicle}
            follow={follow}
            onSelect={(id) => {
              setStylesOpen(false);
              setSelectedStop(null);
              setSelectedVehicle(id);
            }}
          />
        </MapContainer>

        {/* Filtri linee */}
        <div className="map-top">
          <Link to="/cerca" className="map-search">
            <Icon name="search" size={20} className="muted" />
            <span>Cerca fermata, via o linea</span>
          </Link>
          <div className="line-chips" role="toolbar" aria-label="Filtra per linea">
            {line ? (
              <div className="line-active">
                <RouteBadge label={line.shortName ?? lineId} color={line.color} textColor={line.textColor} />
                <span className="la-text">
                  <strong>{line.longName || `Linea ${line.shortName ?? lineId}`}</strong>
                  <small>{shown.length} bus in servizio</small>
                </span>
                <Link className="icon-btn small" to={lineUrl(lineId)} aria-label="Orari della linea"><Icon name="clock" size={18} /></Link>
                <button className="icon-btn small" onClick={() => setLine(null)} aria-label="Mostra tutte le linee"><Icon name="close" size={18} /></button>
              </div>
            ) : activeLines.length > 0 ? (
              activeLines.map((l) => (
                <button key={l.id} className="chip" onClick={() => setLine(l.id)} aria-label={`Linea ${l.shortName}: ${l.n} bus in servizio`}>
                  <RouteBadge label={l.shortName} color={l.color} textColor={l.textColor} size="xs" />
                  <span>{l.n} bus</span>
                </button>
              ))
            ) : (
              <span className="chip muted">{error ? error.message || 'Bus non disponibili' : loading ? 'Carico i bus…' : 'Nessun bus in servizio ora'}</span>
            )}
          </div>
          <LiveStatus count={shown.length} lastUpdate={lastUpdate} error={error} loading={loading}>
            {!lineId && view.zoom < STOPS_MIN_ZOOM && <span className="muted"> · avvicina per le fermate</span>}
          </LiveStatus>
        </div>

        <div className="map-fabs">
          <ThemeToggle className="fab-sm" />
          <button className={`fab-sm ${stylesOpen ? 'on' : ''}`} onClick={() => { setStylesOpen((o) => !o); setSelectedStop(null); setSelectedVehicle(null); }} aria-label="Stile mappa" aria-expanded={stylesOpen}>
            <Icon name="layers" size={20} />
          </button>
          <button
            className={`fab-sm ${geo.position ? 'on' : ''}`}
            aria-label="Centra sulla mia posizione"
            onClick={() => {
              geo.locate();
              if (geo.position) setFlyTo([geo.position.lat, geo.position.lon, Date.now()]);
            }}
          >
            <Icon name="locate" size={20} />
          </button>
          <InstallButton />
        </div>
        <FlyOnFirstFix position={geo.position} onFix={(p) => setFlyTo([p.lat, p.lon])} />

        <div className="map-ads"><AdsLink>Hai un'attività a Bari? <strong>Pubblicizzala qui</strong></AdsLink></div>

        {stylesOpen && <MapStyleSheet onClose={() => setStylesOpen(false)} />}

        {!selectedStop && !vehicle && !stylesOpen && !sponsor && (
          <NearbyPanel
            onFocusStop={(st) => {
              setSelectedStop(st);
              setFlyTo([st.lat, st.lon, Date.now()]);
            }}
          />
        )}

        {selectedStop && (
          <StopSheet
            key={selectedStop.id}
            stop={selectedStop}
            onClose={() => setSelectedStop(null)}
            sponsors={sponsors}
            onSponsor={(sp) => { setSelectedStop(null); setSponsor(sp); }}
            onRoute={(id) => navigate(lineUrl(id, selectedStop.id))}
          />
        )}
        {sponsor && <SponsorSheet key={sponsor.id} sponsor={sponsor} onClose={() => setSponsor(null)} />}
        {vehicle && (
          <VehicleSheet
            vehicle={vehicle}
            route={routes.byId[vehicle.routeId]}
            follow={follow}
            onFollow={() => setFollow((f) => !f)}
            onClose={() => { setSelectedVehicle(null); setFollow(false); }}
            onShowRoute={lineId === vehicle.routeId ? null : () => { setLine(vehicle.routeId); setSelectedVehicle(vehicle.id); }}
          />
        )}
      </div>
    </div>
  );
}

/** Centra la mappa sulla prima posizione ottenuta. */
function FlyOnFirstFix({ position, onFix }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (position && !done) {
      setDone(true);
      onFix(position);
    }
  }, [position, done, onFix]);
  return null;
}
