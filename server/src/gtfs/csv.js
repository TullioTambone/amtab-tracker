// Parser CSV minimale (RFC 4180): virgolette, virgolette doppie, CRLF, BOM.
// Restituisce un array di oggetti { colonna: valore } con valori stringa (stringhe vuote incluse).
// Con onRow, ogni riga viene passata alla funzione invece di essere accumulata (meno memoria
// per i file grandi come stop_times.txt e shapes.txt).

export function parseCsv(text, onRow = null) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  let header = null;
  const out = [];
  let row = [];
  let field = '';
  let i = 0;
  let inQuotes = false;
  const n = text.length;
  const emit = () => {
    row.push(field);
    field = '';
    const cells = row;
    row = [];
    if (!header) { header = cells.map((h) => h.trim()); return; }
    if (cells.length === 1 && cells[0] === '') return;
    const obj = {};
    for (let c = 0; c < header.length; c++) obj[header[c]] = (cells[c] ?? '').trim();
    if (onRow) onRow(obj);
    else out.push(obj);
  };
  while (i < n) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
        inQuotes = false; i++; continue;
      }
      field += c; i++; continue;
    }
    if (c === '"') { inQuotes = true; i++; continue; }
    if (c === ',') { row.push(field); field = ''; i++; continue; }
    if (c === '\r') { i++; continue; }
    if (c === '\n') { emit(); i++; continue; }
    field += c; i++;
  }
  if (field !== '' || row.length) emit();
  return out;
}
