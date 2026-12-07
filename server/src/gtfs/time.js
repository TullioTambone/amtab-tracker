// Utilità di fuso orario senza dipendenze (Intl). I tempi GTFS sono secondi dall'inizio
// del "giorno di servizio" = mezzogiorno locale meno 12 ore (gestisce i cambi d'ora).

const fmtCache = new Map();
function formatter(tz) {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    fmtCache.set(tz, f);
  }
  return f;
}

export function zonedParts(epochMs, tz) {
  const p = {};
  for (const { type, value } of formatter(tz).formatToParts(new Date(epochMs))) p[type] = value;
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, mi: +p.minute, s: +p.second };
}

export function tzOffsetMs(epochMs, tz) {
  const p = zonedParts(epochMs, tz);
  const asUtc = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s);
  return asUtc - Math.floor(epochMs / 1000) * 1000;
}

export function localYmd(epochMs, tz) {
  const p = zonedParts(epochMs, tz);
  return `${p.y}${String(p.m).padStart(2, '0')}${String(p.d).padStart(2, '0')}`;
}

export function addDays(ymd, days) {
  const y = +ymd.slice(0, 4), m = +ymd.slice(4, 6), d = +ymd.slice(6, 8);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}${String(dt.getUTCMonth() + 1).padStart(2, '0')}${String(dt.getUTCDate()).padStart(2, '0')}`;
}

/** Epoch (ms) di riferimento del giorno di servizio ymd: mezzogiorno locale - 12h. */
export function serviceDayBase(ymd, tz) {
  const y = +ymd.slice(0, 4), m = +ymd.slice(4, 6), d = +ymd.slice(6, 8);
  const guess = Date.UTC(y, m - 1, d, 12, 0, 0);
  const noon = guess - tzOffsetMs(guess, tz);
  return noon - 12 * 3600 * 1000;
}

/** "25:10:00" -> 90600. Restituisce NaN se vuoto o non valido. */
export function parseGtfsTime(s) {
  if (!s) return NaN;
  const parts = s.split(':');
  if (parts.length !== 3) return NaN;
  return (+parts[0]) * 3600 + (+parts[1]) * 60 + (+parts[2]);
}
