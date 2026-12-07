import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// In sviluppo le chiamate /api vanno al backend Node.js (porta 3000).
// In produzione il frontend è servito dallo stesso dominio del backend.
const API_TARGET = process.env.VITE_API_PROXY || 'http://localhost:3000';

/**
 * In produzione niente messaggi in console: il minificatore toglie le chiamate console.* dal
 * nostro codice e dalle librerie. Il worker di MapLibre è copiato come file a parte (import ?url)
 * e non passa dal minificatore: lo ripuliamo qui allo stesso modo.
 */
function stripConsoleFromAssets() {
  return {
    name: 'strip-console-from-assets',
    apply: 'build',
    async generateBundle(_, bundle) {
      const { minify } = await import('rolldown/utils');
      for (const file of Object.values(bundle)) {
        if (file.type !== 'asset' || !/\.m?js$/.test(file.fileName)) continue;
        const res = await minify(file.fileName, String(file.source), { compress: { dropConsole: true }, mangle: true });
        if (res.errors?.length) this.error(`Minificazione di ${file.fileName} fallita: ${res.errors[0].message}`);
        file.source = res.code;
      }
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    stripConsoleFromAssets(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'AMTAB Bari Tracker',
        short_name: 'AMTAB Bari',
        description: 'Bus AMTAB in tempo reale, fermate e prossimi passaggi',
        lang: 'it',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        // Permette a navigator.getInstalledRelatedApps() di sapere se l'app è già installata.
        related_applications: [{ platform: 'webapp', url: '/manifest.webmanifest' }],
        orientation: 'portrait',
        background_color: '#f6f6f7',
        theme_color: '#e30613',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,webmanifest}'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            // Dati realtime: sempre dalla rete, cache solo come ripiego offline
            urlPattern: ({ url }) => url.pathname.startsWith('/api/vehicles') || url.pathname.includes('/arrivals') || url.pathname.startsWith('/api/route'),
            handler: 'NetworkOnly',
          },
          {
            // Fermate e linee cambiano raramente
            urlPattern: ({ url }) => url.pathname.startsWith('/api/'),
            handler: 'NetworkFirst',
            options: { cacheName: 'api-static', networkTimeoutSeconds: 5, expiration: { maxEntries: 200, maxAgeSeconds: 7 * 24 * 3600 } },
          },
          {
            urlPattern: ({ url }) => /(tile\.openstreetmap\.org|basemaps\.cartocdn\.com)$/.test(url.hostname),
            handler: 'CacheFirst',
            options: { cacheName: 'map-tiles', expiration: { maxEntries: 500, maxAgeSeconds: 30 * 24 * 3600 }, cacheableResponse: { statuses: [0, 200] } },
          },
        ],
      },
    }),
  ],
  build: {
    rolldownOptions: {
      output: {
        minify: { compress: { dropConsole: true } },
        // Il worker MapLibre (.mjs) esce come .js: alcuni server web (es. Hostinger/LiteSpeed)
        // servono .mjs con un tipo MIME sbagliato e il browser rifiuta di avviare il worker.
        assetFileNames: (info) =>
          /\.mjs$/.test(info.names?.[0] ?? info.name ?? '') ? 'assets/[name]-[hash].js' : 'assets/[name]-[hash][extname]',
      },
    },
  },
  server: { proxy: { '/api': { target: API_TARGET, changeOrigin: true } } },
  preview: { proxy: { '/api': { target: API_TARGET, changeOrigin: true } } },
});
