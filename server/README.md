# Server AMTAB (Node.js + Express)

Scarica periodicamente i feed GTFS-RT JSON di AMTAB Bari, li tiene in cache in memoria
ed espone API REST in camelCase per il frontend PWA.

## Avvio

```bash
cd server
npm install
npm start               # feed reali AMTAB, porta 3000
npm run dev:fixtures    # usa i file di esempio in fixtures/ (offline)
npm test
```

## API

| Endpoint | Descrizione |
| --- | --- |
| `GET /api/vehicles?routeId=` | Posizioni dei mezzi: `[{id, label, routeId, tripId, startDate, lat, lon, bearing, speed, currentStopSequence, stopId, currentStatus, timestamp}]` |
| `GET /api/trip-updates?routeId=&tripId=&stopId=` | Ritardi: `[{id, tripId, routeId, vehicleId, delay, timestamp, stopTimeUpdates: [{stopSequence, stopId, arrival: {delay, time}, departure: {delay, time}, scheduleRelationship}]}]` |
| `GET /api/health` | Stato dei due feed (età, errori). 200 se ok, 503 se degradato |

- Tempi in ISO 8601 (UTC), ritardi in secondi.
- Prima del primo download riuscito le API rispondono `503` con `Retry-After`.
- Se un aggiornamento fallisce si continua a servire l'ultimo dato valido; gli header
  `X-Feed-Timestamp`, `X-Fetched-At` e `X-Data-Stale` dicono quanto è fresco.

## Variabili d'ambiente

| Variabile | Default |
| --- | --- |
| `PORT` | `3000` |
| `FEED_SOURCE` | `live` (oppure `fixtures`) |
| `POLL_INTERVAL_MS` | `15000` |
| `FETCH_TIMEOUT_MS` | `8000` |
| `STALE_AFTER_MS` | `60000` |
| `VEHICLE_POSITIONS_URL` | `https://avl.amtab.it/WSExportGTFS_RT/api/gtfs/VechiclePosition` (sic) |
| `TRIP_UPDATES_URL` | `https://avl.amtab.it/WSExportGTFS_RT/api/gtfs/TripUpdates` |
| `CORS_ORIGIN` | vuoto (nessun header CORS; in dev si usa il proxy di Vite) |
| `CLIENT_DIST` | vuoto; se impostato (es. `../client/dist`) serve anche la build del frontend |

## Ipotesi (da verificare)

- Il feed AMTAB usa chiavi PascalCase (`Header`, `Entities`, `Vehicle`, `TripUpdate`, `StopTimeUpdates`),
  con alcune in snake_case (`schedule_relationship`). Basato su `fixtures/` (feed del 21/03/2026).
- `Speed` è in km/h (valori 0-61: in m/s sarebbero irrealistici). Il server lo passa così com'è.
- AMTAB non invia `Bearing`: `bearing` è sempre `null` finché non compare.
- Ogni TripUpdate di esempio ha un solo StopTimeUpdate (la fermata corrente), quindi per stimare
  gli arrivi alle fermate successive servirà il GTFS statico.
- `/api/stops` e `/api/routes` non ci sono ancora: richiedono il GTFS statico, che va procurato.
