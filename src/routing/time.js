// Conversioni orarie per il fuso di Bari (Europe/Rome), senza dipendenze.
// Gli orari GTFS sono "secondi dalla mezzanotte del giorno di servizio" e possono superare 24h.

export const TZ = 'Europe/Rome';

const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ,
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit',
  hourCycle: 'h23',
});

function parts(ms) {
  const p = {};
  for (const { type, value } of fmt.formatToParts(new Date(ms))) p[type] = value;
  return p;
}

/** Offset (ms) di Europe/Rome rispetto a UTC nell'istante dato. */
function offsetMs(ms) {
  const p = parts(ms);
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return asUtc - Math.floor(ms / 1000) * 1000;
}

/** { date: 'YYYYMMDD', secs } dell'istante nel fuso di Roma. */
export function toServiceTime(ms) {
  const p = parts(ms);
  return {
    date: `${p.year}${p.month}${p.day}`,
    secs: +p.hour * 3600 + +p.minute * 60 + +p.second,
  };
}

/** Istante UTC (ms) della mezzanotte locale del giorno YYYYMMDD. */
export function serviceMidnightMs(date) {
  const y = +date.slice(0, 4), m = +date.slice(4, 6), d = +date.slice(6, 8);
  const guess = Date.UTC(y, m - 1, d);
  // Due passaggi per gestire i giorni di cambio ora legale.
  let t = guess - offsetMs(guess);
  t = guess - offsetMs(t);
  return t;
}

/** Giorno precedente in formato YYYYMMDD. */
export function prevDate(date) {
  const y = +date.slice(0, 4), m = +date.slice(4, 6), d = +date.slice(6, 8);
  const dt = new Date(Date.UTC(y, m - 1, d - 1));
  return dt.toISOString().slice(0, 10).replaceAll('-', '');
}
