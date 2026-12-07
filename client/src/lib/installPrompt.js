// Cattura di beforeinstallprompt e conteggio delle aperture.
// initInstallPrompt() va chiamata in main.jsx prima del render: l'evento può arrivare molto presto.
import { useEffect, useState } from 'react';
import { INSTALL_KEYS } from './install.js';

let deferred = null;
const listeners = new Set();
const notify = () => listeners.forEach((fn) => fn());

const get = (k) => {
  try { return localStorage.getItem(k); } catch { return null; }
};
const set = (k, v) => {
  try { localStorage.setItem(k, String(v)); } catch { /* storage pieno o bloccato */ }
};

export function isStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

export function initInstallPrompt() {
  // Una "apertura" = una sessione del browser (non ogni cambio pagina).
  try {
    if (!sessionStorage.getItem('installVisitCounted')) {
      sessionStorage.setItem('installVisitCounted', '1');
      set(INSTALL_KEYS.visits, (Number(get(INSTALL_KEYS.visits)) || 0) + 1);
    }
  } catch { /* sessionStorage non disponibile */ }

  // Aperta come app installata: lo ricordiamo, così nel browser non la riproponiamo.
  if (isStandalone()) set(INSTALL_KEYS.installed, '1');
  // Chrome/Edge su Android e desktop: sa dire se la PWA è già installata (vedi related_applications nel manifest).
  navigator.getInstalledRelatedApps?.()
    .then((apps) => {
      if (apps?.length) {
        set(INSTALL_KEYS.installed, '1');
        notify();
      }
    })
    .catch(() => {});

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // niente mini-infobar di Chrome: usiamo la nostra schermata
    deferred = e;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    set(INSTALL_KEYS.installed, '1');
    notify();
  });
}

export function readInstallState() {
  return {
    visits: Number(get(INSTALL_KEYS.visits)) || 0,
    dismissedAt: Number(get(INSTALL_KEYS.dismissedAt)) || null,
    never: get(INSTALL_KEYS.never) === '1',
    installed: get(INSTALL_KEYS.installed) === '1',
    canPrompt: !!deferred,
  };
}

/** Mostra il prompt nativo. Ritorna 'accepted' | 'dismissed' | 'unavailable'. */
export async function promptInstall() {
  if (!deferred) return 'unavailable';
  const e = deferred;
  deferred = null; // il prompt si può usare una sola volta
  await e.prompt();
  const { outcome } = await e.userChoice;
  if (outcome === 'accepted') set(INSTALL_KEYS.installed, '1');
  notify();
  return outcome;
}

/** Apre la schermata Installa su richiesta (pulsante sulla mappa), ignorando "Non ora". */
export function openInstall() {
  window.dispatchEvent(new Event('install-open'));
}

export function snoozeInstall() {
  set(INSTALL_KEYS.dismissedAt, Date.now());
  notify();
}

export function neverInstall() {
  set(INSTALL_KEYS.never, '1');
  notify();
}

/** Stato reattivo (si aggiorna quando arriva beforeinstallprompt o appinstalled). */
export function useInstallState() {
  const [state, setState] = useState(readInstallState);
  useEffect(() => {
    const fn = () => setState(readInstallState());
    listeners.add(fn);
    fn();
    return () => listeners.delete(fn);
  }, []);
  return state;
}
