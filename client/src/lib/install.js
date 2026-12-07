// Logica della schermata "Installa l'app" (pura, testabile con node --test).

export const INSTALL_KEYS = {
  visits: 'installVisits',
  dismissedAt: 'installDismissedAt',
  never: 'installNever',
  installed: 'installDone',
};

/** Dopo "Non ora" la proposta torna dopo questi giorni. */
export const SNOOZE_DAYS = 14;
/** Si mostra a partire da questa apertura dell'app (1 = già alla prima). */
export const MIN_VISITS = 1;

/**
 * Piattaforma ai fini dell'installazione.
 * - "ios": iPhone/iPad (anche iPad che si presenta come Mac): niente beforeinstallprompt,
 *   si installa da Condividi → Aggiungi alla schermata Home.
 * - "other": tutto il resto; si propone solo se il browser offre beforeinstallprompt.
 */
export function detectPlatform(userAgent = '', maxTouchPoints = 0) {
  if (/iPad|iPhone|iPod/i.test(userAgent)) return 'ios';
  if (/Macintosh/i.test(userAgent) && maxTouchPoints > 1) return 'ios';
  return 'other';
}

/** Su iOS solo Safari (e da iOS 16.4 anche Chrome/Edge) hanno "Aggiungi a Home"; in altre app no. */
export function iosBrowserCanInstall(userAgent = '') {
  if (!/iPad|iPhone|iPod|Macintosh/i.test(userAgent)) return false;
  // Browser interni di app (Instagram, Facebook, ecc.) non permettono l'installazione.
  if (/FBAN|FBAV|Instagram|Line\/|GSA\//i.test(userAgent)) return false;
  return true;
}

/**
 * Decide se mostrare la proposta.
 * @param {object} s
 * @param {boolean} s.standalone   app già aperta come installata
 * @param {boolean} s.installed    evento appinstalled già ricevuto
 * @param {boolean} s.never        l'utente ha scelto "Non mostrare più"
 * @param {number}  s.visits       numero di aperture (sessioni) dell'app
 * @param {number|null} s.dismissedAt  ms dell'ultimo "Non ora"
 * @param {number}  s.now          ms correnti
 * @param {'ios'|'other'} s.platform
 * @param {boolean} s.canPrompt    il browser ha emesso beforeinstallprompt
 * @param {boolean} [s.iosCanInstall=true]
 */
export function shouldShowInstall({ standalone, installed, never, visits, dismissedAt, now, platform, canPrompt, iosCanInstall = true }) {
  if (standalone || installed || never) return false;
  if (!(visits >= MIN_VISITS)) return false;
  if (dismissedAt && now - dismissedAt < SNOOZE_DAYS * 24 * 3600_000) return false;
  if (platform === 'ios') return iosCanInstall;
  return !!canPrompt;
}
