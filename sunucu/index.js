// Optik Kaydı'nın küçük sunucusu (Cloudflare Worker + D1): kaç kişinin kullandığını sayar, geri bildirim yazılarını alır,
// giriş yapanların kaydını saklar, hatırlatma açanlara bildirim yollar. Sayaç ve yazılarda kimin gönderdiği yazılmaz. IP adresi yalnızca art arda istek sınırı için o an kullanılır, saklanmaz.
// Uygulamanın gönderdikleri değişirse js/app.js gizlilikSayfasi de değişmeli.
const SITE = 'https://mustafacetinkaya38.github.io';
const OLAYLAR = ['acilis', 'ay', 'deneme1', 'deneme3'];
const YAZI_SINIRI = 800; // uygulamadaki kutuyla aynı
const GUNLUK_MESAJ = 300; // biri kutuyu doldurmaya kalkarsa veritabanı şişmesin

// Hesap: kayıt düz metin olarak saklanır, içi burada okunmaz. D1'de bir satır en çok 2 MB olabilir.
const KAYIT_SINIRI = 1900000;
const FOTO_SINIRI = 1000000;
// Fotoğraf ortalama 87 KB (2026-12-23'te ölçüldü): 40 fotoğrafla yaklaşık 120 dolu hesap sığar
const KOTA = 40; // bir hesabın sunucudaki fotoğraf hakkı; hangilerinin kalacağını uygulama seçer (hesap.js saklanacaklar)
const KOTA_PAYI = 50; // uygulama önce yenileri koyar, sonra eskileri siler; arada kota biraz aşılır
const DOLU = 430e6; // ücretsiz veritabanı 500 MB; fotoğraf bundan sonra alınmaz ki kayıtlar yazılabilsin

const bugun = (ek = 0) => new Date(Date.now() + 3 * 3600e3 + ek * 864e5).toISOString().slice(0, 10); // Türkiye günü

export default {
  async fetch(istek, env) {
    const yol = new URL(istek.url).pathname;
    const panelMi = istek.method === 'GET' && yol === '/';
    const cevap = (status, govde = null, ek = {}) => new Response(govde, { status, headers: { 'Access-Control-Allow-Origin': SITE, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...ek } });
    if (!panelMi && istek.headers.get('Origin') !== SITE) return cevap(403);
    if (istek.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': SITE, 'Access-Control-Allow-Headers': 'Authorization',
        'Access-Control-Allow-Methods': 'GET, POST, DELETE', 'Access-Control-Max-Age': '7200' } });
    }
    const hesapIsi = HESAP_ISLERI[`${istek.method} ${yol}`];
    if (!panelMi && !hesapIsi && istek.method !== 'POST') return cevap(403);
    const { success } = await (hesapIsi || yol === '/giris' ? env.HESAP_SINIR : env.SINIR).limit({ key: istek.headers.get('CF-Connecting-IP') ?? '' });
    if (!success) return cevap(429);
    if (panelMi) return panel(istek, env);
    if (hesapIsi) {
      const oturum = await oturumBul(istek, env);
      return oturum ? cevap(...(await hesapIsi(istek, env, oturum))) : cevap(401);
    }

    if (Number(istek.headers.get('Content-Length')) > 8000) return cevap(413);
    let veri;
    try { veri = JSON.parse(await istek.text()); } catch { return cevap(400); }
    if (yol === '/say') return cevap(await say(veri, env));
    if (yol === '/mesaj') return cevap(await mesaj(veri, env));
    if (yol === '/giris') return cevap(...(await giris(veri, env)));
    if (yol === '/hatirlat') return cevap(await hatirlat(veri, env));
    if (yol === '/hatirlat-sil') return cevap(await hatirlatSil(veri, env));
    if (yol === '/hatirlat-dene') return cevap(await hatirlatDene(veri, env));
    return cevap(404);
  },
  scheduled: (olay, env) => hatirlatmalariYolla(env),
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

// ---- Hatırlatma: telefonun bildirim adresi, saat ve sıradaki gün. Bildirimin içi boş gider, yazısını telefon kendisi koyar (sw.js) ----

const BILDIRIM_ADRESLERI = /^(fcm\.googleapis\.com|jmt17\.google\.com|updates\.push\.services\.mozilla\.com|([\w-]+\.)+push\.apple\.com|([\w-]+\.)+notify\.windows\.com)$/;
const HATIRLATMA_ARASI = 3; // uygulama açılmadıysa kaç gün sonra yeniden
const EN_COK_HATIRLATMA = 3; // üst üste bu kadar bildirimden sonra uygulama açılmadıysa kayıt silinir
const GUNLUK_HATIRLATMA = 8000; // bir günde en çok bu kadar yazma: biri tabloyu doldurup ücretsiz yazma hakkını bitirmesin
const GUNLUK_DENEME = 500; // Ayarlar'daki "Deneme bildirimi gönder"
const TEK_SEFERDE = 40; // ücretsiz planda bir çalışmada en çok 50 dış istek; beş dakikada bir çalışır

// Yalnızca tarayıcıların bildirim sunucularına istek atılır; başka adres yazdırılamaz
function bildirimAdresi(adres, env) {
  if (typeof adres !== 'string' || adres.length > 1500) return null;
  let u;
  try { u = new URL(adres); } catch { return null; }
  return (u.protocol === 'https:' && !u.port && BILDIRIM_ADRESLERI.test(u.hostname)) || (env.BILDIRIM_DENE && u.origin === env.BILDIRIM_DENE) ? u : null;
}

async function hatirlat(veri, env) {
  const { adres, gun, saat } = veri ?? {};
  if (!bildirimAdresi(adres, env) || !/^20\d\d-\d\d-\d\d$/.test(gun) || !Number.isInteger(saat) || saat < 8 || saat > 22) return 400;
  // -1: Türkiye'nin batısındaki telefonda gün daha dönmemiş olabilir
  if (gun < bugun(-1) || gun > new Date(Date.now() + 400 * 864e5).toISOString().slice(0, 10)) return 400;
  const { meta } = await env.DB.prepare("INSERT INTO sayac (gun, olay, adet) VALUES (?, 'hatirlat', 1) ON CONFLICT DO UPDATE SET adet = adet + 1 WHERE adet < ?").bind(bugun(), GUNLUK_HATIRLATMA).run();
  if (!meta.changes) return 429;
  await env.DB.prepare('INSERT INTO hatirlat (adres, gun, saat) VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET gun = excluded.gun, saat = excluded.saat, kac = 0').bind(adres, gun, saat).run();
  return 204;
}

async function hatirlatSil(veri, env) {
  if (typeof veri?.adres !== 'string') return 400;
  await env.DB.prepare('DELETE FROM hatirlat WHERE adres = ?').bind(veri.adres).run();
  return 204;
}

const sayacArttir = (env, olay, adet = 1) => env.DB.prepare('INSERT INTO sayac (gun, olay, adet) VALUES (?1, ?2, ?3) ON CONFLICT DO UPDATE SET adet = adet + ?3').bind(bugun(), olay, adet);

// Deneme bildirimi hemen gider; adres saklanmaz. Bildirim sunucusu almazsa 502: uygulama kullanıcıya söyler
async function hatirlatDene(veri, env) {
  const u = bildirimAdresi(veri?.adres, env);
  if (!u) return 400;
  const { meta } = await env.DB.prepare("INSERT INTO sayac (gun, olay, adet) VALUES (?, 'hatirlat-dene', 1) ON CONFLICT DO UPDATE SET adet = adet + 1 WHERE adet < ?").bind(bugun(), GUNLUK_DENEME).run();
  if (!meta.changes) return 429;
  const { jwk, anahtar } = await imzaAnahtari(env);
  const yanit = await bildir(veri.adres, await bildirimImzasi(u.origin, jwk, anahtar), 60);
  return yanit?.ok ? 204 : 502;
}

async function imzaAnahtari(env) {
  const jwk = JSON.parse(env.HATIRLATMA_ANAHTAR);
  return { jwk, anahtar: await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']) };
}

// Urgency high: "normal" bildirimi Android, ekranı kapalı duran telefonda saatlerce bekletebiliyor; TTL (sn) dolunca da hiç gelmiyor
async function bildir(adres, imza, ttl) {
  const yanit = await fetch(adres, { method: 'POST', redirect: 'manual', headers: { Authorization: imza, TTL: String(ttl), Urgency: 'high' } }).catch(() => null);
  await yanit?.body?.cancel();
  return yanit;
}

const b64url = (x) => btoa(typeof x === 'string' ? x : String.fromCharCode(...new Uint8Array(x))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

// Bildirim sunucusuna kim olduğumuzu gösteren imza (VAPID)
async function bildirimImzasi(origin, jwk, anahtar) {
  const govde = `${b64url('{"typ":"JWT","alg":"ES256"}')}.${b64url(JSON.stringify({ aud: origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: `${SITE}/yks-analiz/` }))}`;
  const imza = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, anahtar, new TextEncoder().encode(govde));
  const coz = (s) => atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return `vapid t=${govde}.${b64url(imza)}, k=${b64url(`\x04${coz(jwk.x)}${coz(jwk.y)}`)}`;
}

async function hatirlatmalariYolla(env) {
  const simdi = new Date(Date.now() + 3 * 3600e3); // Türkiye saati
  const { results } = await env.DB.prepare('SELECT adres, gun, kac FROM hatirlat WHERE gun <= ? AND saat <= ? ORDER BY gun LIMIT ?').bind(bugun(), simdi.getUTCHours(), TEK_SEFERDE).all();
  if (!results.length) return;
  const { jwk, anahtar } = await imzaAnahtari(env);
  // Önce sıradaki güne geçilir, sonra gönderilir: iş yarıda kesilirse aynı bildirim art arda gitmesin
  const gunSonra = (n) => new Date(simdi.getTime() + n * 864e5).toISOString().slice(0, 10);
  const sil = env.DB.prepare('DELETE FROM hatirlat WHERE adres = ?');
  const ertele = env.DB.prepare('UPDATE hatirlat SET gun = ?, kac = kac + 1 WHERE adres = ?');
  await env.DB.batch(results.map((x) => ertele.bind(gunSonra(HATIRLATMA_ARASI), x.adres)));
  const imzalar = new Map();
  const yarin = env.DB.prepare('UPDATE hatirlat SET gun = ?, kac = MAX(0, kac - 1) WHERE adres = ?');
  let giden = 0;
  const sonra = (await Promise.all(results.map(async ({ adres, kac }) => {
    const { origin } = new URL(adres);
    if (!imzalar.has(origin)) imzalar.set(origin, bildirimImzasi(origin, jwk, anahtar));
    const yanit = await bildir(adres, await imzalar.get(origin), 14400);
    if (yanit?.ok) giden++;
    // 404, 410: izin kaldırılmış ya da uygulama silinmiş
    if ([404, 410].includes(yanit?.status)) return sil.bind(adres);
    if (!yanit || yanit.status === 429 || yanit.status >= 500) return yarin.bind(gunSonra(1), adres); // geçici arıza: gitmeyen bildirim sayılmaz
    return kac + 1 >= EN_COK_HATIRLATMA ? sil.bind(adres) : null;
  }))).filter(Boolean);
  // Panelde görünsün: bildirim sunucusunun geri çevirdikleri sessizce kaybolmasın
  const sayilar = [['bildirim-gitti', giden], ['bildirim-gitmedi', results.length - giden]].filter(([, n]) => n).map(([olay, n]) => sayacArttir(env, olay, n));
  await env.DB.batch([...sonra, ...sayilar]);
}

// ---- Hesap: Google ile giriş, kaydın kopyası ve Tekrar'da işi bitmemiş soruların fotoğrafları ----

const onalti = (dizi) => [...dizi].map((x) => x.toString(16).padStart(2, '0')).join('');

async function oturumBul(istek, env) {
  const anahtar = /^Bearer ([0-9a-f]{64})$/.exec(istek.headers.get('Authorization') ?? '')?.[1];
  return anahtar ? env.DB.prepare('SELECT o.hesap, o.ozet, COALESCE(k.foto, ?2) AS kota FROM oturum o LEFT JOIN kota k ON k.hesap = o.hesap WHERE o.ozet = ?1')
    .bind(onalti(await ozet(anahtar)), Number(env.KOTA ?? KOTA)).first() : null;
}

// Uygulama Google'dan dönen kodu yollar; kod burada, gizli anahtarla kimliğe çevrilir. Google'dan yalnızca hesap numarası (sub) alınır.
async function giris(veri, env) {
  if (!env.GOOGLE_KIMLIK || !env.GOOGLE_SIR) return [503];
  if (![veri?.kod, veri?.dogrula].every((x) => typeof x === 'string' && x && x.length < 2000)) return [400];
  const yanit = await fetch(env.GOOGLE_ADRES ?? 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'authorization_code', code: veri.kod, code_verifier: veri.dogrula,
      client_id: env.GOOGLE_KIMLIK, client_secret: env.GOOGLE_SIR, redirect_uri: SITE + '/yks-analiz/' }),
  });
  if (!yanit.ok) return [yanit.status < 500 ? 400 : 502];
  // Kimlik doğrudan Google'dan, şifreli bağlantıyla geldi; imzasına ayrıca bakmak gerekmez
  let k;
  try { k = JSON.parse(atob((await yanit.json()).id_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch { return [502]; }
  if (!/^(https:\/\/)?accounts\.google\.com$/.test(k.iss) || k.aud !== env.GOOGLE_KIMLIK || !(k.exp * 1000 > Date.now()) || typeof k.sub !== 'string' || !k.sub) return [400];

  await env.DB.prepare('INSERT INTO hesap (google, gun) VALUES (?, ?) ON CONFLICT DO NOTHING').bind(k.sub, bugun()).run();
  const { id } = await env.DB.prepare('SELECT id FROM hesap WHERE google = ?').bind(k.sub).first();
  const oturum = onalti(crypto.getRandomValues(new Uint8Array(32)));
  await env.DB.batch([
    env.DB.prepare('INSERT INTO oturum (ozet, hesap, zaman) VALUES (?, ?, ?)').bind(onalti(await ozet(oturum)), id, Date.now()),
    // En çok 10 cihaz; en eski giriş düşer
    env.DB.prepare('DELETE FROM oturum WHERE hesap = ?1 AND ozet NOT IN (SELECT ozet FROM oturum WHERE hesap = ?1 ORDER BY zaman DESC LIMIT 10)').bind(id),
  ]);
  return [200, JSON.stringify({ oturum, kim: id })];
}

const sorgu = (istek, ad) => new URL(istek.url).searchParams.get(ad) ?? '';
const surumOku = (istek) => (/^\d{1,9}$/.test(sorgu(istek, 'surum')) ? Number(sorgu(istek, 'surum')) : null);
const fotoIdOku = (istek) => (/^[\w-]{1,64}$/.test(sorgu(istek, 'id')) ? sorgu(istek, 'id') : null);

async function govdeOku(istek, sinir) {
  if (Number(istek.headers.get('Content-Length')) > sinir) return null;
  const metin = await istek.text();
  return metin.length <= sinir && new TextEncoder().encode(metin).length <= sinir ? metin : null;
}

// Yavaş bir yükleme sürerken hesap silinirse arkada sahipsiz kayıt kalmasın
const HESAP_DURUYOR = 'WHERE EXISTS (SELECT 1 FROM hesap WHERE id = ?1)';

const HESAP_ISLERI = {
  // Cihaz elindeki sürümü söyler; aynıysa boş cevap (204)
  'GET /kayit': async (istek, env, { hesap, kota }) => {
    const surum = surumOku(istek);
    if (surum === null) return [400];
    const k = await env.DB.prepare('SELECT surum, CASE WHEN surum = ?2 THEN NULL ELSE veri END AS veri FROM kayit WHERE hesap = ?1').bind(hesap, surum).first();
    const ek = { 'X-Kota': String(kota), 'Access-Control-Expose-Headers': 'X-Kota' };
    return (k?.surum ?? 0) === surum ? [204, null, ek] : [200, `{"surum":${k?.surum ?? 0},"veri":${k?.veri ?? null}}`, ek];
  },
  // Yalnızca son sürümü bilen yazar; arada başka cihaz yazdıysa 409, uygulama önce onu alıp birleştirir
  'POST /kayit': async (istek, env, { hesap }) => {
    const surum = surumOku(istek);
    if (surum === null) return [400];
    const veri = await govdeOku(istek, KAYIT_SINIRI);
    if (veri === null) return [413];
    if (!veri.startsWith('{')) return [400];
    const { meta } = await (surum
      ? env.DB.prepare('UPDATE kayit SET veri = ?2, surum = surum + 1 WHERE hesap = ?1 AND surum = ?3').bind(hesap, veri, surum)
      : env.DB.prepare(`INSERT INTO kayit (hesap, veri, surum) SELECT ?1, ?2, 1 ${HESAP_DURUYOR} ON CONFLICT DO NOTHING`).bind(hesap, veri)).run();
    return meta.changes ? [200, JSON.stringify({ surum: surum + 1 })] : [409];
  },
  'GET /foto': async (istek, env, { hesap }) => {
    const f = await env.DB.prepare('SELECT veri FROM foto WHERE hesap = ? AND id = ?').bind(hesap, fotoIdOku(istek)).first();
    return f ? [200, f.veri] : [404];
  },
  'POST /foto': async (istek, env, { hesap, kota }) => {
    const id = fotoIdOku(istek);
    const veri = await govdeOku(istek, FOTO_SINIRI);
    if (veri === null) return [413];
    if (!id || !/^data:image\/[\w.+-]+;base64,/.test(veri.slice(0, 60))) return [400];
    const { results, meta } = await env.DB.prepare('SELECT COUNT(*) AS n FROM foto WHERE hesap = ?').bind(hesap).run();
    if (results[0].n >= kota + KOTA_PAYI || meta.size_after > DOLU) return [507];
    await env.DB.prepare(`INSERT INTO foto (hesap, id, veri) SELECT ?1, ?2, ?3 ${HESAP_DURUYOR} ON CONFLICT DO UPDATE SET veri = excluded.veri`).bind(hesap, id, veri).run();
    return [204];
  },
  'DELETE /foto': async (istek, env, { hesap }) => {
    await env.DB.prepare('DELETE FROM foto WHERE hesap = ? AND id = ?').bind(hesap, fotoIdOku(istek)).run();
    return [204];
  },
  'POST /cikis': async (istek, env, { ozet: o }) => {
    await env.DB.prepare('DELETE FROM oturum WHERE ozet = ?').bind(o).run();
    return [204];
  },
  'POST /hesap-sil': async (istek, env, { hesap }) => {
    await env.DB.batch([...['foto', 'kayit', 'kota', 'oturum'].map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE hesap = ?`).bind(hesap)),
      env.DB.prepare('DELETE FROM hesap WHERE id = ?').bind(hesap)]);
    return [204];
  },
};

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
  const [toplam, aylar, gunler, mesajlar, [hatirlatma], [bildirim]] = (await env.DB.batch([
    env.DB.prepare(`SELECT 'Toplam' AS ad, ${adetler} FROM sayac`),
    env.DB.prepare(`SELECT substr(gun, 1, 7) AS ad, ${adetler} FROM sayac GROUP BY ad ORDER BY ad DESC LIMIT 24`),
    env.DB.prepare(`SELECT gun AS ad, ${adetler} FROM sayac GROUP BY gun ORDER BY gun DESC LIMIT 14`),
    env.DB.prepare('SELECT gun, surum, yazi FROM mesaj ORDER BY id DESC LIMIT 200'),
    env.DB.prepare('SELECT COUNT(*) AS n FROM hatirlat'),
    env.DB.prepare("SELECT COALESCE(SUM(CASE WHEN olay = 'bildirim-gitti' THEN adet END), 0) AS gitti, COALESCE(SUM(CASE WHEN olay = 'bildirim-gitmedi' THEN adet END), 0) AS gitmedi FROM sayac WHERE gun >= ?").bind(bugun(-6)),
  ])).map((r) => r.results);

  // "Bu ay açan" yalnızca ay satırında anlamlı: toplamda aynı cihaz her ay yeniden sayılır
  const tablo = (satirlar, ayli) => `<table><tr><th></th><th>Yeni</th>${ayli ? '<th>O ay açan</th>' : ''}<th>1. deneme</th><th>3. deneme</th></tr>${satirlar.map((s) =>
    `<tr><th>${esc(s.ad)}</th>${['acilis', ...(ayli ? ['ay'] : []), 'deneme1', 'deneme3'].map((o) => `<td>${s[o] ?? 0}</td>`).join('')}</tr>`).join('')}</table>`;
  return new Response(`<!DOCTYPE html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Optik Kaydı sayılar</title>
<style>:root{color-scheme:light dark}body{font:16px/1.5 system-ui;max-width:640px;margin:0 auto;padding:16px}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}
th,td{padding:6px 4px;border-bottom:1px solid #8884;text-align:right}th:first-child{text-align:left}li{margin-bottom:14px;white-space:pre-wrap;overflow-wrap:anywhere}ul{padding:0;list-style:none}small{opacity:.65}</style>
<h1>Optik Kaydı</h1>${tablo(toplam, false)}
<p><small>Sayılan şey kişi değil, tarayıcı. Aynı kişi hem Safari'de hem ana ekrandan açarsa iki sayılır.</small></p>
<p>Sırada bekleyen hatırlatma: ${hatirlatma.n}. Son 7 günde giden: ${bildirim.gitti}, gitmeyen: ${bildirim.gitmedi}.</p>
<h2>Aylar</h2>${tablo(aylar, true)}<h2>Son günler</h2>${tablo(gunler, false)}
<h2>Yazılanlar</h2>${mesajlar.length ? `<ul>${mesajlar.map((m) => `<li><small>${esc(m.gun)}${m.surum ? ` · v${esc(m.surum)}` : ''}</small>\n${esc(m.yazi)}</li>`).join('')}</ul>` : '<p>Henüz yazan yok.</p>'}</html>`, { headers: basliklar });
}
