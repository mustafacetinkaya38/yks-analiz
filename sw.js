// Uygulamayı internet yokken de açılabilir yapar.
// Önce internetten en yeni sürümü dener, olmazsa kayıtlı kopyayı verir.
const ONBELLEK = 'yks-analiz-v7';
const DOSYALAR = [
  './',
  'index.html',
  'css/style.css',
  'js/app.js',
  'js/db.js',
  'js/sinavlar.js',
  'js/foto.js',
  'js/konular.js',
  'js/ai.js',
  'js/rapor.js',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'fonts/inter-latin.woff2',
  'fonts/inter-latin-ext.woff2',
  'fonts/intertight-latin.woff2',
  'fonts/intertight-latin-ext.woff2',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(ONBELLEK).then((c) => c.addAll(DOSYALAR)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((adlar) => Promise.all(adlar.filter((a) => a !== ONBELLEK).map((a) => caches.delete(a))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const istek = e.request;
  // Yalnızca kendi dosyalarımız; Gemini gibi dış adreslere karışma.
  if (istek.method !== 'GET' || new URL(istek.url).origin !== location.origin) return;
  // cache: 'no-cache' → tarayıcının kendi önbelleğine güvenme, sunucuya "değişti mi?" diye sor.
  // (GitHub Pages dosyaları 10 dakika önbellekte tutturuyor; yoksa güncelleme geç görünür.)
  e.respondWith(
    fetch(istek, { cache: 'no-cache' })
      .then((yanit) => {
        if (yanit.ok) {
          const kopya = yanit.clone();
          caches.open(ONBELLEK).then((c) => c.put(istek, kopya));
        }
        return yanit;
      })
      .catch(async () =>
        (await caches.match(istek, { ignoreSearch: true })) ||
        (istek.mode === 'navigate' ? caches.match('index.html') : Response.error())
      )
  );
});
