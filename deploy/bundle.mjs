// Prepara la cartella da pubblicare su Hostinger: backend + build del frontend.
// Uso (dalla radice del repo, dopo `npm run build` in client/):  node deploy/bundle.mjs [cartella]
// Default: ./deploy-bundle. Funziona anche su Windows.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.resolve(repo, process.argv[2] || 'deploy-bundle');
const dist = path.join(repo, 'client', 'dist');

if (!existsSync(path.join(dist, 'index.html'))) {
  console.error('Manca client/dist: lancia prima "npm run build" nella cartella client.');
  process.exit(1);
}

// Svuota la cartella ma tiene .git (serve al workflow che pubblica sul branch "deploy").
if (existsSync(out)) {
  for (const f of (await import('node:fs')).readdirSync(out)) if (f !== '.git') rmSync(path.join(out, f), { recursive: true, force: true });
} else mkdirSync(out, { recursive: true });

// Backend: sorgenti, lockfile e GTFS di esempio (servono per --fixtures).
for (const f of ['src', 'fixtures', 'package.json', 'package-lock.json', 'README.md']) {
  const from = path.join(repo, 'server', f);
  if (existsSync(from)) cpSync(from, path.join(out, f), { recursive: true });
}
// Frontend già compilato. Non in "public/": Hostinger (LiteSpeed) servirebbe quella cartella da solo,
// scavalcando Node (tipi MIME e cache sbagliati, es. manifest come text/plain).
cpSync(dist, path.join(out, 'client'), { recursive: true });

// Punti d'ingresso per Hostinger ("Entry file": server.js). Servono client/ senza dover impostare CLIENT_DIST.
// Niente top-level await: Hostinger (LiteSpeed/Passenger) carica l'entry con require(), che non accetta
// moduli ESM con await al primo livello. server.cjs è l'alternativa CommonJS se server.js non parte.
writeFileSync(
  path.join(out, 'server.js'),
  `// Generato da deploy/bundle.mjs: non modificare qui.
import { fileURLToPath } from 'node:url';
process.env.CLIENT_DIST ||= fileURLToPath(new URL('./client', import.meta.url));
import('./src/index.js').catch((err) => {
  console.error('Avvio fallito:', err);
  process.exit(1);
});
`,
);
writeFileSync(
  path.join(out, 'server.cjs'),
  `// Generato da deploy/bundle.mjs: entry CommonJS alternativo a server.js.
const path = require('node:path');
const { pathToFileURL } = require('node:url');
process.env.CLIENT_DIST ||= path.join(__dirname, 'client');
import(pathToFileURL(path.join(__dirname, 'src', 'index.js')).href).catch((err) => {
  console.error('Avvio fallito:', err);
  process.exit(1);
});
`,
);

// package.json: start punta a server.js, niente devDependencies/test.
const pkg = JSON.parse(readFileSync(path.join(out, 'package.json'), 'utf8'));
pkg.main = 'server.js';
pkg.scripts = { start: 'node server.js' };
writeFileSync(path.join(out, 'package.json'), JSON.stringify(pkg, null, 2) + '\n');

writeFileSync(path.join(out, '.gitignore'), 'node_modules/\ndata/\n*.log\n.env\n');
writeFileSync(
  path.join(out, 'DEPLOY.md'),
  `# Build pubblicata

Generata automaticamente dal branch main (${process.env.GITHUB_SHA ? 'commit ' + process.env.GITHUB_SHA.slice(0, 7) : 'build locale'}).
Non modificare a mano: ogni deploy la sovrascrive. Istruzioni in deploy/README.md sul branch main.
`,
);
console.log('Bundle pronto in', out);
