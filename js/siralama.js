// Sıralama hedefi → tahmini puan ve net. Ağ yok (tabloları alan tablolariAl dışında); sonuç tahmindir, hep aralık olarak gösterilir.
//
// Tablo: ÖSYM'nin "yerleştirme puanlarının yığınsal dağılımı" (veri/yks-<yıl>.json): [puan, o puan ve üstündeki aday sayısı].
// Yerleştirme puanı = sınav puanı + okul puanının katkısı. Sınav puanı nete göre doğrusal: 100 + 400 × ağırlıklı standart puan payı;
// bir testte netin değeri = ağırlık ÷ o testin standart sapması (kılavuz 3.10.1).

import { enCokNet } from './sinavlar.js';
import { AYT_USSU, DIPLOMA, HASSAS_SINIR, OBP, PUAN_TURLERI, SEVIYELER, SIFIR_PAYI, SIRA_KATI, TYT_AGIRLIK, YILLAR } from './hedef-ayar.js';

const tablolar = new Map();
export const tabloEkle = (t) => tablolar.set(t.yil, t);
export async function tablolariAl() {
  await Promise.all(YILLAR.filter((y) => !tablolar.has(y)).map(async (yil) => {
    const y = await fetch(`veri/yks-${yil}.json`);
    if (!y.ok) throw new Error('Puan tabloları alınamadı. İnternetini kontrol edip yeniden dene.');
    tabloEkle(await y.json());
  }));
}

// { puan, disarida: sıralama tablonun dışında, uçtaki puan verildi }; sıralama sayı değilse null
export function siralamadanPuan(tur, siralama, yil) {
  const t = tablolar.get(yil)?.puanlar[tur];
  if (!t || !Number.isFinite(siralama) || siralama < 1) return null;
  if (siralama < t[0][1]) return { puan: t[0][0], disarida: true };
  if (siralama > t.at(-1)[1]) return { puan: t.at(-1)[0], disarida: true };
  if (siralama === t[0][1]) return { puan: t[0][0], disarida: false };
  const i = t.findIndex(([, sayi]) => siralama <= sayi);
  const [[ust, az], [alt, cok]] = [t[i - 1], t[i]];
  return { puan: ust - (ust - alt) * (Math.log(siralama / az) / Math.log(cok / az)), disarida: false };
}

export const obpKatkisi = (diploma, oncekiYilYerlesti = false) =>
  Math.max(OBP.enAz, diploma * OBP.kat) * (oncekiYilYerlesti ? OBP.yerlesen : OBP.oran);

// O yılın sapmalarıyla: { tyt, ayt: iki sınavın puandaki payı (toplamı 1), sifir, us }
export function katsayilar(tur, yil) {
  const { testler } = tablolar.get(yil);
  const { tyt, ikinci } = PUAN_TURLERI[tur];
  const tam = (agirliklar, kat = 1) => Object.entries(agirliklar ?? {}).reduce((t, [ad, w]) => t + kat * w / testler[ad].sapma * testler[ad].soru, 0);
  const [t, a] = [tam(TYT_AGIRLIK, tyt / 100), tam(ikinci)];
  return { tyt: t / (t + a), ayt: a / (t + a), sifir: SIFIR_PAYI[yil], us: AYT_USSU[tur] ?? 1 };
}

// Sınav puanı için gereken { tytNet, aytNet (TYT'de null), ulasilamaz: bütün netler de yetmiyor }
export function puandanNet(tur, sinavPuani, { tyt, ayt, sifir, us }) {
  const gereken = (sinavPuani - 100) / 400 * (1 + sifir) - sifir;
  const pay = Math.min(1, Math.max(0, gereken));
  let [az, cok] = [0, 1];
  for (let i = 0; i < 40; i++) { // tyt·x + ayt·x^us = pay, artan fonksiyon
    const x = (az + cok) / 2;
    if (tyt * x + ayt * x ** us < pay) az = x; else cok = x;
  }
  const x = pay === 0 ? 0 : cok;
  const { alan } = PUAN_TURLERI[tur];
  return { tytNet: x * enCokNet('TYT'), aytNet: alan === 'TYT' ? null : x ** us * enCokNet(alan), ulasilamaz: gereken > 1 };
}

// Tabloların bütün yılları için hesaplar. Netler ve puanlar [alt, üst]; program üst uca göre kurulur. Sıralama geçersizse null
export function hedefAraligi({ tur, siralama, diploma = null, yerlesti = false }) {
  const yillar = [...tablolar.keys()].sort();
  const katki = obpKatkisi(diploma ?? DIPLOMA, yerlesti);
  const l = yillar.map((yil) => {
    const p = siralamadanPuan(tur, siralama, yil);
    return p && { yil, ...p, ...puandanNet(tur, p.puan - katki, katsayilar(tur, yil)) };
  });
  if (!l.length || l.includes(null)) return null;
  const aralik = (alan) => [Math.min(...l.map((x) => x[alan])), Math.max(...l.map((x) => x[alan]))];
  const net = (alan) => (l[0][alan] === null ? null : aralik(alan).map(Math.round));
  const [altPuan, ustPuan] = aralik('puan');
  return {
    altPuan, ustPuan, tytNet: net('tytNet'), aytNet: net('aytNet'), yillar, katki, varsayilanDiploma: diploma === null,
    disarida: l.some((x) => x.disarida), ulasilamaz: l.some((x) => x.ulasilamaz), hassasDegil: siralama <= HASSAS_SINIR,
  };
}

// Kaydedilecek net hedefleri (db.js hedefNetler): program ve Geçmiş bunları elle yazılan hedef gibi kullanır
export function hedefKayitlari({ tur, siralama, diploma = null, yerlesti = false }, aralik) {
  const ek = { kaynak: 'siralama', puanTuru: tur, siralama, ...(diploma !== null && { diploma }), ...(yerlesti && { yerlesti }) };
  return [['TYT', aralik.tytNet], [PUAN_TURLERI[tur].alan, aralik.aytNet]].filter(([, n]) => n)
    .map(([id, n]) => ({ id, net: Math.max(1, n[1]), ...ek }));
}

// Hedef sıralamadan geldiyse seviyesi, yoksa null
export function hedefSeviyesi(hedefler) {
  const h = hedefler.find((x) => x.kaynak === 'siralama');
  return h ? SEVIYELER.find((s) => h.siralama * (SIRA_KATI[h.puanTuru] ?? 1) <= s.enCok) : null;
}
