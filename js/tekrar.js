// Tekrar çöz: yanlış/boş soruları birkaç gün sonra konusu gizli olarak yeniden çözmek.
// Yalnızca bilgi eksiği, soruyu anlamadım ve süre işaretli sorular girer; işlem hatası ve
// dikkat hatasında aynı soruyu tekrar çözmek pek bir şey katmaz.
// Süre sorusu ilk denemede çözülürse sorun süreymiş: listeden çıkar. Çözülemezse diğerleri
// gibi iki kez üst üste çözülene kadar gelir.

const GUN = 86400000;
export const ARALIK = {
  ilk: 3,      // soru eklendikten kaç gün sonra ilk kez sorulsun
  cozemedim: 3, // çözemediysen kaç gün sonra yeniden
  cozdum: 10,  // çözdüysen bir kez daha kaç gün sonra (ikinci kez çözünce öğrenildi)
};

export function sureMi(s) {
  return s.hataTuru === 'sure';
}

// Süre sorusu ve tekrarda henüz hiç çözülemedi: bir kez çözmek yeter
export function tekCozumYeterMi(s) {
  return sureMi(s) && !s.tekrar?.cozemedi;
}

export function tekrarlikMi(s) {
  return s.hataTuru === 'bilgi' || s.hataTuru === 'anlamadim' || sureMi(s);
}

// { asama: 'bugun' | 'bekliyor' | 'ogrenildi', sonraki } ya da tekrar listesinde değilse null
export function tekrarDurumu(s, simdi = Date.now()) {
  if (!tekrarlikMi(s)) return null;
  const t = s.tekrar;
  if (t?.ogrenildi) return { asama: 'ogrenildi' };
  const gun = !t ? ARALIK.ilk : t.sonuc === 'cozdum' ? ARALIK.cozdum : ARALIK.cozemedim;
  const sonraki = (t?.son ?? s.olusturma ?? 0) + gun * GUN;
  return { asama: sonraki <= simdi ? 'bugun' : 'bekliyor', sonraki };
}

// Soruları gruplar: bugün çözülecekler (en eski önce), bekleyenler (en yakın önce), öğrenilenler
export function tekrarListesi(sorular, simdi = Date.now()) {
  const bugun = [];
  const bekleyen = [];
  const ogrenildi = [];
  for (const s of sorular) {
    const d = tekrarDurumu(s, simdi);
    if (!d) continue;
    if (d.asama === 'ogrenildi') ogrenildi.push(s);
    else (d.asama === 'bugun' ? bugun : bekleyen).push({ soru: s, sonraki: d.sonraki });
  }
  bugun.sort((a, b) => a.sonraki - b.sonraki);
  bekleyen.sort((a, b) => a.sonraki - b.sonraki);
  return { bugun: bugun.map((x) => x.soru), bekleyen, ogrenildi };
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
