// Tekrar çöz: yanlış/boş soruları birkaç gün sonra konusu gizli olarak yeniden çözmek.
// Konu eksiği, yapamadım ve süre işaretli sorular girer. Dikkat hatasında (işlem hatası da odur) aynı soruyu
// tekrar çözmek pek bir şey katmaz.
// Konu eksiği sorusunun konusuna "Tekrar ekle" dendiyse soru, tekrar bittikten bir gün sonra sorulur (konu
// bilinmeden sormak boşuna). Koçun planı varsa plandaki konu tekrarını bekler, bitince hemen sorulur.
// Süre sorusunda "Sonradan çözebildin mi?" sorulur (evdeCozdu): çözdüyse listeye hiç girmez, çözemediyse diğerleri
// gibi iki kez üst üste çözülene kadar gelir. Cevap verilmediyse bir kez sorulur.
// "Tekrar bakılacak" denen sorunun nedeni yoktur, o da iki kez üst üste çözülene kadar gelir.
// Cevapsız süre sorusu ilk denemede çözülürse sorun süreymiş: listeden çıkar. Çözülemezse diğerleri
// gibi iki kez üst üste çözülene kadar gelir.

import { BRANS, calismaGunu as yerelGun } from './program.js'; // gün 04:00'te değişir
import { bakilacakMi } from './sinavlar.js';

const GUN = 86400000;
// Günü geldi mi: saate değil takvim gününe bakılır; akşam eklenen soru, günü gelince sabahtan sorulur
const geldi = (ms, simdi) => yerelGun(ms) <= yerelGun(simdi);
export const ARALIK = {
  ilk: 3,      // soru eklendikten kaç gün sonra ilk kez sorulsun
  cozemedim: 3, // çözemediysen kaç gün sonra yeniden
  konudan: 1,  // kullanıcının eklediği konu tekrarı bitince kaç gün sonra
  cozdum: 10,  // çözdüysen bir kez daha kaç gün sonra (ikinci kez çözünce öğrenildi)
};

export function sureMi(s) {
  return s.hataTuru === 'sure';
}

// Süre sorusu ve sonradan henüz hiç çözülemedi: bir kez çözmek yeter
export function tekCozumYeterMi(s) {
  return sureMi(s) && s.evdeCozdu !== false && !s.tekrar?.cozemedi;
}

export function tekrarlikMi(s) {
  return bakilacakMi(s) || s.hataTuru === 'bilgi' || s.hataTuru === 'anlamadim' || (sureMi(s) && s.evdeCozdu !== true);
}

// Neden kaçtığı daha seçilmemiş soru
export const nedenBekler = (s) => !s.hataTuru && !bakilacakMi(s);

// Sorunun fotoğrafına hâlâ ihtiyaç var mı: Tekrar'da işi bitmedi ya da nedeni henüz seçilmedi (hesap.js kota dolunca önce bunları tutar)
export function fotoGerekli(s) {
  return !!s.foto && (!s.hataTuru || tekrarlikMi(s)) && !s.tekrar?.ogrenildi;
}

export const konuAnahtari = (x) => `${x.ders}|${x.konu}`;

// Bugün'e eklenebilecek işler. dugme: soruya teklif edilenler; "Ekstra iş gir"de hepsi seçilir
export const KONU_ISLERI = {
  konu: { ad: 'Konu çalışması', dugme: 'Konu çalışması ekle', tur: 'tekrar' },
  tekrar: { ad: 'Konu tekrarı', dugme: 'Tekrar ekle', tur: 'tekrar' },
  soru: { ad: 'Soru çözümü', dugme: 'Soru çözümü ekle', tur: 'calis' },
  brans: { ad: 'Branş denemesi', tur: 'soru' }, // konusu yok; bitince doğru, yanlış ve süre sorulur
};
// sinav: 'AYT-EA' gibi. Soru çözümünde konu boş olabilir (karışık)
export function isAdi(is, { sinav, ders, konu }) {
  const dersi = `${sinav.split('-')[0]} ${ders}`;
  return is === 'brans' ? `${dersi}: ${BRANS}` : `${KONU_ISLERI[is].ad}: ${konu || `${dersi}, karışık`}`;
}
// Soruya teklif edilen iş. durum: program.js konuDurumu; işaretlenmemişse (null) yalnızca konu eksiğine tekrar
export function onerilecekIs(neden, durum) {
  if (neden !== 'bilgi' && (neden !== 'anlamadim' || durum === null)) return null;
  return durum !== null && durum < 2 ? 'konu' : neden === 'bilgi' ? 'tekrar' : 'soru';
}

// Konu tekrarı işlerinin durumu. koc: plandakiler (konu adıyla; plan yoksa null),
// kendi: kullanıcının ekledikleri ve v1.89'un haftalık programınkiler (ders ve konuyla); soru çözümü ve branş denemesi sayılmaz, soruyu bekletmez.
// Her biri: { acik: bitmemiş iş var mı, bitti: en son ne zaman bitirildi (ms) }
export function konuTekrarlari(plan, kendi, biten) {
  const topla = (gorevler, anahtar) => {
    const konular = new Map();
    for (const g of gorevler) {
      const k = konular.get(anahtar(g)) ?? { acik: false, bitti: 0 };
      if (biten[g.id]) k.bitti = Math.max(k.bitti, new Date(biten[g.id].bitti).getTime());
      else k.acik = true;
      konular.set(anahtar(g), k);
    }
    return konular;
  };
  return {
    koc: plan && topla(plan.gunler.flatMap((x) => x.gorevler).filter((g) => g.tur === 'tekrar' && g.konu), (g) => g.konu),
    kendi: topla(kendi.filter((g) => !['calis', 'soru'].includes(g.tur)), konuAnahtari),
  };
}

// { asama: 'bugun' | 'bekliyor' | 'konu' | 'ogrenildi', sonraki } ya da tekrar listesinde değilse null.
// 'konu': önce konu tekrar edilecek. konular: konuTekrarlari() sonucu ya da soruya göre onu veren işlev.
export function tekrarDurumu(s, konular = null, simdi = Date.now()) {
  if (!s.foto || !tekrarlikMi(s)) return null; // fotoğrafsız soru yeniden çözülemez
  if (typeof konular === 'function') konular = konular(s);
  const t = s.tekrar;
  if (t?.ogrenildi) return { asama: 'ogrenildi' };
  const konuBekler = konular && s.hataTuru === 'bilgi' && s.konu && t?.sonuc !== 'cozdum';
  if (konuBekler) {
    const kendi = konular.kendi.get(konuAnahtari(s));
    if (kendi?.acik) return { asama: 'konu' };
    if (kendi && kendi.bitti > (t?.son ?? s.olusturma ?? 0)) { // son denemeden sonra çalışıldı
      const sonraki = kendi.bitti + ARALIK.konudan * GUN;
      return { asama: geldi(sonraki, simdi) ? 'bugun' : 'bekliyor', sonraki };
    }
  }
  if (konuBekler && konular.koc) {
    const k = konular.koc.get(s.konu);
    if (k?.acik) return { asama: 'konu' };
    if (!t) {
      // Soru eklenmeden önce yapılmış tekrar sayılmaz
      if (!k || k.bitti <= (s.olusturma ?? 0)) return { asama: 'konu' };
      return { asama: k.bitti <= simdi ? 'bugun' : 'bekliyor', sonraki: k.bitti };
    }
  }
  const gun = !t ? ARALIK.ilk : t.sonuc === 'cozdum' ? ARALIK.cozdum : ARALIK.cozemedim;
  const sonraki = (t?.son ?? s.olusturma ?? 0) + gun * GUN;
  return { asama: geldi(sonraki, simdi) ? 'bugun' : 'bekliyor', sonraki };
}

// Soruları gruplar: bugün çözülecekler (en eski önce), bekleyenler (en yakın önce),
// önce konusu tekrar edilecekler, öğrenilenler
export function tekrarListesi(sorular, konular = null, simdi = Date.now()) {
  const bugun = [];
  const bekleyen = [];
  const konuBekleyen = [];
  const ogrenildi = [];
  for (const s of sorular) {
    const d = tekrarDurumu(s, konular, simdi);
    if (!d) continue;
    if (d.asama === 'ogrenildi') ogrenildi.push(s);
    else if (d.asama === 'konu') konuBekleyen.push(s);
    else (d.asama === 'bugun' ? bugun : bekleyen).push({ soru: s, sonraki: d.sonraki });
  }
  bugun.sort((a, b) => a.sonraki - b.sonraki);
  bekleyen.sort((a, b) => a.sonraki - b.sonraki);
  return { bugun: bugun.map((x) => x.soru), bekleyen, konuBekleyen, ogrenildi };
}

// Cevaba göre sorunun yeni alanları (veritabanına yazılacak)
export function cozdumSonucu(s, simdi = Date.now()) {
  const t = s.tekrar;
  // Süre sorusunu ilk seferde çözdüyse ya da iki kez üst üste çözdüyse öğrenildi
  const ogrenildi = tekCozumYeterMi(s) || t?.sonuc === 'cozdum';
  return { tekrar: { ...t, sayi: (t?.sayi ?? 0) + 1, son: simdi, sonuc: 'cozdum', ogrenildi } };
}

export function cozemedimSonucu(s, simdi = Date.now()) {
  const t = s.tekrar;
  return { tekrar: { ...t, sayi: (t?.sayi ?? 0) + 1, son: simdi, sonuc: 'cozemedim', ogrenildi: false, cozemedi: true } };
}
