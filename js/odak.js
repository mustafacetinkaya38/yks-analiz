// Odak sayacı: derse göre çalışma süresi. Süre başlama anından hesaplanır, uygulama kapansa da sayaç sürer.
// 'odak' ayarı: [{ id, ders, basla: ms, sn }]. Süren sayaç ('odakSuren': { ders, basla }) yalnızca bu cihazdadır, yedeğe ve hesaba girmez.

import { calismaGunu as yerelGun } from './program.js'; // gece 00:30'daki çalışma önceki güne sayılır

export const EN_KISA_SN = 60;  // bundan kısası yanlışlıkla başlatılmıştır, kaydedilmez
export const UZUN_SN = 4 * 3600; // bundan uzunu unutulmuş olabilir: durdurunca kaç dakika çalıştığı sorulur

// ilk ve son gün arasında derslerin toplamı, çok çalışılandan aza: [{ ders, sn }]
export function odakToplami(kayitlar, ilk, son = ilk) {
  const dersler = new Map();
  for (const k of kayitlar) {
    const gun = yerelGun(k.basla);
    if (gun >= ilk && gun <= son) dersler.set(k.ders, (dersler.get(k.ders) ?? 0) + k.sn);
  }
  return [...dersler].map(([ders, sn]) => ({ ders, sn })).sort((a, b) => b.sn - a.sn || a.ders.localeCompare(b.ders, 'tr'));
}

// "1.05.09" yerine sayaç yazısı: 5:09, 1:05:09
export function sayacYazisi(sn) {
  const iki = (x) => String(x).padStart(2, '0');
  const [sa, dk] = [Math.floor(sn / 3600), Math.floor(sn / 60) % 60];
  return sa ? `${sa}:${iki(dk)}:${iki(sn % 60)}` : `${dk}:${iki(sn % 60)}`;
}

// ---- Branş denemesinin süresi ----
// 'isSureleri' ayarı: { işin kimliği: { biriken: sn, basla: ms ya da null (durdu) } }. Yalnızca bu cihazdadır;
// "Bitti"de forma dakika olarak yazılır, kalıcısı 'gorevler'deki sure'dir (dk).

// Koçun planında ayrı tür yok, adından tanınır: "1. branş denemesi (bitki sorularını atla)"
export const bransMi = (g) => g.tur === 'soru' && /branş deneme/i.test(g.ad);

export const gecenSn = (s, simdi = Date.now()) => (s ? s.biriken + (s.basla ? Math.max(0, Math.floor((simdi - s.basla) / 1000)) : 0) : 0);

export const sureDurdu = (l, id, simdi = Date.now()) => (l[id]?.basla ? { ...l, [id]: { biriken: gecenSn(l[id], simdi), basla: null } } : l);

// Aynı anda tek sayaç yürür: ötekiler durur. Biten işlerin kaydı (geri alınırsa diye duruyordu) burada silinir
export function sureBasladi(l, id, biten, simdi = Date.now()) {
  const kalan = Object.fromEntries(Object.keys(l).filter((x) => x === id || !biten[x]).map((x) => [x, x === id ? l[x] : sureDurdu(l, x, simdi)[x]]));
  return kalan[id]?.basla ? kalan : { ...kalan, [id]: { biriken: kalan[id]?.biriken ?? 0, basla: simdi } };
}

// Yedekten ya da hesaptan gelen kayıt
export const odakGecerliMi = (l) => Array.isArray(l) && l.every((k) => k && typeof k.id === 'string' && typeof k.ders === 'string'
  && Number.isInteger(k.basla) && k.basla > 0 && k.basla < 8e15 && Number.isInteger(k.sn) && k.sn > 0 && k.sn <= 7 * 86400);
