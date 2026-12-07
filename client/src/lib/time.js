// Utilità per orari e minuti di attesa.

/** Minuti interi da `now` a `iso` (negativo se già passato). */
export function minutesUntil(iso, now = Date.now()) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return Math.floor((t - now) / 60000);
}

/** "HH:MM" in ora italiana. */
export function formatClock(iso) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '--:--';
  return new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome' });
}

/** "Adesso", "3 min fa", "2 ore fa". */
export function formatAgo(date, now = Date.now()) {
  if (!date) return 'Mai';
  const s = Math.floor((now - date.getTime()) / 1000);
  if (s < 5) return 'Adesso';
  if (s < 60) return `${s} s fa`;
  if (s < 3600) return `${Math.floor(s / 60)} min fa`;
  return `${Math.floor(s / 3600)} ore fa`;
}

/** Testo per l'attesa: "In arrivo", "5 min", ecc. */
export function formatWait(minutes) {
  if (minutes == null) return '';
  if (minutes <= 0) return 'In arrivo';
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  return `${h} h ${minutes % 60} min`;
}

/** "+3 min" / "-1 min" / "in orario". */
export function formatDelay(delaySeconds) {
  if (delaySeconds == null) return '';
  const m = Math.round(delaySeconds / 60);
  if (m === 0) return 'in orario';
  return m > 0 ? `+${m} min` : `${m} min`;
}
