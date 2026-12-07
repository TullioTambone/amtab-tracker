import { useNavigate } from 'react-router-dom';

export default function AppBar({ title, back = false, actions }) {
  const navigate = useNavigate();
  return (
    <header className="appbar">
      {back ? (
        <button
          className="icon-btn"
          aria-label="Indietro"
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
        >
          ←
        </button>
      ) : (
        <span className="icon-btn placeholder" />
      )}
      <h1>{title}</h1>
      <div className="appbar-actions">{actions ?? <span className="icon-btn placeholder" />}</div>
    </header>
  );
}
