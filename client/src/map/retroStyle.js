// Stile "8-bit": parte da uno stile OpenMapTiles (es. OpenFreeMap "bright") e lo
// ridisegna con una palette da videogioco, strade spesse e meno dettagli, così
// resta leggibile anche disegnato a bassa risoluzione (pixelRatio basso).

export const RETRO_PALETTE = {
  grass: '#79c850',
  city: '#b6dc84',
  work: '#d9c58a',
  park: '#3f9b3a',
  sand: '#f2d879',
  water: '#2f6fd6',
  building: '#c0583c',
  buildingEdge: '#5b2618',
  roadBig: '#ffb43c',
  roadMid: '#ffe28a',
  roadSmall: '#fff4d0',
  casing: '#3a2e2a',
  rail: '#4a4a4a',
  text: '#ffffff',
  halo: '#1b1b1b',
};

const lin = (...stops) => ['interpolate', ['linear'], ['zoom'], ...stops];
// Larghezze (px CSS) delle strade: grandi apposta, perché a bassa risoluzione le linee sottili spariscono
const W = {
  big: lin(8, 2, 12, 5, 15, 12, 18, 30, 20, 60),
  mid: lin(10, 1.5, 13, 4, 15, 9, 18, 24, 20, 48),
  small: lin(13, 1, 15, 5, 18, 16, 20, 32),
  path: lin(15, 1.5, 18, 5, 20, 10),
};
const casing = (w) => ['interpolate', ['linear'], ['zoom'], ...w.slice(3).map((v, i) => (i % 2 ? v + 3 : v))];

function roadClass(id) {
  if (/motorway|trunk/.test(id)) return 'big';
  if (/primary|secondary|tertiary/.test(id)) return 'mid';
  if (/path|pier/.test(id)) return 'path';
  return 'small';
}

/**
 * Restituisce una copia dello stile ridisegnata in stile 8-bit.
 * Con `patterns` (default) usa le texture pixel-art di retroPatterns.js: la mappa deve
 * fornirle con addImage (BaseLayer lo fa sull'evento "styleimagemissing").
 */
export function retroStyle(style, { palette: P = RETRO_PALETTE, patterns = true } = {}) {
  const s = JSON.parse(JSON.stringify(style));
  const layers = [];
  for (const l of s.layers) {
    const id = l.id;
    const sl = l['source-layer'];
    l.paint = l.paint || {};
    l.layout = l.layout || {};
    delete l.paint['fill-pattern'];
    delete l.paint['line-dasharray'];

    if (l.type === 'background') {
      l.paint = patterns ? { 'background-pattern': 'px-grass' } : { 'background-color': P.grass };
    } else if (l.type === 'fill') {
      // [colore pieno, texture pixel-art (map/retroPatterns.js)]
      let c = null;
      if (sl === 'water') c = [P.water, 'px-water'];
      else if (sl === 'park' || /wood|grass/.test(id)) c = [P.park, 'px-trees'];
      else if (/sand/.test(id)) c = [P.sand, 'px-sand'];
      else if (/residential|suburb/.test(id)) c = [P.city, 'px-city'];
      else if (/commercial|industrial|railway|school|hospital|cemetery/.test(id)) c = [P.work, 'px-work'];
      else if (sl === 'building') {
        if (id === 'building-top') continue; // un solo livello di tetti
        l.paint = patterns
          ? { 'fill-pattern': 'px-roof', 'fill-antialias': false }
          : { 'fill-color': P.building, 'fill-outline-color': P.buildingEdge, 'fill-antialias': false };
        layers.push(l);
        // Bordo scuro dei palazzi, come nei giochi a tile
        const edge = { id: `${id}-retro-edge`, type: 'line', source: l.source, 'source-layer': sl, minzoom: 15, layout: { visibility: l.layout.visibility ?? 'visible' }, paint: { 'line-color': P.buildingEdge, 'line-width': 1.5 } };
        // Niente chiavi undefined: MapLibre scarterebbe tutto lo stile ("filter: array expected")
        if (l.filter) edge.filter = l.filter;
        layers.push(edge);
        continue;
      } else if (sl === 'transportation' || sl === 'aeroway') c = [P.roadSmall];
      else if (/glacier|ice/.test(id)) c = ['#e8f4ff'];
      if (c) l.paint = patterns && c[1] ? { 'fill-pattern': c[1], 'fill-antialias': false } : { 'fill-color': c[0], 'fill-antialias': false };
    } else if (l.type === 'line') {
      if (sl === 'waterway') {
        l.paint = { 'line-color': P.water, 'line-width': lin(10, 2, 15, 6, 20, 16) };
      } else if (sl === 'transportation' || sl === 'aeroway') {
        if (/railway|cablecar/.test(id)) {
          if (/hatching|dash/.test(id)) continue;
          l.paint = { 'line-color': P.rail, 'line-width': lin(12, 1.5, 16, 4, 20, 8) };
        } else if (/ferry/.test(id)) {
          continue;
        } else {
          const w = W[roadClass(id)];
          const isCasing = /casing/.test(id);
          const color = isCasing ? P.casing : { big: P.roadBig, mid: P.roadMid, small: P.roadSmall, path: P.roadSmall }[roadClass(id)];
          l.paint = { 'line-color': color, 'line-width': isCasing ? casing(w) : w };
          l.layout = { ...l.layout, 'line-cap': 'butt', 'line-join': 'miter' };
        }
      } else if (sl === 'boundary') {
        continue;
      }
    } else if (l.type === 'symbol') {
      if (/oneway|shield|poi_r(7|20)/.test(id)) continue;
      if (l.paint['text-color'] !== undefined || l.layout['text-field'] !== undefined) {
        l.paint['text-color'] = P.text;
        l.paint['text-halo-color'] = P.halo;
        l.paint['text-halo-width'] = 2.2;
        l.paint['text-halo-blur'] = 0;
        // Maiuscolo e spaziato, come le scritte dei videogiochi
        l.layout['text-transform'] = 'uppercase';
        l.layout['text-letter-spacing'] = 0.08;
        // Testo un po' più grande e in grassetto per leggerlo sopra i colori pieni
        const size = l.layout['text-size'];
        if (typeof size === 'number') l.layout['text-size'] = Math.round(size * 1.15);
        if (Array.isArray(l.layout['text-font'])) l.layout['text-font'] = l.layout['text-font'].map((f) => f.replace(/Regular|Italic/, 'Bold'));
      }
    }
    layers.push(l);
  }
  s.layers = layers;
  return s;
}

/**
 * Divide uno stile in due: `base` (tutto tranne le scritte e le icone) e `labels`
 * (solo scritte e icone, sfondo trasparente). Così la base si può disegnare a bassa
 * risoluzione per l'effetto pixel e le scritte sopra, nitide.
 */
export function splitLabels(style) {
  const isLabel = (l) => l.type === 'symbol';
  return {
    base: { ...style, layers: style.layers.filter((l) => !isLabel(l)) },
    labels: { ...style, layers: style.layers.filter(isLabel) },
  };
}
