export default function RouteBadge({ label, color, size = 'md' }) {
  const bg = color ? `#${String(color).replace('#', '')}` : undefined;
  return (
    <span className={`route-badge ${size}`} style={bg ? { background: bg } : undefined}>
      {label || '?'}
    </span>
  );
}
