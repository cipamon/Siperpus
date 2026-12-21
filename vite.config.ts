import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(async ({ command }) => {
  const pwaPlugins = [];
  if (command === 'build') {
    const { VitePWA } = await import('vite-plugin-pwa');
    pwaPlugins.push(
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.ico',
          'apple-touch-icon.png',
          'icon.svg',
          'pwa-192x192.png',
                'pwa-512x512.png',
                'pwa-maskable-512x512.png',
              ],
              manifest: {
                id: '/',
                name: 'SIPERPUS SMASA KUDUS - Perpustakaan SMA Negeri 1 Kudus',
                short_name: 'SIPERPUS',
                description: 'Sistem Informasi Perpustakaan SMA Negeri 1 Kudus - Bersinergi • Berinovasi • Berprestasi',
                theme_color: '#1e3a8a',
                background_color: '#f8fafc',
                display: 'standalone',
                start_url: '/',
                scope: '/',
                icons: [
                  {
                    src: '/pwa-192x192.png',
                    sizes: '192x192',
                    type: 'image/png',
                    purpose: 'any',
                  },
                  {
                    src: '/pwa-512x512.png',
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'any',
                  },
                  {
                    src: '/pwa-maskable-512x512.png',
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'maskable',
                  },
                ],
              },
              workbox: {
                cleanupOutdatedCaches: true,
                clientsClaim: true,
                skipWaiting: true,
                globPatterns: ['**/*.{html,ico,svg,woff,woff2}', 'assets/index-*.{js,css}', 'assets/rolldown-runtime-*.js'],
                globIgnores: ['assets/aistudio/**', '**/*.map'],
                maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
                runtimeCaching: [
                  {
                    urlPattern: /\/assets\/.*\.(?:js|css)$/i,
                    handler: 'CacheFirst',
                    options: {
                      cacheName: 'app-chunks-cache',
                      expiration: {
                        maxEntries: 80,
                        maxAgeSeconds: 60 * 60 * 24 * 30,
                      },
                      cacheableResponse: {
                        statuses: [0, 200],
                      },
                    },
                  },
                  {
                    urlPattern: /\/assets\/.*\.(?:png|jpg|jpeg|webp|svg)$/i,
                    handler: 'CacheFirst',
                    options: {
                      cacheName: 'app-images-cache',
                      expiration: {
                        maxEntries: 120,
                        maxAgeSeconds: 60 * 60 * 24 * 30,
                      },
                      cacheableResponse: {
                        statuses: [0, 200],
                      },
                    },
                  },
                  {
                    urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
                    handler: 'CacheFirst',
                    options: {
                      cacheName: 'google-fonts-cache',
                      expiration: {
                        maxEntries: 10,
                        maxAgeSeconds: 60 * 60 * 24 * 365,
                      },
                      cacheableResponse: {
                        statuses: [0, 200],
                      },
                    },
                  },
                  {
                    urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
                    handler: 'CacheFirst',
                    options: {
                      cacheName: 'gstatic-fonts-cache',
                      expiration: {
                        maxEntries: 10,
                        maxAgeSeconds: 60 * 60 * 24 * 365,
                      },
                      cacheableResponse: {
                        statuses: [0, 200],
                      },
                    },
                  },
                ],
              },
              devOptions: {
                enabled: false,
                type: 'module',
              },
            })
    );
  }

  return {
    plugins: [react(), tailwindcss(), ...pwaPlugins],
    resolve: {
      dedupe: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
      alias: {
        '@': path.resolve(process.cwd(), '.'),
      },
    },
    optimizeDeps: {
      entries: ['index.html'],
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'lucide-react',
        'firebase/app',
        'firebase/auth',
        'firebase/firestore',
        'recharts',
        'xlsx',
        'jspdf',
        'jspdf-autotable',
        'jsbarcode',
        'qrcode',
        'html5-qrcode',
      ],
    },
    build: {
      target: ['es2020', 'chrome87', 'edge88', 'firefox78', 'safari14'],
      chunkSizeWarningLimit: 1200,
    },
    server: {
      // HMR & standalone WS are disabled in AI Studio to prevent port 24678 conflicts and WebSocket errors.
      hmr: false,
      ws: false as const,
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

