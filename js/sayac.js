// Kendi küçük sunucumuza (kodu sunucu/ klasöründe) giden kullanan sayacı ve geri bildirim. Hesap ayrı: hesap.js, hatırlatma: hatirlatma.js.
// Kimlik, net ya da konu gitmez. Gönderilenler değişirse app.js gizlilikSayfasi de değişmeli.
export const SUNUCU = 'https://optik-kaydi.pages.dev';
const SAYAC = 'sayac'; // localStorage: { ay, olaylar } bu cihazdan daha önce sayılanlar

export async function yolla(yol, veri) {
  // timeout eski iPhone'larda (iOS 15) yok, orada süre sınırı olmadan gider.
  // Gövde düz metin gider; JSON başlığı eklenirse tarayıcı her istekten önce bir de izin isteği atar
  const yanit = await fetch(SUNUCU + yol, { method: 'POST', body: JSON.stringify(veri), credentials: 'omit', signal: AbortSignal.timeout?.(15000) });
  if (!yanit.ok) throw new Error(`Sunucu: ${yanit.status}`);
}

export const mesajGonder = (yazi, surum) => yolla('/mesaj', { yazi, surum });

let sira = Promise.resolve(); // açılış ve kayıt üst üste gelirse aynı şey iki kez sayılmasın

// Her cihaz için bir kez: ilk açılış, ilk deneme, üçüncü deneme; bir de ayda bir "bu ay açıldı".
// Gönderilemezse işaretlenmez, sonraki açılışta yeniden denenir; kullanıcıya hiçbir şey gösterilmez.
export function say(gun, denemeSayisi) {
  sira = sira.then(async () => {
    let onceki = null;
    try { onceki = JSON.parse(localStorage.getItem(SAYAC)); } catch { /* bozuksa hiç sayılmamış say */ }
    const ay = gun.slice(0, 7);
    const sayilan = Array.isArray(onceki?.olaylar) ? onceki.olaylar : [];
    const yeni = ['acilis', denemeSayisi >= 1 && 'deneme1', denemeSayisi >= 3 && 'deneme3'].filter((o) => o && !sayilan.includes(o));
    const gidecek = onceki?.ay === ay ? yeni : [...yeni, 'ay'];
    if (!gidecek.length) return;
    await yolla('/say', { olaylar: gidecek });
    localStorage.setItem(SAYAC, JSON.stringify({ ay, olaylar: [...sayilan, ...yeni] }));
  }).catch(() => {});
  return sira;
}
