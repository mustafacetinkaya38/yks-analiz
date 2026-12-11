import { SINAVLAR, HATA_TURLERI, hataTuruAdi, netHesapla, sayiYaz, toplamlar } from './sinavlar.js';
import * as db from './db.js';
import { fotoKucult } from './foto.js';
import { dersler, dersBul, konununDersi } from './konular.js';
import { AiHatasi, VARSAYILAN_MODEL, ILGILI_SINIRI, ilgiliKonulariDuzelt, soruyuAnalizEt, modelleriGetir } from './ai.js';
import { denemeRaporu, gecmisRaporu, tekrarOnerisi, TEKRAR_ESIGI } from './rapor.js';

const ana = document.getElementById('ana');

// ---- Yardımcılar ----

// Kullanıcının yazdığı metni sayfaya güvenle koymak için
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
}

function bugun() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

function tarihYaz(iso) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('tr-TR', {
    day: 'numeric', month: 'long', year: 'numeric',
  });
}

function sinavAdi(tur) {
  return SINAVLAR[tur]?.ad ?? tur;
}

// ---- Üst çubuk ve alt menü ----

// Sayfa başlığını ve (varsa) geri düğmesini üst çubuğa yazar. sag: sağ köşedeki bağlantı.
function ustCubuk(baslik, geri = null, sag = null) {
  document.getElementById('ustBaslik').textContent = baslik;
  const geriDugme = document.getElementById('ustGeri');
  geriDugme.hidden = !geri;
  if (geri) geriDugme.href = geri;
  const sagYer = document.getElementById('ustSag');
  sagYer.innerHTML = sag ? `<a href="${esc(sag.href)}">${esc(sag.yazi)}</a>` : '';
  // Ana sekmelerde (geri düğmesi yokken) büyük, sola yaslı başlık
  document.querySelector('.ust').classList.toggle('buyuk', !geri && !sag);
  document.title = baslik === 'YKS Analiz' ? baslik : `${baslik} · YKS Analiz`;
}

const SEKMELER = { '': 'denemeler', yeni: 'denemeler', deneme: 'denemeler', duzenle: 'denemeler',
  soru: 'denemeler', rapor: 'denemeler', gecmis: 'gecmis', ayarlar: 'ayarlar' };

function sekmeSec(sayfa) {
  document.querySelectorAll('.alt-menu a').forEach((a) => {
    if (a.dataset.sekme === SEKMELER[sayfa]) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

// ---- Sayfa yönlendirme (#/..., #/yeni, #/deneme/ID ...) ----

async function yonlendir() {
  const [sayfa, id] = location.hash.replace(/^#\/?/, '').split('/');
  window.scrollTo(0, 0);
  urlleriBirak();
  sekmeSec(sayfa);
  ustCubuk('YKS Analiz');
  try {
    switch (sayfa) {
      case '':
        return await anaSayfa();
      case 'yeni':
        return denemeFormu();
      case 'deneme':
        return await denemeDetay(id);
      case 'duzenle':
        return await denemeDuzenle(id);
      case 'soru':
        return await soruSayfasi(id);
      case 'rapor':
        return await raporSayfasi(id);
      case 'gecmis':
        return await gecmisSayfasi(id);
      case 'ayarlar':
        return await ayarlarSayfasi();
      default:
        location.hash = '#/';
    }
  } catch (e) {
    console.error(e);
    ana.innerHTML = `<p class="hata">Bir şeyler ters gitti: ${esc(e.message)}</p>`;
  }
}

// ---- Ana sayfa: deneme listesi ----

async function anaSayfa() {
  const denemeler = (await db.hepsi('denemeler')).sort(
    (a, b) => b.tarih.localeCompare(a.tarih) || b.olusturma - a.olusturma
  );

  // Aynı türdeki bir önceki denemeye göre net değişimi (liste yeniden eskiye sıralı)
  const degisim = new Map();
  for (let i = 0; i < denemeler.length; i++) {
    const onceki = denemeler.slice(i + 1).find((x) => x.tur === denemeler[i].tur);
    if (onceki) degisim.set(denemeler[i].id, toplamlar(denemeler[i]).net - toplamlar(onceki).net);
  }

  const liste = denemeler.map((d) => {
    const t = toplamlar(d);
    const ozet = d.bolumler
      .map((b) => `<span>${esc(b.kisa ?? b.ad)} <b>${sayiYaz(netHesapla(b.d, b.y))}</b></span>`)
      .join('');
    return `
      <a class="kart deneme-kart" href="#/deneme/${esc(d.id)}">
        <div class="kart-ust">
          <span class="etiket tur-${esc(d.tur)}">${esc(sinavAdi(d.tur))}</span>
          <span class="soluk kucuk">${tarihYaz(d.tarih)}</span>
        </div>
        ${d.ad ? `<div class="kart-ad">${esc(d.ad)}</div>` : ''}
        <div class="kart-net"><strong>${sayiYaz(t.net)}</strong> net ${degisimYaz(degisim.get(d.id))}</div>
        ${d.bolumler.length > 1 ? `<div class="bolum-netleri">${ozet}</div>` : ''}
      </a>`;
  }).join('');

  ustCubuk('YKS Analiz');
  ana.innerHTML = `
    ${vitrin(denemeler, degisim)}
    ${denemeler.length ? `<h2 class="baslik">Denemelerin</h2>${liste}` : ''}
  `;
}

// Ana sayfanın üstü: son denemenin neti ve aynı türdeki son denemelerin gidişatı
const GRAFIK_SINIRI = 10;
function vitrin(denemeler, degisim) {
  const yeniDugme = `<a class="buton birincil genis" href="#/yeni">+ Yeni deneme</a>`;
  if (!denemeler.length) {
    return `<section class="vitrin">
      <p class="vitrin-ust">Hoş geldin.</p>
      <p>Bir deneme çözdükten sonra sonuçlarını gir, yanlış ve boş sorularının fotoğrafını ekle.
      Hangi konuların sana en çok net kaybettirdiğini burada göreceksin.</p>
      ${yeniDugme}
    </section>`;
  }
  const son = denemeler[0];
  const ayniTur = denemeler.filter((d) => d.tur === son.tur).slice(0, GRAFIK_SINIRI).reverse();
  const netler = ayniTur.map((d) => toplamlar(d).net);
  let grafik = '';
  if (netler.length >= 2) {
    const enAz = Math.min(...netler);
    const enCok = Math.max(...netler);
    const aralik = enCok - enAz || 1;
    const noktalar = netler.map((n, i) =>
      `${((i / (netler.length - 1)) * 100).toFixed(2)},${(36 - ((n - enAz) / aralik) * 32).toFixed(2)}`);
    grafik = `
      <svg class="cizgi-grafik" viewBox="0 0 100 40" preserveAspectRatio="none" role="img"
        aria-label="Son ${netler.length} ${esc(sinavAdi(son.tur))} denemesinin netleri: ${netler.map(sayiYaz).join(', ')}">
        <polygon class="alan-dolgu" points="0,40 ${noktalar.join(' ')} 100,40"/>
        <polyline points="${noktalar.join(' ')}"/>
      </svg>
      <p class="grafik-not">Son ${netler.length} ${esc(sinavAdi(son.tur))} denemesi · en düşük ${sayiYaz(enAz)}, en yüksek ${sayiYaz(enCok)}</p>`;
  }
  return `<section class="vitrin">
    <p class="vitrin-ust">Son deneme · ${esc(sinavAdi(son.tur))} · ${tarihYaz(son.tarih)}</p>
    <div class="vitrin-net"><strong>${sayiYaz(toplamlar(son).net)}</strong><span>net</span> ${degisimYaz(degisim.get(son.id))}</div>
    ${grafik}
    ${yeniDugme}
  </section>`;
}

// "↑ 2,5" / "↓ 1" / "= 0"; ok + yazı, yalnızca renge dayanmaz
function degisimYaz(fark) {
  if (fark === undefined) return '';
  if (Math.abs(fark) < 0.001) return `<span class="degisim ayni" title="Önceki denemeyle aynı">= öncekiyle aynı</span>`;
  const artis = fark > 0;
  return `<span class="degisim ${artis ? 'artis' : 'dusus'}" title="Aynı türdeki önceki denemeye göre">${artis ? '↑' : '↓'} ${sayiYaz(Math.abs(fark))}</span>`;
}

// ---- Deneme formu (yeni ve düzenleme) ----

function denemeFormu(mevcut) {
  let tur = mevcut?.tur ?? 'TYT';

  ustCubuk(mevcut ? 'Denemeyi düzenle' : 'Yeni deneme', mevcut ? `#/deneme/${mevcut.id}` : '#/');
  ana.innerHTML = `
    <form id="form" novalidate>
      <div class="segment" role="radiogroup" aria-label="Sınav türü">
        ${Object.entries(SINAVLAR).map(([k, s]) => `
          <button type="button" role="radio" data-tur="${k}">${s.ad}</button>`).join('')}
      </div>
      <label class="alan">Tarih
        <input type="date" name="tarih" value="${esc(mevcut?.tarih ?? bugun())}" required>
      </label>
      <label class="alan">Deneme adı <span class="soluk">(isteğe bağlı)</span>
        <input type="text" name="ad" maxlength="60" placeholder="Örn. 3D Türkiye Geneli 4"
          value="${esc(mevcut?.ad ?? '')}">
      </label>
      <p class="soluk kucuk">Doğru ve yanlış sayısını yaz; boş kendiliğinden hesaplanır.</p>
      <div id="bolumler"></div>
      <div class="toplam-net" id="toplam"></div>
      <p class="hata" id="formHata" hidden></p>
      <button class="buton birincil genis" type="submit">Kaydet</button>
    </form>
  `;

  const form = document.getElementById('form');
  const bolumlerKutu = document.getElementById('bolumler');

  function bolumleriCiz() {
    form.querySelectorAll('[data-tur]').forEach((b) =>
      b.setAttribute('aria-checked', String(b.dataset.tur === tur))
    );
    const eski = mevcut?.tur === tur ? mevcut.bolumler : null;
    bolumlerKutu.innerHTML = SINAVLAR[tur].bolumler.map((b, i) => `
      <div class="bolum" data-i="${i}">
        <div class="bolum-ust">
          <span class="bolum-ad">${b.ad} <span class="soluk">(${b.soru} soru)</span></span>
          <span class="bolum-net">Net <strong data-net>0</strong></span>
        </div>
        <div class="dyb">
          <label>D<input type="number" inputmode="numeric" min="0" max="${b.soru}"
            name="d${i}" placeholder="0" value="${eski?.[i]?.d || ''}"></label>
          <label>Y<input type="number" inputmode="numeric" min="0" max="${b.soru}"
            name="y${i}" placeholder="0" value="${eski?.[i]?.y || ''}"></label>
          <label>B<output data-bos>${b.soru}</output></label>
        </div>
        <p class="hata kucuk" data-hata hidden></p>
      </div>`).join('');
    hesapla();
  }

  function sayiOku(ad) {
    const v = form.elements[ad].value.trim();
    return v === '' ? 0 : Number(v);
  }

  // Her bölüm için boş ve net; hatalı bölümleri işaretler. Hata yoksa bölümleri döndürür.
  function hesapla() {
    let toplam = 0;
    let hataVar = false;
    const sonuc = SINAVLAR[tur].bolumler.map((b, i) => {
      const kutu = bolumlerKutu.querySelector(`[data-i="${i}"]`);
      const d = sayiOku(`d${i}`);
      const y = sayiOku(`y${i}`);
      let hata = '';
      if (!Number.isInteger(d) || !Number.isInteger(y) || d < 0 || y < 0) {
        hata = 'Doğru ve yanlış 0 veya daha büyük tam sayı olmalı.';
      } else if (d + y > b.soru) {
        hata = `Doğru + yanlış en fazla ${b.soru} olabilir.`;
      }
      const hataYeri = kutu.querySelector('[data-hata]');
      hataYeri.textContent = hata;
      hataYeri.hidden = !hata;
      kutu.classList.toggle('hatali', !!hata);
      if (hata) {
        hataVar = true;
        kutu.querySelector('[data-bos]').textContent = '–';
        kutu.querySelector('[data-net]').textContent = '–';
        return null;
      }
      const net = netHesapla(d, y);
      toplam += net;
      kutu.querySelector('[data-bos]').textContent = b.soru - d - y;
      kutu.querySelector('[data-net]').textContent = sayiYaz(net);
      return { ad: b.ad, kisa: b.kisa, soru: b.soru, d, y, b: b.soru - d - y };
    });
    document.getElementById('toplam').innerHTML = hataVar
      ? 'Toplam net: –'
      : `Toplam net: <strong>${sayiYaz(toplam)}</strong>`;
    return hataVar ? null : sonuc;
  }

  function bilgiGirildiMi() {
    return [...bolumlerKutu.querySelectorAll('input')].some((i) => i.value !== '');
  }

  form.querySelectorAll('[data-tur]').forEach((b) =>
    b.addEventListener('click', () => {
      if (b.dataset.tur === tur) return;
      if (bilgiGirildiMi() && !confirm('Türü değiştirirsen girdiğin sayılar silinir. Devam edilsin mi?')) return;
      tur = b.dataset.tur;
      bolumleriCiz();
    })
  );

  bolumlerKutu.addEventListener('input', hesapla);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const hataYeri = document.getElementById('formHata');
    const bolumler = hesapla();
    const tarih = form.elements.tarih.value;
    let hata = '';
    if (!bolumler) hata = 'Kırmızı bölümleri düzelt.';
    else if (!tarih) hata = 'Tarih seç.';
    hataYeri.textContent = hata;
    hataYeri.hidden = !hata;
    if (hata) return;

    const kayit = {
      id: mevcut?.id ?? db.yeniId(),
      tarih,
      tur,
      ad: form.elements.ad.value.trim(),
      bolumler,
      olusturma: mevcut?.olusturma ?? Date.now(),
    };
    await db.kaydet('denemeler', kayit);
    location.hash = `#/deneme/${kayit.id}`;
  });

  bolumleriCiz();
}

async function denemeDuzenle(id) {
  const d = await db.getir('denemeler', id);
  if (!d) return bulunamadi();
  denemeFormu(d);
}

// ---- Deneme detayı ----

function bulunamadi() {
  ustCubuk('Bulunamadı', '#/');
  ana.innerHTML = `<p class="bos">Bu deneme bulunamadı. Silinmiş olabilir.</p>`;
}

async function denemeDetay(id) {
  const d = await db.getir('denemeler', id);
  if (!d) return bulunamadi();
  const t = toplamlar(d);

  ustCubuk('Deneme', '#/', { href: `#/duzenle/${d.id}`, yazi: 'Düzenle' });
  ana.innerHTML = `
    <div class="kart-ust">
      <span class="etiket tur-${esc(d.tur)}">${esc(sinavAdi(d.tur))}</span>
      <span class="soluk">${tarihYaz(d.tarih)}</span>
    </div>
    ${d.ad ? `<h2 class="baslik">${esc(d.ad)}</h2>` : ''}
    <div class="buyuk-net"><strong>${sayiYaz(t.net)}</strong> net</div>
    <table class="tablo">
      <thead><tr><th>Bölüm</th><th>D</th><th>Y</th><th>B</th><th>Net</th></tr></thead>
      <tbody>
        ${d.bolumler.map((b) => `
          <tr><td>${esc(b.ad)}</td><td>${b.d}</td><td>${b.y}</td><td>${b.b}</td>
          <td><strong>${sayiYaz(netHesapla(b.d, b.y))}</strong></td></tr>`).join('')}
      </tbody>
      ${d.bolumler.length > 1 ? `
      <tfoot><tr><td>Toplam</td><td>${t.d}</td><td>${t.y}</td><td>${t.b}</td>
        <td><strong>${sayiYaz(t.net)}</strong></td></tr></tfoot>` : ''}
    </table>

    <section class="kutu" id="raporOzet"></section>

    <section class="kutu">
      <div class="kutu-ust">
        <h3>Yanlış ve boş sorular</h3>
        <span class="soluk kucuk" id="soruSayac"></span>
      </div>
      <p class="soluk kucuk">Her fotoğraf bir soru. Fotoğrafta yalnızca o soru görünsün.</p>
      <div class="satir">
        <label class="buton birincil">Fotoğraf çek
          <input type="file" id="kamera" accept="image/*" capture="environment" hidden>
        </label>
        <label class="buton">Galeriden seç
          <input type="file" id="galeri" accept="image/*" multiple hidden>
        </label>
      </div>
      <button type="button" class="buton genis ai-dugme" id="analizEt" hidden></button>
      <a class="kisayol" id="hataKisayol" hidden></a>
      <p class="kucuk" id="fotoDurum" hidden></p>
      <div class="soru-izgara" id="sorular"></div>
    </section>

    <div class="satir">
      <button class="buton tehlike" id="sil" type="button">Denemeyi sil</button>
    </div>
  `;

  document.getElementById('sil').addEventListener('click', async () => {
    if (!confirm('Bu deneme ve ona eklenen sorular silinsin mi? Geri alınamaz.')) return;
    await db.denemeSil(d.id);
    location.hash = '#/';
  });

  await soruBolumu(d, t);
}

// ---- Yanlış/boş soru fotoğrafları ----

// Fotoğrafları göstermek için açılan geçici adresler; sayfa değişince bırakılır.
let acikUrller = [];
function fotoUrl(blob) {
  const u = URL.createObjectURL(blob);
  acikUrller.push(u);
  return u;
}
function urlleriBirak() {
  acikUrller.forEach((u) => URL.revokeObjectURL(u));
  acikUrller = [];
}

function konuEtiketi(s) {
  if (s.konu) {
    const ek = s.ilgiliKonular?.length
      ? ` <span class="ilgili-sayi" title="İlgili: ${esc(s.ilgiliKonular.join(', '))}">+${s.ilgiliKonular.length}</span>` : '';
    return `<span class="konu-etiket">${esc(s.ders)} · ${esc(s.konu)}${ek}</span>`;
  }
  if (s.analizHata) return `<span class="konu-etiket hata">Analiz edilemedi</span>`;
  return `<span class="konu-etiket soluk">Analiz edilmedi</span>`;
}

function hataEtiketi(s) {
  return s.hataTuru
    ? `<span class="hata-etiket">${esc(hataTuruAdi(s.hataTuru))}</span>`
    : `<span class="hata-etiket eksik">Hata türü seçilmedi</span>`;
}

async function ayarlariOku() {
  return {
    anahtar: (await db.ayarGetir('geminiAnahtar')) ?? '',
    model: (await db.ayarGetir('geminiModel')) ?? VARSAYILAN_MODEL,
  };
}

// Tek bir soruyu analiz edip kaydeder. Hata olursa soruya yazar ve hatayı fırlatır.
async function soruAnalizi(soru, tur, ayarlar) {
  try {
    const sonuc = await soruyuAnalizEt(soru, tur, ayarlar);
    Object.assign(soru, sonuc, { analizHata: '', analizTarihi: Date.now(), elle: false });
  } catch (e) {
    if (!(e instanceof AiHatasi)) console.error(e);
    // Anahtar/kota gibi genel hatalar soruya yazılmaz; soru tekrar denenebilir kalır.
    if (!(e instanceof AiHatasi && e.durdur)) {
      soru.analizHata = e.message;
      await db.kaydet('sorular', soru);
    }
    throw e;
  }
  await db.kaydet('sorular', soru);
}

async function soruBolumu(deneme, t) {
  const kutu = document.getElementById('sorular');
  const durumYazi = document.getElementById('fotoDurum');
  const analizDugme = document.getElementById('analizEt');
  let sorular = await db.denemeninSorulari(deneme.id);
  let analizSuruyor = false;

  function durumGoster(metin, tur = 'soluk') {
    durumYazi.textContent = metin;
    durumYazi.className = 'kucuk ' + tur;
    durumYazi.hidden = !metin;
  }

  function ustBilgiyiYaz() {
    raporOzetiCiz(deneme, sorular);
    const y = sorular.filter((s) => s.durum === 'yanlis').length;
    const b = sorular.length - y;
    document.getElementById('soruSayac').textContent = `Yanlış ${y}/${t.y} · Boş ${b}/${t.b}`;
    const bekleyen = sorular.filter((s) => !s.konu).length;
    analizDugme.hidden = bekleyen === 0;
    analizDugme.disabled = analizSuruyor;
    analizDugme.textContent = `AI ile analiz et (${bekleyen} soru)`;
    const isaretsiz = sorular.filter((s) => !s.hataTuru);
    const kisayol = document.getElementById('hataKisayol');
    kisayol.hidden = isaretsiz.length === 0;
    if (isaretsiz.length) {
      kisayol.href = `#/soru/${isaretsiz[0].id}`;
      kisayol.textContent = `Hata türü seçilmemiş ${isaretsiz.length} soru →`;
    }
  }

  function soruKarti(s, sira) {
    return `
      <div class="soru-kart" data-id="${esc(s.id)}">
        <a class="soru-foto" href="#/soru/${esc(s.id)}" aria-label="Soru ${sira}, aç">
          <img src="${fotoUrl(s.foto)}" alt="Soru ${sira}" loading="lazy">
        </a>
        <div class="soru-bilgi">${konuEtiketi(s)}${hataEtiketi(s)}</div>
        <div class="soru-alt">
          <div class="mini-segment">
            <button type="button" data-durum="yanlis" aria-pressed="${s.durum === 'yanlis'}">Yanlış</button>
            <button type="button" data-durum="bos" aria-pressed="${s.durum === 'bos'}">Boş</button>
          </div>
        </div>
      </div>`;
  }

  function ciz() {
    urlleriBirak();
    kutu.innerHTML = sorular.map((s, i) => soruKarti(s, i + 1)).join('');
    ustBilgiyiYaz();
  }

  function kartBilgisiniYenile(soru) {
    const yer = kutu.querySelector(`[data-id="${CSS.escape(soru.id)}"] .soru-bilgi`);
    if (yer) yer.innerHTML = konuEtiketi(soru) + hataEtiketi(soru);
  }

  async function fotoEkle(dosyalar) {
    const resimler = [...dosyalar].filter((f) => f.type.startsWith('image/') || f.type === '');
    if (!resimler.length) return;
    const baslangic = Date.now();
    try {
      for (let i = 0; i < resimler.length; i++) {
        durumGoster(`Fotoğraf hazırlanıyor (${i + 1}/${resimler.length})…`);
        const soru = {
          id: db.yeniId(),
          denemeId: deneme.id,
          foto: await fotoKucult(resimler[i]),
          durum: 'yanlis',
          olusturma: baslangic + i,
        };
        await db.kaydet('sorular', soru);
        sorular.push(soru);
      }
      durumGoster('');
    } catch (e) {
      console.error(e);
      durumGoster(`Fotoğraf eklenemedi: ${e.message}`, 'hata');
    }
    ciz();
  }

  async function hepsiniAnalizEt() {
    const ayarlar = await ayarlariOku();
    const bekleyen = sorular.filter((s) => !s.konu);
    let hatali = 0;
    analizSuruyor = true;
    ustBilgiyiYaz();
    try {
      for (let i = 0; i < bekleyen.length; i++) {
        durumGoster(`Analiz ediliyor (${i + 1}/${bekleyen.length})…`);
        try {
          await soruAnalizi(bekleyen[i], deneme.tur, ayarlar);
        } catch (e) {
          if (e instanceof AiHatasi && e.durdur) {
            durumGoster(e.message, 'hata');
            return;
          }
          hatali++;
        }
        kartBilgisiniYenile(bekleyen[i]);
      }
      durumGoster(
        hatali
          ? `${bekleyen.length - hatali} soru analiz edildi, ${hatali} soru analiz edilemedi. Soruya dokunup ayrıntıya bakabilirsin.`
          : `${bekleyen.length} soru analiz edildi.`,
        hatali ? 'hata' : 'basari'
      );
    } finally {
      analizSuruyor = false;
      ustBilgiyiYaz();
    }
  }

  for (const id of ['kamera', 'galeri']) {
    document.getElementById(id).addEventListener('change', async (e) => {
      const dosyalar = [...e.target.files];
      e.target.value = '';
      await fotoEkle(dosyalar);
    });
  }

  analizDugme.addEventListener('click', hepsiniAnalizEt);

  kutu.addEventListener('click', async (e) => {
    const durumDugme = e.target.closest('[data-durum]');
    if (!durumDugme) return;
    const kart = durumDugme.closest('.soru-kart');
    const soru = sorular.find((s) => s.id === kart.dataset.id);
    soru.durum = durumDugme.dataset.durum;
    await db.kaydet('sorular', soru);
    kart.querySelectorAll('[data-durum]').forEach((b) =>
      b.setAttribute('aria-pressed', String(b === durumDugme))
    );
    ustBilgiyiYaz();
  });

  ciz();
}

// ---- Tek soru sayfası: büyük fotoğraf, analiz, elle düzeltme ----

async function soruSayfasi(id) {
  const soru = await db.getir('sorular', id);
  const deneme = soru && (await db.getir('denemeler', soru.denemeId));
  if (!soru || !deneme) {
    ustCubuk('Bulunamadı', '#/');
    ana.innerHTML = `<p class="bos">Bu soru bulunamadı. Silinmiş olabilir.</p>`;
    return;
  }
  const kardesler = await db.denemeninSorulari(deneme.id);
  const sira = kardesler.findIndex((s) => s.id === id);
  const onceki = kardesler[sira - 1];
  const sonraki = kardesler[sira + 1];
  const tur = deneme.tur;

  ustCubuk(`Soru ${sira + 1} / ${kardesler.length}`, `#/deneme/${deneme.id}`);
  ana.innerHTML = `
    <button type="button" class="soru-buyuk" id="buyut" aria-label="Fotoğrafı büyüt">
      <img src="${fotoUrl(soru.foto)}" alt="Soru ${sira + 1}">
    </button>
    <div class="mini-segment genis-segment" id="durum">
      <button type="button" data-durum="yanlis" aria-pressed="${soru.durum === 'yanlis'}">Yanlış</button>
      <button type="button" data-durum="bos" aria-pressed="${soru.durum === 'bos'}">Boş</button>
    </div>

    <section class="kutu">
      <h3>Neden kaçtı?</h3>
      <div class="cipler" id="hataTuru">
        ${HATA_TURLERI.map((h) => `
          <button type="button" class="cip" data-hata="${h.kod}" aria-pressed="${soru.hataTuru === h.kod}">${h.ad}</button>`).join('')}
      </div>
    </section>

    <section class="kutu">
      <div class="kutu-ust">
        <h3>Konu</h3>
        <span class="kucuk soluk" id="kayitDurum"></span>
      </div>
      <p class="kucuk hata" id="analizHata" ${soru.analizHata ? '' : 'hidden'}>${esc(soru.analizHata)}</p>
      <label class="alan">Ders
        <select id="ders"></select>
      </label>
      <label class="alan">Ana konu
        <select id="konu"></select>
      </label>
      <p class="kucuk soluk">Sorunun asıl ölçtüğü konu. Net kaybı bu konuya yazılır.</p>
      <div class="alan">İlgili konular <span class="soluk">(isteğe bağlı, en fazla ${ILGILI_SINIRI})</span>
        <div class="ilgili-liste" id="ilgiliListe"></div>
        <select id="ilgiliEkle" aria-label="İlgili konu ekle"></select>
      </div>
      <label class="alan">Alt konu <span class="soluk">(isteğe bağlı)</span>
        <input type="text" id="altKonu" maxlength="80" value="${esc(soru.altKonu)}">
      </label>
      <div class="ipucu" id="ipucu" ${soru.ipucu ? '' : 'hidden'}>
        <strong>AI ipucu</strong> <span class="soluk kucuk">· yanlış olabilir</span><p>${esc(soru.ipucu)}</p>
      </div>
      <p class="kucuk soluk" id="analizBilgi"></p>
      <button type="button" class="buton" id="analizEt"></button>
    </section>

    <div class="satir arasi">
      ${onceki ? `<a class="buton" href="#/soru/${esc(onceki.id)}">← Önceki</a>` : '<span></span>'}
      ${sonraki ? `<a class="buton" href="#/soru/${esc(sonraki.id)}">Sonraki →</a>` : ''}
    </div>
    <div class="satir">
      <button type="button" class="buton tehlike" id="soruSil">Soruyu sil</button>
    </div>
  `;

  const dersSec = document.getElementById('ders');
  const konuSec = document.getElementById('konu');
  const altKonu = document.getElementById('altKonu');
  const analizDugme = document.getElementById('analizEt');
  let geciciHata = '';

  function secenekler(liste, secili, bosYazi) {
    return `<option value="">${bosYazi}</option>` + liste.map((x) =>
      `<option${x === secili ? ' selected' : ''}>${esc(x)}</option>`).join('');
  }

  function konulariDoldur() {
    const ders = dersBul(tur, dersSec.value);
    konuSec.innerHTML = secenekler(ders?.konular ?? [], soru.konu, ders ? 'Konu seç' : 'Önce ders seç');
    konuSec.disabled = !ders;
  }

  // İlgili konular: çip listesi + derslere göre gruplu "ekle" listesi
  function ilgilileriDoldur() {
    const liste = soru.ilgiliKonular ?? [];
    document.getElementById('ilgiliListe').innerHTML = liste.map((k) => `
      <span class="ilgili-cip">
        <span>${esc(k)} <span class="soluk">${esc(konununDersi(tur, k)?.ad ?? '')}</span></span>
        <button type="button" data-ana-yap="${esc(k)}" title="Bunu ana konu yap">Ana yap</button>
        <button type="button" data-cikar="${esc(k)}" aria-label="${esc(k)} kaldır">×</button>
      </span>`).join('');
    const ekle = document.getElementById('ilgiliEkle');
    ekle.hidden = liste.length >= ILGILI_SINIRI;
    ekle.innerHTML = '<option value="">+ İlgili konu ekle</option>' + dersler(tur).map((d) => `
      <optgroup label="${esc(d.ad)}">${d.konular
        .filter((k) => k !== soru.konu && !liste.includes(k))
        .map((k) => `<option>${esc(k)}</option>`).join('')}</optgroup>`).join('');
  }

  function formuDoldur() {
    dersSec.innerHTML = secenekler(dersler(tur).map((d) => d.ad), soru.ders, 'Ders seç');
    konulariDoldur();
    ilgilileriDoldur();
    altKonu.value = soru.altKonu ?? '';
    const ipucu = document.getElementById('ipucu');
    ipucu.hidden = !soru.ipucu;
    ipucu.querySelector('p').textContent = soru.ipucu ?? '';
    const hata = document.getElementById('analizHata');
    hata.textContent = geciciHata || soru.analizHata || '';
    hata.hidden = !hata.textContent;
    document.getElementById('analizBilgi').textContent = soru.elle
      ? 'Elle düzeltildi.'
      : soru.analizTarihi ? `AI analizi (${soru.model ?? ''}).` : '';
    analizDugme.textContent = soru.analizTarihi || soru.konu ? 'AI ile yeniden analiz et' : 'AI ile analiz et';
  }

  function kaydedildi(metin = 'Kaydedildi') {
    const yer = document.getElementById('kayitDurum');
    yer.textContent = metin;
    clearTimeout(kaydedildi.zaman);
    kaydedildi.zaman = setTimeout(() => (yer.textContent = ''), 2000);
  }

  async function elleKaydet() {
    soru.ders = dersSec.value;
    soru.konu = dersSec.value ? konuSec.value : '';
    soru.ilgiliKonular = ilgiliKonulariDuzelt(tur, soru.ilgiliKonular, soru.konu);
    soru.altKonu = altKonu.value.trim();
    soru.elle = true;
    soru.analizHata = '';
    await db.kaydet('sorular', soru);
    formuDoldur();
    kaydedildi();
  }

  dersSec.addEventListener('change', () => {
    soru.konu = '';
    konulariDoldur();
    elleKaydet();
  });
  konuSec.addEventListener('change', elleKaydet);
  altKonu.addEventListener('change', elleKaydet);

  document.getElementById('ilgiliEkle').addEventListener('change', (e) => {
    if (!e.target.value) return;
    soru.ilgiliKonular = [...(soru.ilgiliKonular ?? []), e.target.value];
    elleKaydet();
  });

  document.getElementById('ilgiliListe').addEventListener('click', (e) => {
    const cikar = e.target.closest('[data-cikar]');
    const anaYap = e.target.closest('[data-ana-yap]');
    if (cikar) {
      soru.ilgiliKonular = (soru.ilgiliKonular ?? []).filter((k) => k !== cikar.dataset.cikar);
    } else if (anaYap) {
      // Yer değiştir: seçilen ilgili konu ana olur, eski ana konu ilgiliye geçer.
      const yeni = anaYap.dataset.anaYap;
      const eski = soru.konu;
      soru.ilgiliKonular = (soru.ilgiliKonular ?? []).map((k) => (k === yeni ? eski : k)).filter(Boolean);
      dersSec.value = konununDersi(tur, yeni)?.ad ?? '';
      soru.konu = yeni;
      konulariDoldur();
      konuSec.value = yeni;
    } else return;
    elleKaydet();
  });

  document.getElementById('durum').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-durum]');
    if (!b) return;
    soru.durum = b.dataset.durum;
    await db.kaydet('sorular', soru);
    document.querySelectorAll('#durum [data-durum]').forEach((x) =>
      x.setAttribute('aria-pressed', String(x === b)));
    kaydedildi();
  });

  document.getElementById('hataTuru').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-hata]');
    if (!b) return;
    // Seçiliye tekrar dokununca seçim kalkar.
    soru.hataTuru = soru.hataTuru === b.dataset.hata ? '' : b.dataset.hata;
    await db.kaydet('sorular', soru);
    document.querySelectorAll('#hataTuru [data-hata]').forEach((x) =>
      x.setAttribute('aria-pressed', String(x.dataset.hata === soru.hataTuru)));
    kaydedildi();
  });

  analizDugme.addEventListener('click', async () => {
    if (soru.elle && !confirm('Elle yaptığın düzeltme AI sonucuyla değişecek. Devam edilsin mi?')) return;
    analizDugme.disabled = true;
    analizDugme.textContent = 'Analiz ediliyor…';
    geciciHata = '';
    try {
      await soruAnalizi(soru, tur, await ayarlariOku());
    } catch (e) {
      // Anahtar/kota hataları soruya kaydedilmez, yalnızca ekranda görünür.
      if (e instanceof AiHatasi && e.durdur) geciciHata = e.message;
    }
    analizDugme.disabled = false;
    formuDoldur();
  });

  document.getElementById('buyut').addEventListener('click', (e) =>
    fotoBuyut(e.currentTarget.querySelector('img').src));

  document.getElementById('soruSil').addEventListener('click', async () => {
    if (!confirm('Bu soru silinsin mi?')) return;
    await db.soruSil(soru.id);
    location.hash = sonraki ? `#/soru/${sonraki.id}` : onceki ? `#/soru/${onceki.id}` : `#/deneme/${deneme.id}`;
  });

  formuDoldur();
}

function fotoBuyut(src) {
  const pencere = document.createElement('dialog');
  pencere.className = 'buyuk-foto';
  pencere.innerHTML = `<img src="${src}" alt="Soru fotoğrafı"><button type="button" class="buton">Kapat</button>`;
  pencere.addEventListener('click', () => pencere.close());
  pencere.addEventListener('close', () => pencere.remove());
  document.body.append(pencere);
  pencere.showModal();
}

// ---- Deneme raporu ----

function kayipYaz(n) {
  return `−${sayiYaz(n)} net`;
}

function yanlisBosYaz(g) {
  return [g.yanlis && `${g.yanlis} yanlış`, g.bos && `${g.bos} boş`].filter(Boolean).join(', ');
}

// Deneme sayfasındaki kısa özet: en çok net götüren 3 konu
function raporOzetiCiz(deneme, sorular) {
  const yer = document.getElementById('raporOzet');
  if (!yer) return;
  const r = denemeRaporu(sorular);
  if (!r.konular.length) {
    yer.innerHTML = `
      <h3>En çok net götüren konular</h3>
      <p class="soluk kucuk">Aşağıya yanlış ve boş soruların fotoğraflarını ekleyip analiz edince burada görünecek.</p>`;
    return;
  }
  yer.innerHTML = `
    <h3>En çok net götüren ${r.enCok.length === 3 ? '3 ' : ''}konu</h3>
    <ol class="ilk-uc">
      ${r.enCok.map((g, i) => `
        <li>
          <span class="sira">${i + 1}</span>
          <span class="ilk-uc-ad"><strong>${esc(g.konu)}</strong>
            <span class="soluk kucuk">${esc(g.ders)} · ${yanlisBosYaz(g)}</span></span>
          <span class="kayip">${kayipYaz(g.kayip)}</span>
        </li>`).join('')}
    </ol>
    <a class="kisayol" href="#/rapor/${esc(deneme.id)}">Raporun tamamı ve tekrar önerileri →</a>`;
}

// Yatay çubuklar: tek ölçü (net kaybı), tek renk; değer her satırda yazılı.
function cubuklar(satirlar) {
  const enBuyuk = Math.max(...satirlar.map((s) => s.deger), 0.0001);
  return `<div class="cubuklar">${satirlar.map((s) => `
    <div class="cubuk-satir">
      <div class="cubuk-ust">
        <span>${s.etiket}</span>
        <span class="cubuk-deger">${s.degerYazi}</span>
      </div>
      <div class="cubuk" style="width:${Math.max(2, (s.deger / enBuyuk) * 100)}%"></div>
    </div>`).join('')}</div>`;
}

// Bir konunun kartı (deneme raporu ve geçmiş ortak kullanır)
const MINI_FOTO_SINIRI = 8;
function konuKarti(g, sira, { altSatir, ekSatir = '', soruAdi = () => 'Soru' }) {
  const hataSayilari = {};
  g.sorular.forEach((s) => s.hataTuru && (hataSayilari[s.hataTuru] = (hataSayilari[s.hataTuru] ?? 0) + 1));
  const nedenler = HATA_TURLERI.filter((h) => hataSayilari[h.kod])
    .map((h) => `${h.ad} (${hataSayilari[h.kod]})`).join(', ');
  // En yeni sorular önce
  const fotolar = [...g.sorular].reverse();
  const fazla = fotolar.length - MINI_FOTO_SINIRI;
  return `
    <div class="kutu rapor-kart">
      <div class="kart-ust">
        <span class="ilk-uc-ad"><span class="sira">${sira}</span> <strong>${esc(g.konu)}</strong></span>
        <span class="kayip">${kayipYaz(g.kayip)}</span>
      </div>
      <p class="soluk kucuk">${altSatir}</p>
      ${ekSatir}
      ${g.altKonular.length ? `<p class="kucuk"><b>Alt konular:</b> ${g.altKonular.map(esc).join(', ')}</p>` : ''}
      ${Object.keys(g.ilgililer).length ? `<p class="kucuk"><b>İlgili konular:</b> ${Object.entries(g.ilgililer)
        .sort((x, y) => y[1] - x[1]).map(([k, n]) => `${esc(k)}${n > 1 ? ` (${n})` : ''}`).join(', ')}</p>` : ''}
      ${nedenler ? `<p class="kucuk"><b>Neden kaçtı:</b> ${nedenler}</p>` : ''}
      <div class="oneri"><strong>Tekrar önerisi</strong><p>${esc(tekrarOnerisi(g))}</p></div>
      ${g.ipuclari.length ? `
        <details class="kucuk"><summary>AI ipuçları (${g.ipuclari.length}) <span class="soluk">· yanlış olabilir</span></summary>
          <ul>${g.ipuclari.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        </details>` : ''}
      <div class="mini-sorular">
        ${fotolar.slice(0, MINI_FOTO_SINIRI).map((s) => `
          <a href="#/soru/${esc(s.id)}" aria-label="${soruAdi(s)}">
            <img src="${fotoUrl(s.foto)}" alt="${soruAdi(s)}" loading="lazy">
          </a>`).join('')}
        ${fazla > 0 ? `<span class="mini-fazla">+${fazla}</span>` : ''}
      </div>
    </div>`;
}

async function raporSayfasi(id) {
  const deneme = await db.getir('denemeler', id);
  if (!deneme) return bulunamadi();
  const sorular = await db.denemeninSorulari(id);
  const t = toplamlar(deneme);
  const r = denemeRaporu(sorular);
  const sirasi = new Map(sorular.map((s, i) => [s.id, i + 1]));

  ustCubuk('Deneme raporu', `#/deneme/${deneme.id}`);
  const ust = `
    <div class="kart-ust">
      <span class="etiket tur-${esc(deneme.tur)}">${esc(sinavAdi(deneme.tur))}</span>
      <span class="soluk">${tarihYaz(deneme.tarih)}</span>
    </div>
    ${deneme.ad ? `<h2 class="baslik">${esc(deneme.ad)}</h2>` : ''}`;

  if (!sorular.length) {
    ana.innerHTML = ust + `<p class="bos">Bu denemeye henüz soru fotoğrafı eklenmedi.</p>`;
    return;
  }

  const eksikFoto = t.y + t.b - sorular.length;
  const enCokKartlari = r.enCok.map((g, i) => konuKarti(g, i + 1, {
    altSatir: `${esc(g.ders)} · ${yanlisBosYaz(g)}`,
    soruAdi: (s) => `Soru ${sirasi.get(s.id)}`,
  })).join('');

  ana.innerHTML = ust + `
    <p>Fotoğrafı eklenen <b>${sorular.length} soru</b> toplam <b>${sayiYaz(r.toplam.kayip)} net</b> götürdü.</p>
    ${eksikFoto > 0 ? `<p class="soluk kucuk">Denemede ${t.y} yanlış ve ${t.b} boş var. Rapor yalnızca fotoğrafı eklenen sorulara göre hazırlandı.</p>` : ''}
    ${r.konusuz.soru ? `
      <p class="uyari kucuk">${r.konusuz.soru} sorunun konusu belli değil (${kayipYaz(r.konusuz.kayip)}), konu sıralamasına girmedi.
        <a href="#/deneme/${esc(deneme.id)}">Analiz et →</a></p>` : ''}

    ${r.enCok.length ? `<h3 class="baslik">En çok net götüren ${r.enCok.length === 3 ? '3 ' : ''}konu</h3>${enCokKartlari}` : ''}

    ${r.konular.length > 3 ? `
      <h3 class="baslik">Konulara göre net kaybı</h3>
      <div class="kutu">${cubuklar(r.konular.map((g) => ({
        etiket: `${esc(g.konu)} <span class="soluk kucuk">${esc(g.ders)}</span>`,
        deger: g.kayip,
        degerYazi: `${kayipYaz(g.kayip)} · ${g.soru} soru`,
      })))}</div>` : ''}

    <h3 class="baslik">Hata türlerine göre net kaybı</h3>
    <div class="kutu">${cubuklar(r.hataTurleri.map((h) => ({
      etiket: h.kod ? esc(hataTuruAdi(h.kod)) : '<span class="soluk">İşaretlenmemiş</span>',
      deger: h.kayip,
      degerYazi: `${kayipYaz(h.kayip)} · ${h.soru} soru`,
    })))}</div>
  `;
}

// ---- Geçmiş: bütün denemelerde konulara göre kayıp ve tekrar eden hatalar ----

async function gecmisSayfasi(turParam) {
  const denemeler = await db.hepsi('denemeler');
  ustCubuk('Geçmiş');
  const ust = '';
  if (!denemeler.length) {
    ana.innerHTML = ust + `<p class="bos">Henüz deneme yok.</p>`;
    return;
  }
  const enYeni = [...denemeler].sort((a, b) => b.tarih.localeCompare(a.tarih) || b.olusturma - a.olusturma)[0];
  const tur = SINAVLAR[turParam] ? turParam : enYeni.tur;
  const sayilar = {};
  denemeler.forEach((d) => (sayilar[d.tur] = (sayilar[d.tur] ?? 0) + 1));
  const r = gecmisRaporu(denemeler, await db.hepsi('sorular'), tur);

  const sekmeler = `
    <nav class="segment" aria-label="Sınav türü">
      ${Object.entries(SINAVLAR).map(([k, s]) => `
        <a href="#/gecmis/${k}" ${k === tur ? 'aria-current="page"' : ''} title="${s.ad}">${k}${sayilar[k] ? ` (${sayilar[k]})` : ''}</a>`).join('')}
    </nav>`;

  if (!r.denemeSayisi) {
    ana.innerHTML = ust + sekmeler + `<p class="bos">Bu türde henüz deneme yok.</p>`;
    return;
  }
  if (!r.toplam.soru) {
    ana.innerHTML = ust + sekmeler + `
      <p class="bos">${r.denemeSayisi} deneme var ama hiçbirine soru fotoğrafı eklenmemiş.
      Denemelerine yanlış ve boş soruları ekledikçe burada konuların görünecek.</p>`;
    return;
  }

  let tekrarBolumu;
  if (r.tekrarEdenler.length) {
    tekrarBolumu = r.tekrarEdenler.map((g, i) => konuKarti(g, i + 1, {
      altSatir: `${esc(g.ders)} · ${g.soru} soru`,
      ekSatir: `<p class="tekrar-bilgi"><b>${g.denemeSayisi} / ${r.sorusuOlan} denemede</b> çıktı · son: ${tarihYaz(g.sonTarih)}</p>`,
    })).join('');
  } else if (r.sorusuOlan < TEKRAR_ESIGI) {
    tekrarBolumu = `<p class="soluk kucuk kutu">Tekrar eden hataları görmek için en az ${TEKRAR_ESIGI} denemeye soru fotoğrafı ekle.</p>`;
  } else {
    tekrarBolumu = `<p class="soluk kucuk kutu">Şimdilik hiçbir konu birden fazla denemede çıkmadı.</p>`;
  }

  ana.innerHTML = ust + sekmeler + `
    <p>${r.denemeSayisi} deneme · fotoğrafı eklenen <b>${r.toplam.soru} soru</b> toplam
      <b>${sayiYaz(r.toplam.kayip)} net</b> götürdü.</p>
    ${r.sorusuOlan < r.denemeSayisi ? `<p class="soluk kucuk">${r.denemeSayisi - r.sorusuOlan} denemeye henüz soru eklenmedi; onlar hesaba girmedi.</p>` : ''}
    ${r.konusuz.soru ? `<p class="uyari kucuk">${r.konusuz.soru} sorunun konusu belli değil (${kayipYaz(r.konusuz.kayip)}), konu listesine girmedi.</p>` : ''}

    <h3 class="baslik">Tekrar eden hatalar</h3>
    <p class="soluk kucuk">En az ${TEKRAR_ESIGI} farklı denemede soru kaçırdığın konular; en çok tekrar eden önce.</p>
    ${tekrarBolumu}

    <h3 class="baslik">Konulara göre toplam net kaybı</h3>
    <div class="kutu">${cubuklar(r.konular.map((g) => ({
      etiket: `${esc(g.konu)} <span class="soluk kucuk">${esc(g.ders)}</span>`,
      deger: g.kayip,
      degerYazi: `${kayipYaz(g.kayip)} · ${g.denemeSayisi} denemede`,
    })))}</div>

    <h3 class="baslik">Hata türlerine göre toplam net kaybı</h3>
    <div class="kutu">${cubuklar(r.hataTurleri.map((h) => ({
      etiket: h.kod ? esc(hataTuruAdi(h.kod)) : '<span class="soluk">İşaretlenmemiş</span>',
      deger: h.kayip,
      degerYazi: `${kayipYaz(h.kayip)} · ${h.soru} soru`,
    })))}</div>
  `;
}

// ---- Ayarlar ----

async function ayarlarSayfasi() {
  const anahtar = (await db.ayarGetir('geminiAnahtar')) ?? '';
  const model = (await db.ayarGetir('geminiModel')) ?? VARSAYILAN_MODEL;

  ustCubuk('Ayarlar');
  ana.innerHTML = `
    <section class="kutu">
      <h3>Gemini (AI analizi)</h3>
      <ol class="adimlar kucuk">
        <li><a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a>
          adresine Google hesabınla gir, <b>Create API key</b>'e bas ve çıkan anahtarı kopyala.</li>
        <li>Anahtarı aşağıdaki kutuya yapıştır.</li>
        <li><b>Kaydet ve dene</b>'ye bas. "Anahtar çalışıyor" yazısını görünce hazırsın.</li>
      </ol>
      <label class="alan">API anahtarı
        <span class="satir">
          <input type="password" id="anahtar" autocomplete="off" spellcheck="false" placeholder="AIza…" value="${esc(anahtar)}">
          <button class="buton" type="button" id="goster">Göster</button>
        </span>
      </label>
      <button class="buton birincil" type="button" id="ayarKaydet">Kaydet ve dene</button>
      <p class="kucuk" id="anahtarMesaj" hidden></p>
      <p class="soluk kucuk">Anahtar yalnızca bu cihazda saklanır, yedek dosyasına yazılmaz.</p>

      <label class="alan">Model
        <select id="model"></select>
      </label>
      <p class="soluk kucuk" id="modelAciklama">
        Değiştirmen gerekmez. "Önerilen" her zaman Google'ın en yeni Flash modelini kullanır.
        "Kota doldu" hatası alırsan listeden başka bir Flash modeli seçebilirsin.
      </p>
      <span class="basari kucuk" id="modelMesaj" hidden>Model kaydedildi</span>
    </section>

    <section class="kutu">
      <h3>Yedek</h3>
      <p class="soluk kucuk">
        Verilerin yalnızca bu cihazda, bu tarayıcıda durur. Tarayıcı verisini silersen ya da telefon
        değiştirirsen kaybolur. Ara sıra yedek al.
      </p>
      <div class="satir">
        <button class="buton" type="button" id="yedekAl">Yedek al</button>
        <label class="buton">Yedekten geri yükle
          <input type="file" id="yedekDosya" accept="application/json,.json" hidden>
        </label>
      </div>
      <p class="kucuk" id="yedekMesaj" hidden></p>
    </section>
  `;

  const anahtarKutu = document.getElementById('anahtar');
  document.getElementById('goster').addEventListener('click', (e) => {
    const gizli = anahtarKutu.type === 'password';
    anahtarKutu.type = gizli ? 'text' : 'password';
    e.target.textContent = gizli ? 'Gizle' : 'Göster';
  });

  // Model listesi: başta "Önerilen", ardından anahtarın erişebildiği modeller (Flash'lar önce).
  const modelSec = document.getElementById('model');
  let seciliModel = model;
  function modelleriCiz(modeller = []) {
    const liste = [{ ad: VARSAYILAN_MODEL, baslik: 'Önerilen: en yeni Flash (otomatik)' }, ...modeller];
    if (!liste.some((m) => m.ad === seciliModel)) liste.push({ ad: seciliModel, baslik: seciliModel });
    modelSec.innerHTML = liste.map((m) =>
      `<option value="${esc(m.ad)}"${m.ad === seciliModel ? ' selected' : ''}>${esc(m.baslik)}</option>`).join('');
  }
  modelleriCiz();

  const anahtarMesaj = document.getElementById('anahtarMesaj');
  function anahtarDurumu(metin, tur) {
    anahtarMesaj.textContent = metin;
    anahtarMesaj.className = 'kucuk ' + tur;
    anahtarMesaj.hidden = !metin;
  }

  // Anahtarı dener; çalışıyorsa model listesini doldurur. (Bu istek AI kotasından yemez.)
  async function anahtariDene(sessiz) {
    const deger = anahtarKutu.value.trim();
    if (!deger) return anahtarDurumu(sessiz ? '' : 'Önce anahtarı yapıştır.', 'hata');
    if (!sessiz) anahtarDurumu('Deneniyor…', 'soluk');
    try {
      modelleriCiz(await modelleriGetir(deger));
      anahtarDurumu('Anahtar çalışıyor. AI analizi kullanıma hazır.', 'basari');
    } catch (err) {
      anahtarDurumu(err instanceof AiHatasi ? err.message : 'Anahtar denenemedi.', 'hata');
    }
  }

  const kaydetDugme = document.getElementById('ayarKaydet');
  kaydetDugme.addEventListener('click', async () => {
    kaydetDugme.disabled = true;
    await db.ayarKaydet('geminiAnahtar', anahtarKutu.value.trim());
    await anahtariDene(false);
    kaydetDugme.disabled = false;
  });

  modelSec.addEventListener('change', async () => {
    seciliModel = modelSec.value;
    await db.ayarKaydet('geminiModel', seciliModel);
    const m = document.getElementById('modelMesaj');
    m.hidden = false;
    setTimeout(() => (m.hidden = true), 2000);
  });

  if (anahtar) anahtariDene(true);

  const yedekMesaj = document.getElementById('yedekMesaj');
  function mesaj(metin, hata = false) {
    yedekMesaj.textContent = metin;
    yedekMesaj.className = 'kucuk ' + (hata ? 'hata' : 'basari');
    yedekMesaj.hidden = false;
  }

  document.getElementById('yedekAl').addEventListener('click', async () => {
    const veri = await db.yedekOlustur();
    const blob = new Blob([JSON.stringify(veri)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `yks-analiz-yedek-${bugun()}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    mesaj(`${veri.denemeler.length} deneme yedeklendi.`);
  });

  document.getElementById('yedekDosya').addEventListener('change', async (e) => {
    const dosya = e.target.files[0];
    e.target.value = '';
    if (!dosya) return;
    try {
      const veri = JSON.parse(await dosya.text());
      if (!confirm(`Bu cihazdaki denemelerin yerine yedekteki ${veri.denemeler?.length ?? 0} deneme gelecek. Devam edilsin mi?`)) return;
      await db.yedektenYukle(veri);
      mesaj('Yedek geri yüklendi.');
    } catch (err) {
      mesaj(err instanceof SyntaxError ? 'Dosya okunamadı.' : err.message, true);
    }
  });
}

// ---- Başlat ----

window.addEventListener('hashchange', yonlendir);
yonlendir();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* yerelde http ile çalışırken olmayabilir */ });
}
