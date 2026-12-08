import { useEffect, useRef, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import { geocode } from '../../lib/api.js';

export const MY_POSITION = 'La mia posizione';
const RECENT_KEY = 'recentPlaces';

export const loadRecent = () => {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY)) ?? []; } catch { return []; }
};
export function saveRecent(p) {
  if (!p || p.name === MY_POSITION || p.name === 'Punto sulla mappa') return;
  const list = [p, ...loadRecent().filter((x) => x.name !== p.name)].slice(0, 6);
  localStorage.setItem(RECENT_KEY, JSON.stringify(list));
}

export function getPosition() {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new Error('Geolocalizzazione non disponibile'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude, name: MY_POSITION }),
      (e) => reject(new Error(e.code === 1 ? 'Permesso di posizione negato' : 'Posizione non disponibile')),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    );
  });
}

/** Campo "Da"/"A" con suggerimenti: posizione attuale, mappa, luoghi recenti, luoghi e fermate trovati. */
export default function PlaceField({ label, value, onChange, near, autoFocus, onPickOnMap, placeholder }) {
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
    }, 250); // breve pausa: le vie arrivano dall'indice locale, il servizio esterno solo col civico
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
  const keep = (e) => e.preventDefault(); // non perdere il focus prima del click

  return (
    <div className="rp-field">
      <label>
        <span className="rp-field-label">{label}</span>
        <input
          ref={inputRef}
          type="search"
          value={text}
          autoFocus={autoFocus}
          placeholder={placeholder ?? 'Indirizzo, luogo o fermata'}
          onFocus={(e) => { setOpen(true); e.target.select(); }}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onChange={(e) => { setText(e.target.value); setOpen(true); }}
          enterKeyHint="search"
          onKeyDown={(e) => { if (e.key === 'Enter' && results[0]) choose(results[0]); }}
        />
        {busy && <span className="spinner sm" aria-label="Ricerca" />}
      </label>
      {open && (
        <ul className="rp-suggestions" role="listbox">
          <li><button type="button" onMouseDown={keep} onClick={useMine}><Icon name="locate" /><span><strong>{MY_POSITION}</strong></span></button></li>
          <li><button type="button" onMouseDown={keep} onClick={() => { setOpen(false); onPickOnMap(); }}><Icon name="map" /><span><strong>Scegli sulla mappa</strong></span></button></li>
          {recent.map((p) => <li key={`r-${p.name}`}><Suggestion p={p} icon="clock" onPick={choose} /></li>)}
          {results.map((p, i) => (
            <li key={`${p.type}-${p.stopId ?? i}-${p.lat}`}><Suggestion p={p} icon={p.type === 'stop' ? 'stop' : 'near'} onPick={choose} /></li>
          ))}
          {err && <li className="warn rp-pad">{err}</li>}
          {!busy && !err && text.trim().length >= 3 && text !== value?.name && results.length === 0 && (
            <li className="rp-muted rp-pad">Nessun risultato a Bari per “{text.trim()}”</li>
          )}
        </ul>
      )}
    </div>
  );
}

function Suggestion({ p, icon, onPick }) {
  return (
    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onPick({ lat: p.lat, lon: p.lon, name: p.name })}>
      <Icon name={icon} />
      <span>
        <strong>{p.name}</strong>
        {p.detail && <small>{p.detail}</small>}
      </span>
    </button>
  );
}
