# AMTAB Bari Tracker – client PWA

Frontend React (Vite) installabile come PWA. Replica le schermate dell'app Flutter `amtab_bari_tracker`:

- **Mappa** (`/`): bus in tempo reale (aggiornamento ogni 10 s, in pausa quando la scheda è nascosta), filtro per linea, posizione dell'utente, fermate visibili da zoom 16.
- **Cerca fermata** (`/cerca`): ricerca per nome o codice (ignora accenti e maiuscole), fermate vicine ordinate per distanza.
- **Dettaglio fermata** (`/fermata/:id`): prossimi passaggi con ritardo e indicatore "tempo reale", aggiornati ogni 30 s.

Mappa con Leaflet + OpenStreetMap (nessuna chiave API). Distanze con la formula dell'haversine (`src/lib/geo.js`).

## Comandi

```bash
npm install
npm run mock     # API finta su :3000 (per sviluppare senza backend)
npm run dev      # Vite su :5173, /api inoltrato a http://localhost:3000
npm test         # test delle funzioni di distanza, ricerca e orari
npm run build    # produce dist/ (con sw.js e manifest.webmanifest)
```

`VITE_API_PROXY` cambia il target del proxy in sviluppo; `VITE_API_BASE` cambia il prefisso API in produzione (default `/api`, stessa origine).

## Contratto API atteso (backend in `/server`)

| Endpoint | Risposta |
|---|---|
| `GET /api/vehicles` | `[{id, label, routeId, tripId, lat, lon, bearing, speed, timestamp}]` |
| `GET /api/routes` | `[{id, shortName, longName, color}]` |
| `GET /api/stops` | tutte le fermate `[{id, code, name, lat, lon}]` |
| `GET /api/stops/:id` | `{id, code, name, lat, lon, description?}` |
| `GET /api/stops/:id/arrivals` | `[{routeId, routeShortName, routeLongName?, routeColor?, tripId, headsign, scheduledTime, estimatedTime, delaySeconds, realtime}]` (orari ISO 8601) |

## Ipotesi di questa prima versione

- Il backend serve anche i file di `dist/` sullo stesso dominio (niente CORS). Su Hostinger va servito in HTTPS, requisito per service worker e geolocalizzazione.
- `speed` è mostrata in km/h come nell'app Flutter (il feed AMTAB non dichiara l'unità).
- I dati realtime (`/api/vehicles`, `/arrivals`) non vengono messi in cache dal service worker; fermate e linee sì (NetworkFirst), così come le tile della mappa.
- Le tile OSM pubbliche vanno bene per un uso leggero; con traffico reale conviene un provider di tile dedicato.
