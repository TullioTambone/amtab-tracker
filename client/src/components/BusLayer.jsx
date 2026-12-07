import { useEffect, useRef } from 'react';
import { useMap } from 'react-leaflet';
import L from 'leaflet';
import { routeColor, textOn } from '../lib/color.js';
import { STALE_VEHICLE_MS } from '../config.js';

const ANIM_MS = 1800;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

function html(v, route, selected) {
  const bg = routeColor(v.routeColor ?? route?.color) ?? 'var(--primary)';
  const fg = bg.startsWith('#') ? textOn(bg, v.routeTextColor ?? route?.textColor) : 'var(--on-primary)';
  const label = String(v.routeShortName ?? route?.shortName ?? v.routeId ?? '?').replace(/\/$/, '');
  const stale = v.timestamp && Date.now() - Date.parse(v.timestamp) > STALE_VEHICLE_MS;
  const arrow = Number.isFinite(v.dir)
    ? `<i class="bus-dir" style="transform:rotate(${v.dir}deg)"><b style="border-bottom-color:${bg}"></b></i>`
    : '';
  return `<div class="bus ${stale ? 'stale' : ''} ${selected ? 'selected' : ''}">${arrow}<span style="background:${bg};color:${fg}">${label}</span></div>`;
}

/**
 * Livello dei bus gestito direttamente con Leaflet: i marker vengono spostati
 * con un'animazione fluida tra un aggiornamento e l'altro, invece di saltare.
 */
export default function BusLayer({ vehicles, routesById, selectedId, onSelect, follow }) {
  const map = useMap();
  const markers = useRef(new Map());
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  useEffect(() => {
    const seen = new Set();
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const v of vehicles) {
      seen.add(v.id);
      const route = routesById?.[v.routeId];
      const key = `${v.routeId}|${v.dir == null ? '' : Math.round(v.dir / 10)}|${v.id === selectedId}|${v.timestamp}`;
      let m = markers.current.get(v.id);
      if (!m) {
        m = L.marker([v.lat, v.lon], {
          icon: L.divIcon({ className: 'bus-icon', html: html(v, route, v.id === selectedId), iconSize: [36, 36], iconAnchor: [18, 18] }),
          keyboard: true,
          title: `Linea ${v.routeShortName ?? v.routeId}`,
          riseOnHover: true,
        }).addTo(map);
        m.on('click', () => onSelectRef.current?.(m._vid));
        m._key = key;
        markers.current.set(v.id, m);
      } else {
        if (m._key !== key) {
          m.setIcon(L.divIcon({ className: 'bus-icon', html: html(v, route, v.id === selectedId), iconSize: [36, 36], iconAnchor: [18, 18] }));
          m._key = key;
        }
        animate(m, [v.lat, v.lon], reduce ? 0 : ANIM_MS);
      }
      m._vid = v.id;
      m.setZIndexOffset(v.id === selectedId ? 1000 : 0);
    }
    for (const [id, m] of markers.current) {
      if (!seen.has(id)) {
        stopAnim(m);
        m.remove();
        markers.current.delete(id);
      }
    }
  }, [vehicles, routesById, selectedId, map]);

  // Segui il bus selezionato
  useEffect(() => {
    if (!follow || !selectedId) return;
    const v = vehicles.find((x) => x.id === selectedId);
    if (v) map.panTo([v.lat, v.lon], { animate: true, duration: 1.5 });
  }, [follow, selectedId, vehicles, map]);

  useEffect(
    () => () => {
      for (const m of markers.current.values()) {
        stopAnim(m);
        m.remove();
      }
      markers.current.clear();
    },
    [],
  );

  return null;
}

// Un solo ciclo requestAnimationFrame per tutti i bus (invece di uno per marker):
// con 50-60 bus che si muovono insieme il telefono lavora molto meno.
const moving = new Map(); // marker -> { from, to, start, duration }
let raf = 0;

function frame(t) {
  for (const [marker, a] of moving) {
    const k = Math.min(1, (t - a.start) / a.duration);
    const e = ease(k);
    marker.setLatLng([a.from.lat + (a.to[0] - a.from.lat) * e, a.from.lng + (a.to[1] - a.from.lng) * e]);
    if (k >= 1) moving.delete(marker);
  }
  raf = moving.size ? requestAnimationFrame(frame) : 0;
}

function stopAnim(marker) {
  moving.delete(marker);
}

function animate(marker, to, duration) {
  const from = marker.getLatLng();
  // Niente animazione se la scheda non è visibile o il bus non si è mosso
  if (!duration || document.hidden || (from.lat === to[0] && from.lng === to[1])) {
    moving.delete(marker);
    marker.setLatLng(to);
    return;
  }
  moving.set(marker, { from, to, start: performance.now(), duration });
  if (!raf) raf = requestAnimationFrame(frame);
}
