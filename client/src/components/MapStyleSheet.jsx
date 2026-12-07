import Icon from './Icon.jsx';
import { MAP_STYLES } from '../config.js';
import { useMapStyle } from '../theme/useMapStyle.js';

/** Scelta dello stile della mappa e dei palazzi. La scelta vale per tutte le mappe dell'app. */
export default function MapStyleSheet({ onClose }) {
  const { id, style, buildings, choose, setBuildings } = useMapStyle();
  return (
    <div className="sheet style-sheet" role="dialog" aria-label="Stile mappa">
      <div className="sheet-handle" />
      <div className="sheet-head">
        <div className="sheet-title">
          <strong>Stile mappa</strong>
          <small>Vale per tutte le mappe dell'app</small>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Chiudi"><Icon name="close" size={20} /></button>
      </div>
      <div className="sheet-body">
        <div className="style-grid" role="radiogroup" aria-label="Stile">
          {MAP_STYLES.map((s) => (
            <button
              key={s.id}
              role="radio"
              aria-checked={id === s.id}
              className={`style-card ${id === s.id ? 'on' : ''}`}
              onClick={() => choose(s.id)}
            >
              <span className={`style-swatch ${s.id === 'retro' ? 'pixel' : ''}`} aria-hidden>
                {s.swatch.map((c, i) => <i key={i} style={{ background: c }} />)}
              </span>
              <strong>{s.name}</strong>
              <small>{s.desc}</small>
            </button>
          ))}
        </div>
        <label className={`switch-row ${style.kind !== 'vector' ? 'disabled' : ''}`}>
          <span>
            <strong>Palazzi</strong>
            <small>{style.kind === 'vector' ? 'Mostra gli edifici quando ingrandisci' : 'Non disponibile con questo stile'}</small>
          </span>
          <input
            type="checkbox"
            role="switch"
            checked={buildings && style.kind === 'vector'}
            disabled={style.kind !== 'vector'}
            onChange={(e) => setBuildings(e.target.checked)}
          />
        </label>
      </div>
    </div>
  );
}
