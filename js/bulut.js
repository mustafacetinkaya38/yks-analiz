// Otomatik kayıt: denemeler ve sorular kullanıcının kendi GitHub hesabındaki GİZLİ depoya yazılır.
//  veri.json          bütün denemeler, sorular, biten işler, konu tekrarları, takvim, haftalık program, hedef netler, günlük soru sayıları, odak süreleri ve seri (fotoğrafların yerinde dosya yolu durur)
//  plan.json          koçun yazdığı günlük görevler; uygulama yalnızca okur (biten görevler veri.json'da)
//  fotolar/<id>.jpg   soru fotoğrafları (bir kez gönderilir, sonra değişmez)
// Asıl veri yine cihazdadır; bulut kopyadır. Depo gizli değilse hiçbir şey gönderilmez.
// GitHub ve Gemini anahtarları buluta yazılmaz.
//
// 'bulut' ayarı: { token, login, sha, gonderilen, fotolar, son, hata: { mesaj, kalici }, cakisma }
//  sha: veri.json'un bildiğimiz son sürümü. Başka bir cihaz yazdıysa tutmaz; üstüne yazılmaz, kullanıcıya sorulur.

import * as db from './db.js';

export const DEPO = 'yks-verilerim';
const API = 'https://api.github.com';
const BEKLEME = 15000; // son değişiklikten bu kadar sonra gönderilir
const YENIDEN = 120000; // geçici hatadan sonra
const FOTO_ARASI = 700; // GitHub art arda çok hızlı yazmayı sınırlıyor

class BulutHatasi extends Error {
  constructor(mesaj, { kalici = false, kod = 0 } = {}) {
    super(mesaj);
    this.kalici = kalici; // kullanıcı bir şey yapmadan düzelmez
    this.kod = kod;
  }
}

const uyu = (ms) => new Promise((c) => setTimeout(c, ms));
const haberVer = () => window.dispatchEvent(new Event('bulut'));

export const durum = () => db.ayarGetir('bulut');
const durumYaz = (d) => db.ayarKaydet('bulut', d);

async function cihazKimligi() {
  let id = await db.ayarGetir('cihazId');
  if (!id) {
    id = db.yeniId();
    await db.ayarKaydet('cihazId', id);
  }
  return id;
}

// Aynı anda tek iş: gönderme, bağlanma ve geri getirme sıraya girer (iki sekme açıksa da)
let sira = Promise.resolve();
function kilitle(is) {
  const calis = () => (navigator.locks ? navigator.locks.request('yks-bulut', is) : is());
  const sonuc = sira.then(calis);
  sira = sonuc.catch(() => {});
  return sonuc;
}

// ---- GitHub istekleri ----

async function istek(token, yol, { yontem = 'GET', govde, tur = 'application/vnd.github+json', izinli = [] } = {}) {
  let yanit;
  try {
    yanit = await fetch(API + yol, {
      method: yontem,
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}`, Accept: tur },
      body: govde ? JSON.stringify(govde) : undefined,
      signal: AbortSignal.timeout?.(90000),
    });
  } catch {
    throw new BulutHatasi('GitHub\'a ulaşılamadı. İnternet gelince yeniden denenecek.');
  }
  if (yanit.ok || izinli.includes(yanit.status)) return yanit;
  const kod = yanit.status;
  const ileti = (await yanit.json().catch(() => null))?.message ?? '';
  if (kod === 401) {
    throw new BulutHatasi('GitHub anahtarı geçersiz ya da süresi dolmuş. Yeni anahtar al.', { kalici: true, kod });
  }
  if (kod === 429 || (kod === 403 && /rate limit/i.test(ileti))) {
    throw new BulutHatasi('GitHub kısa süreliğine sınır koydu. Birazdan yeniden denenecek.', { kod });
  }
  if (kod === 403) {
    throw new BulutHatasi('Anahtarın yazma izni yok. Anahtarda "Contents" izni "Read and write" olmalı.', { kalici: true, kod });
  }
  if (kod === 404) {
    throw new BulutHatasi(`"${DEPO}" deposu bulunamadı ya da anahtar bu depoya açılmamış.`, { kalici: true, kod });
  }
  throw new BulutHatasi(`GitHub hata verdi (${kod}). Yeniden denenecek.`, { kod });
}

const depoYolu = (login) => `/repos/${encodeURIComponent(login)}/${DEPO}`;
const dosyaYolu = (login, yol) => `${depoYolu(login)}/contents/${yol.split('/').map(encodeURIComponent).join('/')}`;

async function gizliMi(token, login) {
  const depo = await (await istek(token, depoYolu(login))).json();
  if (depo.private !== true) {
    throw new BulutHatasi(`"${DEPO}" deposu herkese açık. Verilerin görünmesin diye hiçbir şey gönderilmedi; depoyu GitHub'da gizli (private) yap.`, { kalici: true });
  }
}

// Buluttaki veri.json: { sha, veri } ya da yoksa null
async function uzaktaki(token, login) {
  const yol = dosyaYolu(login, 'veri.json');
  const bilgi = await istek(token, yol, { izinli: [404] });
  if (bilgi.status === 404) return null;
  const { sha } = await bilgi.json();
  // 1 MB'tan büyük dosyanın içeriği yalnızca ham olarak gelir
  const ham = await istek(token, yol, { tur: 'application/vnd.github.raw+json' });
  let veri = null;
  try { veri = JSON.parse(await ham.text()); } catch { /* elle bozulmuş */ }
  return { sha, veri };
}

async function dosyaYaz(token, login, yol, blob, mesaj, sha, izinli) {
  const metin = await db.blobMetne(blob);
  return istek(token, dosyaYolu(login, yol), {
    yontem: 'PUT',
    govde: { message: mesaj, content: metin.slice(metin.indexOf(',') + 1), ...(sha ? { sha } : {}) },
    izinli,
  });
}

// ---- Gönderilecek veri ----

const UZANTI = { 'image/png': 'png', 'image/webp': 'webp' };
const fotoYolu = (s) => `fotolar/${s.id}.${UZANTI[s.foto.type] ?? 'jpg'}`;

async function yereldekiler() {
  const denemeler = (await db.hepsi('denemeler')).sort((a, b) => a.olusturma - b.olusturma);
  const fotolar = new Map();
  const sorular = (await db.hepsi('sorular')).sort((a, b) => a.olusturma - b.olusturma).map((s) => {
    if (!(s.foto instanceof Blob)) return s;
    const yol = fotoYolu(s);
    fotolar.set(yol, s.foto);
    return { ...s, foto: yol };
  });
  const gorevler = (await db.ayarGetir('gorevler')) ?? {};
  const takvim = await db.denemeTakvimi();
  const program = await db.program();
  const hedefNetler = await db.hedefNetler();
  const gunlukSoru = await db.gunlukSoru();
  const [odak, seri] = [await db.odakKayitlari(), await db.seri()];
  // Boşken yazılmaz: takvim kullanmayan cihaz, veri değişmediği halde yeniden göndermesin
  const veri = { denemeler, sorular, gorevler, konuTekrarlari: await db.kendiTekrarlari(), ...(takvim.length && { denemeTakvimi: takvim }), ...(program.length && { program }), ...(hedefNetler.length && { hedefNetler }), ...(gunlukSoru.length && { gunlukSoru }), ...(odak.length && { odak }) };
  // Seri metne girmez: her gün kendiliğinden değişir, yalnızca uygulamayı açmak gönderme (ve iki cihaz arasında çakışma) başlatmasın
  return { veri: { ...veri, ...(seri.length && { seri }) }, fotolar, metin: JSON.stringify(veri) };
}

// ---- Gönderme ----

let zamanlayici = null;
let birak = false; // bağlantı kesiliyor; süren gönderme dursun
export let suren = ''; // ekranda gösterilecek ilerleme yazısı

function planla(ms) {
  clearTimeout(zamanlayici);
  zamanlayici = setTimeout(esitle, ms);
}

async function gonder() {
  const b = await durum();
  if (!b || b.cakisma || birak) return;
  const { veri, fotolar, metin } = await yereldekiler();
  const giden = new Set(b.fotolar);
  const yeniFotolar = [...fotolar].filter(([yol]) => !giden.has(yol));
  if (metin === b.gonderilen && !yeniFotolar.length && !b.hata) return;

  const { token, login } = b;
  try {
    suren = 'Gönderiliyor…';
    haberVer();
    await gizliMi(token, login);

    // Önce fotoğraflar: veri.json'da adı geçen her fotoğraf bulutta bulunsun
    for (let i = 0; i < yeniFotolar.length; i++) {
      if (birak) return;
      const [yol, foto] = yeniFotolar[i];
      suren = `Fotoğraflar gönderiliyor: ${i + 1} / ${yeniFotolar.length}`;
      haberVer();
      // 422: bu fotoğraf zaten bulutta (sha istiyor)
      const y = await dosyaYaz(token, login, yol, foto, 'Soru fotoğrafı', null, [422]);
      if (y.status === 422 && !/sha/i.test((await y.json().catch(() => null))?.message ?? '')) {
        throw new BulutHatasi('GitHub bir fotoğrafı kabul etmedi.', { kod: 422 });
      }
      b.fotolar.push(yol);
      await durumYaz(b); // yarıda kalırsa kaldığı yerden sürer
      if (i < yeniFotolar.length - 1) await uyu(FOTO_ARASI);
    }
    if (birak) return;

    if (metin !== b.gonderilen) {
      const cihaz = await cihazKimligi();
      const blob = new Blob([JSON.stringify({
        uygulama: 'yks-analiz', yedekSurumu: 1, cihaz, tarih: new Date().toISOString(), ...veri,
      }, null, 1)], { type: 'application/json' });
      const yaz = () => dosyaYaz(token, login, 'veri.json', blob,
        `${veri.denemeler.length} deneme, ${veri.sorular.length} soru`, b.sha, [409, 422]);
      let y = await yaz();
      if (!y.ok) {
        // Buluttaki dosya bildiğimiz sürüm değil. Son yazan biz isek (cevap yolda kaybolmuş) devam et.
        const u = await uzaktaki(token, login);
        if (u && u.veri?.cihaz !== cihaz) {
          b.cakisma = cakismaOzeti(u);
          b.hata = null;
          await durumYaz(b);
          return;
        }
        b.sha = u?.sha ?? null;
        y = await yaz();
        if (!y.ok) throw new BulutHatasi(`GitHub hata verdi (${y.status}). Yeniden denenecek.`, { kod: y.status });
      }
      b.sha = (await y.json()).content.sha;
      b.gonderilen = metin;
    }
    b.son = new Date().toISOString();
    b.hata = null;
    await durumYaz(b);
  } catch (e) {
    console.error(e);
    if (birak) return;
    b.hata = { mesaj: e instanceof BulutHatasi ? e.message : `Gönderilemedi: ${e.message}`, kalici: !!e.kalici };
    await durumYaz(b);
    if (!e.kalici) planla(YENIDEN);
  } finally {
    suren = '';
  }
}

export function esitle() {
  clearTimeout(zamanlayici);
  zamanlayici = null;
  return kilitle(gonder).catch((e) => console.error(e)).finally(haberVer);
}

// ---- Bağlanma, çakışma ----

const cakismaOzeti = (u) => ({ denemeSayisi: u.veri?.denemeler?.length ?? 0, tarih: u.veri?.tarih ?? null });

// Anahtarı dener ve bağlar. Bulutta başka cihazın verisi varsa göndermez, seçim bekler (cakisma).
export async function baglan(token) {
  birak = false;
  await kilitle(async () => {
    const { login } = await (await istek(token, '/user')).json();
    await gizliMi(token, login);
    const u = await uzaktaki(token, login);
    const fotoYanit = await istek(token, dosyaYolu(login, 'fotolar'), { izinli: [404] });
    const liste = fotoYanit.status === 404 ? [] : await fotoYanit.json();
    const baskasinin = u && u.veri?.cihaz !== await cihazKimligi();
    await durumYaz({
      token, login,
      sha: u?.sha ?? null,
      gonderilen: '',
      fotolar: liste.map((f) => f.path),
      son: null, hata: null,
      cakisma: baskasinin ? cakismaOzeti(u) : null,
    });
  });
  await db.ayarSil('plansiz');
  haberVer();
  esitle();
  planZamani = 0; // uygulamanın yeniden açılmasını beklemeden
  planiYenile();
}

export async function baglantiyiKes() {
  birak = true;
  clearTimeout(zamanlayici);
  await kilitle(() => durumYaz(undefined));
  await db.ayarKaydet('plansiz', true);
  haberVer();
}

// Çakışmada "bu cihazdakini kullan": buluttakinin üstüne yazılır (eskisi GitHub geçmişinde kalır)
export async function buCihaziKullan() {
  await kilitle(async () => {
    const b = await durum();
    const u = await uzaktaki(b.token, b.login);
    await durumYaz({ ...b, sha: u?.sha ?? null, gonderilen: '', cakisma: null });
  });
  return esitle();
}

// Çakışmada "buluttakini getir": bu cihazdaki denemelerin yerine buluttakiler gelir
export async function buluttanGetir(ilerleme = () => {}) {
  await kilitle(async () => {
    const b = await durum();
    const u = await uzaktaki(b.token, b.login);
    if (!u?.veri) throw new BulutHatasi('Buluttaki veri okunamadı.');
    const sorular = [];
    const gelecek = u.veri.sorular ?? [];
    for (const s of gelecek) {
      ilerleme(sorular.length + 1, gelecek.length);
      if (!s.foto) { sorular.push(s); continue; } // fotoğrafsız eklenen soru
      const y = await istek(b.token, dosyaYolu(b.login, s.foto), { tur: 'application/vnd.github.raw+json' });
      const tur = { png: 'image/png', webp: 'image/webp' }[s.foto.split('.').pop()] ?? 'image/jpeg';
      sorular.push({ ...s, foto: new Blob([await y.arrayBuffer()], { type: tur }) });
    }
    await db.yedektenYukle({ ...u.veri, kocPlani: !!(await db.ayarGetir('planBekliyor')), sorular, gorevler: u.veri.gorevler ?? {}, konuTekrarlari: u.veri.konuTekrarlari ?? [],
      denemeTakvimi: u.veri.denemeTakvimi ?? [], program: u.veri.program ?? [], hedefNetler: u.veri.hedefNetler ?? [], gunlukSoru: u.veri.gunlukSoru ?? [], odak: u.veri.odak ?? [], seri: u.veri.seri ?? [] }, true);
    const { metin, fotolar } = await yereldekiler();
    await durumYaz({
      ...b, sha: u.sha, gonderilen: metin, fotolar: [...new Set([...b.fotolar, ...fotolar.keys()])],
      son: new Date().toISOString(), hata: null, cakisma: null,
    });
  });
  haberVer();
}

// ---- Koçun planı ----

// plan.json'u indirir, cihazda saklar (internetsiz de görünsün); değiştiyse 'plan' olayı verir.
let planZamani = 0;
export async function planiYenile() {
  if (Date.now() - planZamani < 30000) return;
  planZamani = Date.now();
  try {
    const b = await durum();
    if (!b) return;
    const y = await istek(b.token, dosyaYolu(b.login, 'plan.json'), { tur: 'application/vnd.github.raw+json', izinli: [404] });
    const plan = y.status === 404 ? null : JSON.parse(await y.text());
    if (plan && !Array.isArray(plan.gunler)) return;
    const ayni = JSON.stringify(plan) === JSON.stringify((await db.ayarGetir('plan')) ?? null);
    if (!ayni) await db.ayarKaydet('plan', plan);
    if (plan) await db.ayarSil('planBekliyor'); // plan yazıldıktan sonra: arada eski haftalık program görünmesin
    if (ayni) return;
    window.dispatchEvent(new Event('plan'));
  } catch (e) {
    console.warn('Plan alınamadı, kayıtlı olan gösteriliyor:', e.message);
  }
}

// ---- Kendiliğinden çalışma ----

export function baslat() {
  db.degisince(() => planla(BEKLEME));
  // Uygulamadan çıkılırken bekleyen değişiklik varsa hemen gönder; yetişmezse sonraki açılışta gider
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' ? zamanlayici : true) esitle();
    if (document.visibilityState === 'visible') planiYenile();
  });
  window.addEventListener('online', esitle);
  esitle();
  planiYenile();
}
