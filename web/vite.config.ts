import { defineConfig, type Plugin } from 'vite';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, normalize } from 'node:path';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';


const ortam = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};

/**
 * Yalnız geliştirme: AEA_TEST_SET=/yol/set ise o klasör /__testset/ altında sunulur (ölçüm sayfası için).
 * Fotoğraflar projeye kopyalanmaz, derlemeye girmez.
 */
function testSeti(): Plugin {
  const kok = ortam.AEA_TEST_SET;
  return {
    name: 'aea-test-seti',
    apply: 'serve',
    configureServer(s) {
      if (!kok) return;
      s.middlewares.use('/__testset', (req, res) => {
        const yol = decodeURIComponent((req.url ?? '/').split('?')[0]);
        if (yol === '/index.json') {
          const liste: string[] = [];
          for (const d of readdirSync(kok)) {
            if (!statSync(join(kok, d)).isDirectory()) continue;
            for (const f of readdirSync(join(kok, d))) if (/\.(jpe?g|png|webp)$/i.test(f)) liste.push(`${d}/${f}`);
          }
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(liste));
          return;
        }
        const tam = normalize(join(kok, yol));
        if (!tam.startsWith(normalize(kok))) {
          res.statusCode = 403;
          res.end();
          return;
        }
        try {
          res.end(readFileSync(tam));
        } catch {
          res.statusCode = 404;
          res.end();
        }
      });
    },
  };
}

// API adresi: AEA_API ortam değişkeni.
const API = ortam.AEA_API ?? 'http://localhost:8000';

/**
 * Yayın sürümünde içerik güvenlik politikası: sayfa yalnız kendi kökenine bağlanabilir (connect-src 'self').
 * Kamera karesi kodda zaten hiçbir yere gönderilmiyor; bu, hata ya da kötü niyetli bir bağımlılığa karşı ikinci kilit.
 * Sunucu tarafında da aynı başlık gönderilmeli (public/_headers).
 */
export const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://cdn.polyhaven.com",
  "media-src 'self' blob:",
  // blob:/data: yerel (sayfanın kendi belleği): GLB içindeki dokular bunlarla okunur; dışarıya bağlantı açmaz.
  "connect-src 'self' blob: data:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
].join('; ');

function cspEkle(): Plugin {
  return {
    name: 'aea-csp',
    apply: 'build',
    transformIndexHtml: (html) => html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
  };
}

// Çok iş parçacıklı WASM (ONNX Runtime) için cross-origin isolation. "credentialless": çerezsiz dış görseller yine yüklenir.
const IZOLASYON = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'credentialless' };

// base './' → derlenen site herhangi bir alt klasörden (ör. Cloudflare Pages) sunulabilir.
export default defineConfig({
  base: './',
  // Tek Three.js: VR öykünücüsünün arayüzü (@iwer/devui, yalnız geliştirmede) eski bir sürümü ister; iki sürüm aynı
  // çizim döngüsünde karışınca malzeme hataları verir.
  resolve: { dedupe: ['three'] },
  plugins: [
    react(),
    testSeti(),
    cspEkle(),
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
        // Büyük yapay zekâ dosyaları ön önbelleğe alınmaz; ilk kamera etkinliğinde iner, sonra önbellekte kalır.
        // VR kütüphanesinin öykünücüsü ve sentetik odaları (emulate, *_room, office_*) pakette ayrı parça olarak
        // durur ama hiç yüklenmez (öykünücü kapalı); ön önbelleğe girip her cihaza ~5 MB indirilmesin.
        // VR'a özgü dosyalar (VR parçası, Türkçe MSDF yazı tipleri) yalnız gözlükte gerekir: ön önbelleğe girmez,
        // ilk VR açılışında iner ve aşağıdaki kuralla önbellekte kalır. inter-*: uikit'in hazır yazı tipi (Türkçe
        // harfi eksik, kullanılmıyor); worker-*: TTF'den yazı tipi üreten işçi (kullanılmıyor, yazı tipi hazır üretildi).
        globIgnores: [
          'modeller/**',
          'yazitipi/**',
          'oda/**',
          'assets/emulate-*.js',
          'assets/*_room-*.js',
          'assets/office_*-*.js',
          'assets/inter-*.js',
          'assets/worker-*.js',
          'assets/vr-*.js',
        ],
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
            urlPattern: ({ url }) => url.pathname.includes('/modeller/'),
            handler: 'CacheFirst',
            options: { cacheName: 'aea-yz', expiration: { maxEntries: 20 }, cacheableResponse: { statuses: [200] } },
          },
          {
            // Rehber karakter (masaüstünde de görünür): ilk etkinlikte iner, sonra çevrimdışı da açılır.
            urlPattern: ({ url }) => url.pathname.startsWith('/karakter/'),
            handler: 'CacheFirst',
            options: { cacheName: 'aea-karakter', expiration: { maxEntries: 20 }, cacheableResponse: { statuses: [200] } },
          },
          {
            // VR parçası ve yazı tipleri: adları sabit/özetli, ilk VR açılışından sonra çevrimdışı da açılır.
            urlPattern: ({ url }) => /^\/assets\/vr-.*\.js$/.test(url.pathname) || url.pathname.startsWith('/yazitipi/') || url.pathname.startsWith('/xr-kumanda/') || url.pathname.startsWith('/oda/'),
            handler: 'CacheFirst',
            options: { cacheName: 'aea-vr', expiration: { maxEntries: 20 }, cacheableResponse: { statuses: [200] } },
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
    headers: IZOLASYON,
  },
  preview: { proxy: { '/api': API, '/depo': API }, headers: IZOLASYON },
  build: { target: 'es2022', chunkSizeWarningLimit: 3000 },
});
