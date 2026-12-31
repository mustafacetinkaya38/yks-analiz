// Haftalık özet ve sınavdan önceki yıl özeti (#/ozet, #/ozet/yil). Yalnızca bu cihazdaki kayıtlardan hesaplanır, ayrıca bir şey saklanmaz.
// Düşen net ve yapılmayan iş yazılmaz; özet yapılanı gösterir.
import { SINAVLAR, YKS, toplamlar } from './sinavlar.js';
import { duzeltilenler, gidisat, sonOrtalama } from './rapor.js';
import { odakToplami } from './odak.js';
import { calismaGunu as yerelGun, gunEkle, okulYili } from './program.js'; // gün 04:00'te değişir

const YIL_OZETI_GUN = 7; // sınavdan kaç gün önce açılır

// Yedekten bozuk zaman gelirse özet açılmaz olmasın
const gunu = (z) => { const t = new Date(z ?? NaN).getTime(); return Number.isNaN(t) ? '' : yerelGun(t); };

// ilk ve son gün arasında yapılanlar. veri: { denemeler, sorular, biten: 'gorevler' ayarı, odak }
// cozulen: Tekrar'da en son o günlerde çözülen soru (eski cevaplar saklanmadığı için geçmiş dönemde az çıkabilir)
export function donemOzeti({ denemeler, sorular, biten, odak }, ilk, son) {
  const icinde = (gun) => gun >= ilk && gun <= son;
  const isler = Object.entries(biten).filter(([, x]) => icinde(gunu(x.bitti)));
  return {
    deneme: denemeler.filter((d) => icinde(d.tarih)).length,
    is: isler.filter(([id]) => !id.startsWith('g-')).length,
    gunluk: isler.filter(([id]) => id.startsWith('g-')).reduce((t, [, x]) => t + (Number.isInteger(x.adet) ? x.adet : 0), 0),
    eklenen: sorular.filter((s) => icinde(gunu(s.olusturma))).length,
    cozulen: sorular.filter((s) => s.tekrar?.sonuc === 'cozdum' && icinde(gunu(s.tekrar.son))).length,
    odakDk: Math.round(odakToplami(odak, ilk, son).reduce((t, x) => t + x.sn, 0) / 60),
    gun: new Set(isler.map(([, x]) => gunu(x.bitti))).size,
  };
}

// Günün haftası, Pazartesi'den Pazar'a. kac: 0 bu hafta, -1 geçen hafta
export function takvimHaftasi(gun, kac = 0) {
  const pazartesi = gunEkle(gun, -((new Date(`${gun}T12:00:00Z`).getUTCDay() + 6) % 7) + kac * 7);
  return [pazartesi, gunEkle(pazartesi, 6)];
}

// Yıl özeti sınavdan önceki hafta ve sınav günleri açılır; sınavı gelecek yıl olan 11. sınıfta (sinif) açılmaz
export const yilOzetiZamani = (gun, sinif) => sinif !== '11' && gun >= gunEkle(YKS[0], -YIL_OZETI_GUN) && gun <= YKS[1];

// Öğretim yılının başından bugüne. artis: neti en çok yükselen sınav { tur, ilk, son, fark } ya da null; rekor: denemesi en çok olan sınavın rekoru
export function yilOzeti(veri, gun, enUzunSeri = 0) {
  const ilk = `${okulYili(gun)}-07-01`;
  const denemeler = veri.denemeler.filter((d) => d.tarih >= ilk && d.tarih <= gun);
  let [artis, rekor] = [null, null];
  for (const tur of Object.keys(SINAVLAR)) {
    const g = gidisat(denemeler, tur);
    if (!g) continue;
    if (g.liste.length > (rekor?.deneme ?? 0)) rekor = { tur, net: g.rekor.net, deneme: g.liste.length };
    const netler = g.liste.map((x) => x.net);
    const { son, k } = sonOrtalama(netler);
    if (netler.length < 2 * k || netler.length < 2) continue;
    const bas = netler.slice(0, k).reduce((t, x) => t + x, 0) / k;
    if (son - bas >= 1 && son - bas > (artis?.fark ?? 0)) artis = { tur, ilk: bas, son, fark: son - bas };
  }
  return {
    ...donemOzeti({ ...veri, denemeler }, ilk, gun), artis, rekor, enUzunSeri,
    soru: denemeler.reduce((t, d) => { const x = toplamlar(d); return t + x.d + x.y; }, 0),
    dogru: denemeler.reduce((t, d) => t + toplamlar(d).d, 0),
    duzelen: duzeltilenler(denemeler, veri.sorular),
  };
}

// Serinin ulaştığı en büyük sayı. sonuclar: seri.js seriDurumu (gün → 'tam' | 'kurtarildi' | 'kacti')
export function enUzunSeri(sonuclar) {
  let [sayi, enCok] = [0, 0];
  for (const x of sonuclar?.values() ?? []) {
    sayi = x === 'kacti' ? 0 : x === 'tam' ? sayi + 1 : sayi;
    enCok = Math.max(enCok, sayi);
  }
  return enCok;
}
