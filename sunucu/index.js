// Optik Kaydı'nın küçük sunucusu (Cloudflare Worker + D1): kaç kişinin kullandığını sayar, geri bildirim yazılarını alır.
// Kimin gönderdiği yazılmaz. IP adresi yalnızca art arda istek sınırı için o an kullanılır, saklanmaz.
// Uygulamanın gönderdikleri değişirse js/app.js gizlilikSayfasi de değişmeli.
const SITE = 'https://mustafacetinkaya38.github.io';
const OLAYLAR = ['acilis', 'ay', 'deneme1', 'deneme3'];
const YAZI_SINIRI = 800; // uygulamadaki kutuyla aynı
const GUNLUK_MESAJ = 300; // biri kutuyu doldurmaya kalkarsa veritabanı şişmesin

const bugun = () => new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10); // Türkiye günü

export default {
  async fetch(istek, env) {
    const yol = new URL(istek.url).pathname;
    const panelMi = istek.method === 'GET' && yol === '/';
    const cevap = (status) => new Response(null, { status, headers: { 'Access-Control-Allow-Origin': SITE } });
    if (!panelMi && (istek.method !== 'POST' || istek.headers.get('Origin') !== SITE)) return cevap(403);
    const { success } = await env.SINIR.limit({ key: istek.headers.get('CF-Connecting-IP') ?? '' });
    if (!success) return cevap(429);
    if (panelMi) return panel(istek, env);

    if (Number(istek.headers.get('Content-Length')) > 8000) return cevap(413);
    let veri;
    try { veri = JSON.parse(await istek.text()); } catch { return cevap(400); }
    if (yol === '/say') return cevap(await say(veri, env));
    if (yol === '/mesaj') return cevap(await mesaj(veri, env));
    return cevap(404);
  },
};

async function say(veri, env) {
  const gelen = Array.isArray(veri?.olaylar) ? OLAYLAR.filter((o) => veri.olaylar.includes(o)) : [];
  if (!gelen.length) return 400;
  // Tavan: biri sayıları şişirmeye kalkarsa günlük ücretsiz yazma hakkı bitip geri bildirimler durmasın
  const ekle = env.DB.prepare('INSERT INTO sayac (gun, olay, adet) VALUES (?, ?, 1) ON CONFLICT DO UPDATE SET adet = adet + 1 WHERE adet < 5000');
  await env.DB.batch(gelen.map((o) => ekle.bind(bugun(), o)));
  return 204;
}

async function mesaj(veri, env) {
  const yazi = typeof veri?.yazi === 'string' ? veri.yazi.trim() : '';
  const surum = /^\d+\.\d+$/.test(veri?.surum) ? String(veri.surum).slice(0, 10) : '';
  if (!yazi || yazi.length > YAZI_SINIRI) return 400;
  const { meta } = await env.DB.prepare('INSERT INTO mesaj (gun, surum, yazi) SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM mesaj WHERE gun = ?1) < ?4')
    .bind(bugun(), surum, yazi, GUNLUK_MESAJ).run();
  return meta.changes ? 204 : 429;
}

// ---- Yalnızca bizim gördüğümüz sayfa: sayılar ve gelen yazılar ----

const ozet = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));

async function girisVar(istek, env) {
  if (!env.PAROLA) return false;
  let gelen = '';
  try { gelen = new TextDecoder().decode(Uint8Array.from(atob((istek.headers.get('Authorization') ?? '').replace(/^Basic /, '')), (c) => c.charCodeAt(0))); } catch { /* bozuk başlık */ }
  const [a, b] = await Promise.all([ozet(gelen.slice(gelen.indexOf(':') + 1)), ozet(env.PAROLA)]);
  return crypto.subtle.timingSafeEqual(a, b);
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

async function panel(istek, env) {
  const basliklar = {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
    'X-Robots-Tag': 'noindex',
  };
  if (!(await girisVar(istek, env))) return new Response('Parola gerekli', { status: 401, headers: { ...basliklar, 'WWW-Authenticate': 'Basic realm="Optik Kaydi", charset="UTF-8"' } });

  const adetler = OLAYLAR.map((o) => `SUM(CASE WHEN olay = '${o}' THEN adet ELSE 0 END) AS ${o}`).join(', ');
  const [toplam, aylar, gunler, mesajlar] = (await env.DB.batch([
    env.DB.prepare(`SELECT 'Toplam' AS ad, ${adetler} FROM sayac`),
    env.DB.prepare(`SELECT substr(gun, 1, 7) AS ad, ${adetler} FROM sayac GROUP BY ad ORDER BY ad DESC LIMIT 24`),
    env.DB.prepare(`SELECT gun AS ad, ${adetler} FROM sayac GROUP BY gun ORDER BY gun DESC LIMIT 14`),
    env.DB.prepare('SELECT gun, surum, yazi FROM mesaj ORDER BY id DESC LIMIT 200'),
  ])).map((r) => r.results);

  // "Bu ay açan" yalnızca ay satırında anlamlı: toplamda aynı cihaz her ay yeniden sayılır
  const tablo = (satirlar, ayli) => `<table><tr><th></th><th>Yeni</th>${ayli ? '<th>O ay açan</th>' : ''}<th>1. deneme</th><th>3. deneme</th></tr>${satirlar.map((s) =>
    `<tr><th>${esc(s.ad)}</th>${['acilis', ...(ayli ? ['ay'] : []), 'deneme1', 'deneme3'].map((o) => `<td>${s[o] ?? 0}</td>`).join('')}</tr>`).join('')}</table>`;
  return new Response(`<!DOCTYPE html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Optik Kaydı sayılar</title>
<style>:root{color-scheme:light dark}body{font:16px/1.5 system-ui;max-width:640px;margin:0 auto;padding:16px}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}
th,td{padding:6px 4px;border-bottom:1px solid #8884;text-align:right}th:first-child{text-align:left}li{margin-bottom:14px;white-space:pre-wrap;overflow-wrap:anywhere}ul{padding:0;list-style:none}small{opacity:.65}</style>
<h1>Optik Kaydı</h1>${tablo(toplam, false)}
<p><small>Sayılan şey kişi değil, tarayıcı. Aynı kişi hem Safari'de hem ana ekrandan açarsa iki sayılır.</small></p>
<h2>Aylar</h2>${tablo(aylar, true)}<h2>Son günler</h2>${tablo(gunler, false)}
<h2>Yazılanlar</h2>${mesajlar.length ? `<ul>${mesajlar.map((m) => `<li><small>${esc(m.gun)}${m.surum ? ` · v${esc(m.surum)}` : ''}</small>\n${esc(m.yazi)}</li>`).join('')}</ul>` : '<p>Henüz yazan yok.</p>'}</html>`, { headers: basliklar });
}
