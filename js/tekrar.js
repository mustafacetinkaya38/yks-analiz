// Tekrar çöz: yanlış/boş soruları birkaç gün sonra konusu gizli olarak yeniden çözmek.
// Yalnızca bilgi eksiği, soruyu anlamadım ve süre işaretli sorular girer; dikkat hatasında
// (işlem hatası da odur) aynı soruyu tekrar çözmek pek bir şey katmaz.
// Koçun planı varsa bilgi eksiği sorusu, plandaki konu tekrarı bitince sorulur (konu bilinmeden sormak boşuna).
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

// Plandaki konu tekrarları: konu adı → { acik: bitmemiş görev var mı, bitti: en son ne zaman bitirildi (ms) }
export function konuTekrarlari(plan, biten) {
  const konular = new Map();
  for (const g of plan.gunler.flatMap((x) => x.gorevler)) {
    if (g.tur !== 'tekrar' || !g.konu) continue;
    const k = konular.get(g.konu) ?? { acik: false, bitti: 0 };
    if (biten[g.id]) k.bitti = Math.max(k.bitti, new Date(biten[g.id].bitti).getTime());
    else k.acik = true;
    konular.set(g.konu, k);
  }
  return konular;
}

// { asama: 'bugun' | 'bekliyor' | 'konu' | 'ogrenildi', sonraki } ya da tekrar listesinde değilse null.
// 'konu': önce konu tekrar edilecek. konular: konuTekrarlari() sonucu; koçun planı yoksa null.
export function tekrarDurumu(s, konular = null, simdi = Date.now()) {
  if (!s.foto || !tekrarlikMi(s)) return null; // fotoğrafsız soru yeniden çözülemez
  const t = s.tekrar;
  if (t?.ogrenildi) return { asama: 'ogrenildi' };
  if (konular && s.hataTuru === 'bilgi' && s.konu && t?.sonuc !== 'cozdum') {
    const k = konular.get(s.konu);
    if (k?.acik) return { asama: 'konu' };
    if (!t) {
      // Soru eklenmeden önce yapılmış tekrar sayılmaz
      if (!k || k.bitti <= (s.olusturma ?? 0)) return { asama: 'konu' };
      return { asama: k.bitti <= simdi ? 'bugun' : 'bekliyor', sonraki: k.bitti };
    }
  }
  const gun = !t ? ARALIK.ilk : t.sonuc === 'cozdum' ? ARALIK.cozdum : ARALIK.cozemedim;
  const sonraki = (t?.son ?? s.olusturma ?? 0) + gun * GUN;
  return { asama: sonraki <= simdi ? 'bugun' : 'bekliyor', sonraki };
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
