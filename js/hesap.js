// Hesap: Google ile giriş ve kaydın kendi sunucumuzdaki kopyası (sunucu/index.js). İsteğe bağlıdır, asıl veri yine cihazdadır.
//  Kayıt: denemeler, sorular, biten işler, konu tekrarları, deneme takvimi, haftalık program, hedef netler, günlük soru sayıları, odak süreleri, seri. Soru fotoğrafının yerinde foto: 'var' durur.
//  Fotoğraflar: küçültülerek, hesabın kotası kadar (sunucu söyler). Kota dolunca Tekrar'da işi bitenlerin en eskisi
//  sunucudan silinir, cihazdaki kalır.
// Her cihaz sunucudan en son aldığı kaydı (gonderilen) saklar. İki cihazda ayrı ayrı değişiklik olduysa üçü karşılaştırılıp
// birleştirilir; bu yüzden "hangisi kalsın" yalnızca ilk girişte sorulur.
//
// 'hesap' ayarı: { oturum, kim, kota, surum, gonderilen, giden, fotolar, silinecek, son, hata: { mesaj, kalici }, yerYok, yabanci, soru: { hesapta }, secim }
//  giden: gönderilen ama cevabı daha gelmeyen kayıt; cevap yolda kaybolursa kendi yazdığımızı tanıyalım
//  fotolar: sunucuda olduğunu bildiğimiz fotoğraflar. silinecek: kayıtta adı kalmayan, sunucudan silinecekler
//  oturum: çıkış yapılınca boşalır, gerisi durur ki aynı hesapla yeniden girince kaldığı yerden sürsün
//  yabanci: bu cihazdaki veriler en son başka bir hesaba kayıtlıydı

import * as db from './db.js';
import { fotoKucult } from './foto.js';
import { SUNUCU } from './sayac.js';
import { fotoGerekli } from './tekrar.js';
import { CEVAP, calismaGunu, gunEkle, konulariBirlestir, tekrarlariEkle } from './program.js';

// Google Cloud'daki "Optik Kaydi" projesinin kimliği (gizli değil; gizli olanı sunucuda). Boşken hesap hiçbir yerde görünmez.
export const GOOGLE_KIMLIK = '826752457540-0ol65dob3akt360pbaog2infjrgrjecb.apps.googleusercontent.com';
// false: hesap yalnızca Ayarlar'da AI bölümü açık cihazda görünür
export const HERKESE_ACIK = false;

const BEKLEME = 15000; // son değişiklikten bu kadar sonra gönderilir
const YENIDEN = 120000; // geçici hatadan sonra
const BEKLEYEN = 'girisBekleyen'; // localStorage: Google'a giderken üretilen tek kullanımlık doğrulama
const ADRES = new URL('./', location.href).href;

class HesapHatasi extends Error {
  constructor(mesaj, { kalici = false, kod = 0 } = {}) {
    super(mesaj);
    this.kalici = kalici; // kullanıcı bir şey yapmadan düzelmez
    this.kod = kod;
  }
}

const haberVer = () => window.dispatchEvent(new Event('hesap'));
export const durum = () => db.ayarGetir('hesap');
const durumYaz = (h) => db.ayarKaydet('hesap', h);

let esitlenen = ''; // en son hangi gün sunucudaki kayıtla aynı hâle gelindi
export const esitlendi = (gun) => esitlenen === gun;

export let suren = ''; // ekranda gösterilecek ilerleme yazısı
function surenYaz(metin) {
  suren = metin;
  haberVer();
}

// Aynı anda tek iş (iki sekme açıksa da)
let sira = Promise.resolve();
function kilitle(is) {
  const sonuc = sira.then(() => (navigator.locks ? navigator.locks.request('yks-hesap', is) : is()));
  sira = sonuc.catch(() => {});
  return sonuc;
}

async function istek(oturum, yol, { yontem = 'GET', govde, izinli = [] } = {}) {
  let y;
  try {
    y = await fetch(SUNUCU + yol, {
      method: yontem, body: govde, cache: 'no-store', credentials: 'omit',
      headers: oturum ? { Authorization: `Bearer ${oturum}` } : {},
      signal: AbortSignal.timeout?.(90000),
    });
  } catch {
    throw new HesapHatasi('Sunucuya ulaşılamadı. İnternet gelince yeniden denenecek.', { kod: -1 });
  }
  if (y.ok || izinli.includes(y.status)) return y;
  if (y.status === 401) throw new HesapHatasi('Oturumun kapanmış. Yeniden giriş yap; bu cihazdaki verilerin duruyor.', { kalici: true, kod: 401 });
  if (y.status === 413) throw new HesapHatasi('Kaydın hesaba sığmayacak kadar büyüdü. Ayarlar\'dan dosyaya yedek al.', { kalici: true, kod: 413 });
  throw new HesapHatasi('Sunucu şu an yanıt vermiyor. Birazdan yeniden denenecek.', { kod: y.status });
}

// ---- Giriş ----

const b64 = (dizi) => btoa(String.fromCharCode(...dizi)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const kilit = async (dogrula) => b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(dogrula))));

// Google'ın sayfasına gider. Doğrulama bu cihazda kalır: dönen kod yalnızca girişi başlatan yerde işe yarar.
export async function girisBaslat() {
  const dogrula = b64(crypto.getRandomValues(new Uint8Array(32)));
  const ozet = await kilit(dogrula);
  localStorage.setItem(BEKLEYEN, dogrula);
  location.href = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
    client_id: GOOGLE_KIMLIK, redirect_uri: ADRES, response_type: 'code', scope: 'openid', prompt: 'select_account',
    state: ozet, code_challenge: ozet, code_challenge_method: 'S256',
  });
}

// Google'dan dönüldüyse { kod, state }, değilse null. Adres hemen temizlenir ki yenileyince eski kod yeniden denenmesin.
export function donusuOku() {
  const p = new URLSearchParams(location.search);
  if (!p.has('state') || !(p.has('code') || p.has('error'))) return null;
  history.replaceState(null, '', './#/ayarlar');
  return { kod: p.get('code'), state: p.get('state') };
}

export let girisHatasi = '';
export async function girisBitir({ kod, state }) {
  const dogrula = localStorage.getItem(BEKLEYEN);
  localStorage.removeItem(BEKLEYEN);
  girisHatasi = '';
  try {
    if (!dogrula || state !== await kilit(dogrula)) {
      throw new HesapHatasi('Giriş başka bir pencerede başlamış. Buradan yeniden dene.');
    }
    if (!kod) throw new HesapHatasi('Giriş yapılmadı.');
    surenYaz('Giriş yapılıyor…');
    const gonder = () => istek('', '/giris', { yontem: 'POST', govde: JSON.stringify({ kod, dogrula }), izinli: [400] });
    // Google'dan dönerken bağlantı bir an kopabiliyor: istek hiç gitmediyse bir kez daha denenir
    const y = await gonder().catch(async (e) => {
      if (e.kod !== -1) throw e;
      await new Promise((r) => setTimeout(r, 2000));
      return gonder();
    });
    if (!y.ok) throw new HesapHatasi('Google girişi tamamlanamadı. Yeniden dene.');
    const { oturum, kim } = await y.json();
    await kilitle(async () => {
      const eski = await durum();
      await durumYaz(eski?.kim === kim ? { ...yarimiBirak(eski), oturum, hata: null }
        : { ...SIFIR, oturum, kim, son: null, hata: null, yabanci: !!eski });
    });
  } catch (e) {
    console.error(e);
    girisHatasi = !(e instanceof HesapHatasi) ? `Giriş yapılamadı (${e.name}). Yeniden dene.`
      : !e.kod ? e.message
        : e.kod === -1 ? 'Giriş yapılamadı: sunucuya ulaşılamadı. Wi-Fi ile mobil veri arasında geçiş yapıp yeniden dene.'
          : `Giriş yapılamadı: sunucu yanıt vermedi (${e.kod}). Biraz sonra yeniden dene.`;
  }
  surenYaz('');
  return esitle();
}

// Sunucuyla hiç eşitlenmemiş sayılan hal: bir sonraki eşitlemede hiçbir şey silinmez, iki taraf birleşir
const SIFIR = { surum: 0, gonderilen: '', giden: '', fotolar: [], silinecek: [], soru: null, secim: '' };
// Cevaplanmamış soru ya da uygulanmamış "hesaptakiler kalsın" seçimi sonraki girişe taşınmasın
const yarimiBirak = (h) => (h.soru || h.secim === 'hesaptaki' ? { ...h, ...SIFIR } : h);

let birak = false; // çıkış yapılıyor; süren gönderme dursun
async function birakip(is) {
  birak = true;
  clearTimeout(zamanlayici);
  try {
    await kilitle(async () => is(await durum()));
  } finally {
    birak = false;
  }
  haberVer();
}

export const cikis = () => birakip(async (h) => {
  if (!h?.oturum) return;
  await istek(h.oturum, '/cikis', { yontem: 'POST' }).catch(() => {}); // internet yoksa da bu cihazda çıkılır
  await durumYaz({ ...yarimiBirak(h), oturum: null, hata: null });
});

// "Oturumun kapanmış" uyarısını kapatır; uygulama hesapsız sürer
export const uyariyiKapat = () => birakip(async (h) => durumYaz({ ...h, hata: null }));

// Yedekten ya da GitHub'dan yükleme: cihazdakilerin yerine başka bir kayıt gelir. Eksik kalanlar "burada silindi"
// sayılıp hesaptan ve öteki cihazlardan da silinmesin; yüklenen, hesaptakiyle birleşir.
export function kayitDegisirken(is) {
  return kilitle(async () => {
    const h = await durum();
    if (!h) return is();
    const cihazdaki = async () => (await gidecek([], 0)).metin;
    const once = await cihazdaki();
    await durumYaz({ ...h, ...SIFIR, secim: h.oturum && !h.soru ? 'birlestir' : '', soru: h.soru });
    try {
      return await is();
    } catch (e) {
      // Yüklenemedi, cihazdakiler aynı duruyor: hesaba daha gitmemiş silme ve düzeltmeler de unutulmasın
      if (await cihazdaki().catch(() => null) === once) await durumYaz(h);
      throw e;
    }
  });
}

export const hesabiSil = () => birakip(async (h) => {
  await istek(h.oturum, '/hesap-sil', { yontem: 'POST' });
  await durumYaz(undefined);
});

// İlk girişte iki yerde de veri varsa: 'birlestir' ya da 'hesaptaki'. İkincisinde cihazdakilerin şu anki hali taban sayılır:
// değişmemiş olanlar silinir, eşitleme gecikirse o arada girilenler kalır.
export async function sec(secim) {
  await kilitle(async () => {
    const h = await durum();
    await durumYaz({ ...h, soru: null, secim, gonderilen: secim === 'hesaptaki' ? (await gidecek([], 0)).metin : '' });
  });
  return esitle();
}

// ---- Birleştirme ----

const ALANLAR = ['denemeler', 'sorular', 'gorevler', 'konuTekrarlari', 'denemeTakvimi', 'program', 'hedefNetler', 'gunlukSoru', 'odak', 'seri'];
// Hepsi kimlik → kayıt tablosuna çevrilir (gorevler zaten öyle bir nesne)
const tablo = (veri, ad) => (ad === 'gorevler' ? new Map(Object.entries(veri?.gorevler ?? {})) : new Map((veri?.[ad] ?? []).map((x) => [x.id, x])));
const kiyas = (x) => (x ? JSON.stringify({ ...x, foto: undefined }) : '');

// taban: bu cihazın sunucuyla en son aynı olduğu hal (hiç olmadıysa null).
// Yalnızca bir yerde değişen, oradan alınır. İki yerde de değiştiyse bu cihazdaki kalır; değiştirilen, silinenden üstündür.
// hesaptaki: "Yalnızca hesabımdakiler kalsın" dendi; hesapta hiç olmayan alan da cihazdan silinir.
export function birlestir(taban, yerel, uzak, hesaptaki = false) {
  const sonuc = {};
  for (const ad of ALANLAR) {
    const [t, y, u] = [taban, yerel, uzak].map((v) => tablo(v, ad));
    if (uzak && !uzak[ad] && !hesaptaki) { // öteki cihazda bu alanı bilmeyen eski sürüm var; yok saydığı silinmiş sayılmasın
      sonuc[ad] = y;
      continue;
    }
    if (ad === 'program' && u.size && y.size) { // cevaplar bir yerden, hafta öbüründen gelmesin: konular dışında bütünüyle tek taraftan
      const [ct, cy, cu] = [t, y, u].map((m) => m.get(CEVAP));
      const konular = cy && cu && ct && cy.alan === cu.alan && cy.alan === ct.alan;
      const konusuz = ({ bitis, durum, one, gec, bittiGun, ...kalan }) => kalan;
      const [ht, hy] = [t, y].map((m) => [...m.values()].map((k) => kiyas(konular && k.id === CEVAP ? konusuz(k) : k)).sort().join());
      // "Bitirdim" denince süren haftadaki bir iş kısa tekrarla değişir (program.js tekrarlariEkle). Bu cihazda değişen yalnızca buysa ve öteki
      // cihazda program değiştiyse ötekininki alınır, tekrar ona yeniden eklenir
      const hu = [...u.values()].map((k) => kiyas(konular && k.id === CEVAP ? konusuz(k) : k)).sort().join();
      const y0 = tablo(yerel, 'gorevler');
      const tekrarsiz = (k) => (!k.gunler || !t.get(k.id) ? k : { ...k, gunler: k.gunler.map((g, i) => ({ ...g, gorevler: g.gorevler.map((x, j) => {
        const eski = t.get(k.id).gunler[i]?.gorevler[j];
        return x.tekrar && eski && !y0.has(x.id) ? eski : x; // bitmiş tekrar işi haftadan düşmesin
      }) })) });
      const tekrardan = konular && hy !== ht && hu !== ht && [...y.values()].map((k) => kiyas(k.id === CEVAP ? konusuz(k) : tekrarsiz(k))).sort().join() === ht;
      const uzaktan = !taban || hy === ht || tekrardan;
      sonuc[ad] = new Map(uzaktan ? u : y);
      if (konular) {
        // Tek yerde değiştiyse kaydın kendisi alınır; cihazlar birbirine boşuna yazmasın
        const [secilen, oteki] = uzaktan ? [cu, cy] : [cy, cu];
        if (kiyas(oteki) !== kiyas(ct)) sonuc[ad].set(CEVAP, konulariBirlestir(ct, cy, cu, secilen));
        if (tekrardan) sonuc[ad] = new Map(tekrarlariEkle([...sonuc[ad].values()], Object.fromEntries(sonuc.gorevler), calismaGunu()).map((k) => [k.id, k]));
      }
      continue;
    }
    sonuc[ad] = new Map();
    // Sunucudaki sıra önce: iki cihaz aynı sırada birleşsin, durmadan birbirine yazmasın
    for (const id of new Set([...u.keys(), ...y.keys()])) {
      const [kt, ky, ku] = [t, y, u].map((m) => kiyas(m.get(id)));
      // Serinin geçmiş günleri en son kaydeden cihazdan: uzun süre açılmamış cihaz aradaki günleri eski programdan doldurur
      const secilen = !taban || (ad === 'seri' && !hesaptaki) ? u.get(id) ?? y.get(id)
        : ky === kt || (!ky && ku !== kt) ? u.get(id) : y.get(id);
      // Onun doldurduğu, sunucuda hiç olmayan aradaki günler de alınmaz (sunucudaki ilk günden öncesi seri.js'in geriye doğru saydıkları, onlar alınır)
      if (ad === 'seri' && taban && !hesaptaki && u.size && !u.has(id) && id > [...u.keys()].sort()[0] && id < [...u.keys()].sort().at(-1)) continue;
      if (secilen) sonuc[ad].set(id, secilen);
    }
  }
  // Deneme sorularıyla birlikte silinir ya da kalır. Biri silmiş, öteki değiştirmişse deneme kalır: soruları da geri gelir.
  for (const id of tablo(taban, 'denemeler').keys()) {
    // Bir cihazda silinen denemeye öteki cihazda soru eklendiyse o da değiştirilmiş sayılır
    const eklenen = !sonuc.denemeler.has(id) && [yerel, uzak].find((v) => tablo(v, 'denemeler').has(id)
      && [...tablo(v, 'sorular').values()].some((s) => s.denemeId === id && !tablo(taban, 'sorular').has(s.id)));
    if (eklenen) sonuc.denemeler.set(id, tablo(eklenen, 'denemeler').get(id));
    if (!sonuc.denemeler.has(id)) {
      for (const s of sonuc.sorular.values()) if (s.denemeId === id) sonuc.sorular.delete(s.id);
    } else {
      const [y, u] = [yerel, uzak].map((v) => tablo(v, 'denemeler').has(id));
      if (y !== u) for (const s of tablo(y ? yerel : uzak, 'sorular').values()) if (s.denemeId === id && !sonuc.sorular.has(s.id)) sonuc.sorular.set(s.id, s);
    }
  }
  return sonuc;
}

// Sunucuda duracak fotoğrafların soruları, önem sırasıyla: önce Tekrar'da işi bitmeyenler, sonra yeniden eskiye.
// Bütün cihazlar aynı sıraya bakar ki biri silip öteki yeniden koymasın.
const onem = (s) => (fotoGerekli({ ...s, foto: true }) ? 1 : 0);
export function saklanacaklar(sorular, fotolar, kota) {
  const giden = new Set(fotolar);
  return sorular.filter((s) => s.foto || giden.has(s.id))
    .sort((a, b) => onem(b) - onem(a) || (b.olusturma ?? 0) - (a.olusturma ?? 0) || (a.id < b.id ? -1 : 1))
    .slice(0, kota);
}

const fotoluIdler = (veri) => (veri?.sorular ?? []).filter((s) => s.foto).map((s) => s.id);

// Sunucudaki yeni kaydı bu cihazdakiyle birleştirir. Fotoğraflar sonra iner (fotolariGetir).
async function al(h, { surum, veri }) {
  if (veri) db.yedekDenetle(veri);
  const taban = h.gonderilen ? JSON.parse(h.gonderilen) : null;
  await db.birlestirerekYaz((yerel) => {
    const sonuc = birlestir(taban, yerel, veri, h.secim === 'hesaptaki');
    const eski = tablo(yerel, 'sorular');
    for (const [id, s] of sonuc.sorular) {
      const y = eski.get(id);
      const { foto: _, ...kalan } = s;
      // Değişmeyen kayıt aynı nesne olarak kalır; veritabanına yeniden yazılmaz
      sonuc.sorular.set(id, y && kiyas(y) === kiyas(s) ? y : { ...kalan, ...(y?.foto && { foto: y.foto }) });
    }
    return sonuc;
  });

  // Öteki cihaz koç planıyla çalışıyorsa (serinin son gününde haftalık programın olmayan işi var) plan buraya GitHub bağlanınca gelir;
  // o zamana kadar planın gizlediği eski haftalık program ortaya çıkıp "nasıldı?" diye sormasın
  const son = (veri?.seri ?? []).filter((k) => k.isler?.length).sort((a, b) => a.id.localeCompare(b.id)).at(-1);
  if (son?.id >= gunEkle(calismaGunu(), -7) && son.isler.some((x) => !x.id.startsWith('p-'))) await db.planBekle();

  const uzakta = new Set(fotoluIdler(veri));
  const tabanda = fotoluIdler(taban);
  h.fotolar = [...new Set([...uzakta, ...h.fotolar.filter((id) => !tabanda.includes(id))])];
  h.silinecek = [...new Set([...h.silinecek, ...tabanda.filter((id) => !uzakta.has(id))])];
  h.surum = surum;
  h.gonderilen = veri ? JSON.stringify(veri) : '';
  if (h.secim === 'hesaptaki') h.secim = 'birlestir'; // cihazdakiler bir kez silinir
  await durumYaz(h);
  window.dispatchEvent(new Event('hesap-veri'));
}

// Yeni telefonda ya da öteki cihazda eklenen soruda: sunucuda duran, burada olmayan fotoğraflar tek tek iner.
// Yarıda kalırsa kaldığı yerden sürer.
async function fotolariGetir(h) {
  const eksik = saklanacaklar(await db.hepsi('sorular'), h.fotolar, h.kota).filter((s) => !s.foto);
  if (!eksik.length) return;
  for (const [i, { id }] of eksik.entries()) {
    if (birak) return;
    surenYaz(`Fotoğraflar getiriliyor: ${i + 1} / ${eksik.length}`);
    const y = await istek(h.oturum, `/foto?id=${encodeURIComponent(id)}`, { izinli: [404] });
    const metin = y.ok ? await y.text() : '';
    if (metin.startsWith('data:image/')) {
      await db.alanlariKaydet('sorular', id, { foto: await (await fetch(metin)).blob() });
    } else { // öteki cihaz tam bu sırada silmiş; fotoğraf ondaysa yeniden gönderir
      h.fotolar = h.fotolar.filter((x) => x !== id);
      await durumYaz(h);
      planla(BEKLEME);
    }
  }
  window.dispatchEvent(new Event('hesap-veri'));
}

// ---- Eşitleme ----

let zamanlayici = null;
let bosta = () => true; // kullanıcı bir şey yazarken ya da soru keserken altındaki veri değişmesin
let bekliyor = false; // sunucuda yeni kayıt var, liste sayfasına dönülünce alınacak

function planla(ms) {
  clearTimeout(zamanlayici);
  zamanlayici = setTimeout(esitle, ms);
}

async function gidecek(fotolar, kota) {
  const hepsi = await db.hepsi('sorular');
  const kalacak = new Set(saklanacaklar(hepsi, fotolar, kota).map((s) => s.id));
  const sorular = hepsi.map(({ foto, ...kalan }) => (fotolar.includes(kalan.id) && kalacak.has(kalan.id) ? { ...kalan, foto: 'var' } : kalan));
  const veri = {
    uygulama: 'yks-analiz', denemeler: await db.hepsi('denemeler'), sorular,
    gorevler: (await db.ayarGetir('gorevler')) ?? {}, konuTekrarlari: await db.kendiTekrarlari(), denemeTakvimi: await db.denemeTakvimi(), program: await db.program(), hedefNetler: await db.hedefNetler(), gunlukSoru: await db.gunlukSoru(), odak: await db.odakKayitlari(), seri: await db.seri(),
  };
  return { veri, metin: JSON.stringify(veri) };
}

async function fotolariGonder(h) {
  const yeni = saklanacaklar(await db.hepsi('sorular'), h.fotolar, h.kota).filter((s) => !h.fotolar.includes(s.id));
  h.yerYok = false;
  for (const [i, s] of yeni.entries()) {
    if (birak) return;
    surenYaz(`Fotoğraflar gönderiliyor: ${i + 1} / ${yeni.length}`);
    const kucuk = await fotoKucult(s.foto, 1100, 0.7).catch(() => s.foto);
    const govde = await db.blobMetne(kucuk).catch(() => '');
    // Okunamayan ya da sunucunun almadığı tek fotoğraf, denemelerin kaydını durdurmasın
    const y = govde && await istek(h.oturum, `/foto?id=${encodeURIComponent(s.id)}`, { yontem: 'POST', govde, izinli: [400, 413, 507] });
    if (y.status === 507) {
      h.yerYok = true;
      return;
    }
    if (!y.ok) continue;
    h.fotolar.push(s.id);
    h.silinecek = h.silinecek.filter((x) => x !== s.id);
    await durumYaz(h); // yarıda kalırsa kaldığı yerden sürer
  }
}

async function esitleIs() {
  const h = await durum();
  if (!h?.oturum || h.soru || birak) return;
  try {
    for (let deneme = 0; deneme < 4; deneme++) {
      surenYaz(suren || 'Kaydediliyor…');
      bekliyor = !bosta();
      if (bekliyor && (!h.gonderilen || h.secim)) return; // ilk eşitleme sayfaya dönünce
      if (!bekliyor) {
        const y = await istek(h.oturum, `/kayit?surum=${h.surum}`);
        h.kota = Number(y.headers.get('X-Kota')) || h.kota; // gelmediyse bilinen; hiç bilinmiyorsa hiçbir fotoğraf silinmez
        let uzak = y.status === 204 ? null : await y.json();
        if (uzak && h.giden && JSON.stringify(uzak.veri) === h.giden) { // kendi yazdığımız, cevabı kaybolmuş
          Object.assign(h, { surum: uzak.surum, gonderilen: h.giden, giden: '' });
          await durumYaz(h);
          uzak = null;
        }
        if (!h.gonderilen && !h.secim && (uzak?.veri || h.yabanci)
          && ((await db.hepsi('denemeler')).length || (await db.hepsi('sorular')).length || (await db.program()).length || (await db.gunlukSoru()).length)) {
          h.soru = { hesapta: uzak?.veri?.denemeler?.length ?? 0, program: !!uzak?.veri?.program?.length };
          await durumYaz(h);
          return;
        }
        if (uzak || h.secim === 'hesaptaki') {
          if (birak) return;
          if (!bosta()) {
            bekliyor = true;
            return;
          }
          await al(h, uzak ?? { surum: h.surum, veri: null });
        }
      }

      // Önce fotoğraflar: kayıtta adı geçen her fotoğraf sunucuda bulunsun
      await fotolariGonder(h);
      if (birak) return;
      const { veri, metin } = await gidecek(h.fotolar, h.kota);
      if (metin !== h.gonderilen) {
        surenYaz('Kaydediliyor…');
        h.giden = metin;
        await durumYaz(h);
        const yanit = await istek(h.oturum, `/kayit?surum=${h.surum}`, { yontem: 'POST', govde: metin, izinli: [409] });
        if (yanit.status === 409) { // bu arada başka cihaz yazdı: onu al, birleştir, yeniden dene
          if (bekliyor) return;
          continue;
        }
        Object.assign(h, { surum: (await yanit.json()).surum, gonderilen: metin, giden: '' });
      }
      bekliyor = false;
      esitlenen = calismaGunu(); // app.js bugun() ile aynı gün
      Object.assign(h, { secim: '', yabanci: false, son: new Date().toISOString(), hata: null });
      await durumYaz(h);

      // Kayıtta artık adı geçmeyen fotoğraflar sunucudan silinir
      const gereken = new Set(fotoluIdler(veri));
      for (const id of new Set([...h.silinecek, ...h.fotolar].filter((x) => !gereken.has(x)))) {
        if (birak) return;
        await istek(h.oturum, `/foto?id=${encodeURIComponent(id)}`, { yontem: 'DELETE' });
        h.fotolar = h.fotolar.filter((x) => x !== id);
        h.silinecek = h.silinecek.filter((x) => x !== id);
        await durumYaz(h);
        if (h.yerYok) planla(BEKLEME); // yer açıldı, kalanlar da gitsin
      }
      await fotolariGetir(h);
      return;
    }
    throw new HesapHatasi('Öteki cihazın da kaydediyor. Birazdan yeniden denenecek.');
  } catch (e) {
    console.error(e);
    if (birak) return;
    h.hata = { mesaj: e instanceof HesapHatasi ? e.message : `Kaydedilemedi: ${e.message}`, kalici: !!e.kalici };
    await durumYaz(e.kod === 401 ? { ...yarimiBirak(h), oturum: null } : h);
    if (!e.kalici) planla(YENIDEN);
  } finally {
    suren = '';
  }
}

export function esitle() {
  clearTimeout(zamanlayici);
  zamanlayici = null;
  return kilitle(esitleIs).catch((e) => console.error(e)).finally(haberVer);
}

export function baslat(bostaMi) {
  bosta = bostaMi;
  db.degisince(() => planla(BEKLEME));
  // Çıkılırken bekleyen değişiklik varsa hemen gönder; dönülünce öteki cihazda yazılanı al
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' ? zamanlayici : true) esitle();
  });
  window.addEventListener('online', esitle);
  window.addEventListener('hashchange', () => { if (bekliyor && bosta()) esitle(); });
}
