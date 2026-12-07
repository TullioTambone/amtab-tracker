// Preferiti e ricerche recenti, salvati nel browser.
import { useEffect, useState, useCallback } from 'react';

function read(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

function useStored(key, fallback) {
  const [value, setValue] = useState(() => read(key, fallback));
  useEffect(() => {
    const on = (e) => {
      if (!e.key || e.key === key) setValue(read(key, fallback));
    };
    window.addEventListener('storage', on);
    window.addEventListener('local-storage', on);
    return () => {
      window.removeEventListener('storage', on);
      window.removeEventListener('local-storage', on);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const save = useCallback(
    (next) => {
      setValue((prev) => {
        const v = typeof next === 'function' ? next(prev) : next;
        localStorage.setItem(key, JSON.stringify(v));
        queueMicrotask(() => window.dispatchEvent(new StorageEvent('local-storage', { key })));
        return v;
      });
    },
    [key],
  );
  return [value, save];
}

/** Fermate preferite: [{id, code, name, lat, lon}] */
export function useFavorites() {
  const [favs, setFavs] = useStored('favoriteStops', []);
  const isFav = useCallback((id) => favs.some((f) => f.id === id), [favs]);
  const toggle = useCallback(
    (stop) =>
      setFavs((prev) =>
        prev.some((f) => f.id === stop.id)
          ? prev.filter((f) => f.id !== stop.id)
          : [...prev, { id: stop.id, code: stop.code, name: stop.name, lat: stop.lat, lon: stop.lon }],
      ),
    [setFavs],
  );
  return { favs, isFav, toggle };
}

/** Ultime fermate aperte (max 8). */
export function useRecents() {
  const [recents, setRecents] = useStored('recentStops', []);
  const push = useCallback(
    (stop) =>
      setRecents((prev) =>
        [{ id: stop.id, code: stop.code, name: stop.name, lat: stop.lat, lon: stop.lon }, ...prev.filter((r) => r.id !== stop.id)].slice(0, 8),
      ),
    [setRecents],
  );
  const clear = useCallback(() => setRecents([]), [setRecents]);
  return { recents, push, clear };
}
