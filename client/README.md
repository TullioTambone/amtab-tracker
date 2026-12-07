# AMTAB Bari Tracker – client PWA

Frontend React (Vite) installabile come PWA. Replica le schermate dell'app Flutter `amtab_bari_tracker`:

Schede nella barra in basso:

- **Mappa** (`/`, prima schermata): bus in tempo reale (aggiornati ogni 5 s, movimento animato e freccia di direzione); filtro per linea (`?linea=ID`, il vecchio `/mappa?…` reindirizza qui) con percorso e fermate; tocco su un bus o su una fermata per i dettagli. In basso il pannello richiudibile **Le tue fermate**: preferite e vicine (entro 700 m) con i prossimi bus. Pulsante **Stile mappa** per scegliere lo sfondo.
- **Percorso** (`/percorso`): calcolo del percorso.
- **Cerca** (`/cerca`): fermate (nome, via, codice palina, ignora accenti) e linee in un'unica ricerca, ricerche recenti, elenco di tutte le linee.
- **Fermata** (`/fermata/:id`): linee che passano, prossimi bus "Per linea" o "In ordine di arrivo", ritardo, a quante fermate è il bus, distanza a piedi, preferito.

Tema chiaro, scuro o automatico (pulsante in alto). Preferiti e recenti sono salvati nel browser.

## Personalizzare

- **Colori**: `src/theme/theme.css`. Le variabili `--brand-*` (rosso e bianco del Bari) alimentano entrambi i temi; i singoli token (`--bg`, `--surface`, `--primary`, …) sono definiti per tema.
- **Comportamento**: `src/config.js` (nome app, intervalli di aggiornamento, raggio "vicino a me", sfondi mappa).
- **Stili mappa**: `MAP_STYLES` in `src/config.js`. Minimal (chiara/scura secondo il tema), Dettagliata, Colorata, Notte blu e 8-bit usano gli stili vettoriali gratuiti di [OpenFreeMap](https://openfreemap.org) (senza chiave) disegnati con MapLibre GL dentro Leaflet; la libreria si scarica solo quando serve. "8-bit" ridisegna lo stile "bright" con palette da videogioco e strade spesse (`src/map/retroStyle.js`) e lo disegna a bassa risoluzione senza sfumature. Per aprire l'app con uno stile già scelto: `/?stile=auto|liberty|bright|fiord|retro|classic` (anche `&palazzi=0`). Interruttore "Palazzi" per gli stili vettoriali. Se WebGL non c'è o lo stile non si carica, si torna alle tile OSM. Nelle mappe usare `<BaseLayer />` invece di `<TileLayer>`.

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
| `GET /api/vehicles` | `[{id, label, routeId, routeShortName, routeColor, routeTextColor, headsign, tripId, lat, lon, bearing, speed, delaySeconds, nextStopName, timestamp}]` |
| `GET /api/routes` | `[{id, shortName, longName, color, textColor}]` |
| `GET /api/routes/:id` | `{…linea, shapes: [[[lat, lon], …], …], stops: [{id, name, lat, lon}]}` |
| `GET /api/stops` | tutte le fermate `[{id, code, name, lat, lon, routeIds}]` |
| `GET /api/stops/:id` | `{id, code, name, lat, lon, routes: [{id, shortName, color, textColor}]}` |
| `GET /api/stops/:id/arrivals?limit=N` | `[{routeId, routeShortName, routeLongName, routeColor, routeTextColor, tripId, headsign, scheduledTime, estimatedTime, delaySeconds, realtime, vehicleId, stopsAway}]` (orari ISO 8601) |

I campi aggiuntivi sono facoltativi: senza, l'interfaccia li nasconde. Gli id linea possono contenere `/` e vanno codificati negli URL.

## Ipotesi di questa prima versione

- Il backend serve anche i file di `dist/` sullo stesso dominio (niente CORS). Su Hostinger va servito in HTTPS, requisito per service worker e geolocalizzazione.
- `speed` è mostrata in km/h come nell'app Flutter (il feed AMTAB non dichiara l'unità).
- I dati realtime (`/api/vehicles`, `/arrivals`) non vengono messi in cache dal service worker; fermate e linee sì (NetworkFirst), così come le tile della mappa.

## Come arrivo? (`/percorso`, scheda "Percorso")

Ricerca percorso tipo Google Maps: campi **Da**/**A** con suggerimenti (posizione attuale, luoghi recenti, luoghi OSM e fermate), scelta del punto toccando la mappa, "Parti adesso" o a un orario, elenco itinerari con "Esci tra x min", dettaglio passo passo e tracciato del bus lungo le strade. Partenza e arrivo stanno nell'URL (`?da=lat,lon,nome&a=…&ora=ISO`), quindi il link si può condividere. Dalla pagina di una fermata, "Portami qui" apre la ricerca con quella destinazione. Usa `GET /api/route` e `GET /api/geocode` (vedi README del server).
