import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MapContainer, useMapEvents } from 'react-leaflet';
import Icon from '../../components/Icon.jsx';
import BaseLayer from '../../components/BaseLayer.jsx';
import Empty from '../../components/Empty.jsx';
import PlaceField, { MY_POSITION, saveRecent } from './PlaceField.jsx';
import RouteLayers, { FitTo, StopsLayer } from './RouteLayers.jsx';
import Sheet from './Sheet.jsx';
import NavView from './NavView.jsx';
import { ItineraryCard, ItineraryDetails } from './Itinerary.jsx';
import { useRouteLive } from './useRouteLive.js';
import { useWalkPaths } from './useWalkPaths.js';
import { planRoute } from '../../lib/api.js';
import { useLiveVehicles } from '../../lib/useLiveVehicles.js';
import { useGeolocation } from '../../lib/useGeolocation.js';
import { useNow } from '../../lib/hooks.js';
import { BARI_CENTER } from '../../lib/geo.js';
import { formatClock } from '../../lib/time.js';
import { decodePlace, encodePlace, itineraryTags, legPath } from '../../lib/route.js';
import './route.css';

const NAV_KEY = 'routeNav';

function MapPicker({ active, onPick }) {
  useMapEvents({ click: (e) => { if (active) onPick({ lat: e.latlng.lat, lon: e.latlng.lng, name: 'Punto sulla mappa' }); } });
  return null;
}

export default function RoutePage() {
  const [params, setParams] = useSearchParams();
  const from = useMemo(() => decodePlace(params.get('da')), [params]);
  const to = useMemo(() => decodePlace(params.get('a')), [params]);
  const time = params.get('ora'); // ISO o null = adesso
  const navigating = params.get('vai') === '1';

  const update = (patch, opts = { replace: true }) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k); }
    setParams(next, opts);
  };

  // Guida avviata: l'itinerario scelto è salvato, così sopravvive a un ricaricamento.
  const navItinerary = useMemo(() => {
    if (!navigating) return null;
    try { return JSON.parse(sessionStorage.getItem(NAV_KEY)); } catch { return null; }
  }, [navigating]);

  if (navigating && navItinerary) {
    return <NavView itinerary={navItinerary} onExit={() => { sessionStorage.removeItem(NAV_KEY); sessionStorage.removeItem('routeNavStep'); update({ vai: null }); }} />;
  }
  return <Planner from={from} to={to} time={time} update={update} />;
}

function Planner({ from, to, time, update }) {
  const [editing, setEditing] = useState(!to);
  const [picking, setPicking] = useState(null); // 'da' | 'a' | null
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(0);
  const [snap, setSnap] = useState('half');
  const { vehicles } = useLiveVehicles();
  useNow(30000); // aggiorna "Esci tra x min"

  const setPlace = (key, p) => {
    saveRecent(p);
    update({ [key]: encodePlace(p) });
    const other = key === 'da' ? to : from;
    if (other) setEditing(false);
  };

  // Partenza di default: la posizione del telefono. Usa la posizione condivisa con la mappa
  // (immediata se già attiva) e chiede il permesso se serve; si ferma se l'utente sceglie
  // un'altra partenza prima che arrivi.
  const geo = useGeolocation();
  const autoFrom = useRef(!from);
  useEffect(() => {
    if (autoFrom.current) geo.locate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (from) autoFrom.current = false;
    if (!autoFrom.current || !geo.position) return;
    autoFrom.current = false;
    update({ da: encodePlace({ lat: geo.position.lat, lon: geo.position.lon, name: MY_POSITION }) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo.position, from]);
  const fromPlaceholder = !from && autoFrom.current && geo.pending ? 'Cerco la tua posizione…' : undefined;

  useEffect(() => {
    if (!from || !to) { setResult(null); return undefined; }
    const ctrl = new AbortController();
    setLoading(true);
    setError(null);
    planRoute(from, to, { time, signal: ctrl.signal })
      .then((r) => { setResult(r); setSelected(0); setSnap('half'); })
      .catch((e) => { if (e.name !== 'AbortError') setError(e); })
      .finally(() => setLoading(false));
    return () => ctrl.abort();
  }, [from, to, time]);

  const itineraries = result?.itineraries ?? [];
  const tags = useMemo(() => itineraryTags(itineraries), [itineraries]);
  const current = itineraries[selected];
  const { byTrip } = useRouteLive(current, { enabled: !!current });
  const drawn = useWalkPaths(current); // tratti a piedi lungo le strade, solo per il disegno

  const mapPoints = useMemo(() => {
    if (!current) return [from, to].filter(Boolean).map((p) => [p.lat, p.lon]);
    const pts = current.legs.flatMap(legPath);
    // Include il primo bus in arrivo, così si vede da dove sta arrivando.
    const firstBus = current.legs.find((l) => l.mode === 'bus');
    const v = firstBus && byTrip.get(firstBus.tripId);
    if (v?.vehicle && v.status === 'approaching') pts.push([v.vehicle.lat, v.vehicle.lon]);
    return pts;
  }, [current, from, to, byTrip]);
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  // Da 900px in su le soluzioni stanno in un pannello a sinistra (vedi route.css).
  const wide = typeof window !== 'undefined' && window.matchMedia('(min-width: 900px)').matches;
  const padBottom = wide ? 40 : snap === 'peek' ? 150 : snap === 'half' ? Math.round(vh * 0.48) + 20 : 40;
  const padLeft = wide && to ? 450 : 30;

  const start = (it) => {
    sessionStorage.setItem(NAV_KEY, JSON.stringify(it));
    sessionStorage.removeItem('routeNavStep');
    // Il permesso per l'avviso "scendi alla prossima" va chiesto con un gesto dell'utente.
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
    update({ vai: '1' }, { replace: false });
  };

  const sheetHeader = (
    <div className="rp-sheet-head">
      {loading ? <span><span className="spinner sm" /> Calcolo il percorso…</span>
        : itineraries.length > 0 ? <span><strong>{itineraries.length} soluzioni</strong> · {time ? `partenza ${formatClock(time)}` : 'partenza adesso'}</span>
          : <span>{to ? 'Percorso' : 'Dove vuoi andare?'}</span>}
    </div>
  );

  return (
    <div className="page with-tabs rp">
      <div className="rp-map">
        <MapContainer center={BARI_CENTER} zoom={13} zoomControl={false} className="map" preferCanvas>
          <BaseLayer />
          <FitTo points={mapPoints} padTop={editing && !wide ? 200 : 80} padBottom={padBottom} padLeft={padLeft} />
          <StopsLayer />
          <MapPicker active={!!picking} onPick={(p) => { setPlace(picking, p); setPicking(null); }} />
          <RouteLayers itinerary={loading ? null : drawn} from={from} to={to} vehicles={vehicles} liveByTrip={byTrip} allBuses={loading || !current} />
        </MapContainer>
        {picking && (
          <div className="rp-pick">
            Tocca la mappa per scegliere {picking === 'da' ? 'la partenza' : "l'arrivo"}
            <button type="button" onClick={() => setPicking(null)}>Annulla</button>
          </div>
        )}
      </div>

      <div className={`rp-search ${editing ? 'open' : ''}`}>
        {editing || !from || !to ? (
          <form className="rp-form" onSubmit={(e) => e.preventDefault()}>
            <div className="rp-fields">
              <PlaceField label="Da" value={from} placeholder={fromPlaceholder} onChange={(p) => setPlace('da', p)} near={from ?? to} onPickOnMap={() => { setPicking('da'); setEditing(false); }} />
              <PlaceField label="A" value={to} onChange={(p) => setPlace('a', p)} near={from} autoFocus={!to} onPickOnMap={() => { setPicking('a'); setEditing(false); }} />
            </div>
            <button type="button" className="icon-btn rp-swap" aria-label="Inverti partenza e arrivo" onClick={() => update({ da: encodePlace(to), a: encodePlace(from) })}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 4v16 M3 8l4-4 4 4 M17 20V4 M13 16l4 4 4-4" /></svg>
            </button>
            <div className="rp-when">
              <select aria-label="Quando" value={time ? 'at' : 'now'} onChange={(e) => update({ ora: e.target.value === 'now' ? null : new Date(Date.now() + 15 * 60000).toISOString() })}>
                <option value="now">Parti adesso</option>
                <option value="at">Parti alle…</option>
              </select>
              {time && (
                <input type="datetime-local" aria-label="Orario di partenza" value={toLocalInput(time)} onChange={(e) => e.target.value && update({ ora: new Date(e.target.value).toISOString() })} />
              )}
              {from && to && <button type="button" className="btn ghost rp-done" onClick={() => setEditing(false)}>Fatto</button>}
            </div>
          </form>
        ) : (
          <button type="button" className="rp-summary" onClick={() => setEditing(true)} aria-label="Modifica partenza, arrivo e orario">
            <span className="rp-summary-dots" aria-hidden="true"><i /><i /></span>
            <span className="rp-summary-text">
              <span>{from.name ?? 'Partenza'}</span>
              <strong>{to.name ?? 'Destinazione'}</strong>
            </span>
            <span className="rp-summary-when">{time ? formatClock(time) : 'Adesso'}</span>
            <Icon name="search" size={18} />
          </button>
        )}
      </div>

      {to && (
        <Sheet snap={snap} onSnap={setSnap} header={sheetHeader}>
          {!from && <Empty icon="locate" title="Da dove parti?" text="Attiva la posizione o scrivi un punto di partenza." />}
          {error && !loading && <Empty icon="refresh" title="Calcolo non riuscito" text={error.status === 503 ? 'Gli orari si stanno caricando, riprova tra poco.' : 'Controlla la connessione e riprova.'} />}
          {result && !loading && itineraries.length === 0 && (
            <Empty icon="clock" title="Nessun bus disponibile" text={result.hasService ? "A quest'ora non ci sono bus utili: prova a cambiare orario." : 'Non ci sono orari AMTAB per questa data.'} />
          )}
          {!loading && itineraries.length > 0 && (
            <ul className="rp-list">
              {itineraries.map((it, i) => (
                <li key={i}>
                  <ItineraryCard it={it} tags={tags[i]} selected={i === selected} live={i === selected ? byTrip : null} onSelect={() => { setSelected(i); if (snap === 'peek') setSnap('half'); }} />
                  {i === selected && <ItineraryDetails it={it} live={byTrip} onStart={it.walkOnly ? null : () => start(it)} />}
                </li>
              ))}
            </ul>
          )}
          {result && <p className="legend rp-pad">Orari AMTAB con ritardi live quando disponibili. Ricerca luoghi e percorsi a piedi © <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">OpenStreetMap</a>, routing FOSSGIS.</p>}
        </Sheet>
      )}
      {!to && !editing && <div />}
    </div>
  );
}

/** ISO -> valore per <input type="datetime-local"> nell'ora locale del dispositivo. */
function toLocalInput(iso) {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
