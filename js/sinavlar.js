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

// Sosyal derslerini tek bölümde toplar (ana sayfadaki kısa özet için); eski denemeler olduğu gibi kalır
export function sosyaliTopla(bolumler) {
  const ilk = bolumler.findIndex((b) => SOSYAL_DERSLER.includes(b.ad));
  if (ilk < 0) return bolumler;
  const t = { ...SOSYAL, d: 0, y: 0, b: 0 };
  for (const b of bolumler) if (SOSYAL_DERSLER.includes(b.ad)) { t.d += b.d; t.y += b.y; t.b += b.b; }
  const kalan = bolumler.filter((b) => !SOSYAL_DERSLER.includes(b.ad));
  kalan.splice(ilk, 0, t);
  return kalan;
}

// Grafikte seçilebilen bölümler: sosyalin toplamı, ardından dersleri
export function grafikBolumleri(tur) {
  return SINAVLAR[tur].bolumler.flatMap((b) => (b.ad === SOSYAL_DERSLER[0] ? [SOSYAL, b] : [b]));
}

// Denemenin adı verilen bölümü; o ad denemede yoksa (eski denemede Tarih gibi) undefined
export function bolumBul(bolumler, ad) {
  return (ad === SOSYAL.ad ? sosyaliTopla(bolumler) : bolumler).find((b) => b.ad === ad);
}

// Bir sorunun neden kaçtığı. "kod" veritabanında saklanır; adını değiştirmek eski kayıtları bozmaz.
// v1.50: dikkat ve süre artık soru soru değil, denemede sayı olarak girilir (deneme.dikkat, deneme.sure);
// "eski" olanlar yalnızca önceden işaretlenmiş sorularda görünür.
export const HATA_TURLERI = [
  { kod: 'bilgi', ad: 'Konuyu bilmiyordum' },
  { kod: 'detay', ad: 'Bir detayı kaçırdım' },
  { kod: 'anlamadim', ad: 'Biliyordum ama çözemedim' },
  { kod: 'dikkat', ad: 'Dikkat hatası', eski: true },
  { kod: 'sure', ad: 'Süre', eski: true },
];
export const NEDENLER = HATA_TURLERI.filter((h) => !h.eski);

export function hataTuruAdi(kod) {
  return HATA_TURLERI.find((h) => h.kod === kod)?.ad ?? '';
}

// Net = Doğru − Yanlış / 4
export function netHesapla(d, y) {
  return d - y / 4;
}

// 32.75 → "32,75"
export function sayiYaz(n) {
  return n.toLocaleString('tr-TR', { maximumFractionDigits: 2 });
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
