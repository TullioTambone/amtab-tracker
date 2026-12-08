import { useEffect, useMemo, useState } from 'react';
import { CircleMarker, Polyline, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import BusLayer from '../../components/BusLayer.jsx';
import { cssVar } from '../../theme/cssVar.js';
import { routeColor } from '../../lib/color.js';
import { legPath } from '../../lib/route.js';
import { useStops } from '../../lib/hooks.js';
import { STOPS_MIN_ZOOM } from '../../config.js';

// Leaflet non accetta var(--x): i colori del tema si leggono al momento del disegno.
const themeColor = (name, fallback) => cssVar(name) || fallback;
export const lineColor = (gtfsColor) => routeColor(gtfsColor) ?? themeColor('--primary', '#4F7A5A');

/** Adatta la vista ai punti dati, lasciando spazio per i pannelli sopra e sotto la mappa. */
export function FitTo({ points, padTop = 30, padBottom = 30, padLeft = 30, maxZoom = 17 }) {
  const map = useMap();
  const key = points.map((p) => p.join(',')).join(';');
  useEffect(() => {
    if (!points.length) return;
    if (points.length === 1) map.setView(points[0], 16);
    else map.fitBounds(points, { paddingTopLeft: [padLeft, padTop], paddingBottomRight: [30, padBottom], maxZoom });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map, padTop, padBottom, padLeft]);
  return null;
}

/** Tutte le fermate nell'area visibile, come nella tab Mappa (da zoom STOPS_MIN_ZOOM in su). */
export function StopsLayer() {
  const { stops } = useStops();
  const map = useMap();
  const [view, setView] = useState(() => ({ zoom: map.getZoom(), bounds: map.getBounds() }));
  useMapEvents({ moveend: () => setView({ zoom: map.getZoom(), bounds: map.getBounds() }) });
  const visible = useMemo(() => {
    if (!stops || view.zoom < STOPS_MIN_ZOOM) return [];
    // ponytail: tetto 1000 marker come nella tab Mappa
    return stops.filter((s) => view.bounds.contains([s.lat, s.lon])).slice(0, 1000);
  }, [stops, view]);
  const surface = themeColor('--surface', '#fff');
  const fill = themeColor('--map-stop', '#5f6368');
  const r = view.zoom >= 16 ? 5 : view.zoom === 15 ? 4 : 3;
  return visible.map((s) => (
    <CircleMarker key={s.id} center={[s.lat, s.lon]} radius={r} pathOptions={{ color: surface, weight: 1, fillColor: fill, fillOpacity: 0.85 }}>
      <Tooltip>{s.name}</Tooltip>
    </CircleMarker>
  ));
}

/**
 * Disegna un itinerario: tratti a piedi tratteggiati, bus col colore della linea,
 * fermate di salita/discesa, partenza/arrivo e i bus live delle linee usate.
 */
export default function RouteLayers({ itinerary, from, to, activeLeg = null, vehicles = [], liveByTrip, selectedVehicleId, allBuses = false }) {
  const legs = itinerary?.legs ?? [];
  const busLegs = legs.filter((l) => l.mode === 'bus');

  // Bus da mostrare: quelli delle linee dell'itinerario (il tuo bus in evidenza);
  // senza itinerario (ricerca in corso o nessuna destinazione) tutti i bus AMTAB.
  const shown = useMemo(() => {
    if (allBuses) return vehicles;
    const routes = new Set(busLegs.map((l) => l.routeId));
    return vehicles.filter((v) => routes.has(v.routeId));
  }, [vehicles, busLegs, allBuses]);

  const mainVehicle = useMemo(() => {
    if (selectedVehicleId) return selectedVehicleId;
    for (const l of busLegs) {
      const live = liveByTrip?.get(l.tripId);
      if (live?.vehicle && live.status !== 'passed') return live.vehicle.id;
      const v = vehicles.find((x) => x.tripId === l.tripId);
      if (v) return v.id;
    }
    return null;
  }, [busLegs, liveByTrip, vehicles, selectedVehicleId]);

  const surface = themeColor('--surface', '#fff');
  const dim = (i) => activeLeg != null && i !== activeLeg;

  return (
    <>
      {legs.map((l, i) => (
        <Polyline
          key={`${i}-${activeLeg}`}
          positions={legPath(l)}
          pathOptions={l.mode === 'bus'
            ? { color: lineColor(l.routeColor), weight: dim(i) ? 4 : 7, opacity: dim(i) ? 0.45 : 0.95 }
            : { color: themeColor('--text-2', '#5f6368'), weight: 4, dashArray: '2 8', lineCap: 'round', opacity: dim(i) ? 0.45 : 0.95 }}
        />
      ))}
      {busLegs.flatMap((l) => (l.stops ?? []).slice(1, -1).map((s) => ({ ...s, color: lineColor(l.routeColor) }))).map((s, i) => (
        <CircleMarker key={`m${i}`} center={[s.lat, s.lon]} radius={4} pathOptions={{ color: s.color, weight: 2, fillColor: surface, fillOpacity: 1 }}>
          <Tooltip>{s.name}</Tooltip>
        </CircleMarker>
      ))}
      {busLegs.flatMap((l) => [l.from, l.to]).map((s, i) => (
        <CircleMarker key={`s${i}`} center={[s.lat, s.lon]} radius={6} pathOptions={{ color: surface, weight: 2, fillColor: themeColor('--text', '#15171a'), fillOpacity: 1 }}>
          <Tooltip>{s.name}</Tooltip>
        </CircleMarker>
      ))}
      {from && <CircleMarker center={[from.lat, from.lon]} radius={8} pathOptions={{ color: surface, weight: 3, fillColor: themeColor('--text', '#15171a'), fillOpacity: 1 }} />}
      {to && <CircleMarker center={[to.lat, to.lon]} radius={10} pathOptions={{ color: surface, weight: 3, fillColor: themeColor('--primary', '#4F7A5A'), fillOpacity: 1 }} />}
      {shown.length > 0 && <BusLayer vehicles={shown} selectedId={mainVehicle} />}
    </>
  );
}
