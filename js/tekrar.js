// Tekrar çöz: yanlış/boş soruları birkaç gün sonra konusu gizli olarak yeniden çözmek.
// Yalnızca bilgi eksiği, soruyu anlamadım ve süre yetmediği için hiç bakılamayan (boş + süre)
// sorular girer; işlem hatası ve dikkat hatasında aynı soruyu tekrar çözmek pek bir şey katmaz.

const GUN = 86400000;
export const ARALIK = {
  ilk: 3,      // soru eklendikten kaç gün sonra ilk kez sorulsun
  cozemedim: 3, // çözemediysen kaç gün sonra yeniden
  cozdum: 10,  // çözdüysen bir kez daha kaç gün sonra (ikinci kez çözünce öğrenildi)
};

// Süre yetmediği için hiç bakılamayan soru
export function bakamadimMi(s) {
  return s.hataTuru === 'sure' && s.durum === 'bos';
}

export function tekrarlikMi(s) {
  return s.hataTuru === 'bilgi' || s.hataTuru === 'anlamadim' || bakamadimMi(s);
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
  // Bakamadığı soruyu sakin kafayla çözdüyse sorun süreymiş: listeden çıkar
  // İki kez üst üste çözdüyse öğrenildi
  const ogrenildi = bakamadimMi(s) || t?.sonuc === 'cozdum';
  return { tekrar: { sayi: (t?.sayi ?? 0) + 1, son: simdi, sonuc: 'cozdum', ogrenildi } };
}

// Çözemedi. Bakamadığı soruysa yeni nedeni (bilgi, anlamadim, islem, dikkat) de yazılır.
export function cozemedimSonucu(s, yeniNeden, simdi = Date.now()) {
  const t = s.tekrar;
  return {
    ...(yeniNeden ? { hataTuru: yeniNeden } : {}),
    tekrar: { sayi: (t?.sayi ?? 0) + 1, son: simdi, sonuc: 'cozemedim', ogrenildi: false },
  };
}
