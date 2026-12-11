// Gemini ile soru analizi. İstek doğrudan telefondan Google'a gider; arada sunucu yok.
import { dersler, dersBul, konununDersi } from './konular.js';
import { SINAVLAR } from './sinavlar.js';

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
    return new AiHatasi('Gemini kotası doldu. Biraz bekleyip tekrar dene.', { durdur: true });
  }
  if (kod >= 500) {
    return new AiHatasi('Gemini şu an yanıt vermiyor. Biraz sonra tekrar dene.', { durdur: true });
  }
  return new AiHatasi(`Gemini hatası (${kod}): ${m}`);
}

async function istekAt(yol, anahtar, govde) {
  let yanit;
  try {
    yanit = await fetch(`${TEMEL}/${yol}`, {
      method: govde ? 'POST' : 'GET',
      headers: {
        'x-goog-api-key': anahtar,
        ...(govde ? { 'Content-Type': 'application/json' } : {}),
      },
      body: govde ? JSON.stringify(govde) : undefined,
    });
  } catch {
    throw new AiHatasi('İnternete bağlanılamadı.', { durdur: true });
  }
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

export async function soruyuAnalizEt(soru, tur, { anahtar, model }) {
  if (!anahtar) {
    throw new AiHatasi("Önce Ayarlar'a Gemini API anahtarını gir.", { durdur: true });
  }
  const modelAdi = (model || VARSAYILAN_MODEL).replace(/^models\//, '');
  const govde = {
    contents: [{
      role: 'user',
      parts: [
        { inlineData: { mimeType: soru.foto.type || 'image/jpeg', data: await base64(soru.foto) } },
        { text: istem(tur, soru.durum) },
      ],
    }],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: sema(tur),
      temperature: 0.2,
    },
  };
  const veri = await istekAt(`models/${encodeURIComponent(modelAdi)}:generateContent`, anahtar, govde);

  const aday = veri.candidates?.[0];
  const metin = (aday?.content?.parts ?? []).map((p) => p.text ?? '').join('');
  if (!metin) {
    throw new AiHatasi(
      veri.promptFeedback?.blockReason || aday?.finishReason === 'SAFETY'
        ? 'Gemini bu fotoğrafı analiz etmedi.'
        : 'Gemini boş yanıt verdi. Tekrar dene.'
    );
  }
  let cevap;
  try {
    cevap = JSON.parse(metin);
  } catch {
    throw new AiHatasi('Gemini yanıtı okunamadı. Tekrar dene.');
  }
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
