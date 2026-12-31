// Seri: programında iş olan gün, işlerin hepsi o gün bitince seri bir artar; bitmezse gün dönünce bozulur.
// Sayılan işler: koç planının ya da haftalık programın o güne yazdıkları. Paragraf, problem, kendi eklediği konular ve Tekrar sayılmaz.
// İşi olmayan gün (dinlenme, dondurulmuş program, haftanın "nasıldı?" sorusunun günü) seriyi ne artırır ne bozar.
// Haftası dolup uygulaması açılmayan çalışma günleri kaçmış sayılır, yoksa seri hiç bozulmazdı.
// Geri getirme: kaçan günün işleri, seri bozulduktan sonraki kurtarmaSaat içinde biterse seri kaldığı sayıya döner (o gün ayrıca +1 olmaz).
//
// 'seri' ayarı: [{ id: gün, isler: [{ id, ad }] }]; son günlerden eskisi { id: gün, sonuc: 'tam' | 'kurtarildi' | 'kacti' }.
// Günün işleri ayrıca saklanır: program sonradan değişince (haftayı toparla, koçun planı) geçmiş gün değişmesin.
// Bugünün kaydı programla birlikte yenilenir, gün dönünce donar.
// Kayıttan önceki günler de sayılır: ilk kayıttan geriye doğru, işleri zamanında bitmiş günler; işi olmayan ya da eksik kalan güne gelince durur.

import { calismaGunu as yerelGun, gunBaslangici as gunBasi, gunEkle, programDurumu, programsizGun } from './program.js';
// Gün, takvim gününün gece yarısında değil GUN_SONU_SAAT'te (04:00) biter; aşağıdaki yerelGun ve gunBasi buna göredir

// Kolay değişsin diye burada: seri bozulduktan sonra kaç saat içinde geri getirilebilir, bir ayda kaç kez
export const SERI_AYARI = { kurtarmaSaat: 24, aylikHak: 3 };

const EN_ESKI = 60; // uygulama uzun süre açılmadıysa en çok bu kadar gün geriye bakılır
const ayrintiGun = (ayar) => Math.max(7, Math.ceil(ayar.kurtarmaSaat / 24) + 2); // bundan eski günün yalnızca sonucu kalır

// girdi: { plan: koç planı ya da null, kayitlar: haftalık program, biten: 'gorevler' ayarı }
export function gununIsleri({ plan, kayitlar, biten }, gun) {
  const gunler = plan ? plan.gunler : programDurumu(kayitlar, biten, gun).hafta?.gunler ?? [];
  return gunler.filter((g) => g.tarih === gun).flatMap((g) => g.gorevler).map(({ id, ad }) => ({ id: String(id), ad: String(ad ?? '') }));
}


// sayi: şu anki seri; bugun: 'tam' | 'acik' | null (bugün iş yok); donen: dün kaçtı ama geri getirildi
// kurtar: geri getirilebilecek seri { gun, sayi, sonAn, eksik: bitmemiş işler, hak } ya da null
// hakBitti: bozulan seri geri getirilebilirdi ama o ayın hakları bitmiş; sonuclar: gün → sonuc
export function seriDurumu(seri, biten, simdi = Date.now(), ayar = SERI_AYARI) {
  const gun = yerelGun(simdi);
  const kullanilan = {};
  const hakki = (g) => ayar.aylikHak - (kullanilan[g.slice(0, 7)] ?? 0);
  const sonuclar = new Map();
  let [sayi, bugun, kurtar, hakBitti] = [0, null, null, false];
  for (const k of [...seri].sort((a, b) => a.id.localeCompare(b.id))) {
    if (k.id > gun) break;
    if (!k.sonuc && !k.isler.length) continue;
    const gunSonu = gunBasi(gunEkle(k.id, 1));
    const sonAn = gunSonu + ayar.kurtarmaSaat * 3600000;
    const bitis = (x) => (biten[x.id] ? new Date(biten[x.id].bitti).getTime() : Infinity);
    const son = k.sonuc ? null : Math.max(...k.isler.map(bitis));
    const sonuc = k.sonuc ?? (son < gunSonu ? 'tam' : k.id === gun ? 'acik'
      : sayi && son <= sonAn && hakki(k.id) > 0 ? 'kurtarildi' : 'kacti');
    if (k.id === gun) bugun = sonuc;
    if (sonuc === 'acik') continue;
    sonuclar.set(k.id, sonuc);
    if (sonuc === 'tam') sayi++;
    else if (sonuc === 'kurtarildi') kullanilan[k.id.slice(0, 7)] = (kullanilan[k.id.slice(0, 7)] ?? 0) + 1;
    else {
      if (sayi) {
        const olur = !k.sonuc && simdi < sonAn;
        hakBitti = olur && hakki(k.id) <= 0;
        kurtar = olur && !hakBitti ? { gun: k.id, sayi, sonAn, eksik: k.isler.filter((x) => !biten[x.id]), hak: hakki(k.id) } : null;
      }
      sayi = 0;
    }
  }
  return { sayi, bugun, kurtar, hakBitti, donen: sonuclar.get(gunEkle(gun, -1)) === 'kurtarildi', sonuclar };
}

// Bugünün işlerini ve uygulamanın açılmadığı günleri yazar, eskileri kısaltır. Değişen bir şey yoksa null
export function seriKaydi(seri, girdi, simdi = Date.now(), ayar = SERI_AYARI) {
  const gun = yerelGun(simdi);
  // İleri tarihli kayıt: iş de ileri tarihte bitmişse cihazın saati şimdi geri, dokunulmaz.
  // Değilse saat bir ara ileri gitmiş: o günler silinir, yoksa gerçek günler yazılamaz
  const bugune = seri.filter((k) => k.id <= gun);
  if (bugune.length < seri.length && Object.values(girdi.biten).some((b) => yerelGun(new Date(b.bitti).getTime()) > gun)) return null;
  const son = bugune.map((k) => k.id).sort().at(-1);
  const yeni = new Map(bugune.map((k) => [k.id, k]));
  const ilk = son && son < gun ? gunEkle(son, 1) : gun;
  for (let g = ilk < gunEkle(gun, -EN_ESKI) ? gunEkle(gun, -EN_ESKI) : ilk; g <= gun; g = gunEkle(g, 1)) {
    yeni.set(g, g < gun && !girdi.plan && programsizGun(girdi.kayitlar, girdi.biten, g) ? { id: g, sonuc: 'kacti' } : { id: g, isler: gununIsleri(girdi, g) });
  }
  // Eksik kalan gün de yazılır: sonradan programdan çıkarsa daha geriye gidilmesin
  const tamMi = (g) => seriDurumu([yeni.get(g)], girdi.biten, simdi, ayar).sonuclar.get(g);
  let g = [...yeni.keys()].sort()[0];
  while (tamMi(g) !== 'kacti' && (g = gunEkle(g, -1)) >= gunEkle(gun, -EN_ESKI)) {
    const isler = gununIsleri(girdi, g);
    if (!isler.length) break;
    yeni.set(g, { id: g, isler });
  }
  if (!son && ![...yeni.values()].some((k) => k.sonuc || k.isler.length)) return null; // programı hiç olmamış
  const { sonuclar } = seriDurumu([...yeni.values()], girdi.biten, simdi, ayar);
  const sonuc = [...yeni.values()].sort((a, b) => a.id.localeCompare(b.id)).flatMap((k) => (k.sonuc || k.id >= gunEkle(gun, -ayrintiGun(ayar)) ? [k]
    : k.isler.length ? [{ id: k.id, sonuc: sonuclar.get(k.id) }] : []));
  return JSON.stringify(sonuc) === JSON.stringify(seri) ? null : sonuc;
}

// Biten işler değişmeden önce (serisi olmayan eski yedek yüklenirken) tamamlanmış günlerin sonucunu yazar, "kaçtı"ya dönmesinler
export function seriDondur(seri, biten, simdi = Date.now()) {
  const { sonuclar } = seriDurumu(seri, biten, simdi);
  return seri.map((k) => (!k.sonuc && k.id < yerelGun(simdi) && ['tam', 'kurtarildi'].includes(sonuclar.get(k.id)) ? { id: k.id, sonuc: sonuclar.get(k.id) } : k));
}

// Yedekten ya da hesaptan gelen kayıt
export const seriGecerliMi = (l) => Array.isArray(l) && l.every((k) => k && /^\d{4}-\d\d-\d\d$/.test(k.id) && !Number.isNaN(Date.parse(k.id))
  && (k.sonuc !== undefined ? ['tam', 'kurtarildi', 'kacti'].includes(k.sonuc)
    : Array.isArray(k.isler) && k.isler.every((x) => x && typeof x.id === 'string' && typeof x.ad === 'string')));
