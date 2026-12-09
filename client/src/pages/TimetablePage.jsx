import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import TopBar from '../components/TopBar.jsx';
import RouteBadge from '../components/RouteBadge.jsx';
import Icon from '../components/Icon.jsx';
import Empty from '../components/Empty.jsx';
import BaseLayer from '../components/BaseLayer.jsx';
import BusLayer from '../components/BusLayer.jsx';
import { MapContainer, CircleMarker, Polyline } from 'react-leaflet';
import FitShapes from '../components/FitShapes.jsx';
import { useRoutes, useNow } from '../lib/hooks.js';
import { getRoute, getTimetable } from '../lib/api.js';
import { useLiveVehicles } from '../lib/useLiveVehicles.js';
import { routeColor } from '../lib/color.js';
import { cssVar } from '../theme/cssVar.js';
import { BARI_CENTER } from '../lib/geo.js';

const pad = (n) => String(n).padStart(2, '0');
const todayYmd = (d = new Date()) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
const toInput = (ymd) => `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`;
// Orari GTFS: secondi dall'inizio del giorno di servizio, possono superare le 24:00.
const hhmm = (s) => `${pad(Math.floor(s / 3600) % 24)}:${pad(Math.floor(s / 60) % 60)}`;
/** Pagina della linea (mappa e orari), opzionalmente già sulla fermata `stopId`. */
export const lineUrl = (routeId, stopId) => `/orari?linea=${encodeURIComponent(routeId)}${stopId ? `&fermata=${encodeURIComponent(stopId)}` : ''}`;
const lineName = (r) => String(r.shortName).replace(/\/$/, '');

export default function TimetablePage() {
  const routes = useRoutes();
  const [params, setParams] = useSearchParams();
  const lineId = params.get('linea');
  const date = params.get('data') ?? todayYmd();
  // Scegliere la linea aggiunge una voce di cronologia (il tasto indietro torna all'elenco), il resto no.
  const set = (patch) => setParams((p) => {
    for (const [k, v] of Object.entries(patch)) v == null ? p.delete(k) : p.set(k, v);
    return p;
  }, { replace: !('linea' in patch) });

  const [tt, setTt] = useState({ data: null, error: null });
  useEffect(() => {
    if (!lineId) return undefined;
    const ac = new AbortController();
    setTt({ data: null, error: null });
    getTimetable(lineId, date, { signal: ac.signal })
      .then((data) => setTt({ data, error: null }))
      .catch((error) => error.name !== 'AbortError' && setTt({ data: null, error }));
    return () => ac.abort();
  }, [lineId, date]);

  const [detail, setDetail] = useState(null);
  useEffect(() => {
    setDetail(null);
    if (!lineId) return undefined;
    const ac = new AbortController();
    getRoute(lineId, { signal: ac.signal }).then(setDetail).catch(() => {});
    return () => ac.abort();
  }, [lineId]);
  const { vehicles } = useLiveVehicles();
  const buses = vehicles.filter((v) => v.routeId === lineId);

  const route = routes.byId[lineId];
  const dirs = tt.data?.directions ?? [];
  const fermata = params.get('fermata');
  // Senza direzione scelta: quella che passa dalla fermata richiesta (es. arrivando dalla pagina fermata).
  const dir = dirs.find((d) => String(d.id) === params.get('dir'))
    ?? (fermata && dirs.find((d) => d.stops.some((s) => s.id === fermata)))
    ?? dirs[0];
  const stopIdx = Math.max(0, dir?.stops.findIndex((s) => s.id === fermata) ?? 0);
  const times = useMemo(
    () => (dir ? dir.trips.map((row) => row[stopIdx]).filter((t) => t !== null).sort((a, b) => a - b) : []),
    [dir, stopIdx],
  );

  const now = useNow(60000);
  const d = new Date(now);
  const nowS = date === todayYmd(d) ? d.getHours() * 3600 + d.getMinutes() * 60 : null;
  const nextIdx = nowS === null ? -1 : times.findIndex((t) => t >= nowS);

  if (!lineId) {
    return (
      <div className="page with-tabs">
        <TopBar title="Orari" subtitle="Scegli una linea" />
        <main className="scroll content">
          {routes.list.length === 0 ? <Empty icon="clock" title="Carico le linee…" /> : (
            <div className="badge-grid">
              {routes.list.map((r) => (
                <RouteBadge key={r.id} label={r.shortName} color={r.color} textColor={r.textColor} size="lg" onClick={() => set({ linea: r.id })} />
              ))}
            </div>
          )}
        </main>
      </div>
    );
  }

  return (
    <div className="page with-tabs">
      <TopBar title={route ? `Linea ${lineName(route)}` : 'Orari'} subtitle={route?.longName} back />
      <main className="scroll content">
        <LineMap detail={detail} dir={dir} stopIdx={stopIdx} buses={buses} routesById={routes.byId} onStop={(id) => set({ fermata: id })} />
        {dirs.length > 1 && (
          <div className="segmented" role="group" aria-label="Direzione">
            {dirs.map((x) => (
              <button key={x.id} className={x === dir ? 'on' : ''} onClick={() => set({ dir: x.id, fermata: null })}>
                → {x.headsign}
              </button>
            ))}
          </div>
        )}
        <div className="tt-controls">
          <select aria-label="Fermata" value={dir?.stops[stopIdx]?.id ?? ''} onChange={(e) => set({ fermata: e.target.value })} disabled={!dir}>
            {dir?.stops.map((s, i) => <option key={s.id} value={s.id}>{i + 1}. {s.name}</option>)}
          </select>
          <input
            type="date"
            aria-label="Data"
            value={toInput(date)}
            min={tt.data?.validFrom ? toInput(tt.data.validFrom) : undefined}
            max={tt.data?.validTo ? toInput(tt.data.validTo) : undefined}
            onChange={(e) => set({ data: e.target.value ? e.target.value.replaceAll('-', '') : null })}
          />
        </div>

        {tt.error && <Empty icon="clock" title="Orario non disponibile" text={tt.error.message} />}
        {!tt.data && !tt.error && <Empty icon="clock" title="Carico l'orario…" />}
        {tt.data && times.length === 0 && <Empty icon="clock" title="Nessuna corsa in questa data" text="Prova un altro giorno." />}
        {times.length > 0 && (
          <section>
            <h2 className="section-title small"><Icon name="clock" size={16} /> {times.length} passaggi</h2>
            <div className="tt-grid">
              {times.map((t, i) => (
                <span key={i} className={i === nextIdx ? 'next' : nextIdx > i || (nowS !== null && nextIdx < 0) ? 'past' : ''}>{hhmm(t)}</span>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

/** Percorso della linea, fermate della direzione scelta (tocca per vederne gli orari) e bus in servizio. */
function LineMap({ detail, dir, stopIdx, buses, routesById, onStop }) {
  const color = routeColor(detail?.color) ?? cssVar('--primary');
  const surface = cssVar('--surface') || '#fff';
  const coords = new Map((detail?.stops ?? []).map((s) => [s.id, s]));
  const shapes = detail?.shapes ?? [];
  return (
    <div className="line-map card">
      <MapContainer center={BARI_CENTER} zoom={13} zoomControl={false} attributionControl={false} className="map" preferCanvas>
        <BaseLayer />
        {shapes.length > 0 && <FitShapes shapes={shapes} />}
        {shapes.map((sh, i) => <Polyline key={i} positions={sh} pathOptions={{ color, weight: 5, opacity: 0.75 }} />)}
        {dir?.stops.map((s, i) => {
          const c = coords.get(s.id);
          if (!c) return null;
          const on = i === stopIdx;
          return (
            <CircleMarker
              key={s.id}
              center={[c.lat, c.lon]}
              radius={on ? 9 : 5}
              bubblingMouseEvents={false}
              pathOptions={{ color: surface, weight: 2, fillColor: on ? cssVar('--text') : color, fillOpacity: 1 }}
              eventHandlers={{ click: () => onStop(s.id) }}
            />
          );
        })}
        <BusLayer vehicles={buses} routesById={routesById} selectedId={null} onSelect={() => {}} follow={false} />
      </MapContainer>
    </div>
  );
}
