// Cihazdaki veritabanı (IndexedDB). Asıl veri buradadır; bulut.js ve hesap.js kopyasını gönderir.
//  denemeler: { id, tarih, tur, ad, bolumler: [{ ad, soru, d, y, b, sureYetmedi? }], olusturma,
//               dikkat, sure (kaç soru; girilmediyse null), sureCozemedi?, eklemeBitti?, sureGecildi? }
//  sorular:   { id, denemeId, foto: Blob, durum: 'yanlis' | 'bos' | 'tekrar' (tekrar bakılacak, nedeni olmaz), hataTuru, ders, konu, tekrar?, evdeCozdu? (süre sorusu: true | false), olusturma }
//             Deneme dışı test soruları: denemeId 'test', sınav türü sorunun kendi 'tur' alanında
//  ayarlar:   anahtar → değer (Gemini anahtarı, model, bulut ve hesap bağlantısı; gorevler: biten işler,
//             konuTekrarlari: kullanıcının yazdığı konu tekrarı işleri, denemeTakvimi: gelecek denemeler, program: haftalık program (program.js);
//             hedefNetler: sınav türü başına hedef net; gunlukSoru: her gün paragraf ve problem (gunluk.js);
//             odak: derse göre çalışma süreleri (odak.js), odakSuren: süren sayaç, isSureleri: branş denemesi sayacı, bugunSirasi: öne alınan işler, üçü yalnızca bu cihazda, yedeğe girmez; seri: günlerin işleri (seri.js);
//             hatirlatma: bildirim saati (hatirlatma.js), yalnızca bu cihazda, yedeğe girmez;
//             yarim-<id> ve yarimkesim-<id>: eklenmesi bitmemiş fotoğraflar, yalnızca bu cihazda, yedeğe girmez)

import { gunlukGecerliMi } from './gunluk.js';
import { odakGecerliMi, sureBasladi, sureDurdu } from './odak.js';
import { bekleyenleriSil, CEVAP, kayitlariEkle, programGecerliMi } from './program.js';
import { seriDondur, seriGecerliMi } from './seri.js';
import { SINAVLAR } from './sinavlar.js';
import { isAdi, KONU_ISLERI } from './tekrar.js';

const DB_ADI = 'yks-analiz';
const DB_SURUMU = 1;
const YEDEK_SURUMU = 1;

let dbSozu;

// Deneme ya da soru değişince çağrılır (otomatik kayıt ve hesap bunu dinler)
const dinleyenler = [];
const degisti = () => dinleyenler.forEach((fn) => fn());
export function degisince(fn) {
  dinleyenler.push(fn);
}

function ac() {
  if (!dbSozu) {
    dbSozu = new Promise((coz, reddet) => {
      const istek = indexedDB.open(DB_ADI, DB_SURUMU);
      istek.onupgradeneeded = () => {
        const db = istek.result;
        if (!db.objectStoreNames.contains('denemeler')) {
          db.createObjectStore('denemeler', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('sorular')) {
          const s = db.createObjectStore('sorular', { keyPath: 'id' });
          s.createIndex('denemeId', 'denemeId');
        }
        if (!db.objectStoreNames.contains('ayarlar')) {
          db.createObjectStore('ayarlar');
        }
      };
      istek.onsuccess = () => {
        istek.result.onclose = () => { dbSozu = null; }; // iPhone arka plandaki uygulamanın bağlantısını koparabiliyor
        coz(istek.result);
      };
      istek.onerror = () => {
        dbSozu = null; // sonraki denemede yeniden açılsın
        reddet(istek.error);
      };
    });
  }
  return dbSozu;
}

function bekle(istek) {
  return new Promise((coz, reddet) => {
    istek.onsuccess = () => coz(istek.result);
    istek.onerror = () => reddet(istek.error);
  });
}

function bitince(tx) {
  return new Promise((coz, reddet) => {
    let neden = null;
    tx.oncomplete = () => coz();
    tx.onerror = (e) => { neden = e.target.error; }; // ardından onabort gelir; tx.error burada henüz boştur
    tx.onabort = () => reddet(Object.assign(new Error('Telefona kaydedilemedi. Gizli sekmedeysen uygulamayı normal sekmede aç; değilsen telefonda yer kalmamış olabilir.', { cause: neden ?? tx.error }), { yazilamadi: true })); // app.js unhandledrejection
  });
}

async function islem(ad, mod) {
  try {
    return (await ac()).transaction(ad, mod);
  } catch (e) {
    if (e.name !== 'InvalidStateError') throw e;
    dbSozu = null; // bağlantı kopmuş: bir kez yeniden açılır
    return (await ac()).transaction(ad, mod);
  }
}

async function depo(ad, mod = 'readonly') {
  return (await islem(ad, mod)).objectStore(ad);
}

export function yeniId() {
  if (crypto.randomUUID) {
    try { return crypto.randomUUID(); } catch { /* güvenli olmayan bağlantı */ }
  }
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

export async function hepsi(ad) {
  return bekle((await depo(ad)).getAll());
}

export async function getir(ad, id) {
  return bekle((await depo(ad)).get(id));
}

export async function kaydet(ad, kayit) {
  const tx = await islem(ad, 'readwrite');
  tx.objectStore(ad).put(kayit);
  await bitince(tx); // telefonda yer dolduysa hata burada çıkar; "kaydedildi" denmez
  degisti();
}

// Kaydın yalnızca verilen alanlarını yazar. Okuma ve yazma tek işlemde: art arda iki kayıt birbirini ezmez.
// Kayıt silinmişse geri getirilmez, undefined döner.
export async function alanlariKaydet(ad, id, alanlar) {
  const tx = await islem(ad, 'readwrite');
  const d = tx.objectStore(ad);
  let yeni;
  const istek = d.get(id);
  istek.onsuccess = () => {
    if (!istek.result) return;
    yeni = { ...istek.result, ...alanlar };
    d.put(yeni);
  };
  await bitince(tx);
  if (yeni) degisti();
  return yeni;
}

// Denemeyi ve ona bağlı soruları birlikte siler.
export async function denemeSil(id) {
  const tx = await islem(['denemeler', 'sorular'], 'readwrite');
  tx.objectStore('denemeler').delete(id);
  const sorular = tx.objectStore('sorular');
  const istek = sorular.index('denemeId').getAllKeys(id);
  istek.onsuccess = () => istek.result.forEach((k) => sorular.delete(k));
  await bitince(tx);
  degisti();
}

// Bir denemenin soruları, eklenme sırasıyla
export async function denemeninSorulari(denemeId) {
  const depoS = await depo('sorular');
  const sorular = await bekle(depoS.index('denemeId').getAll(denemeId));
  return sorular.sort((a, b) => a.olusturma - b.olusturma);
}

export async function soruSil(id) {
  const tx = await islem('sorular', 'readwrite');
  tx.objectStore('sorular').delete(id);
  await bitince(tx);
  degisti();
}

export async function ayarGetir(anahtar) {
  return bekle((await depo('ayarlar')).get(anahtar));
}

export async function ayarKaydet(anahtar, deger) {
  const tx = await islem('ayarlar', 'readwrite');
  tx.objectStore('ayarlar').put(deger, anahtar);
  await bitince(tx);
}

// Koç planı başka cihazda, buraya daha gelmedi. "Plansız devam et" diyene ya da GitHub'ı kendi kesene (plansiz) yeniden söylenmez
export async function planBekle() {
  const [plansiz, bagli] = await Promise.all(['plansiz', 'bulut'].map(ayarGetir)); // GitHub bağlıysa plan kendisi gelir
  if (!plansiz && !bagli) await ayarKaydet('planBekliyor', true);
}

export async function ayarSil(anahtar) {
  const tx = await islem('ayarlar', 'readwrite');
  tx.objectStore('ayarlar').delete(anahtar);
  await bitince(tx);
}

// Okuma ve yazma tek işlemde: art arda iki değişiklik (ya da hesaptan gelen kayıt) birbirini ezmez
// bildir: false ise yalnızca bu cihazı ilgilendiren ayar; bulut ve hesap uyandırılmaz
async function ayarDegistir(anahtar, degistir, bildir = true) {
  const tx = await islem('ayarlar', 'readwrite');
  const d = tx.objectStore('ayarlar');
  const istek = d.get(anahtar);
  istek.onsuccess = () => d.put(degistir(istek.result ?? undefined), anahtar);
  await bitince(tx);
  if (bildir) degisti();
}

// Koçun planındaki görevlerden bitenler: { görevId: { bitti, dogru?, yanlis? } }. kayit null ise geri alınır.
export const gorevKaydet = (id, kayit) => ayarDegistir('gorevler', (gorevler = {}) => {
  const { [id]: _, ...kalan } = gorevler;
  return kayit ? { ...kalan, [id]: kayit } : kalan;
});

// Bugün'de öğrencinin öne aldığı işler, son alınan önce: { gun, idler }. Ertesi gün geçersizdir; plana ve programa yazılmaz
export const oneGetir = (id, gun) => ayarDegistir('bugunSirasi', (s) => ({ gun, idler: [id, ...(s?.gun === gun ? s.idler.filter((x) => x !== id) : [])] }), false);

export const sureBaslat = (id, biten) => ayarDegistir('isSureleri', (l = {}) => sureBasladi(l, id, biten), false);
export const sureDurdur = (id, an) => ayarDegistir('isSureleri', (l = {}) => sureDurdu(l, id, an), false);

// Kullanıcının eklediği işler: [{ id, tur: 'tekrar' | 'calis' (soru çözümü) | 'soru' (branş denemesi), sinav?, ders, konu ('' olabilir), ad, eklendi }].
// Bugün'de iş olarak görünür; bitince 'gorevler'e yazılır, plandaki işler gibi.
export async function kendiTekrarlari() {
  return (await ayarGetir('konuTekrarlari')) ?? [];
}

// is: KONU_ISLERI'nden biri
export const konuTekrariEkle = (is, { sinav, ders, konu }) => ayarDegistir('konuTekrarlari', (liste = []) => [...liste,
  { id: `konu-${yeniId()}`, tur: KONU_ISLERI[is].tur, sinav, ders, konu, ad: isAdi(is, { sinav, ders, konu }), eklendi: new Date().toISOString() }]);

export const konuTekrariSil = (id) => ayarDegistir('konuTekrarlari', (liste = []) => liste.filter((g) => g.id !== id));

// Gelecek denemeler: [{ id, tarih, tur, ad }]. Sonucu girilince ya da kullanıcı kaldırınca listeden çıkar.
export async function denemeTakvimi() {
  return (await ayarGetir('denemeTakvimi')) ?? [];
}

export const takvimeEkle = (...yeni) => ayarDegistir('denemeTakvimi', (l = []) => [...l, ...yeni.map(({ tarih, tur, ad }) => ({ id: yeniId(), tarih, tur, ad }))]);
export const takvimdenSil = (id) => ayarDegistir('denemeTakvimi', (l = []) => l.filter((x) => x.id !== id));

// Hedef net: [{ id: sınav türü, net }]
export async function hedefNetler() {
  return (await ayarGetir('hedefNetler')) ?? [];
}

// net null ise hedef silinir
export const hedefYaz = (tur, net) => ayarDegistir('hedefNetler', (l = []) => [...l.filter((x) => x.id !== tur), ...(net ? [{ id: tur, net }] : [])]);

// Her gün paragraf ve problem: [{ id: 'paragraf' | 'problem', adet }]
export async function gunlukSoru() {
  return (await ayarGetir('gunlukSoru')) ?? [];
}

export const gunlukYaz = (liste) => ayarDegistir('gunlukSoru', () => liste);

// Odak sayacı (odak.js). Süren sayaç varken ikincisi başlamaz; iki sekmede ya da çift dokunuşta da süre bir kez yazılır
export async function odakKayitlari() {
  return (await ayarGetir('odak')) ?? [];
}

export async function odakBaslat(ders) {
  const tx = await islem('ayarlar', 'readwrite');
  const d = tx.objectStore('ayarlar');
  const istek = d.get('odakSuren');
  istek.onsuccess = () => { if (!istek.result) d.put({ ders, basla: Date.now() }, 'odakSuren'); };
  await bitince(tx);
}

// sn null ise kaydetmeden durdurur
export async function odakBitir(suren, sn) {
  const tx = await islem('ayarlar', 'readwrite');
  const d = tx.objectStore('ayarlar');
  const [simdiki, liste] = [d.get('odakSuren'), d.get('odak')];
  liste.onsuccess = () => {
    if (simdiki.result?.basla !== suren.basla) return;
    d.delete('odakSuren');
    if (sn) d.put([...(liste.result ?? []), { id: yeniId(), ...suren, sn }], 'odak');
  };
  await bitince(tx);
  if (sn) degisti();
}

export const odakSil = (id) => ayarDegistir('odak', (l = []) => l.filter((x) => x.id !== id));

// Seri (seri.js). degistir(liste): yeni liste ya da değişmediyse null. Güncel listeyi döner.
// degisti() çağrılmaz: yalnızca uygulamayı açmak gönderme başlatmasın, sıradaki değişiklikle birlikte gider
export async function seri() {
  return (await ayarGetir('seri')) ?? [];
}

export async function seriGuncelle(degistir) {
  const tx = await islem('ayarlar', 'readwrite');
  const d = tx.objectStore('ayarlar');
  let liste;
  const istek = d.get('seri');
  istek.onsuccess = () => {
    const yeni = degistir(istek.result ?? []);
    if (yeni) d.put(yeni, 'seri');
    liste = yeni ?? istek.result ?? [];
  };
  await bitince(tx);
  return liste;
}

// Haftalık program: cevaplar ve haftalar, biçimi program.js'te. Aynı kimlikli kaydın yerine yenisi geçer.
export async function program() {
  return (await ayarGetir('program')) ?? [];
}

export const programYaz = (...yeni) => ayarDegistir('program', (l = []) => bekleyenleriSil(kayitlariEkle(l, yeni)));
// Yalnızca cevapları değiştirir: "Konu bitti mi?", "Öne al"
// sonra: cevap değiştikten sonra bütün listeye uygulanır (bitti denen konunun tekrarı süren haftaya girer), aynı işlemde yazılır
export const programCevabi = (degistir, sonra = (l) => l) => ayarDegistir('program', (l = []) => sonra(l.map((k) => (k.id === CEVAP ? degistir(k) : k))));

// v1.41'de "İşlem hatası", v1.51'de "Bir detayı kaçırdım" kaldırıldı; ikisi de "Dikkat" ile birleşti. Eski kayıtlar çevrilir.
const DIKKAT_OLANLAR = ['islem', 'detay'];
const hatayiGuncelle = (s) => (DIKKAT_OLANLAR.includes(s.hataTuru) ? { ...s, hataTuru: 'dikkat' } : s);

export async function eskiHatalariCevir() {
  for (const s of await hepsi('sorular')) {
    if (DIKKAT_OLANLAR.includes(s.hataTuru)) await kaydet('sorular', hatayiGuncelle(s));
  }
}

// ---- Yarım kalan fotoğraflar ----
// Seçilen fotoğraflar, soruları kaydedilene kadar burada bekler: sayfa yenilenirse ya da telefon tarayıcıyı kapatırsa
// kaldığı yerden devam edilir. yarim: { id, denemeId, tur, dosyalar: [Blob], olusturma }; kesim: çizilen kutular (app.js soruKesme),
// fotoğraflar her kutuda yeniden yazılmasın diye ayrı durur.
const YARIM = 'yarim-';
const KESIM = 'yarimkesim-';

export async function yarimKaydet(yarim) {
  const tx = await islem('ayarlar', 'readwrite');
  tx.objectStore('ayarlar').put(yarim, YARIM + yarim.id);
  await bitince(tx);
}

export async function yarimlar() {
  const l = await bekle((await depo('ayarlar')).getAll(IDBKeyRange.bound(YARIM, YARIM + '\uffff')));
  return l.sort((a, b) => a.olusturma - b.olusturma); // çekildikleri sırayla
}

export async function yarimSil(id) {
  const tx = await islem('ayarlar', 'readwrite');
  tx.objectStore('ayarlar').delete(YARIM + id);
  tx.objectStore('ayarlar').delete(KESIM + id);
  await bitince(tx);
}

export const kesimGetir = (id) => ayarGetir(KESIM + id);
export const kesimKaydet = (id, kesim) => ayarKaydet(KESIM + id, kesim);

// Soruların hepsi birden kaydedilir ve yarım kayıt aynı işlemde silinir: yarıda kesilirse ne eksik kalır ne iki kez eklenir.
// kalanDosyalar: açılamayan ya da kesilemeyen fotoğraflar; varsa kayıt silinmez, yalnızca bunlarla kalır.
export async function sorulariEkle(sorular, yarimId, kalanDosyalar = []) {
  const tx = await islem(['sorular', 'ayarlar'], 'readwrite');
  let yok = false;
  const ayarlar = tx.objectStore('ayarlar');
  const istek = ayarlar.get(YARIM + yarimId);
  istek.onsuccess = () => {
    if (!istek.result) {
      yok = true;
      return tx.abort();
    }
    if (kalanDosyalar.length) ayarlar.put({ ...istek.result, dosyalar: kalanDosyalar }, YARIM + yarimId);
    else ayarlar.delete(YARIM + yarimId);
    ayarlar.delete(KESIM + yarimId);
    sorular.forEach((s) => tx.objectStore('sorular').put(s));
  };
  await bitince(tx).catch((e) => { throw yok ? new Error('Bu fotoğraflar başka bir sekmede eklenmiş ya da silinmiş.') : e; });
  degisti();
}

// ---- Yedek ----
// Fotoğraflar yedek dosyasında metin (data URL) olarak durur.
// Gemini anahtarı yedeğe yazılmaz: dosya paylaşılırsa anahtar sızmasın.

export function blobMetne(blob) {
  return new Promise((coz, reddet) => {
    const r = new FileReader();
    r.onload = () => coz(r.result);
    r.onerror = () => reddet(r.error);
    r.readAsDataURL(blob);
  });
}

// İndirilecek yedek dosyası. Tek dev metin yerine her soru ayrı parça olarak Blob'a eklenir;
// büyük yedeklerde telefonun belleği daha az zorlanır. Her soru ayrı satırdadır (yedekOku).
// { blob, denemeSayisi, soruSayisi, okunamayan: fotoğrafı okunamayıp fotoğrafsız yazılan soru sayısı }
export async function yedekDosyasi() {
  const denemeler = await hepsi('denemeler');
  const sorular = await hepsi('sorular');
  let okunamayan = 0;
  // Koç planı yedeğe girmez (GitHub'dan gelir) ama olduğu yazılır: planın gizlediği eski haftalık program yeni cihazda ortaya çıkmasın
  const kocPlani = ((await ayarGetir('bulut')) && (await ayarGetir('plan'))) || (await ayarGetir('planBekliyor'));
  const parcalar = [
    `{"uygulama":"yks-analiz","yedekSurumu":${YEDEK_SURUMU},"tarih":${JSON.stringify(new Date().toISOString())},${kocPlani ? '"kocPlani":true,' : ''}`,
    `"denemeler":${JSON.stringify(denemeler)},"gorevler":${JSON.stringify((await ayarGetir('gorevler')) ?? {})},`,
    `"konuTekrarlari":${JSON.stringify(await kendiTekrarlari())},"denemeTakvimi":${JSON.stringify(await denemeTakvimi())},"program":${JSON.stringify(await program())},"hedefNetler":${JSON.stringify(await hedefNetler())},"gunlukSoru":${JSON.stringify(await gunlukSoru())},"odak":${JSON.stringify(await odakKayitlari())},"seri":${JSON.stringify(await seri())},"sorular":[`,
  ];
  for (let i = 0; i < sorular.length; i++) {
    const { foto, ...kayit } = sorular[i];
    if (foto instanceof Blob) {
      // Okunamayan tek fotoğraf bütün yedeği engellemesin
      try { kayit.foto = await blobMetne(foto); } catch { okunamayan++; }
    }
    // Fotoğraflar büyük metinler: parça parça Blob'a çevrilir ki hepsi birden bellekte metin olarak durmasın
    parcalar.push(new Blob([(i ? ',\n' : '\n') + JSON.stringify(kayit)]));
  }
  parcalar.push('\n]}');
  return {
    blob: new Blob(parcalar, { type: 'application/json' }),
    denemeSayisi: denemeler.length,
    soruSayisi: sorular.length,
    okunamayan,
  };
}

// Yedek dosyasını okur. Satır satır yazılmış dosyada (v1.99'dan beri) fotoğraf okundukça Blob'a çevrilir: yüzlerce MB'lık
// yedek tek metin olarak belleğe sığmayabiliyor. Eski dosyalar tek satırdır, bütünüyle okunur.
export async function yedekOku(dosya) {
  const bas = await dosya.slice(0, 200).text();
  if (!bas.startsWith('{"uygulama"') || !(await dosya.slice(-3).text()).startsWith('\n]')) return JSON.parse(await dosya.text());
  const okuyucu = dosya.stream().getReader();
  const cozucu = new TextDecoder();
  let veri = null;
  let kalan = [];
  const satirOku = async (satir) => {
    if (!veri) veri = JSON.parse(satir + ']}');
    else if (satir !== ']}') {
      const s = JSON.parse(satir.replace(/,\r?$/, '')); // \r: dosya Windows'ta açılıp kaydedilmiş
      if (typeof s.foto === 'string' && s.foto.startsWith('data:image/')) s.foto = await (await fetch(s.foto)).blob();
      veri.sorular.push(s);
    }
  };
  for (;;) {
    const { done, value } = await okuyucu.read();
    const satirlar = cozucu.decode(value, { stream: !done }).split('\n');
    kalan.push(satirlar[0]);
    for (const satir of satirlar.slice(1)) {
      await satirOku(kalan.join(''));
      kalan = [satir];
    }
    if (done) break;
  }
  await satirOku(kalan.join(''));
  return veri;
}

// Bu cihazdaki her şeyi siler: denemeler, sorular, ayarlar, yarım kalanlar. Ardından sayfa yenilenir (app.js silDugmeleri).
export async function herSeyiSil() {
  const tx = await islem(['denemeler', 'sorular', 'ayarlar'], 'readwrite');
  for (const ad of tx.objectStoreNames) tx.objectStore(ad).clear();
  await bitince(tx);
}

const bozuk = () => new Error('Yedek dosyası bozuk görünüyor. Cihazdaki verilere dokunulmadı.');

// Dışarıdan gelen kaydı (yedek dosyası, GitHub, hesap) denetler; fotoğraflara bakmaz
export function yedekDenetle(veri) {
  if (veri?.uygulama !== 'yks-analiz' || !Array.isArray(veri.denemeler)) {
    throw new Error('Bu dosya bu uygulamanın yedeği değil.');
  }
  const sayiMi = (x) => Number.isInteger(x) && x >= 0;
  const metinMi = (x) => x == null || typeof x === 'string';
  // v1.99'a kadar formda 5-6 haneli yıl girilebiliyordu; tek kayıt yüzünden bütün yedek reddedilmesin (Düzenle'den düzeltilir)
  const gunMu = (x) => typeof x === 'string' && /^\d{4,6}-\d\d-\d\d$/.test(x);
  for (const d of veri.denemeler) {
    if (!d || typeof d.id !== 'string' || !d.id || !gunMu(d.tarih) || !Object.keys(SINAVLAR).includes(d.tur) || !metinMi(d.ad) || !Array.isArray(d.bolumler)) throw bozuk();
    // Sayı beklenen alanlar ekrana olduğu gibi yazılır; başkasının hazırladığı dosyadan kod girmesin
    if (!d.bolumler.every((b) => b && typeof b.ad === 'string' && [b.d, b.y, b.b].every((x) => sayiMi(x) && x <= 200) && (b.soru == null || sayiMi(b.soru)))) throw bozuk();
    if (![d.siralama, d.katilimci, d.dikkat, d.sure, d.sureCozemedi].every((x) => x == null || sayiMi(x))) throw bozuk();
  }
  if (veri.sorular !== undefined && !Array.isArray(veri.sorular)) throw bozuk();
  // v1.50'den eski yedekte ilk ikisi, v1.60'tan eskisinde takvim, v1.89'dan eskisinde program, v1.91'den eskisinde hedef, v1.92'den eskisinde günlük soru, v1.106 ve öncesinde odak ve seri yoktur; o zaman cihazdakiler kalır
  const { gorevler, konuTekrarlari, denemeTakvimi: takvim } = veri;
  const tarihMi = (x) => typeof x === 'string' && !Number.isNaN(Date.parse(x));
  if (gorevler !== undefined && !(gorevler && typeof gorevler === 'object' && !Array.isArray(gorevler)
    && Object.values(gorevler).every((g) => tarihMi(g?.bitti) && (g.tekrar === undefined || (typeof g.tekrar === 'string' && sayiMi(g.asama) && g.asama < 3))))) throw bozuk();
  if (konuTekrarlari !== undefined && !(Array.isArray(konuTekrarlari) && konuTekrarlari.every((g) =>
    g && [g.id, g.ders, g.konu, g.ad].every((x) => typeof x === 'string') && tarihMi(g.eklendi)))) throw bozuk();
  if (takvim !== undefined && !(Array.isArray(takvim) && takvim.every((x) => x && x.id
    && [x.id, x.tur, x.ad].every((y) => typeof y === 'string') && /^\d{4}-\d\d-\d\d$/.test(x.tarih) && tarihMi(x.tarih)))) throw bozuk();
  if (veri.program !== undefined && !programGecerliMi(veri.program)) throw bozuk();
  if (veri.hedefNetler !== undefined && !(Array.isArray(veri.hedefNetler) && veri.hedefNetler.every((x) => x && typeof x.id === 'string'
    && Number.isFinite(x.net) && x.net > 0))) throw bozuk();
  if (veri.gunlukSoru !== undefined && !gunlukGecerliMi(veri.gunlukSoru)) throw bozuk();
  if (veri.odak !== undefined && !odakGecerliMi(veri.odak)) throw bozuk();
  if (veri.seri !== undefined && !seriGecerliMi(veri.seri)) throw bozuk();
  for (const s of veri.sorular || []) {
    if (!s || typeof s.id !== 'string' || !s.id || typeof s.denemeId !== 'string') throw bozuk();
    if (![s.ders, s.konu, s.altKonu, s.hataTuru, s.ipucu].every(metinMi)) throw bozuk();
    if (s.tekrar?.sayi != null && !sayiMi(s.tekrar.sayi)) throw bozuk();
  }
}

// Mevcut denemelerin ve soruların yerine yedektekileri koyar. Yedekteki boş liste "o cihazda program yoktu" demektir, buradakini silmez;
// tam: buluttakinin aynısı gelsin (bulut.js buluttanGetir), boş liste de geçer
export async function yedektenYukle(veri, tam = false) {
  yedekDenetle(veri);
  const varMi = (l) => !!l && (tam || l.length > 0);
  const { gorevler, konuTekrarlari, denemeTakvimi: takvim } = veri;
  // Her şey işlem başlamadan hazırlanır ve denetlenir; IndexedDB işlemi beklerken kapanır.
  const sorular = [];
  for (const s of veri.sorular || []) {
    let foto = s.foto;
    if (typeof foto === 'string' && foto.startsWith('data:image/')) {
      try {
        foto = await (await fetch(foto)).blob();
      } catch {
        throw bozuk();
      }
    }
    // Fotoğrafsız eklenen soruda foto alanı hiç yoktur
    if (foto !== undefined && !(foto instanceof Blob)) throw bozuk();
    sorular.push(hatayiGuncelle({ ...s, foto }));
  }
  // Programı ya da günlük sorusu olmayan eski yedekte cihazdaki kalır; onun biten işleri de (kimliği p- ya da g- ile başlar) kalsın
  const eskiBiten = (await ayarGetir('gorevler')) ?? {};
  const kalanSeri = gorevler && !varMi(veri.seri) ? seriDondur(await seri(), eskiBiten) : [];
  const kalan = Object.entries(eskiBiten)
    .filter(([id]) => (!varMi(veri.program) && id.startsWith('p-')) || (!varMi(veri.gunlukSoru) && id.startsWith('g-')));
  const tx = await islem(['denemeler', 'sorular', 'ayarlar'], 'readwrite');
  const sonuc = bitince(tx);
  try {
    const dDepo = tx.objectStore('denemeler');
    const sDepo = tx.objectStore('sorular');
    dDepo.clear();
    sDepo.clear();
    veri.denemeler.forEach((d) => dDepo.put(d));
    sorular.forEach((s) => sDepo.put(s));
    if (gorevler) tx.objectStore('ayarlar').put({ ...Object.fromEntries(kalan), ...gorevler }, 'gorevler');
    if (konuTekrarlari) tx.objectStore('ayarlar').put(konuTekrarlari, 'konuTekrarlari');
    if (takvim) tx.objectStore('ayarlar').put(takvim, 'denemeTakvimi');
    if (varMi(veri.program)) tx.objectStore('ayarlar').put(veri.program, 'program');
    if (varMi(veri.hedefNetler)) tx.objectStore('ayarlar').put(veri.hedefNetler, 'hedefNetler');
    if (varMi(veri.gunlukSoru)) tx.objectStore('ayarlar').put(veri.gunlukSoru, 'gunlukSoru');
    if (varMi(veri.odak)) tx.objectStore('ayarlar').put(veri.odak, 'odak');
    if (varMi(veri.seri) || kalanSeri.length) tx.objectStore('ayarlar').put(varMi(veri.seri) ? veri.seri : kalanSeri, 'seri');
    if (veri.kocPlani === true) tx.objectStore('ayarlar').put(true, 'planBekliyor');
    else tx.objectStore('ayarlar').delete('planBekliyor');
  } catch (e) {
    // Bir kayıt yazılamazsa işlem geri alınır: silme (clear) de iptal olur, eski veriler kalır.
    tx.abort();
    await sonuc.catch(() => {});
    throw new Error('Yedek yüklenemedi; cihazdaki verilere dokunulmadı. (' + e.message + ')');
  }
  await sonuc;
  degisti();
}

// Hesaptan gelen kaydı cihazdakiyle birleştirir. sec(yerel): kalacak kayıtlar, alan başına Map (id → kayıt); beklemeden döner.
// Okuma ve yazma tek işlemde: o sırada kaydedilen bir şey ezilmez, hata olursa hiçbir şey değişmez.
export async function birlestirerekYaz(sec) {
  const tx = await islem(['denemeler', 'sorular', 'ayarlar'], 'readwrite');
  const sonuc = bitince(tx);
  const ayarlar = tx.objectStore('ayarlar');
  const istekler = {
    denemeler: tx.objectStore('denemeler').getAll(), sorular: tx.objectStore('sorular').getAll(),
    gorevler: ayarlar.get('gorevler'), konuTekrarlari: ayarlar.get('konuTekrarlari'), denemeTakvimi: ayarlar.get('denemeTakvimi'),
    hedefNetler: ayarlar.get('hedefNetler'), gunlukSoru: ayarlar.get('gunlukSoru'), odak: ayarlar.get('odak'), seri: ayarlar.get('seri'), program: ayarlar.get('program'),
  };
  let hata;
  istekler.program.onsuccess = () => { // istekler sırayla biter, bu sonuncusu
    try {
      const yerel = Object.fromEntries(Object.entries(istekler).map(([ad, i]) => [ad, i.result]));
      const yeni = sec(yerel);
      for (const ad of ['denemeler', 'sorular']) {
        const d = tx.objectStore(ad);
        const eski = new Map(yerel[ad].map((x) => [x.id, x]));
        for (const id of eski.keys()) if (!yeni[ad].has(id)) d.delete(id);
        for (const [id, x] of yeni[ad]) if (eski.get(id) !== x) d.put(x);
      }
      ayarlar.put(Object.fromEntries(yeni.gorevler), 'gorevler');
      ayarlar.put([...yeni.konuTekrarlari.values()], 'konuTekrarlari');
      ayarlar.put([...yeni.denemeTakvimi.values()], 'denemeTakvimi');
      ayarlar.put([...yeni.hedefNetler.values()], 'hedefNetler');
      ayarlar.put([...yeni.gunlukSoru.values()], 'gunlukSoru');
      ayarlar.put([...yeni.odak.values()], 'odak');
      ayarlar.put([...yeni.seri.values()], 'seri');
      ayarlar.put([...yeni.program.values()], 'program');
    } catch (e) {
      hata = e;
      tx.abort();
    }
  };
  await sonuc.catch((e) => { throw hata ?? e; });
  degisti();
}
