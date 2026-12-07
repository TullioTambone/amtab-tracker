import { useEffect, useMemo, useState } from 'react';
import AppBar from '../components/AppBar.jsx';
import StopRow from '../components/StopRow.jsx';
import { getAllStops } from '../lib/api.js';
import { searchStops } from '../lib/search.js';
import { sortByDistance } from '../lib/geo.js';
import { useGeolocation } from '../lib/useGeolocation.js';

export default function SearchPage() {
  const [stops, setStops] = useState(null);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState(() => sessionStorage.getItem('stopQuery') ?? '');
  const geo = useGeolocation();

  useEffect(() => {
    getAllStops().then(setStops).catch(setError);
  }, []);

  useEffect(() => {
    sessionStorage.setItem('stopQuery', query);
  }, [query]);

  const results = useMemo(() => {
    if (!stops) return [];
    const found = searchStops(stops, query);
    return geo.position ? sortByDistance(found, geo.position.lat, geo.position.lon) : found;
  }, [stops, query, geo.position]);

  const nearby = useMemo(() => {
    if (!stops || !geo.position) return [];
    return sortByDistance(stops, geo.position.lat, geo.position.lon).slice(0, 15);
  }, [stops, geo.position]);

  return (
    <div className="page">
      <AppBar title="Cerca fermata" back />
      <div className="search-box">
        <span aria-hidden>🔍</span>
        <input
          type="search"
          autoFocus
          placeholder="Cerca per nome o codice fermata…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Cerca fermata"
        />
        {query && (
          <button className="icon-btn small" aria-label="Cancella" onClick={() => setQuery('')}>
            ✕
          </button>
        )}
      </div>

      <main className="scroll">
        {error && <Empty icon="⚠️" title="Impossibile caricare le fermate" text={error.message} />}
        {!error && !stops && <div className="center"><span className="spinner" /></div>}

        {stops && !query && (
          <>
            {!geo.position && (
              <button className="btn" onClick={geo.locate} disabled={geo.pending}>
                {geo.pending ? 'Ricerca posizione…' : '📍 Mostra le fermate vicine a me'}
              </button>
            )}
            {geo.error && <p className="warn pad">{geo.error}</p>}
            {nearby.length > 0 ? (
              <>
                <h2 className="section">Fermate vicine</h2>
                <ul className="list">{nearby.map((s) => <StopRow key={s.id} stop={s} />)}</ul>
              </>
            ) : (
              <Empty icon="🔍" title="Inizia a digitare per cercare" text="Usa il nome della fermata o il codice" />
            )}
          </>
        )}

        {stops && query && results.length === 0 && (
          <Empty icon="📍" title="Nessuna fermata trovata" text="Prova a cercare con un nome diverso" />
        )}
        {stops && query && results.length > 0 && (
          <ul className="list">{results.map((s) => <StopRow key={s.id} stop={s} />)}</ul>
        )}
      </main>
    </div>
  );
}

function Empty({ icon, title, text }) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon}</div>
      <h3>{title}</h3>
      {text && <p>{text}</p>}
    </div>
  );
}
