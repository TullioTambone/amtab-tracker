// RAPTOR (Round-bAsed Public Transit Optimized Router, Delling et al. 2012).
// Ogni round k trova gli arrivi migliori usando al massimo k bus. Restituisce le soluzioni
// Pareto-ottime per (orario di arrivo, numero di bus).

const INF = 0x7fffffff;
export const CHANGE_SLACK_S = 60; // margine minimo per cambiare bus alla stessa fermata

/**
 * @param {import('./timetable.js').Timetable} tt
 * @param {object} q
 * @param {{stop:number,dur:number,dist:number}[]} q.access  fermate raggiungibili dall'origine
 * @param {{stop:number,dur:number,dist:number}[]} q.egress  fermate da cui si raggiunge la destinazione
 * @param {number} q.t0         secondi dalla mezzanotte di q.days[0] (oggi)
 * @param {{off:number, active:Uint8Array}[]} q.days  giorni di servizio da considerare con offset in secondi
 * @param {number} [q.maxRounds=4]   massimo numero di bus
 * @param {number} [q.maxDurationS=10800]
 * @param {Map<number,number>} [q.delays]  ritardo live in secondi per indice di corsa (tt.trips)
 * @param {Set<string>} [q.bannedRoutes]  linee da non usare (per proporre alternative diverse)
 */
export function raptor(tt, q) {
  const { access, egress, t0, days } = q;
  const maxRounds = q.maxRounds ?? 4;
  const horizon = t0 + (q.maxDurationS ?? 3 * 3600);
  // Ritardi live (secondi) per indice di corsa: spostano tutti gli orari della corsa.
  const delays = q.delays?.size ? q.delays : null;
  let maxDelay = 0;
  let minDelay = 0;
  if (delays) for (const v of delays.values()) { if (v > maxDelay) maxDelay = v; if (v < minDelay) minDelay = v; }
  const nS = tt.stops.length;

  const best = new Int32Array(nS).fill(INF);
  const tau = [new Int32Array(nS).fill(INF)];
  const parent = [new Array(nS).fill(null)];
  let marked = new Set();

  for (const a of access) {
    const t = t0 + a.dur;
    if (t < tau[0][a.stop]) {
      tau[0][a.stop] = t;
      best[a.stop] = t;
      parent[0][a.stop] = { type: 'access', round: 0, dur: a.dur, dist: a.dist };
      marked.add(a.stop);
    }
  }

  const egressBy = new Map(egress.map((e) => [e.stop, e]));
  let bestDest = INF;
  const results = [];

  for (let k = 1; k <= maxRounds && marked.size; k++) {
    const prev = tau[k - 1];
    const prevPar = parent[k - 1];
    const cur = Int32Array.from(prev);
    const par = prevPar.slice();
    tau.push(cur);
    parent.push(par);

    // Pattern da scandire con la prima posizione marcata.
    const queue = new Map();
    for (const s of marked) {
      for (const [pi, pos] of tt.stopPatterns[s]) {
        if (q.bannedRoutes?.has(tt.patterns[pi].routeId)) continue;
        const p = queue.get(pi);
        if (p === undefined || pos < p) queue.set(pi, pos);
      }
    }
    const markedByRide = new Set();

    for (const [pi, startPos] of queue) {
      const p = tt.patterns[pi];
      const n = p.stops.length;
      const m = p.trips.length;
      let trip = -1; // indice di riga nel pattern
      let tripOff = 0;
      let boardPos = -1;

      for (let i = startPos; i < n; i++) {
        const s = p.stops[i];
        // 1) Scendere qui migliora l'arrivo?
        if (trip >= 0) {
          const a = p.arr[trip * n + i] + tripOff;
          if (a < best[s] && a < bestDest) {
            cur[s] = a;
            best[s] = a;
            par[s] = { type: 'ride', round: k, pattern: pi, row: trip, off: tripOff, boardPos, alightPos: i };
            markedByRide.add(s);
          }
        }
        // 2) Si può prendere una corsa precedente da qui?
        if (prev[s] === INF) continue;
        const slack = prevPar[s]?.type === 'ride' ? CHANGE_SLACK_S : 0;
        const ready = prev[s] + slack;
        let curDep = trip >= 0 ? p.dep[trip * n + i] + tripOff : INF;
        if (ready > curDep) continue;
        for (const d of days) {
          // Con i ritardi live una corsa programmata prima può passare dopo: si cerca da
          // `ready - maxDelay` e ci si ferma quando nessuna corsa può più fare meglio.
          const target = ready - d.off - maxDelay;
          let lo = 0, hi = m;
          while (lo < hi) {
            const mid = (lo + hi) >> 1;
            if (p.dep[mid * n + i] < target) lo = mid + 1; else hi = mid;
          }
          for (let j = lo; j < m; j++) {
            const sched = p.dep[j * n + i] + d.off;
            if (sched + minDelay > horizon || sched + minDelay >= curDep) break;
            if (!d.active[p.trips[j]]) continue;
            const off = d.off + (delays?.get(p.trips[j]) ?? 0);
            const dj = p.dep[j * n + i] + off;
            if (dj < ready || dj > horizon) continue;
            if (dj < curDep) {
              trip = j;
              tripOff = off;
              boardPos = i;
              curDep = dj;
            }
            if (!delays) break; // senza ritardi la prima corsa valida è la migliore
          }
        }
      }
    }

    // Trasbordi a piedi dalle fermate raggiunte in bus.
    marked = new Set(markedByRide);
    for (const s of markedByRide) {
      for (const tr of tt.transfers[s]) {
        const a = cur[s] + tr.dur;
        if (a < best[tr.to] && a < bestDest) {
          cur[tr.to] = a;
          best[tr.to] = a;
          par[tr.to] = { type: 'walk', round: k, from: s, dur: tr.dur, dist: tr.dist };
          marked.add(tr.to);
        }
      }
    }

    // Destinazione raggiunta in questo round?
    let roundBest = null;
    for (const s of marked) {
      const e = egressBy.get(s);
      if (!e) continue;
      const a = cur[s] + e.dur;
      if (a < bestDest) {
        bestDest = a;
        roundBest = { stop: s, egress: e, arrival: a };
      }
    }
    if (roundBest) results.push({ rounds: k, ...roundBest, legs: reconstruct(tt, parent, k, roundBest.stop) });
  }

  return results;
}

/** Ricostruisce le tappe (dalla fine all'inizio) per la fermata s al round k. */
function reconstruct(tt, parent, k, s) {
  const legs = [];
  let round = k;
  let stop = s;
  for (let guard = 0; guard < 20; guard++) {
    const pr = parent[round][stop];
    if (!pr) throw new Error('Ricostruzione percorso fallita');
    if (pr.type === 'access') {
      legs.push({ type: 'access', toStop: stop, dur: pr.dur, dist: pr.dist });
      break;
    }
    if (pr.type === 'walk') {
      legs.push({ type: 'walk', fromStop: pr.from, toStop: stop, dur: pr.dur, dist: pr.dist });
      stop = pr.from;
      round = pr.round;
      continue;
    }
    const p = tt.patterns[pr.pattern];
    legs.push({ type: 'ride', pattern: pr.pattern, row: pr.row, off: pr.off, boardPos: pr.boardPos, alightPos: pr.alightPos });
    stop = p.stops[pr.boardPos];
    round = pr.round - 1;
  }
  return legs.reverse();
}
