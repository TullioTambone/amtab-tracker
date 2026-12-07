// Texture pixel-art per la mappa 8-bit, disegnate qui come griglie di caratteri.
// Ogni carattere è un pixel; la legenda dice il colore. Nessun file immagine esterno.

const PAL = {
  g: '#79c850', // prato
  G: '#5aa83a', // ciuffo scuro
  h: '#a4e070', // ciuffo chiaro
  w: '#2f6fd6', // acqua
  W: '#7fb4f5', // onda
  d: '#2659b8', // acqua scura
  t: '#3f9b3a', // fondo parco
  T: '#23712a', // chioma scura
  L: '#62c24e', // luce chioma
  k: '#6b4226', // tronco
  r: '#c0583c', // tegole
  R: '#8e3a26', // fuga tegole
  o: '#d9785a', // tegola chiara
  c: '#b6dc84', // città
  C: '#a3cc72', // città puntinato
  s: '#f2d879', // sabbia
  S: '#d9bb55', // granelli
  p: '#d9c58a', // aree di lavoro
  P: '#c4ae70',
};

const GRIDS = {
  'px-grass': [
    'gggggggggggggggg',
    'gggGgggggggggggg',
    'ggGhGgggggggggGg',
    'gggggggggggggGhG',
    'gggggggggggggggg',
    'gggggggGgggggggg',
    'ggggggGhGggggggg',
    'gggggggggggggggg',
    'gggggggggggggggg',
    'gGgggggggggggggg',
    'GhGggggggggGgggg',
    'ggggggggggGhGggg',
    'gggggggggggggggg',
    'gggggGgggggggggg',
    'ggggGhGggggggggg',
    'gggggggggggggggg',
  ],
  'px-water': [
    'wwwwwwwwwwwwwwww',
    'wwwwwwwwwwwwwwww',
    'wwWWWwwwwwwwwwww',
    'wWwwwWwwwwwwwwww',
    'wwwwwwwwwwwwwwww',
    'wwwwwwwwwwwwwwww',
    'wwwwwwwwwwWWWwww',
    'wwwwwwwwwWwwwWww',
    'wwwwwwwwwwwwwwww',
    'wwwwwwwwwwwwwwww',
    'wwwwwdwwwwwwwwww',
    'wwwwwwwwwwwwwwww',
    'wwwwwwwwwwwwwwww',
    'wwwwwwwwwwwwwdww',
    'wwwwwwwwwwwwwwww',
    'wwwwwwwwwwwwwwww',
  ],
  'px-trees': [
    'tttttttttttttttt',
    'ttttTTTTtttttttt',
    'tttTLLTTTttttttt',
    'ttTLLTTTTTtttttt',
    'ttTLTTTTTTtttttt',
    'ttTTTTTTTTtttttt',
    'tttTTTTTTttttttt',
    'ttttTTkTTttttttt',
    'tttttkkttttttttt',
    'tttttttttTTTTttt',
    'ttttttttTLLTTTtt',
    'tttttttTLTTTTTTt',
    'tttttttTTTTTTTTt',
    'ttttttttTTTTTTtt',
    'tttttttttTTkTttt',
    'ttttttttttkktttt',
  ],
  'px-roof': [
    'RRRRRRRRRRRRRRRR',
    'roorrrrRroorrrrR',
    'rrrrrrrRrrrrrrrR',
    'rrrrrrrRrrrrrrrR',
    'RRRRRRRRRRRRRRRR',
    'rrrRroorrrrRroor',
    'rrrRrrrrrrrRrrrr',
    'rrrRrrrrrrrRrrrr',
    'RRRRRRRRRRRRRRRR',
    'roorrrrRroorrrrR',
    'rrrrrrrRrrrrrrrR',
    'rrrrrrrRrrrrrrrR',
    'RRRRRRRRRRRRRRRR',
    'rrrRroorrrrRroor',
    'rrrRrrrrrrrRrrrr',
    'rrrRrrrrrrrRrrrr',
  ],
  'px-city': [
    'cccccccccccccccc',
    'cCcccccccCcccccc',
    'cccccccccccccccc',
    'cccccCcccccccCcc',
    'cccccccccccccccc',
    'ccCcccccccCccccc',
    'cccccccccccccccc',
    'cccccccCcccccccC',
    'cccccccccccccccc',
    'cCcccccccCcccccc',
    'cccccccccccccccc',
    'cccccCcccccccCcc',
    'cccccccccccccccc',
    'ccCcccccccCccccc',
    'cccccccccccccccc',
    'cccccccCcccccccC',
  ],
  'px-sand': [
    'ssssssssssssssss',
    'ssSssssssssSssss',
    'ssssssssssssssss',
    'ssssssSssssssssS',
    'ssssssssssssssss',
    'sSssssssssSsssss',
    'ssssssssssssssss',
    'ssssssssSsssssss',
    'ssssssssssssssss',
    'sssSssssssssSsss',
    'ssssssssssssssss',
    'ssssssssssssssss',
    'Ssssssssssssssss',
    'ssssssSsssssssss',
    'ssssssssssssssss',
    'sssssssssssSssss',
  ],
  'px-work': [
    'pppppppPpppppppP',
    'pppppppPpppppppP',
    'pppppppPpppppppP',
    'PPPPPPPPPPPPPPPP',
    'pppPpppppppPpppp',
    'pppPpppppppPpppp',
    'pppPpppppppPpppp',
    'PPPPPPPPPPPPPPPP',
    'pppppppPpppppppP',
    'pppppppPpppppppP',
    'pppppppPpppppppP',
    'PPPPPPPPPPPPPPPP',
    'pppPpppppppPpppp',
    'pppPpppppppPpppp',
    'pppPpppppppPpppp',
    'PPPPPPPPPPPPPPPP',
  ],
};

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Immagine {width, height, data} (RGBA) per MapLibre `addImage`, oppure null se il nome non esiste. */
export function patternImage(name) {
  const grid = GRIDS[name];
  if (!grid) return null;
  const h = grid.length;
  const w = grid[0].length;
  const data = new Uint8Array(w * h * 4);
  grid.forEach((row, y) => {
    for (let x = 0; x < w; x++) {
      const [r, g, b] = rgb(PAL[row[x]] ?? '#ff00ff');
      data.set([r, g, b, 255], (y * w + x) * 4);
    }
  });
  return { width: w, height: h, data };
}

export const PATTERN_NAMES = Object.keys(GRIDS);
