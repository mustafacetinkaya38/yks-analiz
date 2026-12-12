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

export async function fotoKucult(dosya) {
  let resim;
  try {
    resim = await resmiAc(dosya);
  } catch {
    return dosya; // tarayıcı açamadıysa olduğu gibi sakla
  }
  const g = resim.width;
  const y = resim.height;
  const oran = Math.min(1, UZUN_KENAR / Math.max(g, y));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(g * oran);
  canvas.height = Math.round(y * oran);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; // saydam PNG'ler siyah çıkmasın
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(resim, 0, 0, canvas.width, canvas.height);
  resim.close?.();
  const blob = await new Promise((coz) => canvas.toBlob(coz, 'image/jpeg', KALITE));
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

// kutu: [üst, sol, alt, sağ], 0–1000 arası (Gemini'nin verdiği biçim). pay: kenarlara eklenen boşluk (oran).
// Kırpılan soru en fazla 1600 piksel olur.
export async function kirp(sayfa, kutu, pay = 0.015) {
  const resim = await resmiAc(sayfa);
  const G = resim.width;
  const Y = resim.height;
  const [ust, sol, alt, sag] = kutu.map((v) => Math.min(1000, Math.max(0, v)) / 1000);
  const x1 = Math.max(0, (sol - pay) * G);
  const y1 = Math.max(0, (ust - pay) * Y);
  const x2 = Math.min(G, (sag + pay) * G);
  const y2 = Math.min(Y, (alt + pay) * Y);
  const kg = x2 - x1;
  const ky = y2 - y1;
  const oran = Math.min(1, UZUN_KENAR / Math.max(kg, ky));
  const blob = await tuvaleCiz(resim, x1, y1, kg, ky, Math.round(kg * oran), Math.round(ky * oran));
  resim.close?.();
  return blob;
}
