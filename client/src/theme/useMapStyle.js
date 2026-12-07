import { useCallback, useEffect, useState } from 'react';
import { MAP_STYLES, DEFAULT_MAP_STYLE } from '../config.js';

const KEY = 'mapStyle';
const KEY_B = 'mapBuildings';
const EVT = 'mapstylechange';

const read = () => {
  const id = localStorage.getItem(KEY);
  return MAP_STYLES.some((s) => s.id === id) ? id : DEFAULT_MAP_STYLE;
};
const readB = () => localStorage.getItem(KEY_B) !== '0';

/** Stile mappa scelto e visibilità dei palazzi, condivisi da tutte le mappe e salvati nel browser. */
export function useMapStyle() {
  const [id, setId] = useState(read);
  const [buildings, setB] = useState(readB);

  useEffect(() => {
    const on = () => {
      setId(read());
      setB(readB());
    };
    window.addEventListener(EVT, on);
    window.addEventListener('storage', on);
    return () => {
      window.removeEventListener(EVT, on);
      window.removeEventListener('storage', on);
    };
  }, []);

  const choose = useCallback((next) => {
    localStorage.setItem(KEY, next);
    window.dispatchEvent(new Event(EVT));
  }, []);
  const setBuildings = useCallback((on) => {
    localStorage.setItem(KEY_B, on ? '1' : '0');
    window.dispatchEvent(new Event(EVT));
  }, []);

  return { id, style: MAP_STYLES.find((s) => s.id === id), buildings, choose, setBuildings };
}

/**
 * Permette di aprire l'app con uno stile già scelto, es. /?stile=retro (utile per provare
 * o condividere gli stili). Lo stile resta salvato come se fosse scelto dal selettore.
 */
export function applyStyleFromUrl() {
  const p = new URLSearchParams(window.location.search);
  const id = p.get('stile');
  if (id && MAP_STYLES.some((s) => s.id === id)) localStorage.setItem(KEY, id);
  if (p.has('palazzi')) localStorage.setItem(KEY_B, p.get('palazzi') === '0' ? '0' : '1');
}
