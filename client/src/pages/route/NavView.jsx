import { useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, CircleMarker, Circle, useMap } from 'react-leaflet';
import Icon from '../../components/Icon.jsx';
import BaseLayer from '../../components/BaseLayer.jsx';
import RouteBadge from '../../components/RouteBadge.jsx';
import RouteLayers, { FitTo } from './RouteLayers.jsx';
import { useRouteLive } from './useRouteLive.js';
import { useWalkPaths } from './useWalkPaths.js';
import { useLiveVehicles } from '../../lib/useLiveVehicles.js';
import { useNow } from '../../lib/hooks.js';
import { cssVar } from '../../theme/cssVar.js';
import { BARI_CENTER, formatDistance } from '../../lib/geo.js';
import { formatClock, formatDelay } from '../../lib/time.js';
import { buildSteps, distanceM, formatDuration, legPath, liveText, shouldAdvance } from '../../lib/route.js';

const STEP_KEY = 'routeNavStep';
const ALERT_STOPS = 1; // avvisa quando manca questa quantità di fermate alla discesa
const ALERT_M = 350; // ...oppure quando sei a meno di questi metri dalla fermata di discesa

/** Posizione continua dell'utente (solo mentre la guida è aperta). */
function useWatchPosition() {
  const [pos, setPos] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (!('geolocation' in navigator)) { setError('Geolocalizzazione non disponibile'); return undefined; }
    const id = navigator.geolocation.watchPosition(
      (p) => { setPos({ lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy }); setError(null); },
      (e) => setError(e.code === 1 ? 'Permesso di posizione negato' : 'Posizione non disponibile'),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);
  return { pos, error };
}

/** Tiene lo schermo acceso durante la guida, dove il browser lo permette. */
function useWakeLock() {
  useEffect(() => {
    let lock = null;
    let stop = false;
    const req = async () => {
      try { if ('wakeLock' in navigator && document.visibilityState === 'visible') lock = await navigator.wakeLock.request('screen'); } catch { /* non supportato o negato */ }
    };
    req();
    const onVis = () => { if (!stop && document.visibilityState === 'visible') req(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { stop = true; document.removeEventListener('visibilitychange', onVis); lock?.release?.().catch(() => {}); };
  }, []);
}

function alertUser(title, body) {
  try { navigator.vibrate?.([250, 120, 250, 120, 400]); } catch { /* ignora */ }
  try {
    if ('Notification' in window && Notification.permission === 'granted') {
      navigator.serviceWorker?.getRegistration?.().then((reg) => {
        if (reg?.showNotification) reg.showNotification(title, { body, tag: 'route-alight', renotify: true });
        else new Notification(title, { body, tag: 'route-alight' });
      });
    }
  } catch { /* ignora */ }
}

function Follow({ pos, enabled }) {
  const map = useMap();
  useEffect(() => {
    if (enabled && pos) map.panTo([pos.lat, pos.lon], { animate: true });
  }, [pos, enabled, map]);
  return null;
}

export default function NavView({ itinerary, onExit }) {
  const steps = useMemo(() => buildSteps(itinerary), [itinerary]);
  const [idx, setIdx] = useState(() => Math.min(Number(sessionStorage.getItem(STEP_KEY)) || 0, steps.length - 1));
  const [follow, setFollow] = useState(true);
  const [banner, setBanner] = useState(null);
  const alerted = useRef(new Set());
  const { pos, error: posError } = useWatchPosition();
  const { byTrip } = useRouteLive(itinerary);
  const drawn = useWalkPaths(itinerary); // tratti a piedi lungo le strade, solo per il disegno
  const { vehicles } = useLiveVehicles();
  const now = useNow(10000);
  useWakeLock();

  useEffect(() => { sessionStorage.setItem(STEP_KEY, String(idx)); }, [idx]);

  const step = steps[idx];
  const leg = itinerary.legs[step.legIndex];
  const live = leg?.mode === 'bus' ? byTrip.get(leg.tripId) : null;

  // Avanzamento automatico in base a posizione e bus live.
  useEffect(() => {
    if (shouldAdvance(step, leg, { position: pos, live })) setIdx((i) => Math.min(i + 1, steps.length - 1));
  }, [step, leg, pos, live, steps.length]);

  // Avviso prima della fermata di discesa.
  useEffect(() => {
    if (step.kind !== 'ride' || alerted.current.has(idx)) return;
    const nearByStops = live?.status === 'riding' && live.stopsToAlight != null && live.stopsToAlight <= ALERT_STOPS;
    const nearByPos = pos && distanceM(pos, leg.to) <= ALERT_M;
    if (nearByStops || nearByPos) {
      alerted.current.add(idx);
      const msg = `Prenota la fermata: scendi a ${leg.to.name}`;
      setBanner(msg);
      alertUser('Stai per arrivare', msg);
    }
  }, [step.kind, idx, live, pos, leg]);

  // Inquadra la tappa corrente; mentre aspetti, anche il bus in arrivo (solo la prima volta che compare,
  // per non spostare la mappa a ogni aggiornamento).
  const hasBus = step.kind === 'wait' && !!live?.vehicle;
  const busRef = useRef(null);
  if (hasBus && !busRef.current) busRef.current = [live.vehicle.lat, live.vehicle.lon];
  if (!hasBus) busRef.current = null;
  const legPoints = useMemo(() => {
    const drawnLeg = drawn.legs[step.legIndex];
    const pts = drawnLeg ? legPath(drawnLeg) : [];
    return busRef.current ? [...pts, busRef.current] : pts;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawn, step.legIndex, hasBus]);
  const surface = cssVar('--surface') || '#fff';

  return (
    <div className="page rp-nav">
      <div className="rp-nav-card" aria-live="polite">
        <Instruction step={step} leg={leg} live={live} next={itinerary.legs[step.legIndex + 1]} pos={pos} now={now} />
        {banner && (
          <div className="rp-banner" role="alert">
            <Icon name="stop" size={18} /> {banner}
            <button type="button" onClick={() => setBanner(null)} aria-label="Chiudi"><Icon name="close" size={16} /></button>
          </div>
        )}
        {posError && <small className="warn">{posError}: avanza i passi a mano.</small>}
      </div>

      <div className="map-wrap rp-nav-map">
        <MapContainer center={BARI_CENTER} zoom={15} zoomControl={false} className="map">
          <BaseLayer />
          <FitTo points={legPoints} padTop={20} padBottom={20} />
          <RouteLayers itinerary={drawn} activeLeg={step.legIndex} vehicles={vehicles} liveByTrip={byTrip} selectedVehicleId={live?.vehicle?.id} />
          {pos && <Circle center={[pos.lat, pos.lon]} radius={pos.accuracy ?? 0} pathOptions={{ color: cssVar('--map-me') || '#1a73e8', weight: 0, fillOpacity: 0.12 }} />}
          {pos && <CircleMarker center={[pos.lat, pos.lon]} radius={8} pathOptions={{ color: surface, weight: 3, fillColor: cssVar('--map-me') || '#1a73e8', fillOpacity: 1 }} />}
          <Follow pos={pos} enabled={follow} />
        </MapContainer>
        <button type="button" className={`fab-sm rp-follow ${follow ? 'on' : ''}`} onClick={() => setFollow((f) => !f)} aria-pressed={follow} aria-label="Segui la mia posizione">
          <Icon name="locate" />
        </button>
      </div>

      <footer className="rp-nav-bar">
        <button type="button" className="icon-btn" onClick={() => setIdx((i) => Math.max(0, i - 1))} disabled={idx === 0} aria-label="Passo precedente">
          <Icon name="back" />
        </button>
        <div className="rp-dots" aria-label={`Passo ${idx + 1} di ${steps.length}`}>
          {steps.map((s, i) => <span key={i} className={i < idx ? 'done' : i === idx ? 'cur' : ''} />)}
        </div>
        {step.kind === 'arrive' ? (
          <button type="button" className="btn primary" onClick={onExit}>Fine</button>
        ) : (
          <button type="button" className="icon-btn" onClick={() => setIdx((i) => Math.min(steps.length - 1, i + 1))} aria-label="Passo successivo">
            <Icon name="chevron" />
          </button>
        )}
        <button type="button" className="btn ghost rp-exit" onClick={onExit}>Esci</button>
      </footer>
    </div>
  );
}

function minsUntil(iso, now) {
  return Math.round((Date.parse(iso) - now) / 60000);
}
function inMins(m) {
  if (m <= 0) return 'ora';
  if (m < 60) return `tra ${m} min`;
  return `tra ${Math.floor(m / 60)} h ${m % 60} min`;
}

function Instruction({ step, leg, live, next, pos, now }) {
  if (step.kind === 'arrive') {
    return (
      <>
        <span className="rp-nav-kicker">Arrivo</span>
        <h2>Sei arrivato!</h2>
        <p>{leg?.to?.name}</p>
      </>
    );
  }
  if (step.kind === 'walk') {
    const d = pos ? distanceM(pos, leg.to) : leg.distanceM;
    const nextBus = next?.mode === 'bus' ? next : null;
    return (
      <>
        <span className="rp-nav-kicker"><Icon name="walk" size={16} /> A piedi</span>
        <h2>{leg.to.stopId ? `Vai alla fermata ${leg.to.name}` : `Vai a ${leg.to.name}`}</h2>
        <p>{formatDistance(d)} · circa {formatDuration((d * 1.3) / 1.2)}</p>
        {nextBus && <p className="rp-nav-next">Poi linea <RouteBadge label={nextBus.routeShortName} color={nextBus.routeColor} size="xs" /> alle {formatClock(nextBus.departureTime)}</p>}
      </>
    );
  }
  const board = live?.boardTime ?? leg.departureTime;
  const alight = live?.alightTime ?? leg.arrivalTime;
  if (step.kind === 'wait') {
    const m = minsUntil(board, now);
    return (
      <>
        <span className="rp-nav-kicker"><Icon name="clock" size={16} /> Alla fermata {leg.from.name}</span>
        <h2 className="rp-nav-line">
          <RouteBadge label={leg.routeShortName} color={leg.routeColor} size="md" />
          <span>{inMins(m)}</span>
        </h2>
        <p>Direzione {leg.headsign ?? leg.to.name} · {formatClock(board)}</p>
        <p className={live && live.status !== 'scheduled' ? 'rp-live' : 'rp-muted'}>
          {live && live.status !== 'scheduled' && <span className="live-dot" />}
          {liveText(live) ?? 'Orario programmato, nessun dato live'}
          {live?.delaySeconds != null && Math.abs(live.delaySeconds) >= 60 && ` · ${formatDelay(live.delaySeconds)}`}
        </p>
      </>
    );
  }
  // ride
  const remaining = live?.status === 'riding' && live.stopsToAlight != null
    ? live.stopsToAlight + 1
    : Math.max(1, leg.stops.filter((s) => Date.parse(s.time) > now).length);
  return (
    <>
      <span className="rp-nav-kicker"><RouteBadge label={leg.routeShortName} color={leg.routeColor} size="xs" /> A bordo</span>
      <h2>Scendi a {leg.to.name}</h2>
      <p>{remaining} {remaining === 1 ? 'fermata' : 'fermate'} · arrivo {formatClock(alight)}</p>
      {live?.nextStopName && live.status === 'riding' && <p className="rp-muted">Prossima: {live.nextStopName}</p>}
    </>
  );
}
