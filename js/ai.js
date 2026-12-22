// Gemini ile soru analizi. İstek doğrudan telefondan Google'a gider; arada sunucu yok.
import { dersler, dersBul, konununDersi } from './konular.js';
import { SINAVLAR } from './sinavlar.js';
import { egimiDuzelt, kirp, kirpAlani, KIRP_PAYI, renkOlcer, sayfaBosluklari } from './foto.js';
import { isaretleriOlc } from './isaret.js';

const TEMEL = 'https://generativelanguage.googleapis.com/v1beta';
// Ücretsiz kotada Flash günde çok az istek veriyor, Lite çok daha fazla. Bu yüzden işler bölünür:
// soruları ayırma ve konu analizi Lite ile; Yanlış/Boş kararını veren işaret kontrolü (sayfa başına 1 istek) Flash ile.
export const VARSAYILAN_MODEL = 'gemini-flash-lite-latest';
export const ISARET_VARSAYILAN = 'gemini-flash-latest';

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
    hata.gunluk = gunluk;
    if (!gunluk) hata.bekle = Number.isFinite(saniye) ? saniye : 30;
    if (gunluk) hata.message = 'Gemini günlük kotası doldu. Yarın tekrar dene ya da Ayarlar\'dan başka bir Flash modeli seç.';
    return hata;
  }
  if (kod >= 500) {
    const hata = new AiHatasi('Gemini şu an yanıt vermiyor. Biraz sonra tekrar dene.', { durdur: true });
    hata.bekle = 4; // Google'da yoğunluk; çoğu zaman birkaç saniyede geçer
    return hata;
  }
  const hata = new AiHatasi(`Gemini hatası (${kod}): ${m}`);
  hata.kod = kod;
  return hata;
}

const YEDEKLI_SURE = 30000; // öteki model hazırsa bu kadar beklenir
const ZAMAN_ASIMI = 60000; // zayıf bağlantıda istek sonsuza dek beklemesin

// Sayfa yeniden görünür olunca (kamera kapanıp uygulamaya dönülünce) çözülür
function gorunurOlunca() {
  if (!document.hidden) return Promise.resolve();
  return new Promise((coz) => {
    const bak = () => {
      if (document.hidden) return;
      document.removeEventListener('visibilitychange', bak);
      coz();
    };
    document.addEventListener('visibilitychange', bak);
  });
}

// Kamera açılınca telefon tarayıcıyı arka plana alır ve süren istek kopabilir.
// İstek sırasında uygulama arka plandaysa, dönünce istek bir kez daha gönderilir.
async function istekAt(yol, anahtar, govde, sure = ZAMAN_ASIMI) {
  for (let deneme = 0; ; deneme++) {
    let yanit;
    let arkaPlanda = document.hidden;
    const izle = () => { if (document.hidden) arkaPlanda = true; };
    document.addEventListener('visibilitychange', izle);
    const iptal = new AbortController();
    const zamanlayici = setTimeout(() => iptal.abort(), sure);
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
      if ((arkaPlanda || document.hidden) && deneme < 2) {
        await gorunurOlunca();
        continue;
      }
      const hata = new AiHatasi(
        iptal.signal.aborted ? `Gemini ${sure / 1000} saniyede yanıt vermedi. İnternet bağlantını kontrol edip tekrar dene.` : 'İnternete bağlanılamadı.',
        { durdur: true }
      );
      if (iptal.signal.aborted) hata.kod = 504; // yanıt vermeyen sunucu gibi: varsa öteki modele geçilir
      throw hata;
    } finally {
      clearTimeout(zamanlayici);
      document.removeEventListener('visibilitychange', izle);
    }
    const veri = await yanit.json().catch(() => ({}));
    if (!yanit.ok) {
      const hata = hataMesaji(yanit.status, veri);
      hata.kod = yanit.status;
      throw hata;
    }
    return veri;
  }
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

// generateContent isteği; dakikalık kota dolarsa ya da Google o an yanıt vermezse bekleyip yeniden dener. Cevabı JSON olarak döndürür.
// yedekVar: Google yanıt vermezse beklenmez, çağıran hemen öteki modele geçer.
async function jsonUret(modelAdi, anahtar, govde, durumBildir, yedekVar = false) {
  let veri;
  for (let deneme = 0; ; deneme++) {
    try {
      veri = await istekAt(`models/${encodeURIComponent(modelAdi)}:generateContent`, anahtar, govde, yedekVar ? YEDEKLI_SURE : ZAMAN_ASIMI);
      break;
    } catch (e) {
      if (!e.bekle || deneme >= KOTA_TEKRAR || e.bekle > 90 || (yedekVar && e.kod >= 500)) throw e;
      for (let kalan = e.bekle; kalan > 0; kalan--) {
        durumBildir(e.kod === 429 ? `Gemini'nin dakikalık sınırı doldu; ${kalan} sn bekleyip devam edeceğim…`
          : `Gemini yanıt vermedi; ${kalan} sn sonra yeniden deneyeceğim…`);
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

// ---- Sayfadaki soruları ayırma: iki adım ----
// 1) Gemini sayfadaki her soru için [üst, sol, alt, sağ] kutusu (0–1000) ve görünüyorsa soru numarasını verir.
// 2) Sorular kırpılır ve hepsi tek istekte, yakın plan olarak tekrar gönderilir: her soruda kontrol kalemi izi
//    ve işaretli şıklar ayrı ayrı okunur. Telefon izin yerinde gerçekten renkli mürekkep var mı bakar.
const AYIRMA_ISTEMI = `Bu fotoğraf bir YKS deneme kitapçığından bir sayfa (ya da tek bir soru).
Sayfadaki her soruyu ayrı ayrı bul. Soruyu ÇÖZME.
Her soru için şu kutuyu ver: [üst, sol, alt, sağ], görüntü boyutuna göre 0–1000 arası tam sayılar.
Kutu sorunun tamamını kapsasın: soru numarası, soru metni, şekil/tablo/grafik ve A–E şıklarının hepsi.
Kutunun alt kenarı en alttaki şıkların altında olsun. Şıkların çevresinde el yazısı, karalama ya da işaret olsa bile
şıkları kesme; şıkların üstünde biten kutu yanlıştır.
Birden çok soru ortak bir metne, şekle ya da tabloya bağlıysa (örn. "1. ve 2. soruları aşağıdaki metne göre cevaplayınız"),
o ortak bölümü sorunun kutusuna KATMA: her sorunun kutusu kendi numarasından başlar, kendi E şıkkında biter ve başka
sorunun şıklarını içermez. Ortak bölümün kutusunu, ona bağlı soruların hepsinde ayrıca "ortak" alanına yaz (yalnızca
ortak bölüm, içinde soru olmasın). Yalnızca bir soruya ait paragraf ya da şekil ortak değildir, sorunun kutusuna girer.
Ortak bölüm yoksa "ortak" boş liste olsun.
Sayfa iki sütunluysa sütunlara dikkat et; kutu başka sütundaki soruyu içine almasın.
Soru numarası görünüyorsa "numara" alanına yalnızca rakamı yaz, görünmüyorsa boş bırak.
Fotoğraf tek bir sayfayı çekiyor; yanda komşu sayfanın kenarı ya da kıvrımı görünebilir.
"tamGorunuyor": soru numarası, metni ve A–E şıklarının hepsi fotoğrafta görünüyorsa true. Fotoğrafın kenarında
kesik kalmış, yarısı görünmeyen ya da komşu sayfanın kenarından/kıvrımından görünen sorular için false.
Fotoğrafta hiç soru yoksa boş liste ver.`;

const KUTU = { type: 'ARRAY', items: { type: 'INTEGER' } };
const AYIRMA_SEMASI = {
  type: 'OBJECT',
  properties: {
    sorular: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: { numara: { type: 'STRING' }, kutu: KUTU, ortak: KUTU, tamGorunuyor: { type: 'BOOLEAN' } },
        required: ['numara', 'kutu', 'ortak', 'tamGorunuyor'],
        propertyOrdering: ['numara', 'kutu', 'ortak', 'tamGorunuyor'],
      },
    },
  },
  required: ['sorular'],
};

const isaretIstemi = (adet) => `Yukarıda bir YKS deneme kitapçığı sayfasından kırpılmış ${adet} soru var; her fotoğraftan
önce "Soru 1", "Soru 2"… diye sırası yazıyor. Soruları ÇÖZME. Her fotoğrafa ayrı ayrı, dikkatle bak; yalnızca o
fotoğrafın ortasındaki asıl soruya ait izleri say (kenarda komşu sorudan bir parça görünebilir, onu sayma).

Soruda iki tür el izi olabilir:
- Öğrencinin kendi izleri: sınav sırasında KURŞUN KALEMLE yapılır (gri, siyahımsı, mat, grafit, bazen çok soluk).
  Öğrenci seçtiği cevabı DAİRE İÇİNE ALIR. Yanlış bulduğu şıkları elemek için şıkkın yanına çarpı atar ya da
  şıkkın üstünü çizer; bunlar eleme izidir, cevap DEĞİLDİR. İşlemler, karalamalar, öncüllere (I, II, III) atılan
  çarpılar ve şekil üstüne çizimler de kurşun kalemledir. Bunlar ne kadar koyu olursa olsun kontrol kalemi DEĞİLDİR.
- Kontrol kalemi: sınavdan sonra cevap anahtarına bakarken kullanılan RENKLİ kalem. Genelde mor fosforlu ya da
  kırmızı tükenmezdir; pembe, turuncu, yeşil, mavi ya da başka renk de olabilir. Fosforlu kalem izi geniş, yarı
  saydam bir renk şerididir; şıkkın, numaranın ya da yazının üstünü boyar. Tükenmez izi ince renkli bir çizgi,
  daire, tik ya da çarpıdır. Kontrol kalemi genelde doğru şıkkı işaretler.
  Öğrenci yanlış yere koyduğu renkli izin üstünü sonradan kurşun kalemle KARALAYIP iptal edebilir: renkli izin
  üstünde sık, koyu zikzak çizgiler olur. İptal edilmiş iz kontrol kalemi sayılmaz. Şıkkın üstünden geçen tek bir
  eleme çizgisi ya da çarpı iptal DEĞİLDİR.
  Kitapçığın kendi baskısı (renkli başlık, şerit, logo, renkli şekil, tablo, para resmi) kontrol kalemi DEĞİLDİR.

Her soru için:
- "sira": fotoğrafın sırası (1, 2, 3…).
- "siklar": A, B, C, D, E şıklarının HER BİRİNE tek tek bak ve beşini de yaz:
  - "kursun": o şıktaki kurşun kalem izi. "daire": şık (harfi ya da şıkkın kendisi) kurşunla daire içine
    alınmış. "eleme": şıkkın yanında ya da üstünde kurşun çarpı veya üstü çizilmiş. "baska": başka bir kurşun iz
    (tik, nokta, karalama). "yok": kurşun iz yok. Renkli kalem izi burada sayılmaz: yalnızca mor ya da başka
    renkle boyanmış şık için "daire" yazma, çevresinde kurşunla çizilmiş bir halka görmelisin.
  - "kontrol": o şık kontrol kalemiyle (renkli) işaretlenmiş ya da boyanmışsa true.
  - "iptal": o şıktaki renkli izin üstü kurşunla karalanıp iptal edilmişse true. Renkli iz yoksa false.
- "kontrolIzi": bu soruda iptal edilmemiş, kontrol kalemiyle yapılmış herhangi bir iz varsa (şıkta, numarada,
  metinde, kenarda) true.
- "izKutusu": iptal edilmemiş kontrol kalemi izini sıkıca saran [üst, sol, alt, sağ], O FOTOĞRAFIN boyutuna göre 0–1000 arası.
  Birden çok iz varsa hepsini kapsasın. İz yoksa boş liste.
- "renk": kontrol kalemi izinin rengi (örn. "mor", "kırmızı"); iz yoksa boş.
Emin değilsen kontrol false olsun. Listede her fotoğraf için tam bir kayıt olsun.`;

const HARFLER = ['A', 'B', 'C', 'D', 'E'];
const KURSUN = ['yok', 'daire', 'eleme', 'baska'];
const ISARET_SEMASI = {
  type: 'OBJECT',
  properties: {
    sorular: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          sira: { type: 'INTEGER' },
          siklar: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                harf: { type: 'STRING', enum: HARFLER },
                kursun: { type: 'STRING', enum: KURSUN },
                kontrol: { type: 'BOOLEAN' },
                iptal: { type: 'BOOLEAN' },
              },
              required: ['harf', 'kursun', 'kontrol', 'iptal'],
              propertyOrdering: ['harf', 'kursun', 'kontrol', 'iptal'],
            },
          },
          kontrolIzi: { type: 'BOOLEAN' },
          izKutusu: KUTU,
          renk: { type: 'STRING' },
        },
        required: ['sira', 'siklar', 'kontrolIzi', 'izKutusu', 'renk'],
        propertyOrdering: ['sira', 'siklar', 'kontrolIzi', 'izKutusu', 'renk'],
      },
    },
  },
  required: ['sorular'],
};

// [üst, sol, alt, sağ] kutusunu 0–1000 aralığına oturtur; bozuksa null
function kutuOku(ham, enAz) {
  const k = Array.isArray(ham) ? ham.slice(0, 4).map(Number) : [];
  if (k.length !== 4 || k.some((v) => !Number.isFinite(v))) return null;
  const kutu = k.map((v) => Math.min(1000, Math.max(0, Math.round(v))));
  if (kutu[2] - kutu[0] < enAz || kutu[3] - kutu[1] < enAz) return null;
  return kutu;
}

// AI kutuyu bazen şıkların üstünde bitiriyor (v1.26'da 9. soru: şıklar görünmedi, daire okunamadı).
// Kutunun altı, aynı sütunda alttaki sorunun başına kadar uzatılır (en fazla ALT_UZATMA).
// Altında soru yoksa yalnızca ALT_UZATMA_TEK kadar uzar: AI'ın bulamadığı bir sorunun içine fazla girmesin.
const ALT_UZATMA = 150;
const ALT_UZATMA_TEK = 60;
function altiUzat(kutu, hepsi) {
  const [ust, sol, alt, sag] = kutu;
  // Aynı sütunda, bu sorudan sonra başlayan kutuların üst kenarları
  const alttakiler = hepsi
    .filter((o) => o !== kutu && o[0] > ust
      && Math.min(sag, o[3]) - Math.max(sol, o[1]) > 0.5 * Math.min(sag - sol, o[3] - o[1]))
    .map((o) => o[0]);
  if (!alttakiler.length) return [ust, sol, Math.min(1000, alt + ALT_UZATMA_TEK), sag];
  const enYakin = Math.min(...alttakiler);
  // Üst üste binen kutular (ortak metne bağlı sorular) uzatılmaz
  if (enYakin <= alt) return kutu;
  return [ust, sol, Math.min(alt + ALT_UZATMA, enYakin), sag];
}

// AI kutunun üstünü de bazen fazla aşağıdan başlatıyor (v1.28'de 8 ve 9: numara ve ilk satır dışarıda kaldı).
// Üst kenar, aynı sütunda üstteki sorunun (AI'ın verdiği) alt kenarına kadar yukarı çekilir (en fazla UST_UZATMA).
// Böylece iki soru arasındaki boşluk ikisinin kırpıntısında da görünür. Üstünde soru yoksa UST_UZATMA_TEK kadar.
const UST_UZATMA = 60;
const UST_UZATMA_TEK = 40;
function ustuUzat(kutu, hepsi) {
  const [ust, sol, alt, sag] = kutu;
  const ustekiler = hepsi
    .filter((o) => o !== kutu && o[0] < ust
      && Math.min(sag, o[3]) - Math.max(sol, o[1]) > 0.5 * Math.min(sag - sol, o[3] - o[1]))
    .map((o) => o[2]);
  if (!ustekiler.length) return [Math.max(0, ust - UST_UZATMA_TEK), sol, alt, sag];
  const enYakin = Math.max(...ustekiler);
  // Üst üste binen kutular uzatılmaz
  if (enYakin >= ust) return kutu;
  return [Math.max(ust - UST_UZATMA, enYakin), sol, alt, sag];
}

// AI kısa satırlı soruda kutuyu bazen sağdan dar kesiyor (v1.27'de 7. soru: C şıkkı ve "Boş" yazısı dışarıda kaldı).
// Aynı sütundaki soruların sol ve sağ kenarı, sütundaki en geniş sınıra eşitlenir.
// Aynı sütun: yatayda ortak kısım, iki kutudan genişinin en az %60'ı (sayfa boyu bir kutu sütun kutusunu genişletmez).
function sutunaHizala(kutu, hepsi) {
  let [ust, sol, alt, sag] = kutu;
  for (const o of hepsi) {
    const ortak = Math.min(kutu[3], o[3]) - Math.max(kutu[1], o[1]);
    if (ortak > 0.6 * Math.max(kutu[3] - kutu[1], o[3] - o[1])) {
      sol = Math.min(sol, o[1]);
      sag = Math.max(sag, o[3]);
    }
  }
  return [ust, sol, alt, sag];
}

// Ortak metne bağlı sorular: kutu yalnızca sorunun kendisi olur, ortak metin ayrı durur. Yoksa 30. sorunun kutusuna
// 29 da giriyor ve 29'un kontrol izi 30'a sayılıyordu (v1.74). AI yine birleşik verirse kutu burada ayrılır.
const BINME = 30; // bundan az üst üste binme kutu kaymasıdır
const ayniSutun = (a, b) => Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 0.5 * Math.min(a[3] - a[1], b[3] - b[1]);
// AI ortak metnin kutusunu erken bitirebiliyor (v1.75'te 29. soruda son altı satır eksikti). Metin, altındaki ilk
// sorunun başladığı yere kadar sürer (en fazla ALT_UZATMA uzar). kutular: soruların son hali
export function ortagiTamamla(ortak, kutular) {
  const [ust, sol, alt, sag] = ortak;
  const ilk = Math.min(...kutular.filter((k) => k[0] > ust + BINME && ayniSutun(k, ortak)).map((k) => k[0])) - 2 * KIRP_PAYI * 1000;
  return ilk > alt && ilk <= alt + ALT_UZATMA ? [ust, sol, ilk, sag] : ortak;
}
function ortagiAyir(okunan) {
  const ayrik = okunan.map((x) => {
    const [ilkUst, sol, alt, sag] = x.kutu;
    // Üstünde başlayıp içinde biten ortak metin ve öteki sorular dışarıda kalır
    const sinirlar = [x.ortak, ...okunan.filter((o) => o !== x).map((o) => o.kutu)].filter((o) => o && ayniSutun(o, x.kutu)
      && o[2] > ilkUst + BINME && o[2] < alt - BINME);
    const oncekiler = sinirlar.filter((o) => o === x.ortak ? o[0] <= ilkUst + BINME : o[0] >= ilkUst - BINME);
    const ust = Math.max(ilkUst, ...oncekiler.map((o) => o[2]));
    // Ortak metnin yeri söylenmediyse kesilen parça fotoğrafta yine görünsün
    return { ...x, kutu: ust > ilkUst ? [ust, sol, alt, sag] : x.kutu, ortak: x.ortak ?? (ust > ilkUst ? [ilkUst, sol, ust, sag] : null) };
  });
  return ayrik.map((x, i) => {
    if (!x.ortak || !okunan[i].ortak) return x;
    // Ortak metnin kutusu soruların içine girmesin
    const [ust, sol, alt, sag] = x.ortak;
    const son = Math.min(alt, ...ayrik.map((o) => o.kutu).filter((k) => ayniSutun(k, x.ortak) && k[2] > ust + BINME).map((k) => k[0]));
    return { ...x, ortak: son - ust >= BINME ? [ust, sol, son, sag] : null };
  });
}

// Geçerli kutuları süzer (tamamı görünmeyen, kesik sorular atılır), sıralar: numara varsa numaraya göre, yoksa sütun sütun yukarıdan aşağı.
export function kutulariDuzelt(liste) {
  const okunan = ortagiAyir((Array.isArray(liste) ? liste : [])
    // Çok küçük ya da ters kutular atılır
    .map((s) => ({ s, kutu: kutuOku(s?.kutu, 30), ortak: kutuOku(s?.ortak, 30) }))
    .filter((x) => x.kutu));
  // Uzatma sınırı için kesik sorular ve ortak metinler de sayılır: kutu onların içine girmesin
  const hepsi = okunan.flatMap((x) => [x.kutu, x.ortak]).filter(Boolean);
  const tamlar = okunan.filter((x) => x.s.tamGorunuyor !== false);
  const tamKutular = tamlar.map((x) => x.kutu);
  const temiz = tamlar.map(({ s, kutu, ortak }) => ({
    numara: String(s.numara ?? '').replace(/\D/g, '').slice(0, 3),
    kutu: sutunaHizala(ustuUzat(altiUzat(kutu, hepsi), hepsi), tamKutular),
    ham: kutu,
    ortak,
  }));
  const hepsiNumarali = temiz.length && temiz.every((s) => s.numara);
  return temiz.sort((a, b) => hepsiNumarali
    ? Number(a.numara) - Number(b.numara)
    : (Math.round(a.kutu[1] / 250) - Math.round(b.kutu[1] / 250)) || a.kutu[0] - b.kutu[0]);
}

// Gemini'nin kenarı kabaca doğrudur; asıl sınır, o civardaki en geniş yazısız aralıktır (sorular arası boşluk satır
// ve şık aralarından geniştir). Böylece ne şık kesilir ne komşu sorunun başı girer. Belirgin boşluk yoksa kutu kalır.
const EN_AZ_BOSLUK = 12;
const KENAR_PAYI = 20;     // sorunun çevresinde görünecek boşluk
export function kenaraOturt({ kutu, ham }, bosluklar) {
  let [ust, sol, alt, sag] = kutu;
  const pay = KIRP_PAYI * 1000; // kirp bunu ekler, baştan düşülür
  const enGenis = (bas, son) => {
    const [b] = bosluklar(Math.max(0, bas), Math.min(1000, son), sol, sag).sort((x, y) => (y[1] - y[0]) - (x[1] - x[0]));
    return b && b[1] - b[0] >= EN_AZ_BOSLUK ? b : null;
  };
  const u = enGenis(Math.min(ust, ham[0]) - 10, ham[0] + 30);
  const a = enGenis(ham[2] - 30, Math.max(alt, ham[2]) + 25);
  if (u) ust = Math.max(u[1] - KENAR_PAYI, u[0] + 2) + pay;
  if (a) alt = Math.min(a[0] + KENAR_PAYI, a[1] - 2) - pay;
  return alt - ust >= 30 ? [ust, sol, alt, sag] : kutu;
}

// İkinci adımın cevabını sıraya göre sorulara dağıtır. Cevabı gelmeyen soru işaretsiz sayılır.
// Öğrencinin cevabı: kurşunla daire içine alınmış şık. Eleme çarpıları ve çizikleri cevap değildir.
// Hangi şıkta olduğuna bakılmaz: AI kontrol izini bazen komşu şıkka bağlıyor (kullanıcı kararı, v1.23).
export function isaretleriOku(liste, adet) {
  const siradan = new Map();
  for (const c of Array.isArray(liste) ? liste : []) {
    const sira = Number(c?.sira);
    if (Number.isInteger(sira) && sira >= 1 && sira <= adet && !siradan.has(sira)) siradan.set(sira, c);
  }
  return Array.from({ length: adet }, (_, i) => {
    const c = siradan.get(i + 1);
    if (!c) return { kontrolIzi: false, izKutusu: null, kursunCevap: false, okuma: 'AI bu soruyu okumadı', renk: '' };
    const siklar = (Array.isArray(c.siklar) ? c.siklar : []).filter((s) => HARFLER.includes(s?.harf));
    const harfler = (kosul) => [...new Set(siklar.filter(kosul).map((s) => s.harf))].sort();
    // Üstü karalanan renkli iz geçersizdir: yanlış yere konmuş, sonra vazgeçilmiş
    const iptal = harfler((s) => s.iptal === true);
    const kontrol = harfler((s) => s.kontrol === true && s.iptal !== true);
    const daire = harfler((s) => s.kursun === 'daire');
    const eleme = harfler((s) => s.kursun === 'eleme');
    const okuma = [
      `Daire: ${daire.join(', ') || 'yok'}`,
      eleme.length ? `Eleme: ${eleme.join(', ')}` : '',
      `Kontrol: ${kontrol.join(', ') || (c.kontrolIzi && !iptal.length ? 'şıkta değil' : 'yok')}`,
      iptal.length ? `Karalanmış: ${iptal.join(', ')}` : '',
    ].filter(Boolean).join(' · ');
    return {
      kontrolIzi: kontrol.length > 0 || (c.kontrolIzi === true && !iptal.length),
      izKutusu: kutuOku(c.izKutusu, 1),
      kursunCevap: daire.length > 0,
      // Cevabı kontrol izinin olduğu şık olsaydı soru doğru olurdu: AI ya moru daire sandı ya izi yan şıkka yazdı
      celiski: daire.length > 0 && daire.every((h) => kontrol.includes(h)),
      okuma: `AI: ${okuma}`,
      renk: String(c.renk ?? ''),
    };
  });
}

// Kırpılmış fotoğraftaki kutuyu (0–1000) sayfadaki yerine çevirir
function sayfayaCevir(izKutusu, alan) {
  const [u, s, a, g] = alan;
  const y = (v) => u + v / 1000 * (a - u);
  const x = (v) => s + v / 1000 * (g - s);
  return [y(izKutusu[0]), x(izKutusu[1]), y(izKutusu[2]), x(izKutusu[3])];
}

// AI'ın kutusu biraz kaymış olabilir: iz kutusu bu kadar genişletilip bakılır (0–1000 ölçeğinde)
const IZ_PAYI = 25;
const GENIS_IZ_PAYI = 60; // orada yoksa bir kez de bu kadar geniş bakılır
// AI izin yerini söylemediyse: sorunun kutusunda en az bu kadar renkli piksel (1000 piksellik ölçüm ölçeğinde) varsa renkli mürekkep var sayılır
const SORUDA_EN_AZ = 150;

// sorular: [{numara, kutu}], isaretler: isaretleriOku'nun sonucu (aynı sırada).
// olc: renkOlcer'in döndürdüğü fonksiyon (ya da ölçülemediyse null: o zaman AI'a güvenilir).
// telefon: isaretleriOlc'un sonucu ya da null. Moru telefon kaçırmaz: onun görmediği moru AI söylerse sayılmaz.
// Kontrol kalemi izi olan soru seçili gelir: kurşunla şık işaretliyse yanlış, değilse boş.
const MOR_ADI = /mor|lila|eflatun|menekşe|purple|violet/i;
export function isaretleriBelirle(sorular, isaretler, olc, telefon = null) {
  return sorular.map((s, i) => {
    const is = isaretler[i];
    const secim = is?.kursunCevap ? 'yanlis' : 'bos';
    if (!is?.kontrolIzi || (telefon && MOR_ADI.test(is.renk))) return '';
    if (!olc) return secim;
    // Kurşun kalem izini renkli sanmasın: izin yerinde gerçekten renkli mürekkep var mı
    if (is.izKutusu) {
      const iz = sayfayaCevir(is.izKutusu, kirpAlani(s.kutu));
      // AI karalanıp iptal edilmiş izi kaçırabiliyor ve komşu şıkka yazabiliyor: izin hizasındaki bütün satıra bakılır
      if (olc.karalanmis?.([Math.max(s.kutu[0], iz[0] - IZ_PAYI), s.kutu[1], Math.min(s.kutu[2] + IZ_PAYI, iz[2] + IZ_PAYI), s.kutu[3]])) return '';
      // Bütün soruya bakılmaz: renkli şekli olan soruda (biyoloji) olmayan iz de doğrulanmış olurdu
      return [IZ_PAYI, GENIS_IZ_PAYI].some((pay) => { const { renkli, alan } = olc(iz, pay); return renkli >= Math.max(6, alan * 0.015); }) ? secim : '';
    }
    return olc(s.kutu).renkli >= SORUDA_EN_AZ ? secim : '';
  });
}

// Kırpılmış sorular en yüksek çözünürlükte okunsun (soluk kurşun izi için). Bunu desteklemeyen model
// 400 hatası verirse istek bir kez de bu ayar olmadan gönderilir.
const YAKIN_PLAN = { level: 'MEDIA_RESOLUTION_ULTRA_HIGH' };

// İşaret kontrolü modelinin günlük kotası bitince o gün bir daha denenmez (her sayfada boşa istek gitmesin).
// Google'ın günlük kotası Pasifik saatiyle gece yarısı (yaklaşık 08:00 UTC, Türkiye'de 10–11 arası) yenilenir.
const KOTA_KAYDI = 'isaretKotasiBitti';
function kotaBittiMi(model) {
  try {
    const k = JSON.parse(localStorage.getItem(KOTA_KAYDI) ?? 'null');
    return k?.model === model && Date.now() < k.bitis;
  } catch { return false; }
}
function kotaBittiKaydet(model) {
  const simdi = new Date();
  const bitis = new Date(Date.UTC(simdi.getUTCFullYear(), simdi.getUTCMonth(), simdi.getUTCDate(), 8));
  if (bitis <= simdi) bitis.setUTCDate(bitis.getUTCDate() + 1);
  try { localStorage.setItem(KOTA_KAYDI, JSON.stringify({ model, bitis: bitis.getTime() })); } catch { /* olmazsa her sayfada bir kez denenir */ }
}
// Kota o gün ilk bittiğinde uzun açıklama, sonraki sayfalarda tek satır
const kotaUyarisi = (isaret, genel, ilk) => (ilk
  ? `${isaret} modelinin bugünkü ücretsiz kotası bitti; işaretler bugün ${genel} ile okunuyor `
    + '(daha az tutarlı, AI satırına göz at). Kota her gün 10–11 arası yenilenir.'
  : `İşaretler bugün ${genel} ile okunuyor (Flash kotası bitti).`);

// İşaret modeli yanıt vermediyse bir süre denenmez: her sayfada yeniden beklenmesin
const ISARET_BEKLE = 12000; // işaret modeline bu kadar öncelik tanınır
const YOGUN_ARA = 10 * 60000;
let yogunBitis = 0;

// Sonuç: { sorular: [{numara, kutu, foto, isaret, okuma}], uyari }. İkinci adım olmazsa sorular işaretsiz gelir.
// model: soruları ayırma modeli. isaretModeli: Yanlış/Boş için işaret kontrolü modeli; kotası biterse model kullanılır.
export async function sayfayiAyir(sayfa, { anahtar, model, isaretModeli }, durumBildir = () => {}) {
  if (!anahtar) {
    throw new AiHatasi("Önce Ayarlar'a Gemini API anahtarını gir.", { durdur: true });
  }
  const modelAdi = (model || VARSAYILAN_MODEL).replace(/^models\//, '');
  const ayar = (sema) => ({ responseMimeType: 'application/json', responseSchema: sema, temperature: 0 });

  // 1. adım: sorular. Eğik çekilen sayfa önce düzeltilir: kutular düz dikdörtgen, eğik soruya oturmaz
  sayfa = await egimiDuzelt(sayfa);
  const isaretAdi = (isaretModeli || ISARET_VARSAYILAN).replace(/^models\//, '');
  const govde = {
    contents: [{
      role: 'user',
      parts: [
        { inlineData: { mimeType: await resimTuru(sayfa), data: await base64(sayfa) } },
        { text: AYIRMA_ISTEMI },
      ],
    }],
    generationConfig: ayar(AYIRMA_SEMASI),
  };
  let cevap;
  try {
    cevap = await jsonUret(modelAdi, anahtar, govde, durumBildir);
  } catch (e) {
    // Bu model hâlâ yanıt vermiyorsa öteki model denenir
    if (!(e.kod >= 500) || isaretAdi === modelAdi || kotaBittiMi(isaretAdi)) throw e;
    durumBildir('AI soruları ayırıyor (öteki model)…');
    cevap = await jsonUret(isaretAdi, anahtar, govde, durumBildir);
  }
  let kutular = kutulariDuzelt(cevap.sorular);
  const bosluklar = kutular.length ? await sayfaBosluklari(sayfa) : null;
  if (bosluklar) {
    kutular = kutular.map((k) => ({
      ...k, kutu: kenaraOturt(k, bosluklar), ortak: k.ortak && kenaraOturt({ kutu: k.ortak, ham: k.ortak }, bosluklar),
    }));
  }
  const soruKutulari = kutular.map((k) => k.kutu);
  kutular = kutular.map((k) => (k.ortak ? { ...k, ortak: ortagiTamamla(k.ortak, soruKutulari) } : k));
  // İşaretler yalnızca sorunun kendisinde okunur; kaydedilen fotoğrafta ortak metin de olur
  const yalin = [];
  const fotolar = [];
  for (const k of kutular) {
    yalin.push(await kirp(sayfa, k.kutu));
    fotolar.push(k.ortak ? await kirp(sayfa, k.kutu, KIRP_PAYI, k.ortak) : yalin.at(-1));
  }
  const sonuc = (isaretler = [], okunan = []) => kutular.map((k, i) => ({
    ...k, foto: fotolar[i], isaret: isaretler[i] ?? '', okuma: okunan[i]?.okuma ?? '',
  }));
  if (!kutular.length) return { sorular: [], uyari: '' };

  // 2. adım: işaretler. Mor kontrol kalemini ve kurşun daireyi telefon okur; mor görülen sayfada AI'a hiç sorulmaz.
  const telefon = await isaretleriOlc(sayfa, soruKutulari);
  if (telefon?.some((t) => t.mor)) {
    return {
      sorular: sonuc(telefon.map((t) => (!t.mor ? '' : t.daire ? 'yanlis' : 'bos')), telefon.map((t) => ({
        okuma: t.mor ? `Kontrol kalemi var · Kurşun daire ${t.daire ? 'var' : 'yok'}` : t.karalanan ? 'Kontrol kalemi karalanmış' : 'Kontrol kalemi yok',
      }))),
      uyari: '',
    };
  }
  // Mor yoksa başka renk kalem kullanılmış olabilir: AI her soruya yakından bakar
  durumBildir('AI işaretli soruları kontrol ediyor…');
  try {
    const veriler = [];
    for (const f of yalin) veriler.push(await base64(f));
    const istek = (hangi, yakin) => {
      const parcalar = [];
      veriler.forEach((data, i) => parcalar.push(
        { text: `Soru ${i + 1}:` },
        { inlineData: { mimeType: 'image/jpeg', data }, ...(yakin ? { mediaResolution: YAKIN_PLAN } : {}) },
      ));
      parcalar.push({ text: isaretIstemi(veriler.length) });
      return jsonUret(hangi, anahtar, {
        contents: [{ role: 'user', parts: parcalar }],
        generationConfig: ayar(ISARET_SEMASI),
      }, hangi === modelAdi ? () => {} : durumBildir, hangi !== modelAdi);
    };
    // En yüksek çözünürlüğü desteklemeyen model 400 verirse ayarsız tekrar
    const iste = async (hangi) => {
      try {
        return await istek(hangi, true);
      } catch (e) {
        if (e.kod !== 400) throw e;
        return istek(hangi, false);
      }
    };
    const kotaBitti = isaretAdi !== modelAdi && kotaBittiMi(isaretAdi);
    const yogunUyarisi = `${isaretAdi} modeli şu an kullanılamadı; işaretler ${modelAdi} ile okundu.`;
    const kullanilan = kotaBitti || Date.now() < yogunBitis ? modelAdi : isaretAdi;
    let uyari = kotaBitti ? kotaUyarisi(isaretAdi, modelAdi, false) : kullanilan !== isaretAdi ? yogunUyarisi : '';
    // Genel modele de aynı anda sorulur: işaret modeli ISARET_BEKLE içinde gelmezse ya da düşerse onun hazır cevabı kullanılır
    const yedek = kullanilan !== modelAdi ? iste(modelAdi) : null;
    yedek?.catch(() => {}); // hatası gerekirse aşağıda ele alınır
    let cevap2;
    try {
      const asil = iste(kullanilan);
      asil.catch(() => {});
      const ilk = !yedek ? { c: await asil } : await Promise.race([asil.then((c) => ({ c })),
        bekle(ISARET_BEKLE).then(() => yedek).then((c) => ({ c, yedekten: true })).catch(() => asil.then((c) => ({ c })))]);
      cevap2 = ilk.c;
      if (ilk.yedekten) {
        uyari = yogunUyarisi;
        yogunBitis = Date.now() + YOGUN_ARA; // sonraki sayfalar da beklemesin
      }
    } catch (e) {
      // İşaret modelinin kotası bittiyse, model yoksa ya da Google tarafında geçici sorun varsa (5xx, Flash'ta
      // "aşırı yük" sık oluyor) bu sayfa genel modelle okunur
      if (kullanilan === modelAdi || (e.kod !== 429 && e.kod !== 404 && !(e.kod >= 500))) throw e;
      if (e.gunluk) kotaBittiKaydet(isaretAdi);
      if (e.kod >= 500) yogunBitis = Date.now() + YOGUN_ARA;
      uyari = e.gunluk ? kotaUyarisi(isaretAdi, modelAdi, true) : yogunUyarisi;
      cevap2 = await yedek;
    }
    const okunan = isaretleriOku(cevap2.sorular, kutular.length);
    const olc = await renkOlcer(sayfa);
    const isaretler = isaretleriBelirle(kutular, okunan, olc, telefon);
    for (let i = 0; i < kutular.length; i++) {
      if (isaretler[i] !== 'yanlis' || !okunan[i].celiski || telefon?.[i].daire !== false) continue;
      isaretler[i] = 'bos';
      okunan[i].okuma += ' · Kurşun daire bulunamadı, boş sayıldı';
    }
    return { sorular: sonuc(isaretler, okunan), uyari };
  } catch (e) {
    if (!(e instanceof AiHatasi)) console.error(e);
    return { sorular: sonuc(), uyari: `İşaretler okunamadı (${e.message}); yapamadığın soruları kendin seç.` };
  }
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
