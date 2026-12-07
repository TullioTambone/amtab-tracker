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

Tutte le risposte sono JSON camelCase, tempi ISO 8601 (UTC), ritardi in secondi, campi `null` se mancano.
Gli id di linea possono contenere `/` (es. `02/`): usare `encodeURIComponent`.

| Endpoint | Descrizione |
| --- | --- |
| `GET /api/vehicles?routeId=` | Bus live arricchiti col GTFS: `id, label, routeId, routeShortName, routeLongName, routeColor, routeTextColor, tripId, headsign, lat, lon, bearing, speed, delaySeconds, nextStopId, nextStopName, currentStopSequence, stopId, currentStatus, timestamp, ageSeconds` |
| `GET /api/stops` | Tutte le fermate: `[{id, code, name, lat, lon, routeIds}]` |
| `GET /api/stops?q=&lat=&lon=&limit=` | Ricerca fermate (con `lat/lon` a parità di punteggio vince la più vicina, e c'è `distanceM`) |
| `GET /api/stops/:id` | Fermata con tutte le linee che ci passano: `routes: [{id, shortName, color, textColor}]` |
| `GET /api/stops/:id/arrivals?limit=20&minutes=90&terminus=1` | Prossimi passaggi, vedi sotto |
| `GET /api/routes` | Linee ordinate per numero: `[{id, shortName, longName, color, textColor}]` |
| `GET /api/routes/:id` | Linea con `shapes` (array di polilinee `[[lat, lon], ...]`, una per percorso) e `stops` in ordine |
| `GET /api/search?q=&lat=&lon=` | `{stops: [...con routes], routes: [...]}`: ignora accenti, parole parziali, codice fermata, numero linea ("2" trova 02 e 02/) |
| `GET /api/trip-updates?routeId=&tripId=&stopId=` | Feed TripUpdates normalizzato |
| `GET /api/health` | Stato dei feed realtime e del GTFS (versione, validità, `expired`) |

### Prossimi passaggi
`[{routeId, routeShortName, routeLongName, routeColor, routeTextColor, tripId, headsign, scheduledTime, estimatedTime, delaySeconds, realtime, vehicleId, stopsAway, minutes, terminus}]`, ordinati per `estimatedTime`.

- Si parte dall'orario programmato del GTFS (oggi e corse di ieri dopo mezzanotte).
- Se la corsa ha un bus live: il ritardo viene propagato alle fermate successive, le fermate già superate
  vengono escluse, un bus in ritardo non ancora arrivato non finisce "nel passato", e `stopsAway`
  dice a quante fermate è.
- Ritardo: dall'orario previsto del TripUpdate confrontato con il nostro orario; se manca, stimato dalla
  posizione del bus rispetto alle fermate.
- I passaggi in cui non si sale (capolinea di arrivo) sono esclusi, salvo `terminus=1`.

### Tracking live
- Polling ogni 10 s. AMTAB non invia la direzione: `bearing` è calcolato dal movimento tra due letture
  (oppure verso la prossima fermata).
- `routeId` viene da `trips.txt` (il realtime a volte usa id diversi, es. "CPJ").
- I bus con posizione più vecchia di 10 minuti non vengono mostrati (`VEHICLE_MAX_AGE_S`).

### Calcolo percorso
`GtfsData.toRoutingInput()` (in `src/gtfs/loader.js`) dà i dati statici al modulo di routing;
`createApp({ extend })` permette di montare router aggiuntivi sotto `/api`.

## Ipotesi (da verificare)

- Il feed AMTAB usa chiavi PascalCase (`Header`, `Entities`, `Vehicle`, `TripUpdate`, `StopTimeUpdates`),
  con alcune in snake_case (`schedule_relationship`). Basato su `fixtures/` (feed del 21/03/2026).
- `Speed` è in km/h (valori 0-61: in m/s sarebbero irrealistici). Il server lo passa così com'è.
- AMTAB non invia `Bearing`: `bearing` è sempre `null` finché non compare.
- Ogni TripUpdate di esempio ha un solo StopTimeUpdate (la fermata corrente), quindi per stimare
  gli arrivi alle fermate successive servirà il GTFS statico.
- In modalità fixtures l'orologio del server parte dall'orario dei feed di esempio (21/03/2026), e
  `fixtures/gtfs` è un sottoinsieme del GTFS reale con le date spostate a quel giorno.
- Il server deve poter raggiungere `avl.amtab.it` e `www.amtabservizio.it`: da verificare su Hostinger.
