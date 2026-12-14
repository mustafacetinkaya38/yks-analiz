// Deneme raporu: konu başına net kaybı ve tekrar önerisi.
// Yanlış 1,25 net götürür (1 doğru + 1/4 ceza), boş 1 net.
import { HATA_TURLERI, toplamlar } from './sinavlar.js';

export const KAYIP = { yanlis: 1.25, bos: 1 };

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

// Yanlış ve boşlarının hepsi eklenmemiş denemeler, en yeni önce: [{ deneme, eklenen, beklenen }]
// Hiç çözülmemiş bölümün (0 doğru, 0 yanlış) boşları beklenmez. eklemeBitti: kullanıcı "Eklemeyeceğim" dedi.
export function eksikDenemeler(denemeler, sorular) {
  return denemeler.filter((d) => !d.eklemeBitti).map((deneme) => ({
    deneme,
    eklenen: sorular.filter((s) => s.denemeId === deneme.id).length,
    beklenen: deneme.bolumler.filter((b) => b.d + b.y > 0).reduce((t, b) => t + b.y + b.b, 0),
  })).filter((x) => x.eklenen < x.beklenen)
    .sort((a, b) => b.deneme.tarih.localeCompare(a.deneme.tarih) || b.deneme.olusturma - a.deneme.olusturma);
}

// Konuya göre gruplar, en çok net götürenden aza sıralar.
export function denemeRaporu(sorular) {
  const konular = new Map();
  const hataMap = new Map();
  const toplam = bosGrup();
  const konusuz = bosGrup();
  konusuz.sorular = [];

  for (const s of sorular) {
    ekle(toplam, s);
    const ht = s.hataTuru || '';
    if (!hataMap.has(ht)) hataMap.set(ht, { kod: ht, ...bosGrup() });
    ekle(hataMap.get(ht), s);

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
  // Hata türleri sabit sırada; işaretlenmemişler en sonda.
  const sira = [...HATA_TURLERI.map((h) => h.kod), ''];
  const hataTurleri = sira.filter((k) => hataMap.has(k)).map((k) => hataMap.get(k));

  return { toplam, konular: liste, enCok: liste.slice(0, 3), konusuz, hataTurleri };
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
    ?? 'Konuyu tekrar et ve 20 soru çöz. Soruların hata türünü işaretlersen öneri daha isabetli olur.';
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
  const ilgili = sorular.filter((s) => denemeMap.has(s.denemeId));
  const r = denemeRaporu(ilgili);

  for (const g of r.konular) {
    const idler = new Set(g.sorular.map((s) => s.denemeId));
    g.denemeSayisi = idler.size;
    g.sonTarih = [...idler].map((id) => denemeMap.get(id).tarih).sort().at(-1);
  }
  const tekrarEdenler = r.konular
    .filter((g) => g.denemeSayisi >= TEKRAR_ESIGI)
    .sort((a, b) => b.denemeSayisi - a.denemeSayisi || b.kayip - a.kayip || a.konu.localeCompare(b.konu, 'tr'));

  // Fotoğrafı eklenmiş en az bir sorusu olan deneme sayısı (analizin kapsamı)
  const sorusuOlan = new Set(ilgili.map((s) => s.denemeId)).size;

  return { ...r, denemeSayisi: secili.length, toplamDeneme, sorusuOlan, tekrarEdenler, ortakEksikler: ortakEksikler(ilgili) };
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
