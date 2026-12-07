import { Link } from 'react-router-dom';
import { formatDistance } from '../lib/geo.js';

export default function StopRow({ stop }) {
  return (
    <li>
      <Link to={`/fermata/${encodeURIComponent(stop.id)}`} state={{ stop }} className="stop-row">
        <span className="stop-icon" aria-hidden>🚏</span>
        <span className="stop-text">
          <strong>{stop.name}</strong>
          <small>Codice: {stop.code || stop.id}</small>
        </span>
        {stop.distance != null && <span className="stop-dist">{formatDistance(stop.distance)}</span>}
        <span className="chevron" aria-hidden>›</span>
      </Link>
    </li>
  );
}
