import { useNavigate } from 'react-router-dom';
import Icon from './Icon.jsx';
import ThemeToggle from './ThemeToggle.jsx';

export default function TopBar({ title, subtitle, back = false, actions, transparent = false }) {
  const navigate = useNavigate();
  return (
    <header className={`topbar ${transparent ? 'transparent' : ''}`}>
      {back && (
        <button
          className="icon-btn"
          aria-label="Indietro"
          onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/'))}
        >
          <Icon name="back" />
        </button>
      )}
      <div className="topbar-title">
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      <div className="topbar-actions">{actions ?? <ThemeToggle />}</div>
    </header>
  );
}
