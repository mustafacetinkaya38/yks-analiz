// Gemini ile soru analizi. İstek doğrudan telefondan Google'a gider; arada sunucu yok.
import { dersler, dersBul, konununDersi } from './konular.js';
import { SINAVLAR } from './sinavlar.js';
import { renkOlcer } from './foto.js';

const TEMEL = 'https://generativelanguage.googleapis.com/v1beta';
export const VARSAYILAN_MODEL = 'gemini-flash-latest';

// Kullanıcıya olduğu gibi gösterilebilen hata
export class AiHatasi extends Error {
  constructor(mesaj, { durdur = false } = {}) {
    super(mesaj);
    this.durdur = durdur; // true: diğer sorulara geçmenin anlamı yok (anahtar, kota, model)
  }
}

function hataMesaji(kod, veri) {
  const m = veri?.error?.message ?? '';
  if ((kod === 400 && /api key/i.test(m)) || kod === 401 || kod === 403) {
    return new AiHatasi("API anahtarı geçersiz ya da yetkisiz. Ayarlar'dan kontrol et.", { durdur: true });
  }
  if (kod === 404) {
    return new AiHatasi("Seçili model artık yok. Ayarlar'da Model listesinden \"Önerilen\"i ya da başka bir Flash modelini seç.", { durdur: true });
  }
  if (kod === 429) {
    const hata = new AiHatasi('Gemini kotası doldu. Biraz bekleyip tekrar dene.', { durdur: true });
    // Dakikalık sınırda Google kaç saniye beklenmesi gerektiğini söyler ("23s"); günlük sınırda beklemek işe yaramaz
    const detaylar = veri?.error?.details ?? [];
    const gunluk = detaylar.some((d) => (d.violations ?? []).some((v) => /PerDay/i.test(v.quotaId ?? '')));
    const gecikme = detaylar.find((d) => d.retryDelay)?.retryDelay;
    const saniye = gecikme ? Math.ceil(parseFloat(gecikme)) : NaN;
    if (!gunluk) hata.bekle = Number.isFinite(saniye) ? saniye : 30;
    if (gunluk) hata.message = 'Gemini günlük kotası doldu. Yarın tekrar dene ya da Ayarlar\'dan başka bir Flash modeli seç.';
    return hata;
  }
  if (kod >= 500) {
    return new AiHatasi('Gemini şu an yanıt vermiyor. Biraz sonra tekrar dene.', { durdur: true });
  }
  return new AiHatasi(`Gemini hatası (${kod}): ${m}`);
}

const ZAMAN_ASIMI = 60000; // zayıf bağlantıda istek sonsuza dek beklemesin

async function istekAt(yol, anahtar, govde) {
  let yanit;
  const iptal = new AbortController();
  const zamanlayici = setTimeout(() => iptal.abort(), ZAMAN_ASIMI);
  try {
    yanit = await fetch(`${TEMEL}/${yol}`, {
      method: govde ? 'POST' : 'GET',
      headers: {
        'x-goog-api-key': anahtar,
        ...(govde ? { 'Content-Type': 'application/json' } : {}),
      },
      body: govde ? JSON.stringify(govde) : undefined,
      signal: iptal.signal,
    });
  } catch {
    clearTimeout(zamanlayici);
    throw new AiHatasi(
      iptal.signal.aborted ? 'Gemini 1 dakikada yanıt vermedi. İnternet bağlantını kontrol edip tekrar dene.' : 'İnternete bağlanılamadı.',
      { durdur: true }
    );
  }
  clearTimeout(zamanlayici);
  const veri = await yanit.json().catch(() => ({}));
  if (!yanit.ok) throw hataMesaji(yanit.status, veri);
  return veri;
}

function base64(blob) {
  return new Promise((coz, reddet) => {
    const r = new FileReader();
    r.onload = () => coz(String(r.result).split(',')[1]);
    r.onerror = () => reddet(r.error);
    r.readAsDataURL(blob);
  });
}

function istem(tur, durum) {
  const liste = dersler(tur).map((d) => `${d.ad}: ${d.konular.join('; ')}`).join('\n');
  return `Fotoğraftaki soru bir YKS ${SINAVLAR[tur]?.ad ?? tur} denemesinden. Öğrenci bu soruyu ${
    durum === 'bos' ? 'boş bıraktı' : 'yanlış yaptı'
  }. Görevin sorunun dersini ve konusunu belirlemek.

Kurallar:
- "ders" ve "konu" yalnızca aşağıdaki listeden, yazıldığı gibi seçilir. Listede olmayan konu yazma; en yakın olanı seç.
- "konu" sorunun ANA konusudur: sorunun asıl ölçtüğü konu. Seçtiğin dersin satırında olmalı.
- "ilgiliKonular": çözüm için ayrıca bilinmesi gereken en fazla 2 konu (örnek: türev sorusunda denklem çözmek gerekiyorsa "2. Dereceden Denklemler"). Yine listeden seçilir, başka derslerden olabilir, ana konuyu tekrar etme. Yoksa boş liste.
- "altKonu": konunun içindeki daha dar başlık, en fazla 6 kelime (örnek: "Zincir kuralı", "Kesir problemleri").
- "ipucu": bu soruyu çözmenin anahtarı olan fikir ya da bu tür sorularda sık yapılan hata. Türkçe, en fazla 2 kısa cümle.
- "okunabildi": fotoğrafta okunabilir bir soru yoksa false.

Ders ve konu listesi:
${liste}`;
}

function sema(tur) {
  const ds = dersler(tur);
  return {
    type: 'OBJECT',
    properties: {
      okunabildi: { type: 'BOOLEAN' },
      ders: { type: 'STRING', enum: ds.map((d) => d.ad) },
      konu: { type: 'STRING', enum: ds.flatMap((d) => d.konular) },
      ilgiliKonular: { type: 'ARRAY', items: { type: 'STRING', enum: ds.flatMap((d) => d.konular) }, maxItems: 2 },
      altKonu: { type: 'STRING' },
      ipucu: { type: 'STRING' },
    },
    required: ['okunabildi', 'ders', 'konu', 'ilgiliKonular', 'altKonu', 'ipucu'],
    propertyOrdering: ['okunabildi', 'ders', 'konu', 'ilgiliKonular', 'altKonu', 'ipucu'],
  };
}

// AI'ın cevabını listeyle karşılaştırır: konu listede yoksa boş bırakır,
// ders konuyla uyuşmuyorsa konunun dersini alır.
export function cevabiDuzelt(tur, c) {
  let ders = dersBul(tur, c.ders);
  if (!ders?.konular.includes(c.konu)) ders = konununDersi(tur, c.konu) ?? ders;
  const konu = ders?.konular.includes(c.konu) ? c.konu : '';
  return {
    ders: ders?.ad ?? '',
    konu,
    ilgiliKonular: ilgiliKonulariDuzelt(tur, c.ilgiliKonular, konu),
    altKonu: String(c.altKonu ?? '').trim().slice(0, 80),
    ipucu: String(c.ipucu ?? '').trim().slice(0, 400),
  };
}

// İlgili konular: listede olanlar, ana konu hariç, tekrarsız, en fazla 2
export const ILGILI_SINIRI = 2;
export function ilgiliKonulariDuzelt(tur, liste, anaKonu) {
  if (!Array.isArray(liste)) return [];
  return [...new Set(liste)]
    .filter((k) => k !== anaKonu && konununDersi(tur, k))
    .slice(0, ILGILI_SINIRI);
}

// Fotoğrafın gerçek türü ilk baytlarından anlaşılır (galeri bazen türü boş verir)
async function resimTuru(blob) {
  const b = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP') return 'image/webp';
  if (String.fromCharCode(...b.slice(4, 8)) === 'ftyp') return 'image/heic';
  return blob.type || 'image/jpeg';
}

const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
const KOTA_TEKRAR = 2; // dakikalık kota sınırında en çok kaç kez bekleyip yeniden denensin

// generateContent isteği; dakikalık kota dolarsa bekleyip yeniden dener. Cevabı JSON olarak döndürür.
async function jsonUret(modelAdi, anahtar, govde, durumBildir) {
  let veri;
  for (let deneme = 0; ; deneme++) {
    try {
      veri = await istekAt(`models/${encodeURIComponent(modelAdi)}:generateContent`, anahtar, govde);
      break;
    } catch (e) {
      if (!e.bekle || deneme >= KOTA_TEKRAR || e.bekle > 90) throw e;
      for (let kalan = e.bekle; kalan > 0; kalan--) {
        durumBildir(`Gemini'nin dakikalık sınırı doldu; ${kalan} sn bekleyip devam edeceğim…`);
        await bekle(1000);
      }
    }
  }
  const aday = veri.candidates?.[0];
  const metin = (aday?.content?.parts ?? []).map((p) => p.text ?? '').join('');
  if (!metin) {
    throw new AiHatasi(
      veri.promptFeedback?.blockReason || aday?.finishReason === 'SAFETY'
        ? 'Gemini bu fotoğrafı analiz etmedi.'
        : 'Gemini boş yanıt verdi. Tekrar dene.'
    );
  }
  try {
    return JSON.parse(metin);
  } catch {
    throw new AiHatasi('Gemini yanıtı okunamadı. Tekrar dene.');
  }
}

// ---- Sayfadaki soruları ayırma ----
// Gemini her soru için [üst, sol, alt, sağ] kutusu (0–1000) ve görünüyorsa soru numarasını verir.
const AYIRMA_ISTEMI = `Bu fotoğraf bir YKS deneme kitapçığından bir sayfa (ya da tek bir soru).
Sayfadaki her soruyu ayrı ayrı bul. Soruyu ÇÖZME.
Her soru için şu kutuyu ver: [üst, sol, alt, sağ], görüntü boyutuna göre 0–1000 arası tam sayılar.
Kutu sorunun tamamını kapsasın: soru numarası, soru metni, şekil/tablo/grafik ve A–E şıklarının hepsi.
Birden çok soru ortak bir metne, şekle ya da tabloya bağlıysa (örn. "1. ve 2. soruları aşağıdaki metne göre cevaplayınız"),
o ortak bölümü her sorunun kutusuna dahil et; kutular üst üste binebilir.
Sayfa iki sütunluysa sütunlara dikkat et; kutu başka sütundaki soruyu içine almasın.
Soru numarası görünüyorsa "numara" alanına yalnızca rakamı yaz, görünmüyorsa boş bırak.
Kenarda yarısı kesik kalmış soruları da ekle. Fotoğrafta hiç soru yoksa boş liste ver.

Ayrıca kontrol kalemi izlerini bul. Sayfada iki tür el izi olabilir:
- Öğrencinin kendi izleri: sınav sırasında KURŞUN KALEMLE yapılır (gri, siyahımsı, mat, grafit). Cevabını bir
  şıkkı daire içine alarak, şıkka çarpı, tik ya da çizgi atarak işaretler. İşlemler, karalamalar, öncüllere atılan
  çarpılar ve şekil üstüne çizimler de kurşun kalemledir. Bunlar ne kadar koyu olursa olsun kontrol kalemi DEĞİLDİR.
- Kontrol kalemi: sınavdan sonra cevap anahtarına bakarken kullanılan RENKLİ kalem. Genelde mor fosforlu ya da
  kırmızı tükenmezdir; pembe, turuncu, yeşil, mavi ya da başka renk de olabilir. Fosforlu kalem izi geniş, yarı
  saydam bir renk şerididir; şıkkın ya da yazının üstünü boyar.
  Kitapçığın kendi baskısı (renkli başlık, şerit, logo, renkli şekil, tablo, para resmi) kontrol kalemi DEĞİLDİR.
"kontrolIzleri" listesine kontrol kalemiyle yapılmış her ayrı izi ekle: "kutu" o izin kendisini sıkıca saran
[üst, sol, alt, sağ] (0–1000), "renk" de rengi (örn. "mor", "kırmızı"). İzin hangi soruya ait olduğunu sen
yazma; bunu kutuların yerinden hesaplayacağız. Renkli iz yoksa boş liste ver. Emin değilsen ekleme.
Her soru için şıklara TEK TEK bak (A, B, C, D, E) ve iki alanı doldur:
- "kontrolSik": Kontrol kalemiyle (renkli: mor fosforlu, kırmızı…) işaretlenmiş şıkkın harfi; yoksa "yok".
- "kursunSik": KURŞUN KALEMLE işaretlenmiş şıkkın harfi; yoksa "yok". Şık daire içine alınmış, harfine ya da
  üstüne çarpı, tik, çizgi atılmışsa işaretlidir. Renkli kalemle işaretlenmiş şık burada SAYILMAZ; işlemler,
  karalamalar ve öncüllere (I, II, III) atılan çarpılar da şık işaretlemek değildir.`;

const KUTU = { type: 'ARRAY', items: { type: 'INTEGER' } };
const SIKLAR = ['yok', 'A', 'B', 'C', 'D', 'E'];
const AYIRMA_SEMASI = {
  type: 'OBJECT',
  properties: {
    sorular: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          numara: { type: 'STRING' },
          kutu: KUTU,
          kontrolSik: { type: 'STRING', enum: SIKLAR },
          kursunSik: { type: 'STRING', enum: SIKLAR },
        },
        required: ['numara', 'kutu', 'kontrolSik', 'kursunSik'],
        propertyOrdering: ['numara', 'kutu', 'kontrolSik', 'kursunSik'],
      },
    },
    kontrolIzleri: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: { renk: { type: 'STRING' }, kutu: KUTU },
        required: ['renk', 'kutu'],
        propertyOrdering: ['renk', 'kutu'],
      },
    },
  },
  required: ['sorular', 'kontrolIzleri'],
  propertyOrdering: ['sorular', 'kontrolIzleri'],
};

// [üst, sol, alt, sağ] kutusunu 0–1000 aralığına oturtur; bozuksa null
function kutuOku(ham, enAz) {
  const k = Array.isArray(ham) ? ham.slice(0, 4).map(Number) : [];
  if (k.length !== 4 || k.some((v) => !Number.isFinite(v))) return null;
  const kutu = k.map((v) => Math.min(1000, Math.max(0, Math.round(v))));
  if (kutu[2] - kutu[0] < enAz || kutu[3] - kutu[1] < enAz) return null;
  return kutu;
}

// Geçerli kutuları süzer, sıralar: numara varsa numaraya göre, yoksa sütun sütun yukarıdan aşağı.
export function kutulariDuzelt(liste) {
  const temiz = (Array.isArray(liste) ? liste : [])
    .map((s) => {
      // Çok küçük ya da ters kutular atılır
      const kutu = kutuOku(s?.kutu, 30);
      if (!kutu) return null;
      const numara = String(s.numara ?? '').replace(/\D/g, '').slice(0, 3);
      const sik = (v) => (SIKLAR.includes(v) && v !== 'yok' ? v : '');
      const kursun = sik(s.kursunSik);
      // Kurşunla işaretli şık kontrol kalemiyle işaretli şıkla aynıysa AI ikisini karıştırmıştır: cevap yok sayılır
      const kontrolSik = sik(s.kontrolSik);
      return { numara, kutu, kontrolSik, kursunCevap: !!kursun && kursun !== kontrolSik };
    })
    .filter(Boolean);
  const hepsiNumarali = temiz.length && temiz.every((s) => s.numara);
  return temiz.sort((a, b) => hepsiNumarali
    ? Number(a.numara) - Number(b.numara)
    : (Math.round(a.kutu[1] / 250) - Math.round(b.kutu[1] / 250)) || a.kutu[0] - b.kutu[0]);
}

export function kontrolIzleriniOku(liste) {
  return (Array.isArray(liste) ? liste : [])
    .map((iz) => ({ kutu: kutuOku(iz?.kutu, 1), renk: String(iz?.renk ?? '') }))
    .filter((iz) => iz.kutu);
}

// Her kontrol kalemi izini konumuna göre bir soruya bağlar: izin ortası hangi sorunun kutusundaysa
// (birden çoksa en küçüğü), hiçbirinde değilse en yakın kutu (çok uzak değilse).
// İz alan soru seçili gelir: kurşunla şık işaretliyse yanlış, değilse boş.
const YAKINLIK = 40;
export function izleriDagit(sorular, izler) {
  const isaretli = new Set();
  const alan = ([u, s, a, g]) => (a - u) * (g - s);
  for (const { kutu } of izler) {
    const y = (kutu[0] + kutu[2]) / 2;
    const x = (kutu[1] + kutu[3]) / 2;
    let enIyi = -1;
    let enIyiPuan = Infinity;
    sorular.forEach((s, i) => {
      const [u, sl, a, g] = s.kutu;
      const uzaklik = Math.hypot(Math.max(u - y, 0, y - a), Math.max(sl - x, 0, x - g));
      // İçindeyse uzaklık 0; içindekiler arasında küçük kutu öne geçer
      const puan = uzaklik === 0 ? alan(s.kutu) / 1e7 : uzaklik + 1;
      if (uzaklik <= YAKINLIK && puan < enIyiPuan) { enIyi = i; enIyiPuan = puan; }
    });
    if (enIyi >= 0) isaretli.add(enIyi);
  }
  return sorular.map((s, i) => ({
    numara: s.numara,
    kutu: s.kutu,
    isaret: !isaretli.has(i) ? '' : s.kursunCevap ? 'yanlis' : 'bos',
  }));
}

export async function sayfayiAyir(sayfa, { anahtar, model }, durumBildir = () => {}) {
  if (!anahtar) {
    throw new AiHatasi("Önce Ayarlar'a Gemini API anahtarını gir.", { durdur: true });
  }
  const modelAdi = (model || VARSAYILAN_MODEL).replace(/^models\//, '');
  const cevap = await jsonUret(modelAdi, anahtar, {
    contents: [{
      role: 'user',
      parts: [
        { inlineData: { mimeType: await resimTuru(sayfa), data: await base64(sayfa) } },
        { text: AYIRMA_ISTEMI },
      ],
    }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: AYIRMA_SEMASI, temperature: 0 },
  }, durumBildir);
  const sorular = kutulariDuzelt(cevap.sorular);
  // Kurşun kalem izini renkli sanmasın: izin yerinde gerçekten renkli mürekkep var mı, fotoğraftan bakılır
  const olc = await renkOlcer(sayfa);
  return isaretleriBelirle(sorular, kontrolIzleriniOku(cevap.kontrolIzleri), olc);
}

// AI'ın kutusu biraz kaymış olabilir: iz kutusu bu kadar genişletilip bakılır (0–1000 ölçeğinde)
const IZ_PAYI = 25;
// Sorunun kutusunda en az bu kadar renkli piksel (1000 piksellik ölçüm ölçeğinde) varsa renkli mürekkep var sayılır
const SORUDA_EN_AZ = 150;

// olc: renkOlcer'in döndürdüğü fonksiyon (ya da ölçülemediyse null: o zaman AI'a güvenilir)
export function isaretleriBelirle(sorular, izler, olc) {
  // 1) Kurşun kalem izini renkli sanmasın: izin yerinde gerçekten renkli mürekkep var mı
  const gercek = olc
    ? izler.filter(({ kutu }) => {
      const { renkli, alan } = olc(kutu, IZ_PAYI);
      return renkli >= Math.max(6, alan * 0.015);
    })
    : izler;
  // 2) İz konumuna göre soruya bağlanır
  const sonuc = izleriDagit(sorular, gercek);
  // 3) Yedek: AI soruda kontrol kalemiyle işaretli şık gördüğünü söylüyor ama izin yerini tutturamamış olabilir.
  //    Sorunun kendisinde renkli mürekkep varsa seçilir.
  sorular.forEach((s, i) => {
    if (sonuc[i].isaret || !s.kontrolSik) return;
    if (!olc || olc(s.kutu).renkli >= SORUDA_EN_AZ) sonuc[i].isaret = s.kursunCevap ? 'yanlis' : 'bos';
  });
  return sonuc;
}

// durumBildir: bekleme sırasında ekrana yazılacak metni alır (isteğe bağlı)
export async function soruyuAnalizEt(soru, tur, { anahtar, model }, durumBildir = () => {}) {
  if (!anahtar) {
    throw new AiHatasi("Önce Ayarlar'a Gemini API anahtarını gir.", { durdur: true });
  }
  const modelAdi = (model || VARSAYILAN_MODEL).replace(/^models\//, '');
  const govde = {
    contents: [{
      role: 'user',
      parts: [
        { inlineData: { mimeType: await resimTuru(soru.foto), data: await base64(soru.foto) } },
        { text: istem(tur, soru.durum) },
      ],
    }],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: sema(tur),
      temperature: 0.2,
    },
  };
  const cevap = await jsonUret(modelAdi, anahtar, govde, durumBildir);
  if (cevap.okunabildi === false) {
    throw new AiHatasi('Fotoğrafta okunabilir bir soru bulunamadı. Daha net bir fotoğraf dene.');
  }
  return { ...cevabiDuzelt(tur, cevap), model: modelAdi };
}

// Anahtarla kullanılabilen, fotoğraftan metin üretebilen Gemini modelleri; Flash'lar önce.
// Ses, görsel üretme, canlı sohbet gibi işimize yaramayan modeller elenir.
const ISE_YARAMAZ = /tts|image|live|audio|embed|robotics|computer-use|veo|imagen|native/i;
export async function modelleriGetir(anahtar) {
  if (!anahtar) throw new AiHatasi('Önce API anahtarını yaz.');
  const veri = await istekAt('models?pageSize=1000', anahtar);
  return (veri.models ?? [])
    .filter((m) => m.supportedGenerationMethods?.includes('generateContent')
      && /gemini/i.test(m.name) && !ISE_YARAMAZ.test(m.name))
    .map((m) => ({ ad: m.name.replace(/^models\//, ''), baslik: m.displayName || m.name }))
    .sort((a, b) => Number(/flash/i.test(b.ad)) - Number(/flash/i.test(a.ad)));
}
