# Optik Kaydı

Deneme sonuçlarını kaydedip yanlış/boş soruları analiz eden web uygulaması (PWA).
Kurulum, sunucu ve üyelik yok; veriler kullanılan cihazın tarayıcısında saklanır. İsteyen, Ayarlar'dan kendi gizli GitHub deposuna otomatik kaydı açabilir.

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
- `js/konular.js`: sabit YKS ders ve konu listesi (AI yalnızca buradan seçer)
- `js/ai.js`: Gemini ile soru analizi
- `js/rapor.js`: deneme raporu ve geçmiş hesabı (net kaybı, tekrar eden hatalar, tekrar önerisi)
- `sw.js`, `manifest.webmanifest`, `icons/`: ana ekrana ekleme ve çevrimdışı çalışma
- `fonts/`: Gabarito ve Figtree yazı tipleri (SIL Open Font License; lisans metinleri klasörde)

## Yapılanlar

- [x] 1. Deneme girişi: tarih, tür (TYT / AYT sayısal, eşit ağırlık, sözel / YDT), bölüm bölüm D-Y-B (TYT sosyal ders ders), otomatik net; sayı tamamlanınca sıradaki kutuya geçer
- [x] Ayarlar: Gemini anahtarı ve modeli (yalnızca anahtarı olan cihazda görünür), JSON yedek al / geri yükle
- [x] 2. Yanlış/boş soru fotoğrafı: kamera, galeri (çoklu), yanlış/boş seçimi, büyütme, silme
- [x] 3. AI analizi: ders, konu (sabit listeden), alt konu, ipucu; elle düzeltme
- [x] 4. Hata türü: bilgi eksiği, dikkat, süre, soruyu anlamadım (tek dokunuş)
- [x] 5. Deneme raporu: konu başına net kaybı (yanlış 1,25 / boş 1), en çok götüren 3 konu, tekrar önerisi, hata türlerine göre kayıp
- [x] 6. Geçmiş: sınav türüne göre konulardaki toplam kayıp, kaç denemede tekrarladığı, tekrar eden hatalar
- [x] Ana sayfada her sınav türü için son net, rekor ve sıralama kutusu; geçmişte net ve sıralama grafiği, rekor / son / ortalama / en iyi sıralama
- [x] Sıralama: isteğe bağlı sıralama ve katılımcı sayısı; formdan, ana sayfadaki kutudan veya deneme sayfasından girilir; katılımcı sayısı girilmişse yüzdelik dilimle karşılaştırılır
- [x] Geçmiş: bölüm bölüm net grafiği, "son 5 deneme" filtresi, ortak eksikler (birden çok konuda ilgili konu olarak çıkan konular)
- [x] Sayfa fotoğrafı: AI sayfadaki soruları ayırır, kalem izlerine bakıp boş ve yanlışları önceden seçer, seçim ekranında düzeltilir (Yanlış / Boş)
- [x] Bugün: koçun günlük planı (sıradaki iş, video bağlantıları, Bitti) ve tekrar soruları tek sekmede
- [x] Bugün: yanlışları eklenmemiş denemelerin ve nedeni işaretlenmemiş soruların hatırlatması
- [x] Tekrar: bilgi eksiği, soruyu anlamadım ve süre soruları birkaç gün sonra konusu gizli olarak yeniden sorulur
- [x] Veri güvenliği: kalıcı saklama isteği, yedek hatırlatması, bozuk yedekte eski verilerin korunması
