// Generato da deploy/bundle.mjs: non modificare qui.
import { fileURLToPath } from 'node:url';
process.env.CLIENT_DIST ||= fileURLToPath(new URL('./client', import.meta.url));
import('./src/index.js').catch((err) => {
  console.error('Avvio fallito:', err);
  process.exit(1);
});
