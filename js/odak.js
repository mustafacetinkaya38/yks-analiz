// Odak sayacı: derse göre çalışma süresi. Süre başlama anından hesaplanır, uygulama kapansa da sayaç sürer.
// 'odak' ayarı: [{ id, ders, basla: ms, sn }]. Süren sayaç ('odakSuren': { ders, basla }) yalnızca bu cihazdadır, yedeğe ve hesaba girmez.

import { yerelGun } from './program.js';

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

// Yedekten ya da hesaptan gelen kayıt
export const odakGecerliMi = (l) => Array.isArray(l) && l.every((k) => k && typeof k.id === 'string' && typeof k.ders === 'string'
  && Number.isInteger(k.basla) && k.basla > 0 && k.basla < 8e15 && Number.isInteger(k.sn) && k.sn > 0 && k.sn <= 7 * 86400);
