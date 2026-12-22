// Cihazdaki veritabanı (IndexedDB). Sunucu yok; her şey bu tarayıcıda saklanır.
//  denemeler: { id, tarih, tur, ad, bolumler: [{ ad, soru, d, y, b, sureYetmedi? }], olusturma,
//               dikkat, sure (kaç soru; girilmediyse null), sureCozemedi?, eklemeBitti?, sureGecildi? }
//  sorular:   { id, denemeId, foto: Blob, durum: 'yanlis' | 'bos', hataTuru, ders, konu, tekrar?, olusturma }
//             Deneme dışı test soruları: denemeId 'test', sınav türü sorunun kendi 'tur' alanında
//  ayarlar:   anahtar → değer (Gemini anahtarı, model, bulut bağlantısı; gorevler: biten işler,
//             konuTekrarlari: kullanıcının yazdığı konu tekrarı işleri, denemeTakvimi: gelecek denemeler)

const DB_ADI = 'yks-analiz';
const DB_SURUMU = 1;
const YEDEK_SURUMU = 1;

let dbSozu;

// Deneme ya da soru değişince çağrılır (otomatik kayıt bunu dinler)
let degisti = () => {};
export function degisince(fn) {
  degisti = fn;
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
      istek.onsuccess = () => coz(istek.result);
      istek.onerror = () => reddet(istek.error);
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
    tx.oncomplete = () => coz();
    tx.onerror = () => reddet(tx.error);
    tx.onabort = () => reddet(tx.error);
  });
}

async function depo(ad, mod = 'readonly') {
  const db = await ac();
  return db.transaction(ad, mod).objectStore(ad);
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
  const tx = (await ac()).transaction(ad, 'readwrite');
  tx.objectStore(ad).put(kayit);
  await bitince(tx); // telefonda yer dolduysa hata burada çıkar; "kaydedildi" denmez
  degisti();
}

// Kaydın yalnızca verilen alanlarını yazar. Okuma ve yazma tek işlemde: art arda iki kayıt birbirini ezmez.
// Kayıt silinmişse geri getirilmez, undefined döner.
export async function alanlariKaydet(ad, id, alanlar) {
  const tx = (await ac()).transaction(ad, 'readwrite');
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
  const db = await ac();
  const tx = db.transaction(['denemeler', 'sorular'], 'readwrite');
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
  await bekle((await depo('sorular', 'readwrite')).delete(id));
  degisti();
}

export async function ayarGetir(anahtar) {
  return bekle((await depo('ayarlar')).get(anahtar));
}

export async function ayarKaydet(anahtar, deger) {
  return bekle((await depo('ayarlar', 'readwrite')).put(deger, anahtar));
}

// Koçun planındaki görevlerden bitenler: { görevId: { bitti, dogru?, yanlis? } }. kayit null ise geri alınır.
export async function gorevKaydet(id, kayit) {
  const { [id]: _, ...kalan } = (await ayarGetir('gorevler')) ?? {};
  await ayarKaydet('gorevler', kayit ? { ...kalan, [id]: kayit } : kalan);
  degisti();
}

// Kullanıcının "Tekrar ekle" dediği konular: [{ id, tur: 'tekrar', ders, konu, ad, eklendi }].
// Bugün'de iş olarak görünür; bitince 'gorevler'e yazılır, plandaki işler gibi.
export async function kendiTekrarlari() {
  return (await ayarGetir('konuTekrarlari')) ?? [];
}

export async function konuTekrariEkle(ders, konu) {
  const liste = await kendiTekrarlari();
  await ayarKaydet('konuTekrarlari', [...liste,
    { id: `konu-${yeniId()}`, tur: 'tekrar', ders, konu, ad: `Konu tekrarı: ${konu}`, eklendi: new Date().toISOString() }]);
  degisti();
}

export async function konuTekrariSil(id) {
  await ayarKaydet('konuTekrarlari', (await kendiTekrarlari()).filter((g) => g.id !== id));
  degisti();
}

// Gelecek denemeler: [{ id, tarih, tur, ad }]. Sonucu girilince ya da kullanıcı kaldırınca listeden çıkar.
export async function denemeTakvimi() {
  return (await ayarGetir('denemeTakvimi')) ?? [];
}

// Okuma ve yazma tek işlemde: art arda iki değişiklik birbirini ezmez
async function takvimDegistir(degistir) {
  const tx = (await ac()).transaction('ayarlar', 'readwrite');
  const d = tx.objectStore('ayarlar');
  const istek = d.get('denemeTakvimi');
  istek.onsuccess = () => d.put(degistir(istek.result ?? []), 'denemeTakvimi');
  await bitince(tx);
  degisti();
}

export const takvimeEkle = ({ tarih, tur, ad }) => takvimDegistir((l) => [...l, { id: yeniId(), tarih, tur, ad }]);
export const takvimdenSil = (id) => takvimDegistir((l) => l.filter((x) => x.id !== id));

// v1.41'de "İşlem hatası", v1.51'de "Bir detayı kaçırdım" kaldırıldı; ikisi de "Dikkat" ile birleşti. Eski kayıtlar çevrilir.
const DIKKAT_OLANLAR = ['islem', 'detay'];
const hatayiGuncelle = (s) => (DIKKAT_OLANLAR.includes(s.hataTuru) ? { ...s, hataTuru: 'dikkat' } : s);

export async function eskiHatalariCevir() {
  for (const s of await hepsi('sorular')) {
    if (DIKKAT_OLANLAR.includes(s.hataTuru)) await kaydet('sorular', hatayiGuncelle(s));
  }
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
// büyük yedeklerde telefonun belleği daha az zorlanır. { blob, denemeSayisi, soruSayisi }
export async function yedekDosyasi() {
  const denemeler = await hepsi('denemeler');
  const sorular = await hepsi('sorular');
  const parcalar = [
    `{"uygulama":"yks-analiz","yedekSurumu":${YEDEK_SURUMU},"tarih":${JSON.stringify(new Date().toISOString())},`,
    `"denemeler":${JSON.stringify(denemeler)},"gorevler":${JSON.stringify((await ayarGetir('gorevler')) ?? {})},`,
    `"konuTekrarlari":${JSON.stringify(await kendiTekrarlari())},"denemeTakvimi":${JSON.stringify(await denemeTakvimi())},"sorular":[`,
  ];
  for (let i = 0; i < sorular.length; i++) {
    const s = sorular[i];
    const kayit = s.foto instanceof Blob ? { ...s, foto: await blobMetne(s.foto) } : s;
    parcalar.push((i ? ',' : '') + JSON.stringify(kayit));
  }
  parcalar.push(']}');
  return {
    blob: new Blob(parcalar, { type: 'application/json' }),
    denemeSayisi: denemeler.length,
    soruSayisi: sorular.length,
  };
}

// Mevcut denemelerin ve soruların yerine yedektekileri koyar.
export async function yedektenYukle(veri) {
  if (veri?.uygulama !== 'yks-analiz' || !Array.isArray(veri.denemeler)) {
    throw new Error('Bu dosya bu uygulamanın yedeği değil.');
  }
  const bozuk = () => new Error('Yedek dosyası bozuk görünüyor. Cihazdaki verilere dokunulmadı.');
  const sayiMi = (x) => Number.isInteger(x) && x >= 0;
  for (const d of veri.denemeler) {
    if (!d || typeof d.id !== 'string' || !d.id || !d.tarih || !d.tur || !Array.isArray(d.bolumler)) throw bozuk();
    // Sayı beklenen alanlar ekrana olduğu gibi yazılır; başkasının hazırladığı dosyadan kod girmesin
    if (!d.bolumler.every((b) => b && [b.d, b.y, b.b].every(sayiMi) && (b.soru == null || sayiMi(b.soru)))) throw bozuk();
    if (![d.siralama, d.katilimci, d.dikkat, d.sure, d.sureCozemedi].every((x) => x == null || sayiMi(x))) throw bozuk();
  }
  if (veri.sorular !== undefined && !Array.isArray(veri.sorular)) throw bozuk();
  // v1.50'den eski yedekte ilk ikisi, v1.60'tan eskisinde takvim yoktur; o zaman cihazdakiler kalır
  const { gorevler, konuTekrarlari, denemeTakvimi: takvim } = veri;
  const tarihMi = (x) => typeof x === 'string' && !Number.isNaN(Date.parse(x));
  if (gorevler !== undefined && !(gorevler && typeof gorevler === 'object' && !Array.isArray(gorevler)
    && Object.values(gorevler).every((g) => tarihMi(g?.bitti)))) throw bozuk();
  if (konuTekrarlari !== undefined && !(Array.isArray(konuTekrarlari) && konuTekrarlari.every((g) =>
    g && [g.id, g.ders, g.konu, g.ad].every((x) => typeof x === 'string') && tarihMi(g.eklendi)))) throw bozuk();
  if (takvim !== undefined && !(Array.isArray(takvim) && takvim.every((x) => x && x.id
    && [x.id, x.tur, x.ad].every((y) => typeof y === 'string') && /^\d{4}-\d\d-\d\d$/.test(x.tarih) && tarihMi(x.tarih)))) throw bozuk();
  // Her şey işlem başlamadan hazırlanır ve denetlenir; IndexedDB işlemi beklerken kapanır.
  const sorular = [];
  for (const s of veri.sorular || []) {
    if (!s || typeof s.id !== 'string' || !s.id || typeof s.denemeId !== 'string') throw bozuk();
    if (s.tekrar?.sayi != null && !sayiMi(s.tekrar.sayi)) throw bozuk();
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
  const db = await ac();
  const tx = db.transaction(['denemeler', 'sorular', 'ayarlar'], 'readwrite');
  const sonuc = bitince(tx);
  try {
    const dDepo = tx.objectStore('denemeler');
    const sDepo = tx.objectStore('sorular');
    dDepo.clear();
    sDepo.clear();
    veri.denemeler.forEach((d) => dDepo.put(d));
    sorular.forEach((s) => sDepo.put(s));
    if (gorevler) tx.objectStore('ayarlar').put(gorevler, 'gorevler');
    if (konuTekrarlari) tx.objectStore('ayarlar').put(konuTekrarlari, 'konuTekrarlari');
    if (takvim) tx.objectStore('ayarlar').put(takvim, 'denemeTakvimi');
  } catch (e) {
    // Bir kayıt yazılamazsa işlem geri alınır: silme (clear) de iptal olur, eski veriler kalır.
    tx.abort();
    await sonuc.catch(() => {});
    throw new Error('Yedek yüklenemedi; cihazdaki verilere dokunulmadı. (' + e.message + ')');
  }
  await sonuc;
  degisti();
}
