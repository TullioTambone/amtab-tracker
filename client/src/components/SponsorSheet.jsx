import { Marker } from 'react-leaflet';
import L from 'leaflet';
import Icon from './Icon.jsx';
import AdsLink from './AdsLink.jsx';
import { trackEvent } from '../lib/stats.js';
import { formatDistance } from '../lib/geo.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const icon = (s) => L.divIcon({
  className: 'sponsor-icon',
  html: s.logo ? `<img src="${esc(s.logo)}" alt="${esc(s.name)}">` : `<span>${esc(s.name.slice(0, 1))}</span>`,
  iconSize: [40, 40],
  iconAnchor: [20, 20],
});

/** Loghi degli sponsor sulla mappa, nel punto esatto dell'attività. */
export function SponsorMarkers({ sponsors, onSelect }) {
  return sponsors.map((s) => (
    <Marker key={s.id} position={[s.lat, s.lon]} icon={icon(s)} zIndexOffset={-100} title={`${s.name} (sponsorizzato)`}
      eventHandlers={{ click: () => { trackEvent(`sponsor/${s.id}/mappa`, s.name); onSelect(s); } }} />
  ));
}

/** Riga compatta "Vicino a questa fermata" (dentro la scheda fermata). */
export function SponsorRow({ sponsor, onOpen }) {
  return (
    <button className="sponsor-row" onClick={() => { trackEvent(`sponsor/${sponsor.id}/fermata`, sponsor.name); onOpen(sponsor); }}>
      {sponsor.logo ? <img src={sponsor.logo} alt="" /> : <span className="sponsor-ph">{sponsor.name.slice(0, 1)}</span>}
      <span className="li-text">
        <small>Vicino a questa fermata · {formatDistance(sponsor.distance)}</small>
        <strong>{sponsor.name}</strong>
      </span>
      <span className="sponsor-tag">Sponsor</span>
    </button>
  );
}

/** Scheda dello sponsor toccato. */
export default function SponsorSheet({ sponsor: s, onClose }) {
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lon}&travelmode=walking`;
  return (
    <div className="sheet" role="dialog" aria-label={s.name}>
      <div className="sheet-handle" />
      <div className="sheet-head">
        {s.logo && <img className="sponsor-logo" src={s.logo} alt="" />}
        <div className="sheet-title">
          <strong>{s.name}</strong>
          <small>Sponsorizzato</small>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Chiudi"><Icon name="close" size={20} /></button>
      </div>
      <div className="sheet-body">
        {s.text && <p>{s.text}</p>}
        {s.offer && <p className="sponsor-offer">{s.offer}</p>}
      </div>
      <div className="sheet-actions">
        <a className="btn ghost" href={directions} target="_blank" rel="noreferrer" onClick={() => trackEvent(`sponsor/${s.id}/portami`, s.name)}><Icon name="walk" size={18} /> Portami lì</a>
        {s.url && <a className="btn primary" href={s.url} target="_blank" rel="noreferrer sponsored" onClick={() => trackEvent(`sponsor/${s.id}/sito`, s.name)}>Scopri di più</a>}
      </div>
      <AdsLink className="sponsor-ad-link">Hai un'attività? Pubblicizzala qui</AdsLink>
    </div>
  );
}
