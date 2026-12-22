// Fotoğrafı saklamadan önce küçültür: uzun kenar en fazla 1600 piksel, JPEG.
// Soru metni okunur kalır; telefonda yer kaplamaz, AI'a hızlı gider.
const UZUN_KENAR = 1600;
const KALITE = 0.82;

async function resmiAc(dosya) {
  if ('createImageBitmap' in window) {
    try {
      // Telefonun döndürme bilgisini (EXIF) dikkate alır.
      return await createImageBitmap(dosya, { imageOrientation: 'from-image' });
    } catch { /* aşağıdaki yolu dene */ }
  }
  const url = URL.createObjectURL(dosya);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function fotoKucult(dosya, uzunKenar = UZUN_KENAR, kalite = KALITE) {
  const resim = await resmiAc(dosya);
  const g = resim.width;
  const y = resim.height;
  const oran = Math.min(1, uzunKenar / Math.max(g, y));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(g * oran);
  canvas.height = Math.round(y * oran);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; // saydam PNG'ler siyah çıkmasın
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(resim, 0, 0, canvas.width, canvas.height);
  resim.close?.();
  const blob = await new Promise((coz) => canvas.toBlob(coz, 'image/jpeg', kalite));
  // Küçültmek dosyayı büyüttüyse (zaten küçük JPEG) orijinali tut.
  return blob && blob.size < dosya.size ? blob : dosya;
}

// ---- Sayfa fotoğrafı: içinden soruları kırpmak için ----
// Sayfa daha büyük saklanır (uzun kenar 2400) ki kırpılan soru okunur kalsın.
const SAYFA_UZUN_KENAR = 2400;

async function tuvaleCiz(resim, sx, sy, sg, sy2, hedefG, hedefY) {
  const canvas = document.createElement('canvas');
  canvas.width = hedefG;
  canvas.height = hedefY;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, hedefG, hedefY);
  ctx.drawImage(resim, sx, sy, sg, sy2, 0, 0, hedefG, hedefY);
  return new Promise((coz) => canvas.toBlob(coz, 'image/jpeg', KALITE));
}

// Sayfayı döndürme bilgisiyle açıp JPEG'e çevirir. Açılamazsa null (o zaman tek soru olarak eklenir).
export async function sayfaHazirla(dosya) {
  let resim;
  try {
    resim = await resmiAc(dosya);
  } catch {
    return null;
  }
  const oran = Math.min(1, SAYFA_UZUN_KENAR / Math.max(resim.width, resim.height));
  const g = Math.round(resim.width * oran);
  const y = Math.round(resim.height * oran);
  const blob = await tuvaleCiz(resim, 0, 0, resim.width, resim.height, g, y);
  resim.close?.();
  return blob;
}

// Yan çekilmiş sayfayı saat yönünde çevirir. ceyrek: kaç kez 90 derece
export async function dondur(sayfa, ceyrek) {
  const resim = await resmiAc(sayfa);
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = ceyrek % 2 ? [resim.height, resim.width] : [resim.width, resim.height];
  const ctx = canvas.getContext('2d');
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(ceyrek * Math.PI / 2);
  ctx.drawImage(resim, -resim.width / 2, -resim.height / 2);
  resim.close?.();
  const blob = await new Promise((coz) => canvas.toBlob(coz, 'image/jpeg', 0.92));
  if (!blob) throw new Error('Fotoğraf döndürülemedi');
  return blob;
}

// kutu: [üst, sol, alt, sağ], 0–1000 arası (Gemini'nin verdiği biçim). pay: kenarlara eklenen boşluk (oran).
// Kırpılan soru en fazla 1600 piksel olur.
const KIRP_PAYI = 0.015;

// Kırpılan bölgenin sayfadaki yeri: kutu, pay kadar genişletilip sayfaya sığdırılır (0–1000)
export function kirpAlani(kutu, pay = KIRP_PAYI) {
  const [ust, sol, alt, sag] = kutu.map((v) => Math.min(1000, Math.max(0, v)));
  const p = pay * 1000;
  return [Math.max(0, ust - p), Math.max(0, sol - p), Math.min(1000, alt + p), Math.min(1000, sag + p)];
}

export async function kirp(sayfa, kutu, pay = KIRP_PAYI) {
  const resim = await resmiAc(sayfa);
  const G = resim.width;
  const Y = resim.height;
  const [ust, sol, alt, sag] = kirpAlani(kutu, pay);
  const x1 = sol / 1000 * G;
  const y1 = ust / 1000 * Y;
  const x2 = sag / 1000 * G;
  const y2 = alt / 1000 * Y;
  const kg = x2 - x1;
  const ky = y2 - y1;
  const oran = Math.min(1, UZUN_KENAR / Math.max(kg, ky));
  const blob = await tuvaleCiz(resim, x1, y1, kg, ky, Math.round(kg * oran), Math.round(ky * oran));
  resim.close?.();
  return blob;
}

// ---- Kontrol kalemi izi gerçekten renkli mi? ----
// AI'ın "kontrol kalemi" dediği her kutuya fotoğraftan bakılır. Kurşun kalem gri, kâğıt beyaza yakındır;
// mor fosforlu ya da kırmızı tükenmez belirgin renklidir. Önce kâğıdın rengi beyaza çekilir (sarımsı
// lamba ışığı mor izi de sarıya kaydırır), sonra kalan renk tonu eşiğe eklenir.
const RENK_KENAR = 1000; // ölçüm için sayfa bu boyuta küçültülür
const RENK_PAYI = 22;    // kâğıdın renk tonunun üstüne en az bu kadar renk
const RENK_EN_AZ = 30;   // ne olursa olsun en az bu kadar (0–255, en büyük ile en küçük kanal farkı)

// Sayfayı bir kez açar; dönen fonksiyon bir kutudaki (0–1000, pay kadar genişletilmiş) renkli piksel sayısını verir.
// Sayfa açılamazsa null.
export async function renkOlcer(sayfa) {
  let resim;
  try {
    resim = await resmiAc(sayfa);
  } catch {
    return null;
  }
  const oran = Math.min(1, RENK_KENAR / Math.max(resim.width, resim.height));
  const G = Math.max(1, Math.round(resim.width * oran));
  const Y = Math.max(1, Math.round(resim.height * oran));
  const canvas = document.createElement('canvas');
  canvas.width = G;
  canvas.height = Y;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, G, Y);
  ctx.drawImage(resim, 0, 0, G, Y);
  resim.close?.();
  const veri = ctx.getImageData(0, 0, G, Y).data;

  // Sayfanın çoğu kâğıt: her kanalın %70'lik dilimi kâğıdın rengidir. Beyaz ayarı bununla yapılır.
  const dilim = (dizi, o) => dizi.sort((a, b) => a - b)[Math.floor(dizi.length * o)];
  const kanallar = [[], [], []];
  for (let i = 0; i < veri.length; i += 4 * 7) for (let k = 0; k < 3; k++) kanallar[k].push(veri[i + k]);
  const kat = kanallar.map((d) => 255 / Math.max(60, dilim(d, 0.7)));
  const kanal = (i, k) => Math.min(255, veri[i + k] * kat[k]);
  const renk = (i) => {
    const r = kanal(i, 0); const g = kanal(i, 1); const b = kanal(i, 2);
    return Math.max(r, g, b) - Math.min(r, g, b);
  };

  // Beyaz ayarından sonra kalan kâğıt tonu (gölge, kâğıt dokusu) eşiğe eklenir
  const ornek = [];
  for (let i = 0; i < veri.length; i += 4 * 7) ornek.push(renk(i));
  const esik = Math.max(RENK_EN_AZ, dilim(ornek, 0.75) + RENK_PAYI);

  return (kutu, pay = 0) => {
    const y1 = Math.floor(Math.max(0, kutu[0] - pay) / 1000 * Y);
    const x1 = Math.floor(Math.max(0, kutu[1] - pay) / 1000 * G);
    const y2 = Math.ceil(Math.min(1000, kutu[2] + pay) / 1000 * Y);
    const x2 = Math.ceil(Math.min(1000, kutu[3] + pay) / 1000 * G);
    let renkli = 0;
    for (let y = y1; y < y2; y++) {
      for (let x = x1; x < x2; x++) {
        const i = (y * G + x) * 4;
        if (renk(i) >= esik && Math.max(veri[i], veri[i + 1], veri[i + 2]) >= 50) renkli++;
      }
    }
    // Kutunun kendi alanı (genişletmeden), ölçüm ölçeğinde piksel olarak
    const alan = ((kutu[2] - kutu[0]) / 1000 * Y) * ((kutu[3] - kutu[1]) / 1000 * G);
    return { renkli, alan };
  };
}
