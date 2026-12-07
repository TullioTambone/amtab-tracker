import { useMemo } from 'react';
import Icon from './Icon.jsx';
import { detectPlatform, iosBrowserCanInstall } from '../lib/install.js';
import { isStandalone, openInstall, promptInstall, useInstallState } from '../lib/installPrompt.js';

/**
 * Pulsante "Installa" tra i pulsanti della mappa. Visibile solo nel browser, se l'app non risulta
 * installata e se si può installare: su Android/Chrome apre subito il prompt di sistema,
 * su iPhone apre la schermata con le istruzioni.
 */
export default function InstallButton() {
  const state = useInstallState();
  const ios = useMemo(() => detectPlatform(navigator.userAgent, navigator.maxTouchPoints) === 'ios', []);
  if (isStandalone() || state.installed) return null;
  if (ios ? !iosBrowserCanInstall(navigator.userAgent) : !state.canPrompt) return null;

  return (
    <button
      className="fab-sm fab-install"
      aria-label="Installa l'app"
      title="Installa l'app"
      onClick={() => (ios ? openInstall() : promptInstall())}
    >
      <Icon name="download" size={20} />
    </button>
  );
}
