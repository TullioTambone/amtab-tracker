import { useEffect, useSyncExternalStore } from 'react';

// Posizione condivisa tra tutte le schermate. Viene chiesta solo su azione
// dell'utente; se l'utente l'ha già concessa, si riattiva da sola alle visite successive.

const KEY = 'locationEnabled';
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
      set({ position: { lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy }, pending: false, error: null });
    },
    (e) => {
      if (e.code === 1) {
        localStorage.removeItem(KEY);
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

export function useGeolocation() {
  const s = useSyncExternalStore(subscribe, () => state);
  useEffect(() => {
    if (localStorage.getItem(KEY) === '1') start();
  }, []);
  return { ...s, locate: start, enabled: watchId != null };
}
