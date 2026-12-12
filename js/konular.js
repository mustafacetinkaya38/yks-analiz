// Sabit YKS konu listesi. AI yalnızca buradan seçer, konu uydurmaz.
// "bolum": dersin denemedeki bölümü (sinavlar.js'teki bölüm adı); rapor bunu kullanacak.
// Bir sınav türü içinde konu adları tekrar etmemeli.

export const DERSLER = {
  TYT: [
    {
      ad: 'Türkçe', bolum: 'Türkçe',
      konular: [
        'Sözcükte Anlam', 'Cümlede Anlam', 'Paragraf', 'Ses Bilgisi', 'Yazım Kuralları',
        'Noktalama İşaretleri', 'Sözcükte Yapı ve Ekler', 'İsimler', 'Sıfatlar', 'Zamirler',
        'Zarflar', 'Edat - Bağlaç - Ünlem', 'Fiiller (Kip, Kişi, Yapı)', 'Ek Fiil', 'Fiilimsiler',
        'Fiil Çatısı', 'Cümlenin Ögeleri', 'Cümle Türleri', 'Anlatım Bozuklukları',
      ],
    },
    {
      ad: 'Tarih', bolum: 'Sosyal Bilimler',
      konular: [
        'Tarih ve Zaman', 'İnsanlığın İlk Dönemleri', "Orta Çağ'da Dünya",
        'İlk ve Orta Çağlarda Türk Dünyası', 'İslam Medeniyetinin Doğuşu',
        'İlk Türk-İslam Devletleri', 'Selçuklu Türkiyesi', 'Osmanlı Kuruluş Dönemi',
        'Osmanlı Yükselme Dönemi', 'Osmanlı Kültür ve Medeniyeti', 'Osmanlı Duraklama ve Gerileme Dönemi',
        'Osmanlı Dağılma Dönemi', 'XX. Yüzyıl Başlarında Osmanlı Devleti', 'Kurtuluş Savaşı Hazırlık Dönemi',
        'Kurtuluş Savaşı Muharebeler', 'Atatürk İlkeleri ve İnkılaplar', 'Atatürk Dönemi Dış Politika',
      ],
    },
    {
      ad: 'Coğrafya', bolum: 'Sosyal Bilimler',
      konular: [
        'Doğa ve İnsan', "Dünya'nın Şekli ve Hareketleri", 'Coğrafi Konum', 'Harita Bilgisi',
        'Atmosfer ve Sıcaklık', 'Basınç ve Rüzgarlar', 'Nem, Yağış ve Buharlaşma', 'İklim Tipleri',
        'İç ve Dış Kuvvetler', 'Su, Toprak ve Bitki Örtüsü', 'Nüfus', 'Göç', 'Yerleşme',
        "Türkiye'nin Yer Şekilleri", 'Ekonomik Faaliyetler', 'Bölgeler', 'Uluslararası Ulaşım Hatları',
        'Çevre ve Toplum', 'Doğal Afetler',
      ],
    },
    {
      ad: 'Felsefe', bolum: 'Sosyal Bilimler',
      konular: [
        'Felsefenin Konusu', 'Bilgi Felsefesi', 'Varlık Felsefesi', 'Ahlak Felsefesi', 'Sanat Felsefesi',
        'Din Felsefesi', 'Siyaset Felsefesi', 'Bilim Felsefesi', 'Felsefe Tarihi',
      ],
    },
    {
      ad: 'Din Kültürü', bolum: 'Sosyal Bilimler',
      konular: [
        'Bilgi ve İnanç', 'Din ve İslam', 'İslam ve İbadet', 'Gençlik ve Değerler', 'Allah İnsan İlişkisi',
        'Hz. Muhammed', 'Vahiy ve Akıl', 'İslam Düşüncesinde Yorumlar ve Mezhepler',
        'Din, Kültür ve Medeniyet', 'Yaşayan Dinler',
      ],
    },
    {
      ad: 'Matematik', bolum: 'Temel Matematik',
      konular: [
        'Temel Kavramlar', 'Sayı Basamakları', 'Bölme ve Bölünebilme', 'EBOB - EKOK', 'Rasyonel Sayılar',
        'Basit Eşitsizlikler', 'Mutlak Değer', 'Üslü Sayılar', 'Köklü Sayılar', 'Çarpanlara Ayırma',
        'Oran - Orantı', 'Denklem Çözme', 'Sayı ve Kesir Problemleri', 'Yaş Problemleri',
        'Yüzde - Kâr - Zarar Problemleri', 'Karışım Problemleri', 'Hareket Problemleri',
        'İşçi - Havuz Problemleri', 'Tablo ve Grafik Problemleri', 'Rutin Olmayan Problemler',
        'Kümeler', 'Mantık', 'Fonksiyonlar', 'Polinomlar', '2. Dereceden Denklemler',
        'Permütasyon - Kombinasyon', 'Olasılık', 'Veri ve İstatistik',
      ],
    },
    {
      ad: 'Geometri', bolum: 'Temel Matematik',
      konular: [
        'Doğruda ve Üçgende Açılar', 'Dik Üçgen', 'İkizkenar ve Eşkenar Üçgen', 'Açıortay ve Kenarortay',
        'Üçgende Benzerlik', 'Üçgende Alan', 'Açı - Kenar Bağıntıları', 'Çokgenler', 'Dörtgenler',
        'Çember ve Daire', 'Analitik Geometri', 'Katı Cisimler',
      ],
    },
    {
      ad: 'Fizik', bolum: 'Fizik',
      konular: [
        'Fizik Bilimine Giriş', 'Madde ve Özellikleri', 'Hareket ve Kuvvet', 'İş, Güç ve Enerji',
        'Isı, Sıcaklık ve Genleşme', 'Elektrostatik', 'Elektrik Akımı ve Devreler', 'Manyetizma',
        'Basınç', 'Kaldırma Kuvveti', 'Dalgalar', 'Optik',
      ],
    },
    {
      ad: 'Kimya', bolum: 'Kimya',
      konular: [
        'Kimya Bilimi', 'Atom ve Periyodik Sistem', 'Kimyasal Türler Arası Etkileşimler', 'Maddenin Halleri',
        'Kimyanın Temel Kanunları', 'Mol Kavramı', 'Kimyasal Tepkimeler ve Hesaplamalar', 'Karışımlar',
        'Asitler, Bazlar ve Tuzlar', 'Kimya Her Yerde',
      ],
    },
    {
      ad: 'Biyoloji', bolum: 'Biyoloji',
      konular: [
        'Canlıların Ortak Özellikleri', 'Canlıların Temel Bileşenleri', 'Hücre ve Organeller',
        'Madde Geçişleri', 'Canlıların Sınıflandırılması', 'Hücre Bölünmeleri', 'Üreme',
        'Kalıtım', 'Ekosistem Ekolojisi', 'Güncel Çevre Sorunları',
      ],
    },
  ],

  AYT: [
    {
      ad: 'Matematik', bolum: 'Matematik',
      konular: [
        'Temel Kavramlar ve Sayılar', 'Bölme - Bölünebilme ve EBOB - EKOK', 'Üslü ve Köklü Sayılar',
        'Mutlak Değer', 'Çarpanlara Ayırma', 'Kümeler ve Kartezyen Çarpım', 'Mantık',
        'Fonksiyonlar', 'Polinomlar', '2. Dereceden Denklemler', 'Eşitsizlikler', 'Parabol',
        'Permütasyon - Kombinasyon - Binom', 'Olasılık', 'Trigonometri', 'Logaritma', 'Diziler',
        'Limit ve Süreklilik', 'Türev', 'İntegral', 'Karmaşık Sayılar', 'Toplam ve Çarpım Sembolü',
      ],
    },
    {
      ad: 'Geometri', bolum: 'Matematik',
      konular: [
        'Açılar ve Üçgenler', 'Çokgenler ve Dörtgenler', 'Çember ve Daire', 'Doğrunun Analitik İncelemesi',
        'Çemberin Analitik İncelemesi', 'Dönüşüm Geometrisi', 'Katı Cisimler',
      ],
    },
    {
      ad: 'Fizik', bolum: 'Fizik',
      konular: [
        'Vektörler', 'Bağıl Hareket', "Newton'un Hareket Yasaları", 'Bir Boyutta Sabit İvmeli Hareket',
        'Atışlar', 'İş, Güç ve Enerji', 'İtme ve Momentum', 'Tork ve Denge', 'Kütle Merkezi',
        'Basit Makineler', 'Elektriksel Kuvvet ve Alan', 'Elektriksel Potansiyel', 'Sığaçlar',
        'Manyetizma ve Elektromanyetik İndükleme', 'Alternatif Akım ve Transformatörler',
        'Çembersel Hareket', 'Basit Harmonik Hareket', 'Dalga Mekaniği', 'Atom Fiziği ve Radyoaktivite',
        'Modern Fizik',
      ],
    },
    {
      ad: 'Kimya', bolum: 'Kimya',
      konular: [
        'Modern Atom Teorisi', 'Gazlar', 'Sıvı Çözeltiler ve Çözünürlük', 'Kimyasal Tepkimelerde Enerji',
        'Kimyasal Tepkimelerde Hız', 'Kimyasal Tepkimelerde Denge', 'Asit - Baz Dengesi',
        'Çözünürlük Dengesi', 'Kimya ve Elektrik', 'Karbon Kimyasına Giriş', 'Organik Bileşikler',
        'Enerji Kaynakları ve Bilimsel Gelişmeler',
      ],
    },
    {
      ad: 'Biyoloji', bolum: 'Biyoloji',
      konular: [
        'Sinir Sistemi', 'Endokrin Sistem', 'Duyu Organları', 'Destek ve Hareket Sistemi',
        'Sindirim Sistemi', 'Dolaşım ve Bağışıklık Sistemi', 'Solunum Sistemi', 'Boşaltım Sistemi',
        'Üreme Sistemi ve Embriyonik Gelişim', 'Komünite ve Popülasyon Ekolojisi',
        'Nükleik Asitler ve Genetik Şifre', 'Protein Sentezi', 'Canlılık ve Enerji', 'Fotosentez',
        'Kemosentez', 'Hücresel Solunum', 'Bitki Biyolojisi', 'Canlılar ve Çevre',
      ],
    },
  ],

  YDT: [
    {
      ad: 'Yabancı Dil', bolum: 'Yabancı Dil',
      konular: [
        'Kelime Bilgisi', 'Dil Bilgisi', 'Cloze Test', 'Cümle Tamamlama', 'Çeviri (Türkçeye)',
        'Çeviri (Yabancı Dile)', 'Okuma Parçası', 'Diyalog Tamamlama', 'Anlamca En Yakın Cümle',
        'Paragraf Tamamlama', 'Anlam Bütünlüğünü Bozan Cümle',
      ],
    },
  ],
};

export function dersler(tur) {
  return DERSLER[tur] ?? [];
}

export function dersBul(tur, ders) {
  return dersler(tur).find((d) => d.ad === ders);
}

// Konunun hangi derse ait olduğunu bulur (AI dersi yanlış eşleştirirse düzeltmek için).
export function konununDersi(tur, konu) {
  return dersler(tur).find((d) => d.konular.includes(konu));
}
