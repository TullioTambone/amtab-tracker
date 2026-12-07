// Polling periodico di un feed con cache in memoria dell'ultimo dato valido.
import { readFile } from 'node:fs/promises';
import { feedTimestamp } from './normalize.js';

export class FeedCache {
  /**
   * @param {object} opts
   * @param {string} opts.name
   * @param {() => Promise<unknown>} opts.load  restituisce il JSON grezzo del feed
   * @param {(raw: unknown) => unknown[]} opts.normalize
   * @param {number} opts.intervalMs
   * @param {number} opts.staleAfterMs
   * @param {{info: Function, warn: Function}} [opts.logger]
   */
  constructor({ name, load, normalize, intervalMs, staleAfterMs, logger = console, onUpdate = null }) {
    Object.assign(this, { name, load, normalize, intervalMs, staleAfterMs, logger, onUpdate });
    this.data = null;
    this.feedTimestamp = null;
    this.fetchedAt = null;
    this.lastError = null;
    this.lastErrorAt = null;
    this.consecutiveFailures = 0;
    this.timer = null;
    this.inFlight = null;
  }

  async refresh() {
    // Evita richieste sovrapposte se il server AMTAB è lento.
    if (this.inFlight) return this.inFlight;
    this.inFlight = (async () => {
      try {
        const raw = await this.load();
        const data = this.normalize(raw);
        this.data = data;
        this.feedTimestamp = feedTimestamp(raw);
        this.fetchedAt = Date.now();
        this.onUpdate?.(data, raw);
        if (this.consecutiveFailures > 0) this.logger.info(`[${this.name}] feed di nuovo disponibile`);
        this.consecutiveFailures = 0;
        this.lastError = null;
      } catch (err) {
        this.consecutiveFailures += 1;
        this.lastError = err?.message ?? String(err);
        this.lastErrorAt = Date.now();
        // Logga il primo errore e poi uno ogni 20 per non intasare i log.
        if (this.consecutiveFailures === 1 || this.consecutiveFailures % 20 === 0) {
          this.logger.warn(`[${this.name}] aggiornamento fallito (${this.consecutiveFailures}x): ${this.lastError}`);
        }
      } finally {
        this.inFlight = null;
      }
    })();
    return this.inFlight;
  }

  start() {
    if (this.timer) return;
    this.refresh();
    this.timer = setInterval(() => this.refresh(), this.intervalMs);
    this.timer.unref?.();
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
  }

  isStale(now = Date.now()) {
    return this.fetchedAt === null || now - this.fetchedAt > this.staleAfterMs;
  }

  status(now = Date.now()) {
    return {
      ready: this.data !== null,
      stale: this.isStale(now),
      count: this.data?.length ?? 0,
      feedTimestamp: this.feedTimestamp ? new Date(this.feedTimestamp * 1000).toISOString() : null,
      fetchedAt: this.fetchedAt ? new Date(this.fetchedAt).toISOString() : null,
      ageSeconds: this.fetchedAt ? Math.round((now - this.fetchedAt) / 1000) : null,
      consecutiveFailures: this.consecutiveFailures,
      lastError: this.lastError,
    };
  }
}

export function httpJsonLoader(url, timeoutMs) {
  return async () => {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} da ${url}`);
    return res.json();
  };
}

export function fileJsonLoader(path) {
  return async () => JSON.parse(await readFile(path, 'utf8'));
}
