import { SINAVLAR, netHesapla, sayiYaz, toplamlar } from './sinavlar.js';
import * as db from './db.js';
import { fotoKucult } from './foto.js';

const ana = document.getElementById('ana');
const VARSAYILAN_MODEL = 'gemini-2.5-flash';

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

async function soruBolumu(deneme, t) {
  const kutu = document.getElementById('sorular');
  const durumYazi = document.getElementById('fotoDurum');
  let sorular = await db.denemeninSorulari(deneme.id);

  function sayaciYaz() {
    const y = sorular.filter((s) => s.durum === 'yanlis').length;
    const b = sorular.length - y;
    document.getElementById('soruSayac').textContent = `Yanlış ${y}/${t.y} · Boş ${b}/${t.b}`;
  }

  function soruKarti(s, sira) {
    return `
      <div class="soru-kart" data-id="${esc(s.id)}">
        <button type="button" class="soru-foto" data-buyut aria-label="Soru ${sira}, büyüt">
          <img src="${fotoUrl(s.foto)}" alt="Soru ${sira}" loading="lazy">
        </button>
        <div class="soru-alt">
          <div class="mini-segment">
            <button type="button" data-durum="yanlis" aria-pressed="${s.durum === 'yanlis'}">Yanlış</button>
            <button type="button" data-durum="bos" aria-pressed="${s.durum === 'bos'}">Boş</button>
          </div>
          <button type="button" class="sil-dugme" data-sil aria-label="Soru ${sira}, sil">Sil</button>
        </div>
      </div>`;
  }

  function ciz() {
    urlleriBirak();
    kutu.innerHTML = sorular.map((s, i) => soruKarti(s, i + 1)).join('');
    sayaciYaz();
  }

  async function fotoEkle(dosyalar) {
    const resimler = [...dosyalar].filter((f) => f.type.startsWith('image/') || f.type === '');
    if (!resimler.length) return;
    const baslangic = Date.now();
    durumYazi.className = 'kucuk soluk';
    durumYazi.hidden = false;
    try {
      for (let i = 0; i < resimler.length; i++) {
        durumYazi.textContent = `Fotoğraf hazırlanıyor (${i + 1}/${resimler.length})…`;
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
      durumYazi.hidden = true;
    } catch (e) {
      console.error(e);
      durumYazi.className = 'kucuk hata';
      durumYazi.textContent = `Fotoğraf eklenemedi: ${e.message}`;
    }
    ciz();
  }

  for (const id of ['kamera', 'galeri']) {
    document.getElementById(id).addEventListener('change', async (e) => {
      const dosyalar = [...e.target.files];
      e.target.value = '';
      await fotoEkle(dosyalar);
    });
  }

  kutu.addEventListener('click', async (e) => {
    const kart = e.target.closest('.soru-kart');
    if (!kart) return;
    const soru = sorular.find((s) => s.id === kart.dataset.id);

    const durumDugme = e.target.closest('[data-durum]');
    if (durumDugme) {
      soru.durum = durumDugme.dataset.durum;
      await db.kaydet('sorular', soru);
      kart.querySelectorAll('[data-durum]').forEach((b) =>
        b.setAttribute('aria-pressed', String(b === durumDugme))
      );
      sayaciYaz();
    } else if (e.target.closest('[data-sil]')) {
      if (!confirm('Bu soru silinsin mi?')) return;
      await db.soruSil(soru.id);
      sorular = sorular.filter((s) => s !== soru);
      ciz();
    } else if (e.target.closest('[data-buyut]')) {
      fotoBuyut(kart.querySelector('img').src);
    }
  });

  ciz();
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
        <input type="text" id="model" spellcheck="false" value="${esc(model)}">
      </label>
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
