-- Yalnızca toplam sayılar; kişi, cihaz ya da IP yazılmaz
CREATE TABLE IF NOT EXISTS sayac (gun TEXT, olay TEXT, adet INTEGER NOT NULL, PRIMARY KEY (gun, olay)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS mesaj (id INTEGER PRIMARY KEY, gun TEXT NOT NULL, surum TEXT NOT NULL, yazi TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS mesaj_gun ON mesaj (gun);
