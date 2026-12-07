import Icon from './Icon.jsx';
import RouteBadge from './RouteBadge.jsx';
import { formatAgo, formatDelay } from '../lib/time.js';
import { STALE_VEHICLE_MS } from '../config.js';

/** Pannello del bus selezionato. */
export default function VehicleSheet({ vehicle: v, route, follow, onFollow, onClose, onShowRoute }) {
  const stale = v.timestamp && Date.now() - Date.parse(v.timestamp) > STALE_VEHICLE_MS;
  const label = v.routeShortName ?? route?.shortName ?? v.routeId;
  return (
    <div className="sheet" role="dialog" aria-label={`Bus linea ${label}`}>
      <div className="sheet-handle" />
      <div className="sheet-head">
        <RouteBadge label={label} color={v.routeColor ?? route?.color} textColor={v.routeTextColor ?? route?.textColor} size="lg" />
        <div className="sheet-title">
          <strong>{v.headsign ? `→ ${v.headsign}` : `Linea ${String(label).replace(/\/$/, '')}`}</strong>
          <small>
            Bus {v.label || v.id}
            {v.speed != null && ` · ${Math.round(v.speed)} km/h`}
            {v.delaySeconds != null && (
              <span className={v.delaySeconds > 90 ? 'late' : 'ontime'}> · {formatDelay(v.delaySeconds)}</span>
            )}
          </small>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Chiudi"><Icon name="close" size={20} /></button>
      </div>
      <div className="sheet-body">
        {v.nextStopName && (
          <p className="next-stop">
            <Icon name="stop" size={16} /> Prossima fermata: <strong>{v.nextStopName}</strong>
          </p>
        )}
        <p className={`muted small ${stale ? 'warn' : ''}`}>
          Posizione aggiornata {formatAgo(v.timestamp ? new Date(v.timestamp) : null).toLowerCase()}
          {stale && ' (il bus potrebbe non trasmettere)'}
        </p>
      </div>
      <div className="sheet-actions">
        <button className={`btn ${follow ? 'primary' : 'ghost'}`} onClick={onFollow} aria-pressed={follow}>
          <Icon name="follow" size={16} /> {follow ? 'Stai seguendo' : 'Segui il bus'}
        </button>
        {onShowRoute && (
          <button className="btn ghost" onClick={onShowRoute}>
            <Icon name="map" size={16} /> Percorso linea
          </button>
        )}
      </div>
    </div>
  );
}
