// Uygulamayı internet yokken de açılabilir yapar.
// Önce internetten en yeni sürümü dener, olmazsa kayıtlı kopyayı verir.
// Sürüm: js/app.js'teki SURUM ile birlikte artırılır (1.19 → v19)
const ONBELLEK = 'yks-analiz-v92';
const DOSYALAR = [
  './',
  'index.html',
  'css/style.css',
  'js/app.js',
  'js/db.js',
  'js/bulut.js',
  'js/hesap.js',
  'js/sinavlar.js',
  'js/foto.js',
  'js/isaret.js',
  'js/kart.js',
  'js/konular.js',
  'js/ai.js',
  'js/program.js',
  'js/gunluk.js',
  'js/rapor.js',
  'js/tekrar.js',
  'js/sayac.js',
  'manifest.webmanifest',
  'icons/optik-192.png',
  'icons/optik-512.png',
  'fonts/figtree-latin.woff2',
  'fonts/figtree-latin-ext.woff2',
  'fonts/gabarito-latin.woff2',
  'fonts/gabarito-latin-ext.woff2',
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

// Ağ önce: güncel dosya gelsin. Ama zayıf internette sayfa 3 sn içinde gelmezse önbellekteki kopya
// açılır ve o açılışın diğer dosyaları (CSS, JS) da beklemeden önbellekten verilir; yoksa modüller
// sırayla yüklendiği için her biri 3 sn bekler ve açılış uzar. Ağ cevabı sonra gelirse önbelleği yine
// günceller (bir sonraki açılış için).
const AG_SINIRI = 3000;
let yavasAg = false; // son sayfa açılışı önbellekten mi yapıldı

function agdanGetir(istek) {
  return fetch(istek, { cache: 'no-cache' }).then(async (yanit) => {
    // Google girişinden dönen adreste tek kullanımlık kod var; önbellekte birikmesin
    if (yanit.ok && !new URL(istek.url).searchParams.has('code')) {
      const c = await caches.open(ONBELLEK);
      await c.put(istek, yanit.clone());
    }
    return yanit;
  });
}

function onbellekten(istek) {
  return caches.match(istek, { ignoreSearch: true })
    .then((k) => k || (istek.mode === 'navigate' ? caches.match('index.html') : undefined));
}

self.addEventListener('fetch', (e) => {
  const istek = e.request;
  // Yalnızca kendi dosyalarımız; Gemini gibi dış adreslere karışma.
  if (istek.method !== 'GET' || new URL(istek.url).origin !== location.origin) return;
  const sayfa = istek.mode === 'navigate';
  const ag = agdanGetir(istek);
  e.waitUntil(ag.catch(() => {}));

  e.respondWith((async () => {
    // Yavaş açılışın devamı: önbellekte varsa hemen ver (ağ arkada önbelleği günceller)
    if (!sayfa && yavasAg) {
      const kayitli = await onbellekten(istek);
      if (kayitli) return kayitli;
    }
    return new Promise((coz) => {
      let bitti = false;
      const ver = (y) => { if (!bitti && y) { bitti = true; coz(y); } };
      // Süre dolunca önbellekte varsa onu ver; yoksa ağı beklemeye devam et
      const zamanlayici = setTimeout(() => onbellekten(istek).then((k) => {
        if (k && sayfa) yavasAg = true;
        ver(k);
      }), AG_SINIRI);
      ag.then((y) => {
        clearTimeout(zamanlayici);
        if (!bitti && sayfa) yavasAg = false;
        ver(y);
      }).catch(async () => {
        clearTimeout(zamanlayici);
        if (sayfa) yavasAg = true;
        ver((await onbellekten(istek)) || Response.error());
      });
    });
  })());
});
