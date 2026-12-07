// Generato da deploy/bundle.mjs: entry CommonJS alternativo a server.js.
const path = require('node:path');
const { pathToFileURL } = require('node:url');
process.env.CLIENT_DIST ||= path.join(__dirname, 'client');
import(pathToFileURL(path.join(__dirname, 'src', 'index.js')).href).catch((err) => {
  console.error('Avvio fallito:', err);
  process.exit(1);
});
