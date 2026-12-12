import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// API adresi: AEA_API ortam değişkeni (Vite yapılandırması Node'da çalışır).
const API = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.AEA_API ?? 'http://localhost:8000';

// base './' → derlenen site herhangi bir alt klasörden (ör. Cloudflare Pages) sunulabilir.
export default defineConfig({
  base: './',
  plugins: [
    react(),
    // Service Worker: uygulama kabuğu (3D parça dahil) önbellekte → ikinci açılış çevrimdışı çalışır.
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      manifest: {
        name: 'AEA – Akıllı Eğitim Asistanı',
        short_name: 'AEA',
        lang: 'tr',
        display: 'standalone',
        background_color: '#eef4f7',
        theme_color: '#1a73e8',
        icons: [],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,json,svg,woff2}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallbackDenylist: [/^\/api\//, /^\/depo\//],
        runtimeCaching: [
          {
            // Dosya adı içerik özeti taşıyor: aynı ad = aynı içerik → önce önbellek.
            urlPattern: ({ url }) => url.pathname.startsWith('/depo/'),
            handler: 'CacheFirst',
            options: { cacheName: 'aea-modeller', expiration: { maxEntries: 300 }, cacheableResponse: { statuses: [200] } },
          },
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/ses/'),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'aea-ses' },
          },
        ],
      },
    }),
  ],
  server: {
    // Geliştirmede API aynı kökenden: çerez ve CSRF ayarları üretimle aynı kalır.
    proxy: { '/api': API, '/depo': API },
  },
  preview: { proxy: { '/api': API, '/depo': API } },
  build: { target: 'es2022', chunkSizeWarningLimit: 3000 },
});
