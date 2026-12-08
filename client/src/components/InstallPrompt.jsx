import { useEffect, useMemo, useState } from 'react';
import Icon from './Icon.jsx';
import { detectPlatform, iosBrowserCanInstall, shouldShowInstall } from '../lib/install.js';
import { isStandalone, neverInstall, promptInstall, snoozeInstall, useInstallState } from '../lib/installPrompt.js';

// Proposta di installazione: dalla seconda apertura, mai se l'app è già installata.
// Android/Chrome/Edge: pulsante che apre il prompt nativo (beforeinstallprompt).
// iOS: istruzioni "Condividi → Aggiungi alla schermata Home".
export default function InstallPrompt({ enabled = true }) {
  const state = useInstallState();
  const [closed, setClosed] = useState(false);
  const [ready, setReady] = useState(false);
  const [forced, setForced] = useState(false);
  const platform = useMemo(() => detectPlatform(navigator.userAgent, navigator.maxTouchPoints), []);

  // Piccolo ritardo: non coprire l'app nel momento in cui si apre.
  useEffect(() => {
    const t = setTimeout(() => setReady(true), 2500);
    return () => clearTimeout(t);
  }, []);

  // Aperta dal pulsante sulla mappa
  useEffect(() => {
    const on = () => {
      setForced(true);
      setClosed(false);
    };
    window.addEventListener('install-open', on);
    return () => window.removeEventListener('install-open', on);
  }, []);

  const show =
    (forced && !closed && !state.installed && !isStandalone()) ||
    (enabled &&
    ready &&
    !closed &&
    shouldShowInstall({
      ...state,
      standalone: isStandalone(),
      now: Date.now(),
      platform,
      iosCanInstall: iosBrowserCanInstall(navigator.userAgent),
    }));

  useEffect(() => {
    if (!show) return undefined;
    const onKey = (e) => e.key === 'Escape' && later();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [show]);

  if (!show) return null;

  function later() {
    if (!forced) snoozeInstall();
    setForced(false);
    setClosed(true);
  }
  function never() {
    neverInstall();
    setForced(false);
    setClosed(true);
  }
  async function install() {
    const outcome = await promptInstall();
    if (outcome === 'dismissed' && !forced) snoozeInstall();
    setForced(false);
    setClosed(true);
  }

  const ios = platform === 'ios';
  return (
    <div className="install-backdrop" onClick={later}>
      <div className="install-card" role="dialog" aria-modal="true" aria-labelledby="install-title" onClick={(e) => e.stopPropagation()}>
        <button className="icon-btn small install-close" aria-label="Chiudi" onClick={later}>
          <Icon name="close" />
        </button>
        <img className="install-icon" src="/pwa-192.png" alt="" width="64" height="64" />
        <h2 id="install-title">Installa aquannpass</h2>
        <p className="install-lead">Aprila dalla schermata Home come un'app: si avvia più veloce, a schermo intero e funziona anche con poca rete.</p>

        {ios ? (
          <ol className="install-steps">
            <li>
              <span className="install-step-icon"><Icon name="share" /></span>
              <span>Tocca <strong>Condividi</strong> nella barra di Safari</span>
            </li>
            <li>
              <span className="install-step-icon"><Icon name="plusSquare" /></span>
              <span>Scegli <strong>Aggiungi alla schermata Home</strong></span>
            </li>
            <li>
              <span className="install-step-icon"><Icon name="bus" /></span>
              <span>Tocca <strong>Aggiungi</strong>: l'icona compare tra le tue app</span>
            </li>
          </ol>
        ) : (
          <button className="btn primary block" onClick={install}>
            <Icon name="download" /> Installa l'app
          </button>
        )}

        <div className="install-actions">
          <button className="btn ghost" onClick={later}>{ios ? 'Ho capito' : 'Non ora'}</button>
          <button className="install-never" onClick={never}>Non mostrare più</button>
        </div>
      </div>
    </div>
  );
}
