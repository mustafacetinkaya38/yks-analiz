// Hatırlatma: programında iş kalan ya da yeniden çözülecek soru olan gün, seçilen saatte telefona bildirim gelir.
// Sunucuya yalnızca telefonun bildirim adresi, saat ve sıradaki gün gider (sunucu/index.js hatirlat). Kaç iş ve soru olduğunu sw.js
// bildirimi gösterirken bu cihazdaki listeden sayar. Gönderilenler değişirse app.js gizlilikSayfasi de değişmeli.
// Bu cihaza özeldir: yedeğe, buluta ve hesaba girmez.
import * as db from './db.js';
import { gunEkle, yerelGun } from './program.js';
import { yolla } from './sayac.js';

// Sunucudaki gizli imza anahtarının açık yarısı; değişirse eski abonelikler çalışmaz
// Metin olarak da verilebilir ama bazı iPhone sürümleri yalnızca bayt dizisi alıyor olabilir; dizi her yerde çalışır
const ACIK_ANAHTAR = Uint8Array.from(atob('BMteu3WcSv7avpx7_NuUdjH68VmAjOpbK580rOtCUiGcqdkardyBS-qgc4gHqztXn7_LVjge_amFF_yk1ABnzZk'.replace(/-/g, '+').replace(/_/g, '/')), (x) => x.charCodeAt(0));
const AYAR = 'hatirlatma'; // { saat, adres: sunucuya yazılan bildirim adresi, giden: en son gönderilen }
export const SAATLER = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22];
export const VARSAYILAN_SAAT = 18;

export const durum = () => db.ayarGetir(AYAR);
export const destekVar = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const izinli = () => Notification.permission === 'granted'; // tarayıcı izni sonradan kendisi de kaldırabilir

// Bildirimin gideceği ilk gün. gunler: sorulacak soruların günleri; saat geçtiyse bugün artık olmaz.
// Günü gelen soru çözülene kadar bekler, programın işi (isGunleri) yalnızca kendi gününde hatırlatılır
export function siradakiGun(gunler, saat, simdi = new Date(), isGunleri = []) {
  const bugun = yerelGun(simdi.getTime());
  const enErken = simdi.getHours() >= saat ? gunEkle(bugun, 1) : bugun;
  return [...gunler.map((g) => (g > enErken ? g : enErken)), ...isGunleri.filter((g) => g >= enErken)].sort()[0] ?? null;
}

let gunleriBul = async () => ({ tekrar: [], program: [] });
let siradakiYaz;
// Açma, kapama ve yenileme üst üste binmesin; aynı anda açık iki pencerede de (sekme ve ana ekrandaki uygulama)
function sirala(is) {
  if (!navigator.locks) return is();
  const iptal = new AbortController();
  const sure = setTimeout(() => iptal.abort(), 10000);
  return navigator.locks.request('yks-hatirlatma', { signal: iptal.signal }, () => {
    clearTimeout(sure);
    return is();
  }).catch((e) => { throw iptal.signal.aborted ? gosterilecek('Önceki işlem daha bitmedi. Uygulama başka bir pencerede de açıksa onu kapat, biraz sonra yeniden dene.', e) : e; });
}

// goster: kullanıcıya olduğu gibi yazılacak hata
const gosterilecek = (mesaj, cause) => Object.assign(new Error(mesaj, { cause }), { goster: true });
// Telefonun ve tarayıcının hiçbir cevabı süresiz beklenmez: bazı telefonlarda hiç gelmiyor, düğmeler kilitli kalıyordu (v1.102)
const sinirli = (is, mesaj, sure = 10000) => Promise.race([is, new Promise((_, x) => { setTimeout(x, sure); })])
  .catch((e) => { throw gosterilecek(mesaj, e); });

// Dönen: 'granted', 'denied' ya da 'default'. Kullanıcı soruyu okurken de beklenir, o yüzden süresi uzun.
// Samsung Internet 31 yalnızca eski usul geri çağırmaya cevap verebiliyor; o da gelmezse iznin kendisine bakılır
async function izinIste() {
  if (izinli()) return 'granted';
  let bak, bekle;
  const cevap = new Promise((tamam, hata) => {
    // Chrome'da izin cevabı, Notification.permission değişmeden önce gelebiliyor.
    const kontrol = (sonuc) => {
      if (izinli()) tamam('granted');
      else if (sonuc === 'denied' || Notification.permission === 'denied') tamam('denied');
      else if (sonuc === 'default' && !bekle) bekle = setTimeout(() => tamam(izinli() ? 'granted' : 'default'), 1000);
    };
    bak = setInterval(kontrol, 250);
    Notification.requestPermission(kontrol)?.then(kontrol, hata);
  });
  try {
    return await sinirli(cevap, samsungMu ? 'İzin sorusu çıkmadı ya da cevaplanmadı. Aşağıdaki yolu dene.' : 'İzin sorusu çıkmadı ya da cevaplanmadı. Telefonunun ayarlarından bu uygulamanın (ya da tarayıcının) bildirimlerini aç, sonra yeniden dene.', 25000);
  } catch (e) {
    if (!izinli()) throw e;
    return 'granted';
  } finally {
    clearInterval(bak);
    clearTimeout(bekle);
  }
}

async function aboneOl() {
  const { pushManager } = await sinirli(navigator.serviceWorker.ready, 'Uygulama daha tam inmedi. Biraz sonra yeniden dene.');
  return await sinirli(pushManager.getSubscription(), 'Telefonun bildirim servisi cevap vermedi. Uygulamayı kapatıp açtıktan sonra yeniden dene.') ?? sinirli(pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: ACIK_ANAHTAR }),
    'Bildirim açılamadı. İnternetin varsa bu tarayıcı bildirimi desteklemiyor olabilir.');
}

// Telefondaki aboneliği ve sunucudaki kaydı siler. Biri olmazsa öteki yine denenir: abonelik bitince
// sunucu ilk gönderimde geri çevrilir ve adresi o zaman siler
async function birak(adres) {
  const abone = await sinirli(navigator.serviceWorker?.getRegistration().then((k) => k?.pushManager?.getSubscription()), '', 3000).catch(() => null); // açılamadıysa düğmeler bir 10 saniye daha beklemesin
  if (abone) await sinirli(abone.unsubscribe()).catch((e) => console.warn(e));
  const silinecek = adres ?? abone?.endpoint;
  if (silinecek) await yolla('/hatirlat-sil', { adres: silinecek }).catch((e) => console.warn(e));
}

async function guncelle(aciliyor = false) {
  const a = await durum();
  if (!a || !destekVar() || !izinli()) {
    if (aciliyor) throw gosterilecek('Bildirim izni doğrulanamadı. İzni kontrol edip yeniden dene.');
    return;
  }
  const { tekrar, program } = await gunleriBul();
  const liste = await caches.open('hatirlatma');
  await liste.put('gunler', new Response(JSON.stringify(tekrar)));
  await liste.put('program', new Response(JSON.stringify(program)));
  const { endpoint: adres } = await aboneOl();
  const simdi = new Date();
  const bugun = yerelGun(simdi.getTime());
  const isGunleri = program.map((x) => x.gun);
  // Saat başında sunucu henüz göndermemiş olabilir. Yalnızca önceden kaydedilmiş ve hâlâ gereken bildirimi koru.
  const sira = `${bugun} ${a.saat}`;
  if (simdi.getHours() === a.saat && a.giden === `${adres} ${sira}` && (isGunleri.includes(bugun) || tekrar.some((g) => g <= bugun))) {
    const gelen = await liste.match('sonHatirlatma');
    if (await gelen?.text() !== sira) return;
  }
  const gun = siradakiGun(tekrar, a.saat, simdi, isGunleri);
  const giden = [adres, gun, a.saat].join(' ');
  if (giden === a.giden) return;
  if (a.adres && a.adres !== adres) await yolla('/hatirlat-sil', { adres: a.adres });
  await (gun ? yolla('/hatirlat', { adres, gun, saat: a.saat }) : yolla('/hatirlat-sil', { adres }));
  const kayit = { ...a, adres, giden };
  await db.ayarKaydet(AYAR, kayit);
  siradakiYaz?.(kayit);
}

// Gönderilemezse sessiz kalır; uygulama her açılıp kapandığında yeniden denenir.
// Açma işi yarım kaldıysa (yarimIstek) denenmez: kayıt adımı uygulamayı kapatıyorsa her açılışta kapatmasın
export const yenile = async () => (yarimIstek() ? undefined : sirala(guncelle).catch((e) => console.warn(e)));

let zaman;
export function baslat(gunleriVer, siradakiGoster) {
  gunleriBul = gunleriVer;
  siradakiYaz = siradakiGoster;
  db.degisince(() => {
    clearTimeout(zaman);
    zaman = setTimeout(yenile, 3000);
  });
  // Ana ekrandaki uygulama günlerce arkada açık kalabilir: geri gelince de, kapanırken de bakılır
  document.addEventListener('visibilitychange', yenile);
  window.addEventListener('plan', yenile);
  window.addEventListener('online', yenile);
  yenile();
}

// Site Samsung Internet'ten uygulama olarak yüklüyse izin sorusu çıkmıyor, normal sekmede de (30 Aralık 2026, kullanıcının telefonu;
// github.com/SamsungInternet/support/issues/123). Android 13'ten beri Chromium, uygulaması yüklü sitenin izin isteğini tarayıcıda sormayıp
// yüklü uygulamaya gönderiyor (notification_permission_context.cc DecidePermission); Samsung'da oradan cevap gelmiyor. Koddan aşılamaz,
// pushManager.subscribe de takılıyor (github.com/leotalero2018/moneyKids/pull/63). Karar kökene göre: aynı github.io'daki öteki uygulamalar da sayılır.
// İşe başlarken iz bırakılır, ancak açılınca silinir: sayfa bu arada kapansa da soru sorulmadan reddedilse de yol gösterilir.
const ISTEK = 'hatirlatmaIstegi'; // localStorage: istenen saat, varsa "eski" ve iznin cevabı
export const samsungMu = /SamsungBrowser/.test(navigator.userAgent);
const izYaz = (saat) => { try { if (saat) localStorage.setItem(ISTEK, String(saat)); else localStorage.removeItem(ISTEK); } catch { /* depolama kapalı */ } };
export const yarimIstek = () => { try { return parseInt(localStorage.getItem(ISTEK), 10) || 0; } catch { return 0; } };
export const izinCevabi = () => { try { return localStorage.getItem(ISTEK)?.match(/denied|default/)?.[0]; } catch { return undefined; } };
// Açılışta bir kez doğru döner: öğrenci kaldığı yere, Ayarlar'a götürülür; sonraki açılışlarda yalnızca Ayarlar'daki yardım durur
export function yeniYarim() {
  const saat = yarimIstek();
  if (!saat || !destekVar() || /eski/.test(localStorage.getItem(ISTEK))) return false;
  izYaz(`${saat} eski ${izinCevabi() ?? ''}`);
  return true;
}
// İzin verilmişse açma işi kaldığı yerden bir kez daha denenir; iz eski kalır ki yine kapanırsa üst üste denemesin
export const yarimiBitir = async () => { if (yarimIstek() && izinli()) await ac(yarimIstek(), `${yarimIstek()} eski`); };

// Düğmeye dokunulunca çağrılır: izin penceresi yalnızca o anda açılabilir. İzin verilmezse false
export async function ac(saat, iz = saat) {
  izYaz(iz);
  try {
    const cevap = await izinIste();
    if (cevap !== 'granted') {
      izYaz(`${iz} ${cevap}`);
      // Baştan başlayacaksa hemen başlıyor; sonraki açılışlar Ayarlar'a gitmesin
      setTimeout(() => { if (izinCevabi()) izYaz(`${saat} eski ${cevap}`); }, 10000);
      return false;
    }
    await sirala(async () => {
      const onceki = await durum();
      await db.ayarKaydet(AYAR, { ...onceki, saat });
      try {
        await guncelle(true);
      } catch (e) {
        // Yanıtı kaybolan istek sunucuya yazılmış olabilir: eski saat yeniden gönderilsin, ilk açılışta iz kalmasın
        if (onceki) await db.ayarKaydet(AYAR, { ...onceki, giden: '' });
        else {
          await db.ayarSil(AYAR);
          await birak();
        }
        throw e;
      }
    });
  } catch (e) {
    if (!samsungMu || await durum()) izYaz(0); // Samsung'da hata verince de aynı yol gösterilir
    throw e;
  }
  izYaz(0);
  return true;
}

// Sıradaki bildirimin günü: "YYYY-AA-GG", hatırlatılacak bir şey yoksa null, sunucuya hiç yazılamadıysa undefined
export function siradaki(a) {
  const gun = a?.giden?.split(' ')[1];
  return gun === '' || gun === 'null' ? null : gun; // join, null günü iki boşluk arasına boş yazar
}

// Sunucudan hemen bir bildirim ister. Dönen: true telefona ulaştı (sw.js haber verir), false 20 saniyede ulaşmadı
export async function dene() {
  const { endpoint: adres } = await aboneOl();
  const depo = await caches.open('hatirlatma');
  await depo.put('deneme', new Response(JSON.stringify({ zaman: Date.now() })));
  let bitir;
  const geldi = new Promise((x) => { bitir = (e) => { if (e.data === 'bildirim-geldi') x(true); }; });
  navigator.serviceWorker.addEventListener('message', bitir);
  try {
    await yolla('/hatirlat-dene', { adres });
    return await Promise.race([geldi, new Promise((x) => { setTimeout(x, 20000, false); })]);
  } finally {
    navigator.serviceWorker.removeEventListener('message', bitir);
  }
}

export const kapat = () => sirala(async () => {
  const a = await durum();
  if (!a) return;
  await db.ayarSil(AYAR);
  await caches.delete('hatirlatma');
  await birak(a.adres);
});
