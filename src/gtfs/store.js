// Tiene in memoria la versione corrente del GTFS statico e la aggiorna periodicamente.
// Sorgenti: file/cartella locale (GTFS_PATH) e, se configurato, download da GTFS_URL
// con If-Modified-Since (AMTAB pubblica una nuova versione ogni 2-3 settimane).
import { EventEmitter } from 'node:events';
import { mkdir, rename, stat, utimes, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { loadGtfs } from './loader.js';

export class GtfsStore extends EventEmitter {
  constructor({ localPath, url = null, refreshMs = 6 * 3600_000, timeoutMs = 60_000, logger = console }) {
    super();
    Object.assign(this, { localPath, url, refreshMs, timeoutMs, logger });
    this.data = null;
    this.lastError = null;
    this.lastCheckAt = null;
    this.timer = null;
  }

  get() {
    return this.data;
  }

  async loadLocal() {
    try {
      const info = await stat(this.localPath);
      const data = await loadGtfs(this.localPath, { version: info.mtime.toISOString() });
      this.#set(data);
      return true;
    } catch (err) {
      if (err.code !== 'ENOENT') this.#fail(err);
      return false;
    }
  }

  /** Scarica il GTFS solo se è cambiato. Restituisce true se è stata caricata una nuova versione. */
  async download() {
    if (!this.url) return false;
    this.lastCheckAt = new Date().toISOString();
    try {
      const headers = {};
      const info = await stat(this.localPath).catch(() => null);
      if (info?.isFile()) headers['If-Modified-Since'] = info.mtime.toUTCString();
      const res = await fetch(this.url, { headers, signal: AbortSignal.timeout(this.timeoutMs) });
      if (res.status === 304) return false;
      if (!res.ok) throw new Error(`HTTP ${res.status} da ${this.url}`);
      const buf = Buffer.from(await res.arrayBuffer());
      await mkdir(path.dirname(this.localPath), { recursive: true });
      const tmp = `${this.localPath}.tmp`;
      await writeFile(tmp, buf);
      // Verifica che lo zip sia leggibile prima di sostituire quello buono.
      const data = await loadGtfs(tmp);
      await rename(tmp, this.localPath);
      const lm = Date.parse(res.headers.get('last-modified') ?? '');
      if (Number.isFinite(lm)) await utimes(this.localPath, new Date(), new Date(lm));
      data.version = Number.isFinite(lm) ? new Date(lm).toISOString() : new Date().toISOString();
      this.#set(data);
      return true;
    } catch (err) {
      this.#fail(err);
      return false;
    }
  }

  async start() {
    await this.loadLocal();
    await this.download();
    if (this.url) {
      this.timer = setInterval(() => this.download(), this.refreshMs);
      this.timer.unref?.();
    }
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
  }

  status() {
    const d = this.data;
    return {
      ready: !!d,
      version: d?.version ?? null,
      loadedAt: d?.loadedAt ?? null,
      validFrom: d?.validFrom ?? null,
      validTo: d?.validTo ?? null,
      // Orari scaduti: serve una nuova versione del GTFS (AMTAB la pubblica ogni 2-3 settimane).
      expired: d?.validTo ? d.validTo < new Date().toISOString().slice(0, 10).replaceAll('-', '') : null,
      stops: d?.stops.size ?? 0,
      routes: d?.routes.size ?? 0,
      trips: d?.trips.size ?? 0,
      lastCheckAt: this.lastCheckAt,
      lastError: this.lastError,
    };
  }

  #set(data) {
    this.data = data;
    this.lastError = null;
    this.logger.info(`[gtfs] caricato: ${data.stops.size} fermate, ${data.routes.size} linee, ${data.trips.size} corse (${data.validFrom}-${data.validTo})`);
    this.emit('update', data);
  }

  #fail(err) {
    this.lastError = err?.message ?? String(err);
    this.logger.warn(`[gtfs] errore: ${this.lastError}`);
  }
}
