import fs from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const packageJson = JSON.parse(
  fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as { version?: string };
const appVersion = packageJson.version ?? '0.1.0';
const buildTimestamp = new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC';

// https://vite.dev/config/
export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __BUILD_DATE__: JSON.stringify(buildTimestamp),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: 'auto',
      manifest: {
        name: 'VisionAssist Lite',
        short_name: 'VisionAssist',
        description:
          'Offline-capable assistive object detection and text reader.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#09090B',
        background_color: '#09090B',
        icons: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        globPatterns: [
          '**/*.{js,css,html,svg,png,ico}',
          'models/coco-ssd/**/*',
          'wasm/*.wasm',
          'tesseract/worker.min.js',
          'tesseract/eng.traineddata.gz',
        ],
        globIgnores: ['**/tam.traineddata.gz', '**/tesseract-core-*.wasm.js'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) =>
              url.pathname.startsWith('/tesseract/') &&
              (url.pathname.endsWith('tam.traineddata.gz') ||
                /tesseract-core-.*\.wasm\.js$/.test(url.pathname)),
            handler: 'CacheFirst',
            options: {
              cacheName: 'visionassist-tesseract-runtime',
              expiration: {
                maxEntries: 8,
                maxAgeSeconds: 60 * 60 * 24 * 90,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
    }),
  ],
  server: {
    allowedHosts: ['.trycloudflare.com'],
  },
});
