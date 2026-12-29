# Optik Kaydı

Deneme sonuçlarını kaydedip yanlış/boş soruları analiz eden web uygulaması (PWA).
Kurulum ve üyelik yok; veriler kullanılan cihazın tarayıcısında saklanır. Kendi gizli GitHub deposuna otomatik kayıt da var; Ayarlar'ın altındaki sürüm yazısına 7 kez dokununca görünür.

## Bilgisayarda açmak

`baslat.bat` dosyasına çift tıkla. Tarayıcıda `http://localhost:8000` açılır.
Kapatmak için açılan siyah pencereyi kapat.

## Dosyalar

- `index.html`: sayfanın iskeleti
- `css/style.css`: görünüm
- `js/app.js`: ekranlar (bugün, deneme listesi, deneme formu, detay, soru, rapor, geçmiş, ayarlar)
- `js/sinavlar.js`: sınav türleri, bölümler, soru sayıları ve net hesabı
- `js/db.js`: cihazdaki veritabanı ve yedek
- `js/bulut.js`: kullanıcının gizli GitHub deposuna otomatik kayıt ve oradan geri getirme; aynı depodaki plan.json'dan günlük görevler
- `js/foto.js`: fotoğrafları saklamadan önce küçültme
- `js/kart.js`: paylaşılan net kartının ve optik kartın resmi
- `js/konular.js`: sabit YKS ders ve konu listesi (AI yalnızca buradan seçer)
- `js/ai.js`: Gemini ile soru analizi
- `js/tekrar.js`: soruların ne zaman yeniden sorulacağı
- `js/rapor.js`: deneme raporu ve geçmiş hesabı (net kaybı, tekrar eden hatalar, tekrar önerisi)
- `js/odak.js`: odak sayacı, derse göre çalışma süresi
- `js/seri.js`: programı tamamlanan günlerin serisi; geri getirme süresi ve aylık hak en üstteki `SERI_AYARI`'nda
- `js/aktar.js`: dosyadan soru ekleme (biçimi aşağıda)
- `js/sayac.js`: kullanan sayacı ve geri bildirimin gönderilmesi
- `sunucu/`: bunları alan küçük Cloudflare sunucusu (Worker ve D1); uygulamanın kendisi sunucusuz çalışır
- `sw.js`, `manifest.webmanifest`, `icons/`: ana ekrana ekleme ve çevrimdışı çalışma
- `fonts/`: Onest yazı tipi (SIL Open Font License; lisans metni klasörde)

## Soru dosyası

Tekrar ve Test soruları sayfalarındaki "Dosyadan soru ekle" bu dosyayı okur. Tek bir `.json` dosyasıdır (UTF-8, en fazla 150 MB), fotoğraflar içindedir:

```json
{
  "bicim": "optik-kaydi-sorular",
  "surum": 1,
  "sinav": "AYT",
  "sorular": [
    { "ders": "Matematik", "konu": "Türev", "numara": "12", "altKonu": "Zincir kuralı", "foto": "data:image/jpeg;base64,/9j/4AAQ..." },
    { "sinav": "TYT", "ders": "Fizik", "konu": "Optik", "foto": "data:image/png;base64,iVBORw0..." }
  ]
}
```

- `bicim` ve `surum` aynen böyle yazılır.
- `sinav`: `TYT`, `AYT` (sayısal), `AYT-EA`, `AYT-SOZ` ya da `YDT`. En üste yazılırsa bütün sorular için geçerlidir, soruda yazan onun yerine geçer.
- `foto`: zorunlu, her soruda bir fotoğraf; `data:image/jpeg;base64,` (png ve webp de olur) ile başlar. Uygulama 1600 piksele küçültür.
- `ders`, `konu`: isteğe bağlı, `js/konular.js`'teki adlarla; büyük küçük harf fark etmez. Listede olmayan konu boş kalır, soru yine eklenir.
- `numara`, `altKonu`: isteğe bağlı.

Sorular "Tekrar bakılacak" olarak girer, ilk kez 3 gün sonra sorulur; denemelere, nete ve rapora karışmaz. Aynı fotoğraf ikinci kez eklenmez.

## Yapılanlar

- [x] 1. Deneme girişi: tarih, tür (TYT / AYT sayısal, eşit ağırlık, sözel / YDT), bölüm bölüm D-Y-B (TYT sosyal ders ders), otomatik net; sayı tamamlanınca sıradaki kutuya geçer
- [x] Ayarlar: Gemini anahtarı ve modeli (yalnızca anahtarı olan cihazda görünür), JSON yedek al / geri yükle
- [x] 2. Yanlış/boş soru fotoğrafı: kamera, galeri (çoklu), yanlış/boş seçimi, büyütme, silme
- [x] 3. AI analizi: ders, konu (sabit listeden), alt konu, ipucu; elle düzeltme
- [x] 4. Neden kaçtı: konu eksiği ya da yapamadım. Dikkat hatası ve süre denemede sayı olarak girilir; süre yetmeyenler evde çözülür, çözülemeyenler eklenir. Kaydırmalı ekranda soru soru seçilir; AI'lı kullanımda dört neden vardır, AI'sızda konu da orada seçilir
- [x] Konu tekrarı: konu eksiği olan konuya "Tekrar ekle" denince Bugün'e iş olarak gelir
- [x] 5. Deneme raporu: konu başına net kaybı (yanlış 1,25 / boş 1), en çok götüren 3 konu, tekrar önerisi, nedenlere göre kayıp
- [x] 6. Geçmiş: sınav türüne göre konulardaki toplam kayıp, kaç denemede tekrarladığı, tekrar eden hatalar
- [x] Ana sayfada her sınav türü için son net, rekor ve sıralama kutusu; geçmişte net ve sıralama grafiği, rekor / son / ortalama / en iyi sıralama
- [x] Sıralama: isteğe bağlı sıralama ve katılımcı sayısı; formdan, ana sayfadaki kutudan veya deneme sayfasından girilir; katılımcı sayısı girilmişse yüzdelik dilimle karşılaştırılır
- [x] Geçmiş: bölüm bölüm net grafiği, "son 5 deneme" filtresi, ortak eksikler (birden çok konuda ilgili konu olarak çıkan konular)
- [x] Sayfa fotoğrafı: AI sayfadaki soruları ayırır, kalem izlerine bakıp boş ve yanlışları önceden seçer, seçim ekranında düzeltilir (Yanlış / Boş)
- [x] Soru kesme (AI'sız kullanım): sayfa fotoğrafında yapılamayan sorunun üstüne parmakla kutu çizilir, Yanlış / Boş seçilir; tek soruluk fotoğraf kesmeden eklenir
- [x] Bugün: koçun günlük planı (sıradaki iş, video bağlantıları, Bitti) ve tekrar soruları tek sekmede
- [x] Bugün: yapılamayan soruları eklenmemiş denemelerin, evde çözülecek süre sorularının ve nedeni işaretlenmemiş soruların hatırlatması
- [x] Tekrar: fotoğrafı ve nedeni olan sorular birkaç gün sonra (konu tekrarı yazıldıysa o bitince) konusu gizli olarak yeniden sorulur
- [x] İlk açılış ekranı: üç adımda ne yaptığı, telefona göre ana ekrana ekleme (iPhone, Android, Instagram içindeki tarayıcı)
- [x] Odak sayacı: ders seçilir, başlatılıp durdurulur; bugünün ve son 7 günün süreleri derslere göre görünür
- [x] Seri: o günün programındaki işlerin hepsi bitince bir artar; bozulunca 24 saat içinde kaçan günün işleri biterse geri gelir (ayda 3 hak)
- [x] Tekrar bakılacak: Yanlış / Boş yanında üçüncü seçenek; hepsi doğru denemeye de soru eklenir, nete ve rapora girmez
- [x] Dosyadan soru ekleme: fotoğrafı, dersi ve konusu hazır sorular tek dosyadan Tekrar listesine girer
- [x] Net kartı: toplam net ve derslerin netleri resim olarak paylaşılır ya da indirilir (konular yazmaz)
- [x] Optik kartın: girilen her deneme optik formda bir balon karalar; kart resim olarak paylaşılır
- [x] "Bunları düzelttin" kartı ve arada bir çıkan geri bildirim sorusu
- [x] Ayarlar: uygulamadan ya da Instagram'dan geri bildirim ve gizlilik metni
- [x] Kullanan sayacı: kimlik göndermeden yalnızca toplam sayılar
- [x] Veri güvenliği: kalıcı saklama isteği, yedek hatırlatması, bozuk yedekte eski verilerin korunması
