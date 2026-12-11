import { SINAVLAR, HATA_TURLERI, hataTuruAdi, netHesapla, sayiYaz, toplamlar } from './sinavlar.js';
import * as db from './db.js';
import { fotoKucult } from './foto.js';
import { dersler, dersBul } from './konular.js';
import { AiHatasi, VARSAYILAN_MODEL, soruyuAnalizEt, modelleriGetir } from './ai.js';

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

// ---- Sayfa yönlendirme (#/..., #/yeni, #/deneme/ID ...) ----

async function yonlendir() {
  const [sayfa, id] = location.hash.replace(/^#\/?/, '').split('/');
  window.scrollTo(0, 0);
  urlleriBirak();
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

  const liste = denemeler.map((d) => {
    const t = toplamlar(d);
    const ozet = d.bolumler
      .map((b) => `${esc(b.kisa ?? b.ad)} ${sayiYaz(netHesapla(b.d, b.y))}`)
      .join(' · ');
    return `
      <a class="kart" href="#/deneme/${esc(d.id)}">
        <div class="kart-ust">
          <span class="etiket tur-${esc(d.tur)}">${esc(sinavAdi(d.tur))}</span>
          <span class="soluk">${tarihYaz(d.tarih)}</span>
        </div>
        ${d.ad ? `<div class="kart-ad">${esc(d.ad)}</div>` : ''}
        <div class="kart-net"><strong>${sayiYaz(t.net)}</strong> net</div>
        <div class="soluk kucuk">${ozet}</div>
      </a>`;
  }).join('');

  ana.innerHTML = `
    <a class="buton birincil genis" href="#/yeni">+ Yeni deneme</a>
    ${denemeler.length
      ? `<h2 class="baslik">Denemelerin</h2>${liste}`
      : `<p class="bos">Henüz deneme yok. İlk denemeni ekleyerek başla.</p>`}
  `;
}

// ---- Deneme formu (yeni ve düzenleme) ----

function denemeFormu(mevcut) {
  let tur = mevcut?.tur ?? 'TYT';

  ana.innerHTML = `
    <a class="geri" href="${mevcut ? `#/deneme/${esc(mevcut.id)}` : '#/'}">← Geri</a>
    <h2 class="baslik">${mevcut ? 'Denemeyi düzenle' : 'Yeni deneme'}</h2>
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
  ana.innerHTML = `
    <a class="geri" href="#/">← Denemeler</a>
    <p class="bos">Bu deneme bulunamadı. Silinmiş olabilir.</p>`;
}

async function denemeDetay(id) {
  const d = await db.getir('denemeler', id);
  if (!d) return bulunamadi();
  const t = toplamlar(d);

  ana.innerHTML = `
    <a class="geri" href="#/">← Denemeler</a>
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
      <a class="buton" href="#/duzenle/${esc(d.id)}">Düzenle</a>
      <button class="buton tehlike" id="sil" type="button">Sil</button>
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
  if (s.konu) return `<span class="konu-etiket">${esc(s.ders)} · ${esc(s.konu)}</span>`;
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
    ana.innerHTML = `<a class="geri" href="#/">← Denemeler</a><p class="bos">Bu soru bulunamadı. Silinmiş olabilir.</p>`;
    return;
  }
  const kardesler = await db.denemeninSorulari(deneme.id);
  const sira = kardesler.findIndex((s) => s.id === id);
  const onceki = kardesler[sira - 1];
  const sonraki = kardesler[sira + 1];
  const tur = deneme.tur;

  ana.innerHTML = `
    <div class="kart-ust">
      <a class="geri" href="#/deneme/${esc(deneme.id)}">← Deneme</a>
      <span class="soluk kucuk">Soru ${sira + 1} / ${kardesler.length}</span>
    </div>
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
      <label class="alan">Konu
        <select id="konu"></select>
      </label>
      <label class="alan">Alt konu <span class="soluk">(isteğe bağlı)</span>
        <input type="text" id="altKonu" maxlength="80" value="${esc(soru.altKonu)}">
      </label>
      <div class="ipucu" id="ipucu" ${soru.ipucu ? '' : 'hidden'}>
        <strong>İpucu</strong><p>${esc(soru.ipucu)}</p>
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

  function formuDoldur() {
    dersSec.innerHTML = secenekler(dersler(tur).map((d) => d.ad), soru.ders, 'Ders seç');
    konulariDoldur();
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

// ---- Ayarlar ----

async function ayarlarSayfasi() {
  const anahtar = (await db.ayarGetir('geminiAnahtar')) ?? '';
  const model = (await db.ayarGetir('geminiModel')) ?? VARSAYILAN_MODEL;

  ana.innerHTML = `
    <a class="geri" href="#/">← Denemeler</a>
    <h2 class="baslik">Ayarlar</h2>

    <section class="kutu">
      <h3>Gemini (AI analizi)</h3>
      <label class="alan">API anahtarı
        <span class="satir">
          <input type="password" id="anahtar" autocomplete="off" spellcheck="false" value="${esc(anahtar)}">
          <button class="buton" type="button" id="goster">Göster</button>
        </span>
      </label>
      <label class="alan">Model
        <span class="satir">
          <input type="text" id="model" spellcheck="false" list="modelListesi" value="${esc(model)}">
          <button class="buton" type="button" id="modelGetir">Modelleri getir</button>
        </span>
      </label>
      <datalist id="modelListesi"></datalist>
      <p class="kucuk" id="modelMesaj" hidden></p>
      <p class="soluk kucuk">
        Anahtarı <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a>
        adresinden ücretsiz alabilirsin. Anahtar yalnızca bu cihazda saklanır, yedek dosyasına yazılmaz.
      </p>
      <button class="buton birincil" type="button" id="ayarKaydet">Kaydet</button>
      <span class="basari" id="ayarMesaj" hidden>Kaydedildi</span>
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

  document.getElementById('modelGetir').addEventListener('click', async (e) => {
    const m = document.getElementById('modelMesaj');
    e.target.disabled = true;
    try {
      const modeller = await modelleriGetir(anahtarKutu.value.trim());
      document.getElementById('modelListesi').innerHTML = modeller
        .map((x) => `<option value="${esc(x.ad)}">${esc(x.baslik)}</option>`).join('');
      m.textContent = `${modeller.length} model bulundu. Model kutusuna dokunup listeden seç, sonra Kaydet'e bas. "flash" modelleri hızlı ve ücretsiz kotası geniş olanlardır.`;
      m.className = 'kucuk soluk';
    } catch (err) {
      m.textContent = err instanceof AiHatasi ? err.message : 'Modeller alınamadı.';
      m.className = 'kucuk hata';
    }
    m.hidden = false;
    e.target.disabled = false;
  });

  document.getElementById('ayarKaydet').addEventListener('click', async () => {
    await db.ayarKaydet('geminiAnahtar', anahtarKutu.value.trim());
    await db.ayarKaydet('geminiModel', document.getElementById('model').value.trim() || VARSAYILAN_MODEL);
    const m = document.getElementById('ayarMesaj');
    m.hidden = false;
    setTimeout(() => (m.hidden = true), 2000);
  });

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
