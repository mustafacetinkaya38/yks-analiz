// İşaretleri telefon kendisi okur, AI'a sorulmaz: mor kontrol kalemi ve kurşunla çizilmiş daire.
// Neden: AI duran mor izi görmüyor, olmayanı görüyor ve her soruda farklı söylüyordu (v1.76'ya kadar).
// Ölçüler kullanıcının 72 gerçek soru fotoğrafında denendi (.claude/test/isaret.mjs).
import { resmiAc, kirpAlani } from './foto.js';

const G = 600; // her soru bu genişliğe getirilir; aşağıdaki piksel ölçüleri buna göre

// Her pikselin parlaklığı, renkliliği ve renk tonu. Kâğıdın rengi önce yer yer ölçülüp beyaza çekilir: gölge ve sarı ışık tonu kaydırmasın
const KARE = 100;
function beyazAyari(veri, Y) {
  const sutun = G / KARE;
  const kareler = [];
  for (let b = 0; b < Math.ceil(Y / KARE); b++) for (let a = 0; a < sutun; a++) {
    const k = [[], [], []];
    for (let y = b * KARE; y < Math.min(Y, (b + 1) * KARE); y += 2) for (let x = a * KARE; x < (a + 1) * KARE; x += 2) {
      for (let c = 0; c < 3; c++) k[c].push(veri[(y * G + x) * 4 + c]);
    }
    kareler.push(k.map((l) => Math.max(40, l.sort((p, q) => p - q)[Math.floor(l.length * 0.8)])));
  }
  const parlak = new Float32Array(G * Y); const renk = new Float32Array(G * Y); const ton = new Float32Array(G * Y);
  for (let y = 0, n = 0; y < Y; y++) for (let x = 0; x < G; x++, n++) {
    const k = kareler[Math.floor(y / KARE) * sutun + Math.floor(x / KARE)];
    const r = Math.min(255, veri[n * 4] * 240 / k[0]); const g = Math.min(255, veri[n * 4 + 1] * 240 / k[1]); const b = Math.min(255, veri[n * 4 + 2] * 240 / k[2]);
    const enCok = Math.max(r, g, b); const fark = enCok - Math.min(r, g, b);
    parlak[n] = 0.3 * r + 0.59 * g + 0.11 * b;
    renk[n] = fark;
    // Renk tonu (derece); renksiz, çok koyu ya da yeşil ağırlıklıysa 0
    if (fark >= 35 && enCok >= 70 && enCok !== g) ton[n] = enCok === r ? 360 + (g - b) / fark * 60 : 240 + (r - g) / fark * 60;
  }
  return { parlak, renk, ton };
}

// Birbirine en çok R uzaklıktaki dolu pikselleri toplar: [{ parca: [piksel sırası], kutu: [x1, y1, x2, y2] }]
function parcalar(dolu, Y, R) {
  const gorulen = new Uint8Array(G * Y);
  const cikti = [];
  for (let bas = 0; bas < G * Y; bas++) {
    if (!dolu[bas] || gorulen[bas]) continue;
    const parca = [bas]; gorulen[bas] = 1;
    const kutu = [G, Y, 0, 0];
    for (let n = 0; n < parca.length; n++) {
      const x = parca[n] % G; const y = (parca[n] - x) / G;
      kutu[0] = Math.min(kutu[0], x); kutu[1] = Math.min(kutu[1], y); kutu[2] = Math.max(kutu[2], x); kutu[3] = Math.max(kutu[3], y);
      for (let b = -R; b <= R; b++) for (let c = -R; c <= R; c++) {
        const s = x + b; const t = y + c; const q = t * G + s;
        if (s >= 0 && t >= 0 && s < G && t < Y && dolu[q] && !gorulen[q]) { gorulen[q] = 1; parca.push(q); }
      }
    }
    cikti.push({ parca, kutu });
  }
  return cikti;
}

// Mor izler. Beyaz ayarından sonra gerçek izlerin rengi hep 264–284 derece çıktı; baskıdaki pembe, kırmızı ve lacivert dışarıda.
const MOR_EN_AZ = 280;   // piksel; bundan küçüğü leke
const MOR_EN_COK = 0.06; // sorunun bundan fazlası morsa kalem değil baskıdır
const KARALI = 0.51;     // izin bu kadarı kurşuna değiyorsa üstü karalanıp iptal edilmiş
function morlar({ parlak, ton }, Y) {
  const mor = new Uint8Array(G * Y);
  let toplam = 0;
  for (let n = 0; n < G * Y; n++) if (ton[n] >= 245 && ton[n] <= 305) { mor[n] = 1; toplam++; }
  if (toplam > MOR_EN_COK * G * Y) return null;
  return parcalar(mor, Y, 2).filter(({ parca }) => {
    if (parca.length < MOR_EN_AZ) return false;
    const orta = parca.map((n) => ton[n]).sort((a, b) => a - b)[parca.length >> 1];
    return orta >= 258 && orta <= 290;
  }).map(({ parca, kutu }) => {
    // Kurşun, izin kendi parlaklığı ile oradaki en koyu mürekkep arasına göre seçilir: ışık değişince ölçü kaymaz
    const iz = parca.map((n) => parlak[n]).sort((a, b) => a - b)[Math.floor(parca.length * 0.6)];
    const yer = [];
    for (let y = kutu[1]; y <= kutu[3]; y++) for (let x = kutu[0]; x <= kutu[2]; x++) yer.push(parlak[y * G + x]);
    const murekkep = yer.sort((a, b) => a - b)[Math.floor(yer.length * 0.03)];
    if (murekkep > 0.85 * iz) return { kutu, karali: 0 }; // altında ne harf ne kurşun var (elle yazılmış "Boş")
    const esik = iz - 0.45 * (iz - murekkep);
    const degen = parca.filter((n) => {
      const x = n % G; const y = (n - x) / G;
      for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        const s = x + b; const t = y + c;
        if (s >= 0 && t >= 0 && s < G && t < Y && parlak[t * G + s] < esik) return true;
      }
      return false;
    }).length;
    return { kutu, karali: degen / parca.length };
  });
}

// Kurşun daire: içi boş kalan kapalı halka. Eleme çizgisi, harf ve fosforlu iz değildir.
const HALKA_EN_AZ = 34; const HALKA_EN_COK = 170;
const HALKA_ICI = 0.1; // gerçek dairelerde en az 0,12, dairesiz yerde en çok 0,08 ölçüldü
// [parlaklık sınırı, renklilik sınırı, açıklık kapatma]. Tek ayar hepsine yetmiyor: soluk halka ilkinde,
// yanındaki çizgiye değen ya da sarı ışıkta çekilen ikincisinde, ucu açık kalan üçüncüsünde,
// renkli şekle değen dördüncüsünde yakalanır
const HALKA_ESIKLERI = [[0.9, 55, 1], [0.8, 70, 2], [0.85, 55, 4], [0.85, 40, 3]];
function halkalar({ parlak, renk }, Y) {
  const R = 20;
  const top = new Float64Array((G + 1) * (Y + 1));
  for (let y = 0; y < Y; y++) for (let x = 0, s = 0; x < G; x++) {
    s += parlak[y * G + x];
    top[(y + 1) * (G + 1) + x + 1] = top[y * (G + 1) + x + 1] + s;
  }
  const oran = new Float32Array(G * Y).fill(1); // çevresine göre parlaklık
  for (let y = 0; y < Y; y++) for (let x = 0; x < G; x++) {
    const a = Math.max(0, x - R); const b = Math.min(G, x + R + 1); const c = Math.max(0, y - R); const d = Math.min(Y, y + R + 1);
    const t = top[d * (G + 1) + b] - top[c * (G + 1) + b] - top[d * (G + 1) + a] + top[c * (G + 1) + a];
    oran[y * G + x] = parlak[y * G + x] * (b - a) * (d - c) / t;
  }
  return HALKA_ESIKLERI.flatMap(([esik, enCok, K]) => kapaliOlanlar(oran.map((o, n) => (o < esik && renk[n] < enCok ? 1 : 0)), Y, K));
}

// Çevrili boşluklardan daire boyunda ve yuvarlağa yakın olanlar (elips kutusunun 0,79'unu doldurur, dikdörtgen hepsini)
function bosluklar(duvar, w, b) {
  const cikti = [];
  for (let bas = 0; bas < duvar.length; bas++) {
    if (duvar[bas]) continue;
    const alan = [bas]; duvar[bas] = 3;
    const k = [w, b, 0, 0];
    for (let n = 0; n < alan.length; n++) {
      const q = alan[n]; const x = q % w; const y = (q - x) / w;
      k[0] = Math.min(k[0], x); k[1] = Math.min(k[1], y); k[2] = Math.max(k[2], x); k[3] = Math.max(k[3], y);
      for (const t of [q - 1, q + 1, q - w, q + w]) if (duvar[t] === 0) { duvar[t] = 3; alan.push(t); }
    }
    const g = k[2] - k[0] + 1; const h = k[3] - k[1] + 1; const doluluk = alan.length / (g * h);
    if (Math.min(g, h) >= HALKA_EN_AZ - 6 && Math.max(g, h) <= HALKA_EN_COK && doluluk > 0.6 && doluluk < 0.88) cikti.push(k);
  }
  return cikti;
}

function kapaliOlanlar(koyu, Y, K) {
  return parcalar(koyu, Y, 1).flatMap(({ parca, kutu }) => {
    const [x1, y1, x2, y2] = kutu;
    const g = x2 - x1; const h = y2 - y1;
    if (Math.min(g, h) < HALKA_EN_AZ) return [];
    // Dışarıdan ulaşılamayan alan; halkanın küçük açıklıkları kalınlaştırılarak kapatılır
    const w = g + 2 * K + 3; const b = h + 2 * K + 3;
    const duvar = new Uint8Array(w * b);
    for (const n of parca) {
      const x = n % G - x1 + K + 1; const y = Math.floor(n / G) - y1 + K + 1;
      for (let i = -K; i <= K; i++) for (let j = -K; j <= K; j++) duvar[(y + j) * w + x + i] = 1;
    }
    const disari = [0]; duvar[0] = 2;
    for (let n = 0; n < disari.length; n++) {
      const q = disari[n]; const x = q % w;
      for (const t of [x > 0 ? q - 1 : -1, x < w - 1 ? q + 1 : -1, q - w, q + w]) {
        if (t >= 0 && t < w * b && !duvar[t]) { duvar[t] = 2; disari.push(t); }
      }
    }
    if (Math.max(g, h) <= HALKA_EN_COK) return duvar.reduce((t, x) => t + (x === 0), 0) >= HALKA_ICI * g * h ? [kutu] : [];
    // Çerçeveye ya da sayfa çizgisine değen daire onunla tek parça olur: parçanın içindeki yuvarlak boşluk aranır
    return bosluklar(duvar, w, b).map(([a, c, d, e]) => [a + x1 - K - 1, c + y1 - K - 1, d + x1 - K - 1, e + y1 - K - 1]);
  });
}

const orta = ([x1, y1, x2, y2]) => [(x1 + x2) / 2, (y1 + y2) / 2];
// Şıklar aynı satırda, yan yana iki üç satırda ya da alt alta durur; şekildeki ve işlemdeki yuvarlaklar bu yerlerin dışında kalır
export function cevapDairesiMi(halka, mor) {
  const [hx, hy] = orta(halka); const [mx, my] = orta(mor);
  return Math.abs(hy - my) <= 0.15 * G || (Math.abs(hx - mx) <= 0.12 * G && Math.abs(hy - my) <= 0.6 * G);
}
// Mor izin kendisi (elle yazılmış "B" gibi) halka sanılmasın
const kendisiMi = (halka, mor) => {
  const [hx, hy] = orta(halka); const [mx, my] = orta(mor);
  return Math.abs(hx - mx) < 0.35 * (mor[2] - mor[0]) && Math.abs(hy - my) < 0.35 * (mor[3] - mor[1]);
};

// Bir sorunun G genişliğindeki RGBA pikselleri → { mor: [kutu], karalanan, halkalar: [kutu] } (kutu: piksel).
// Soru kalemden değil baskıdan morsa mor: null.
export function isaretOku(veri, Y) {
  const olculen = beyazAyari(veri, Y);
  const izler = morlar(olculen, Y);
  return {
    mor: izler && izler.filter((x) => x.karali < KARALI).map((x) => x.kutu),
    karalanan: izler?.some((x) => x.karali >= KARALI) ?? false,
    halkalar: halkalar(olculen, Y).filter((h) => !izler?.some((x) => kendisiMi(h, x.kutu))),
  };
}

// Sayfadaki bütün sorular. kutular: [üst, sol, alt, sağ] (0–1000). Sonuç: her soru için { mor, daire, karalanan }.
// daire: mor varsa onun yanındaki şıkta, yoksa sorunun herhangi bir yerinde kapalı halka. Okunamazsa null.
const YAN_PAY = 20; // mor iz şık harfinin soluna taşar, soru kutusu orada bitebilir
export async function isaretleriOlc(sayfa, kutular) {
  let resim;
  try {
    resim = await resmiAc(sayfa);
    const okunan = [];
    for (const kutu of kutular) {
      const [ust, sol, alt, sag] = kirpAlani([kutu[0], kutu[1] - YAN_PAY, kutu[2], kutu[3] + YAN_PAY]);
      const g = (sag - sol) / 1000 * resim.width; const h = (alt - ust) / 1000 * resim.height;
      const canvas = document.createElement('canvas');
      canvas.width = G;
      canvas.height = Math.max(1, Math.round(h * G / g));
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(resim, sol / 1000 * resim.width, ust / 1000 * resim.height, g, h, 0, 0, G, canvas.height);
      const o = isaretOku(ctx.getImageData(0, 0, G, canvas.height).data, canvas.height);
      if (!o.mor) return null;
      const yer = (k) => { const [x, y] = orta(k); return [ust + y / canvas.height * (alt - ust), sol + x / G * (sag - sol)]; };
      okunan.push({ ...o, mor: o.mor.map((k) => ({ k, yer: yer(k) })) });
      await new Promise((r) => setTimeout(r)); // ekran donmasın
    }
    return paylastir(okunan, kutular).map((o) => ({
      mor: o.mor.length > 0,
      karalanan: o.karalanan,
      daire: o.mor.length ? o.halkalar.some((h) => o.mor.some((m) => cevapDairesiMi(h, m.k))) : o.halkalar.length > 0,
    }));
  } catch (e) {
    console.error(e);
    return null;
  } finally {
    resim?.close?.();
  }
}

// Kutular üst üste binince aynı iz iki soruda birden görünür. İz, ortası içinde kalan sorunundur; ikisinin de içindeyse
// şıklar altta olduğu için izin daha aşağısında kaldığı sorunundur.
export function paylastir(okunan, kutular) {
  const puan = ([y, x], [ust, sol, alt, sag]) => (y >= ust && y <= alt && x >= sol && x <= sag ? 1 + (y - ust) / (alt - ust) : 0);
  return okunan.map((o, i) => ({
    ...o,
    mor: o.mor.filter((m) => !okunan.some((d, j) => j !== i && d.mor.some((n) =>
      Math.abs(n.yer[0] - m.yer[0]) < 12 && Math.abs(n.yer[1] - m.yer[1]) < 12
      && (puan(n.yer, kutular[j]) > puan(m.yer, kutular[i]) || (puan(n.yer, kutular[j]) === puan(m.yer, kutular[i]) && j < i))))),
  }));
}
