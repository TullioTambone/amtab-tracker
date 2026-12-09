import { useEffect, useState } from 'react';
import { TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import { useTheme } from '../theme/useTheme.js';
import { useMapStyle } from '../theme/useMapStyle.js';
import { MAP_TILES, OFM_ATTRIBUTION, AMTAB_ATTRIBUTION } from '../config.js';
import { cssVar } from '../theme/cssVar.js';
import { retroStyle, splitLabels } from '../map/retroStyle.js';
import { patternImage, PATTERN_NAMES } from '../map/retroPatterns.js';

const TRANSFORMS = { retro: retroStyle };

/** URL dello stile, oppure lo stile già trasformato (scaricato e ridisegnato nel browser). */
async function resolveStyle(def, theme) {
  const url = typeof def.style === 'function' ? def.style(theme) : def.style;
  const t = TRANSFORMS[def.transform];
  if (!t && !def.crispLabels) return url;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Stile non disponibile (${res.status})`);
  const json = await res.json();
  return t ? t(json) : json;
}

/**
 * Sfondo della mappa secondo lo stile scelto dall'utente (vedi MAP_STYLES in config.js).
 * Da usare dentro <MapContainer> al posto di <TileLayer>. Nessuna prop obbligatoria;
 * `forceStyle` permette di imporre uno stile a una singola mappa.
 */
export default function BaseLayer({ forceStyle }) {
  const { theme } = useTheme();
  const { style: chosen, buildings } = useMapStyle();
  const style = forceStyle ?? chosen;
  const [glFailed, setGlFailed] = useState(false);
  const map = useMap();

  // Fonte di orari e posizioni dei bus, accanto alle attribuzioni della mappa.
  useEffect(() => {
    map.attributionControl?.addAttribution(AMTAB_ATTRIBUTION);
    return () => map.attributionControl?.removeAttribution(AMTAB_ATTRIBUTION);
  }, [map]);

  // Segna lo stile attivo sulla pagina: il CSS rende "pixel" anche bus e pulsanti quando è l'8-bit
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.mapStyle = style.id;
    return () => {
      if (root.dataset.mapStyle === style.id) delete root.dataset.mapStyle;
    };
  }, [style.id]);

  if (style.kind === 'vector' && !glFailed && webglAvailable()) {
    return <VectorLayer key={`${style.id}-${theme}`} def={style} theme={theme} buildings={buildings} onFail={() => setGlFailed(true)} />;
  }
  return <TileLayer key={theme} {...MAP_TILES[theme]} />;
}

/**
 * Risoluzione della mappa vettoriale: i telefoni hanno spesso devicePixelRatio 3, che vuol dire
 * disegnare 9 pixel per ogni punto. Oltre 2 la differenza non si vede ma la mappa diventa a scatti.
 */
function glPixelRatio() {
  return Math.min(window.devicePixelRatio || 1, 2);
}

let webgl;
function webglAvailable() {
  if (webgl === undefined) {
    try {
      const c = document.createElement('canvas');
      webgl = !!(c.getContext('webgl2') || c.getContext('webgl'));
    } catch {
      webgl = false;
    }
  }
  return webgl;
}

// Librerie MapLibre caricate una sola volta e solo se serve una mappa vettoriale.
let libs;
function loadLibs() {
  if (!libs) {
    // Il plugin importa maplibre-gl e registra L.maplibreGL sul modulo Leaflet.
    // MapLibre 6 cerca il worker accanto al proprio file: col bundle va indicato esplicitamente.
    libs = Promise.all([
      import('maplibre-gl'),
      import('maplibre-gl/dist/maplibre-gl-worker.mjs?url'),
      import('maplibre-gl/dist/maplibre-gl.css'),
    ])
      .then(([ml, worker]) => {
        (ml.setWorkerUrl ?? ml.default?.setWorkerUrl)?.(worker.default);
        return import('@maplibre/maplibre-gl-leaflet');
      })
      .catch((e) => {
        libs = null;
        throw e;
      });
  }
  return libs;
}

function VectorLayer({ def, theme, buildings, onFail }) {
  const map = useMap();
  const [gl, setGl] = useState(null);

  useEffect(() => {
    let layer;
    let labels;
    let alive = true;
    Promise.all([loadLibs(), resolveStyle(def, theme)])
      .then(([, resolved]) => {
        if (!alive) return;
        if (!L.maplibreGL) throw new Error('Plugin MapLibre non disponibile');
        const parts = def.crispLabels ? splitLabels(resolved) : { base: resolved };
        layer = L.maplibreGL({
          style: parts.base,
          pixelRatio: def.pixelRatio ?? glPixelRatio(),
          className: def.className,
          attributionControl: { customAttribution: OFM_ATTRIBUTION },
          interactive: false,
          fadeDuration: 0,
        });
        layer.addTo(map);
        // Texture pixel-art (px-*) dello stile 8-bit: ogni pixel della texture = 2 px a schermo.
        // Vanno caricate subito: lo sfondo (background-pattern) non genera "styleimagemissing".
        const baseGl = layer.getMaplibreMap();
        const addPattern = (id) => {
          const img = String(id).startsWith('px-') && !baseGl.hasImage(id) && patternImage(id);
          if (img) baseGl.addImage(id, img, { pixelRatio: 0.5 });
        };
        if (def.transform === 'retro') {
          const addAll = () => PATTERN_NAMES.forEach(addPattern);
          if (baseGl.isStyleLoaded()) addAll();
          else baseGl.once('style.load', addAll);
          baseGl.on('styleimagemissing', (e) => addPattern(e.id));
        }
        // Scritte a piena risoluzione sopra la base (aggiunte dopo, quindi disegnate sopra)
        if (parts.labels) {
          labels = L.maplibreGL({
            style: parts.labels,
            pixelRatio: glPixelRatio(),
            className: 'map-labels',
            attributionControl: false,
            interactive: false,
            fadeDuration: 0,
          });
          labels.addTo(map);
        }
        const glMap = layer.getMaplibreMap();
        glMap.on('error', (e) => {
          // Uno stile che non si carica (rete, servizio giù) fa ripiegare sulle tile classiche
          if (!glMap.isStyleLoaded() && /style|fetch|Failed/i.test(String(e?.error?.message ?? ''))) onFail();
        });
        setGl(glMap);
      })
      .catch(() => alive && onFail());
    return () => {
      alive = false;
      if (layer) map.removeLayer(layer);
      if (labels) map.removeLayer(labels);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, def, theme]);

  // Palazzi: mostra/nasconde i layer degli edifici dello stile
  useEffect(() => {
    if (!gl) return undefined;
    const apply = () => applyBuildings(gl, buildings, theme);
    if (gl.isStyleLoaded()) apply();
    gl.on('style.load', apply);
    return () => gl.off('style.load', apply);
  }, [gl, buildings, theme]);

  return null;
}

/** Imposta la visibilità degli edifici; se lo stile non li disegna, aggiunge un layer semplice. */
export function applyBuildings(gl, show, theme) {
  const style = gl.getStyle();
  if (!style) return;
  const layers = style.layers.filter((l) => l['source-layer'] === 'building' && !l.id.startsWith('amtab-'));
  for (const l of layers) gl.setLayoutProperty(l.id, 'visibility', show ? 'visible' : 'none');
  const source = Object.entries(style.sources).find(([, s]) => s.type === 'vector')?.[0];
  if (!layers.length && show && source && !gl.getLayer('amtab-buildings')) {
    const firstSymbol = style.layers.find((l) => l.type === 'symbol')?.id;
    gl.addLayer(
      {
        id: 'amtab-buildings',
        type: 'fill',
        source,
        'source-layer': 'building',
        minzoom: 14,
        paint: { 'fill-color': theme === 'dark' ? '#2a2b30' : '#e4e1dc', 'fill-outline-color': cssVar('--border') || '#ccc' },
      },
      firstSymbol,
    );
  }
  if (gl.getLayer('amtab-buildings')) gl.setLayoutProperty('amtab-buildings', 'visibility', show ? 'visible' : 'none');
}
