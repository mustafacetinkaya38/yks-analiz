// Sıralama hedefinin ayarları (js/siralama.js ve program.js kullanır). Resmî olanla tahmin olan ayrı yazılıdır.

export const YILLAR = [2025, 2026]; // veri/yks-<yıl>.json; yeni yılın tablosu eklenince burası ve sw.js

// ---- Resmî: 2026-YKS kılavuzu (basvuru_kilavuz06022026.pdf). TODO: 2027 kılavuzu çıkınca hepsi yeniden kontrol edilecek ----

// Testlerin puandaki ağırlığı, yüzde (Tablo 1C ve 1E). TYT'nin payı öbür puan türlerinde de dört teste aynı oranla bölünür.
const TYT = { 'Türkçe': 33, 'Sosyal Bilimler': 17, 'Temel Matematik': 33, 'Fen Bilimleri': 17 };
export const PUAN_TURLERI = {
  SAY: { ad: 'Sayısal', alan: 'AYT', tyt: 40, ikinci: { Matematik: 30, Fizik: 10, Kimya: 10, Biyoloji: 10 } },
  EA: { ad: 'Eşit ağırlık', alan: 'AYT-EA', tyt: 40, ikinci: { Matematik: 30, 'Türk Dili ve Edebiyatı': 18, 'Tarih-1': 7, 'Coğrafya-1': 5 } },
  'SÖZ': { ad: 'Sözel', alan: 'AYT-SOZ', tyt: 40, ikinci: { 'Türk Dili ve Edebiyatı': 18, 'Tarih-1': 7, 'Coğrafya-1': 5, 'Tarih-2': 8, 'Coğrafya-2': 8, 'Felsefe Grubu': 9, 'Din Kültürü': 5 } },
  'DİL': { ad: 'Dil', alan: 'YDT', tyt: 40, ikinci: { 'İngilizce': 60 } }, // öbür dillerin sapması yakın, ayrıca sorulmaz
  TYT: { ad: 'TYT', alan: 'TYT', tyt: 100, ikinci: null },
};
export const TYT_AGIRLIK = TYT;

// Okul puanı (OBP): diploma notu × 5, en az 250; yerleştirme puanına 0,12'si eklenir. Geçen yıl yerleşende yarısı (0,06).
export const OBP = { kat: 5, enAz: 250, oran: 0.12, yerlesen: 0.06 };

// ---- Yaklaşık: ÖSYM'de hazırı yok ----

export const DIPLOMA = 80; // yazılmadıysa

// Bütün netleri sıfır olanın puanı 100'ün biraz üstünde (en düşük puan eksi netlerden). Pay, testlerin tam puanına göre;
// yılın TYT ortalamasından ve puan dağılımından hesaplandı, öbür puan türlerine de aynısı uygulanır.
export const SIFIR_PAYI = { 2025: 0.013, 2026: 0.03 };

// Tek puandan iki sınavın neti çıkarılırken: AYT'nin yapılma oranı = TYT'ninkinin bu kuvveti.
// Son sınıfların 2026 ortalamalarından (TYT %35; sayısal AYT %19, eşit ağırlık ve sözel %22, YDT %46).
export const AYT_USSU = { SAY: 1.5, EA: 1.4, 'SÖZ': 1.4, 'DİL': 0.75 };

export const HASSAS_SINIR = 3000; // bundan iyi sıralamada küçük puan farkı sırayı çok oynatır

// Hedefin seviyesi, sıralamaya göre (kullanıcının örnekleri: 100 bin TYT temeli ve kolay-orta, 5 bin AYT ağırlıklı ve zor).
// tyt: programda TYT'nin payı. Dil puanı alan aday öbürlerinin onda biri kadar, sırası SIRA_KATI ile çarpılıp bakılır.
export const SEVIYELER = [
  { enCok: 10000, tyt: 0.3, zorluk: 'zor sorular' },
  { enCok: 30000, tyt: 0.4, zorluk: 'orta ve zor sorular' },
  { enCok: 99999, tyt: 0.5, zorluk: 'orta zorlukta sorular' },
  { enCok: Infinity, tyt: 0.6, zorluk: 'kolay ve orta sorular' },
];
export const SIRA_KATI = { 'DİL': 4 };

// Programda: açığı kalmayan derse de az da olsa yer verilir
export const TABAN = 0.25;

// Bir net artırmak yaklaşık kaç saat ders çalışmak ister (gerçeklik kontrolü)
export const NET_SAAT = { TYT: 4, AYT: 6, 'AYT-EA': 6, 'AYT-SOZ': 5, YDT: 5 };
