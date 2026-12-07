import { useEffect, useSyncExternalStore } from 'react';

// Posizione condivisa tra tutte le schermate. Nel browser viene chiesta su azione dell'utente;
// se l'ha già concessa si riattiva da sola. Nell'app installata la chiediamo subito all'avvio:
// l'app installata ha permessi suoi (su iPhone separati da Safari) e chi la installa per i bus
// vicini se l'aspetta. Se l'utente nega, non la richiediamo più finché non tocca il pulsante.

const KEY = 'locationEnabled';
const DENIED = 'locationDenied';
let state = { position: null, error: null, pending: false };
let watchId = null;
const listeners = new Set();
const set = (patch) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

function start() {
  if (!('geolocation' in navigator)) {
    set({ error: 'Il dispositivo non supporta la posizione' });
    return;
  }
  if (watchId != null) return;
  set({ pending: !state.position, error: null });
  watchId = navigator.geolocation.watchPosition(
    (p) => {
      localStorage.setItem(KEY, '1');
      localStorage.removeItem(DENIED);
      set({ position: { lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy }, pending: false, error: null });
    },
    (e) => {
      if (e.code === 1) {
        localStorage.removeItem(KEY);
        localStorage.setItem(DENIED, '1');
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
      }
      set({ pending: false, error: e.code === 1 ? 'Permesso di posizione negato. Puoi riattivarlo dalle impostazioni del browser.' : 'Posizione non disponibile' });
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 20000 },
  );
}

const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

const standalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;

let autoChecked = false;
/** All'avvio: riattiva se già concessa; nell'app installata la chiede se non è mai stata negata. */
async function autoStart() {
  if (autoChecked) return;
  autoChecked = true;
  if (localStorage.getItem(KEY) === '1') return start();
  let perm = null;
  try {
    perm = (await navigator.permissions?.query({ name: 'geolocation' }))?.state ?? null;
  } catch {
    /* Permissions API non disponibile (vecchi Safari) */
  }
  if (perm === 'granted') return start();
  if (perm === 'denied') return;
  if (standalone() && localStorage.getItem(DENIED) !== '1') start();
}

export function useGeolocation() {
  const s = useSyncExternalStore(subscribe, () => state);
  useEffect(() => {
    autoStart();
  }, []);
  return { ...s, locate: start, enabled: watchId != null };
}
