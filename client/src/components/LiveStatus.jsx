import { useNow } from '../lib/hooks.js';
import { formatAgo } from '../lib/time.js';

/** Pillola "12 bus · 3 s fa": si aggiorna da sola ogni secondo e avvisa se i dati sono vecchi. */
export default function LiveStatus({ count, lastUpdate, error, loading, children }) {
  const now = useNow(1000);
  const age = lastUpdate ? now - lastUpdate.getTime() : Infinity;
  const late = age > 30000;
  let text;
  if (!lastUpdate) text = error ? error.message || 'Bus non disponibili' : 'Carico i bus…';
  else if (late && error) text = `${count} bus · ultimo dato ${formatAgo(lastUpdate, now).toLowerCase()}, riprovo…`;
  else text = `${count} bus · ${formatAgo(lastUpdate, now).toLowerCase()}`;
  return (
    <div className={`map-status ${late && lastUpdate ? 'late' : ''}`} role="status" aria-live="polite">
      <span className={`dot ${error ? 'err' : late ? 'warn' : 'ok'} ${loading ? 'pulse' : ''}`} />
      {text}
      {children}
    </div>
  );
}
