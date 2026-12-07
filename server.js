// Generato da deploy/bundle.mjs: non modificare qui.
import { fileURLToPath } from 'node:url';
process.env.CLIENT_DIST ||= fileURLToPath(new URL('./public', import.meta.url));
await import('./src/index.js');
