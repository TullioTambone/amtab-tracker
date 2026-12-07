// Organizza i passaggi in fermata in modo semplice da leggere:
// una riga per linea e destinazione, con i prossimi orari.
import { minutesUntil } from './time.js';

export function normalizeArrivals(list, now = Date.now()) {
  return (Array.isArray(list) ? list : [])
    .map((a) => {
      const when = a.estimatedTime || a.scheduledTime;
      return { ...a, when, mins: minutesUntil(when, now) };
    })
    .filter((a) => a.mins != null && a.mins >= -1)
    .sort((a, b) => Date.parse(a.when) - Date.parse(b.when));
}

/**
 * Raggruppa per linea + destinazione. Ogni gruppo ha `next` (primo passaggio)
 * e `times` (fino a `perGroup` passaggi). I gruppi sono ordinati per primo passaggio.
 */
export function groupArrivals(list, { now = Date.now(), perGroup = 3 } = {}) {
  const groups = new Map();
  for (const a of normalizeArrivals(list, now)) {
    const key = `${a.routeId}|${a.headsign ?? ''}`;
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        routeId: a.routeId,
        shortName: a.routeShortName || a.routeId,
        longName: a.routeLongName,
        color: a.routeColor,
        textColor: a.routeTextColor,
        headsign: a.headsign || a.routeLongName || '',
        times: [],
      });
    }
    const g = groups.get(key);
    if (g.times.length < perGroup) g.times.push(a);
  }
  return [...groups.values()]
    .map((g) => ({ ...g, next: g.times[0] }))
    .sort((a, b) => a.next.mins - b.next.mins);
}
