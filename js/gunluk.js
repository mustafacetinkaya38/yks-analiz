// Her gün paragraf ve problem: sayıyı öğrenci seçer, her gün Bugün'de iş olarak çıkar. Haftalık programdan ayrıdır (kullanıcı kararı):
// programı ya da koç planı olmayan da kullanır. Programı olanda süresi günün saatinden düşülür (program.js gunKur), dinlenme gününde
// ve program dondurulmuşken yazılmaz. Yapılmayan ertesi güne eklenmez.
//
// 'gunlukSoru' ayarı: [{ id: 'paragraf' | 'problem', adet }]
// Biten: 'gorevler'de g-<tür>-<gün>: { bitti, adet, yanlis?, sure? (dk) }. Net hesabına ve rapora girmez.

import { gunEkle } from './program.js';

export const GUNLUK = { paragraf: { ad: 'Paragraf', dk: 1.5 }, problem: { ad: 'Problem', dk: 2 } }; // dk: bir sorunun yaklaşık süresi
export const GUNLUK_SAYILAR = [0, 10, 20, 30];
const EN_COK = 200;

const sayiMi = (x) => Number.isInteger(x) && x > 0 && x <= EN_COK;
const adedi = (ayar, tur) => ayar.find((x) => x.id === tur)?.adet ?? 0;

// O günün işleri. Bitmiş işte o gün çözülen sayı durur, ayar sonradan değişse de
export function gunlukIsler(ayar, biten, gun) {
  return Object.keys(GUNLUK).map((tur) => {
    const id = `g-${tur}-${gun}`;
    const adet = sayiMi(biten[id]?.adet) ? biten[id].adet : adedi(ayar, tur);
    return { id, gunluk: tur, adet, ad: `${adet} ${GUNLUK[tur].ad.toLocaleLowerCase('tr')}`, dk: Math.round(adet * GUNLUK[tur].dk) };
  }).filter((g) => g.adet);
}

export const gunlukSuresi = (ayar) => gunlukIsler(ayar, {}, '').reduce((t, g) => t + g.dk, 0);

// Son 7 gün ile ondan önceki 7 gün. Günlerin soru sayısı farklı olabilir: ortalamalar `adet` soruya çevrilir.
// [{ tur, ad, adet, son, onceki }], dönem: { gun, soru, yanlis, sure } ya da null; yanlis ve sure hiç yazılmadıysa null
export function gunlukGidisat(ayar, biten, gun) {
  return Object.keys(GUNLUK).map((tur) => {
    const kayitlar = Object.entries(biten).filter(([id, x]) => id.startsWith(`g-${tur}-`) && sayiMi(x.adet))
      .map(([id, x]) => ({ ...x, tarih: id.slice(`g-${tur}-`.length) })).sort((a, b) => a.tarih.localeCompare(b.tarih));
    const adet = adedi(ayar, tur) || kayitlar.at(-1)?.adet;
    const donem = (ilk, son) => {
      const l = kayitlar.filter((x) => x.tarih >= ilk && x.tarih <= son);
      const topla = (liste, alan) => liste.reduce((t, x) => t + x[alan], 0);
      const ortalama = (alan) => {
        const dolu = l.filter((x) => Number.isFinite(x[alan]));
        return dolu.length ? topla(dolu, alan) / topla(dolu, 'adet') * adet : null;
      };
      return l.length ? { gun: l.length, soru: topla(l, 'adet'), yanlis: ortalama('yanlis'), sure: ortalama('sure') } : null;
    };
    return { tur, ad: GUNLUK[tur].ad, adet, son: donem(gunEkle(gun, -6), gun), onceki: donem(gunEkle(gun, -13), gunEkle(gun, -7)) };
  }).filter((x) => x.son || x.onceki);
}

// Yedekten ya da hesaptan gelen ayar
export const gunlukGecerliMi = (l) => Array.isArray(l) && l.every((x) => x && typeof x.id === 'string' && sayiMi(x.adet));
