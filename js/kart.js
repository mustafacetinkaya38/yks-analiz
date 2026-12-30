// Paylaşılan kartlar (Instagram hikâyesi boyu, 1080×1920): net kartı ve optik kart. Yanlış konular bunlara bilerek yazılmaz.
// Öğretmene giden özet ayrıdır: beyaz, konular ve nedenler yazar. Resim telefonda çizilir.
import { netHesapla, sayiYaz, sosyaliTopla, toplamlar } from './sinavlar.js';

const G = 1080;
const Y = 1920;
const MAVI = '#1c5cff';
const KOYU = '#10182b';
const YAZI = "'Onest', sans-serif";

async function tuvalAc(zeminRengi, boy = Y) {
  // Yazı tipleri çizimden önce yüklenmeli; "ış" Türkçe harflerin dosyasını da getirir. İnternet yoksa yedek yazı tipiyle çizilir
  await Promise.allSettled([`600 100px ${YAZI}`, `500 40px ${YAZI}`].map((f) => document.fonts.load(f, 'aış')));
  const canvas = document.createElement('canvas');
  canvas.width = G;
  canvas.height = boy;
  const c = canvas.getContext('2d');
  const yaz = (metin, x, y, font, { renk = KOYU, hiza = 'left', en = G - 160 } = {}) => {
    c.font = font;
    c.fillStyle = renk;
    c.textAlign = hiza;
    c.fillText(metin, x, y, en);
  };
  c.fillStyle = zeminRengi;
  c.fillRect(0, 0, G, canvas.height);
  return { canvas, c, yaz };
}

function zemin(c, ust, boy, renk) {
  c.fillStyle = renk;
  c.beginPath();
  if (c.roundRect) c.roundRect(60, ust, G - 120, boy, 48);
  else c.rect(60, ust, G - 120, boy); // iOS 15
  c.fill();
}

// Alttaki ad satırını yazar, resmi dosyaya çevirir
async function bitir({ canvas, yaz }, alt, renk) {
  yaz('Optik Kaydı', 80, alt, `600 52px ${YAZI}`, { renk });
  yaz('@optikkaydi', G - 80, alt, `500 40px ${YAZI}`, { renk, hiza: 'right' });
  return dosyaYap(canvas);
}

async function dosyaYap(canvas) {
  const blob = await new Promise((coz) => canvas.toBlob(coz, 'image/png'));
  if (!blob) throw new Error('Resim oluşturulamadı.');
  return blob;
}

// Mavi zemin, beyaz kart: yalnızca netler ve doğru sayısı kadar dolu balon
export async function netKarti(deneme, sinav, tarih) {
  const tuval = await tuvalAc(MAVI);
  const renk = '#fff';
  const { c, yaz } = tuval;

  // Az dersli sınavda satırlar açılır, kart ortada kalır; üstte ve altta Instagram'ın düğmelerine yer kalır
  const dersler = sosyaliTopla(deneme.bolumler);
  const satirBoyu = Math.min(190, 960 / dersler.length);
  const kartBoyu = dersler.length * satirBoyu + 70;
  const ust = (Y - (400 + kartBoyu + 130)) / 2;

  yaz(sinav, 80, ust + 50, `600 60px ${YAZI}`, { renk, en: 560 });
  yaz(tarih, G - 80, ust + 46, `500 38px ${YAZI}`, { renk, hiza: 'right', en: 400 });
  const net = sayiYaz(toplamlar(deneme).net);
  yaz(net, 72, ust + 330, `600 280px ${YAZI}`, { renk, en: 760 });
  const netEni = Math.min(760, c.measureText(net).width);
  yaz('net', 72 + netEni + 24, ust + 330, `600 68px ${YAZI}`, { renk });

  const kartUst = ust + 415;
  zemin(c, kartUst, kartBoyu, '#fff');
  dersler.forEach((b, i) => {
    const y = kartUst + 35 + i * satirBoyu;
    yaz(b.ad, 110, y + 62, `500 42px ${YAZI}`, { en: 620 });
    yaz(sayiYaz(netHesapla(b.d, b.y)), G - 110, y + 64, `600 54px ${YAZI}`, { hiza: 'right', en: 200 });
    // Optikteki gibi: satırda 40 balon, doğrular dolu
    const toplam = b.d + b.y + b.b;
    for (let n = 0; n < toplam; n++) {
      c.beginPath();
      c.arc(120 + (n % 40) * 21.5, y + 96 + Math.floor(n / 40) * 24, n < b.d ? 8.5 : 7, 0, Math.PI * 2);
      if (n < b.d) {
        c.fillStyle = MAVI;
        c.fill();
      } else {
        c.strokeStyle = '#c3ccde';
        c.lineWidth = 2.5;
        c.stroke();
      }
    }
  });

  return bitir(tuval, kartUst + kartBoyu + 100, renk);
}

// Öğretmene gönderilen özet: netler, konular, nedenler. o: rapor.js denemeOzeti(); ustSatirlar: netin yanındaki kısa satırlar
export async function ozetResmi(deneme, sinav, tarih, o, ustSatirlar) {
  const GRI = '#5a6478';
  const KIRMIZI = '#c2272d';
  const sol = 70;
  const sag = G - 70;
  // WhatsApp resmi küçültür; daha uzun olursa yazı okunmaz. Sığmayan konular sayıyla söylenir.
  const EN_BOY = 2400;
  const dersler = deneme.bolumler;
  const tabloBoyu = 60 + (dersler.length + (dersler.length > 1 ? 1 : 0)) * 50;
  const nedenBoyu = o.nedenler.length ? 90 + Math.ceil(o.nedenler.length / 2) * 50 : 0;
  const notlar = [
    !o.konular.length && 'Bu denemede konusu belli soru yok.',
    o.eklenen < o.beklenen && `Yapılamayan ${o.beklenen} sorudan ${o.eklenen} tanesi eklendi.`,
    o.konusuz && `${o.konusuz} sorunun konusu seçilmedi.`,
  ].filter(Boolean);
  const adBoyu = deneme.ad ? 56 : 0; // ad kendi satırında: 60 harfe kadar olabilir
  const sabit = 320 + adBoyu + tabloBoyu + 100 + notlar.length * 44 + nedenBoyu + 110;
  let sigan = Math.floor((EN_BOY - sabit) / 92);
  if (o.konular.length > sigan) sigan = Math.floor((EN_BOY - sabit - 44) / 92);
  const konular = o.konular.slice(0, sigan);
  const kalan = o.konular.length - konular.length;
  if (kalan) notlar.unshift(`ve ${kalan} konu daha`);

  const tuval = await tuvalAc('#fff', sabit + konular.length * 92 + (kalan ? 44 : 0));
  const { canvas, c, yaz } = tuval;
  const cizgi = (y) => { c.fillStyle = '#e3e8f2'; c.fillRect(sol, y, sag - sol, 2); };
  c.fillStyle = MAVI;
  c.fillRect(0, 0, G, 20);

  yaz(`${sinav} denemesi`, sol, 105, `600 46px ${YAZI}`, { en: 620 });
  if (deneme.ad) yaz(deneme.ad, sol, 155, `600 34px ${YAZI}`, { en: sag - sol });
  yaz(tarih, sag, 103, `600 34px ${YAZI}`, { renk: GRI, hiza: 'right', en: 300 });
  const net = sayiYaz(o.net);
  const netAlt = 255 + adBoyu;
  yaz(net, sol - 4, netAlt, `600 132px ${YAZI}`);
  const netSag = sol + c.measureText(net).width + 14;
  yaz('net', netSag, netAlt, `600 46px ${YAZI}`);
  const bos = sag - netSag - c.measureText('net').width - 30; // büyük nete değmesin
  ustSatirlar.forEach((s, i) => yaz(s, sag, netAlt - (ustSatirlar.length - 1 - i) * 44, `600 32px ${YAZI}`, { hiza: 'right', en: bos }));

  let y = netAlt + 85;
  const satir = (ad, d, yanlis, b, n, kalin, renk) => {
    const font = `${kalin ? 600 : 500} 32px ${YAZI}`;
    yaz(ad, sol, y, font, { renk, en: 440 });
    [[d, 600], [yanlis, 720], [b, 840], [n, sag]].forEach(([x, yer]) => yaz(String(x), yer, y, font, { renk, hiza: 'right' }));
    y += 50;
  };
  satir('Ders', 'D', 'Y', 'B', 'Net', false, GRI);
  cizgi(y - 32);
  y += 10;
  for (const b of dersler) satir(b.ad, b.d, b.y, b.b, sayiYaz(netHesapla(b.d, b.y)), false);
  if (dersler.length > 1) {
    const t = toplamlar(deneme);
    satir('Toplam', t.d, t.y, t.b, sayiYaz(t.net), true);
  }

  const baslik = (ad) => {
    y += 40;
    yaz(ad, sol, y, `600 38px ${YAZI}`);
    y += 60;
  };
  baslik('En çok net götüren konular');
  for (const k of konular) {
    yaz(k.konu, sol, y, `600 34px ${YAZI}`, { en: 640 });
    yaz([k.yanlis && `${k.yanlis} yanlış`, k.bos && `${k.bos} boş`].filter(Boolean).join(', '), sag, y, `600 32px ${YAZI}`, { renk: KIRMIZI, hiza: 'right', en: 280 });
    yaz([k.ders, ...k.nedenler.map((n) => `${n.ad} ${n.soru}`), k.denemeSayisi > 1 && `${k.denemeSayisi} / ${o.bakilan} denemede çıktı`].filter(Boolean).join(', '),
      sol, y + 40, `500 28px ${YAZI}`, { renk: GRI, en: sag - sol });
    y += 92;
  }
  for (const n of notlar) {
    yaz(n, sol, y, `500 28px ${YAZI}`, { renk: GRI, en: sag - sol });
    y += 44;
  }
  if (o.nedenler.length) {
    y -= 10;
    baslik('Neden kaçtı?');
    o.nedenler.forEach((n, i) => yaz(`${n.ad}: ${n.soru} soru`, i % 2 ? G / 2 + 20 : sol, y + Math.floor(i / 2) * 50, `500 32px ${YAZI}`, { en: G / 2 - 90 }));
  }
  yaz('Optik Kaydı', sag, canvas.height - 40, `600 30px ${YAZI}`, { renk: GRI, hiza: 'right' });
  return dosyaYap(canvas);
}

// Yıl özeti: mavi zemin, büyük sayılar. satirlar: [{ sayi, ad }]; konu ve ders yazmaz
export async function yilKarti(satirlar) {
  const tuval = await tuvalAc(MAVI);
  const { yaz } = tuval;
  const renk = '#fff';
  yaz('Bu senem', 80, 330, `600 120px ${YAZI}`, { renk });
  const boy = Math.min(230, 1150 / satirlar.length);
  satirlar.forEach(({ sayi, ad }, i) => {
    const y = 560 + i * boy;
    yaz(sayi, 80, y, `600 110px ${YAZI}`, { renk });
    yaz(ad, 84, y + 58, `500 42px ${YAZI}`, { renk });
  });
  return bitir(tuval, 1700, renk);
}

// Uygulamadaki optik kartın resmi. satir: özel denemelerde yazılan cümle; karalama: balonun SVG yolu (32×32); yon: balonun sırasından kaç derece döndüğü
export async function optikKartResmi({ sayi, balon }, satir, karalama, yon) {
  const tuval = await tuvalAc('#f1f4fb');
  const { c, yaz } = tuval;
  const sutun = balon > 40 ? 20 : 10; // uygulamadaki gibi: çok denemede balonlar küçülür
  const boy = 820 / sutun;
  const balonUst = satir ? 500 : 430;
  const kartBoyu = balonUst + (balon / sutun) * boy + 70;
  const ust = (Y - (kartBoyu + 130)) / 2;

  zemin(c, ust, kartBoyu, MAVI);
  yaz('Optik kartım', 130, ust + 110, `600 50px ${YAZI}`, { renk: '#fff' });
  yaz(String(sayi), 124, ust + 370, `600 280px ${YAZI}`, { renk: '#fff', en: 560 });
  const sayiEni = Math.min(560, c.measureText(String(sayi)).width);
  yaz('deneme', 124 + sayiEni + 26, ust + 370, `600 72px ${YAZI}`, { renk: '#fff' });
  if (satir) yaz(satir, 130, ust + 455, `600 42px ${YAZI}`, { renk: '#fff', en: 820 });

  const yol = new Path2D(karalama);
  const olcek = (boy * 0.42) / 14;
  c.strokeStyle = '#fff';
  c.fillStyle = 'rgba(255, 255, 255, .24)';
  for (let n = 0; n < balon; n++) {
    c.save();
    c.translate(130 + ((n % sutun) + 0.5) * boy, ust + balonUst + (Math.floor(n / sutun) + 0.5) * boy);
    c.scale(olcek, olcek);
    c.translate(-16, -16);
    c.beginPath();
    c.arc(16, 16, 14, 0, Math.PI * 2);
    if (n >= sayi) c.fill();
    else {
      c.lineWidth = 1.8;
      c.stroke();
      c.clip();
      c.translate(16, 16);
      c.rotate((yon(n) * Math.PI) / 180);
      c.translate(-16, -16);
      c.lineWidth = 3.5;
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.stroke(yol);
    }
    c.restore();
  }
  return bitir(tuval, ust + kartBoyu + 100, KOYU);
}
