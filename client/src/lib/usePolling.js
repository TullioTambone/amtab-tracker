import { useEffect, useRef, useState, useCallback } from 'react';

/**
 * Esegue `fetcher` subito e poi ogni `intervalMs`, mettendosi in pausa
 * quando la scheda non è visibile.
 */
export function usePolling(fetcher, intervalMs, deps = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [lastUpdate, setLastUpdate] = useState(null);
  const ctrl = useRef(null);

  const refresh = useCallback(async () => {
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setLoading(true);
    try {
      const d = await fetcher({ signal: c.signal });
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
    let timer;
    const tick = async () => {
      if (document.visibilityState === 'visible') await refresh();
      timer = setTimeout(tick, intervalMs);
    };
    tick();
    const onVis = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearTimeout(timer);
      ctrl.current?.abort();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [refresh, intervalMs]);

  return { data, error, loading, lastUpdate, refresh };
}
