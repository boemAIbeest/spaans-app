import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * Maakt data/audio-index.json: welke opnames er zijn, met een code die verandert als je een bestand
 * opnieuw inspreekt. Zo hoeft de app niet per stem te proberen of een bestand bestaat (traag op mobiel,
 * onmogelijk zonder internet) en speelt je telefoon nooit een oude opname.
 */
function audioIndex() {
  const file = 'data/audio-index.json';
  const build = () => {
    const root = new URL('./public/audio/', import.meta.url);
    if (!existsSync(root)) return '{}';
    const names = readdirSync(root, { recursive: true }).map((n) => n.replaceAll('\\', '/')).filter((n) => /\.(mp3|wav)$/i.test(n)).sort();
    return JSON.stringify(Object.fromEntries(names.map((n) => [`audio/${n}`, createHash('sha1').update(readFileSync(new URL(n, root))).digest('hex').slice(0, 8)])));
  };
  return {
    name: 'audio-index',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url.split('?')[0].endsWith(`/${file}`)) return next();
        res.setHeader('Content-Type', 'application/json');
        return res.end(build());
      });
    },
    generateBundle() { this.emitFile({ type: 'asset', fileName: file, source: build() }); },
  };
}

export default defineConfig({
  base: './', // relatieve paden: werkt lokaal én in een submap op GitHub Pages
  plugins: [
    react(),
    tailwindcss(),
    audioIndex(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      registerType: 'prompt', // nooit midden in een oefening vanzelf verversen
      injectRegister: false, // gebeurt in src/hooks/usePwa.js
      // De audio staat hier bewust niet bij: die wordt pas bewaard als je hem hebt beluisterd.
      injectManifest: { globPatterns: ['**/*.{html,js,css,svg,png,json}'] },
      manifest: {
        id: './',
        name: 'Spaans Meester - Persoonlijke Trainer',
        short_name: 'Spaans',
        description: 'Spaans leren voor Nederlandstaligen, ook zonder internet.',
        lang: 'nl',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f2f5f1',
        theme_color: '#0f5c4a',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
    }),
  ],
  server: { port: 5190, strictPort: true },
});
