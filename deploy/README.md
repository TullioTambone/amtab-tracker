# Deploy su Hostinger

Due workflow GitHub Actions:

- **CI** (`.github/workflows/ci.yml`): su ogni pull request installa, testa e compila server e client. Una PR con test rossi si vede subito.
- **Deploy Hostinger** (`.github/workflows/deploy.yml`): a ogni merge su `main` (o a mano da *Actions → Deploy Hostinger → Run workflow*) rilancia la CI, crea il bundle da pubblicare e lo manda su Hostinger. Se i test falliscono non pubblica niente.

Il bundle (`node deploy/bundle.mjs`, funziona anche su Windows) contiene il backend (`src/`, `package.json`, lockfile, fixtures), il frontend già compilato in `client/` e un `server.js` che fa da punto d'ingresso e serve `client/` senza bisogno di `CLIENT_DIST`. La cartella non si chiama `public/` apposta: Hostinger la servirebbe da solo, scavalcando Node.

## Scegliere il metodo

In GitHub: *Settings → Secrets and variables → Actions → scheda Variables* → variabile `DEPLOY_METHOD`.

| Piano Hostinger | `DEPLOY_METHOD` | Cosa succede |
| --- | --- | --- |
| Web (Premium, Business) o Cloud, con "Node.js web app" in hPanel | `git` (o variabile non impostata) | Il workflow pubblica la build sul branch `deploy`; Hostinger è collegato a quel branch e fa il redeploy da solo. **Nessun secret necessario.** |
| VPS | `ssh` | Copia con rsync via SSH e riavvia con pm2. Servono i secrets sotto. |
| — | `none` | Solo test e build, nessuna pubblicazione. |

### Piani Web/Cloud (metodo `git`)

1. Fai un primo merge su `main` (o lancia il workflow a mano): si crea il branch `deploy`.
2. hPanel → *Websites → Add website → Node.js Apps* → *Import Git repository* → autorizza GitHub e scegli `TullioTambone/amtab-tracker`.
3. Impostazioni di build:
   - **Branch**: `deploy`
   - **Framework preset**: Other
   - **Root directory**: `/` (vuoto)
   - **Node version**: 22.x
   - **Package manager**: npm
   - **Build command**: nessuno (il frontend è già compilato)
   - **Entry file**: `server.js` (se non parte, prova `server.cjs`)
4. Variabili d'ambiente (facoltative): vedi tabella sotto. `PORT` la imposta Hostinger.
5. Collega il dominio e attiva l'SSL: la PWA (service worker, installazione, geolocalizzazione) funziona solo in HTTPS.

Nota: sui piani Web/Cloud le modifiche fatte a mano via File Manager/FTP/SSH si perdono al redeploy, ed è normale: la fonte è sempre il branch `deploy`.

### VPS (metodo `ssh`)

Sul VPS una volta sola: Node 22, `npm i -g pm2`, una cartella per l'app (es. `/var/www/amtab-bari`), un utente con chiave SSH, e un reverse proxy (Nginx/Caddy) con HTTPS verso la porta 3000. Dopo il primo deploy: `pm2 startup` per il riavvio automatico.

Secrets (*Settings → Secrets and variables → Actions → Secrets*, oppure nell'environment `production`):

| Secret | Obbligatorio | Esempio |
| --- | --- | --- |
| `SSH_HOST` | sì | `123.45.67.89` |
| `SSH_USER` | sì | `deploy` |
| `SSH_PRIVATE_KEY` | sì | chiave privata (ed25519) senza passphrase, dedicata al deploy |
| `DEPLOY_PATH` | sì | `/var/www/amtab-bari` |
| `SSH_PORT` | no (22) | `22` (Hostinger a volte usa `65002`) |
| `SSH_KNOWN_HOSTS` | consigliato | output di `ssh-keyscan -p PORTA HOST` |
| `SSH_POST_DEPLOY` | no | comando dopo la copia; default `npm ci --omit=dev && pm2 reload amtab-bari …` |

Le credenziali vanno solo nei secrets di GitHub, mai nel codice o in chat.

## Variabili d'ambiente del server

| Variabile | Default | Note |
| --- | --- | --- |
| `PORT` | 3000 | su Hostinger Web/Cloud la imposta la piattaforma |
| `GEOCODER_USER_AGENT` | `amtab-tracker/0.1 …` | consigliato aggiungere un contatto per Photon/Nominatim |
| `CORS_ORIGIN` | vuoto | serve solo se il frontend sta su un altro dominio |
| `POLL_INTERVAL_MS`, `GTFS_URL`, … | vedi `server/README.md` | |

## Provare il bundle in locale (Windows/PowerShell)

```powershell
cd client; npm run build; cd ..
node deploy/bundle.mjs
cd deploy-bundle; npm ci --omit=dev; node server.js --fixtures
# apri http://localhost:3000
```
