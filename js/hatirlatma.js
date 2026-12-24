// Hatırlatma: yeniden çözülecek soru olan gün, seçilen saatte telefona bildirim gelir.
// Sunucuya yalnızca telefonun bildirim adresi, saat ve sıradaki gün gider (sunucu/index.js hatirlat). Kaç soru olduğunu sw.js
// bildirimi gösterirken bu cihazdaki listeden sayar. Gönderilenler değişirse app.js gizlilikSayfasi de değişmeli.
// Bu cihaza özeldir: yedeğe, buluta ve hesaba girmez.
import * as db from './db.js';
import { gunEkle, yerelGun } from './program.js';
import { yolla } from './sayac.js';

// Sunucudaki gizli imza anahtarının açık yarısı; değişirse eski abonelikler çalışmaz
const ACIK_ANAHTAR = 'BMteu3WcSv7avpx7_NuUdjH68VmAjOpbK580rOtCUiGcqdkardyBS-qgc4gHqztXn7_LVjge_amFF_yk1ABnzZk';
const AYAR = 'hatirlatma'; // { saat, adres: sunucuya yazılan bildirim adresi, giden: en son gönderilen }
export const SAATLER = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22];
export const VARSAYILAN_SAAT = 18;

export const durum = () => db.ayarGetir(AYAR);
export const destekVar = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const izinli = () => Notification.permission === 'granted'; // tarayıcı izni sonradan kendisi de kaldırabilir

// Bildirimin gideceği ilk gün. gunler: sorulacak soruların günleri; saat geçtiyse bugün artık olmaz
export function siradakiGun(gunler, saat, simdi = new Date()) {
  if (!gunler.length) return null;
  const bugun = yerelGun(simdi.getTime());
  const enErken = simdi.getHours() >= saat ? gunEkle(bugun, 1) : bugun;
  const ilk = gunler.reduce((a, b) => (b < a ? b : a));
  return ilk > enErken ? ilk : enErken;
}

let gunleriBul = async () => [];
// Açma, kapama ve yenileme üst üste binmesin; aynı anda açık iki pencerede de (sekme ve ana ekrandaki uygulama)
const sirala = (is) => (navigator.locks ? navigator.locks.request('yks-hatirlatma', is) : is());

// goster: kullanıcıya olduğu gibi yazılacak hata. Süre sınırı: "ready" ve abonelik bazı tarayıcılarda hiç bitmiyor
const sinirli = (is, mesaj) => Promise.race([is, new Promise((_, x) => { setTimeout(x, 15000); })])
  .catch((e) => { throw Object.assign(new Error(mesaj, { cause: e }), { goster: true }); });

async function aboneOl() {
  const { pushManager } = await sinirli(navigator.serviceWorker.ready, 'Uygulama daha tam inmedi. Biraz sonra yeniden dene.');
  return await pushManager.getSubscription() ?? sinirli(pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: ACIK_ANAHTAR }),
    'Bildirim açılamadı. İnternetin varsa bu tarayıcı bildirimi desteklemiyor olabilir.');
}

// Telefondaki aboneliği ve sunucudaki kaydı siler. Biri olmazsa öteki yine denenir: abonelik bitince
// sunucu ilk gönderimde geri çevrilir ve adresi o zaman siler
async function birak(adres) {
  const abone = await navigator.serviceWorker?.getRegistration().then((k) => k?.pushManager?.getSubscription()).catch(() => null);
  await abone?.unsubscribe().catch((e) => console.warn(e));
  const silinecek = adres ?? abone?.endpoint;
  if (silinecek) await yolla('/hatirlat-sil', { adres: silinecek }).catch((e) => console.warn(e));
}

async function guncelle() {
  const a = await durum();
  if (!a || !destekVar() || !izinli()) return;
  const gunler = await gunleriBul();
  await (await caches.open('hatirlatma')).put('gunler', new Response(JSON.stringify(gunler)));
  const { endpoint: adres } = await aboneOl();
  const gun = siradakiGun(gunler, a.saat);
  const giden = [adres, gun, a.saat].join(' ');
  if (giden === a.giden) return;
  if (a.adres && a.adres !== adres) await yolla('/hatirlat-sil', { adres: a.adres });
  await (gun ? yolla('/hatirlat', { adres, gun, saat: a.saat }) : yolla('/hatirlat-sil', { adres }));
  await db.ayarKaydet(AYAR, { ...a, adres, giden });
}

// Gönderilemezse sessiz kalır; uygulama her açılıp kapandığında yeniden denenir
export const yenile = () => sirala(guncelle).catch((e) => console.warn(e));

let zaman;
export function baslat(gunleriVer) {
  gunleriBul = gunleriVer;
  db.degisince(() => {
    clearTimeout(zaman);
    zaman = setTimeout(yenile, 3000);
  });
  // Ana ekrandaki uygulama günlerce arkada açık kalabilir: geri gelince de, kapanırken de bakılır
  document.addEventListener('visibilitychange', yenile);
  yenile();
}

// Düğmeye dokunulunca çağrılır: izin penceresi yalnızca o anda açılabilir. İzin verilmezse false
export async function ac(saat) {
  if (await Notification.requestPermission() !== 'granted') return false;
  await sirala(async () => {
    const onceki = await durum();
    await db.ayarKaydet(AYAR, { ...onceki, saat });
    try {
      await guncelle();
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
  return true;
}

export const kapat = () => sirala(async () => {
  const a = await durum();
  if (!a) return;
  await db.ayarSil(AYAR);
  await caches.delete('hatirlatma');
  await birak(a.adres);
});
