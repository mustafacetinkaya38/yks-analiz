// Cihazdaki veritabanı (IndexedDB). Sunucu yok; her şey bu tarayıcıda saklanır.
//  denemeler: { id, tarih, tur, ad, bolumler: [{ ad, soru, d, y, b }], olusturma }
//  sorular:   { id, denemeId, foto: Blob, durum: 'yanlis' | 'bos', olusturma }
//             (AI analizi ve hata türü sonraki adımlarda eklenecek)
//  ayarlar:   anahtar → değer (Gemini anahtarı, model)

const DB_ADI = 'yks-analiz';
const DB_SURUMU = 1;
const YEDEK_SURUMU = 1;

let dbSozu;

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
  return bekle((await depo(ad, 'readwrite')).put(kayit));
}

// Denemeyi ve ona bağlı soruları birlikte siler.
export async function denemeSil(id) {
  const db = await ac();
  const tx = db.transaction(['denemeler', 'sorular'], 'readwrite');
  tx.objectStore('denemeler').delete(id);
  const sorular = tx.objectStore('sorular');
  const istek = sorular.index('denemeId').getAllKeys(id);
  istek.onsuccess = () => istek.result.forEach((k) => sorular.delete(k));
  return bitince(tx);
}

// Bir denemenin soruları, eklenme sırasıyla
export async function denemeninSorulari(denemeId) {
  const depoS = await depo('sorular');
  const sorular = await bekle(depoS.index('denemeId').getAll(denemeId));
  return sorular.sort((a, b) => a.olusturma - b.olusturma);
}

export async function soruSil(id) {
  return bekle((await depo('sorular', 'readwrite')).delete(id));
}

export async function ayarGetir(anahtar) {
  return bekle((await depo('ayarlar')).get(anahtar));
}

export async function ayarKaydet(anahtar, deger) {
  return bekle((await depo('ayarlar', 'readwrite')).put(deger, anahtar));
}

// ---- Yedek ----
// Fotoğraflar yedek dosyasında metin (data URL) olarak durur.
// Gemini anahtarı yedeğe yazılmaz: dosya paylaşılırsa anahtar sızmasın.

function blobMetne(blob) {
  return new Promise((coz, reddet) => {
    const r = new FileReader();
    r.onload = () => coz(r.result);
    r.onerror = () => reddet(r.error);
    r.readAsDataURL(blob);
  });
}

export async function yedekOlustur() {
  const denemeler = await hepsi('denemeler');
  const sorular = await Promise.all(
    (await hepsi('sorular')).map(async (s) =>
      s.foto instanceof Blob ? { ...s, foto: await blobMetne(s.foto) } : s
    )
  );
  return {
    uygulama: 'yks-analiz',
    yedekSurumu: YEDEK_SURUMU,
    tarih: new Date().toISOString(),
    denemeler,
    sorular,
  };
}

// Mevcut denemelerin ve soruların yerine yedektekileri koyar.
export async function yedektenYukle(veri) {
  if (veri?.uygulama !== 'yks-analiz' || !Array.isArray(veri.denemeler)) {
    throw new Error('Bu dosya bu uygulamanın yedeği değil.');
  }
  for (const d of veri.denemeler) {
    if (!d.id || !d.tarih || !d.tur || !Array.isArray(d.bolumler)) {
      throw new Error('Yedek dosyası bozuk görünüyor.');
    }
  }
  // Fotoğrafları işlem başlamadan çevir; IndexedDB işlemi beklerken kapanır.
  const sorular = await Promise.all(
    (veri.sorular || []).map(async (s) =>
      typeof s.foto === 'string' && s.foto.startsWith('data:')
        ? { ...s, foto: await (await fetch(s.foto)).blob() }
        : s
    )
  );
  const db = await ac();
  const tx = db.transaction(['denemeler', 'sorular'], 'readwrite');
  const dDepo = tx.objectStore('denemeler');
  const sDepo = tx.objectStore('sorular');
  dDepo.clear();
  sDepo.clear();
  veri.denemeler.forEach((d) => dDepo.put(d));
  sorular.forEach((s) => sDepo.put(s));
  return bitince(tx);
}
