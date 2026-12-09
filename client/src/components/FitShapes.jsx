import { useEffect } from 'react';
import { useMap } from 'react-leaflet';

/** Inquadra i tracciati della linea. */
export default function FitShapes({ shapes }) {
  const map = useMap();
  useEffect(() => {
    const pts = shapes.flat();
    if (pts.length > 1) map.fitBounds(pts, { padding: [40, 40], maxZoom: 15 });
  }, [shapes, map]);
  return null;
}
