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
