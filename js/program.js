// Haftalık program: 6 sorunun cevabından ve işaretlenen konulardan 7 günlük iş listesi kurar. AI yok, ağ yok.
// Kurulduğu günden başlar, 7 gün sürer; bitince "nasıldı?" sorulur ve cevaba göre yenisi kurulur (app.js).
//
// 'program' ayarı bir listedir:
//  { id: 'cevap', alan, saat: [7 gün, Pazartesi önce], bitis: { 'TYT|Fizik': 0-3 }, zor: ['TYT|Fizik'], tarz: 'tek' | 'karisik',
//    denemeGunleri: [0-6], carpan, kapali?, sinif?: '11' | '12' | 'mezun', durum?: { 'AYT|Fizik|Atışlar': 1 (biraz) | 2 (bitti) },
//    one?: [öne alınan konular], gec?: ["öne alalım mı"ya istemem denenler], don?: '2026-12-28' (donduruldu, bu gün devam eder),
//    hedefSira?: 20000 (programda yazılan hedef sıralama; net hedefi ondan bulunup hedefNetler'e yazılır),
//    bittiGun?: { 'AYT|Fizik|Atışlar': '2026-12-28' } ("bitti mi?" sorusuna bitti denen gün; aralıklı tekrar buradan sayılır) }
//  Dondurulunca dönüş gününden başlayan hafta hemen kurulup saklanır (dondur): o gün gelince kendiliğinden başlar.
//  { id: '2026-12-23' (ilk günü), gunler: [{ tarih, deneme? (takvimde deneme var), gorevler: [is], yedek? }], yarim? (dondurulup bırakıldı) }, son 8 hafta durur
//  yedek: takvime deneme girilince o günden çıkan işler; deneme silinince geri gelir
//  is: { id, tur: 'calis' | 'deneme', ad, dk, anahtar? (ders işi), denemeTur?, sabit?, tekrar?: konu, asama?: 0-2 (aralıklı tekrar işi) }; v1.89'un haftalarında ders ve konusu olan 'tekrar' işleri de var
// Ders işinin konusu kayda yazılmaz, gösterilirken bulunur (adla): konu bitince haftanın kalanı kendiliğinden sıradakine geçer.
// Denemedeki yanlıştan kendiliğinden iş yazılmaz; konuyu öğrenci ekler (kullanıcı kararı, 2026-12-23).
// Biten işler öbürleri gibi 'gorevler' ayarında durur.

import { SINAVLAR, YKS, bakilacakMi, toplamlar } from './sinavlar.js';
import { dersBul, dersler } from './konular.js';
import { cozulmemis } from './rapor.js';

export const CEVAP = 'cevap';
export const ALANLAR = { AYT: 'Sayısal', 'AYT-EA': 'Eşit ağırlık', 'AYT-SOZ': 'Sözel', YDT: 'Dil', TYT: 'Yalnızca TYT' };
export const BITIS = { 0: 'Hiç', 1: 'Bir kısmı', 3: 'Hepsi' }; // v1.89'da 2 de vardı (Çoğu), 1 gibi sayılır
const SON_DENEME = 5;     // her türün en yeni kaç denemesine bakılır
const HAFTA_SAKLA = 8;    // eski haftalar: hangi derse ne kadar yer verildi
const PAY = 0.85;         // saatin kalanı Tekrar'daki sorulara ve aksamaya
const SORU_GUNU = 7;      // hafta kurulduktan kaç gün sonra "nasıldı?" sorulur
const KUME = 3;           // az sorulu derste bir konunun işleri kaç tane art arda gelir
const EN_AZ_DK = 20;      // bundan az yer kalan güne ders işi yazılmaz
const DENEME_DK = { TYT: 165, YDT: 120 }; // AYT'ler 180
const INCELE = { tur: 'calis', ad: 'Denemeni gir, yapamadığın soruları ekle', dk: 30, sabit: true };
// Aralıklı tekrar: bitti denen konu 1, 7 ve 21 gün sonra kısa bir soru çözümüyle yeniden gelir (Cepeda vd. 2008, Dunlosky vd. 2013).
// Her aşama bir öncekinin bittiği günden sayılır; yapılmayan tekrar sıradaki haftaya da geçer. Günde en çok bir tekrar, iki işten az olan güne hiç.
export const TEKRAR_ARALIGI = [1, 7, 21];
// Sınava giren sayısal, EA, sözel ve dil öğrencisinde ders işlerinin TYT'ye düşen payı, aya göre (ay: 1-12). Koçların ortak önerisinden
// yumuşatıldı: yaz TYT ağırlıklı, sonbaharda AYT öne geçer, ocak-mart AYT'nin en yoğun dönemi, nisan-mayısta ikisi denk.
// 11. sınıf AYT'ye giremez, konuları okulda yeni işlenir: TYT ağırlıklı kalır.
const TYT_PAYI = { 1: 0.35, 2: 0.35, 3: 0.35, 4: 0.5, 5: 0.5, 6: 0.5, 7: 0.6, 8: 0.6, 9: 0.6, 10: 0.45, 11: 0.45, 12: 0.45 };
const TYT_PAYI_11 = 0.7;
const ODAK_PAYI = 0.6; // "Tek tek bitirerek" seçilince sıradaki dersin haftadaki payı
const TEKRAR_DK = 30;  // aralıklı tekrar kısadır
const tekrarSiniri = (isSayisi) => Math.ceil(isSayisi / 4); // haftanın en çok dörtte biri tekrar olur, yeni konu yerini korusun; sığmayan sonraki haftaya kalır

// Çalışma günü gece yarısı değil bu saatte biter: 00:30'da bitirilen iş, seri ve Bugün ekranı bir önceki güne sayılır.
// YKS öğrencisi çoğu zaman gece yarısından sonra da çalışır (kullanıcı kararı, 2026-12-31). Bütün "bugün" hesapları calismaGunu'nden geçer.
export const GUN_SONU_SAAT = 4;
// Zaman damgasının ait olduğu çalışma günü
export const calismaGunu = (ms = Date.now()) => yerelGun(new Date(ms).getTime() - GUN_SONU_SAAT * 3600000); // ms: sayı ya da ISO yazısı
// Çalışma gününün başladığı an (o günün saat GUN_SONU_SAAT'i)
export const gunBaslangici = (gun) => new Date(`${gun}T${String(GUN_SONU_SAAT).padStart(2, '0')}:00:00`).getTime();

// Zaman damgasından yerel takvim günü "YYYY-AA-GG" (UTC'ye çevirince gece yarısı bir gün kaymasın)
export function yerelGun(ms) {
  const d = new Date(ms);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

export function gunEkle(tarih, n) {
  const d = new Date(tarih + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const haftaGunu = (tarih) => (new Date(tarih + 'T12:00:00Z').getUTCDay() + 6) % 7; // 0 = Pazartesi
const BIR_PAZARTESI = '2026-12-28';

export const programTurleri = (alan) => (alan === 'TYT' ? ['TYT'] : ['TYT', alan]);
const kisaAd = (tur) => tur.split('-')[0]; // AYT-EA → AYT

const bolumunMu = (d) => (b) => b.ad === d.bolum || b.ad.startsWith(`${d.ad}-`); // sözelde Tarih-1 ve Tarih-2

// Alanın bütün dersleri. soru: sınavdaki payı (aynı bölümdeki dersler konu sayısına göre bölüşür: Matematik ve Geometri)
export function programDersleri(alan) {
  return programTurleri(alan).flatMap((tur) => dersler(tur).map((d) => {
    const pay = d.konular.length / dersler(tur).filter((x) => x.bolum === d.bolum).reduce((t, x) => t + x.konular.length, 0);
    return { anahtar: `${tur}|${d.ad}`, tur, ders: d.ad, ad: alan === 'TYT' ? d.ad : `${kisaAd(tur)} ${d.ad}`, pay, bolumuMu: bolumunMu(d),
      soru: pay * SINAVLAR[tur].bolumler.filter(bolumunMu(d)).reduce((t, b) => t + b.soru, 0) };
  }));
}

const sonDenemeler = (denemeler, tur) => denemeler.filter((d) => d.tur === tur)
  .sort((a, b) => b.tarih.localeCompare(a.tarih) || b.olusturma - a.olusturma).slice(0, SON_DENEME);

// Denemelerde en çok net kaybedilen 3 ders; her türde en az 2 deneme yoksa null (o zaman kullanıcıya sorulur)
export function zorDersler(denemeler, alan) {
  const son = Object.fromEntries(programTurleri(alan).map((tur) => [tur, sonDenemeler(denemeler, tur)]));
  if (Object.values(son).some((l) => l.length < 2)) return null;
  const kayip = (d) => {
    const l = son[d.tur].map((x) => x.bolumler.filter((b) => d.bolumuMu(b) && !cozulmemis(b))).filter((b) => b.length)
      .map((bolumler) => { const t = toplamlar({ bolumler }); return t.d + t.y + t.b - t.net; });
    return l.length ? d.pay * l.reduce((t, x) => t + x, 0) / l.length : 0;
  };
  return programDersleri(alan).map((d) => ({ anahtar: d.anahtar, kayip: kayip(d) })).filter((x) => x.kayip > 0)
    .sort((a, b) => b.kayip - a.kayip).slice(0, 3).map((x) => x.anahtar);
}

// ---- Hedef ----

// Hedef sıralamadan hedef net. [başarı sırası, TYT neti, AYT neti (dilde YDT)]: 2026 YKS yerleştirmesinde o sıraya yakın programlara son yerleşen
// adayların netleri (YÖK Atlas, RehberPanda'nın "Kaç Net Gerekir" aktarımı; ~730 devlet/ücretsiz program), sıralamaya göre yumuşatıldı.
// TYT puan türü: ÖSYM 2026 puan dağılımı, diploma notu 80 varsayımıyla. Her yıl yerleştirme sonuçlarıyla yenilenmeli (SIRALAMA_YILI).
// TYT ile AYT ayrı yumuşatıldı: ikisi birlikte "tipik çift"tir. Diploma notundaki her 10 puan yaklaşık 2 TYT netine denk.
export const SIRALAMA_YILI = 2026;
const SIRALAMA_NET = {
  AYT: [[100, 116, 78], [1000, 112, 76], [5000, 104, 74.5], [10000, 100.5, 72.5], [25000, 94, 68], [50000, 86.5, 61], [100000, 76.5, 49], [200000, 62.5, 32.5], [400000, 45.5, 17]],
  'AYT-EA': [[1000, 92.5, 65.5], [5000, 80.5, 58], [10000, 76.5, 54], [25000, 69, 50.5], [50000, 65.5, 46], [100000, 60, 40], [200000, 51.5, 32], [400000, 41, 24.5]],
  'AYT-SOZ': [[1000, 60, 69.5], [5000, 53, 65], [10000, 52, 59.5], [25000, 50, 53], [50000, 45, 48.5], [100000, 40, 43.5], [200000, 35.5, 36.5], [400000, 30, 27.5]],
  YDT: [[5000, 72.5, 74], [10000, 59, 72], [25000, 46, 63], [50000, 39, 46.5]],
  TYT: [[1000, 115], [10000, 105], [50000, 91], [100000, 81], [250000, 62.5], [500000, 47], [1000000, 30]],
};
// Yaklaşık sapma: üst sıralarda dar, aşağıda geniş; sözel ve dilde TYT neti çok dağınık
const sapma = (alan, sira) => ({ tyt: ['AYT-SOZ', 'YDT'].includes(alan) ? 10 : sira <= 50000 ? 4 : 8, ayt: sira <= 50000 ? 3 : 6 });

// { tyt, ayt?, sapma: { tyt, ayt }, disinda: 'ust' | 'alt' | null (tablonun dışında, en yakın uçtaki değer verildi) } ya da null (sıralama geçersiz)
export function siralamadanNet(alan, sira) {
  const tablo = SIRALAMA_NET[alan] ?? SIRALAMA_NET.TYT;
  if (!(Number.isFinite(sira) && sira >= 1)) return null;
  const [ilk, son] = [tablo[0], tablo.at(-1)];
  const disinda = sira < ilk[0] ? 'ust' : sira > son[0] ? 'alt' : null;
  const s = Math.min(son[0], Math.max(ilk[0], sira));
  const i = Math.max(1, tablo.findIndex((x) => x[0] >= s));
  const [a, b] = [tablo[i - 1], tablo[i]];
  const t = a[0] === b[0] ? 0 : (Math.log(s) - Math.log(a[0])) / (Math.log(b[0]) - Math.log(a[0])); // sıralama logaritmik ölçekte
  const ara = (k) => Math.round((a[k] + (b[k] - a[k]) * t) * 2) / 2;
  return { tyt: ara(1), ...(a.length > 2 && { ayt: ara(2) }), sapma: sapma(alan, s), disinda };
}

const SON_HEDEF = 3; // hedefle kıyaslanan son deneme sayısı
const bolumKaybi = (d, deneme) => {
  const bolumler = deneme.bolumler.filter((b) => d.bolumuMu(b) && !cozulmemis(b));
  if (!bolumler.length) return null;
  const t = toplamlar({ bolumler });
  return d.pay * (t.d + t.y + t.b - t.net);
};
// Hedef netle son denemeler arasındaki açık. { turler: { TYT: 0-1 (açığın hedefe oranı) }, dersler: Map(anahtar → çarpan) }.
// Açık olan türde her dersin payı, son denemelerde kaçırdığı netin o dersin sorusuna oranıyla değişir (0,5 ile 2 kat):
// hedefe en ucuz yol en çok net kaybedilen dersten geçer. Hedefi ya da denemesi olmayan türe dokunulmaz (zorlanılan dersler geçerli).
export function hedefAcigi({ cevap, denemeler = [], hedefNetler = [] }) {
  const turler = {};
  const dersler = new Map();
  for (const tur of programTurleri(cevap.alan)) {
    const hedef = hedefNetler.find((x) => x.id === tur)?.net;
    const son = sonDenemeler(denemeler, tur).slice(0, SON_HEDEF);
    if (!hedef || !son.length) continue;
    const ort = son.reduce((t, d) => t + toplamlar({ bolumler: d.bolumler.filter((b) => !cozulmemis(b)) }).net, 0) / son.length;
    turler[tur] = Math.max(0, hedef - ort) / hedef;
    if (!turler[tur]) continue;
    for (const d of programDersleri(cevap.alan).filter((x) => x.tur === tur)) {
      const l = son.map((x) => bolumKaybi(d, x)).filter((x) => x !== null);
      if (l.length && d.soru) dersler.set(d.anahtar, 0.5 + 1.5 * Math.min(1, l.reduce((t, x) => t + x, 0) / l.length / d.soru));
    }
  }
  return { turler, dersler };
}

// ---- Konu takibi ----

// Konunun okulda işlenmeye başladığı ay, sınıfa göre. 0: o yıl hiç işlenmiyor. Yazmayan konuda sınır yok. Denemelerin ortak takvimi yok, ona göre sıralanamaz.
// Kaynak: MEB 2026-2027 çerçeve yıllık planları (tymm.meb.gov.tr/taslak-cerceve-planlari). 12. sınıf eski programda, 11. sınıf yeni (Maarif) programın
// ilk grubu: 2027-2028'de 12'nin tablosu da yenilenmeli. 12'de mayıs ve haziranda işlenenler sınavdan önce yetişsin diye nisan yazıldı.
// 11'de edebiyat, coğrafya ve felsefe temalara göre işlendiği için listemizdeki konulara eşlenemedi, sınır yok. Fotosentez, solunum ve dönüşümler yeni programda 9 ve 10'da bitiyor.
const OKUL_AYI = { 12: {
  Logaritma: 9, Diziler: 10, 'Dönüşüm Geometrisi': 1, 'Limit ve Süreklilik': 2, Türev: 2, İntegral: 4, 'Çemberin Analitik İncelemesi': 4,
  'Çembersel Hareket': 9, 'Basit Harmonik Hareket': 11, 'Dalga Mekaniği': 12, 'Atom Fiziği ve Radyoaktivite': 3, 'Modern Fizik': 4,
  'Kimya ve Elektrik': 9, 'Karbon Kimyasına Giriş': 12, 'Organik Bileşikler': 2, 'Enerji Kaynakları ve Bilimsel Gelişmeler': 4,
  'Nükleik Asitler ve Genetik Şifre': 9, 'Protein Sentezi': 9, 'Canlılık ve Enerji': 12, Fotosentez: 12, Kemosentez: 12,
  'Hücresel Solunum': 12, 'Bitki Biyolojisi': 3, 'Canlılar ve Çevre': 4,
}, 11: {
  // Matematik ve geometri
  Dörtgenler: 10, 'Çokgenler ve Dörtgenler': 10, Çokgenler: 11, Trigonometri: 1, Logaritma: 4, Polinomlar: 0, 'Karmaşık Sayılar': 0,
  'Toplam ve Çarpım Sembolü': 0, Diziler: 0, 'Limit ve Süreklilik': 0, Türev: 0, İntegral: 0, 'Çember ve Daire': 0,
  'Çemberin Analitik İncelemesi': 0, 'Katı Cisimler': 0,
  // Fizik
  Atışlar: 9, "Newton'un Hareket Yasaları": 10, 'Çembersel Hareket': 12, Elektrostatik: 12, 'Elektriksel Kuvvet ve Alan': 12, Manyetizma: 1,
  'Manyetizma ve Elektromanyetik İndükleme': 1, 'Alternatif Akım ve Transformatörler': 4, Optik: 4, 'Bağıl Hareket': 0, 'İtme ve Momentum': 0,
  'Tork ve Denge': 0, 'Kütle Merkezi': 0, 'Basit Makineler': 0, 'Elektriksel Potansiyel': 0, Sığaçlar: 0, 'Basit Harmonik Hareket': 0,
  'Dalga Mekaniği': 0, 'Atom Fiziği ve Radyoaktivite': 0, 'Modern Fizik': 0,
  // Kimya
  'Kimyasal Tepkimelerde Enerji': 9, 'Kimyasal Tepkimelerde Hız': 10, 'Kimyasal Tepkimelerde Denge': 12, 'Asitler, Bazlar ve Tuzlar': 2,
  'Asit - Baz Dengesi': 2, 'Çözünürlük Dengesi': 4, 'Enerji Kaynakları ve Bilimsel Gelişmeler': 5, 'Kimya Her Yerde': 0, 'Kimya ve Elektrik': 0,
  'Karbon Kimyasına Giriş': 0, 'Organik Bileşikler': 0,
  // Biyoloji
  'Sinir Sistemi': 10, 'Duyu Organları': 10, 'Destek ve Hareket Sistemi': 12, 'Endokrin Sistem': 4, 'Dolaşım ve Bağışıklık Sistemi': 4,
  'Solunum Sistemi': 4, 'Boşaltım Sistemi': 5, 'Hücre Bölünmeleri': 0, Üreme: 0, Kalıtım: 0, 'Üreme Sistemi ve Embriyonik Gelişim': 0,
  'Nükleik Asitler ve Genetik Şifre': 0, 'Protein Sentezi': 0, 'Bitki Biyolojisi': 0, 'Canlılar ve Çevre': 0,
  // Tarih (İnkılap Tarihi 12'nin dersi)
  'Osmanlı Duraklama ve Gerileme Dönemi': 9, 'Yeni ve Yakın Çağda Avrupa': 11, 'Osmanlı Dağılma Dönemi': 12,
  'XX. Yüzyıl Başlarında Osmanlı Devleti': 4, 'XX. Yüzyıl Başlarında Osmanlı ve Dünya': 4, 'Kurtuluş Savaşı Hazırlık Dönemi': 0,
  'Kurtuluş Savaşı Muharebeler': 0, 'Atatürk İlkeleri ve İnkılaplar': 0, 'Atatürk Dönemi Dış Politika': 0,
  'I. Dünya Savaşı ve Milli Mücadeleye Hazırlık': 0, 'Kurtuluş Savaşı ve Antlaşmalar': 0, 'Atatürkçülük ve Türk İnkılabı': 0,
  'Atatürk Dönemi Türk Dış Politikası': 0, 'İki Savaş Arası Dönem ve II. Dünya Savaşı': 0, 'Soğuk Savaş Dönemi': 0,
  'Yumuşama Dönemi ve Sonrası': 0, 'Küreselleşen Dünya': 0,
} };
// 11. sınıfım diyen temmuzda 12. sınıf, sonraki temmuzda mezun sayılır; cevap yenilenmeden programı eski sınıfta kalmasın.
// okulYili: cevabın verildiği öğretim yılının başı. v1.99 ve öncesinde yazılmıyordu, hepsi 2026
export const okulYili = (gun) => Number(gun.slice(0, 4)) - (Number(gun.slice(5, 7)) < 7 ? 1 : 0);
export function sinifiGuncelle(cevap, gun) {
  if (!cevap.sinif) return cevap;
  const eski = cevap.okulYili ?? 2026;
  const yil = Math.max(eski, okulYili(gun)); // saati geri kalmış cihaz yılı geri almasın
  const siniflar = ['11', '12', 'mezun'];
  const gecen = yil - eski;
  return { ...cevap, sinif: siniflar[Math.min(2, siniflar.indexOf(cevap.sinif) + gecen)], okulYili: yil };
}
const okulSirasi = (ay) => (ay + 5) % 12; // yıl temmuzda başlar, haziranda biter
const okuldaIslendi = (cevap, konu, gun) => {
  const ay = OKUL_AYI[cevap.sinif]?.[konu];
  return ay === undefined || (ay > 0 && okulSirasi(ay) <= okulSirasi(Number(gun.slice(5, 7))));
};

const dersKonulari = (anahtar) => dersBul(...anahtar.split('|'))?.konular ?? [];

// 0 bakmadım, 1 biraz, 2 bitti; null: öğrenci bu dersin konularını işaretlememiş. anahtar: 'AYT|Fizik'
export function konuDurumu(cevap, anahtar, konu) {
  const ders = cevap?.bitis[anahtar];
  if (ders === 3) return 2;
  if (ders === 0 && cevap.sinif) return 0; // sınıfı olmayan v1.89 cevabında 0 "Az" demekti
  const durum = cevap?.durum ?? {};
  return Object.keys(durum).some((k) => k.startsWith(`${anahtar}|`)) ? durum[`${anahtar}|${konu}`] ?? 0 : null;
}

// Dersin sıradaki konusu: önce öne alınan, sonra listedeki ilk bitmemiş. '' = çalışılacak konu kalmadı, null = bilinmiyor
export function siradakiKonu(cevap, anahtar, gun) {
  const durum = (k) => konuDurumu(cevap, anahtar, k);
  const acik = dersKonulari(anahtar).filter((k) => durum(k) !== 2);
  const one = acik.filter((k) => cevap.one?.includes(`${anahtar}|${k}`))
    .sort((a, b) => cevap.one.indexOf(`${anahtar}|${a}`) - cevap.one.indexOf(`${anahtar}|${b}`))[0];
  if (one) return one;
  if (acik.some((k) => durum(k) === null)) return null;
  return acik.find((k) => durum(k) === 1 || okuldaIslendi(cevap, k, gun)) ?? '';
}

// "Konu bitti mi?" cevabı (1 ya da 2). Dersin bütün konuları bitince ders de biter. Konuları işaretlenmemiş derste yalnızca öne alınan düşer.
// gun verilirse bitti denen konunun günü yazılır, aralıklı tekrar oradan sayılır (bittiYaz)
export function konuIsaretle(cevap, anahtar, konu, yeni, gun = null) {
  const one = (cevap.one ?? []).filter((k) => yeni !== 2 || k !== `${anahtar}|${konu}`);
  cevap = bittiYaz(cevap, `${anahtar}|${konu}`, yeni === 2 ? gun : null);
  if (konuDurumu(cevap, anahtar, konu) === null) return { ...cevap, one };
  const durum = Object.fromEntries(Object.entries(cevap.durum ?? {}).filter(([k]) => !k.startsWith(`${anahtar}|`)));
  const konular = dersKonulari(anahtar);
  const yeniDurum = (k) => (k === konu ? yeni : konuDurumu(cevap, anahtar, k));
  for (const k of konular) if (yeniDurum(k)) durum[`${anahtar}|${k}`] = yeniDurum(k);
  return { ...cevap, one, durum, bitis: { ...cevap.bitis, [anahtar]: konular.every((k) => yeniDurum(k) === 2) ? 3 : 1 } };
}

// Konunun bittiği gün; null ise silinir (konu yeniden "biraz" oldu)
function bittiYaz(cevap, k, gun) {
  const { [k]: _, ...kalan } = cevap.bittiGun ?? {};
  const bittiGun = gun ? { ...kalan, [k]: gun } : kalan;
  if (!Object.keys(bittiGun).length) { const { bittiGun: __, ...c } = cevap; return c; }
  return { ...cevap, bittiGun };
}

// İki cihazda ayrı ayrı işaretlenen konular (hesap.js birlestir). taban: ikisinin en son aynı olduğu cevap; sonuc: alan, saat gibi
// öteki cevapların alındığı taraf. Aynı konu iki yerde de değiştiyse bu cihazdaki (yerel) kalır.
export function konulariBirlestir(taban, yerel, uzak, sonuc) {
  const kayit = (c, anahtar) => JSON.stringify([c.bitis[anahtar],
    Object.entries(c.durum ?? {}).filter(([k]) => k.startsWith(`${anahtar}|`)).sort(([a], [b]) => (a < b ? -1 : 1))]);
  const bitis = {};
  const durum = {};
  const al = (c, anahtar) => {
    if (c.bitis[anahtar] !== undefined) bitis[anahtar] = c.bitis[anahtar];
    for (const [k, v] of Object.entries(c.durum ?? {})) if (k.startsWith(`${anahtar}|`)) durum[k] = v;
  };
  for (const anahtar of new Set([uzak, yerel].flatMap((c) => [...Object.keys(c.bitis), ...Object.keys(c.durum ?? {}).map((k) => k.split('|', 2).join('|'))]))) {
    const [t, y, u] = [taban, yerel, uzak].map((c) => kayit(c, anahtar));
    const konular = dersKonulari(anahtar);
    const bilinmiyor = (c) => !konular.length || konuDurumu(c, anahtar, konular[0]) === null;
    if (y === t || u === t || y === u || bilinmiyor(yerel) || bilinmiyor(uzak)) {
      al(y === t || (u !== t && bilinmiyor(yerel) && !bilinmiyor(uzak)) ? uzak : yerel, anahtar);
      continue;
    }
    const yeni = konular.map((k) => {
      const [kt, ky, ku] = [taban, yerel, uzak].map((c) => konuDurumu(c, anahtar, k) ?? 0);
      return ky === kt ? ku : ky;
    });
    konular.forEach((k, i) => { if (yeni[i]) durum[`${anahtar}|${k}`] = yeni[i]; });
    bitis[anahtar] = yeni.every((x) => x === 2) ? 3 : yeni.some(Boolean) ? 1 : 0;
  }
  // Öne alınanlar ve "öne alma" denenler: iki yerde eklenen de çıkarılan da geçerli
  const liste = (ad) => {
    const [t, y, u] = [taban, yerel, uzak].map((c) => c[ad] ?? []);
    return [...new Set([...y, ...u])].filter((k) => (y.includes(k) && u.includes(k)) || !t.includes(k));
  };
  // Bitti günleri: iki taraftakiler birleşir, aynı konuda daha yeni gün kalır; artık bitmemiş konununki düşer
  const gunler = {};
  for (const c of [uzak, yerel]) for (const [k, g] of Object.entries(c.bittiGun ?? {})) if (!(gunler[k] >= g)) gunler[k] = g;
  const { bittiGun: _, ...temiz } = sonuc;
  const birlesik = { ...temiz, bitis, durum, one: liste('one'), gec: liste('gec') };
  for (const k of Object.keys(gunler)) {
    const [tur, ders, konu] = k.split('|');
    if ([0, 1].includes(konuDurumu(birlesik, `${tur}|${ders}`, konu))) delete gunler[k];
  }
  return { ...birlesik, ...(Object.keys(gunler).length && { bittiGun: gunler }) };
}

export const oneAl = (cevap, konu) => ({ ...cevap, one: [konu, ...(cevap.one ?? []).filter((k) => k !== konu)] });

// Bitmemiş ama soruları eklenen son iki denemenin ikisinde de yapılamamış konular ('AYT|Matematik|Türev'): "öne alalım mı" diye sorulur.
// Yalnızca bu hafta işi olan derste sorulur; öbürlerinde öne almak bir şey değiştirmez.
export function oneAlinacaklar({ cevap, denemeler, sorular, kayitlar, biten }, gun) {
  const { hafta } = programDurumu(kayitlar, biten, gun);
  if (!hafta) return [];
  const dersleri = new Set(isleri(hafta).filter((x) => x.anahtar && !biten[x.id]).map((x) => x.anahtar));
  sorular = sorular.filter((s) => !bakilacakMi(s));
  const sorulu = new Set(sorular.map((s) => s.denemeId));
  return programTurleri(cevap.alan).flatMap((tur) => {
    const [son, onceki] = sonDenemeler(denemeler.filter((d) => sorulu.has(d.id)), tur)
      .map((d) => new Set(sorular.filter((s) => s.denemeId === d.id && s.hataTuru !== 'dikkat').map((s) => `${tur}|${s.ders}|${s.konu}`)));
    return onceki ? [...son].filter((k) => onceki.has(k)) : [];
  }).filter((k) => {
    const [tur, ders, konu] = k.split('|');
    const anahtar = `${tur}|${ders}`;
    const durum = konuDurumu(cevap, anahtar, konu);
    return dersleri.has(anahtar) && dersKonulari(anahtar).includes(konu) && (durum === 1 || (durum === 0 && okuldaIslendi(cevap, konu, gun)))
      && ![...(cevap.one ?? []), ...(cevap.gec ?? [])].includes(k) && siradakiKonu(cevap, anahtar, gun) !== konu;
  });
}

// Bütün konuları bitti mi. Kalanı okulda daha işlenmediği için iş yazılmayan ders bitmiş sayılmaz
const dersBitti = (cevap, anahtar) => dersKonulari(anahtar).length > 0 && dersKonulari(anahtar).every((k) => konuDurumu(cevap, anahtar, k) === 2);

// Ders işine konusunu yazar. Biten işte o gün çalışılan konu durur (gorevler'deki konu).
// Çalışılacak konu kalmadıysa: bütün konuları biten derse branş denemesi (tur 'soru': süre, doğru ve yanlış sorulur), öbürüne karışık test
// bransi: branş denemesi olabilecek işler (bransIsleri)
function adla(x, cevap, biten, gun, bransi) {
  if (x.tekrar) return x; // aralıklı tekrar işinin konusu kendi adında yazar
  const konu = !x.anahtar || !cevap ? null : biten[x.id] ? biten[x.id].konu : siradakiKonu(cevap, x.anahtar, gun);
  if (konu == null) return x;
  const brans = !konu && (biten[x.id] ? biten[x.id].dogru !== undefined : bransi.has(x.id) && dersBitti(cevap, x.anahtar));
  return { ...x, calisilan: konu, ...(brans && { tur: 'soru' }),
    ad: `${x.ad.split(': ')[0]}: ${konu ? konu + (x.ad.endsWith(AYNI) ? ', soru çöz' : '') : brans ? BRANS : TEST}` };
}

// Bir günde aynı dersten en çok bir branş denemesi: o gün bitmişi varsa hiç, yoksa ilk iş; kalanı karışık test
const bransIsleri = (hafta, biten) => new Set((hafta?.gunler ?? []).flatMap((g) => {
  const dersi = new Set(g.gorevler.filter((x) => biten[x.id]?.dogru !== undefined).map((x) => x.anahtar));
  return g.gorevler.filter((x) => x.anahtar && !x.tekrar && !biten[x.id] && !dersi.has(x.anahtar) && dersi.add(x.anahtar)).map((x) => x.id);
}));

// YKS'deki sınava giren mi: 11. sınıf girmez, o temmuzda 12'ye geçen de girmemiştir (sinifiGuncelle)
const sinavaGirer = ({ sinif, okulYili: yil = 2026 }) => sinif !== '11' && !(sinif === '12' && yil >= Number(YKS[0].slice(0, 4)));
const SINAV_ONCESI = gunEkle(YKS[0], -1);
const sonSinav = (cevap) => YKS[cevap.alan === 'TYT' ? 0 : 1];
// Sınavdan önceki gün, sınav günleri ve o haftanın kalanı boştur; sınavdan sonra program kendiliğinden sürmez,
// öğrenci yeniden kurarsa (haftası sınavdan sonra başlar) normal çalışır. basi: haftanın ilk günü
const sinavBosu = (cevap, tarih, basi) => sinavaGirer(cevap) && basi <= sonSinav(cevap) && tarih >= SINAV_ONCESI;
// 'yarin': yarın sınav, 'gun': bugün sınav, 'bitti': sınav geçti ve program yeniden kurulmadı, null: hiçbiri
const sinavDurumu = (cevap, son, gun) => (!sinavaGirer(cevap) || gun < SINAV_ONCESI || (son && son.id > sonSinav(cevap)) ? null
  : gun < YKS[0] ? 'yarin' : gun <= sonSinav(cevap) ? 'gun' : son ? 'bitti' : null);

function hedefeGore(p, turler, alan) {
  if (p === null || turler.TYT === undefined || turler[alan] === undefined) return p;
  const [t, a] = [p * (1 + 2 * turler.TYT), (1 - p) * (1 + 2 * turler[alan])];
  return Math.min(p + 0.15, Math.max(p - 0.15, t / (t + a)));
}

// Ders işlerinde TYT'nin payı; TYT öğrencisinde, sınava girmeyen 12'lide ya da sınavdan sonra null (soru sayısına göre kalır)
function turPayi(cevap, gun) {
  if (cevap.alan === 'TYT') return null;
  if (cevap.sinif === '11') return TYT_PAYI_11;
  if (cevap.sinif && !sinavaGirer(cevap)) return null;
  return TYT_PAYI[Number(gun.slice(5, 7))];
}

const haftalar = (kayitlar) => kayitlar.filter((k) => k.id !== CEVAP).sort((a, b) => a.id.localeCompare(b.id));
const isleri = (hafta) => hafta.gunler.flatMap((g) => g.gorevler.map((x) => ({ ...x, tarih: g.tarih })));
const bugunBittiMi = (x, biten, gun) => !!biten[x.id] && calismaGunu(new Date(biten[x.id].bitti).getTime()) === gun;

// Bugün gösterilecekler. donuk: dondurulduysa dönüş günü; dinlenme: bugüne 0 saat seçilmiş; kacan: önceki günlerin yapılmayanları (birikmez, "Haftayı toparla" ile dağıtılır);
// sinav: sınavdan önceki gün, sınav günü ya da sonrası (sinavDurumu), o zaman hafta da soru da yoktur; haftaSor: 7 gün doldu, yenisi kurulmadan önce nasıl geçtiği sorulur; tekrarlar: konu tekrarı işleri (tekrar.js konuTekrarlari için)
export function programDurumu(kayitlar, biten, gun) {
  const cevap = kayitlar.find((k) => k.id === CEVAP);
  const acik = !!cevap && !cevap.kapali;
  const donuk = acik && cevap.don > gun ? cevap.don : null; // dondurulmuşken hafta yoktur: iş, kaçan ve hafta sorusu çıkmaz
  const hepsi = haftalar(kayitlar);
  const son = hepsi.filter((h) => h.id <= gun).at(-1);
  const sinav = acik && !donuk ? sinavDurumu(cevap, son, gun) : null;
  const hafta = acik && !donuk && !sinav && son && gun < gunEkle(son.id, 7) ? son : null;
  const simdiki = hafta ? isleri(hafta) : [];
  const simdikiler = new Set(simdiki.map((x) => x.id));
  const bugunBitti = (x) => bugunBittiMi(x, biten, gun);
  const bransi = bransIsleri(hafta, biten);
  const goster = (x) => ({ ...adla(x, cevap, biten, gun, bransi), program: true, kalan: x.tarih < gun ? x.tarih : null });
  return {
    cevap, acik, donuk, sinav, dinlenme: acik && (!!sinav || !cevap.saat[haftaGunu(gun)]), hafta, onceki: hafta ? null : son ?? null,
    bugunku: [...hepsi.filter((h) => h !== hafta).flatMap(isleri).filter((x) => x.tarih <= gun && bugunBitti(x)),
      ...simdiki.filter((x) => x.tarih === gun || (x.tarih < gun && bugunBitti(x)))].map(goster),
    kacan: simdiki.filter((x) => x.tarih < gun && !biten[x.id]).map(goster),
    sonraki: (hafta?.gunler ?? []).filter((g) => g.tarih > gun && g.gorevler.length)
      .map((g) => ({ tarih: g.tarih, gorevler: g.gorevler.map((x) => ({ ...adla(x, cevap, biten, gun, bransi), program: true })) })),
    haftaSor: acik && !hafta && !donuk && !sinav,
    tekrarlar: hepsi.flatMap(isleri).filter((x) => x.tur === 'tekrar' && (biten[x.id] || simdikiler.has(x.id))),
  };
}

// "Nasıldı?" sorusu bir gün cevapsız kaldıysa yeni hafta "Tamdı" denmiş gibi kendiliğinden kurulur (kullanıcı kararı, 2026-12-30).
// Hangi günden başlayacağını döner, gerekmiyorsa null. Yalnızca dün açılmadıysa dünden başlar: dünün işleri kaçmış sayılır, seri geri getirilebilir.
export function gecikenHafta({ haftaSor, onceki, cevap }, gun) {
  if (!haftaSor || !onceki || gun < gunEkle(onceki.id, SORU_GUNU + 1)) return null;
  const dun = gunEkle(gun, -1);
  return dun === gunEkle(onceki.id, SORU_GUNU + 1) && cevap.saat[haftaGunu(dun)] ? dun : gun;
}

// Hafta dolmuş, sorunun günü de geçmiş ama uygulama açılmadığı için yenisi kurulmamış çalışma günü: seride kaçmış sayılır
export function programsizGun(kayitlar, biten, gun) {
  const { haftaSor, onceki, cevap } = programDurumu(kayitlar, biten, gun);
  return haftaSor && !!onceki && gun > gunEkle(onceki.id, SORU_GUNU) && !!cevap.saat[haftaGunu(gun)];
}

// ---- Kurma ----

const denemeDk = (tur) => DENEME_DK[tur] ?? 180;
// Haftada tek deneme çözen de TYT ile AYT'yi sırayla çözsün
const sonrakiTur = (turler, son) => turler[(turler.indexOf(son) + 1) % turler.length];
const sonDenemeTuru = (isler) => isler.filter((x) => x.denemeTur).at(-1)?.denemeTur;
const yuvarla = (dk) => Math.min(120, Math.max(15, Math.round(dk / 5) * 5));

// Bir günün yeri: { sabit: değişmez işler, adet: kaç iş daha sığar, dk: her biri }.
// gunluk: her günkü paragraf ve problemin süresi, dk; takvimli: o gün takvimde deneme var; ev: evde çözülecek denemenin türü; bitenler: o gün zaten bitirilenler; girildi: denemesi girilmiş
// kalanDk: gece yarısına kalan süre; akşam kurulan program bugüne tam gün yazmasın
function gunKur(cevap, tarih, { gunluk = 0, takvimli = false, ev = null, bitenler = [], girildi = false, kalanDk = Infinity }) {
  const saat = Math.max(0, Math.min(cevap.saat[haftaGunu(tarih)] * 60, kalanDk + bitenler.reduce((t, x) => t + x.dk, 0)) - gunluk);
  let sabit = [];
  let adet;
  let dk;
  if (takvimli) {
    sabit = [INCELE];
    adet = saat >= 120 ? 1 : 0;
    dk = 45;
  } else if (ev) {
    const sure = denemeDk(ev);
    sabit = [{ tur: 'deneme', denemeTur: ev, ad: `${kisaAd(ev)} denemesi çöz`, dk: sure, sabit: true }, INCELE];
    const kalan = saat - sure - INCELE.dk;
    adet = kalan >= 45 ? 1 : 0;
    dk = yuvarla(Math.min(60, kalan));
  } else {
    const net = Math.min(saat, saat * PAY * cevap.carpan); // "Azdı" ne kadar denirse densin öğrencinin verdiği saati aşmaz
    adet = saat < EN_AZ_DK ? 0 : net < 40 ? 1 : Math.min(4, Math.max(2, Math.round(net / 50)));
    dk = yuvarla(net / (adet || 1));
  }
  const yapilan = (g) => (g === INCELE ? girildi : bitenler.some((x) => x.ad === g.ad));
  return { tarih, takvimli, dk, isler: [], sabit: sabit.filter((g) => !yapilan(g)), adet: Math.max(0, adet - bitenler.filter((g) => !g.sabit).length) };
}

// O günün "Denemeni gir" işi bitmiş mi; bugüne taşınmış bir başkası bitip kendisi duruyor olabilir
function girildiMi(g, biten) {
  const l = [...(g?.gorevler ?? []), ...(g?.yedek ?? [])].filter((x) => x.ad === INCELE.ad);
  return l.length > 0 && l.every((x) => biten[x.id]);
}

// Evde çözülmüş ama daha girilmemiş deneme var mı; işi bugüne geçer. Takvimdeki denemeyi Bugün'deki "Yarım kalanlar" hatırlatır.
const girilecekVar = (hafta, { biten, denemeler }, gun) => !!hafta && hafta.gunler.some((g) => g.tarih <= gun && !g.deneme
  && g.gorevler.some((x) => x.ad === INCELE.ad && !biten[x.id]) && !g.gorevler.some((x) => x.denemeTur && !biten[x.id])
  && !denemeler.some((d) => d.tarih === g.tarih));

// Deneme günü seçilen günün saati denemeye ve incelemesine yetiyor mu; yetmeyen güne (0 saatlik dinlenme günü de) 3 saatlik deneme yazılmaz.
// Hiçbir güne saat yazmayan yalnızca deneme istiyordur, onun programı boş kalmasın
const denemeyeYeter = (cevap, tarih, tur, gunlukDk = 0) => !cevap.saat.some(Boolean) || cevap.saat[haftaGunu(tarih)] * 60 - gunlukDk >= denemeDk(tur) + INCELE.dk; // haftayiToparla da böyle

// O gün evde çözülecek deneme: sıradaki tür, saate sığmıyorsa sığan öteki; hiçbiri sığmıyorsa undefined
const sigacakTur = (cevap, tarih, siradaki, gunlukDk, kalan = Infinity) => [siradaki, ...programTurleri(cevap.alan)]
  .find((tur) => kalan >= denemeDk(tur) && denemeyeYeter(cevap, tarih, tur, gunlukDk));
// Seçilen deneme günlerinden saati hiçbir denemeye yetmeyenler (0: Pazartesi)
export const yetmeyenDenemeGunleri = (cevap, gunlukDk) => cevap.denemeGunleri.filter((i) => !sigacakTur(cevap, gunEkle(BIR_PAZARTESI, i), 'TYT', gunlukDk));

// Evde çözülüp girilmemiş deneme için "Denemeni gir" ilk güne eklenir; günün yükü artmasın diye bir ders işi yer açar (tek işlik gün hariç)
function inceleEkle(g) {
  g.sabit.push(INCELE);
  if (g.adet >= 2) g.adet--;
}

// Aralıklı tekrarı gelen konular, en erkenden: [{ anahtar, konu, asama, gun: gelebileceği ilk gün }].
// Aşama, bitti gününden sonra bitirilen tekrarlardan sayılır (biten: { bitti, tekrar: 'AYT|Fizik|Atışlar', asama }); haftalardan sayılsa
// eski haftalar silinince (HAFTA_SAKLA) tekrarlar baştan başlardı. Konu yeniden "biraz" denirse tekrarı düşer
export function gelenTekrarlar(cevap, biten, gun) {
  return Object.entries(cevap.bittiGun ?? {}).flatMap(([k, bitti]) => {
    const [tur, ders, konu] = k.split('|');
    const anahtar = `${tur}|${ders}`;
    if ([0, 1].includes(konuDurumu(cevap, anahtar, konu)) || !dersKonulari(anahtar).includes(konu)) return [];
    const yapilan = Object.values(biten).filter((b) => b.tekrar === k && b.asama >= 0 && calismaGunu(b.bitti) >= bitti);
    const asama = yapilan.reduce((m, b) => Math.max(m, b.asama + 1), 0);
    if (asama >= TEKRAR_ARALIGI.length) return [];
    const son = asama ? yapilan.filter((b) => b.asama === asama - 1).map((b) => calismaGunu(b.bitti)).sort().at(-1) : bitti;
    return [{ anahtar, konu, asama, gun: gunEkle(son, TEKRAR_ARALIGI[asama]) }];
  }).filter((t) => t.gun <= gunEkle(gun, 6)).sort((a, b) => a.gun.localeCompare(b.gun) || a.konu.localeCompare(b.konu));
}

// Gelen tekrarları günlere koyar: gününde ya da ilk uygun günde, günde en çok bir tane, iki işten az olan güne hiç (yeni konu yerini korusun)
// bugun: hafta dünden kurulsa da tekrar geçmiş güne yazılmaz
function tekrarlariYerlestir(gunler, cevap, biten, gun, bugun) {
  const dersler = programDersleri(cevap.alan);
  let yer = tekrarSiniri(gunler.reduce((t, g) => t + g.adet, 0));
  for (const t of gelenTekrarlar(cevap, biten, gun)) {
    const ders = dersler.find((d) => d.anahtar === t.anahtar);
    const g = ders && yer > 0 && gunler.find((x) => x.tarih >= t.gun && x.tarih >= bugun && x.adet >= 2 && !x.isler.some((y) => y.tekrar));
    if (!g) continue;
    g.isler.push({ tur: 'calis', anahtar: t.anahtar, tekrar: t.konu, asama: t.asama, ad: `${ders.ad}: ${t.konu} tekrarı, karışık soru çöz`, dk: Math.min(TEKRAR_DK, g.dk) });
    g.adet--;
    yer--;
  }
}

// Hafta sürerken bitti denen konunun tekrarı o haftaya girer: gününde ya da sonraki ilk günde, yapılmamış bir ders işinin (günün sonuncusu) yerine.
// Günün yükü değişmez; bugünün işlerine dokunulmaz (seri). liste: 'program' ayarı. Değişen haftayla listeyi döner.
export function tekrarlariEkle(liste, biten, gun, damga = Date.now().toString(36)) {
  const cevap = liste.find((k) => k.id === CEVAP);
  const { hafta } = cevap ? programDurumu(liste, biten, gun) : {};
  if (!hafta) return liste;
  const kimlik = kimlikci(`t${damga}`);
  const dersler = programDersleri(cevap.alan);
  const gunler = hafta.gunler.map((g) => ({ ...g, gorevler: [...g.gorevler] }));
  let yer = tekrarSiniri(isleri(hafta).filter((x) => x.anahtar).length) - isleri(hafta).filter((x) => x.tekrar).length;
  const bekleyen = new Set([...isleri(hafta), ...hafta.gunler.flatMap((g) => g.yedek ?? [])].filter((x) => x.tekrar && !biten[x.id]).map((x) => `${x.anahtar}|${x.tekrar}`));
  for (const t of gelenTekrarlar(cevap, biten, gun)) {
    const ders = dersler.find((d) => d.anahtar === t.anahtar);
    if (!ders || yer <= 0 || bekleyen.has(`${t.anahtar}|${t.konu}`)) continue;
    const yerine = (g) => g.gorevler.filter((x) => x.anahtar && !x.tekrar && !x.sabit && !biten[x.id]);
    const g = gunler.find((x) => x.tarih > gun && x.tarih >= t.gun && !x.deneme && yerine(x).length >= 2 && !x.gorevler.some((y) => y.tekrar));
    if (!g) continue;
    const eski = yerine(g).at(-1);
    g.gorevler[g.gorevler.indexOf(eski)] = { id: kimlik(), tur: 'calis', anahtar: t.anahtar, tekrar: t.konu, asama: t.asama, ad: `${ders.ad}: ${t.konu} tekrarı, karışık soru çöz`, dk: Math.min(TEKRAR_DK, eski.dk) };
    yer--;
    bekleyen.add(`${t.anahtar}|${t.konu}`);
  }
  return liste.map((k) => (k.id === hafta.id ? { ...hafta, gunler } : k));
}

// Kuyruktaki işleri sırasını bozmadan günlere eşit dağıtır, boş kalan yeri doldur(o günün işleri) ile tamamlar
function yerlestir(gunler, kuyruk, doldur = () => null) {
  let kalanGun = gunler.filter((g) => g.adet).length;
  let kalanYer = gunler.reduce((t, g) => t + g.adet, 0);
  for (const g of gunler.filter((x) => x.adet)) {
    kalanYer -= g.adet;
    let pay = Math.max(Math.ceil(kuyruk.length / kalanGun--), kuyruk.length - kalanYer);
    for (let i = 0; i < g.adet; i++) {
      const is = pay-- > 0 && kuyruk.length ? kuyruk.shift() : doldur(g.isler);
      if (is) g.isler.push({ ...is, dk: is.tekrar ? Math.min(TEKRAR_DK, g.dk) : g.dk });
    }
  }
}

export const BRANS = 'branş denemesi çöz'; // odak.js bransMi adından tanır; kayda TEST yazılır, gösterilirken bu olur (adla)
const TEST = 'karışık test çöz';
const DEVAM = 'kaldığın konudan devam et';
const AYNI = 'aynı konudan soru çöz'; // o gün aynı dersin ikinci işi (gunYaz)

// Günleri dersler doldurur: sınavdaki soru sayısı, zorlanılan ders ve bitmemiş konu ağırlığı artırır.
// Son haftalarda (gecmis: o haftaların işleri) payından az yer almış ders önce gelir; az sorulu dersler böylece birkaç haftada bir sıraya girer.
// Az sorulu derse haftada bir iş düşer, üç işlik konu bir aya yayılırdı: başlayan konu birkaç iş art arda sürer (KUME),
// sonra sıra ötekilere geçer. Payını KUME işten çok aşan ders öne geçmez, haftanın en çok yarısı böyle dolar: yarım kalan konu
// ne kadar çok olursa olsun Matematik ve Türkçe yerini korur. konuIsi: sıradaki konuya yapılan ve şimdi yazılan işler. haftalik: haftada kaç ders işi olduğu
// buHafta: haftanın yalnızca bir günü yeniden yazılıyorsa öbür günlerin işleri
function dersDoldurucu({ cevap, denemeler, biten, hedefNetler }, gecmis, gun, haftalik, buHafta = []) {
  const zor = zorDersler(denemeler, cevap.alan) ?? cevap.zor;
  const acik = hedefAcigi({ cevap, denemeler, hedefNetler });
  let havuz = programDersleri(cevap.alan).map((d) => {
    const konu = siradakiKonu(cevap, d.anahtar, gun);
    const bitti = konu === '';
    const carpan = acik.dersler.get(d.anahtar) ?? (zor.includes(d.anahtar) ? 2 : 1); // hedefi olan türde açığa göre, yoksa zorlanılan ders
    return { ...d, bitti, sayi: 0, konuIsi: konu ? gecmis.filter((g) => g.anahtar === d.anahtar && biten[g.id]?.konu === konu).length : 0, agirlik: d.soru * carpan * (bitti ? 0.6 : 1) };
  });
  // TYT ile AYT arasındaki pay soru sayısından değil döneme göre (TYT_PAYI): soru sayısına bakılsa sayısalcının haftasının %60'ı TYT olurdu.
  // İki türde de hedef varsa, hedefine daha uzak olan tür en çok 15 puan daha fazla pay alır
  const tytPayi = hedefeGore(turPayi(cevap, gun), acik.turler, cevap.alan);
  if (tytPayi !== null) {
    const top = (tyt) => havuz.filter((d) => (d.tur === 'TYT') === tyt).reduce((t, d) => t + d.agirlik, 0);
    const [t, a] = [top(true), top(false)];
    if (t && a) for (const d of havuz) d.agirlik *= d.tur === 'TYT' ? tytPayi / t : (1 - tytPayi) / a;
  }
  // "Tek tek bitirerek": en ağır yarım ders haftanın yaklaşık %60'ını alır, kalanı öbür derslere; hepsi tek derse giderse öbürleri unutulur
  const odak = cevap.tarz === 'tek' ? havuz.filter((d) => !d.bitti).sort((a, b) => b.agirlik - a.agirlik)[0] : undefined;
  for (const g of gecmis) for (const d of havuz) if (d.anahtar === g.anahtar) d.sayi++;
  // Odak dersin ve TYT ile AYT'nin payı yalnızca bu haftanın içinde tutulur. Geçmiş haftalardan sayılsa, pay değişince (ay, tarz, biten odak ders)
  // eski haftaların farkı kapanana kadar haftalarca hiç TYT ya da hiç AYT yazılmazdı. Geçmiş yalnızca türün kendi dersleri arasında sayılır
  const kalanlar = havuz.filter((d) => d !== odak);
  const topla = (l, ne = 'agirlik') => l.reduce((t, d) => t + d[ne], 0);
  const gruplar = (tytPayi === null ? [kalanlar] : [kalanlar.filter((d) => d.tur === 'TYT'), kalanlar.filter((d) => d.tur !== 'TYT')])
    .filter((l) => l.length).map((dersler) => ({ dersler, pay: topla(dersler) / (topla(kalanlar) || 1) * (odak ? 1 - ODAK_PAYI : 1), oncelik: 0 }));
  for (const g of gruplar) g.oncelik = odak ? 0 : Math.round(haftalik * g.pay / 2);
  if (odak) gruplar.unshift({ dersler: [odak], pay: ODAK_PAYI, oncelik: 0 });
  for (const g of gruplar) g.sayi = buHafta.filter((x) => g.dersler.some((d) => d.anahtar === x.anahtar)).length;
  // Eskiden payından çok yer almış ders (odağı bırakılan) en çok KUME iş geriden gelir, haftalarca programdan düşmez
  for (const g of gruplar) {
    const [agirlik, sayi] = [topla(g.dersler), topla(g.dersler, 'sayi')];
    for (const d of g.dersler) if (d.agirlik < agirlik) d.sayi = Math.min(d.sayi, d.agirlik / (agirlik - d.agirlik) * (sayi - d.sayi) + KUME);
  }
  let n = topla(gruplar, 'sayi');
  return (gunIsleri) => {
    n++;
    const g = gruplar.reduce((a, b) => (b.pay * n - b.sayi > a.pay * n - a.sayi + 1e-9 ? b : a));
    const [agirlik, sayi] = [topla(g.dersler), topla(g.dersler, 'sayi') + 1];
    const eksik = (d) => d.agirlik / agirlik * sayi - d.sayi;
    const yarim = (d) => !d.bitti && d.agirlik / agirlik * g.pay * haftalik < KUME && d.konuIsi % KUME > 0 && eksik(d) > -KUME;
    const farkli = g.dersler.filter((d) => !gunIsleri.some((x) => x.anahtar === d.anahtar));
    const d = (g.oncelik > 0 && farkli.find(yarim)) || (farkli.length ? farkli : g.dersler).reduce((a, b) => (eksik(b) > eksik(a) + 1e-9 ? b : a));
    if (yarim(d)) g.oncelik--;
    g.sayi++;
    d.sayi++;
    d.konuIsi++;
    return { tur: 'calis', anahtar: d.anahtar, ad: `${d.ad}: ${d.bitti ? TEST : DEVAM}` };
  };
}

// eskiler: o günün bitmiş işleri. Sıradan ders işinin adı burada kesinleşir: gün içinde aynı dersten ikinciyse soru çözmektir.
function gunYaz(g, eskiler, kimlik) {
  const gorulen = new Set(eskiler.map((x) => x.anahtar));
  const isler = [...g.sabit, ...g.isler].map((x) => {
    const is = { ...x, id: x.id ?? kimlik() };
    if (!x.anahtar || x.tekrar || x.ad.endsWith(TEST)) return is;
    const ne = gorulen.has(x.anahtar) ? AYNI : DEVAM;
    gorulen.add(x.anahtar);
    return { ...is, ad: `${x.ad.split(': ')[0]}: ${ne}` };
  });
  return { tarih: g.tarih, ...(g.takvimli && { deneme: true }), gorevler: [...eskiler, ...isler] };
}
// damga: iş kimliklerinin başı; her kurmada ayrı olmalı ki eski işlerin "bitti"si yenisine geçmesin
const kimlikci = (damga) => { let n = 0; return () => `p-${damga}-${n++}`; };

// Bugünden başlayan 7 günlük yeni kayıt; ilk sırada döner. Yerine geçtiği hafta daha dolmadıysa onun yeni hali de gelir:
// yapılmayan işleri silinir, bugün bitirilenler yeni haftanın ilk gününe taşınır ve o günün yerinden düşülür.
// girdi: { cevap, denemeler, sorular, takvim, kayitlar, biten: 'gorevler' ayarı, gunlukDk?: her günkü paragraf ve problemin süresi,
//   kalanDk?: bugün gece yarısına kaç dakika var, bugun?: hafta dünden başlıyorsa bugün }
// simdi: hafta ileri bir günden başlıyorsa bugün (dondur)
export function haftaKur(girdi, gun, damga = Date.now().toString(36), simdi = gun) {
  const { cevap, takvim, biten, gunlukDk, kalanDk = Infinity, bugun = simdi } = girdi;
  const kayitlar = girdi.kayitlar.filter((k) => k.id === CEVAP || k.id <= simdi); // dondurmanın bekleyen haftası sayılmaz
  const surer = (h) => simdi < gunEkle(h.id, 7);
  const suren = haftalar(kayitlar).filter(surer);
  const bugunBiten = suren.flatMap(isleri).filter((x) => bugunBittiMi(x, biten, gun));
  const sayilmaz = (h) => surer(h) || h.yarim; // bırakılan planın yapılmayan işi "bu derse yer verildi" sayılmaz
  const gecmis = haftalar(kayitlar).flatMap((h) => isleri(h).filter((x) => !sayilmaz(h) || biten[x.id]));
  const turler = programTurleri(cevap.alan);
  const bugunDeneme = sonDenemeTuru(bugunBiten); // bugün deneme çözüldüyse ikincisi yazılmaz
  const eskiGunler = suren.at(-1)?.gunler ?? [];
  // Takvimdeki deneme, sonucu girilince takvimden silinir; bugün yine deneme günüdür
  const takvimGunu = gun === simdi && eskiGunler.find((g) => g.tarih === gun && g.deneme);
  const denemeGunu = takvimGunu || eskiGunler.find((g) => g.gorevler.some((x) => x.denemeTur && bugunBittiMi(x, biten, gun)));
  // Bugün için zaten yazılmış deneme, akşam yeniden kurulunca silinmez
  const yazili = gun === simdi && eskiGunler.find((g) => g.tarih === gun)?.gorevler.find((x) => turler.includes(x.denemeTur) && !biten[x.id])?.denemeTur;
  let tur = bugunDeneme ?? sonDenemeTuru(gecmis);
  const gunler = Array.from({ length: 7 }, (_, i) => gunEkle(gun, i)).map((tarih) => {
    if (sinavBosu(cevap, tarih, gun)) return { tarih, dk: 0, isler: [], sabit: [], adet: 0 };
    const kalan = tarih === bugun ? kalanDk : Infinity;
    const takvimli = takvim.some((x) => x.tarih === tarih) || (tarih === gun && !!takvimGunu);
    let ev = tarih === gun ? bugunDeneme : null;
    if (!takvimli && !ev && cevap.denemeGunleri.includes(haftaGunu(tarih))) {
      ev = (tarih === gun && yazili) || sigacakTur(cevap, tarih, sonrakiTur(turler, tur), gunlukDk, kalan) || null;
      if (ev) tur = ev;
    }
    return gunKur(cevap, tarih, { gunluk: gunlukDk, takvimli, ev, bitenler: tarih === gun ? bugunBiten : [], girildi: tarih === gun && girildiMi(denemeGunu, biten), kalanDk: kalan });
  });
  if (girilecekVar(haftalar(kayitlar).filter((h) => h.id <= gun).at(-1), girdi, gun) && !gunler[0].sabit.includes(INCELE)) inceleEkle(gunler[0]);
  tekrarlariYerlestir(gunler, cevap, biten, gun, bugun);
  yerlestir(gunler, [], dersDoldurucu(girdi, gecmis, gun, gunler.reduce((t, g) => t + g.adet, 0)));
  const kimlik = kimlikci(damga);
  const tasinan = bugunBiten.map(({ tarih, ...x }) => x);
  const yeni = { id: gun, gunler: gunler.map((g) => gunYaz(g, g.tarih === gun ? tasinan : [], kimlik)) };
  return [yeni,
    ...suren.filter((h) => h.id !== gun).map((h) => ({ id: h.id, gunler: h.gunler.map((g) => (
      { tarih: g.tarih, gorevler: g.gorevler.filter((x) => biten[x.id] && !bugunBittiMi(x, biten, gun)) })) }))];
}

// Programı dondurur: bugünden dönüş gününe (don) kadar iş yazılmaz, o günden başlayan hafta şimdiden kurulur. Süren haftanın işleri
// silinmez, dönüş haftası onun yerine geçer; erken dönülürse bugünden yenisi kurulur (haftaKur). Yazılacak kayıtları döner.
// Sınavı aşan ara sınavdan önceki gün biter: sınav günü unutulmasın, program sınavdan sonra kendiliğinden sürmesin
export function dondur(girdi, gun, don, damga) {
  if (sinavaGirer(girdi.cevap) && gun < YKS[0] && don > SINAV_ONCESI) don = gun < SINAV_ONCESI ? SINAV_ONCESI : gunEkle(gun, 1);
  const cevap = { ...girdi.cevap, don };
  const suren = haftalar(girdi.kayitlar).filter((h) => h.id <= gun && gun < gunEkle(h.id, 7));
  return [cevap, haftaKur({ ...girdi, cevap }, don, damga, gun)[0], ...suren.map((h) => ({ ...h, yarim: true }))];
}

// Günlük paragraf ve problem yüzünden ders işine yer kalmayan günlerin sayısı (dinlenme günleri dışında)
export const derssizGun = (cevap, gunlukDk) => cevap.saat.filter((s) => s && s * 60 - gunlukDk < EN_AZ_DK).length;

// Süren ya da dondurulduysa bekleyen haftanın okunacağı gün
export const programGunu = (cevap, gun) => (cevap?.don > gun ? cevap.don : gun);

// Gelecekte başlayan tek hafta dondurulan programın dönüş haftasıdır; erken dönülünce ya da gün değişince eskisi silinir
export const bekleyenleriSil = (liste, gun = calismaGunu()) => {
  const don = liste.find((k) => k.id === CEVAP)?.don;
  return liste.filter((k) => k.id === CEVAP || k.id <= gun || k.id === don);
};

// Sığmayan işler, en çok iş biriken dersin sonuncularından çıkar (tekrar işi en son); sıra bozulmaz. Böylece bir ders tümden düşmez
function kis(kuyruk, yer) {
  const l = [...kuyruk];
  while (l.length > Math.max(0, yer)) {
    const say = (a) => l.filter((x) => x.anahtar === a).length;
    const enCok = l.reduce((m, x) => (say(x.anahtar) > say(m.anahtar) ? x : m), l[0]).anahtar;
    const aday = l.filter((x) => x.anahtar === enCok);
    l.splice(l.lastIndexOf(aday.filter((x) => !x.tekrar).at(-1) ?? aday.at(-1)), 1);
  }
  return l;
}

// "Haftayı toparla": süren haftanın bütün yapılmamış işlerini bugünden sonuna yeniden dağıtır; günler ağırlaşmaz, sığmayan işler
// çıkar. Kaçan deneme saati yeten boş bir güne geçer, öyle bir gün yoksa sigmayanDeneme'de söylenir.
export function haftayiToparla(girdi, gun, damga = Date.now().toString(36)) {
  const { cevap, takvim, kayitlar, biten, gunlukDk = 0, kalanDk = Infinity } = girdi;
  const { hafta } = programDurumu(kayitlar, biten, gun);
  const duran = isleri(hafta).filter((x) => !biten[x.id]);
  const kacanDeneme = duran.filter((x) => x.tarih < gun && x.denemeTur).map((x) => x.denemeTur);
  const gunler = hafta.gunler.filter((g) => g.tarih >= gun).map((g) => {
    if (sinavBosu(cevap, g.tarih, hafta.id)) return { tarih: g.tarih, dk: 0, isler: [], sabit: [], adet: 0 };
    const kalan = g.tarih === gun ? kalanDk : Infinity;
    // Bugünkü denemenin sonucu girilince takvimden silinir; gün yine deneme günüdür
    const takvimli = !!g.deneme || takvim.some((x) => x.tarih === g.tarih);
    const bitenler = isleri(hafta).filter((x) => biten[x.id] && (x.tarih === g.tarih || (g.tarih === gun && x.tarih < gun && bugunBittiMi(x, biten, gun))));
    let ev = [...g.gorevler, ...bitenler].find((x) => x.denemeTur)?.denemeTur;
    if (!ev && !takvimli && !bitenler.length && kacanDeneme.length
      && Math.min(kalan, cevap.saat[haftaGunu(g.tarih)] * 60) >= denemeDk(kacanDeneme[0]) + INCELE.dk + gunlukDk) ev = kacanDeneme.shift();
    const denemeninGunu = takvimli || g.gorevler.some((x) => x.denemeTur) ? g : hafta.gunler.find((x) => x.tarih === bitenler.find((y) => y.denemeTur)?.tarih);
    return gunKur(cevap, g.tarih, { gunluk: gunlukDk, takvimli, ev, bitenler, girildi: girildiMi(denemeninGunu, biten), kalanDk: kalan });
  });
  if (girilecekVar(hafta, girdi, gun) && !gunler[0].sabit.includes(INCELE)) inceleEkle(gunler[0]);
  const yer = gunler.reduce((t, g) => t + g.adet, 0);
  yerlestir(gunler, kis(duran.filter((x) => !x.sabit).map(({ tarih, ...x }) => x), yer));
  const yeni = new Map(gunler.map((g) => [g.tarih, g]));
  const kimlik = kimlikci(damga);
  // Yeniden yazılan deneme ve inceleme eski kimliğini korur: önce kendi günündeki, sonra kaçanlar. Yoksa kaçan günün serisi geri gelemez
  const eskiler = duran.filter((x) => x.sabit);
  for (const kacan of [false, true]) {
    for (const g of gunler) {
      g.sabit = g.sabit.map((x) => {
        const i = x.id ? -1 : eskiler.findIndex((e) => (kacan ? e.tarih < gun : e.tarih === g.tarih) && e.ad === x.ad && e.denemeTur === x.denemeTur);
        return i < 0 ? x : { ...x, id: eskiler.splice(i, 1)[0].id };
      });
    }
  }
  const sonuc = { ...hafta, gunler: hafta.gunler.map((g) => {
    const bitmis = g.gorevler.filter((x) => biten[x.id]);
    return { ...g, ...(yeni.has(g.tarih) ? gunYaz(yeni.get(g.tarih), bitmis, kimlik) : { gorevler: bitmis }) };
  }) };
  return { hafta: sonuc, once: duran.length, kalan: isleri(sonuc).filter((x) => !biten[x.id]).length, sigmayanDeneme: kacanDeneme.map(kisaAd) };
}

// Takvime deneme eklenen ya da takvimden silinen günleri (tarihler) yeniden yazar, öbür günlere dokunmaz.
export function takvimiYansit(girdi, gun, tarihler, damga = Date.now().toString(36)) {
  const { cevap, takvim, kayitlar, biten, gunlukDk, kalanDk = Infinity } = girdi;
  const { hafta } = programDurumu(kayitlar, biten, gun);
  const kimlik = kimlikci(damga);
  return { ...hafta, gunler: hafta.gunler.map(({ yedek, ...g }) => {
    const takvimli = takvim.some((x) => x.tarih === g.tarih);
    if (g.tarih < gun || !tarihler.includes(g.tarih) || takvimli === !!g.deneme || sinavBosu(cevap, g.tarih, hafta.id)) return { ...g, ...(yedek && { yedek }) };
    const hepsi = isleri(hafta);
    const bitmis = g.gorevler.filter((x) => biten[x.id]);
    const duran = [...g.gorevler.filter((x) => !biten[x.id]), ...(yedek ?? [])];
    // Yedeği yoksa deneme, hafta kurulurken takvimdeydi: günün normal hali şimdi hesaplanır. Tür, haftadaki sıradaki denemeninkinden farklı olsun
    const komsu = hepsi.find((x) => x.denemeTur && x.tarih > g.tarih)?.denemeTur
      ?? sonDenemeTuru([...haftalar(kayitlar).filter((h) => h.id !== hafta.id).flatMap(isleri), ...hepsi.filter((x) => x.tarih < g.tarih)]);
    const ev = [...bitmis, ...duran].find((x) => x.denemeTur)?.denemeTur ?? (!yedek && cevap.denemeGunleri.includes(haftaGunu(g.tarih))
      ? sigacakTur(cevap, g.tarih, sonrakiTur(programTurleri(cevap.alan), komsu), gunlukDk) ?? null : null);
    const yeni = gunKur(cevap, g.tarih, { gunluk: gunlukDk, takvimli, ev, kalanDk: g.tarih === gun ? kalanDk : Infinity, girildi: girildiMi({ ...g, yedek }, biten),
      bitenler: [...bitmis, ...(g.tarih === gun ? hepsi.filter((x) => x.tarih < gun && bugunBittiMi(x, biten, gun)) : [])] });
    yerlestir([yeni], duran.filter((x) => !x.sabit).slice(0, yeni.adet), takvimli ? undefined : dersDoldurucu(girdi, haftalar(kayitlar).flatMap(isleri), gun, isleri(hafta).filter((x) => x.anahtar).length, hepsi.filter((x) => x.tarih !== g.tarih)));
    const kalan = new Set(yeni.isler.map((x) => x.id));
    return { ...gunYaz(yeni, bitmis, kimlik), ...(takvimli && { yedek: duran.filter((x) => !kalan.has(x.id)) }) };
  }) };
}

// "Az mıydı, tam mıydı, çok muydu?" → sonraki haftanın yükü
const YUK = { az: 1.2, tam: 1, cok: 0.75 };
export const yukAyarla = (cevap, yanit) => ({ ...cevap, carpan: Math.min(1.4, Math.max(0.4, cevap.carpan * YUK[yanit])) });

export const kayitlariEkle = (liste, yeni) => {
  const m = new Map([...liste, ...yeni].map((k) => [k.id, k]));
  const eski = haftalar([...m.values()]).slice(0, -HAFTA_SAKLA);
  eski.forEach((h) => m.delete(h.id));
  return [...m.values()];
};

// Yedekten ya da hesaptan gelen kayıt: ekrana yazılan ve hesaba giren her alan denetlenir
export function programGecerliMi(l) {
  const yazi = (...x) => x.every((y) => typeof y === 'string');
  const belki = (...x) => x.every((y) => y === undefined || typeof y === 'string');
  const gunMu = (x) => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x) && !Number.isNaN(Date.parse(x));
  const sayi = (x, enCok) => Number.isInteger(x) && x >= 0 && x <= enCok;
  const cevapMi = (k) => Object.hasOwn(ALANLAR, k.alan) && Array.isArray(k.saat) && k.saat.length === 7 && k.saat.every((x) => sayi(x, 24))
    && k.bitis && typeof k.bitis === 'object' && Object.values(k.bitis).every((x) => sayi(x, 3)) && Array.isArray(k.zor) && yazi(...k.zor)
    && ['tek', 'karisik'].includes(k.tarz) && Array.isArray(k.denemeGunleri) && k.denemeGunleri.every((x) => sayi(x, 6))
    && k.carpan >= 0.4 && k.carpan <= 1.4 && [undefined, '11', '12', 'mezun'].includes(k.sinif) && (k.okulYili === undefined || sayi(k.okulYili, 2100)) && (k.don === undefined || gunMu(k.don))
    && (k.durum === undefined || (k.durum && typeof k.durum === 'object' && Object.values(k.durum).every((x) => x === 1 || x === 2)))
    && [k.one ?? [], k.gec ?? []].every((l) => Array.isArray(l) && yazi(...l))
    && (k.hedefSira === undefined || (sayi(k.hedefSira, 3000000) && k.hedefSira > 0))
    && (k.bittiGun === undefined || (k.bittiGun && typeof k.bittiGun === 'object' && Object.values(k.bittiGun).every(gunMu)));
  const isMi = (x) => x && yazi(x.id, x.tur, x.ad) && sayi(x.dk, 1000) && belki(x.ders, x.konu, x.anahtar, x.tekrar) && (x.asama === undefined || sayi(x.asama, 9))
    && (x.denemeTur === undefined || Object.hasOwn(SINAVLAR, x.denemeTur));
  const islerMi = (x) => Array.isArray(x) && x.every(isMi);
  return Array.isArray(l) && l.every((k) => k && (k.id === CEVAP ? cevapMi(k) : gunMu(k.id) && Array.isArray(k.gunler)
    && k.gunler.every((g) => g && gunMu(g.tarih) && islerMi(g.gorevler) && islerMi(g.yedek ?? []))));
}
