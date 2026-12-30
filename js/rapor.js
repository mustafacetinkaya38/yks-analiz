// Deneme raporu: konu başına net kaybı ve tekrar önerisi.
// Yanlış 1,25 net götürür (1 doğru + 1/4 ceza), boş 1 net.
import { ALT_DERSLER, HATA_TURLERI, SINAVLAR, bakilacakMi, bolumBul, hataTuruAdi, listeOzeti, netHesapla, toplamlar } from './sinavlar.js';
import { dersBul } from './konular.js';

export const KAYIP = { yanlis: 1.25, bos: 1 };

const kacanlar = (sorular) => sorular.filter((s) => !bakilacakMi(s)); // "Tekrar bakılacak" sorular kaçan sayılmaz

export function soruKaybi(s) {
  return KAYIP[s.durum] ?? KAYIP.yanlis;
}

function bosGrup() {
  return { soru: 0, yanlis: 0, bos: 0, kayip: 0 };
}

function ekle(g, s) {
  g.soru++;
  g[s.durum === 'bos' ? 'bos' : 'yanlis']++;
  g.kayip += soruKaybi(s);
}

export const cozulmemis = (b) => b.d + b.y === 0;

// Denemede kaçan soruların dökümü. Tek tek eklenmesi beklenen yalnızca yapılamayanlar:
//  dikkat, sure: denemede sayı olarak girilir (deneme.dikkat, deneme.sure; girilmediyse 0 sayılır)
//  Hiç çözülmemiş bölümün boşları sayılmaz; "süre yetmedi" diye seçildiyse (bolum.sureYetmedi) hepsi süreye yazılır.
//  sureCozemedi: süre yetmeyenler evde çözülünce yine çözülemeyen sayısı; henüz bakılmadıysa null.
//  Çözülemeyenler yapılamayanlara eklenir.
//  sorular (isteğe bağlı): denemenin soruları; dikkat ya da süre diye işaretlenenler yazılan sayıyı aşarsa o esas alınır.
export function kacanDagilimi(d, sorular = []) {
  const sayi = (kod) => (d[kod] == null ? 0 : Math.max(d[kod], sorular.filter((s) => s.hataTuru === kod).length));
  const cozulenSure = sayi('sure');
  const kacan = d.bolumler.filter((b) => !cozulmemis(b)).reduce((t, b) => t + b.y + b.b, 0);
  const bakilmayan = d.bolumler.filter((b) => cozulmemis(b) && b.sureYetmedi).reduce((t, b) => t + b.b, 0);
  const dikkat = sayi('dikkat');
  const sure = cozulenSure + bakilmayan;
  // Sonradan soruların işareti kaldırılmış olabilir: çözülemeyen, süre yetmeyenden çok olamaz
  const sureCozemedi = sure && d.sureCozemedi != null ? Math.min(d.sureCozemedi, sure) : null;
  return {
    kacan: kacan + bakilmayan, dikkat, sure, cozulenSure, sureCozemedi,
    yapamadi: Math.max(0, kacan - dikkat - cozulenSure) + (sureCozemedi ?? 0),
    girildi: d.dikkat != null || d.sure != null || bakilmayan > 0,
  };
}

// Yapılamayanların arasında sayılacak eklenmiş sorular. Denemede sayısı girilmişse, tek tek dikkat ya da süre
// diye işaretlenmiş sorular o sayının içindedir, ikinci kez sayılmaz. Evde de çözülemeyen süre soruları
// yapılamayanlara geçtiği için o kadarı yeniden katılır. (Hiç bakılmamış bölümün boşları işaretli sorulara karışmaz.)
function sayilanSorular(sorular, g) {
  sorular = kacanlar(sorular);
  const sureli = g.cozulenSure ? sorular.filter((s) => s.hataTuru === 'sure') : [];
  const ayri = sorular.filter((s) => !(s.hataTuru === 'dikkat' && g.dikkat) && !sureli.includes(s));
  return [...ayri, ...sureli.slice(0, Math.max(0, Math.min(g.sureCozemedi ?? 0, g.yapamadi - ayri.length)))];
}

// { eklenen, beklenen }: yapılamayan sorulardan kaçı eklendi. sorular: yalnızca bu denemeninkiler
export function eklemeDurumu(deneme, sorular) {
  const g = kacanDagilimi(deneme, sorular);
  return { eklenen: sayilanSorular(sorular, g).length, beklenen: g.yapamadi };
}

// Geometri, Temel Matematik'in içindedir; eski denemelerde sosyal dersler tek bölümde durur
function sorununBolumu(deneme, s) {
  const ad = dersBul(deneme.tur, s.ders)?.bolum;
  return ad && (deneme.bolumler.find((b) => b.ad === ad) ?? deneme.bolumler.find((b) => ALT_DERSLER[b.ad]?.includes(ad)));
}

// Eklenecek soru çoksa hepsi birden istenmez, en çok yanlışı olan dersten başlanır (kullanıcı kararı, 2026-12-30).
// { ad, yanlis, bos }: soruları daha eklenmemiş bölümlerden yanlışı en çok olan (eşitse boşu); az soru kaldıysa null.
// Bir dersten birkaç soru kalması (dikkat, süre) onu bitmemiş saymaz: eklenen yarıyı geçince sıradakine geçilir.
// Dersi daha seçilmemiş sorular (fotoğraftan eklenenler) sırayla en çok yanlışı olan derslere sayılır.
export const COK_SORU = 15;
export function ilkDers(deneme, sorular) {
  const { eklenen, beklenen } = eklemeDurumu(deneme, sorular);
  if (beklenen - eklenen < COK_SORU) return null;
  const eklenenler = new Map();
  for (const s of kacanlar(sorular)) {
    const b = sorununBolumu(deneme, s);
    eklenenler.set(b, (eklenenler.get(b) ?? 0) + 1);
  }
  let derssiz = eklenenler.get(undefined) ?? 0;
  const siradaki = birlesikler(deneme.bolumler, (b) => !cozulmemis(b)).filter((x) => x.y + x.b > 0).sort((x, y) => y.y - x.y || y.b - x.b);
  for (const x of siradaki) {
    const eksik = Math.ceil((x.y + x.b) / 2) - x.bolumler.reduce((t, b) => t + (eklenenler.get(b) ?? 0), 0);
    if (eksik > derssiz) return { ad: x.ad, yanlis: x.y, bos: x.b };
    derssiz -= Math.max(0, eksik);
  }
  return null;
}

// Sözelde Tarih-1 ile Tarih-2 (Coğrafya da) tek derstir: sorunun hangisinden geldiği bilinmez, birlikte sayılır
// sayilir: yanlışı ve boşu sayılacak bölümler
function birlesikler(bolumler, sayilir = () => true) {
  const m = new Map();
  for (const b of bolumler) {
    const ad = b.ad.replace(/-[12]$/, '');
    const x = m.get(ad) ?? { y: 0, b: 0, bolumler: [] };
    const n = sayilir(b) ? b : { y: 0, b: 0 };
    m.set(ad, { ad: x.bolumler.length ? ad : b.ad, y: x.y + n.y, b: x.b + n.b, bolumler: [...x.bolumler, b] });
  }
  return [...m.values()];
}

// Yanlışından ya da boşundan çok soru eklenmiş bölümler: [{ ad, y, b, yanlis, bos }] (y, b: denemede yazılan; yanlis, bos: eklenen).
// Hiçbir bölüm aşılmamış ama toplam aşılmışsa (dersi seçilmemiş sorular) tek satır, ad boş.
export function fazlaSorular(deneme, sorular) {
  sorular = kacanlar(sorular);
  const say = (l) => ({ yanlis: l.filter((s) => s.durum !== 'bos').length, bos: l.filter((s) => s.durum === 'bos').length });
  const asan = (x) => x.yanlis > x.y || x.bos > x.b;
  const bolumu = (s) => sorununBolumu(deneme, s);
  const fazla = birlesikler(deneme.bolumler)
    .map(({ bolumler, ...x }) => ({ ...x, ...say(sorular.filter((s) => bolumler.includes(bolumu(s)))) })).filter(asan);
  if (fazla.length) return fazla;
  const { y, b } = toplamlar(deneme);
  return [{ ad: '', y, b, ...say(sorular) }].filter(asan);
}

const enYeniOnce = (a, b) => b.deneme.tarih.localeCompare(a.deneme.tarih) || b.deneme.olusturma - a.deneme.olusturma;

// Yapılamayan sorularının hepsi eklenmemiş denemeler, en yeni önce: [{ deneme, eklenen, beklenen }]
// eklemeBitti: kullanıcı "Eklemeyeceğim" dedi.
export function eksikDenemeler(denemeler, sorular) {
  return denemeler.filter((d) => !d.eklemeBitti)
    .map((deneme) => ({ deneme, ...eklemeDurumu(deneme, sorular.filter((s) => s.denemeId === deneme.id)) }))
    .filter((x) => x.eklenen < x.beklenen)
    .sort(enYeniOnce);
}

// Süresi yetmeyen soruları henüz evde çözülmemiş denemeler, en yeni önce: [{ deneme, sure }]
// sureGecildi: kullanıcı "Çözmeyeceğim" dedi.
export function sureBekleyenler(denemeler, sorular) {
  return denemeler.filter((d) => !d.sureGecildi)
    .map((deneme) => ({ deneme, ...kacanDagilimi(deneme, sorular.filter((s) => s.denemeId === deneme.id)) }))
    .filter((x) => x.sure && x.sureCozemedi === null)
    .sort(enYeniOnce);
}

// Deneme takvimi. gecen: günü geçmiş ama sonucu girilmemişler (en yeni önce); siradaki: en yakın gündekiler
// (aynı gün iki sınav olabilir); kalan: o güne kaç gün var. gun: bugünün "YYYY-AA-GG"si
export function takvimDurumu(takvim, gun) {
  const sirali = [...takvim].sort((a, b) => a.tarih.localeCompare(b.tarih));
  const ilk = sirali.find((x) => x.tarih >= gun)?.tarih;
  return {
    gecen: sirali.filter((x) => x.tarih < gun).reverse(),
    siradaki: sirali.filter((x) => x.tarih === ilk),
    kalan: ilk && Math.round((Date.parse(ilk) - Date.parse(gun)) / 86400000),
  };
}

// Deneme öncesi hatırlatma: son denemelerde en çok tekrar eden konu ve en çok net götüren neden (yoksa undefined)
export function denemeOncesi(denemeler, sorular, tur, sonN) {
  const r = gecmisRaporu(denemeler, sorular, tur, sonN);
  const nedenler = new Map();
  for (const { kod, kayip } of r.nedenler) {
    if (!kod || !kayip) continue;
    const ana = kod.startsWith('sure') ? 'sure' : kod; // sürenin üç satırı tek neden
    nedenler.set(ana, (nedenler.get(ana) ?? 0) + kayip);
  }
  const [neden] = [...nedenler].map(([kod, kayip]) => ({ ad: hataTuruAdi(kod), kayip })).sort((a, b) => b.kayip - a.kayip);
  return { konu: r.tekrarEdenler[0], neden, denemeSayisi: r.denemeSayisi };
}

// Nedenlere göre net kaybı: soruların kendi nedenleri ve denemelerde sayı olarak girilen dikkat ile süre.
// Sayı olarak girilenlerin kaçı yanlış kaçı boş bilinmez: dikkat önce yanlışlardan, süre önce boşlardan sayılır.
const SURE_SATIRLARI = [
  { kod: 'sureCozdu', ad: 'Süre, evde çözdün' },
  { kod: 'sureBekliyor', ad: 'Süre, henüz bakılmadı' },
];
export function nedenDokumu(denemeler, sorular) {
  const satirlar = new Map([...HATA_TURLERI, ...SURE_SATIRLARI, { kod: '', ad: '' }]
    .map(({ kod, ad }) => [kod, { kod, ad, soru: 0, kayip: 0 }]));
  const yaz = (kod, soru, kayip) => {
    const x = satirlar.get(satirlar.has(kod) ? kod : '');
    x.soru += soru;
    x.kayip += kayip;
  };
  for (const d of denemeler) {
    const kendi = sorular.filter((s) => s.denemeId === d.id);
    const g = kacanDagilimi(d, kendi);
    const t = toplamlar({ bolumler: d.bolumler.filter((b) => !cozulmemis(b) || b.sureYetmedi) }); // hiç bakılmayan bölümün boşları kaçan sayılmaz
    for (const s of sayilanSorular(kendi, g)) yaz(s.hataTuru || '', 1, soruKaybi(s));
    const yanlis = Math.min(g.dikkat, t.y);
    yaz('dikkat', g.dikkat, yanlis * KAYIP.yanlis + (g.dikkat - yanlis) * KAYIP.bos);
    const sure = g.sure - (g.sureCozemedi ?? 0);
    const bos = Math.min(sure, t.b);
    yaz(g.sureCozemedi === null ? 'sureBekliyor' : 'sureCozdu', sure, bos * KAYIP.bos + (sure - bos) * KAYIP.yanlis);
  }
  return [...satirlar.values()].filter((x) => x.soru);
}

// Konuya göre gruplar, en çok net götürenden aza sıralar. hepsi: "Tekrar bakılacak" sorular da sayılsın (yalnızca soru sayısı için)
export function denemeRaporu(sorular, hepsi = false) {
  const konular = new Map();
  const toplam = bosGrup();
  const konusuz = bosGrup();
  konusuz.sorular = [];

  for (const s of hepsi ? sorular : kacanlar(sorular)) {
    ekle(toplam, s);
    if (!s.konu) {
      ekle(konusuz, s);
      konusuz.sorular.push(s);
      continue;
    }
    const anahtar = `${s.ders}|${s.konu}`;
    if (!konular.has(anahtar)) {
      konular.set(anahtar, { ders: s.ders, konu: s.konu, ...bosGrup(), altKonular: [], ipuclari: [], ilgililer: {}, hatalar: {}, sorular: [] });
    }
    const g = konular.get(anahtar);
    ekle(g, s);
    g.sorular.push(s);
    if (s.altKonu && !g.altKonular.includes(s.altKonu)) g.altKonular.push(s.altKonu);
    for (const k of s.ilgiliKonular ?? []) g.ilgililer[k] = (g.ilgililer[k] ?? 0) + 1;
    if (s.ipucu && !g.ipuclari.includes(s.ipucu)) g.ipuclari.push(s.ipucu);
    if (s.hataTuru) g.hatalar[s.hataTuru] = (g.hatalar[s.hataTuru] ?? 0) + soruKaybi(s);
  }

  const liste = [...konular.values()].sort(
    (a, b) => b.kayip - a.kayip || b.soru - a.soru || a.konu.localeCompare(b.konu, 'tr')
  );
  return { toplam, konular: liste, enCok: liste.slice(0, 3), konusuz };
}

// Konuda en çok net götüren hata türü (eşitlikte listedeki sıra)
export function baskinHata(g) {
  let enIyi = '';
  for (const h of HATA_TURLERI) {
    if ((g.hatalar[h.kod] ?? 0) > (g.hatalar[enIyi] ?? 0)) enIyi = h.kod;
  }
  return enIyi;
}

const ONERILER = {
  bilgi: 'Konu anlatımını baştan tekrar et, ardından kolaydan zora 20–30 soru çöz.',
  dikkat: 'Soru kökünü işaretleyerek oku ("değildir", "en az" gibi ifadelerin altını çiz); işlemleri kâğıda eksiksiz yaz, bulduğun sonucu soruya geri koyup kontrol et.',
  sure: 'Konuyu biliyorsun, hızlanman gerek: bu konudan 10 soruluk süreli mini testler çöz.',
  anlamadim: 'Çözümlü örneklerle bu konunun soru tiplerini incele, sonra benzer soruları kendin çöz.',
};

export function tekrarOnerisi(g) {
  return ONERILER[baskinHata(g)]
    ?? 'Konuyu tekrar et ve 20 soru çöz. Soruların nedenini seçersen öneri daha isabetli olur.';
}

// ---- Geçmiş: bir sınav türündeki bütün denemeler ----
// Tekrar eden hata: aynı konudan en az 2 farklı denemede soru kaçmış olması.
export const TEKRAR_ESIGI = 2;

// sonN: verilirse yalnızca o türün en yeni N denemesi hesaba girer (eski, kapanmış eksikler karışmasın).
export function gecmisRaporu(denemeler, sorular, tur, sonN = null) {
  let secili = denemeler.filter((d) => d.tur === tur);
  const toplamDeneme = secili.length;
  if (sonN) {
    secili = secili
      .sort((a, b) => b.tarih.localeCompare(a.tarih) || b.olusturma - a.olusturma)
      .slice(0, sonN);
  }
  const denemeMap = new Map(secili.map((d) => [d.id, d]));
  const ilgili = kacanlar(sorular).filter((s) => denemeMap.has(s.denemeId));
  const r = denemeRaporu(ilgili);

  for (const g of r.konular) {
    const idler = new Set(g.sorular.map((s) => s.denemeId));
    g.denemeSayisi = idler.size;
    g.sonTarih = [...idler].map((id) => denemeMap.get(id).tarih).sort().at(-1);
  }
  const tekrarEdenler = r.konular
    .filter((g) => g.denemeSayisi >= TEKRAR_ESIGI)
    .sort((a, b) => b.denemeSayisi - a.denemeSayisi || b.kayip - a.kayip || a.konu.localeCompare(b.konu, 'tr'));

  // Sorusu olan denemeler (analizin kapsamı), eskiden yeniye. g.cikti: konu bunların hangilerinde çıktı
  const sorulular = new Set(ilgili.map((s) => s.denemeId));
  const sirali = secili.filter((d) => sorulular.has(d.id)).sort((a, b) => a.tarih.localeCompare(b.tarih) || a.olusturma - b.olusturma);
  for (const g of r.konular) g.cikti = sirali.map((d) => g.sorular.some((s) => s.denemeId === d.id));
  const sorusuOlan = sorulular.size;

  return { ...r, nedenler: nedenDokumu(secili, ilgili), denemeSayisi: secili.length, toplamDeneme, sorusuOlan, tekrarEdenler, ortakEksikler: ortakEksikler(ilgili) };
}

// Ortak eksik: birden çok farklı ana konunun sorusunda "ilgili konu" olarak çıkan konu.
// Örn. Türev, Limit ve Parabol sorularında Fonksiyonlar → tek tekrarla birkaç konuda net kazanılabilir.
export function ortakEksikler(sorular) {
  const harita = new Map();
  for (const s of sorular) {
    if (!s.konu) continue;
    for (const k of s.ilgiliKonular ?? []) {
      if (k === s.konu) continue;
      const g = harita.get(k) ?? { konu: k, soru: 0, kayip: 0, anaKonular: new Map() };
      g.soru++;
      g.kayip += soruKaybi(s);
      g.anaKonular.set(s.konu, (g.anaKonular.get(s.konu) ?? 0) + 1);
      harita.set(k, g);
    }
  }
  return [...harita.values()]
    .filter((g) => g.anaKonular.size >= 2)
    .map((g) => ({ ...g, anaKonular: [...g.anaKonular.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k) }))
    .sort((a, b) => b.anaKonular.length - a.anaKonular.length || b.soru - a.soru || a.konu.localeCompare(b.konu, 'tr'));
}

// Bir sınav türündeki denemelerin net gidişatı (eskiden yeniye).
// rekor: en yüksek net (eşitlikte ilk ulaşılan); yeniRekor: son deneme öncekilerin hepsini geçtiyse.
// Sıralama: katılımcı sayısı girilmiş en az 2 deneme varsa kıyas yüzdelik dilimle yapılır
// (120/400 okul denemesi, 21.300/152.000 Türkiye genelinden iyi görünmesin); yoksa ham sıralamayla.
// siraliListe: kıyasta kullanılan denemeler; enIyiSiralama: bunların en iyisi; disarida: kıyasa girmeyenler.
export function gidisat(denemeler, tur) {
  const liste = denemeler
    .filter((d) => d.tur === tur)
    .sort((a, b) => a.tarih.localeCompare(b.tarih) || a.olusturma - b.olusturma)
    .map((d) => ({
      id: d.id, tarih: d.tarih, ad: d.ad ?? '', net: toplamlar(d).net,
      siralama: d.siralama ?? null, katilimci: d.katilimci ?? null, bolumler: d.bolumler,
    }));
  if (!liste.length) return null;
  const son = liste[liste.length - 1];
  const rekor = liste.reduce((a, b) => (b.net > a.net + 1e-9 ? b : a));
  const sirali = liste.filter((x) => x.siralama);
  sirali.forEach((x) => { x.yuzde = x.katilimci ? (x.siralama / x.katilimci) * 100 : null; });
  const yuzdelikli = sirali.filter((x) => x.yuzde !== null);
  const siralamaOlcu = yuzdelikli.length >= 2 ? 'yuzde' : 'ham';
  const siraliListe = siralamaOlcu === 'yuzde' ? yuzdelikli : sirali;
  const deger = (x) => (siralamaOlcu === 'yuzde' ? x.yuzde : x.siralama);
  return {
    liste,
    son,
    onceki: liste.length > 1 ? liste[liste.length - 2] : null,
    rekor,
    yeniRekor: liste.length > 1 && rekor === son,
    ortalama: liste.reduce((t, x) => t + x.net, 0) / liste.length,
    sirali,
    siralamaOlcu,
    siraliListe,
    siralamaDegeri: deger,
    disarida: sirali.length - siraliListe.length,
    enIyiSiralama: siraliListe.length ? siraliListe.reduce((a, b) => (deger(b) < deger(a) ? b : a)) : null,
  };
}

// Son denemelerin ortalaması ve ondan önceki aynı sayıda denemeninki: tek deneme şansa bağlıdır, ortalama gidişi gösterir.
// k: kaç deneme (dört denemeden azsa 1, yani son deneme ile bir önceki). onceki: karşılaştıracak deneme yoksa null
export const kacDeneme = (n) => (n < 4 ? 1 : Math.min(5, Math.floor(n / 2)));
const ort = (l) => (l.length ? l.reduce((t, x) => t + x, 0) / l.length : null);
export function sonOrtalama(degerler, k = kacDeneme(degerler.length)) {
  return { k, son: ort(degerler.slice(-k)), onceki: ort(degerler.slice(-2 * k, -k)) };
}

// Derslerin son durumu, sınavdaki sırayla: [{ ad, soru, son, onceki, alt: [{ ad, soru, son }] }]. liste: gidisat().liste
// Çözülmemiş bölüm ortalamaya girmez. Son k denemede hiç çözülmemiş ders listede olmaz; önceki k denemenin birinde bile çözülmemişse fark yazılmaz (null).
export function dersGidisati(liste, tur) {
  const k = kacDeneme(liste.length);
  const ders = (ad) => {
    const cozulen = (l) => l.map((x) => bolumBul(x.bolumler, ad)).filter((b) => b && !cozulmemis(b));
    const son = cozulen(liste.slice(-k));
    const onceki = cozulen(liste.slice(-2 * k, -k));
    if (!son.length) return null;
    const net = (l) => ort(l.map((x) => netHesapla(x.d, x.y)));
    const b = son.at(-1);
    return { ad, soru: b.d + b.y + b.b, son: net(son), onceki: onceki.length === k ? net(onceki) : null };
  };
  return listeOzeti({ tur, bolumler: SINAVLAR[tur].bolumler.map((b) => ({ ...b, d: 0, y: 0, b: 0 })) }).map((b) => ders(b.ad)).filter(Boolean)
    .map((x) => ({ ...x, alt: tur === 'TYT' ? (ALT_DERSLER[x.ad] ?? []).map(ders).filter(Boolean) : [] }));
}

// Öğretmene gönderilen deneme özeti (kart.js ozetResmi çizer).
//  onceki: aynı türde bir önceki denemenin neti; konular: en çok net götüren önce, denemeSayisi: bu deneme dahil
//  son sonN denemenin kaçında çıktığı (bakilan: bunların kaçına soru eklenmiş); konusuz: konusu seçilmemiş soru sayısı
export function denemeOzeti(deneme, denemeler, sorular, sonN) {
  const g = gidisat(denemeler, deneme.tur);
  const sira = g.liste.findIndex((x) => x.id === deneme.id);
  const buraya = new Set(g.liste.slice(0, sira + 1).map((x) => x.id)); // sonraki denemeler karışmaz
  const gecmis = gecmisRaporu(denemeler.filter((d) => buraya.has(d.id)), sorular, deneme.tur, sonN);
  const kac = new Map(gecmis.konular.map((k) => [`${k.ders}|${k.konu}`, k.denemeSayisi]));
  const kendi = kacanlar(sorular).filter((s) => s.denemeId === deneme.id);
  const r = denemeRaporu(kendi);
  const nedenler = new Map();
  for (const { kod, ad, soru, kayip } of nedenDokumu([deneme], kendi)) {
    const yazi = kod === 'sureCozdu' ? 'Süre yetmedi, evde çözüldü' : kod === 'sureBekliyor' ? hataTuruAdi('sure') : ad || 'Nedeni seçilmemiş';
    const x = nedenler.get(yazi) ?? { ad: yazi, soru: 0, kayip: 0 };
    nedenler.set(yazi, { ...x, soru: x.soru + soru, kayip: x.kayip + kayip });
  }
  return {
    net: toplamlar(deneme).net,
    onceki: g.liste[sira - 1]?.net ?? null,
    bakilan: gecmis.sorusuOlan,
    konular: r.konular.map((k) => ({
      ders: k.ders, konu: k.konu, yanlis: k.yanlis, bos: k.bos, denemeSayisi: kac.get(`${k.ders}|${k.konu}`),
      nedenler: HATA_TURLERI.map((h) => ({ ad: h.ad, soru: k.sorular.filter((s) => s.hataTuru === h.kod).length })).filter((x) => x.soru),
    })),
    konusuz: r.konusuz.soru,
    nedenler: [...nedenler.values()],
    ...eklemeDurumu(deneme, kendi),
  };
}

// Optik kartın: girilen her deneme bir balon. Yalnızca sayıya bakar; herkesin deneme programı farklı olduğu için
// tarih ve ara verme hesaba girmez. Her şey kayıtlı denemelerden çıkar, ayrıca saklanmaz.
//  durak: 5, 10, 20, 40 ve sonra her 20 denemede bir (o zaman artis, cozulen, dogru gösterilir)
//  artis: aynı türün ilk ve son denemesi arasındaki en büyük net artışı; artan yoksa null (düşüş söylenmez)
export function optikKart(denemeler, sorular) {
  const sayi = denemeler.length;
  const durakMi = (n) => n === 5 || n === 10 || (n > 0 && n % 20 === 0);
  let sonraki = sayi + 1;
  while (!durakMi(sonraki)) sonraki++;
  let artis = null;
  for (const tur of Object.keys(SINAVLAR)) {
    const g = gidisat(denemeler, tur);
    const fark = g ? g.son.net - g.liste[0].net : 0;
    if (fark > (artis?.fark ?? 0)) artis = { tur, fark };
  }
  return {
    sayi,
    balon: Math.max(20, Math.ceil(sayi / 20) * 20),
    durak: durakMi(sayi),
    sonraki,
    artis,
    cozulen: sorular.filter((s) => s.tekrar?.sonuc === 'cozdum').length,
    dogru: denemeler.reduce((t, d) => t + toplamlar(d).d, 0),
  };
}

// "Bunları düzelttin": en az 2 denemede takılınan bir konu, sonraki 3-6 denemenin hiçbirinde çıkmamışsa (daha eskisi
// listeden düşer, kart yeni düzelenleri gösterir). Emin olunamayan tek bir deneme varsa söylenmez: soruları eksik ya da
// konusuz, süre yetmeyenlerine bakılmamış, dersin bölümü çözülmemiş. Dikkat hatası takılmak sayılmaz.
// [{ tur, ders, konu, kacan, temiz }], en yeni düzelen önce
export function duzeltilenler(denemeler, sorular) {
  const bul = [];
  const konulari = (l) => new Set(l.filter((s) => s.konu).map((s) => `${s.ders}|${s.konu}`));
  for (const tur of Object.keys(SINAVLAR)) {
    const liste = denemeler.filter((d) => d.tur === tur)
      .sort((a, b) => b.tarih.localeCompare(a.tarih) || b.olusturma - a.olusturma)
      .map(({ id, ...d }) => {
        const kendi = kacanlar(sorular).filter((s) => s.denemeId === id);
        const { eklenen, beklenen } = eklemeDurumu(d, kendi);
        const { sure, sureCozemedi } = kacanDagilimi(d, kendi);
        return {
          bolumler: d.bolumler,
          takilan: konulari(kendi.filter((s) => s.hataTuru !== 'dikkat' && s.hataTuru !== 'sure')),
          sureli: konulari(kendi.filter((s) => s.hataTuru === 'sure')),
          belli: eklenen >= beklenen && kendi.every((s) => s.konu) && !(sure && sureCozemedi === null),
        };
      });
    for (const anahtar of new Set(liste.flatMap((x) => [...x.takilan]))) {
      const [ders, konu] = anahtar.split('|');
      const temiz = liste.findIndex((x) => x.takilan.has(anahtar)); // son takılmadan sonraki deneme sayısı
      const kacan = liste.filter((x) => x.takilan.has(anahtar)).length;
      if (kacan < 2 || temiz < 3 || temiz > 6) continue;
      const bolum = dersBul(tur, ders)?.bolum;
      const temizMi = (x) => {
        // Sözelde Tarih ve Coğrafya iki bölümdür (Tarih-1, Tarih-2); konunun hangisinde olduğu bilinmez
        const b = x.bolumler.filter((y) => y.ad === bolum || y.ad.startsWith(`${ders}-`));
        return x.belli && !x.sureli.has(anahtar) && b.length > 0 && !b.some(cozulmemis);
      };
      if (liste.slice(0, temiz).every(temizMi)) bul.push({ tur, ders, konu, kacan, temiz });
    }
  }
  return bul.sort((a, b) => a.temiz - b.temiz || b.kacan - a.kacan || a.konu.localeCompare(b.konu, 'tr'));
}
