// Paylaşılan net kartı (Instagram hikâyesi boyu, 1080×1920). Yalnızca netler ve doğru sayısı kadar dolu balon;
// yanlış konular bilerek yazılmaz. Resim telefonda çizilir.
import { netHesapla, sayiYaz, sosyaliTopla, toplamlar } from './sinavlar.js';

const G = 1080;
const Y = 1920;
const SARI = '#ffc91f';
const GRAFIT = '#1e2026';
const BASLIK = "'Gabarito', sans-serif";
const YAZI = "'Figtree', sans-serif";

export async function netKarti(deneme, sinav, tarih) {
  // Yazı tipleri çizimden önce yüklenmeli; "ış" Türkçe harflerin dosyasını da getirir. İnternet yoksa yedek yazı tipiyle çizilir
  await Promise.allSettled([`800 100px ${BASLIK}`, `600 40px ${YAZI}`].map((f) => document.fonts.load(f, 'aış')));
  const canvas = document.createElement('canvas');
  canvas.width = G;
  canvas.height = Y;
  const c = canvas.getContext('2d');
  const yaz = (metin, x, y, font, { renk = GRAFIT, hiza = 'left', en = G - 160 } = {}) => {
    c.font = font;
    c.fillStyle = renk;
    c.textAlign = hiza;
    c.fillText(metin, x, y, en);
  };
  c.fillStyle = SARI;
  c.fillRect(0, 0, G, Y);

  // Az dersli sınavda satırlar açılır, kart ortada kalır; üstte ve altta Instagram'ın düğmelerine yer kalır
  const dersler = sosyaliTopla(deneme.bolumler);
  const satirBoyu = Math.min(190, 960 / dersler.length);
  const kartBoyu = dersler.length * satirBoyu + 70;
  const ust = (Y - (400 + kartBoyu + 130)) / 2;

  yaz(sinav, 80, ust + 50, `800 64px ${BASLIK}`, { en: 560 });
  yaz(tarih, G - 80, ust + 46, `600 38px ${YAZI}`, { hiza: 'right', en: 400 });
  const net = sayiYaz(toplamlar(deneme).net);
  yaz(net, 72, ust + 330, `800 300px ${BASLIK}`, { en: 760 });
  const netEni = Math.min(760, c.measureText(net).width);
  yaz('net', 72 + netEni + 24, ust + 330, `700 72px ${BASLIK}`);

  const kartUst = ust + 415;
  c.fillStyle = '#fff';
  c.beginPath();
  if (c.roundRect) c.roundRect(60, kartUst, G - 120, kartBoyu, 48);
  else c.rect(60, kartUst, G - 120, kartBoyu); // iOS 15
  c.fill();
  dersler.forEach((b, i) => {
    const y = kartUst + 35 + i * satirBoyu;
    yaz(b.ad, 110, y + 62, `600 42px ${YAZI}`, { en: 620 });
    yaz(sayiYaz(netHesapla(b.d, b.y)), G - 110, y + 64, `800 58px ${BASLIK}`, { hiza: 'right', en: 200 });
    // Optikteki gibi: satırda 40 balon, doğrular dolu
    const toplam = b.d + b.y + b.b;
    for (let n = 0; n < toplam; n++) {
      c.beginPath();
      c.arc(120 + (n % 40) * 21.5, y + 96 + Math.floor(n / 40) * 24, n < b.d ? 8.5 : 7, 0, Math.PI * 2);
      if (n < b.d) {
        c.fillStyle = GRAFIT;
        c.fill();
      } else {
        c.strokeStyle = '#a9adb8';
        c.lineWidth = 2.5;
        c.stroke();
      }
    }
  });

  const alt = kartUst + kartBoyu + 100;
  yaz('Optik Kaydı', 80, alt, `800 56px ${BASLIK}`);
  yaz('@optikkaydi', G - 80, alt, `600 40px ${YAZI}`, { hiza: 'right' });
  const blob = await new Promise((coz) => canvas.toBlob(coz, 'image/png'));
  if (!blob) throw new Error('Resim oluşturulamadı.');
  return blob;
}
