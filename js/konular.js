// Sabit YKS konu listesi. AI yalnızca buradan seçer, konu uydurmaz.
// "bolum": dersin denemedeki bölümü (sinavlar.js'teki bölüm adı); rapor bunu kullanacak.
// Bir sınav türü içinde konu adları tekrar etmemeli. Sıra önemli: haftalık program konuları bu sırayla yazar (program.js siradakiKonu).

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
      ad: 'Tarih', bolum: 'Tarih',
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
      ad: 'Coğrafya', bolum: 'Coğrafya',
      konular: [
        'Doğa ve İnsan', "Dünya'nın Şekli ve Hareketleri", 'Coğrafi Konum', 'Harita Bilgisi',
        'Atmosfer ve Sıcaklık', 'Basınç ve Rüzgarlar', 'Nem, Yağış ve Buharlaşma', 'İklim Tipleri',
        'İç ve Dış Kuvvetler', 'Su, Toprak ve Bitki Örtüsü', 'Nüfus', 'Göç', 'Yerleşme',
        "Türkiye'nin Yer Şekilleri", 'Ekonomik Faaliyetler', 'Bölgeler', 'Uluslararası Ulaşım Hatları',
        'Çevre ve Toplum', 'Doğal Afetler',
      ],
    },
    {
      ad: 'Felsefe', bolum: 'Felsefe',
      konular: [
        'Felsefenin Konusu', 'Bilgi Felsefesi', 'Varlık Felsefesi', 'Ahlak Felsefesi', 'Sanat Felsefesi',
        'Din Felsefesi', 'Siyaset Felsefesi', 'Bilim Felsefesi', 'Felsefe Tarihi',
      ],
    },
    {
      ad: 'Din Kültürü', bolum: 'Din Kültürü',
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
        'Fonksiyonlar', 'Polinomlar', '2. Dereceden Denklemler', 'Karmaşık Sayılar', 'Eşitsizlikler', 'Parabol',
        'Permütasyon - Kombinasyon - Binom', 'Olasılık', 'Trigonometri', 'Logaritma',
        'Toplam ve Çarpım Sembolü', 'Diziler', 'Limit ve Süreklilik', 'Türev', 'İntegral',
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

// ---- AYT eşit ağırlık ve sözel ----
const EDEBIYAT = {
  ad: 'Edebiyat', bolum: 'Türk Dili ve Edebiyatı',
  konular: [
    'Anlam Bilgisi', 'Şiir Bilgisi', 'Edebi Sanatlar', 'Düzyazı Türleri', 'İslamiyet Öncesi Türk Edebiyatı',
    'Geçiş Dönemi Eserleri', 'Halk Edebiyatı', 'Divan Edebiyatı', 'Tanzimat Edebiyatı', 'Servetifünun Edebiyatı',
    'Fecriati Edebiyatı', 'Milli Edebiyat', 'Cumhuriyet Dönemi Şiiri', 'Cumhuriyet Dönemi Roman ve Hikâyesi',
    'Cumhuriyet Dönemi Tiyatro ve Öğretici Metinler', 'Edebi Akımlar', 'Dünya Edebiyatı',
  ],
};
// Tarih-1 ve Tarih-2 aynı konulardan sorar: netleri ayrı girilir, konu kaybı tek "Tarih" dersinde toplanır.
const AYT_TARIH = {
  ad: 'Tarih', bolum: 'Tarih-1',
  konular: [
    'Tarih Bilimi', 'İlk Uygarlıklar', 'İlk Türk Devletleri', 'İslam Tarihi ve Uygarlığı',
    'Orta Çağda Avrupa ve Dünya', 'Türk-İslam Devletleri', 'Selçuklu Türkiyesi ve Beylikler',
    'Osmanlı Kuruluş ve Yükselme Dönemi', 'Osmanlı Kültür ve Medeniyeti', 'Osmanlı Duraklama ve Gerileme Dönemi',
    'Yeni ve Yakın Çağda Avrupa', 'Osmanlı Dağılma Dönemi', 'XX. Yüzyıl Başlarında Osmanlı ve Dünya',
    'I. Dünya Savaşı ve Milli Mücadeleye Hazırlık', 'Kurtuluş Savaşı ve Antlaşmalar', 'Atatürkçülük ve Türk İnkılabı',
    'Atatürk Dönemi Türk Dış Politikası', 'İki Savaş Arası Dönem ve II. Dünya Savaşı', 'Soğuk Savaş Dönemi',
    'Yumuşama Dönemi ve Sonrası', 'Küreselleşen Dünya',
  ],
};
// Coğrafya-1 ile Coğrafya-2 de aynı konulardan sorar (Coğrafya-1'de ekosistem, turizm, örgütler de çıktı); ikisi tek listedir.
const AYT_COGRAFYA = {
  ad: 'Coğrafya', bolum: 'Coğrafya-1',
  konular: [
    'Coğrafi Konum', 'Harita Bilgisi', 'İklim Bilgisi', "Türkiye'nin İklimi ve Bitki Örtüsü", 'Yer Şekilleri',
    'Nüfus ve Yerleşme', "Türkiye'de Nüfus ve Yerleşme", 'Ekonomik Faaliyetler', 'Türkiye Ekonomisi',
    'Çevre ve Toplum', 'Doğal Afetler',
    'Ekosistem ve Madde Döngüleri', 'Doğadaki Ekstrem Olaylar', 'Nüfus Politikaları', 'Göç ve Şehirleşme',
    'Küresel Ticaret', "Türkiye'de Tarım ve Hayvancılık", "Türkiye'de Sanayi", "Türkiye'de Ulaşım",
    'Enerji Kaynakları ve Taşımacılığı', 'Ülkeler Arası Etkileşim ve Örgütler', 'Bölgesel Kalkınma Projeleri',
    "Türkiye'nin Jeopolitik Konumu", 'Çevre Sorunları ve Doğal Kaynaklar', 'Turizm', 'Kültür Bölgeleri',
  ],
};

DERSLER['AYT-EA'] = [
  EDEBIYAT,
  AYT_TARIH,
  AYT_COGRAFYA,
  ...DERSLER.AYT.filter((d) => d.bolum === 'Matematik'), // aynı matematik testi
];

DERSLER['AYT-SOZ'] = [
  EDEBIYAT,
  AYT_TARIH,
  AYT_COGRAFYA,
  {
    ad: 'Felsefe', bolum: 'Felsefe Grubu',
    konular: [
      'Felsefeyi Tanıma', 'Felsefe ile Düşünme', 'Bilgi Felsefesi', 'Varlık Felsefesi', 'Ahlak Felsefesi',
      'Bilim Felsefesi', 'Din Felsefesi', 'Siyaset Felsefesi', 'Sanat Felsefesi', 'Felsefe Tarihi',
      'Felsefi Metin Analizi',
    ],
  },
  {
    ad: 'Mantık', bolum: 'Felsefe Grubu',
    konular: ['Mantığa Giriş', 'Klasik Mantık', 'Mantık ve Dil', 'Sembolik Mantık'],
  },
  {
    ad: 'Psikoloji', bolum: 'Felsefe Grubu',
    konular: [
      'Psikoloji Bilimini Tanıma', 'Psikolojinin Temel Süreçleri', 'Öğrenme, Bellek ve Düşünme',
      'Ruh Sağlığının Temelleri',
    ],
  },
  {
    ad: 'Sosyoloji', bolum: 'Felsefe Grubu',
    konular: [
      'Sosyolojiye Giriş', 'Birey ve Toplum', 'Toplumsal Yapı', 'Toplumsal Değişme ve Gelişme',
      'Toplum ve Kültür', 'Toplumsal Kurumlar',
    ],
  },
  {
    ad: 'Din Kültürü', bolum: 'Din Kültürü ve Ahlak Bilgisi',
    konular: [
      'İnanç', 'İbadet', 'Ahlak ve Değerler', 'Hz. Muhammed', "Kur'an ve Akıl", 'İslam ve Bilim',
      "Anadolu'da İslam", 'Tasavvufi Yorumlar', 'Güncel Dini Meseleler', 'Diğer Dinler',
    ],
  },
];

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
