import { useEffect, useRef, useState, useCallback } from 'react';

/**
 * Esegue `fetcher` subito e poi ogni `intervalMs`, in pausa quando la scheda
 * non è visibile. Se `fetcher` è null non fa nulla.
 */
export function usePolling(fetcher, intervalMs, deps = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [lastUpdate, setLastUpdate] = useState(null);
  const ctrl = useRef(null);

  const refresh = useCallback(async () => {
    if (!fetcher) return;
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setLoading(true);
    try {
      const d = await fetcher({ signal: c.signal });
      if (c.signal.aborted) return;
      setData(d);
      setError(null);
      setLastUpdate(new Date());
    } catch (e) {
      if (e.name !== 'AbortError') setError(e);
    } finally {
      if (ctrl.current === c) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    if (!fetcher) return undefined;
    let timer;
    let stopped = false;
    const tick = async () => {
      if (document.visibilityState === 'visible') await refresh();
      if (!stopped) timer = setTimeout(tick, intervalMs);
    };
    tick();
    const onVis = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      stopped = true;
      clearTimeout(timer);
      ctrl.current?.abort();
      document.removeEventListener('visibilitychange', onVis);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refresh, intervalMs]);

  return { data, error, loading, lastUpdate, refresh };
}
