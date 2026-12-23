// Haftalık program: 6 sorunun cevabından ve denemelerde yapılamayan sorulardan 7 günlük iş listesi kurar. AI yok, ağ yok.
// Kurulduğu günden başlar, 7 gün sürer; bitince "nasıldı?" sorulur ve cevaba göre yenisi kurulur (app.js).
//
// 'program' ayarı bir listedir:
//  { id: 'cevap', alan, saat: [7 gün, Pazartesi önce], bitis: { 'TYT|Fizik': 0-3 }, zor: ['TYT|Fizik'], tarz: 'tek' | 'karisik',
//    denemeGunleri: [0-6], carpan, kapali? }
//  { id: '2026-12-23' (ilk günü), gunler: [{ tarih, deneme? (takvimde deneme var), gorevler: [is], yedek? }], cikan? }, son 8 hafta durur
//  yedek: takvime deneme girilince o günden çıkan işler; deneme silinince geri gelir
//  cikan: sığmayıp haftadan çıkan öncelikli konu işleri; hiçbir günde görünmez, yarım kalan konu unutulmasın diye durur
//  is: { id, tur: 'tekrar' | 'calis' | 'deneme', ad, dk, ders?, konu?, kayip? (öncelikli konu), anahtar? (sıradan ders işi), denemeTur?, sabit? }
// Biten işler öbürleri gibi 'gorevler' ayarında durur.

import { SINAVLAR, toplamlar } from './sinavlar.js';
import { dersler } from './konular.js';
import { baskinHata, cozulmemis, denemeRaporu } from './rapor.js';
import { konuAnahtari, konuTekrarlari } from './tekrar.js';

export const CEVAP = 'cevap';
export const ALANLAR = { AYT: 'Sayısal', 'AYT-EA': 'Eşit ağırlık', 'AYT-SOZ': 'Sözel', YDT: 'Dil', TYT: 'Yalnızca TYT' };
export const BITIS = ['Az', 'Yarısı', 'Çoğu', 'Hepsi'];
const ONCELIK_SINIRI = 3; // haftada en çok bu kadar öncelikli konu
const SON_DENEME = 5;     // her türün en yeni kaç denemesine bakılır
const HAFTA_SAKLA = 8;    // eski haftalar: hangi konu tekrar edildi, hangi derse ne kadar yer verildi
const PAY = 0.85;         // saatin kalanı Tekrar'daki sorulara ve aksamaya
const DENEME_DK = { TYT: 165, YDT: 120 }; // AYT'ler 180
const INCELE = { tur: 'calis', ad: 'Denemeni gir, yapamadığın soruları ekle', dk: 30, sabit: true };

// Zaman damgasından yerel "YYYY-AA-GG" (UTC'ye çevirince gece yarısı bir gün kaymasın)
export function yerelGun(ms) {
  const d = new Date(ms);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

export function gunEkle(tarih, n) {
  const d = new Date(tarih + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const haftaGunu = (tarih) => (new Date(tarih + 'T12:00:00Z').getUTCDay() + 6) % 7; // 0 = Pazartesi

export const programTurleri = (alan) => (alan === 'TYT' ? ['TYT'] : ['TYT', alan]);
const kisaAd = (tur) => tur.split('-')[0]; // AYT-EA → AYT

const bolumunMu = (d) => (b) => b.ad === d.bolum || b.ad.startsWith(`${d.ad}-`); // sözelde Tarih-1 ve Tarih-2

// Alanın bütün dersleri. soru: sınavdaki payı (aynı bölümdeki dersler konu sayısına göre bölüşür: Matematik ve Geometri)
export function programDersleri(alan) {
  return programTurleri(alan).flatMap((tur) => dersler(tur).map((d) => {
    const pay = d.konular.length / dersler(tur).filter((x) => x.bolum === d.bolum).reduce((t, x) => t + x.konular.length, 0);
    return { anahtar: `${tur}|${d.ad}`, tur, ders: d.ad, ad: alan === 'TYT' ? d.ad : `${kisaAd(tur)} ${d.ad}`, pay, bolumuMu: bolumunMu(d),
      soru: pay * SINAVLAR[tur].bolumler.filter(bolumunMu(d)).reduce((t, b) => t + b.soru, 0) };
  }));
}

const sonDenemeler = (denemeler, tur) => denemeler.filter((d) => d.tur === tur)
  .sort((a, b) => b.tarih.localeCompare(a.tarih) || b.olusturma - a.olusturma).slice(0, SON_DENEME);

// Denemelerde en çok net kaybedilen 3 ders; her türde en az 2 deneme yoksa null (o zaman kullanıcıya sorulur)
export function zorDersler(denemeler, alan) {
  const son = Object.fromEntries(programTurleri(alan).map((tur) => [tur, sonDenemeler(denemeler, tur)]));
  if (Object.values(son).some((l) => l.length < 2)) return null;
  const kayip = (d) => {
    const l = son[d.tur].map((x) => x.bolumler.filter((b) => d.bolumuMu(b) && !cozulmemis(b))).filter((b) => b.length)
      .map((bolumler) => { const t = toplamlar({ bolumler }); return t.d + t.y + t.b - t.net; });
    return l.length ? d.pay * l.reduce((t, x) => t + x, 0) / l.length : 0;
  };
  return programDersleri(alan).map((d) => ({ anahtar: d.anahtar, kayip: kayip(d) })).filter((x) => x.kayip > 0)
    .sort((a, b) => b.kayip - a.kayip).slice(0, 3).map((x) => x.anahtar);
}

const haftalar = (kayitlar) => kayitlar.filter((k) => k.id !== CEVAP).sort((a, b) => a.id.localeCompare(b.id));
const isleri = (hafta) => hafta.gunler.flatMap((g) => g.gorevler.map((x) => ({ ...x, tarih: g.tarih })));
const bugunBittiMi = (x, biten, gun) => !!biten[x.id] && yerelGun(biten[x.id].bitti) === gun;

// Bugün gösterilecekler. kacan: önceki günlerin yapılmayanları (birikmez, "Haftayı toparla" ile dağıtılır);
// haftaSor: 7 gün doldu, yenisi kurulmadan önce nasıl geçtiği sorulur; tekrarlar: konu tekrarı işleri (tekrar.js konuTekrarlari için)
export function programDurumu(kayitlar, biten, gun) {
  const cevap = kayitlar.find((k) => k.id === CEVAP);
  const acik = !!cevap && !cevap.kapali;
  const hepsi = haftalar(kayitlar);
  const son = hepsi.filter((h) => h.id <= gun).at(-1);
  const hafta = acik && son && gun < gunEkle(son.id, 7) ? son : null;
  const simdiki = hafta ? isleri(hafta) : [];
  const simdikiler = new Set(simdiki.map((x) => x.id));
  const bugunBitti = (x) => bugunBittiMi(x, biten, gun);
  const goster = (x) => ({ ...x, program: true, kalan: x.tarih < gun ? x.tarih : null });
  return {
    cevap, acik, hafta, onceki: hafta ? null : son ?? null,
    bugunku: [...hepsi.filter((h) => h !== hafta).flatMap(isleri).filter((x) => x.tarih <= gun && bugunBitti(x)),
      ...simdiki.filter((x) => x.tarih === gun || (x.tarih < gun && bugunBitti(x)))].map(goster),
    kacan: simdiki.filter((x) => x.tarih < gun && !biten[x.id]).map(goster),
    sonraki: (hafta?.gunler ?? []).filter((g) => g.tarih > gun && g.gorevler.length)
      .map((g) => ({ tarih: g.tarih, gorevler: g.gorevler.map((x) => ({ ...x, program: true })) })),
    haftaSor: acik && !hafta,
    tekrarlar: hepsi.flatMap(isleri).filter((x) => x.tur === 'tekrar' && (biten[x.id] || simdikiler.has(x.id))),
  };
}

// ---- Kurma ----

const denemeDk = (tur) => DENEME_DK[tur] ?? 180;
// Haftada tek deneme çözen de TYT ile AYT'yi sırayla çözsün
const sonrakiTur = (turler, son) => turler[(turler.indexOf(son) + 1) % turler.length];
const sonDenemeTuru = (isler) => isler.filter((x) => x.denemeTur).at(-1)?.denemeTur;
const konuluOnce = (isler) => [...isler.filter((x) => x.konu), ...isler.filter((x) => !x.konu)];
const yuvarla = (dk) => Math.min(120, Math.max(15, Math.round(dk / 5) * 5));

// Bir günün yeri: { sabit: değişmez işler, adet: kaç iş daha sığar, dk: her biri }.
// takvimli: o gün takvimde deneme var; ev: evde çözülecek denemenin türü; bitenler: o gün zaten bitirilenler; girildi: denemesi girilmiş
function gunKur(cevap, tarih, { takvimli = false, ev = null, bitenler = [], girildi = false }) {
  const saat = cevap.saat[haftaGunu(tarih)] * 60;
  let sabit = [];
  let adet;
  let dk;
  if (takvimli) {
    sabit = [INCELE];
    adet = saat >= 120 ? 1 : 0;
    dk = 45;
  } else if (ev) {
    const sure = denemeDk(ev);
    sabit = [{ tur: 'deneme', denemeTur: ev, ad: `${kisaAd(ev)} denemesi çöz`, dk: sure, sabit: true }, INCELE];
    const kalan = saat - sure - INCELE.dk;
    adet = kalan >= 45 ? 1 : 0;
    dk = yuvarla(Math.min(60, kalan));
  } else {
    const net = saat * PAY * cevap.carpan;
    adet = !saat ? 0 : net < 40 ? 1 : Math.min(4, Math.max(2, Math.round(net / 50)));
    dk = yuvarla(net / (adet || 1));
  }
  const yapilan = (g) => (g === INCELE ? girildi : bitenler.some((x) => x.ad === g.ad));
  return { tarih, takvimli, dk, isler: [], sabit: sabit.filter((g) => !yapilan(g)), adet: Math.max(0, adet - bitenler.filter((g) => !g.sabit).length) };
}

// O günün "Denemeni gir" işi bitmiş mi; bugüne taşınmış bir başkası bitip kendisi duruyor olabilir
function girildiMi(g, biten) {
  const l = [...(g?.gorevler ?? []), ...(g?.yedek ?? [])].filter((x) => x.ad === INCELE.ad);
  return l.length > 0 && l.every((x) => biten[x.id]);
}

// Evde çözülmüş ama daha girilmemiş deneme var mı; işi bugüne geçer. Takvimdeki denemeyi Bugün'deki "Yarım kalanlar" hatırlatır.
const girilecekVar = (hafta, { biten, denemeler }, gun) => !!hafta && hafta.gunler.some((g) => g.tarih <= gun && !g.deneme
  && g.gorevler.some((x) => x.ad === INCELE.ad && !biten[x.id]) && !g.gorevler.some((x) => x.denemeTur && !biten[x.id])
  && !denemeler.some((d) => d.tarih === g.tarih));

// Kuyruktaki işleri sırasını bozmadan günlere eşit dağıtır, boş kalan yeri doldur(o günün işleri) ile tamamlar
function yerlestir(gunler, kuyruk, doldur = () => null) {
  let kalanGun = gunler.filter((g) => g.adet).length;
  let kalanYer = gunler.reduce((t, g) => t + g.adet, 0);
  for (const g of gunler.filter((x) => x.adet)) {
    kalanYer -= g.adet;
    let pay = Math.max(Math.ceil(kuyruk.length / kalanGun--), kuyruk.length - kalanYer);
    for (let i = 0; i < g.adet; i++) {
      const is = pay-- > 0 && kuyruk.length ? kuyruk.shift() : doldur(g.isler);
      if (is) g.isler.push({ ...is, dk: g.dk });
    }
  }
}

const KONU_ISLERI = {
  bilgi: [['tekrar', 'konu tekrarı'], ['calis', 'soru çöz']],
  sure: [['calis', 'süreli test çöz']],
  anlamadim: [['calis', 'çözümlü örneklere bak'], ['calis', 'soru çöz']],
};

// Haftanın bütün öncelikli konu işleri: günlerdekiler, takvim yüzünden kenarda duranlar ve sığmayıp çıkanlar
const konuIsleri = (h) => [...isleri(h), ...h.gunler.flatMap((g) => g.yedek ?? []), ...(h.cikan ?? [])].filter((x) => x.konu);
// Haftanın sonuc'ta yeri olmayan konu işleri (cikan'a yazılır)
const cikanlar = (h, biten, sonuc) => {
  const duran = new Set(konuIsleri(sonuc).map((x) => x.ad));
  return konuIsleri(h).filter((x) => !biten[x.id] && !duran.has(x.ad)).map(({ tarih, ...x }) => x);
};

// Programda bir işi bitmiş, öbürü duran konular: "ders|konu" → duran işleri. Yeni hafta yalnızca duranları yazar.
function yarimKonular(kayitlar, biten) {
  const konular = new Map();
  for (const h of haftalar(kayitlar)) {
    const buHafta = new Map();
    for (const x of konuIsleri(h)) buHafta.set(konuAnahtari(x), [...(buHafta.get(konuAnahtari(x)) ?? []), x]);
    for (const [a, l] of buHafta) {
      const eski = konular.get(a)?.yapilan ?? [];
      const bastan = l.some((x) => eski.includes(x.ad)); // yeni sorusu eklenmiş, konu yeniden yazılmış
      konular.set(a, { yapilan: [...(bastan ? [] : eski), ...l.filter((x) => biten[x.id]).map((x) => x.ad)], duran: l.filter((x) => !biten[x.id]) });
    }
  }
  return new Map([...konular].filter(([, k]) => k.yapilan.length && k.duran.length).map(([a, k]) => [a, k.duran]));
}

// Denemelerde en çok net kaybettiren konular; yarım kalanlar en önde. Dikkat hatası, öğrenilen ve sonradan çözülen soru sayılmaz;
// programda bütün işleri bitmiş konu, sonra yeni soru eklenmedikçe geri gelmez. Kullanıcının kendi eklediği tekrar ikinci kez yazılmaz.
function oncelikliKonular({ cevap, denemeler, sorular, kayitlar, kendi, biten }, adet) {
  const idler = new Set(programTurleri(cevap.alan).flatMap((tur) => sonDenemeler(denemeler, tur).map((d) => d.id)));
  const calisilan = konuTekrarlari(null, [...kendi, ...haftalar(kayitlar).flatMap(isleri).filter((x) => x.konu && biten[x.id])], biten).kendi;
  const yarim = yarimKonular(kayitlar, biten);
  const sonraEklendi = (s) => !(calisilan.get(konuAnahtari(s))?.bitti > (s.olusturma ?? 0));
  const aday = sorular.filter((s) => idler.has(s.denemeId) && s.konu && s.hataTuru !== 'dikkat' && !s.tekrar?.ogrenildi && s.evdeCozdu !== true)
    .filter((s) => !calisilan.get(konuAnahtari(s))?.acik && (yarim.has(konuAnahtari(s)) || sonraEklendi(s)));
  return denemeRaporu(aday).konular
    .map((g) => ({ g, duran: !g.sorular.some(sonraEklendi) && yarim.get(konuAnahtari(g)) }))
    .sort((a, b) => !!b.duran - !!a.duran).slice(0, adet)
    .map(({ g, duran }) => (duran ? duran.map((x) => [x.tur, x.ad])
      : (KONU_ISLERI[baskinHata(g)] ?? KONU_ISLERI.anlamadim).map(([tur, ne]) => [tur, `${g.konu}: ${ne}`]))
      .map(([tur, ad]) => ({ tur, ad, ders: g.ders, konu: g.konu, kayip: g.kayip })));
}

// Haftaya kaç öncelikli konu sığar: yerin en çok üçte ikisini alsınlar (her biri en çok iki iş)
const konuSayisi = (gunler) => Math.min(ONCELIK_SINIRI, Math.max(1, Math.floor(gunler.reduce((t, g) => t + g.adet, 0) * 0.3)));

// Tekrarını programın bu hafta ya da sonrakinde kendisi yazacağı konular ("ders|konu"); öbürlerini kullanıcı ekleyebilir
export function programTekrarlari(girdi) {
  const { cevap } = girdi;
  const hafta = Array.from({ length: 7 }, (_, i) => gunEkle('2026-12-21', i)) // herhangi bir Pazartesi
    .map((tarih, i) => gunKur(cevap, tarih, { ev: cevap.denemeGunleri.includes(i) ? 'TYT' : null }));
  return new Set(oncelikliKonular(girdi, 2 * konuSayisi(hafta)).flat().filter((x) => x.tur === 'tekrar').map(konuAnahtari));
}

const TEST = 'karışık test çöz';
const DEVAM = 'kaldığın konudan devam et';
const AYNI = 'aynı konudan soru çöz'; // o gün aynı dersin ikinci işi (gunYaz)

// Öncelikli konulardan kalan yeri dersler doldurur: sınavdaki soru sayısı, zorlanılan ders ve bitmemiş konu ağırlığı artırır.
// Son haftalarda (gecmis: o haftaların işleri) payından az yer almış ders önce gelir; az sorulu dersler böylece birkaç haftada bir sıraya girer.
function dersDoldurucu({ cevap, denemeler }, gecmis) {
  const zor = zorDersler(denemeler, cevap.alan) ?? cevap.zor;
  let havuz = programDersleri(cevap.alan).map((d) => {
    const durum = cevap.bitis[d.anahtar] ?? 1;
    return { ...d, bitti: durum === 3, sayi: 0, agirlik: d.soru * (zor.includes(d.anahtar) ? 2 : 1) * (durum === 3 ? 0.6 : 1) };
  });
  const odak = cevap.tarz === 'tek' && havuz.filter((d) => !d.bitti).sort((a, b) => b.agirlik - a.agirlik)[0];
  if (odak) { // yarım kalan tek ders, yanında yalnızca bitenlerin testi (üçte bir)
    havuz = [odak, ...havuz.filter((d) => d.bitti)];
    odak.agirlik = 2 * havuz.slice(1).reduce((t, d) => t + d.agirlik, 0) || 1;
  } else {
    for (const g of gecmis) for (const d of havuz) if (d.anahtar === g.anahtar) d.sayi++;
  }
  const toplam = havuz.reduce((t, d) => t + d.agirlik, 0);
  let n = havuz.reduce((t, d) => t + d.sayi, 0);
  return (gunIsleri) => {
    const bugunVar = (d) => gunIsleri.some((g) => g.anahtar === d.anahtar);
    const farkli = havuz.filter((d) => d === odak || !bugunVar(d));
    n++;
    const eksik = (d) => d.agirlik / toplam * n - d.sayi;
    const d = (farkli.length ? farkli : havuz).reduce((a, b) => (eksik(b) > eksik(a) + 1e-9 ? b : a));
    d.sayi++;
    return { tur: 'calis', anahtar: d.anahtar, ad: `${d.ad}: ${d.bitti ? TEST : DEVAM}` };
  };
}

// eskiler: o günün bitmiş işleri. Sıradan ders işinin adı burada kesinleşir: gün içinde aynı dersten ikinciyse soru çözmektir.
function gunYaz(g, eskiler, kimlik) {
  const gorulen = new Set(eskiler.map((x) => x.anahtar));
  const isler = [...g.sabit, ...g.isler].map((x) => {
    const is = { ...x, id: x.id ?? kimlik() };
    if (!x.anahtar || x.ad.endsWith(TEST)) return is;
    const ne = gorulen.has(x.anahtar) ? AYNI : DEVAM;
    gorulen.add(x.anahtar);
    return { ...is, ad: `${x.ad.split(': ')[0]}: ${ne}` };
  });
  return { tarih: g.tarih, ...(g.takvimli && { deneme: true }), gorevler: [...eskiler, ...isler] };
}
// damga: iş kimliklerinin başı; her kurmada ayrı olmalı ki eski işlerin "bitti"si yenisine geçmesin
const kimlikci = (damga) => { let n = 0; return () => `p-${damga}-${n++}`; };

// Bugünden başlayan 7 günlük yeni kayıt; ilk sırada döner. Yerine geçtiği hafta daha dolmadıysa onun yeni hali de gelir:
// yapılmayan işleri silinir, bugün bitirilenler yeni haftanın ilk gününe taşınır ve o günün yerinden düşülür.
// girdi: { cevap, denemeler, sorular, takvim, kayitlar, kendi: db.kendiTekrarlari(), biten: 'gorevler' ayarı }
export function haftaKur(girdi, gun, damga = Date.now().toString(36)) {
  const { cevap, takvim, kayitlar, biten } = girdi;
  const surer = (h) => gun < gunEkle(h.id, 7);
  const suren = haftalar(kayitlar).filter(surer);
  const bugunBiten = suren.flatMap(isleri).filter((x) => bugunBittiMi(x, biten, gun));
  const gecmis = [...haftalar(kayitlar).filter((h) => !surer(h)).flatMap(isleri), ...suren.flatMap(isleri).filter((x) => biten[x.id])];
  const turler = programTurleri(cevap.alan);
  const bugunDeneme = sonDenemeTuru(bugunBiten); // bugün deneme çözüldüyse ikincisi yazılmaz
  const eskiGunler = suren.at(-1)?.gunler ?? [];
  // Takvimdeki deneme, sonucu girilince takvimden silinir; bugün yine deneme günüdür
  const takvimGunu = eskiGunler.find((g) => g.tarih === gun && g.deneme);
  const denemeGunu = takvimGunu ?? eskiGunler.find((g) => g.gorevler.some((x) => x.denemeTur && bugunBittiMi(x, biten, gun)));
  let tur = bugunDeneme ?? sonDenemeTuru(gecmis);
  const gunler = Array.from({ length: 7 }, (_, i) => gunEkle(gun, i)).map((tarih) => {
    const takvimli = takvim.some((x) => x.tarih === tarih) || (tarih === gun && !!takvimGunu);
    let ev = tarih === gun ? bugunDeneme : null;
    if (!takvimli && !ev && cevap.denemeGunleri.includes(haftaGunu(tarih))) ev = tur = sonrakiTur(turler, tur);
    return gunKur(cevap, tarih, { takvimli, ev, bitenler: tarih === gun ? bugunBiten : [], girildi: tarih === gun && girildiMi(denemeGunu, biten) });
  });
  if (girilecekVar(haftalar(kayitlar).filter((h) => h.id <= gun).at(-1), girdi, gun) && !gunler[0].sabit.includes(INCELE)) gunler[0].sabit.push(INCELE);
  const konular = oncelikliKonular(girdi, konuSayisi(gunler));
  // Önce hepsinin ilk işi, sonra ikinciler: tekrar ile sorusu ayrı günlere düşsün
  yerlestir(gunler, [0, 1].flatMap((i) => konular.map((k) => k[i]).filter(Boolean)), dersDoldurucu(girdi, gecmis));
  const kimlik = kimlikci(damga);
  const tasinan = bugunBiten.map(({ tarih, ...x }) => x);
  const yeni = { id: gun, gunler: gunler.map((g) => gunYaz(g, g.tarih === gun ? tasinan : [], kimlik)) };
  const cikan = suren.flatMap((h) => cikanlar(h, biten, yeni)); // cevaplar sonra yine değişirse yarım konular dönebilsin
  return [{ ...yeni, ...(cikan.length && { cikan }) },
    ...suren.filter((h) => h.id !== gun).map((h) => ({ id: h.id, gunler: h.gunler.map((g) => (
      { tarih: g.tarih, gorevler: g.gorevler.filter((x) => biten[x.id] && !bugunBittiMi(x, biten, gun)) })) }))];
}

// "Haftayı toparla": süren haftanın bütün yapılmamış işlerini bugünden sonuna yeniden dağıtır; günler ağırlaşmaz, sığmayan işler
// (önce sıradan dersler) çıkar. Kaçan deneme saati yeten boş bir güne geçer, öyle bir gün yoksa sigmayanDeneme'de söylenir.
export function haftayiToparla(girdi, gun, damga = Date.now().toString(36)) {
  const { cevap, takvim, kayitlar, biten } = girdi;
  const { hafta } = programDurumu(kayitlar, biten, gun);
  const duran = isleri(hafta).filter((x) => !biten[x.id]);
  const kacanDeneme = duran.filter((x) => x.tarih < gun && x.denemeTur).map((x) => x.denemeTur);
  const gunler = hafta.gunler.filter((g) => g.tarih >= gun).map((g) => {
    // Bugünkü denemenin sonucu girilince takvimden silinir; gün yine deneme günüdür
    const takvimli = !!g.deneme || takvim.some((x) => x.tarih === g.tarih);
    const bitenler = isleri(hafta).filter((x) => biten[x.id] && (x.tarih === g.tarih || (g.tarih === gun && x.tarih < gun && bugunBittiMi(x, biten, gun))));
    let ev = [...g.gorevler, ...bitenler].find((x) => x.denemeTur)?.denemeTur;
    if (!ev && !takvimli && !bitenler.length && kacanDeneme.length
      && cevap.saat[haftaGunu(g.tarih)] * 60 >= denemeDk(kacanDeneme[0]) + INCELE.dk) ev = kacanDeneme.shift();
    const denemeninGunu = takvimli || g.gorevler.some((x) => x.denemeTur) ? g : hafta.gunler.find((x) => x.tarih === bitenler.find((y) => y.denemeTur)?.tarih);
    return gunKur(cevap, g.tarih, { takvimli, ev, bitenler, girildi: girildiMi(denemeninGunu, biten) });
  });
  if (girilecekVar(hafta, girdi, gun) && !gunler[0].sabit.includes(INCELE)) gunler[0].sabit.push(INCELE);
  const yer = gunler.reduce((t, g) => t + g.adet, 0);
  yerlestir(gunler, konuluOnce(duran.filter((x) => !x.sabit).map(({ tarih, ...x }) => x)).slice(0, yer));
  const yeni = new Map(gunler.map((g) => [g.tarih, g]));
  const kimlik = kimlikci(damga);
  const sonuc = { ...hafta, gunler: hafta.gunler.map((g) => {
    const bitmis = g.gorevler.filter((x) => biten[x.id]);
    return { ...g, ...(yeni.has(g.tarih) ? gunYaz(yeni.get(g.tarih), bitmis, kimlik) : { gorevler: bitmis }) };
  }) };
  const cikan = cikanlar(hafta, biten, { gunler: sonuc.gunler });
  if (cikan.length) sonuc.cikan = cikan;
  return { hafta: sonuc, once: duran.length, kalan: isleri(sonuc).filter((x) => !biten[x.id]).length, sigmayanDeneme: kacanDeneme.map(kisaAd) };
}

// Takvime deneme eklenen ya da takvimden silinen günleri (tarihler) yeniden yazar, öbür günlere dokunmaz.
// shortcut: hafifleyen günden çıkan öncelikli konu işi başka güne geçmez, yapılmadığı için sonraki haftada yeniden gelir
export function takvimiYansit(girdi, gun, tarihler, damga = Date.now().toString(36)) {
  const { cevap, takvim, kayitlar, biten } = girdi;
  const { hafta } = programDurumu(kayitlar, biten, gun);
  const kimlik = kimlikci(damga);
  return { ...hafta, gunler: hafta.gunler.map(({ yedek, ...g }) => {
    const takvimli = takvim.some((x) => x.tarih === g.tarih);
    if (g.tarih < gun || !tarihler.includes(g.tarih) || takvimli === !!g.deneme) return { ...g, ...(yedek && { yedek }) };
    const hepsi = isleri(hafta);
    const bitmis = g.gorevler.filter((x) => biten[x.id]);
    const duran = [...g.gorevler.filter((x) => !biten[x.id]), ...(yedek ?? [])];
    // Yedeği yoksa deneme, hafta kurulurken takvimdeydi: günün normal hali şimdi hesaplanır. Tür, haftadaki sıradaki denemeninkinden farklı olsun
    const komsu = hepsi.find((x) => x.denemeTur && x.tarih > g.tarih)?.denemeTur
      ?? sonDenemeTuru([...haftalar(kayitlar).filter((h) => h.id !== hafta.id).flatMap(isleri), ...hepsi.filter((x) => x.tarih < g.tarih)]);
    const ev = [...bitmis, ...duran].find((x) => x.denemeTur)?.denemeTur ?? (!yedek && cevap.denemeGunleri.includes(haftaGunu(g.tarih))
      ? sonrakiTur(programTurleri(cevap.alan), komsu) : null);
    const yeni = gunKur(cevap, g.tarih, { takvimli, ev, girildi: girildiMi({ ...g, yedek }, biten),
      bitenler: [...bitmis, ...(g.tarih === gun ? hepsi.filter((x) => x.tarih < gun && bugunBittiMi(x, biten, gun)) : [])] });
    yerlestir([yeni], konuluOnce(duran.filter((x) => !x.sabit)).slice(0, yeni.adet), takvimli ? undefined : dersDoldurucu(girdi, haftalar(kayitlar).flatMap(isleri)));
    const kalan = new Set(yeni.isler.map((x) => x.id));
    return { ...gunYaz(yeni, bitmis, kimlik), ...(takvimli && { yedek: duran.filter((x) => !kalan.has(x.id)) }) };
  }) };
}

// "Az mıydı, tam mıydı, çok muydu?" → sonraki haftanın yükü
const YUK = { az: 1.2, tam: 1, cok: 0.75 };
export const yukAyarla = (cevap, yanit) => ({ ...cevap, carpan: Math.min(1.4, Math.max(0.4, cevap.carpan * YUK[yanit])) });

export const kayitlariEkle = (liste, yeni) => {
  const m = new Map([...liste, ...yeni].map((k) => [k.id, k]));
  const eski = haftalar([...m.values()]).slice(0, -HAFTA_SAKLA);
  eski.forEach((h) => m.delete(h.id));
  return [...m.values()];
};

// Yedekten ya da hesaptan gelen kayıt: ekrana yazılan ve hesaba giren her alan denetlenir
export function programGecerliMi(l) {
  const yazi = (...x) => x.every((y) => typeof y === 'string');
  const belki = (tur, ...x) => x.every((y) => y === undefined || typeof y === tur);
  const gunMu = (x) => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x) && !Number.isNaN(Date.parse(x));
  const sayi = (x, enCok) => Number.isInteger(x) && x >= 0 && x <= enCok;
  const cevapMi = (k) => Object.hasOwn(ALANLAR, k.alan) && Array.isArray(k.saat) && k.saat.length === 7 && k.saat.every((x) => sayi(x, 24))
    && k.bitis && typeof k.bitis === 'object' && Object.values(k.bitis).every((x) => sayi(x, 3)) && Array.isArray(k.zor) && yazi(...k.zor)
    && ['tek', 'karisik'].includes(k.tarz) && Array.isArray(k.denemeGunleri) && k.denemeGunleri.every((x) => sayi(x, 6))
    && k.carpan >= 0.4 && k.carpan <= 1.4;
  const isMi = (x) => x && yazi(x.id, x.tur, x.ad) && sayi(x.dk, 1000) && belki('string', x.ders, x.konu, x.anahtar)
    && belki('number', x.kayip) && (x.denemeTur === undefined || Object.hasOwn(SINAVLAR, x.denemeTur));
  const islerMi = (x) => Array.isArray(x) && x.every(isMi);
  return Array.isArray(l) && l.every((k) => k && (k.id === CEVAP ? cevapMi(k) : gunMu(k.id) && Array.isArray(k.gunler) && islerMi(k.cikan ?? [])
    && k.gunler.every((g) => g && gunMu(g.tarih) && islerMi(g.gorevler) && islerMi(g.yedek ?? []))));
}
