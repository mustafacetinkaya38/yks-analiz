// Hocanın YouTube oynatma listesinden günlük video işleri. Liste sunucudan gelir (sunucu/liste.js); sıra listedeki sıradır,
// günün süresi dolana kadar video yazılır, izlenmeyen ertesi gün yine en başta çıkar. Süresi programın saatinden düşülür.
//
// 'videoListeleri' ayarı (yedeğe ve hesaba girer): [{ id: listenin kimliği, ders: 'AYT|Fizik', dk: günde, hiz,
//   bas?: { id, sira } buradan başla dendi, konu?: { videoId: düzeltilen konu, '' konusuz }, one?: [öne alınan konular], gec?: [önerisi kapatılanlar] }]
// 'videoVeri' ayarı (yalnızca bu cihazda): { listeId: { ders, zaman, ad, kanal, videolar: [{ id, ad, sn, konu }] } }. YouTube şartları:
// en çok 30 gün saklanır; yedi günde bir tazelenir.
// İzlenen: 'gorevler'de v-<videoId>: { bitti }.

import { dersBul } from './konular.js';
import { yerelGun } from './program.js';
import { SUNUCU } from './sayac.js';

const GUN = 864e5;
export const HIZLAR = [1, 1.25, 1.5];
export const EN_COK_DK = 600; // günde
const KIMLIK = /^[\w-]{10,64}$/;

// Yapıştırılan linkten ya da kimlikten listenin kimliği: { id } ya da { hata }
export function listeKimligi(metin) {
  const m = metin.trim();
  const id = /[?&]list=([\w-]+)/.exec(m)?.[1] ?? (/^(PL|UU|FL|OL)[\w-]+$/.test(m) ? m : '');
  if (!id) return { hata: 'Bu linkte oynatma listesi yok. YouTube\'da listenin kendisini açıp Paylaş\'tan linkini kopyala.' };
  if (/^RD/.test(id)) return { hata: 'Bu, YouTube\'un kendi hazırladığı karışık liste. Hocanın oynatma listesinin linkini yapıştır.' };
  return KIMLIK.test(id) ? { id } : { hata: 'Bu liste herkese açık değil ya da linki eksik.' };
}

// Başlıkta konu adı geçiyorsa o konu ("Trigonometriye Giriş" → Trigonometri); birkaçı geçiyorsa en uzunu. Model eşlememişse kullanılır
const kelimeler = (s) => s.toLocaleLowerCase('tr').split(/[^\p{L}\p{N}]+/u).filter((x) => x && x !== 've');
export function basliktanKonu(baslik, konular) {
  const ad = kelimeler(baslik);
  const gecer = (konu) => kelimeler(konu).every((k) => (k.length < 4 ? ad.includes(k) : ad.some((x) => x.startsWith(k.length > 5 ? k.replace(/(lar|ler)$/, '') : k))));
  return konular.filter(gecer).sort((a, b) => b.length - a.length)[0] ?? null;
}

const HATALAR = {
  404: 'Bu liste bulunamadı. Gizli ya da silinmiş olabilir.',
  429: 'Çok sık denendi. Biraz sonra yeniden dene.',
  503: 'Video listesi şu an kullanılamıyor. Daha sonra yeniden dene.',
};
// Sunucudan listeyi alır; olmazsa err.kod ile söylenecek yazıyı atar
export async function listeyiGetir(id, ders) {
  const hata = (yazi, kod) => Object.assign(new Error(yazi), { kod });
  const y = await fetch(SUNUCU + '/playlist', { method: 'POST', body: JSON.stringify({ liste: id, ders }), credentials: 'omit', signal: AbortSignal.timeout?.(90000) })
    .catch(() => { throw hata('Videolar alınamadı. İnternetini kontrol edip yeniden dene.'); });
  if (y.status !== 200) throw hata(HATALAR[y.status] ?? 'Videolar alınamadı. Biraz sonra yeniden dene.', y.status);
  const v = await y.json().catch(() => null);
  if (!Array.isArray(v?.videolar) || !Number.isFinite(v.zaman)) throw hata('Videolar alınamadı. Biraz sonra yeniden dene.');
  const konular = dersBul(...ders.split('|'))?.konular ?? [];
  return { ders, zaman: v.zaman, ad: v.ad, kanal: v.kanal,
    videolar: v.videolar.map(({ id: video, ad, sn, konu }) => ({ id: video, ad, sn, konu: konu === undefined ? basliktanKonu(ad, konular) : konu })) };
}

export const bayatMi = (veri, simdi) => simdi - veri.zaman > 7 * GUN;
export const suresiDolduMu = (veri, simdi) => simdi - veri.zaman > 29 * GUN;

// Listenin bütün videoları, listedeki sırayla. dk: seçilen hızda; gecildi: "Buradan başla" denenden önceki
export function listeVideolari(liste, veri, biten) {
  const l = veri?.ders === liste.ders ? veri.videolar : [];
  const yer = liste.bas ? l.findIndex((v) => v.id === liste.bas.id) : 0;
  const bas = yer < 0 ? liste.bas.sira : yer; // o video listeden silinmişse yerine geçen
  return l.map((v, i) => {
    const { bitti } = biten[`v-${v.id}`] ?? {};
    return { ...v, sira: i, konu: liste.konu?.[v.id] ?? v.konu ?? '', dk: Math.max(1, Math.round(v.sn / 60 / liste.hiz)), bitti, gecildi: !bitti && i < bas };
  });
}

// İzlenecekler: öne alınan konular önce, gerisi listedeki sırayla
export function kalanVideolar(liste, videolar) {
  const yer = (v) => { const i = (liste.one ?? []).indexOf(v.konu); return i < 0 ? Infinity : i; };
  return videolar.filter((v) => !v.bitti && !v.gecildi).sort((a, b) => (yer(a) === yer(b) ? 0 : yer(a) - yer(b)));
}

// Süreye sığanlar, sıra bozulmadan; hiçbir şey izlenmemişse uzun da olsa ilk video
function sigdir(kalan, dk, dolan = 0) {
  let n = 0;
  for (; n < kalan.length && (!dolan || dolan + kalan[n].dk <= dk); n++) dolan += kalan[n].dk;
  return n;
}

// O günün işleri: bugün izlenenler ve kalan süreye sığanlar. İki listede de olan video bir kez yazılır
export function gunlukVideolar(listeler, veriler, biten, gun) {
  const yazilan = new Set();
  return listeler.flatMap((liste) => {
    const videolar = listeVideolari(liste, veriler[liste.id], biten).filter((v) => !yazilan.has(v.id));
    const izlenen = videolar.filter((v) => v.bitti && yerelGun(new Date(v.bitti).getTime()) === gun);
    const kalan = kalanVideolar(liste, videolar);
    const isler = [...izlenen, ...kalan.slice(0, sigdir(kalan, liste.dk, izlenen.reduce((t, v) => t + v.dk, 0)))];
    isler.forEach((v) => yazilan.add(v.id));
    return isler.map((v) => ({ id: `v-${v.id}`, video: true, liste: liste.id, ad: v.ad, konu: v.konu, dk: v.dk, hiz: liste.hiz, dersi: liste.ders,
      url: videoLinki(v.id, liste.id) }));
  });
}

export const videoLinki = (video, liste) => `https://www.youtube.com/watch?v=${encodeURIComponent(video)}&list=${encodeURIComponent(liste)}`;

// Videoların her gün programdan alacağı süre. Biten liste yer tutmaz; videoları bu cihaza daha inmemiş olan tutar
export const videoSuresi = (listeler, veriler, biten) => listeler.reduce((t, l) => t
  + (!veriler[l.id] || kalanVideolar(l, listeVideolari(l, veriler[l.id], biten)).length ? l.dk : 0), 0);

// Kalan videolar bu hızla kaç çalışma gününde biter
export function kacGun(liste, kalan) {
  let gun = 0;
  for (let i = 0; i < kalan.length; gun++) i += sigdir(kalan.slice(i, i + EN_COK_DK), liste.dk);
  return gun;
}

// Net kaybı en büyük konunun videoları sırada daha gerideyse öne alınması önerilir: { liste, konu, adet } ya da null.
// kayiplar(tur): rapordaki konular (rapor.js), [{ ders, konu, kayip }]
export function videoOnerisi(listeler, veriler, biten, kayiplar) {
  let en = null;
  for (const liste of listeler) {
    const [tur, ders] = liste.ders.split('|');
    const kalan = kalanVideolar(liste, listeVideolari(liste, veriler[liste.id], biten));
    const k = kayiplar(tur).filter((x) => x.ders === ders && x.kayip > 0 && ![...(liste.one ?? []), ...(liste.gec ?? [])].includes(x.konu)
      && kalan.some((v) => v.konu === x.konu)).sort((a, b) => b.kayip - a.kayip)[0];
    if (k && kalan[0].konu !== k.konu && k.kayip > (en?.kayip ?? 0)) en = { liste: liste.id, konu: k.konu, kayip: k.kayip, adet: kalan.filter((v) => v.konu === k.konu).length };
  }
  return en;
}

// Yedekten ya da hesaptan gelen ayar
const metinler = (l) => l === undefined || (Array.isArray(l) && l.every((x) => typeof x === 'string'));
export const videoGecerliMi = (l) => Array.isArray(l) && l.every((x) => x && typeof x.id === 'string' && KIMLIK.test(x.id)
  && typeof x.ders === 'string' && x.ders.includes('|') && Number.isInteger(x.dk) && x.dk > 0 && x.dk <= EN_COK_DK && HIZLAR.includes(x.hiz)
  && (x.bas === undefined || (typeof x.bas?.id === 'string' && Number.isInteger(x.bas.sira) && x.bas.sira >= 0))
  && (x.konu === undefined || (x.konu && typeof x.konu === 'object' && !Array.isArray(x.konu) && Object.values(x.konu).every((k) => typeof k === 'string')))
  && metinler(x.one) && metinler(x.gec));
