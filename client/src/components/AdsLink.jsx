import { useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon.jsx';
import { adsGmail, adsMailto } from '../lib/sponsors.js';
import { CONTACT_EMAIL } from '../config.js';
import { trackEvent } from '../lib/stats.js';

/**
 * Link "Pubblicizza la tua attività": apre una scheda con più modi per scrivere.
 * Un semplice mailto: non fa niente se sul dispositivo non c'è un'app di posta configurata.
 */
export default function AdsLink({ className, children }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  if (!CONTACT_EMAIL) return null;
  const copy = () => navigator.clipboard?.writeText(CONTACT_EMAIL).then(() => setCopied(true), () => {});
  return (
    <>
      <button type="button" className={className} onClick={() => { trackEvent('pubblicita/apri', 'Pubblicità: scheda aperta'); setOpen(true); }}>{children}</button>
      {open && createPortal(
        <div className="ads-backdrop" onClick={() => setOpen(false)}>
          <div className="sheet ads-sheet" role="dialog" aria-label="Pubblicizza la tua attività" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            <div className="sheet-head">
              <div className="sheet-title">
                <strong>Pubblicizza la tua attività</strong>
                <small>Il tuo logo sulla mappa, vicino alle fermate</small>
              </div>
              <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Chiudi"><Icon name="close" size={20} /></button>
            </div>
            <div className="sheet-body">
              <p>Scrivici a <strong>{CONTACT_EMAIL}</strong> con nome, indirizzo e cosa offri: ti rispondiamo con le proposte.</p>
            </div>
            <div className="stack">
              <a className="btn primary block" href={adsGmail()} target="_blank" rel="noreferrer" onClick={() => trackEvent('pubblicita/gmail', 'Pubblicità: scrivi con Gmail')}>Scrivi con Gmail</a>
              <div className="sheet-actions">
                <a className="btn ghost" href={adsMailto()}>App email</a>
                <button className="btn ghost" onClick={copy}>{copied ? 'Copiato' : 'Copia indirizzo'}</button>
              </div>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
