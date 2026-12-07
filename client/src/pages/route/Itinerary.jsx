import Icon from '../../components/Icon.jsx';
import RouteBadge from '../../components/RouteBadge.jsx';
import { formatDistance } from '../../lib/geo.js';
import { formatClock, formatDelay } from '../../lib/time.js';
import { routeColor } from '../../lib/color.js';
import { formatDuration, leaveLabel, legChips, liveText } from '../../lib/route.js';

/** Stato live del primo bus dell'itinerario, in una riga. */
export function LiveBadge({ live }) {
  const text = liveText(live);
  if (!text && live?.delaySeconds == null) return null;
  const late = live?.delaySeconds > 60;
  return (
    <span className="rp-live">
      <span className="live-dot" />
      {text ?? 'Live'}
      {live?.delaySeconds != null && Math.abs(live.delaySeconds) >= 60 && <>&nbsp;·&nbsp;<span className={late ? 'late' : ''}>{formatDelay(live.delaySeconds)}</span></>}
    </span>
  );
}

export function ItineraryCard({ it, tags = [], selected, onSelect, live }) {
  const chips = legChips(it);
  const firstBus = it.legs.find((l) => l.mode === 'bus');
  const firstLive = firstBus ? live?.get(firstBus.tripId) : null;
  const boardIso = firstLive?.boardTime ?? firstBus?.departureTime;
  return (
    <button type="button" className={`rp-card ${selected ? 'selected' : ''}`} onClick={onSelect} aria-pressed={selected}>
      <div className="rp-card-top">
        <div className="rp-chips">
          {chips.map((c, i) => (
            <span key={i} className="rp-chip">
              {i > 0 && <Icon name="chevron" size={12} className="rp-chev" />}
              {c.kind === 'bus'
                ? <RouteBadge label={c.label} color={c.color} size="sm" />
                : <span className="rp-walk"><Icon name="walk" size={15} />{c.min}</span>}
            </span>
          ))}
        </div>
        <strong className="rp-dur">{formatDuration(it.durationSec)}</strong>
      </div>
      <div className="rp-card-meta">
        <span>{formatClock(it.departureTime)}–{formatClock(it.arrivalTime)}</span>
        {firstBus && <span>· bus {formatClock(boardIso)} da {firstBus.from.name}</span>}
      </div>
      {(tags.length > 0 || firstLive) && (
        <div className="rp-card-tags">
          {tags.map((t) => <span key={t} className="rp-tag">{t}</span>)}
          <LiveBadge live={firstLive} />
        </div>
      )}
    </button>
  );
}

/** Dettaglio passo passo di un itinerario. */
export function ItineraryDetails({ it, live, onStart }) {
  return (
    <div className="rp-details">
      <div className="rp-details-head">
        <span className="rp-leave">{leaveLabel(it.departureTime, formatClock)}</span>
        {onStart && (
          <button type="button" className="btn primary rp-start" onClick={onStart}>
            <Icon name="follow" size={18} /> Avvia
          </button>
        )}
      </div>
      <ol className="rp-steps">
        {it.legs.map((l, i) => (l.mode === 'walk' ? (
          <li key={i} className="rp-step rp-step-walk">
            <span className="rp-step-icon"><Icon name="walk" /></span>
            <div>
              <strong>Cammina {formatDistance(l.distanceM)}</strong>
              <span>fino a {l.to.stopId ? <>fermata <em>{l.to.name}</em></> : l.to.name} · circa {formatDuration(l.durationSec)}</span>
            </div>
          </li>
        ) : (
          <BusStep key={i} l={l} live={live?.get(l.tripId)} />
        )))}
        <li className="rp-step rp-step-end">
          <span className="rp-step-icon"><Icon name="near" /></span>
          <div><strong>{formatClock(it.arrivalTime)} · arrivo</strong><span>{it.legs.at(-1)?.to?.name}</span></div>
        </li>
      </ol>
    </div>
  );
}

function BusStep({ l, live }) {
  const board = live?.boardTime ?? l.departureTime;
  const alight = live?.alightTime ?? l.arrivalTime;
  return (
    <li className="rp-step rp-step-bus" style={{ '--line': routeColor(l.routeColor) ?? 'var(--primary)' }}>
      <span className="rp-step-icon"><RouteBadge label={l.routeShortName} color={l.routeColor} size="sm" /></span>
      <div>
        <strong>{formatClock(board)} · {l.from.name}</strong>
        <span>Linea {l.routeShortName}{l.headsign ? ` → ${l.headsign}` : ''}</span>
        <LiveBadge live={live} />
        <details>
          <summary>{l.numStops} {l.numStops === 1 ? 'fermata' : 'fermate'} · {formatDuration(l.durationSec)}</summary>
          <ul className="rp-mini-stops">
            {l.stops.slice(1, -1).map((s) => <li key={s.stopId}>{formatClock(s.time)} {s.name}</li>)}
          </ul>
        </details>
        <strong>{formatClock(alight)} · scendi a {l.to.name}</strong>
      </div>
    </li>
  );
}
