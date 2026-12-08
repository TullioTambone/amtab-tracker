import { useEffect, useState } from 'react';
import { haversineDistance } from './geo.js';
import { CONTACT_EMAIL } from '../config.js';

/*
 * Sponsor: si aggiungono in client/public/sponsors.json (i loghi in client/public/sponsors/).
 * Ogni voce:
 *   {
 *     "id": "bar-rossi",                 unico, senza spazi
 *     "name": "Bar Rossi",
 *     "lat": 41.1189, "lon": 16.8701,    punto esatto (da Google Maps: tasto destro → coordinate)
 *     "logo": "/sponsors/bar-rossi.png", quadrato, almeno 128×128, sfondo pieno
 *     "text": "Colazioni e aperitivi",   facoltativo, una riga
 *     "offer": "-10% mostrando l'app",   facoltativo
 *     "url": "https://…",                facoltativo (sito, Instagram, WhatsApp…)
 *     "until": "2027-06-30"              facoltativo: dopo questa data sparisce da solo
 *   }
 */

let cache = null;
function loadSponsors() {
  cache ??= fetch('/sponsors.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : []))
    .catch(() => []);
  return cache;
}

/** Sponsor attivi oggi. Un file mancante o rotto non rompe l'app: nessuno sponsor. */
export function activeSponsors(list, today = new Date().toISOString().slice(0, 10)) {
  if (!Array.isArray(list)) return [];
  return list.filter((s) => s && s.id && s.name && Number.isFinite(s.lat) && Number.isFinite(s.lon) && (!s.until || s.until >= today));
}

export function useSponsors() {
  const [list, setList] = useState([]);
  useEffect(() => {
    let alive = true;
    loadSponsors().then((l) => alive && setList(activeSponsors(l)));
    return () => { alive = false; };
  }, []);
  return list;
}

/** Lo sponsor più vicino al punto, entro `radius` metri (con la distanza), oppure null. */
export function nearestSponsor(list, lat, lon, radius = 300) {
  let best = null;
  for (const s of list) {
    const d = haversineDistance(lat, lon, s.lat, s.lon);
    if (d <= radius && (!best || d < best.distance)) best = { ...s, distance: d };
  }
  return best;
}

/** Link email per chi vuole pubblicizzarsi; null se l'indirizzo non è impostato. */
const ADS_SUBJECT = 'Pubblicità sull\'app dei bus di Bari';
const ADS_BODY = 'Ciao,\nvorrei pubblicizzare la mia attività.\n\nNome attività:\nIndirizzo:\nTelefono:\nCosa offrite:\n';
const q = encodeURIComponent;

export function adsMailto() {
  if (!CONTACT_EMAIL) return null;
  return `mailto:${CONTACT_EMAIL}?subject=${q(ADS_SUBJECT)}&body=${q(ADS_BODY)}`;
}

/** Stessa email scritta da Gmail sul web: funziona anche senza un'app di posta configurata. */
export function adsGmail() {
  if (!CONTACT_EMAIL) return null;
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${q(CONTACT_EMAIL)}&su=${q(ADS_SUBJECT)}&body=${q(ADS_BODY)}`;
}
