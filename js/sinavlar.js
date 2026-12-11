// Sınav türleri ve bölümleri. Soru sayıları YKS'ye göredir.
// "kisa" listede bölüm özetini yazarken kullanılır.
export const SINAVLAR = {
  TYT: {
    ad: 'TYT',
    bolumler: [
      { ad: 'Türkçe', kisa: 'Tür', soru: 40 },
      { ad: 'Sosyal Bilimler', kisa: 'Sos', soru: 20 },
      { ad: 'Temel Matematik', kisa: 'Mat', soru: 40 },
      { ad: 'Fizik', kisa: 'Fiz', soru: 7 },
      { ad: 'Kimya', kisa: 'Kim', soru: 7 },
      { ad: 'Biyoloji', kisa: 'Biy', soru: 6 },
    ],
  },
  AYT: {
    ad: 'AYT Sayısal',
    bolumler: [
      { ad: 'Matematik', kisa: 'Mat', soru: 40 },
      { ad: 'Fizik', kisa: 'Fiz', soru: 14 },
      { ad: 'Kimya', kisa: 'Kim', soru: 13 },
      { ad: 'Biyoloji', kisa: 'Biy', soru: 13 },
    ],
  },
  YDT: {
    ad: 'YDT',
    bolumler: [{ ad: 'Yabancı Dil', kisa: 'YDT', soru: 80 }],
  },
};

// Bir sorunun neden kaçtığı. "kod" veritabanında saklanır; adını değiştirmek eski kayıtları bozmaz.
export const HATA_TURLERI = [
  { kod: 'bilgi', ad: 'Bilgi eksiği' },
  { kod: 'islem', ad: 'İşlem hatası' },
  { kod: 'dikkat', ad: 'Dikkat' },
  { kod: 'sure', ad: 'Süre' },
  { kod: 'anlamadim', ad: 'Soruyu anlamadım' },
];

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
