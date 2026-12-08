import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import RouteBadge from './RouteBadge.jsx';
import { formatDistance, walkingMinutes } from '../lib/geo.js';

export default function StopListItem({ stop, routesById, onOpen }) {
  const lines = (stop.routeIds || []).map((id) => routesById?.[id]).filter(Boolean).slice(0, 6);
  return (
    <li>
      <Link to={`/fermata/${encodeURIComponent(stop.id)}`} state={{ stop }} className="list-item" onClick={() => onOpen?.(stop)}>
        <span className="stop-pin" aria-hidden><Icon name="stop" size={18} /></span>
        <span className="li-text">
          <strong>{stop.name}</strong>
          <small>
            {stop.code || stop.id}
            {stop.distance != null && ` · ${formatDistance(stop.distance)} · ${walkingMinutes(stop.distance)} min a piedi`}
          </small>
          {lines.length > 0 && (
            <span className="li-badges">
              {lines.map((r) => <RouteBadge key={r.id} label={r.shortName} color={r.color} textColor={r.textColor} size="xs" />)}
            </span>
          )}
        </span>
        <Icon name="chevron" size={18} className="muted" />
      </Link>
    </li>
  );
}
