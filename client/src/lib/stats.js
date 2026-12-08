// Statistiche su GoatCounter (pannello: https://aquannpass.goatcounter.com), senza cookie.
// Non usiamo il loro count.js perché invia sempre location.search, che in /percorso contiene
// le coordinate di partenza e arrivo: qui si manda solo il nome della pagina o dell'evento.

const ENDPOINT = 'https://aquannpass.goatcounter.com/count';
const isLocal = (host) => host === 'localhost' || host === '[::1]' || host.startsWith('127.') || host.endsWith('.localhost');

/** Parametri del conteggio; null se non va contato (sviluppo locale o browser automatico). */
export function countParams({ path, title, event = false, referrer = '' }, env = globalThis) {
  if (isLocal(env.location?.hostname ?? '') || env.navigator?.webdriver) return null;
  const p = { p: path, t: title ?? path, s: String(env.screen?.width ?? 0), rnd: Math.random().toString(36).slice(2, 7) };
  if (event) p.e = 'true';
  // Solo siti esterni come provenienza, e senza i loro parametri.
  try {
    const r = referrer && new URL(referrer);
    if (r && r.host !== env.location.host) p.r = r.origin + r.pathname;
  } catch { /* referrer non valido: ignorato */ }
  return new URLSearchParams(p);
}

function send(vars) {
  const params = countParams(vars);
  if (!params) return;
  const url = `${ENDPOINT}?${params}`;
  if (!navigator.sendBeacon?.(url)) new Image().src = url;
}

let firstPage = true;
/** Cambio di schermata (solo il percorso, mai i parametri). La prima porta con sé la provenienza. */
export function trackPage(path) {
  send({ path, title: document.title, referrer: firstPage ? document.referrer : '' });
  firstPage = false;
}

/** Evento, es. trackEvent('sponsor/bar-rossi/mappa', 'Bar Rossi'): nel pannello compare tra le pagine. */
export function trackEvent(path, title) {
  send({ path, title: title ?? path, event: true });
}
