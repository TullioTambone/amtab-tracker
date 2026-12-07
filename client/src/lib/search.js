// Ricerca fermate per nome o codice, tollerante ad accenti e maiuscole.

export const normalize = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();

export function searchStops(stops, query, limit = 50) {
  const q = normalize(query);
  if (!q) return [];
  const words = q.split(/\s+/);
  const scored = [];
  for (const stop of stops) {
    const name = normalize(stop.name);
    const code = normalize(stop.code);
    let score;
    if (code === q) score = 0;
    else if (code.startsWith(q)) score = 1;
    else if (name.startsWith(q)) score = 2;
    else if (words.every((w) => name.includes(w))) score = 3;
    else continue;
    scored.push({ stop, score });
  }
  scored.sort((a, b) => a.score - b.score || a.stop.name.localeCompare(b.stop.name, 'it'));
  return scored.slice(0, limit).map((s) => s.stop);
}
