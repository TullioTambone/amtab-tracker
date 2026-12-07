import { routeColor, textOn } from '../lib/color.js';

/** Numero della linea su sfondo col colore della linea (o rosso del tema). */
export default function RouteBadge({ label, color, textColor, size = 'md', onClick, selected }) {
  const bg = routeColor(color);
  const style = bg ? { background: bg, color: textOn(bg, textColor) } : undefined;
  const Tag = onClick ? 'button' : 'span';
  return (
    <Tag
      className={`route-badge ${size} ${selected ? 'selected' : ''}`}
      style={style}
      onClick={onClick}
      aria-pressed={onClick ? !!selected : undefined}
    >
      {String(label ?? '?').replace(/\/$/, '')}
    </Tag>
  );
}
