// Dosyadan soru ekleme: başka yerde hazırlanmış soru fotoğrafları (ders ve konusuyla) Tekrar listesine girer. İnternet gerekmez.
// Dosya: { "bicim": "optik-kaydi-sorular", "surum": 1, "sorular": [{ "sinav", "ders", "konu", "numara", "altKonu", "foto" }] }
//  sinav: TYT, AYT, AYT-EA, AYT-SOZ ya da YDT; yazmayan soruda dosyanın en üstündeki "sinav" geçerlidir
//  ders, konu: js/konular.js'teki adlar (büyük küçük harf fark etmez). Listede olmayan boş kalır, soru yine eklenir
//  foto: "data:image/jpeg;base64,…" (png ve webp de olur). Zorunlu olan yalnızca sinav ve foto'dur.

import { dersler } from './konular.js';
import { SINAVLAR } from './sinavlar.js';

export const BICIM = 'optik-kaydi-sorular';
export const EN_BUYUK_MB = 150; // telefonun belleği dolmasın

const yazi = (x, sinir) => (typeof x === 'string' || typeof x === 'number' ? String(x).trim().slice(0, sinir) : '');
const ayni = (a, b) => a.toLocaleLowerCase('tr') === b.toLocaleLowerCase('tr');

// { sorular: [{ tur, ders, konu, numara, altKonu, foto: metin }], atlanan: sınavı ya da fotoğrafı olmayan, konusuz: konusu yazılmış ama listede bulunamamış }
export function dosyaCoz(metin) {
  let veri;
  try { veri = JSON.parse(metin); } catch { throw new Error('Dosya okunamadı. Yarım inmiş ya da başka türde bir dosya olabilir.'); }
  if (veri?.uygulama === 'yks-analiz') throw new Error('Bu bir yedek dosyası. Onu Ayarlar\'daki "Yedekten geri yükle" ile aç.');
  if (veri?.bicim !== BICIM || !Array.isArray(veri.sorular)) throw new Error('Bu dosya soru dosyası değil.');
  if (veri.surum !== 1) throw new Error('Bu dosya uygulamanın daha yeni sürümü için hazırlanmış.');
  const sonuc = { sorular: [], atlanan: 0, konusuz: 0 };
  for (const s of veri.sorular) {
    const tur = yazi(s?.sinav ?? veri.sinav, 20).toUpperCase();
    if (!Object.hasOwn(SINAVLAR, tur) || typeof s?.foto !== 'string' || !/^data:image\/(jpeg|png|webp);base64,/.test(s.foto)) {
      sonuc.atlanan++;
      continue;
    }
    const [dersAdi, konuAdi] = [yazi(s.ders, 80), yazi(s.konu, 120)];
    const adaylar = dersler(tur).filter((d) => !dersAdi || ayni(d.ad, dersAdi));
    const konulu = konuAdi ? adaylar.find((d) => d.konular.some((k) => ayni(k, konuAdi))) : null;
    if (konuAdi && !konulu) sonuc.konusuz++;
    sonuc.sorular.push({
      tur, ders: konulu?.ad ?? (dersAdi && adaylar[0]?.ad) ?? '', konu: konulu?.konular.find((k) => ayni(k, konuAdi)) ?? '',
      numara: yazi(s.numara, 10), altKonu: yazi(s.altKonu, 80), foto: s.foto,
    });
  }
  return sonuc;
}

// Aynı fotoğraf hep aynı kimliği alır: dosya ikinci kez açılınca soru iki kez eklenmez. Güvenli olmayan bağlantıda null
export async function fotoKimligi(foto) {
  if (!crypto.subtle) return null;
  const ozet = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(foto)));
  return `dosya-${[...ozet.slice(0, 16)].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}
