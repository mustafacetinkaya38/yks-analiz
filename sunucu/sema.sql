-- Sayaç ve yazılar: yalnızca toplam sayılar; kişi, cihaz ya da IP yazılmaz
CREATE TABLE IF NOT EXISTS sayac (gun TEXT, olay TEXT, adet INTEGER NOT NULL, PRIMARY KEY (gun, olay)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS mesaj (id INTEGER PRIMARY KEY, gun TEXT NOT NULL, surum TEXT NOT NULL, yazi TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS mesaj_gun ON mesaj (gun);
-- Giriş yapanlar. google: Google'ın verdiği hesap numarası; ad ve e-posta alınmaz. Silinen hesabın id'si yeniden kullanılmaz.
CREATE TABLE IF NOT EXISTS hesap (id INTEGER PRIMARY KEY AUTOINCREMENT, google TEXT NOT NULL UNIQUE, gun TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS oturum (ozet TEXT PRIMARY KEY, hesap INTEGER NOT NULL, zaman INTEGER NOT NULL) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS oturum_hesap ON oturum (hesap);
-- Yalnızca fotoğraf hakkı farklı olan hesaplar (Pro); satırı olmayan index.js'teki KOTA'yı kullanır
CREATE TABLE IF NOT EXISTS kota (hesap INTEGER PRIMARY KEY, foto INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS kayit (hesap INTEGER PRIMARY KEY, surum INTEGER NOT NULL, veri TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS foto (hesap INTEGER NOT NULL, id TEXT NOT NULL, veri TEXT NOT NULL, PRIMARY KEY (hesap, id));
-- Hatırlatma açanlar. adres: telefonun bildirim adresi; kimin olduğu, kaç sorusu olduğu yazılmaz. kac: uygulama açılmadan üst üste giden bildirim
CREATE TABLE IF NOT EXISTS hatirlat (adres TEXT PRIMARY KEY, gun TEXT NOT NULL, saat INTEGER NOT NULL, kac INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS hatirlat_gun ON hatirlat (gun, saat);
-- Oynatma listeleri: YouTube'dan gelen ad ve süreler, konu eşlemesiyle. Kimin eklediği yazılmaz. zaman: alındığı an, 29 günde silinir (YouTube şartı)
CREATE TABLE IF NOT EXISTS liste (id TEXT NOT NULL, ders TEXT NOT NULL, zaman INTEGER NOT NULL, veri TEXT NOT NULL, PRIMARY KEY (id, ders));
CREATE INDEX IF NOT EXISTS liste_zaman ON liste (zaman);
