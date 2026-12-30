// Uygulamayı internet yokken de açılabilir yapar.
// Dosyalar hep yüklü sürümün kayıtlı kopyasından verilir; yeni sürüm arkada bütün olarak iner, sonra hepsi birden değişir.
// (v1.99'dan önce tek tek internetten geliyordu: zayıf internette eski ve yeni dosyalar karışıp uygulama açılmıyordu.)
// Sürüm: js/app.js'teki SURUM ile birlikte artırılır (1.19 → v19)
const ONBELLEK = 'yks-analiz-v119';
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
  'js/odak.js',
  'js/ozet.js',
  'js/seri.js', 'js/maskot.js',
  'js/rapor.js',
  'js/tekrar.js',
  'js/sayac.js',
  'js/hatirlatma.js',
  'manifest.webmanifest',
  'icons/logo-192.png',
  'icons/logo-512.png',
  'fonts/onest-latin.woff2',
  'fonts/onest-latin-ext.woff2',
];

self.addEventListener('install', (e) => {
  // ?v=99: GitHub'ın ara sunucusu yayından hemen sonra eski dosya verebiliyor; yeni adres hep yenisini getirir.
  // Bir dosya bile inmezse hiçbiri yazılmaz, eski sürüm çalışmaya devam eder.
  e.waitUntil((async () => {
    const inen = await Promise.all(DOSYALAR.map(async (d) => {
      const y = await fetch(`${d}?v=${ONBELLEK.split('-v')[1]}`, { cache: 'reload' });
      if (!y.ok) throw new Error(`${d}: ${y.status}`);
      return [d, y];
    }));
    const c = await caches.open(ONBELLEK);
    await Promise.all(inen.map(([d, y]) => c.put(d, y)));
  })());
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((adlar) => Promise.all(adlar.filter((a) => a !== ONBELLEK && a !== 'hatirlatma').map((a) => caches.delete(a))))
      .then(() => self.clients.claim())
  );
});

// Hatırlatma (js/hatirlatma.js): bildirimin içi boş gelir, kaç iş ve soru olduğu bu cihazdaki listeden sayılır
self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    const bugun = d.toISOString().slice(0, 10);
    // Liste yoksa sayı yazılmaz
    const oku = async (ad) => { try { return await (await (await caches.open('hatirlatma')).match(ad)).json(); } catch { return []; } };
    const n = (await oku('gunler')).filter((g) => g <= bugun).length;
    const is = (await oku('program')).filter((x) => x.gun === bugun);
    const kalan = is.reduce((t, x) => t + x.n, 0);
    // Ayarlar'daki "Deneme bildirimi gönder" (hatirlatma.js dene); iki dakikadan eskisi yarım kalmış denemedir
    const deneme = await oku('deneme');
    const denemeMi = deneme.zaman > Date.now() - 120000;
    if (deneme.zaman) await (await caches.open('hatirlatma')).delete('deneme');
    const body = denemeMi ? 'Hatırlatmaların böyle gelecek.' : kalan ? `Bugünkü programından ${kalan} iş${n ? ` ve yeniden çözeceğin ${n} soru` : ''} kaldı.`
      : is.length ? 'Yeni haftan için tek soru var.' : n ? `Bugün yeniden çözeceğin ${n} soru var.` : 'Bugün ne çalışacağına bir bak.';
    await self.registration.showNotification('Optik Kaydı', {
      body, icon: 'icons/logo-192.png', tag: 'tekrar', renotify: true, lang: 'tr', data: n && !is.length && !denemeMi ? 'tekrar' : 'bugun',
    });
    // Deneme bildirimi, aynı saatte bekleyen gerçek hatırlatmanın yerine geçmez.
    if (!denemeMi) {
      const liste = await caches.open('hatirlatma');
      await liste.put('sonHatirlatma', new Response(`${bugun} ${d.getUTCHours()}`));
    }
    for (const p of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) {
      if (p.url.startsWith(self.registration.scope)) p.postMessage(denemeMi ? 'bildirim-geldi' : 'hatirlatma-geldi');
    }
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    // Aynı adreste başka uygulamalar da var, yalnızca bizim sayfa
    const acik = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find((p) => p.url.startsWith(self.registration.scope));
    const sayfa = e.notification.data ?? 'tekrar';
    if (!acik) return self.clients.openWindow(`./#/${sayfa}`);
    acik.postMessage(sayfa);
    return acik.focus();
  })());
});

self.addEventListener('fetch', (e) => {
  const istek = e.request;
  // Yalnızca kendi dosyalarımız; Gemini gibi dış adreslere karışma.
  if (istek.method !== 'GET' || new URL(istek.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(ONBELLEK);
    // Adresin sonundaki ?… sayılmaz (Google girişinden dönen adres gibi)
    const kayitli = await c.match(istek, { ignoreSearch: true });
    if (kayitli) return kayitli;
    try {
      return await fetch(istek);
    } catch (hata) {
      const sayfa = istek.mode === 'navigate' && await c.match('index.html');
      if (sayfa) return sayfa;
      throw hata;
    }
  })());
});
