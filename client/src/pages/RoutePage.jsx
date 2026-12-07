import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MapContainer, TileLayer, CircleMarker, Polyline, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import { useTheme } from '../theme/useTheme.js';
import { cssVar } from '../theme/cssVar.js';
import { routeColor } from '../lib/color.js';
import { MAP_TILES } from '../config.js';
import TopBar from '../components/TopBar.jsx';
import Icon from '../components/Icon.jsx';
import Empty from '../components/Empty.jsx';
import './route.css';
import RouteBadge from '../components/RouteBadge.jsx';
import { geocode, planRoute } from '../lib/api.js';
import { BARI_CENTER, formatDistance } from '../lib/geo.js';
import { formatClock, formatDelay } from '../lib/time.js';
import { decodePlace, encodePlace, formatDuration, leaveLabel, legChips, legPath } from '../lib/route.js';

const MY_POSITION = 'La mia posizione';

// Leaflet non accetta var(--x): i colori del tema si leggono al momento del disegno.
const themeColor = (name, fallback) => cssVar(name) || fallback;
const mapColor = (gtfsColor) => routeColor(gtfsColor) ?? themeColor('--primary', '#e30613');
const RECENT_KEY = 'recentPlaces';

const loadRecent = () => {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY)) ?? []; } catch { return []; }
};
function saveRecent(p) {
  if (!p || p.name === MY_POSITION) return;
  const list = [p, ...loadRecent().filter((x) => x.name !== p.name)].slice(0, 6);
  localStorage.setItem(RECENT_KEY, JSON.stringify(list));
}

function getPosition() {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new Error('Geolocalizzazione non disponibile'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude, name: MY_POSITION }),
      (e) => reject(new Error(e.code === 1 ? 'Permesso di posizione negato' : 'Posizione non disponibile')),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    );
  });
}

/** Campo "Da"/"A" con suggerimenti: posizione attuale, luoghi recenti, luoghi e fermate trovati. */
function PlaceField({ label, value, onChange, near, autoFocus, onPickOnMap }) {
  const [text, setText] = useState(value?.name ?? '');
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const inputRef = useRef(null);

  useEffect(() => { setText(value?.name ?? ''); }, [value]);

  useEffect(() => {
    const q = text.trim();
    if (!open || q.length < 3 || q === value?.name) { setResults([]); return undefined; }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      setBusy(true);
      geocode(q, { near, signal: ctrl.signal })
        .then((r) => { setResults(r); setErr(null); })
        .catch((e) => { if (e.name !== 'AbortError') setErr('Ricerca non disponibile, riprova'); })
        .finally(() => setBusy(false));
    }, 350);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [text, open, near, value?.name]);

  const choose = (p) => {
    onChange(p);
    setOpen(false);
    inputRef.current?.blur();
  };

  const useMine = async () => {
    setBusy(true);
    try { choose(await getPosition()); setErr(null); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  const recent = open && text.trim().length < 3 ? loadRecent() : [];

  return (
    <div className="place-field">
      <label>
        <span className="place-label">{label}</span>
        <input
          ref={inputRef}
          type="search"
          value={text}
          autoFocus={autoFocus}
          placeholder="Indirizzo, luogo o fermata"
          onFocus={(e) => { setOpen(true); e.target.select(); }}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onChange={(e) => { setText(e.target.value); setOpen(true); }}
          enterKeyHint="search"
          onKeyDown={(e) => { if (e.key === 'Enter' && results[0]) choose(results[0]); }}
        />
        {busy && <span className="spinner sm" aria-label="Ricerca" />}
      </label>
      {open && (
        <ul className="suggestions" role="listbox">
          <li><button type="button" onMouseDown={(e) => e.preventDefault()} onClick={useMine}><Icon name="locate" /> <span><strong>{MY_POSITION}</strong></span></button></li>
          <li><button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { setOpen(false); onPickOnMap(); }}><Icon name="map" /> <span><strong>Scegli sulla mappa</strong></span></button></li>
          {recent.map((p) => (
            <li key={`r-${p.name}`}><Suggestion p={p} icon="clock" onPick={choose} /></li>
          ))}
          {results.map((p, i) => (
            <li key={`${p.type}-${p.stopId ?? i}-${p.lat}`}><Suggestion p={p} icon={p.type === 'stop' ? 'stop' : 'near'} onPick={choose} /></li>
          ))}
          {err && <li className="warn pad">{err}</li>}
          {!busy && !err && text.trim().length >= 3 && text !== value?.name && results.length === 0 && (
            <li className="muted pad">Nessun risultato a Bari per “{text.trim()}”</li>
          )}
        </ul>
      )}
    </div>
  );
}

function Suggestion({ p, icon, onPick }) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => onPick({ lat: p.lat, lon: p.lon, name: p.name })}
    >
      <Icon name={icon} />
      <span>
        <strong>{p.name}</strong>
        {p.detail && <small>{p.detail}</small>}
      </span>
    </button>
  );
}

function FitTo({ points }) {
  const map = useMap();
  useEffect(() => {
    if (points.length === 1) map.setView(points[0], 15);
    else if (points.length > 1) map.fitBounds(points, { padding: [30, 30] });
  }, [points, map]);
  return null;
}

function MapPicker({ active, onPick }) {
  useMapEvents({ click: (e) => { if (active) onPick({ lat: e.latlng.lat, lon: e.latlng.lng, name: `Punto sulla mappa` }); } });
  return null;
}

export default function RoutePage() {
  const [params, setParams] = useSearchParams();
  const from = useMemo(() => decodePlace(params.get('da')), [params]);
  const to = useMemo(() => decodePlace(params.get('a')), [params]);
  const time = params.get('ora'); // ISO o null = adesso
  const [picking, setPicking] = useState(null); // 'da' | 'a' | null
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(0);
  const [, tick] = useState(0);
  const { theme } = useTheme();

  const update = (patch) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v); else next.delete(k);
    }
    setParams(next, { replace: true });
  };
  const setPlace = (key, p) => { saveRecent(p); update({ [key]: encodePlace(p) }); };

  // Se manca la partenza, prova con la posizione attuale (senza bloccare).
  useEffect(() => {
    if (from) return;
    getPosition().then((p) => update({ da: encodePlace(p) })).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!from || !to) { setResult(null); return undefined; }
    const ctrl = new AbortController();
    setLoading(true);
    setError(null);
    planRoute(from, to, { time, signal: ctrl.signal })
      .then((r) => { setResult(r); setSelected(0); })
      .catch((e) => { if (e.name !== 'AbortError') setError(e); })
      .finally(() => setLoading(false));
    return () => ctrl.abort();
  }, [from, to, time]);

  // "Esci tra x min" resta aggiornato
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30000);
    return () => clearInterval(t);
  }, []);

  const itineraries = result?.itineraries ?? [];
  const current = itineraries[selected];
  const mapPoints = useMemo(() => {
    if (current) return current.legs.flatMap(legPath);
    return [from, to].filter(Boolean).map((p) => [p.lat, p.lon]);
  }, [current, from, to]);

  const swap = () => update({ da: params.get('a'), a: params.get('da') });

  return (
    <div className="page with-tabs route-page">
      <TopBar title="Come arrivo?" subtitle="Bus AMTAB e tratti a piedi" />

      <form className="route-form" onSubmit={(e) => e.preventDefault()}>
        <div className="route-fields">
          <PlaceField label="Da" value={from} onChange={(p) => setPlace('da', p)} near={from ?? to} onPickOnMap={() => setPicking('da')} />
          <PlaceField label="A" value={to} onChange={(p) => setPlace('a', p)} near={from} autoFocus={!to} onPickOnMap={() => setPicking('a')} />
        </div>
        <button type="button" className="icon-btn swap" aria-label="Inverti partenza e arrivo" onClick={swap}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 4v16 M3 8l4-4 4 4 M17 20V4 M13 16l4 4 4-4" /></svg>
        </button>
        <div className="route-when">
          <select
            aria-label="Quando"
            value={time ? 'at' : 'now'}
            onChange={(e) => update({ ora: e.target.value === 'now' ? null : new Date(Date.now() + 15 * 60000).toISOString() })}
          >
            <option value="now">Parti adesso</option>
            <option value="at">Parti alle…</option>
          </select>
          {time && (
            <input
              type="datetime-local"
              aria-label="Orario di partenza"
              value={toLocalInput(time)}
              onChange={(e) => e.target.value && update({ ora: new Date(e.target.value).toISOString() })}
            />
          )}
        </div>
      </form>

      <div className="map-wrap route-map">
        <MapContainer center={BARI_CENTER} zoom={13} zoomControl={false} className="map">
          <TileLayer key={theme} url={MAP_TILES[theme].url} attribution={MAP_TILES[theme].attribution} maxZoom={20} />
          <FitTo points={mapPoints} />
          <MapPicker active={!!picking} onPick={(p) => { setPlace(picking, p); setPicking(null); }} />
          {current?.legs.map((l, i) => (
            <Polyline
              key={i}
              positions={legPath(l)}
              pathOptions={l.mode === 'bus'
                ? { color: mapColor(l.routeColor), weight: 6, opacity: 0.9 }
                : { color: themeColor('--text-2', '#5f6368'), weight: 4, dashArray: '4 8', opacity: 0.9 }}
            />
          ))}
          {current?.legs.filter((l) => l.mode === 'bus').flatMap((l) => [l.from, l.to]).map((s, i) => (
            <CircleMarker key={`s${i}`} center={[s.lat, s.lon]} radius={5} pathOptions={{ color: themeColor('--surface', '#fff'), weight: 2, fillColor: themeColor('--text', '#15171a'), fillOpacity: 1 }}>
              <Tooltip>{s.name}</Tooltip>
            </CircleMarker>
          ))}
          {from && <CircleMarker center={[from.lat, from.lon]} radius={8} pathOptions={{ color: '#fff', weight: 3, fillColor: themeColor('--map-me', '#1a73e8'), fillOpacity: 1 }} />}
          {to && <CircleMarker center={[to.lat, to.lon]} radius={9} pathOptions={{ color: '#fff', weight: 3, fillColor: themeColor('--primary', '#e30613'), fillOpacity: 1 }} />}
        </MapContainer>
        {picking && (
          <div className="map-hint pick">
            Tocca la mappa per scegliere {picking === 'da' ? 'la partenza' : 'l\'arrivo'}
            <button type="button" onClick={() => setPicking(null)}>Annulla</button>
          </div>
        )}
      </div>

      <main className="scroll route-results">
        {!to && <Empty icon="search" title="Dove vuoi andare?" text="Scrivi un indirizzo, un luogo (es. Teatro Petruzzelli) o una fermata." />}
        {to && !from && <Empty icon="locate" title="Da dove parti?" text="Attiva la posizione o scrivi un punto di partenza." />}
        {loading && <div className="center"><span className="spinner" /></div>}
        {error && !loading && <Empty icon="refresh" title="Calcolo non riuscito" text={error.message.includes('503') ? 'Gli orari si stanno caricando, riprova tra poco.' : 'Controlla la connessione e riprova.'} />}
        {result && !loading && itineraries.length === 0 && (
          <Empty icon="clock" title="Nessun bus disponibile" text={result.hasService ? 'A quest\'ora non ci sono bus utili: prova a cambiare orario.' : 'Non ci sono orari AMTAB per questa data.'} />
        )}

        {!loading && itineraries.length > 0 && (
          <ul className="itineraries">
            {itineraries.map((it, i) => (
              <li key={i}>
                <ItineraryCard it={it} selected={i === selected} onSelect={() => setSelected(i)} />
                {i === selected && <ItineraryDetails it={it} />}
              </li>
            ))}
          </ul>
        )}
        {result && <p className="legend">Orari programmati AMTAB; i ritardi live compaiono quando disponibili. Ricerca luoghi © OpenStreetMap.</p>}
      </main>
    </div>
  );
}

function ItineraryCard({ it, selected, onSelect }) {
  const chips = legChips(it);
  const firstBus = it.legs.find((l) => l.mode === 'bus');
  return (
    <button type="button" className={`itinerary ${selected ? 'selected' : ''}`} onClick={onSelect} aria-expanded={selected}>
      <div className="it-top">
        <strong className="it-times">{formatClock(it.departureTime)} → {formatClock(it.arrivalTime)}</strong>
        <strong className="it-dur">{formatDuration(it.durationSec)}</strong>
      </div>
      <div className="it-chips">
        {chips.map((c, i) => (
          <span key={i} className="chip-wrap">
            {i > 0 && <Icon name="chevron" size={14} className="chev" />}
            {c.kind === 'bus'
              ? <RouteBadge label={c.label} color={c.color} size="sm" />
              : <span className="walk-chip"><Icon name="walk" size={16} />{c.min}′</span>}
          </span>
        ))}
      </div>
      <div className="it-meta">
        <span>{leaveLabel(it.departureTime, formatClock)}</span>
        {firstBus && <span>· bus alle {formatClock(firstBus.departureTime)} da {firstBus.from.name}</span>}
        {it.walkOnly && <span>· solo a piedi</span>}
        {firstBus?.realtime?.delaySec != null && (
          <span className={firstBus.realtime.delaySec > 60 ? 'late' : 'live'}>
            <span className="live-dot" />{formatDelay(firstBus.realtime.delaySec)}
          </span>
        )}
      </div>
    </button>
  );
}

function ItineraryDetails({ it }) {
  return (
    <ol className="steps">
      {it.legs.map((l, i) => (l.mode === 'walk' ? (
        <li key={i} className="step step-walk">
          <span className="step-icon"><Icon name="walk" /></span>
          <div>
            <strong>Cammina {formatDistance(l.distanceM)}</strong> fino a {l.to.stopId ? <>fermata <em>{l.to.name}</em></> : l.to.name}
            <small>circa {formatDuration(l.durationSec)}</small>
          </div>
        </li>
      ) : (
        <li key={i} className="step step-bus" style={{ '--line': routeColor(l.routeColor) ?? 'var(--primary)' }}>
          <span className="step-icon"><RouteBadge label={l.routeShortName} color={l.routeColor} size="sm" /></span>
          <div>
            <strong>{formatClock(l.departureTime)} · {l.from.name}</strong>
            <span>Linea {l.routeShortName}{l.headsign ? ` direzione ${l.headsign}` : ''}</span>
            {l.realtime?.delaySec != null && (
              <small className={l.realtime.delaySec > 60 ? 'late' : 'live'}><span className="live-dot" />Live: {formatDelay(l.realtime.delaySec)}</small>
            )}
            <details>
              <summary>{l.numStops} {l.numStops === 1 ? 'fermata' : 'fermate'} · {formatDuration(l.durationSec)}</summary>
              <ul className="mini-stops">
                {l.stops.slice(1, -1).map((s) => <li key={s.stopId}>{formatClock(s.time)} {s.name}</li>)}
              </ul>
            </details>
            <strong>{formatClock(l.arrivalTime)} · scendi a {l.to.name}</strong>
          </div>
        </li>
      )))}
      <li className="step step-end">
        <span className="step-icon"><Icon name="near" /></span>
        <div><strong>{formatClock(it.arrivalTime)} · arrivo</strong>{it.legs.at(-1)?.to?.name && <small>{it.legs.at(-1).to.name}</small>}</div>
      </li>
    </ol>
  );
}


/** ISO -> valore per <input type="datetime-local"> nell'ora locale del dispositivo. */
function toLocalInput(iso) {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
