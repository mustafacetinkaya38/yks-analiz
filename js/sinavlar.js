// Sınav türleri ve bölümleri. Soru sayıları YKS'ye göredir.
// Bölümün "kisa"sı listede bölüm özetinde, sınavınki yan yana seçim düğmelerinde yazar.
// Anahtarlar (TYT, AYT…) denemelerde saklanır, değiştirilmez; AYT sayısaldır.
const EDEBIYAT_SOSYAL_1 = [
  { ad: 'Türk Dili ve Edebiyatı', kisa: 'Edb', soru: 24 },
  { ad: 'Tarih-1', kisa: 'Tar1', soru: 10 },
  { ad: 'Coğrafya-1', kisa: 'Coğ1', soru: 6 },
];

export const SINAVLAR = {
  TYT: {
    ad: 'TYT', kisa: 'TYT',
    bolumler: [
      { ad: 'Türkçe', kisa: 'Tür', soru: 40 },
      { ad: 'Tarih', kisa: 'Tar', soru: 5 },
      { ad: 'Coğrafya', kisa: 'Coğ', soru: 5 },
      { ad: 'Felsefe', kisa: 'Fel', soru: 5 },
      { ad: 'Din Kültürü', kisa: 'Din', soru: 5 },
      { ad: 'Temel Matematik', kisa: 'Mat', soru: 40 },
      { ad: 'Fizik', kisa: 'Fiz', soru: 7 },
      { ad: 'Kimya', kisa: 'Kim', soru: 7 },
      { ad: 'Biyoloji', kisa: 'Biy', soru: 6 },
    ],
  },
  AYT: {
    ad: 'AYT Sayısal', kisa: 'Sayısal',
    bolumler: [
      { ad: 'Matematik', kisa: 'Mat', soru: 40 },
      { ad: 'Fizik', kisa: 'Fiz', soru: 14 },
      { ad: 'Kimya', kisa: 'Kim', soru: 13 },
      { ad: 'Biyoloji', kisa: 'Biy', soru: 13 },
    ],
  },
  'AYT-EA': {
    ad: 'AYT Eşit Ağırlık', kisa: 'EA',
    bolumler: [...EDEBIYAT_SOSYAL_1, { ad: 'Matematik', kisa: 'Mat', soru: 40 }],
  },
  'AYT-SOZ': {
    ad: 'AYT Sözel', kisa: 'Sözel',
    bolumler: [
      ...EDEBIYAT_SOSYAL_1,
      { ad: 'Tarih-2', kisa: 'Tar2', soru: 11 },
      { ad: 'Coğrafya-2', kisa: 'Coğ2', soru: 11 },
      { ad: 'Felsefe Grubu', kisa: 'Fel', soru: 12 },
      // Adı TYT'deki "Din Kültürü"nden farklı olmalı: sosyaliTopla onu TYT sosyali sayar
      { ad: 'Din Kültürü ve Ahlak Bilgisi', kisa: 'Din', soru: 6 },
    ],
  },
  YDT: {
    ad: 'YDT', kisa: 'YDT',
    bolumler: [{ ad: 'Yabancı Dil', kisa: 'YDT', soru: 80 }],
  },
};

// v1.44'ten önce TYT sosyal tek bölümdü; o denemelerde hâlâ bu adla durur.
export const SOSYAL = { ad: 'Sosyal Bilimler', kisa: 'Sos', soru: 20 };
const SOSYAL_DERSLER = ['Tarih', 'Coğrafya', 'Felsefe', 'Din Kültürü'];
const FEN = { ad: 'Fen Bilimleri', kisa: 'Fen' };
const FEN_DERSLER = ['Fizik', 'Kimya', 'Biyoloji'];

// Özet satırının içindeki dersler (Geçmiş'te ayrıca yazılır)
export const ALT_DERSLER = { [SOSYAL.ad]: SOSYAL_DERSLER, [FEN.ad]: FEN_DERSLER };

// Verilen dersleri tek bölümde toplar, ilkinin yerine koyar
function topla(bolumler, dersler, bolum) {
  const ilk = bolumler.findIndex((b) => dersler.includes(b.ad));
  if (ilk < 0) return bolumler;
  const t = { ...bolum, d: 0, y: 0, b: 0 };
  for (const b of bolumler) if (dersler.includes(b.ad)) { t.d += b.d; t.y += b.y; t.b += b.b; }
  const kalan = bolumler.filter((b) => !dersler.includes(b.ad));
  kalan.splice(ilk, 0, t);
  return kalan;
}

// Kısa özetler için; eski denemeler olduğu gibi kalır
export const sosyaliTopla = (bolumler) => topla(bolumler, SOSYAL_DERSLER, SOSYAL);
// Denemeler listesinde TYT'nin fizik, kimya ve biyolojisi de tek satırdır; AYT'de soru sayıları çok, ayrı durur (kullanıcı kararı)
export const listeOzeti = ({ tur, bolumler }) => (tur === 'TYT'
  ? topla(sosyaliTopla(bolumler), FEN_DERSLER, FEN) : sosyaliTopla(bolumler));

// Grafikte seçilebilen bölümler. Düğmeler yana kaydığı için TYT'de önce dört ana bölüm, sonra sosyalin ve fenin dersleri
export function grafikBolumleri(tur) {
  const { bolumler } = SINAVLAR[tur];
  const ozet = listeOzeti({ tur, bolumler });
  return [...ozet, ...bolumler.filter((b) => !ozet.some((o) => o.ad === b.ad))];
}

// Dershanenin deneme listesi (yapıştırılan yazı) → { denemeler: [{ tarih, tur, ad }], okunamayan: [satır] }.
// Tarih ile ad aynı satırda olabilir; fotoğraftan kopyalanan tabloda ayrı satırlara düşerse sırayla eşleşir.
// aytTuru: "AYT" yazan denemenin türü (AYT, AYT-EA, AYT-SOZ). MSÜ'nün bölümleri TYT ile aynı.
const AYLAR = ['ocak', 'şubat', 'mart', 'nisan', 'mayıs', 'haziran', 'temmuz', 'ağustos', 'eylül', 'ekim', 'kasım', 'aralık'];
const TARIH = new RegExp(`(\\d{1,2})(?:\\s*[./-]\\s*(\\d{1,2})\\s*[./-]\\s*|\\s+(${AYLAR.join('|')})\\s+)(\\d{4})(?!\\d)`);
const GUN_ADI = /(^|[\s(|,])(pazartesi|salı|çarşamba|perşembe|cuma|cumartesi|pazar)(?=[\s)|,.]|$)/;
const kucult = (x) => x.toLocaleLowerCase('tr');
export function takvimOku(metin, aytTuru = 'AYT') {
  const satirlar = [];
  const tarihler = []; // yanında adı olmayanlar
  const adlar = [];    // yanında tarihi olmayanlar
  const belirsiz = [];
  for (const satir of metin.split(/\r?\n/).map((x) => x.trim()).filter(Boolean)) {
    const t = kucult(satir).match(TARIH);
    if (!t) {
      if (/TYT|AYT|YDT|MSÜ/i.test(satir)) adlar.push(satir); // başlıklarda bunlar geçmez
      continue;
    }
    const tarih = [t[4], t[2] ?? AYLAR.indexOf(t[3]) + 1, t[1]].map((x) => String(x).padStart(2, '0')).join('-');
    const gun = new Date(tarih + 'T00:00:00Z');
    const once = satir.slice(0, t.index);
    let ad = `${once} ${satir.slice(t.index + t[0].length)}`;
    // "25-26.12.2026" ya da satırda ikinci tarih: hangisinin doğru olduğu bilinmez
    if (/\d\s*[-–/]\s*$/.test(once) || TARIH.test(kucult(ad))) {
      belirsiz.push(satir);
      continue;
    }
    for (let g; (g = kucult(ad).match(GUN_ADI));) ad = `${ad.slice(0, g.index)}${g[1]} ${ad.slice(g.index + g[0].length)}`;
    ad = ad.replace(/\(\s*\)/g, ' ').replace(/\s+/g, ' ').replace(/^[\s|:,;–-]+|[\s|:,;–-]+$/g, '');
    // 31 Şubat gibi olmayan gün
    const kayit = { satir, ad, tarih: !Number.isNaN(gun.getTime()) && gun.toISOString().startsWith(tarih) ? tarih : '' };
    (ad ? satirlar : tarihler).push(kayit);
  }
  const eslesir = tarihler.length === adlar.length;
  if (eslesir) tarihler.forEach((t, i) => satirlar.push({ ...t, satir: `${t.satir} ${adlar[i]}`, ad: adlar[i] }));
  const okunamayan = eslesir ? belirsiz : [...belirsiz, ...tarihler.map((t) => t.satir), ...adlar];
  const denemeler = [];
  for (const { satir, tarih, ad } of satirlar) {
    const turler = [/TYT|MSÜ/i.test(ad) && 'TYT', /AYT/i.test(ad) && aytTuru, /YDT/i.test(ad) && 'YDT'].filter(Boolean);
    if (!tarih || !turler.length) okunamayan.push(satir);
    else turler.forEach((tur) => denemeler.push({ tarih, tur, ad: ad.slice(0, 60) }));
  }
  return { denemeler: denemeler.sort((a, b) => a.tarih.localeCompare(b.tarih)), okunamayan };
}

// Denemenin adı verilen bölümü; o ad denemede yoksa (eski denemede Tarih gibi) undefined
export function bolumBul(bolumler, ad) {
  if (ad === FEN.ad) return topla(bolumler, FEN_DERSLER, FEN).find((b) => b.ad === ad);
  return (ad === SOSYAL.ad ? sosyaliTopla(bolumler) : bolumler).find((b) => b.ad === ad);
}

// Bir sorunun neden kaçtığı. "kod" veritabanında saklanır; adını değiştirmek eski kayıtları bozmaz.
// "sayiyla" olanlar AI'sız kullanımda soru soru değil, denemede sayı olarak girilir (deneme.dikkat, deneme.sure);
// AI'lı kullanımda bütün kaçanlar eklendiği için kaydırmalı ekranda soruya işaretlenir.
export const HATA_TURLERI = [
  { kod: 'bilgi', ad: 'Konu eksiği' },
  { kod: 'anlamadim', ad: 'Yapamadım' },
  { kod: 'dikkat', ad: 'Dikkat hatası', sayiyla: true },
  { kod: 'sure', ad: 'Süre yetmedi', sayiyla: true },
];

// Sorunun durumu. 'tekrar': doğru yapılmış ya da dosyadan gelmiş de olsa yeniden bakılacak soru; net kaybına ve rapora girmez, nedeni sorulmaz
export const bakilacakMi = (s) => s.durum === 'tekrar';
export const durumAdi = (s) => (bakilacakMi(s) ? 'Tekrar bakılacak' : s.durum === 'bos' ? 'Boş' : 'Yanlış');

export function hataTuruAdi(kod) {
  return HATA_TURLERI.find((h) => h.kod === kod)?.ad ?? '';
}

// Net = Doğru − Yanlış / 4
export function netHesapla(d, y) {
  return d - y / 4;
}

// 32.75 → "32,75"
export function sayiYaz(n) {
  return (n || 0).toLocaleString('tr-TR', { maximumFractionDigits: 2 }); // || 0: "-0" yazmasın
}

// Türün en çok yapılabilecek neti: TYT 120, AYT ve YDT 80
export const enCokNet = (tur) => SINAVLAR[tur].bolumler.reduce((t, b) => t + b.soru, 0);

// 2027-YKS: TYT 19, AYT ve YDT 20 Haziran (ÖSYM takvimi, 28 Ekim 2026). Yeni yılın tarihi açıklanınca burası değişir.
const YKS = ['2027-06-19', '2027-06-20'];
// Bugün'ün üstündeki yazı; sınav bitince boş. gun: "YYYY-AA-GG"
export function sinavaKalan(gun) {
  if (gun >= YKS[0]) return { [YKS[0]]: 'Bugün TYT günü', [YKS[1]]: 'Bugün AYT ve YDT günü' }[gun] ?? '';
  return `YKS'ye ${Math.round((Date.parse(YKS[0]) - Date.parse(gun)) / 86400000)} gün`;
}

// Bir denemenin bütün bölümlerinin toplamı
export function toplamlar(deneme) {
  const t = { d: 0, y: 0, b: 0, net: 0 };
  for (const b of deneme.bolumler) {
    t.d += b.d;
    t.y += b.y;
    t.b += b.b;
    t.net += netHesapla(b.d, b.y);
  }
  return t;
}
