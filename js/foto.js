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

// parcalar: resmin [x, y, genişlik, yükseklik] bölgeleri; aynı ölçekte alt alta çizilir
async function tuvaleCiz(resim, parcalar, oran) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(Math.max(...parcalar.map((p) => p[2])) * oran);
  canvas.height = Math.round(parcalar.reduce((t, p) => t + p[3], 0) * oran);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  let y = 0;
  for (const [sx, sy, sg, sy2] of parcalar) {
    ctx.drawImage(resim, sx, sy, sg, sy2, 0, y, sg * oran, sy2 * oran);
    y += sy2 * oran;
  }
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
  const blob = await tuvaleCiz(resim, [[0, 0, resim.width, resim.height]], oran);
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
export const KIRP_PAYI = 0.015;

// Kırpılan bölgenin sayfadaki yeri: kutu, pay kadar genişletilip sayfaya sığdırılır (0–1000)
export function kirpAlani(kutu, pay = KIRP_PAYI) {
  const [ust, sol, alt, sag] = kutu.map((v) => Math.min(1000, Math.max(0, v)));
  const p = pay * 1000;
  return [Math.max(0, ust - p), Math.max(0, sol - p), Math.min(1000, alt + p), Math.min(1000, sag + p)];
}

// ortak: sorunun bağlı olduğu ortak metnin kutusu; verilirse sorunun üstüne eklenir
export async function kirp(sayfa, kutu, pay = KIRP_PAYI, ortak = null) {
  const resim = await resmiAc(sayfa);
  const parcalar = [ortak, kutu].filter(Boolean).map((k) => {
    const [ust, sol, alt, sag] = kirpAlani(k, pay);
    return [sol / 1000 * resim.width, ust / 1000 * resim.height, (sag - sol) / 1000 * resim.width, (alt - ust) / 1000 * resim.height];
  });
  const oran = Math.min(1, UZUN_KENAR / Math.max(...parcalar.map((p) => p[2]), parcalar.reduce((t, p) => t + p[3], 0)));
  const blob = await tuvaleCiz(resim, parcalar, oran);
  resim.close?.();
  return blob;
}

// ---- Sorular arasındaki boşluk ----
// gri: sayfanın gri tonları (G × Y). Dönen fonksiyon, sol–sağ arasında kalan şeritte yazısız satır aralıklarını verir:
// [[başı, sonu]] (hepsi 0–1000). Yazı, çevresinden koyu olandır; gölge ve renkli zemin yazı sayılmaz.
export function boslukBulucu(gri, G, Y) {
  const R = Math.max(6, Math.round(Y / 60));
  const top = new Float64Array((G + 1) * (Y + 1));
  for (let y = 0; y < Y; y++) {
    let satir = 0;
    for (let x = 0; x < G; x++) {
      satir += gri[y * G + x];
      top[(y + 1) * (G + 1) + x + 1] = top[y * (G + 1) + x + 1] + satir;
    }
  }
  const koyu = (x, y) => {
    const x1 = Math.max(0, x - R); const x2 = Math.min(G, x + R + 1);
    const y1 = Math.max(0, y - R); const y2 = Math.min(Y, y + R + 1);
    const t = top[y2 * (G + 1) + x2] - top[y1 * (G + 1) + x2] - top[y2 * (G + 1) + x1] + top[y1 * (G + 1) + x1];
    return gri[y * G + x] < 0.82 * t / ((x2 - x1) * (y2 - y1));
  };
  return (bas, son, sol, sag) => {
    const x1 = Math.max(0, Math.round(sol / 1000 * G)); const x2 = Math.min(G, Math.round(sag / 1000 * G));
    const y1 = Math.max(0, Math.round(bas / 1000 * Y)); const y2 = Math.min(Y, Math.round(son / 1000 * Y));
    const bosluklar = [];
    let ilk = -1;
    for (let y = y1; y <= y2; y++) {
      let n = 0;
      if (y < y2) for (let x = x1; x < x2; x++) if (koyu(x, y)) n++;
      // Boşluktan geçen tek bir kalem çizgisi boşluğu bölmez
      const bos = y < y2 && n <= 0.02 * (x2 - x1);
      if (bos && ilk < 0) ilk = y;
      if (!bos && ilk >= 0) { bosluklar.push([ilk / Y * 1000, y / Y * 1000]); ilk = -1; }
    }
    return bosluklar;
  };
}

// Sayfanın boşluk bulucusu; sayfa açılamazsa null
export async function sayfaBosluklari(sayfa) {
  try {
    const resim = await resmiAc(sayfa);
    const oran = Math.min(1, 1300 / Math.max(resim.width, resim.height));
    const G = Math.max(1, Math.round(resim.width * oran));
    const Y = Math.max(1, Math.round(resim.height * oran));
    const canvas = document.createElement('canvas');
    canvas.width = G;
    canvas.height = Y;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(resim, 0, 0, G, Y);
    resim.close?.();
    const veri = ctx.getImageData(0, 0, G, Y).data;
    const gri = new Float32Array(G * Y);
    for (let i = 0; i < gri.length; i++) gri[i] = 0.3 * veri[i * 4] + 0.59 * veri[i * 4 + 1] + 0.11 * veri[i * 4 + 2];
    return boslukBulucu(gri, G, Y);
  } catch (e) {
    console.error(e);
    return null;
  }
}

// ---- Renkli izin üstü karalanmış mı? ----
// Öğrenci yanlış yere koyduğu fosforlu izi kurşunla karalayıp iptal eder: kurşun çizgiler izin her yerine yayılır.
// Temiz izin altında yalnızca şık harfi vardır, bir bölümünü kaplar. Sonuç: bakılan yerdeki bütün izler karalanmışsa true.
// veri: RGBA; alan: [x1, y1, x2, y2] piksel. Çok küçük parçalar ve ince kalem çizgileri sayılmaz (o zaman false).
const KARA_YAYILMA = 0.8; // gerçek işaretlerde ölçüldü: karalanmış en az 0,97, temiz en çok 0,56
export function karalanmisMi(veri, G, alan) {
  const izler = izleriBul(veri, G, alan);
  // Kâğıdın rengi izin hemen çevresinden alınır: geniş alanda gölge ölçümü bozuyor
  return izler.length > 0 && izler.every(({ kutu: [a, b, c, d] }) => {
    const p = Math.round(G / 48);
    const [iz] = izleriBul(veri, G, [Math.max(alan[0], a - p), Math.max(alan[1], b - p), Math.min(alan[2], c + p), Math.min(alan[3], d + p)]);
    return iz?.yayilma >= KARA_YAYILMA;
  });
}

// Alandaki belirgin renkli izler, büyükten küçüğe: { adet, yayilma: kurşuna değen kısmı (0–1), kutu }
function izleriBul(veri, G, [x1, y1, x2, y2]) {
  const g = x2 - x1; const y = y2 - y1;
  if (g < 5 || y < 5) return [];
  const kagit = [0, 1, 2].map((k) => {
    const l = [];
    for (let j = y1; j < y2; j++) for (let i = x1; i < x2; i++) l.push(veri[(j * G + i) * 4 + k]);
    return Math.max(60, l.sort((p, q) => p - q)[Math.floor(l.length * 0.75)]);
  });
  const renkli = new Uint8Array(g * y); const kursun = new Uint8Array(g * y);
  for (let j = 0; j < y; j++) for (let i = 0; i < g; i++) {
    const p = ((y1 + j) * G + x1 + i) * 4;
    const [r, ye, m] = kagit.map((k, n) => Math.min(255, veri[p + n] * 235 / k));
    const renk = Math.max(r, ye, m) - Math.min(r, ye, m);
    const parlak = 0.3 * r + 0.59 * ye + 0.11 * m;
    if (renk >= 30) renkli[j * g + i] = 1;
    if (parlak < 125 && renk < 75) kursun[j * g + i] = 1;
  }
  // Birbirine değen renkli ve kurşun pikseller tek izdir
  const R = Math.max(2, Math.round(G / 360));
  const gorulen = new Uint8Array(g * y);
  const izler = [];
  for (let bas = 0; bas < g * y; bas++) {
    if (!renkli[bas] || gorulen[bas]) continue;
    const yigin = [bas]; gorulen[bas] = 1;
    let adet = 0; let yakin = 0;
    const kutu = [g, y, 0, 0];
    while (yigin.length) {
      const n = yigin.pop(); const i = n % g; const j = (n - i) / g;
      adet++;
      kutu[0] = Math.min(kutu[0], i); kutu[1] = Math.min(kutu[1], j); kutu[2] = Math.max(kutu[2], i + 1); kutu[3] = Math.max(kutu[3], j + 1);
      let var_ = false;
      for (let b = -R; b <= R; b++) for (let c = -R; c <= R; c++) {
        const s = i + b; const t = j + c;
        if (s < 0 || t < 0 || s >= g || t >= y) continue;
        const q = t * g + s;
        if (kursun[q]) var_ = true;
        if (renkli[q] && !gorulen[q]) { gorulen[q] = 1; yigin.push(q); }
      }
      if (var_) yakin++;
    }
    izler.push({ adet, yayilma: yakin / adet, kutu: [x1 + kutu[0], y1 + kutu[1], x1 + kutu[2], y1 + kutu[3]] });
  }
  izler.sort((a, b) => b.adet - a.adet);
  return izler.filter((x) => x.adet >= Math.max(R * R * 12, izler[0].adet * 0.25));
}

// ---- Kurşunla çizilmiş daire var mı? ----
// AI mor izi bazen "daire" sanıyor. Daire, içi boş kalan kapalı bir halkadır; eleme çizgisi, harf ve fosforlu iz değildir.
// veri: RGBA, satır genişliği G piksel; sayfanın genişliği de G olmalı (ölçüler ona göre).
const DAIRE_ICI = 0.1; // gerçek dairelerde en az 0,17, dairesiz yerlerde 0 ölçüldü
export function daireVarMi(veri, G, [x1, y1, x2, y2]) {
  const g = x2 - x1; const y = y2 - y1;
  if (g < 20 || y < 20) return false;
  const R = Math.max(5, Math.round(G / 60));
  const top = new Float64Array((g + 1) * (y + 1));
  const deger = (i, j) => { const p = ((y1 + j) * G + x1 + i) * 4; return [veri[p], veri[p + 1], veri[p + 2]]; };
  const parlak = new Float32Array(g * y);
  for (let j = 0; j < y; j++) for (let i = 0, s = 0; i < g; i++) {
    const [r, ye, m] = deger(i, j);
    parlak[j * g + i] = 0.3 * r + 0.59 * ye + 0.11 * m;
    s += parlak[j * g + i];
    top[(j + 1) * (g + 1) + i + 1] = top[j * (g + 1) + i + 1] + s;
  }
  const koyu = new Uint8Array(g * y);
  for (let j = 0; j < y; j++) for (let i = 0; i < g; i++) {
    const a = Math.max(0, i - R); const b = Math.min(g, i + R + 1); const c = Math.max(0, j - R); const d = Math.min(y, j + R + 1);
    const ort = (top[d * (g + 1) + b] - top[c * (g + 1) + b] - top[d * (g + 1) + a] + top[c * (g + 1) + a]) / ((b - a) * (d - c));
    const [r, ye, m] = deger(i, j);
    // Renkli mürekkep sayılmaz
    if (parlak[j * g + i] < 0.85 * ort && Math.max(r, ye, m) - Math.min(r, ye, m) < 48) koyu[j * g + i] = 1;
  }
  const gorulen = new Uint8Array(g * y);
  const enAz = G / 45; const enCok = G / 7;
  for (let bas = 0; bas < g * y; bas++) {
    if (!koyu[bas] || gorulen[bas]) continue;
    const parca = [bas]; gorulen[bas] = 1;
    let [sol, ust, sag, alt] = [g, y, 0, 0];
    for (let n = 0; n < parca.length; n++) {
      const i = parca[n] % g; const j = (parca[n] - i) / g;
      sol = Math.min(sol, i); sag = Math.max(sag, i); ust = Math.min(ust, j); alt = Math.max(alt, j);
      for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        const s = i + b; const t = j + c; const q = t * g + s;
        if (s >= 0 && t >= 0 && s < g && t < y && koyu[q] && !gorulen[q]) { gorulen[q] = 1; parca.push(q); }
      }
    }
    if (sag - sol < enAz || alt - ust < enAz || sag - sol > enCok || alt - ust > enCok) continue;
    // Parçanın içinde dışarıdan ulaşılamayan alan: halkanın küçük açıklıkları kalınlaştırılarak kapatılır
    const K = Math.max(1, Math.round(G / 500)); const w = sag - sol + 1 + 2 * K + 2; const h = alt - ust + 1 + 2 * K + 2;
    const duvar = new Uint8Array(w * h);
    for (const q of parca) { const i = q % g - sol + K + 1; const j = Math.floor(q / g) - ust + K + 1; for (let b = -K; b <= K; b++) for (let c = -K; c <= K; c++) duvar[(j + c) * w + i + b] = 1; }
    const disari = [0]; duvar[0] = 2;
    for (let n = 0; n < disari.length; n++) {
      const q = disari[n]; const i = q % w;
      for (const t of [i > 0 && q - 1, i < w - 1 && q + 1, q - w, q + w]) if (t !== false && t >= 0 && t < w * h && !duvar[t]) { duvar[t] = 2; disari.push(t); }
    }
    const ic = duvar.reduce((t, x) => t + (x === 0), 0);
    if (ic >= DAIRE_ICI * (sag - sol) * (alt - ust)) return true;
  }
  return false;
}

// Sorunun içinde kurşun daire var mı; bakılamazsa null. Halka ince olduğu için sayfa renk ölçümünden büyük açılır.
export async function daireAra(sayfa, kutu) {
  try {
    const resim = await resmiAc(sayfa);
    const G = Math.min(1200, resim.width);
    const Y = Math.round(resim.height * G / resim.width);
    const canvas = document.createElement('canvas');
    canvas.width = G;
    canvas.height = Math.max(1, Math.round((kutu[2] - kutu[0]) / 1000 * Y));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(resim, 0, -Math.round(kutu[0] / 1000 * Y), G, Y);
    resim.close?.();
    return daireVarMi(ctx.getImageData(0, 0, G, canvas.height).data, G, [Math.floor(kutu[1] / 1000 * G), 0, Math.ceil(kutu[3] / 1000 * G), canvas.height]);
  } catch (e) {
    console.error(e);
    return null;
  }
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

  const piksel = (kutu, pay) => [
    Math.floor(Math.max(0, kutu[1] - pay) / 1000 * G), Math.floor(Math.max(0, kutu[0] - pay) / 1000 * Y),
    Math.ceil(Math.min(1000, kutu[3] + pay) / 1000 * G), Math.ceil(Math.min(1000, kutu[2] + pay) / 1000 * Y)];
  const olc = (kutu, pay = 0) => {
    const [x1, y1, x2, y2] = piksel(kutu, pay);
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
  olc.karalanmis = (kutu) => karalanmisMi(veri, G, piksel(kutu, 0));
  return olc;
}
