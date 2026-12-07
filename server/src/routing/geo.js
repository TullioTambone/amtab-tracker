const R = 6371008.8;
const rad = (d) => (d * Math.PI) / 180;

export function haversine(lat1, lon1, lat2, lon2) {
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Griglia semplice per trovare i punti vicini senza scandire tutto. Celle di ~cellM metri. */
export class SpatialGrid {
  constructor(points, cellM = 500) {
    this.points = points; // [{lat, lon, ...}]
    this.dLat = cellM / 111_320;
    this.dLon = cellM / (111_320 * Math.cos(rad(41.1))); // Bari
    this.cells = new Map();
    points.forEach((p, i) => {
      const k = this.key(p.lat, p.lon);
      let c = this.cells.get(k);
      if (!c) this.cells.set(k, (c = []));
      c.push(i);
    });
  }

  key(lat, lon) {
    return `${Math.floor(lat / this.dLat)}:${Math.floor(lon / this.dLon)}`;
  }

  /** Indici e distanze dei punti entro radiusM, ordinati per distanza. */
  near(lat, lon, radiusM) {
    const span = Math.max(1, Math.ceil((radiusM / 111_320) / this.dLat));
    const ci = Math.floor(lat / this.dLat);
    const cj = Math.floor(lon / this.dLon);
    const out = [];
    for (let i = ci - span; i <= ci + span; i++) {
      for (let j = cj - span; j <= cj + span; j++) {
        const c = this.cells.get(`${i}:${j}`);
        if (!c) continue;
        for (const idx of c) {
          const p = this.points[idx];
          const d = haversine(lat, lon, p.lat, p.lon);
          if (d <= radiusM) out.push({ idx, dist: d });
        }
      }
    }
    return out.sort((a, b) => a.dist - b.dist);
  }
}
