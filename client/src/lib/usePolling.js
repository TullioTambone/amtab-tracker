import { useEffect, useRef, useState, useCallback } from 'react';

/**
 * Esegue `fetcher` subito e poi ogni `intervalMs`, finché il componente è montato.
 *
 * Robustezza (prima il polling poteva fermarsi e serviva ricaricare la pagina):
 * - ogni richiesta ha un timeout: una connessione appesa non blocca più il ciclo;
 * - il ciclo è un timer indipendente dalla richiesta, con un controllo che lo
 *   rilancia se per qualche motivo si è fermato (es. app sospesa dal telefono);
 * - riparte subito quando l'app torna visibile, riprende il focus o torna online;
 * - dopo un errore riprova più spesso, poi rallenta (fino all'intervallo normale).
 * Se `fetcher` è null non fa nulla.
 */
export function usePolling(fetcher, intervalMs, deps = [], { timeoutMs } = {}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [lastUpdate, setLastUpdate] = useState(null);
  const ctrl = useRef(null);
  const lastRun = useRef(0);
  const failures = useRef(0);
  const timeout = timeoutMs ?? Math.max(5000, Math.min(intervalMs, 15000));

  const refresh = useCallback(async () => {
    if (!fetcher) return;
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    const timer = setTimeout(() => c.abort(new DOMException('Timeout', 'TimeoutError')), timeout);
    lastRun.current = Date.now();
    setLoading(true);
    try {
      const d = await fetcher({ signal: c.signal });
      if (ctrl.current !== c) return;
      failures.current = 0;
      setData(d);
      setError(null);
      setLastUpdate(new Date());
    } catch (e) {
      if (ctrl.current !== c) return; // sostituita da una richiesta più recente
      failures.current += 1;
      setError(c.signal.reason?.name === 'TimeoutError' ? new Error('Il server non risponde') : e);
    } finally {
      clearTimeout(timer);
      if (ctrl.current === c) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    if (!fetcher) return undefined;
    let alive = true;
    const due = () => {
      const wait = failures.current ? Math.min(intervalMs, 2000 * 2 ** (failures.current - 1)) : intervalMs;
      return Date.now() - lastRun.current >= wait;
    };
    const visible = () => document.visibilityState === 'visible';
    const tick = () => {
      if (alive && visible() && due()) refresh();
    };
    refresh();
    // Controllo frequente e leggero: avvia una richiesta solo quando è "dovuta".
    const id = setInterval(tick, 1000);
    const wake = () => {
      if (!visible()) return;
      // Al ritorno nell'app aggiorna subito se l'ultimo dato non è recentissimo.
      if (Date.now() - lastRun.current > 2000) refresh();
    };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('focus', wake);
    window.addEventListener('online', wake);
    window.addEventListener('pageshow', wake);
    return () => {
      alive = false;
      clearInterval(id);
      ctrl.current?.abort();
      ctrl.current = null;
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('focus', wake);
      window.removeEventListener('online', wake);
      window.removeEventListener('pageshow', wake);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refresh, intervalMs]);

  return { data, error, loading, lastUpdate, refresh };
}
