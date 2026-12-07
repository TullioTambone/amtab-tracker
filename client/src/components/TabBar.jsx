import { NavLink } from 'react-router-dom';
import Icon from './Icon.jsx';

const TABS = [
  { to: '/', label: 'Vicino a me', icon: 'near', end: true },
  { to: '/mappa', label: 'Mappa', icon: 'map' },
  { to: '/percorso', label: 'Percorso', icon: 'route' },
  { to: '/cerca', label: 'Cerca', icon: 'search' },
];

export default function TabBar() {
  return (
    <nav className="tabbar" aria-label="Navigazione principale">
      {TABS.map((t) => (
        <NavLink key={t.to} to={t.to} end={t.end} className={({ isActive }) => `tab ${isActive ? 'active' : ''}`}>
          <Icon name={t.icon} size={24} />
          <span>{t.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
