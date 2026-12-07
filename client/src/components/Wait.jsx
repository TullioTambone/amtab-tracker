import { formatWait, formatClock } from '../lib/time.js';

/** Tempo di attesa grande e leggibile, con pallino verde se in tempo reale. */
export default function Wait({ arrival, compact = false }) {
  if (!arrival) return null;
  const soon = arrival.mins <= 1;
  const showClock = arrival.mins >= 60;
  return (
    <span className={`wait ${arrival.realtime ? 'live' : 'sched'} ${soon ? 'soon' : ''} ${compact ? 'compact' : ''}`}>
      {arrival.realtime && <span className="live-dot" aria-label="in tempo reale" />}
      {showClock ? formatClock(arrival.when) : formatWait(arrival.mins)}
    </span>
  );
}
