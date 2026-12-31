import { SINAVLAR, SOSYAL, HATA_TURLERI, bakilacakMi, bolumBul, durumAdi, enCokNet, grafikBolumleri, hataTuruAdi, listeOzeti, netHesapla, sayiYaz, sinavaKalan, takvimOku, toplamlar } from './sinavlar.js';
import * as db from './db.js';
import * as bulut from './bulut.js';
import * as hesap from './hesap.js';
import * as hatirlatma from './hatirlatma.js';
import { dondur, fotoKucult, kirp, sayfaHazirla } from './foto.js';
import { dersler, dersBul, konununDersi } from './konular.js';
import { AiHatasi, VARSAYILAN_MODEL, ISARET_VARSAYILAN, ILGILI_SINIRI, ilgiliKonulariDuzelt, soruyuAnalizEt, sayfayiAyir, modelleriGetir } from './ai.js';
import { COK_SORU, cozulmemis, denemeOncesi, denemeOzeti, denemeRaporu, dersGidisati, duzeltilenler, eklemeDurumu, eksikDenemeler, fazlaSorular, gecmisRaporu, gidisat, ilkDers, kacanDagilimi, kacDeneme, nedenDokumu, optikKart, sonOrtalama, sureBekleyenler, takvimDurumu, tekrarOnerisi, TEKRAR_ESIGI } from './rapor.js';
import { ARALIK, isAdi, KONU_ISLERI, nedenBekler, onerilecekIs, sureMi, tekCozumYeterMi, konuAnahtari, konuTekrarlari, tekrarDurumu, tekrarListesi, cozdumSonucu, cozemedimSonucu } from './tekrar.js';
import { mesajGonder, say } from './sayac.js';
import { donemOzeti, enUzunSeri, takvimHaftasi, yilOzeti, yilOzetiZamani } from './ozet.js';
import { EN_COK as GUNLUK_EN_COK, GUNLUK, gunlukGidisat, gunlukIsler, gunlukSuresi } from './gunluk.js';
import { EN_KISA_SN, UZUN_SN, odakToplami, sayacYazisi, bransMi, gecenSn } from './odak.js';
import { gununIsleri, seriDurumu, seriKaydi } from './seri.js';
import { ATESLER, kutlamaAc, sahneCiz } from './maskot.js';
import { ALANLAR, BITIS, CEVAP, derssizGun, dondur as programiDondur, gecikenHafta, gunEkle, haftaKur, haftayiToparla, konuDurumu, konuIsaretle, okulYili, oneAl, oneAlinacaklar, programDersleri, programDurumu, programGunu, programTurleri, sinifiGuncelle, siradakiKonu, takvimiYansit, tekrarlariEkle, siralamadanNet, SIRALAMA_YILI, yerelGun, calismaGunu, GUN_SONU_SAAT, yetmeyenDenemeGunleri, yukAyarla, zorDersler } from './program.js';

const ana = document.getElementById('ana');

// Ayarlar'ın en altında görünür; her güncellemede sw.js'teki ONBELLEK ile birlikte artırılır.
const SURUM = '1.120';

// AI yalnızca Gemini anahtarı girilmiş cihazda görünür (Gemini şartları 18 yaş altının kullanacağı uygulamayı
// yasaklıyor). Anahtarı olmayan kullanıcı AI ve API ile ilgili hiçbir şey görmez. Her sayfa açılışında okunur.
let aiVar = false;
// Sorunun yanında gösterilecek nedenler; dikkat ve süre AI'sızken yalnızca önceden seçilmişse görünür
const nedenler = (secili = '') => HATA_TURLERI.filter((h) => aiVar || !h.sayiyla || h.kod === secili);
// Depolaması dolu ya da kapalı tarayıcıda yazılamaz; bunlar yalnızca kolaylık, düğmeler yine çalışsın
function yerelYaz(ad, deger) {
  try { localStorage.setItem(ad, deger); } catch (e) { console.warn(e); }
}
const AI_AYARI = 'aiAyari'; // localStorage: sürüm yazısına 7 kez dokununca Ayarlar'daki bölüm açılır
const GERI_BILDIRIM = 'https://ig.me/m/optikkaydi'; // Instagram'da bu hesaba mesaj ekranını açar
// localStorage: anahtar silinmeden ücretsiz (AI'sız) hali denemek için. AI kullanan her yer anahtarı buradan okur.
const UCRETSIZ_DENE = 'ucretsizDene';
const aiAnahtari = async () => (localStorage.getItem(UCRETSIZ_DENE) ? '' : (await db.ayarGetir('geminiAnahtar')) ?? '');

// ---- Yardımcılar ----

// Kullanıcının yazdığı metni sayfaya güvenle koymak için
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
}

// Tek çizgi kalınlığında simgeler (yazıyla aynı renk ve boyda)
const SIMGELER = {
  oynat: ['<path d="M8 5.2v13.6L19 12z"/>', true],
  buyut: ['<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/>'],
  onay: ['<path d="M5 12.5l4.5 4.5L19 7.5"/>'],
  sag: ['<path d="M9 5l7 7-7 7"/>'],
  sol: ['<path d="M15 5l-7 7 7 7"/>'],
  asagi: ['<path d="M6 9.5l6 6 6-6"/>'],
  yukari: ['<path d="M12 19V5.5M6 11l6-6 6 6"/>'],
  kamera: ['<path d="M4 8h3.2l1.6-2.5h6.4L16.8 8H20a1 1 0 0 1 1 1v9.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.2" r="3.4"/>'],
  sayfa: ['<path d="M6 3.5h8.5L19 8v12.5H6zM14.5 3.5V8H19M9 12h7M9 16h5"/>'],
  galeri: ['<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="8.8" cy="9.6" r="1.6"/><path d="M4 17l5-4.5 3.5 3 3.5-4 4.5 4.5"/>'],
  // Nedenler: ad, HATA_TURLERI'ndeki kod
  bilgi: ['<path d="M12 6.5C10 5 7 4.5 3.5 5v13.5c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5zM12 6.5V20"/>'],
  anlamadim: ['<path d="M8 8.5a4 4 0 1 1 5.7 3.6c-1.1.6-1.7 1.3-1.7 2.9M12 19.5v.01"/>'],
  dikkat: ['<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>'],
  sure: ['<circle cx="12" cy="13" r="8"/><path d="M12 8.5V13l3 2M9.5 2.5h5"/>'],
};
function simge(ad) {
  const [cizim, dolu] = SIMGELER[ad];
  return `<svg class="simge${dolu ? ' dolu' : ''}" viewBox="0 0 24 24" aria-hidden="true">${cizim}</svg>`;
}

// Optik formdaki gibi: bir bölümün bütün soruları, satırda 40. Önce doğrular, sonra yanlışlar, sonra boşlar
// (soruların kitapçıktaki yeri bilinmiyor). Bölümler aynı ölçüde çizilir; uzunluk soru sayısını gösterir.
function optikCiz(b) {
  const toplam = b.d + b.y + b.b;
  const sutun = Math.min(40, toplam);
  if (!sutun) return '';
  let balonlar = '';
  for (let i = 0; i < toplam; i++) {
    const tur = i < b.d ? 'd' : i < b.d + b.y ? 'y' : 'b';
    balonlar += `<circle class="optik-${tur}" cx="${(i % 40) * 8 + 4}" cy="${Math.floor(i / 40) * 8 + 4}" r="${tur === 'b' ? 2.6 : 3.1}"/>`;
  }
  return `<svg viewBox="0 0 ${sutun * 8} ${Math.ceil(toplam / 40) * 8}" style="width:${sutun / 40 * 100}%"
    role="img" aria-label="${b.d} doğru, ${b.y} yanlış, ${b.b} boş">${balonlar}</svg>`;
}

// Çalışma günü: gece GUN_SONU_SAAT'e (04:00) kadar önceki gün sayılır (program.js calismaGunu)
const bugun = () => calismaGunu();

function tarihYaz(iso) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('tr-TR', {
    day: 'numeric', month: 'long', year: 'numeric',
  });
}

// "20 Aralık"; başka yılınsa yılı da yazılır
function gunYaz(iso) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('tr-TR', {
    day: 'numeric', month: 'long', ...(iso.slice(0, 4) !== bugun().slice(0, 4) && { year: 'numeric' }),
  });
}

function sinavAdi(tur) {
  return SINAVLAR[tur]?.ad ?? tur;
}
const sinavKisa = (tur) => SINAVLAR[tur]?.kisa ?? tur;

// ---- Üst çubuk ve alt menü ----

// Telefonun durum çubuğu sayfanın zeminiyle aynı renkte olsun
function durumCubugu() {
  const koyu = document.documentElement.dataset.tema === 'koyu' || document.body.classList.contains('kaydir-sayfasi') || !!document.querySelector('dialog.seri-kutla');
  document.querySelector('meta[name="theme-color"]').content =
    koyu ? '#000000' : document.documentElement.dataset.sayfa === 'hosgeldin' ? '#ffffff' : '#f1f4fb';
}
window.addEventListener('tema', durumCubugu);

// Sayfa başlığını ve (varsa) geri düğmesini üst çubuğa yazar. sag: sağ köşedeki bağlantı.
function ustCubuk(baslik, geri = null, sag = null) {
  document.getElementById('ustBaslik').textContent = baslik;
  const geriDugme = document.getElementById('ustGeri');
  geriDugme.hidden = !geri;
  if (geri) geriDugme.href = geri;
  const sagYer = document.getElementById('ustSag');
  sagYer.innerHTML = sag ? `<a href="${esc(sag.href)}">${esc(sag.yazi)}</a>` : '';
  // Dört ana sekmede başlık büyük ve sola yaslı
  const buyuk = !geri && !sag;
  document.querySelector('.ust').classList.toggle('buyuk', buyuk);
  document.querySelector('.ust').classList.toggle('marka', baslik === 'Optik Kaydı'); // sekme değil: hoş geldin ve açılmakta olan sayfa
  durumCubugu();
  document.title = baslik === 'Optik Kaydı' ? baslik : `${baslik} · Optik Kaydı`;
}

const SEKME_ADLARI = { '': 'Denemeler', bugun: 'Bugün', gecmis: 'Geçmiş', ayarlar: 'Ayarlar' };
const SEKMELER = { bugun: 'bugun', tekrar: 'bugun', sorular: 'bugun', takvim: 'bugun', program: 'bugun', gunluk: 'bugun', odak: 'bugun', ekstra: 'bugun', ozet: 'bugun', '': 'denemeler', yeni: 'denemeler', deneme: 'denemeler', duzenle: 'denemeler', kart: 'denemeler',
  soru: 'denemeler', nedenler: 'denemeler', rapor: 'denemeler', gecmis: 'gecmis', ayarlar: 'ayarlar', gizlilik: 'ayarlar' };

function sekmeSec(sayfa) {
  document.querySelectorAll('.alt-menu a').forEach((a) => {
    if (a.dataset.sekme === SEKMELER[sayfa]) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

// ---- Sayfa yönlendirme (#/..., #/yeni, #/deneme/ID ...) ----

let yerindeKal = false;
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-yerinde]');
  if (a && a.hash !== location.hash) yerindeKal = true; // seçili olana dokununca sayfa değişmez
});

// Sayfalar sırayla çizilir: hızlı geçişte yavaş yüklenen eski sayfa, yenisinin üstüne yazmasın.
// Arada kalan geçişler atlanır, her zaman en son adres çizilir.
let cizimSirasi = Promise.resolve();
let sonGecis = 0;
function yonlendir() {
  const no = ++sonGecis;
  cizimSirasi = cizimSirasi.then(() => (no === sonGecis ? sayfayiCiz() : undefined));
  return cizimSirasi;
}

function cizilemedi(e) {
  console.error(e);
  ana.innerHTML = `<section class="kutu"><h2>Bir şeyler ters gitti</h2>
    <p class="hata kucuk">${e instanceof DOMException ? 'Telefonunun kayıt alanı açılamadı. Uygulamayı kapatıp yeniden aç.' : esc(e.message)}</p>
    <div class="satir"><button class="buton birincil" type="button" data-yenile>Yeniden dene</button>
      <button class="buton" type="button" data-bildir>Bize bildir</button></div>
    <p class="soluk kucuk" role="status">Bildirirsen yalnızca bu hata, hangi sayfada çıktığı, sürüm ve tarayıcının adı gelir.</p></section>`;
  ana.querySelector('[data-yenile]').addEventListener('click', () => location.reload());
  const dugme = ana.querySelector('[data-bildir]');
  const durum = ana.querySelector('[role=status]');
  dugme.addEventListener('click', async () => {
    dugme.disabled = true;
    durum.textContent = 'Gönderiliyor…';
    try {
      await mesajGonder(hataYazisi(e), SURUM);
      durum.textContent = 'Bize ulaştı, teşekkürler.';
    } catch {
      dugme.disabled = false;
      durum.innerHTML = `Gönderilemedi. İnternetine bakıp yeniden dene ya da <a href="${GERI_BILDIRIM}" target="_blank" rel="noopener">Instagram'dan yaz</a>.`;
    }
  });
}
// Adresin yalnızca sayfa adı gider, kayıt numarası gitmez
const hataYazisi = (e) => `HATA ${e.name}: ${e.message}\nSayfa: ${acikSayfa() || 'denemeler'}\n${String(e.stack ?? '').replace(/https?:\/\/[^\s)]*\//g, '').slice(0, 300)}\n${navigator.userAgent}`.slice(0, 800);

// Açık sayfanın kendini yeniden çizmesi de sıraya girer: bu arada başka sayfaya geçildiyse üstüne yazılmaz
function yerindeCiz(ciz) {
  const adres = location.hash;
  cizimSirasi = cizimSirasi.then(() => (location.hash === adres ? ciz() : undefined)).catch(cizilemedi);
  return cizimSirasi;
}

// Bir düğmenin kaydı telefona yazılamadıysa (yer dolu gibi) sessiz kalınmaz: nedeni söylenir, sayfa kayıtlı hâliyle yeniden çizilir
window.addEventListener('unhandledrejection', (e) => {
  if (!e.reason?.yazilamadi) return;
  e.preventDefault();
  console.warn(e.reason);
  document.getElementById('yazilamadi')?.remove();
  document.body.insertAdjacentHTML('beforeend', `<div id="yazilamadi" role="alert"><p>${esc(e.reason.message)}</p><button class="buton" type="button">Tamam</button></div>`);
  const kutu = document.getElementById('yazilamadi');
  kutu.querySelector('button').addEventListener('click', () => kutu.remove());
  if (!['yeni', 'duzenle', 'program', 'gunluk', 'ekstra', 'ayarlar'].includes(acikSayfa()) && !document.querySelector('dialog[open]')
    && !document.activeElement?.matches('input, textarea')) yerindeCiz(sayfayiCiz);
});

// Bugün'deki "Devam et": yarım kalan fotoğrafların kesme ekranı doğrudan açılır. Fotoğraf kalmadıysa false
function yarimaDevam() {
  const dugme = document.querySelector('#yarimFoto [data-devam]');
  dugme?.click();
  return !!dugme;
}

async function sayfayiCiz() {
  const adres = location.hash;
  const [sayfa, id, ek] = adres.replace(/^#\/?/, '').split('/');
  // Filtre gibi aynı sayfada kalan bağlantılarda (data-yerinde) kaydırma yeri korunur
  if (!yerindeKal) window.scrollTo(0, 0);
  yerindeKal = false;
  urlleriBirak();
  sekmeSec(sayfa);
  document.documentElement.dataset.sayfa = sayfa || 'denemeler'; // sayfaya göre zemin ve başlık (style.css)
  // Soru sayfasında altta Önceki/Sonraki çubuğu var; alt menü gizlenir
  document.body.classList.remove('kaydir-sayfasi');
  document.body.classList.toggle('soru-sayfasi', ['soru', 'nedenler', 'hosgeldin', 'ornek'].includes(sayfa));
  ustCubuk(SEKME_ADLARI[sayfa] ?? 'Optik Kaydı');
  try {
    aiVar = !!(await aiAnahtari());
    switch (sayfa) {
      case '':
        return await anaSayfa();
      case 'hosgeldin':
        return hosgeldinSayfasi();
      case 'ornek':
        return ornekSayfasi();
      case 'gizlilik':
        return await gizlilikSayfasi(id);
      case 'bugun':
        return await bugunSayfasi();
      case 'yeni':
        // Takvimden gelen denemenin tarihi, türü ve adı hazır gelir
        return denemeFormu(undefined, 0, id && (await db.denemeTakvimi()).find((x) => x.id === id));
      case 'deneme':
        await denemeDetay(id);
        // Bugün'deki "Ekle": soru ekleme bölümüne iner; adres sonra sade haline döner
        // Son sorudaki "Bitti": konu tekrarı listesine iner
        // Çizilirken başka sayfaya dokunulduysa adres geri alınmaz
        if (['ekle', 'devam', 'konular'].includes(ek) && location.hash === adres) {
          history.replaceState(null, '', `#/deneme/${id}`);
          if (ek !== 'devam' || !yarimaDevam()) document.getElementById(ek === 'konular' ? 'konuTekrar' : 'soruBolumu')?.scrollIntoView();
        }
        return;
      case 'kart':
        return await optikKartSayfasi(id);
      case 'duzenle':
        return await denemeDuzenle(id);
      case 'soru':
        return await soruSayfasi(id);
      case 'nedenler':
        return await nedenlerSayfasi(id);
      case 'rapor':
        return await raporSayfasi(id);
      case 'gecmis':
        return await gecmisSayfasi(id, ek);
      case 'ozet':
        return await (id === 'yil' ? yilOzetiSayfasi() : ozetSayfasi(id));
      case 'tekrar':
        return await tekrarSayfasi(id);
      case 'sorular':
        await testSorulariSayfasi();
        if ((id === 'konular' || id === 'devam') && location.hash === adres) {
          history.replaceState(null, '', '#/sorular');
          if (id === 'konular' || !yarimaDevam()) document.getElementById(id === 'konular' ? 'konuTekrar' : 'soruBolumu')?.scrollIntoView();
        }
        return;
      case 'takvim':
        return await takvimSayfasi();
      case 'program':
        return await programSayfasi();
      case 'gunluk':
        return await gunlukSayfasi();
      case 'odak':
        return await odakSayfasi();
      case 'ekstra':
        return await ekstraSayfasi();
      case 'ayarlar':
        return id === 'gelismis' ? await gelismisSayfasi() : await ayarlarSayfasi();
      default:
        location.hash = '#/';
    }
  } catch (e) {
    cizilemedi(e);
  } finally {
    bugunRozeti();
  }
}

// Alt menüdeki Bugün sekmesinde kalan iş sayısı plandaki işler, bugün tekrar varsa o,
// bir de yarım kalanlar: sonucu girilmemiş, soruları eklenmemiş, süresi yetmeyenleri çözülmemiş ya da nedeni seçilmemiş denemeler
async function bugunRozeti() {
  try {
    const sorular = await db.hepsi('sorular');
    const { fotolu, girilmeyen, eklenmemis, sureli, nedensiz } = await eksikleriOku(sorular);
    const { yapilacak, program, seriGirdisi } = await planOku();
    await seriOku(seriGirdisi); // uygulama hangi sayfada açılırsa açılsın günün işleri yazılsın
    const n = yapilacak.length + (program.haftaSor ? 1 : 0) + (!program.donuk && tekrarListesi(sorular, await tekrarKonulari()).bugun.length ? 1 : 0)
      + fotolu.length + girilmeyen.length + eklenmemis.length + sureli.length + nedensiz.length;
    const r = document.getElementById('bugunSayi');
    r.textContent = n > 99 ? '99+' : String(n);
    r.hidden = n === 0;
    r.closest('a').setAttribute('aria-label', n ? `Bugün, ${n} iş kaldı` : 'Bugün');
  } catch { /* rozet olmasa da olur */ }
}

// ---- İlk açılış ve ana ekrana ekleme ----

const TANITIM = 'tanitimGoruldu'; // localStorage: ilk açılış ekranı bir kez geçildi

// Hiç verisi olmayan cihazda uygulama tanıtımla açılır
async function ilkAcilisMi() {
  if (localStorage.getItem(TANITIM) || taslakOku() || (await db.ayarGetir('bulut')) || (await hesap.durum())) return false;
  return !(await db.hepsi('denemeler')).length && !(await db.hepsi('sorular')).length;
}

const kuruluMu = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
// Instagram gibi uygulamaların kendi tarayıcısı: ana ekrana ekleyemez, verisi asıl tarayıcıdan ayrıdır
const icTarayici = /Instagram|FBAN|FBAV|TikTok|musical_ly|Bytedance|; wv\)/i.test(navigator.userAgent);
// iPad kendini Mac gibi tanıtır; dokunmatik oluşundan anlaşılır
const iosMu = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const kurulumGerek = () => !kuruluMu() && (iosMu || /Android/.test(navigator.userAgent));

let kurIstegi = null; // Chrome'un ekleme penceresi; yalnızca bir kez açılabilir
let kuruldu = false;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  kurIstegi = e;
  kurulumCiz();
});
window.addEventListener('appinstalled', () => {
  kurIstegi = null;
  kuruldu = true;
  kurulumCiz();
});

const kurulumAlani = () => (kurulumGerek() ? '<section class="kutu" id="kurulum"></section>' : '');

// kutu: içinde .site-adresi ve [data-kopyala] düğmesi olan kutu
const adresiKopyala = (kutu) => kutu.querySelector('[data-kopyala]')?.addEventListener('click', async (e) => {
  const dugme = e.currentTarget;
  try {
    await navigator.clipboard.writeText(kutu.querySelector('.site-adresi').textContent);
    dugme.textContent = 'Kopyalandı';
  } catch {
    getSelection().selectAllChildren(kutu.querySelector('.site-adresi'));
    dugme.textContent = 'Adrese basılı tut';
  }
});

function kurulumCiz() {
  const kutu = document.getElementById('kurulum');
  if (!kutu) return;
  // Ayarlar'da (Yedek al düğmesi orada): iPhone'da ana ekrandaki uygulama ve başka tarayıcı buradaki verileri görmez
  const tasi = document.getElementById('yedekAl')
    ? '<p><b>Burada deneme girdiysen</b> verilerin oraya kendiliğinden geçmez: önce aşağıdan <b>Yedek al</b>, sonra orada Ayarlar\'dan <b>Yedekten geri yükle</b>.</p>' : '';
  const adimlar = (l) => `<ol class="adimlar">${l.map((x) => `<li>${x}</li>`).join('')}</ol>`;
  if (kuruldu) {
    kutu.innerHTML = '<h3>Ana ekrana eklendi</h3><p role="status">Bu sayfayı kapat, uygulamayı ana ekrandaki simgesinden aç.</p>';
    const basla = document.querySelector('[data-basla="#/yeni"]');
    if (basla) basla.textContent = 'Burada devam et';
  } else if (icTarayici) {
    const adres = location.origin + location.pathname;
    kutu.innerHTML = `<h3>Önce ${iosMu ? "Safari'de" : "Chrome'da"} aç</h3>
      <p>Bu sayfa başka bir uygulamanın içinde açıldı. Burada girdiğin denemeler kaybolabilir.</p>
      <p>Köşedeki menüden tarayıcıda aç ya da adresi kopyalayıp ${iosMu ? "Safari'ye" : "Chrome'a"} yapıştır:</p>
      <p class="site-adresi">${esc(adres)}</p>
      ${tasi}
      <button class="buton birincil genis" type="button" data-kopyala>Adresi kopyala</button>`;
    adresiKopyala(kutu);
  } else if (iosMu) {
    kutu.innerHTML = `<h3>Önce ana ekrana ekle</h3>
      <p>Eklemezsen iPhone girdiğin denemeleri silebilir.</p>
      ${tasi}
      ${adimlar(['<b>Paylaş</b>\'a dokun (yukarı oklu kutu); göremiyorsan önce üç noktaya.',
        '<b>Ana Ekrana Ekle</b>\'yi seç.', 'Ana ekrandaki <b>Optik Kaydı</b>\'ndan başla.'])}`;
  } else {
    kutu.innerHTML = `<h3>Ana ekrana ekle</h3>
      <p>Uygulama gibi açılır, internet yokken de çalışır.</p>
      ${kurIstegi ? '<button class="buton birincil genis" type="button" id="kur">Ana ekrana ekle</button>'
        : adimlar(['Tarayıcının menüsünü aç.', '<b>Ana ekrana ekle</b>\'yi ya da <b>Uygulamayı yükle</b>\'yi seç.'])}
      ${hatirlatma.samsungMu ? '<p class="soluk kucuk">Hatırlatma istiyorsan bu siteyi Chrome\'da açıp oradan ekle: Samsung Internet\'ten eklenince telefon bildirim izni sormayabiliyor.</p>' : ''}`;
    document.getElementById('kur')?.addEventListener('click', async () => {
      const istek = kurIstegi;
      kurIstegi = null;
      await istek.prompt();
      if ((await istek.userChoice).outcome !== 'accepted') kurulumCiz();
    });
  }
}

// iPhone'da ana ekrandaki uygulamanın, uygulama içi tarayıcıda da asıl tarayıcının verisi ayrıdır: orada başlamadan eklenmeli
const onceEklenmeli = () => kurulumGerek() && (iosMu || icTarayici);

function hosgeldinSayfasi() {
  const adimlar = [
    ['Denemeni gir', 'Doğru ve yanlış sayılarını yaz.'],
    ['Yapamadığın soruları ekle', 'Fotoğrafını çek, konusunu seç.'],
    ['Eksiğini gör', 'Net kaybettiren konuların çıkar, soruları yeniden çözersin.'],
  ];
  const onceEkle = onceEklenmeli();
  ustCubuk('Optik Kaydı');
  ana.innerHTML = `
    <section class="bugun-alan"><p class="hosgeldin-soz">Netini en çok hangi konular götürüyor?</p></section>
    <section class="kutu">
      <ol class="hosgeldin-adimlar">${adimlar.map(([ad, yazi], i) => `<li><span aria-hidden="true">${balon(i + 1)}</span>
        <div><b>${ad}</b><p class="soluk">${yazi}</p></div></li>`).join('')}</ol>
    </section>
    ${onceEkle ? kurulumAlani() : ''}
    <button class="buton ${onceEkle ? '' : 'birincil'} genis" type="button" data-basla="#/yeni">${onceEkle ? 'Şimdilik burada başla' : 'İlk denemeni gir'}</button>
    <a class="buton genis hosgeldin-ornek" href="#/ornek">Örnek bir rapora bak</a>
    <p class="hosgeldin-gec"><button class="baglanti-dugme" type="button" data-basla="#/">Önce uygulamaya bak</button></p>
    ${hesap.GOOGLE_KIMLIK && hesap.HERKESE_ACIK ? '<p class="hosgeldin-gec"><button class="baglanti-dugme" type="button" data-basla="#/ayarlar">Hesabım var, giriş yap</button></p>' : ''}
    <p class="soluk kucuk hosgeldin-gec">Üyelik gerekmez. Denemelerin ve fotoğrafların bu cihazda durur. <a href="#/gizlilik/tanitim">Gizlilik</a></p>
    ${onceEkle ? '' : kurulumAlani()}`;
  kurulumCiz();
  ana.querySelectorAll('[data-basla]').forEach((d) => d.addEventListener('click', () => {
    yerelYaz(TANITIM, '1');
    location.replace(d.dataset.basla); // geri tuşu tanıtıma dönmesin
  }));
}

// İlk açılıştaki örnek: uygulamanın gerçek raporu, uydurma bir denemeyle. Hiçbir şey kaydedilmez.
function ornekSayfasi() {
  const deneme = { id: 'ornek', tur: 'TYT', dikkat: 3, sure: 0, bolumler: [
    { ad: 'Türkçe', soru: 40, d: 36, y: 4, b: 0 }, { ad: 'Temel Matematik', soru: 40, d: 32, y: 6, b: 2 }, { ad: 'Fizik', soru: 7, d: 6, y: 0, b: 1 }] };
  const sorular = [['Matematik', 'Üslü Sayılar', 'yanlis', 'bilgi', 3], ['Türkçe', 'Paragraf', 'yanlis', 'anlamadim', 2], ['Matematik', 'Fonksiyonlar', 'bos', 'bilgi', 2],
    ['Matematik', 'Hareket Problemleri', 'yanlis', 'anlamadim', 1], ['Türkçe', 'Yazım Kuralları', 'yanlis', 'bilgi', 1], ['Fizik', 'Elektrostatik', 'bos', 'bilgi', 1]]
    .flatMap(([ders, konu, durum, hataTuru, kac]) => Array.from({ length: kac }, () => ({ denemeId: 'ornek', ders, konu, durum, hataTuru })));
  ustCubuk('Örnek rapor', '#/hosgeldin');
  const once = onceEklenmeli();
  ana.innerHTML = `<p class="soluk deneme-ust">Bu uydurma bir TYT denemesi. Seninkini girince rapor böyle çıkar.</p>
    ${raporIcerigi(deneme, sorular)}
    <div class="ornek-alt"><button class="buton birincil genis" type="button">${once ? 'Başlamaya dön' : 'Kendi denemeni gir'}</button></div>`;
  ana.querySelector('.ornek-alt button').addEventListener('click', () => {
    if (!once) yerelYaz(TANITIM, '1');
    location.replace(once ? '#/hosgeldin' : '#/yeni');
  });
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

  const denemeSorulari = new Map();
  const sorular = await db.hepsi('sorular');
  for (const s of sorular) {
    if (!denemeSorulari.has(s.denemeId)) denemeSorulari.set(s.denemeId, []);
    denemeSorulari.get(s.denemeId).push(s);
  }

  const liste = denemeler.map((d) => {
    const t = toplamlar(d);
    const { eklenen, beklenen } = eklemeDurumu(d, denemeSorulari.get(d.id) ?? []);
    const soruSatiri = beklenen
      ? `<div class="kart-sorular ${eklenen ? '' : 'eksik'}">${eklenen
        ? `Yapamadığın ${beklenen} sorudan ${Math.min(eklenen, beklenen)} tanesi eklendi`
        : `Yapamadığın ${beklenen} soru henüz eklenmedi`}</div>`
      : '';
    const ozet = listeOzeti(d).map((b) => `<div class="optik-satir"><span>${esc(b.kisa ?? b.ad)}</span>${optikCiz(b)}
      <b>${sayiYaz(netHesapla(b.d, b.y))}</b></div>`).join('');
    return `
      <a class="kart deneme-kart" href="#/deneme/${esc(d.id)}">
        <div class="kart-ust">
          <span class="kart-tur">${esc(sinavKisa(d.tur))}</span>
          <span class="soluk">${gunYaz(d.tarih)}</span>
        </div>
        ${d.ad ? `<div class="kart-ad">${esc(d.ad)}</div>` : ''}
        <div class="kart-net"><strong>${sayiYaz(t.net)}</strong> <span class="gizli-yazi">net</span> ${degisimYaz(degisim.get(d.id))}</div>
        ${d.siralama ? `<div class="kart-siralama">Sıralama <b>${siralamaYaz(d)}</b></div>` : ''}
        <div class="optik">${ozet}</div>
        ${soruSatiri}
      </a>`;
  }).join('');

  // Yedek hatırlatması: en az 3 deneme varsa ve hiç ya da 14 günden uzun süredir yedek alınmadıysa
  const sonYedek = await db.ayarGetir('sonYedek');
  // Otomatik kayıt çalışıyorsa gerek yok; kullanıcının düzeltmesi gereken bir sorun varsa o yazılır
  const b = await db.ayarGetir('bulut');
  const h = await hesap.durum();
  const calisiyor = (x) => x?.son && (!x.hata || gunFarki(x.son) < YEDEK_HATIRLATMA_GUN);
  const bulutTamam = calisiyor(b) || (h?.oturum && calisiyor(h));
  let hatirlatma = '';
  if (b?.cakisma || b?.hata?.kalici) {
    hatirlatma = `<a class="kart yedek-hatirlatma" href="#/ayarlar/gelismis">
      <b>Otomatik kayıt durdu.</b>
      ${b.cakisma ? 'Bulutta başka bir cihazın verisi var.' : esc(b.hata.mesaj)} Ayarlar'dan düzelt.</a>`;
  } else if ((h?.oturum && h.soru) || h?.hata?.kalici) {
    hatirlatma = `<a class="kart yedek-hatirlatma" href="#/ayarlar">
      <b>Hesabına kayıt durdu.</b>
      ${h.soru ? 'Bu cihazdaki denemelerin ne olacağını seçmen gerekiyor.' : esc(h.hata.mesaj)} Ayarlar'dan bak.</a>`;
  } else if (!bulutTamam && denemeler.length >= 3 && (!sonYedek || gunFarki(sonYedek) >= YEDEK_HATIRLATMA_GUN)) {
    hatirlatma = `<a class="kart yedek-hatirlatma" href="#/ayarlar">
      <b>${sonYedek ? `Son yedeğin ${gunFarki(sonYedek)} gün önce.` : 'Henüz yedek almadın.'}</b>
      Verilerin yalnızca bu telefonda duruyor. Ayarlar'dan yedek al.</a>`;
  }

  const kart = optikKart(denemeler, sorular);

  ustCubuk('Denemeler');
  await girisDugmesi();
  ana.innerHTML = `
    <section id="vitrin"></section>
    ${denemeler.length ? optikKartHtml(kart) : ''}
    ${duzeltilenKutusu(duzeltilenler(denemeler, sorular))}
    ${hatirlatma}
    ${geriBildirimSorulsunMu(denemeler.length) ? geriBildirimKutusu(false) : ''}
    ${denemeler.length ? `<h2 class="baslik">Denemelerin</h2>${liste}` : ''}
  `;
  vitrinCiz(denemeler);
  if (denemeler.length) kartPaylasBagla(kart);
  geriBildirimBagla(denemeler.length);
}

function duzeltilenKutusu(liste) {
  if (!liste.length) return '';
  return `<section class="kutu duzelttin"><h2>${liste.length > 1 ? 'Bunları düzelttin' : 'Bu konuyu düzelttin'}</h2>
    <ul>${liste.slice(0, 3).map((x) => `<li>${simge('onay')}<div><b>${esc(x.konu)}</b>
      <span class="soluk kucuk">${esc(sinavAdi(x.tur))}: ${x.kacan} denemede takılmıştın, sonraki ${x.temiz} denemede hiç takılmadın</span></div></li>`).join('')}</ul>
  </section>`;
}

// Arada bir sorulan soru: ilk kez 3. denemeden sonra, sonra en az 45 gün ve 8 deneme arayla. Aynı kutu Ayarlar'da hep durur.
const GERI_BILDIRIM_SORULDU = 'geriBildirimSoruldu'; // localStorage: { gun, sayi }
function geriBildirimSorulsunMu(sayi) {
  let son = null;
  try { son = JSON.parse(localStorage.getItem(GERI_BILDIRIM_SORULDU)); } catch { /* bozuksa hiç sorulmamış say */ }
  return sayi >= 3 && (!son || (sayi - son.sayi >= 8 && gunFarki(son.gun) >= 45));
}

const instagramDugmesi = `<a class="buton" href="${GERI_BILDIRIM}" target="_blank" rel="noopener">Instagram'dan yaz</a>`;
const geriBildirimKutusu = (ayarlarda) => `<section class="kutu" id="geriBildirim">
    ${ayarlarda ? '<h3><label for="geriBildirimYazi">Sorun mu var, önerin mi?</label></h3>' : '<h2><label for="geriBildirimYazi">Uygulamada en çok ne olsun isterdin?</label></h2>'}
    <textarea class="uzayan" id="geriBildirimYazi" rows="3" maxlength="800" placeholder="${ayarlarda ? 'Ne oldu ya da ne olsun isterdin? Sorunsa telefonunun modelini de yaz' : 'Eksik bulduğun, sevmediğin ya da istediğin bir şey'}"></textarea>
    <p class="soluk kucuk" role="status">Yazın adın olmadan bize gelir.${ayarlarda ? " Cevap istiyorsan Instagram'dan yaz." : ''}</p>
    <div class="satir"><button class="buton birincil" type="button" data-gonder>Gönder</button>
      ${ayarlarda ? instagramDugmesi : '<button class="buton" type="button" data-kapat>Şimdi değil</button>'}</div>
  </section>`;

let geriBildirimYazisi = ''; // sayfa yeniden çizilince yazılan kaybolmasın
let geriBildirimGidiyor = false; // sayfa değişip dönülünce aynı yazı ikinci kez gönderilmesin
function geriBildirimBagla(sayi) {
  const kutu = document.getElementById('geriBildirim');
  if (!kutu) return;
  const yazi = kutu.querySelector('textarea');
  const bilgi = kutu.querySelector('[role=status]');
  // Beklerken sayfa yeniden çizilmiş olabilir; sonuç o an ekranda olan kutuya yazılır
  const durum = (html) => { const p = document.querySelector('#geriBildirim [role=status]'); if (p) p.innerHTML = html; };
  if (geriBildirimGidiyor) durum('Gönderiliyor…');
  yazi.value = geriBildirimYazisi;
  yazi.addEventListener('input', () => { geriBildirimYazisi = yazi.value; });
  const soruldu = () => yerelYaz(GERI_BILDIRIM_SORULDU, JSON.stringify({ gun: bugun(), sayi }));
  kutu.querySelector('[data-gonder]').addEventListener('click', async () => {
    if (geriBildirimGidiyor) return;
    const metin = yazi.value.trim();
    if (!metin) {
      bilgi.textContent = 'Önce bir şey yaz.';
      return yazi.focus();
    }
    geriBildirimGidiyor = true;
    durum('Gönderiliyor…');
    try {
      await mesajGonder(metin, SURUM);
      soruldu();
      const simdiki = document.getElementById('geriBildirim');
      if (geriBildirimYazisi.trim() !== metin) durum('Bize ulaştı, teşekkürler.'); // beklerken yazılan yeni şey silinmez
      else {
        geriBildirimYazisi = '';
        // Yazı alanının yerini tik alır; kutu aynı boyda kalır ki sayfa zıplamasın. Sayfa yeniden açılınca alan geri gelir
        if (simdiki) {
          simdiki.style.minHeight = `${simdiki.offsetHeight}px`;
          simdiki.querySelector('textarea').value = '';
          simdiki.classList.add('gonderildi');
          durum(`${simge('onay')}<b>Bize ulaştı, teşekkürler!</b>`);
        }
      }
    } catch {
      durum(`Gönderilemedi, yazın duruyor. İnternetine bakıp yeniden dene ya da <a href="${GERI_BILDIRIM}" target="_blank" rel="noopener">Instagram'dan yaz</a>.`);
    } finally {
      geriBildirimGidiyor = false;
    }
  });
  kutu.querySelector('[data-kapat]')?.addEventListener('click', () => {
    soruldu();
    kutu.remove();
  });
}

// Bugün ve Denemeler'in sağ üstü: giriş yapılmamışsa Ayarlar'daki hesap kutusuna götürür (neyin kaydedildiği orada yazıyor)
async function girisDugmesi() {
  if (!(await hesapGorunur()) || (await hesap.durum())?.oturum) return;
  document.getElementById('ustSag').innerHTML = '<a class="buton birincil ust-giris" href="#/ayarlar">Giriş yap</a>';
}

// ---- Bugün: koçun planı (gizli depodaki plan.json) ve tekrar soruları ----

// Plan, haftalık program, kullanıcının yazdığı konu tekrarları ve biten görevler. Önceki günlerden kalan işler önce gelir:
// videolar sırayla izleniyor. Kullanıcının yazdıkları (kendi: true) plandakilerden sonra gelir.
// Okumalar aynı anda: iPhone'da her biri 15 ms sürüyor, Bugün bunları çok kez okuyor
const kocPlani = async () => {
  const [bagli, plan] = await Promise.all([db.ayarGetir('bulut'), db.ayarGetir('plan')]);
  return (bagli && plan) || null;
};
// Yedek koç planı olan cihazda alınmış, plan bu cihaza daha gelmemiş (db.js yedektenYukle)
// Önce işarete bakılır: plan yazılınca silinir (bulut.js planiYenile), tersi sırada ikisi de görülmeyebilir
const planBekliyor = async () => !!(await db.ayarGetir('planBekliyor')) && !(await kocPlani());
// Koç planı olan cihazda haftalık program hiç yokmuş gibi davranır (kullanıcı kararı); kaydı silinmez, plan kalkınca geri gelir
const programKayitlari = async () => {
  const [bekliyor, plan, kayitlar] = await Promise.all([db.ayarGetir('planBekliyor'), kocPlani(), db.program()]);
  return bekliyor || plan ? [] : kayitlar.map((k) => (k.id === CEVAP ? sinifiGuncelle(k, bugun()) : k));
};

// "Geçen haftanın programı nasıldı?" bir gün cevapsız kaldıysa yeni hafta aynı yoğunlukla kurulur. Yazılamazsa false: soru durur
let haftaKuruluyor = null; // rozet ve sayfa aynı anda isterse iki kez kurulmasın
function gecikenHaftayiKur(program, gun) {
  haftaKuruluyor ??= haftayiKur(yukAyarla(program.cevap, 'tam'), {}, gecikenHafta(program, gun))
    .then(() => { haftaNotu = { gun, yazi: 'Yeni haftan kuruldu, yoğunluğu geçen haftayla aynı.' }; return true; })
    .catch((e) => { console.error(e); return false; })
    .finally(() => { haftaKuruluyor = null; });
  return haftaKuruluyor;
}
let haftaBekliyor = false; // cevapsız hafta, hesabın eşitlenmesini bekliyor
window.addEventListener('hesap', () => {
  if (haftaBekliyor && hesap.esitlendi(bugun()) && acikSayfa() !== 'ayarlar' && bosta()) {
    haftaBekliyor = false;
    yonlendir();
  }
});
let haftaNotu = null; // yeni hafta kurulunca o gün Bugün'de yazan tek satır: { gun, yazi }

async function planOku() {
  const gun = bugun();
  const [planYolda, plan, bitenler, kayitlar] = await Promise.all([planBekliyor(), kocPlani(), db.ayarGetir('gorevler'), programKayitlari()]);
  const biten = bitenler ?? {};
  const gunler = [...(plan?.gunler ?? [])].sort((a, b) => a.tarih.localeCompare(b.tarih));
  const bugunBitti = (g) => biten[g.id] && calismaGunu(new Date(biten[g.id].bitti).getTime()) === gun;
  const program = programDurumu(kayitlar, biten, gun);
  // Hesabı olan cihaz önce öteki cihazda yapılanı alır: orada kurulan haftanın üstüne yazmasın, günleri kaçmış saymasın
  haftaBekliyor = !!gecikenHafta(program, gun) && !!(await hesap.durum())?.oturum && !hesap.esitlendi(gun);
  if (!haftaBekliyor && gecikenHafta(program, gun) && await gecikenHaftayiKur(program, gun)) return planOku();
  const kendi = (await db.kendiTekrarlari()).map((g) => {
    const tarih = calismaGunu(new Date(g.eklendi).getTime());
    return { ...g, kendi: true, kalan: tarih < gun ? tarih : null };
  });
  // Program dondurulmuşken yeni iş gösterilmez, öğrencinin ekledikleri dönüşü bekler
  const gunluk = gunlukIsler(await db.gunlukSoru(), biten, gun).filter((g) => biten[g.id] || !(program.donuk || program.dinlenme));
  const bekler = (g) => !!program.donuk && !biten[g.id];
  // Öğrencinin bugün öne aldıkları başa gelir, ötekilerin sırası değişmez
  const sira = await db.ayarGetir('bugunSirasi');
  const one = sira?.gun === gun ? sira.idler : [];
  const yeri = (g) => (one.includes(g.id) ? one.indexOf(g.id) : one.length);
  const buguneKadar = [...gunler.filter((g) => g.tarih <= gun)
    .flatMap((g) => g.gorevler.map((x) => ({ ...x, kalan: g.tarih < gun ? g.tarih : null }))), ...program.bugunku, ...kendi.filter((g) => !bekler(g)), ...gunluk];
  return {
    biten,
    planVar: !!plan || planYolda,
    planYolda,
    program,
    seriGirdisi: { plan, kayitlar, biten, bekle: haftaBekliyor || planYolda }, // plan gelmeden bugün boş sayılıp seri bozulmasın
    bekleyenIs: kendi.filter(bekler).length,
    not: gunler.find((g) => g.tarih === gun)?.not ?? '',
    isler: buguneKadar.filter((g) => !g.kalan || !biten[g.id] || bugunBitti(g)),
    yapilacak: buguneKadar.filter((g) => !biten[g.id]).sort((a, b) => yeri(a) - yeri(b)),
    bitenler: buguneKadar.filter((g) => (g.kalan ? bugunBitti(g) : biten[g.id])),
    sonraki: plan ? gunler.filter((x) => x.tarih > gun) : program.sonraki,
  };
}

// Bugünün işlerini seriye yazar (değiştiyse), serinin durumunu döner. Yazılamazsa null: seri yüzünden Bugün açılmaz olmasın
async function seriOku(girdi) {
  try {
    let liste = await db.seri();
    if (!girdi.bekle && seriKaydi(liste, girdi)) liste = await db.seriGuncelle((l) => seriKaydi(l, girdi));
    return seriDurumu(liste, girdi.biten);
  } catch (e) {
    console.error(e);
    return null;
  }
}

// Konu tekrarı işlerinin durumu (plandakiler, haftalık programdakiler ve kullanıcının yazdıkları)
// sinav verilirse öbür sınavın aynı adlı konusuna eklenen iş sayılmaz (TYT ve AYT Polinomlar); eski işlerde sınav yazmaz
async function konulariOku(sinav) {
  const biten = (await db.ayarGetir('gorevler')) ?? {};
  const kendi = (await db.kendiTekrarlari()).filter((x) => !sinav || !x.sinav || x.sinav === sinav);
  return konuTekrarlari(await kocPlani(), [...kendi, ...programDurumu(await programKayitlari(), biten, bugun()).tekrarlar], biten);
}

// Tekrar listesi için: her soru yalnızca kendi sınavının işlerini bekler
async function tekrarKonulari() {
  const tur = new Map((await db.hepsi('denemeler')).map((d) => [d.id, d.tur]));
  const konular = new Map();
  for (const t of Object.keys(SINAVLAR)) konular.set(t, await konulariOku(t));
  return (s) => konular.get(tur.get(s.denemeId) ?? s.tur) ?? null;
}

function sureYaz(dk) {
  const sa = Math.floor(dk / 60);
  return [sa && `${sa} saat`, dk % 60 && `${dk % 60} dk`].filter(Boolean).join(' ');
}

async function bugunSayfasi() {
  ustCubuk('Bugün');
  await girisDugmesi();
  ana.innerHTML = '<div id="bugunIcerik"></div>';
  await bugunCiz();
  bulut.planiYenile();
}

// Optik formdaki gibi bir balon; dolusu kurşun kalemle karalanmış görünür, her birinin çizgisi başka yöne
const KARALAMA = 'M4 12 16 2 3 18 24 3 4 24 28 6 7 28 30 11 12 30 30 19 19 30 27 25';
const karalamaYonu = (i) => [0, 180, 90, 270, 20][(i * 3) % 5];
function balon(no, dolu, yeni) {
  return `<svg class="balon${yeni ? ' yeni' : ''}" viewBox="0 0 32 32"><circle cx="16" cy="16" r="14"/>${dolu
    ? `<g clip-path="url(#balonKes)"><path pathLength="1" d="${KARALAMA}" transform="rotate(${karalamaYonu(no - 1)} 16 16)"/></g>`
    : `<text x="16" y="20.6">${no}</text>`}</svg>`;
}

// Bugün'de en fazla bu kadar eksik deneme hatırlatılır (eski denemeler sayfayı doldurmasın)
const EKSIK_SINIRI = 3;

// Kullanıcının tamamlaması gerekenler: takvimde günü geçmiş ama girilmemiş denemeler, yapamadığı soruları eklenmemiş denemeler, süresi yetmeyip henüz evde
// çözülmemiş sorular ve neden kaçtığı işaretlenmemiş sorular (nedeni olmayan soru Tekrar'a giremez; fotoğrafsız soru zaten girmez, onda sorulmaz). nedensiz: [{ kaynak, sorular }], en yeni önce; test soruları da dahil
async function eksikleriOku(sorular) {
  const denemeler = await db.hepsi('denemeler');
  const denemeMap = new Map(denemeler.map((d) => [d.id, d]));
  const gruplar = new Map();
  for (const s of sorular.filter((x) => x.foto && nedenBekler(x)).sort((a, b) => a.olusturma - b.olusturma)) {
    const kaynak = kaynakBul(s, denemeMap);
    if (!kaynak) continue;
    const g = gruplar.get(kaynak.id) ?? { sorular: [] };
    g.kaynak = kaynak; // test sorularında tarih en son eklenen soruya göre
    g.sorular.push(s);
    gruplar.set(kaynak.id, g);
  }
  const fotolu = new Map(); // kaynak id → { kaynak, sayi }
  for (const y of await bekleyenYarimlar()) {
    const kaynak = kaynakBul(y, denemeMap);
    if (kaynak) fotolu.set(kaynak.id, { kaynak, sayi: y.dosyalar.length + (fotolu.get(kaynak.id)?.sayi ?? 0) });
  }
  return {
    fotolu: [...fotolu.values()].slice(0, EKSIK_SINIRI),
    girilmeyen: takvimDurumu(await db.denemeTakvimi(), bugun()).gecen.slice(0, EKSIK_SINIRI),
    eklenmemis: eksikDenemeler(denemeler, sorular).filter((x) => !fotolu.has(x.deneme.id)).slice(0, EKSIK_SINIRI)
      .map((x) => ({ ...x, ilk: ilkDers(x.deneme, sorular.filter((s) => s.denemeId === x.deneme.id)) })),
    sureli: sureBekleyenler(denemeler, sorular).slice(0, EKSIK_SINIRI),
    nedensiz: [...gruplar.values()].sort((a, b) => b.kaynak.tarih.localeCompare(a.kaynak.tarih)).slice(0, EKSIK_SINIRI),
  };
}

const denemeAdi = (d) => (d.test ? 'Test soruların' : d.ad || `${sinavAdi(d.tur)} denemesi`);

// Bugün'deki tek "Yarım kalanlar" kutusu: her satır bir denemenin bir eksiği, en önde bozulan serinin işleri (süresi var).
// kapatilan: az önce kapatılan hatırlatma { deneme, alan }. cozulen: az önce süre sonucu yazılan deneme
function yarimKalanlar({ fotolu, girilmeyen, eklenmemis, sureli, nedensiz, oneAlinacak }, kapatilan, cozulen, seriIsleri) {
  const satir = (ad, yol, bilgi, dugme, vazgec = '') => `<li class="gorev">
      <div class="gorev-yazi"><a class="gorev-ad" href="${yol}">${ad}</a>
        <span class="soluk kucuk">${bilgi}</span>${vazgec}</div>
      ${dugme}</li>`;
  const git = (yol, yazi, ad) => `<a class="buton" href="${yol}" aria-label="${yazi}: ${ad}">${yazi}</a>`;
  const kapat = (id, alan, yazi, ad) =>
    `<button class="baglanti-dugme" type="button" data-kapat="${esc(id)}" data-alan="${alan}" aria-label="${yazi}: ${ad}">${yazi}</button>`;
  const satirlar = [
    ...seriIsleri,
    ...fotolu.map(({ kaynak, sayi }) => {
      const ad = esc(denemeAdi(kaynak));
      const yol = kaynak.test ? '#/sorular/devam' : `#/deneme/${esc(kaynak.id)}/devam`;
      return satir(ad, yol, `çektiğin ${sayi} fotoğrafın soruları eklenmedi`, git(yol, 'Devam et', ad));
    }),
    ...girilmeyen.map((x) => {
      const ad = esc(denemeAdi(x));
      const yol = `#/yeni/${esc(x.id)}`;
      return satir(ad, yol, `${kisaTarih(x.tarih)}, sonucunu yazmadın`, git(yol, 'Gir', ad),
        `<button class="baglanti-dugme" type="button" data-takvimden-sil="${esc(x.id)}" aria-label="Bu denemeye katılmadım: ${ad}">Bu denemeye katılmadım</button>`);
    }),
    ...eklenmemis.map(({ deneme: d, eklenen, beklenen, ilk }) => {
      const ad = esc(denemeAdi(d));
      return satir(ad, `#/deneme/${esc(d.id)}`,
        `${kisaTarih(d.tarih)}, ${ilk ? `${eklenen ? 'sırada' : 'önce'} ${ilkDersYazi(ilk)}`
          : `yapamadığın ${beklenen} ${eklenen ? `sorudan ${eklenen} tanesi eklendi` : 'soruyu eklemedin'}`}`,
        git(`#/deneme/${esc(d.id)}/ekle`, 'Ekle', ad), kapat(d.id, 'eklemeBitti', eklenen ? 'Kalanı eklemeyeceğim' : 'Eklemeyeceğim', ad));
    }),
    // Süresi yetmeyen sorular evde çözülür; çözülemeyenler yapılamayan soru sayılır ve eklenir
    ...sureli.map(({ deneme: d, sure }) => {
      const ad = esc(denemeAdi(d));
      return satir(ad, `#/deneme/${esc(d.id)}`, `${kisaTarih(d.tarih)}, süren yetmeyen ${sure} soruyu evde çöz`,
        `<button class="buton" type="button" data-sure-coz="${esc(d.id)}" aria-label="Çözdüm: ${ad}">Çözdüm</button>`,
        kapat(d.id, 'sureGecildi', 'Çözmeyeceğim', ad));
    }),
    ...nedensiz.map(({ kaynak, sorular }) => {
      const ad = esc(denemeAdi(kaynak));
      const yol = `#/nedenler/${esc(kaynak.id)}`;
      return satir(ad, yol, `${sorular.length} sorunun neden kaçtığını işaretlemedin${sorular.length === 1 && sorular[0].konu ? `: ${esc(sorular[0].konu)}` : ''}`,
        git(yol, 'İşaretle', ad));
    }),
    ...oneAlinacak.map((k) => {
      const [, ders, konu] = k.split('|').map(esc);
      return satir(konu, '#/program', `${ders}, son iki denemede de yanlışın ya da boşun çıktı, daha bitirmedin. İstersen öne alalım.`,
        `<button class="buton" type="button" data-one-al="${esc(k)}" aria-label="Öne al: ${konu}">Öne al</button>`,
        `<button class="baglanti-dugme" type="button" data-one-alma="${esc(k)}" aria-label="Şimdi değil: ${konu}">Şimdi değil</button>`);
    }),
  ];
  const n = cozulen?.sureCozemedi;
  const alt = (kapatilan ? `<p class="kucuk" role="status">${esc(denemeAdi(kapatilan.deneme))} artık hatırlatılmayacak.
      <button class="baglanti-dugme" type="button" data-geri-al="${esc(kapatilan.deneme.id)}" data-alan="${kapatilan.alan}">Geri al</button></p>` : '')
    + (cozulen ? `<p class="kucuk" role="status">${n
      ? `Çözemediğin ${n} soru yapamadıklarının arasına girdi. <a href="#/deneme/${esc(cozulen.id)}/ekle">Şimdi ekle</a>`
      : 'Hepsini çözdün: bu sorularda sorun yalnızca süreymiş.'}</p>` : '');
  if (!satirlar.length) return alt && `<section class="kutu eksikler">${alt}</section>`;
  return `<section class="kutu eksikler" aria-labelledby="yarimBaslik">
      <h2 id="yarimBaslik">Yarım kalanlar</h2>
      <ul class="gorevler">${satirlar.join('')}</ul>
      ${alt}
    </section>`;
}

// ---- Deneme takvimi ----

// "Bugün", "Yarın", bu haftaysa gün adı, daha uzaksa tarih
function yaklasanGun(tarih, kalan) {
  if (kalan < 2) return kalan ? 'Yarın' : 'Bugün';
  return new Date(tarih + 'T00:00:00').toLocaleDateString('tr-TR', kalan < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'long' });
}

// Bugün'deki sıradaki deneme ve kendi kayıtlarından kısa hatırlatma
function siradakiDeneme({ siradaki, kalan }, denemeler, sorular) {
  if (!siradaki.length) return '';
  const turler = [...new Set(siradaki.map((x) => x.tur))];
  const ozet = turler.map((tur) => {
    const { konu, neden, denemeSayisi } = denemeOncesi(denemeler, sorular, tur, DONEM_SINIRI);
    const satirlar = [konu && `En çok tekrar eden konu: <b>${esc(konu.konu)}</b> (${konu.denemeSayisi} denemede)`,
      neden && `En çok net götüren neden: <b>${esc(neden.ad)}</b> (${kayipYaz(neden.kayip)})`].filter(Boolean);
    return satirlar.length ? `<p class="soluk kucuk">${denemeSayisi > 1 ? `Son ${denemeSayisi}` : 'Son'} ${esc(sinavAdi(tur))} denemende</p>
      <ul class="deneme-oncesi">${satirlar.map((x) => `<li>${x}</li>`).join('')}</ul>` : '';
  }).join('');
  const adlar = siradaki.map((x) => x.ad).filter(Boolean).map(esc);
  return `<section class="kutu eksikler" aria-labelledby="takvimBaslik">
      <h2 id="takvimBaslik">${yaklasanGun(siradaki[0].tarih, kalan)} ${turler.map((t) => esc(sinavAdi(t))).join(' ve ')}${kalan > 1 ? `, ${kalan} gün kaldı` : ' denemen var'}</h2>
      ${adlar.length ? `<p class="soluk kucuk">${adlar.join(', ')}</p>` : ''}
      ${ozet}
      ${kalan ? '' : siradaki.map((x) => `<a class="buton genis" href="#/yeni/${esc(x.id)}">${siradaki.length > 1 ? `<span class="kisalan">${esc(denemeAdi(x))}</span>: sonucu gir` : 'Bitince sonucunu gir'}</a>`).join('')}
    </section>`;
}

// uyari: takvim kaydedildi ama haftalık program güncellenemedi (programaYansit)
async function takvimSayfasi(sonTur = 'TYT', uyari = '') {
  const takvim = (await db.denemeTakvimi()).sort((a, b) => a.tarih.localeCompare(b.tarih));
  const sonAyt = (await db.hepsi('denemeler')).filter((d) => d.tur.startsWith('AYT')).sort((a, b) => b.tarih.localeCompare(a.tarih))[0]?.tur ?? 'AYT';
  if (!location.hash.startsWith('#/takvim')) return; // bu arada başka sayfaya geçildi
  ustCubuk('Deneme takvimi', '#/bugun');
  ana.innerHTML = `
    <p class="soluk">Gireceğin denemelerin tarihini bir kez yaz. Yaklaşınca Bugün'de kaç gün kaldığını ve en çok neye dikkat etmen gerektiğini görürsün.</p>
    ${uyari && `<p class="hata kucuk" role="alert">${esc(uyari)}</p>`}
    <form class="kutu" id="takvimForm" novalidate>
      <div class="iki-alan">
        <label class="alan">Tarih
          <input type="date" name="tarih" min="${bugun()}" required>
        </label>
        <label class="alan">Tür
          <select name="tur">${Object.entries(SINAVLAR).map(([k, s]) => `<option value="${k}" ${k === sonTur ? 'selected' : ''}>${s.ad}</option>`).join('')}</select>
        </label>
      </div>
      <label class="alan">Deneme adı <span class="soluk">(isteğe bağlı)</span>
        <input type="text" name="ad" maxlength="60" placeholder="Örn. 3D Türkiye Geneli 4">
      </label>
      <p class="hata kucuk" id="takvimHata" role="alert" hidden></p>
      <button class="buton birincil genis">Ekle</button>
    </form>
    <details class="kutu" id="topluEkle">
      <summary>Dershanenin listesini toplu ekle</summary>
      <p class="soluk kucuk">Listeyi buraya yapıştır; her satırda tarih ve deneme adı olsun. Elinde yalnızca fotoğrafı varsa, telefonunun galerisinde fotoğraftaki yazıyı kopyalayabilirsin.</p>
      <label class="alan">Liste
        <textarea class="uzayan" name="liste" rows="6" placeholder="25.12.2026 Özdebir 3 TYT&#10;26.12.2026 Özdebir 3 AYT"></textarea>
      </label>
      <label class="alan">AYT alanın
        <select name="ayt">${Object.entries(SINAVLAR).filter(([k]) => k.startsWith('AYT')).map(([k, s]) => `<option value="${k}" ${k === sonAyt ? 'selected' : ''}>${s.ad}</option>`).join('')}</select>
      </label>
      <button type="button" class="buton genis" data-oku>Listeyi oku</button>
      <div id="topluSonuc" role="status"></div>
    </details>
    ${takvim.length ? `<section class="kutu eksikler"><ul class="gorevler">${takvim.map((x) => `<li class="gorev">
      <div class="gorev-yazi"><span class="gorev-ad">${esc(denemeAdi(x))}</span>
        <span class="soluk kucuk">${new Date(x.tarih + 'T00:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' })}${x.ad ? `, ${esc(sinavAdi(x.tur))}` : ''}</span></div>
      <button class="buton" type="button" data-takvimden-sil="${esc(x.id)}" aria-label="Kaldır: ${esc(denemeAdi(x))}, ${tarihYaz(x.tarih)}">Kaldır</button></li>`).join('')}</ul></section>` : ''}`;
  const form = document.getElementById('takvimForm');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const [tarih, tur, ad] = ['tarih', 'tur', 'ad'].map((x) => form.elements[x].value.trim());
    // Bilgisayarda yıla 5 hane yazılabiliyor; öyle bir kayıt yedekten geri yüklenmez
    const hata = !/^\d{4}-\d\d-\d\d$/.test(tarih) ? 'Tarih seç.' : tarih < bugun() ? 'Geçmiş bir denemeyi Denemeler sekmesinden gir.'
      : takvim.some((x) => x.tarih === tarih && x.tur === tur && x.ad === ad) ? 'Bu deneme takvimde zaten var.' : '';
    const yer = document.getElementById('takvimHata');
    yer.textContent = hata;
    yer.hidden = !hata;
    const dugme = form.querySelector('button');
    if (hata || dugme.disabled) return;
    dugme.disabled = true; // çift dokunuşta iki kez eklenmesin
    try {
      await db.takvimeEkle({ tarih, tur, ad });
    } catch (err) {
      yer.textContent = 'Kaydedilemedi: ' + err.message;
      yer.hidden = false;
      dugme.disabled = false;
      return;
    }
    await takvimSayfasi(tur, await programaYansit(tarih));
  });
  // Toplu ekleme: önce okunanlar gösterilir, kullanıcı onaylayınca hepsi birden eklenir
  const toplu = document.getElementById('topluEkle');
  let okunan = [];
  const listeOku = () => {
    const { denemeler, okunamayan } = takvimOku(toplu.querySelector('textarea').value, toplu.querySelector('select').value);
    const anahtar = (x) => [x.tarih, x.tur, x.ad].join('|');
    const varOlan = new Set(takvim.map(anahtar));
    const gelecek = denemeler.filter((x) => x.tarih >= bugun());
    okunan = gelecek.filter((x) => !varOlan.has(anahtar(x)) && varOlan.add(anahtar(x)));
    const notlar = [denemeler.length > gelecek.length && `${denemeler.length - gelecek.length} denemenin günü geçmiş, eklenmeyecek.`,
      gelecek.length > okunan.length && `${gelecek.length - okunan.length} deneme zaten var ya da listede iki kez yazılmış.`].filter(Boolean);
    document.getElementById('topluSonuc').innerHTML = `
      ${notlar.map((x) => `<p class="soluk kucuk">${x}</p>`).join('')}
      ${okunamayan.length ? `<p class="hata kucuk">Bu satırlar okunamadı; tarihin yılıyla (3.1.2027 gibi) ve TYT ya da AYT'nin yazdığını kontrol et:</p>
        <ul class="kucuk">${okunamayan.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${okunan.length ? `<p><b>${okunan.length} deneme bulundu.</b> Tarihlere göz at, doğruysa ekle.</p>
        <ul class="kucuk">${okunan.map((x) => `<li><b>${tarihYaz(x.tarih)}</b>, ${esc(sinavAdi(x.tur))}, ${esc(x.ad)}</li>`).join('')}</ul>
        <button type="button" class="buton birincil genis" data-hepsini-ekle>${okunan.length} denemeyi ekle</button>`
        : notlar.length || okunamayan.length ? '' : '<p class="hata kucuk">Listede deneme bulunamadı. Her satırda 25.12.2026 gibi bir tarih ve deneme adı olmalı.</p>'}`;
  };
  toplu.querySelector('select').addEventListener('change', () => { if (document.getElementById('topluSonuc').innerHTML) listeOku(); });
  // Yazı değişince eski önizleme eklenmesin
  toplu.querySelector('textarea').addEventListener('input', () => { okunan = []; document.getElementById('topluSonuc').innerHTML = ''; });
  toplu.addEventListener('click', async (e) => {
    if (e.target.closest('[data-oku]')) return listeOku();
    const dugme = e.target.closest('[data-hepsini-ekle]');
    if (!dugme || dugme.disabled) return;
    dugme.disabled = true;
    try {
      await db.takvimeEkle(...okunan);
    } catch (err) {
      dugme.disabled = false;
      dugme.insertAdjacentHTML('beforebegin', `<p class="hata kucuk">Kaydedilemedi: ${esc(err.message)}</p>`);
      return;
    }
    await takvimSayfasi(form.elements.tur.value, await programaYansit(...okunan.map((x) => x.tarih)));
    bugunRozeti();
  });
  ana.querySelectorAll('[data-takvimden-sil]').forEach((dugme) => dugme.addEventListener('click', async () => {
    dugme.disabled = true;
    await db.takvimdenSil(dugme.dataset.takvimdenSil);
    await takvimSayfasi(form.elements.tur.value, await programaYansit(takvim.find((x) => x.id === dugme.dataset.takvimdenSil).tarih));
    bugunRozeti();
  }));
}

// "Eklemeyeceğim" (alan: eklemeBitti) ve "Çözmeyeceğim" (sureGecildi) yalnızca Bugün'deki hatırlatmayı kapatır
async function hatirlatmaAyarla(id, alan, kapali) {
  const d = await db.getir('denemeler', id);
  if (!d) return;
  const { [alan]: _, ...kalan } = d;
  await db.kaydet('denemeler', kapali ? { ...kalan, [alan]: true } : kalan);
  bugunRozeti();
}

// "Kaçını yine çözemedin?" Kaydedince denemeye yazar ve sonra(güncel deneme) çağrılır
function sureSor(kap, dugme, deneme, sorular, sonra) {
  const { sure, sureCozemedi } = kacanDagilimi(deneme, sorular);
  dugme.hidden = true;
  kap.insertAdjacentHTML('beforeend', `<form class="gorev-sonuc">
    <label class="kucuk">${sure} sorudan kaçını yine çözemedin?<input type="number" name="cozemedi" min="0" max="${sure}"
      inputmode="numeric" placeholder="Hepsini çözdüysen 0" value="${sureCozemedi ?? ''}" required></label>
    <button class="buton birincil">Kaydet</button>
    <button class="buton" type="button" data-vazgec>Vazgeç</button>
  </form>`);
  const form = kap.querySelector('form');
  form.cozemedi.focus();
  form.querySelector('[data-vazgec]').addEventListener('click', () => {
    form.remove();
    dugme.hidden = false;
    dugme.focus();
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    form.querySelector('button').disabled = true;
    const yeni = await db.alanlariKaydet('denemeler', deneme.id, { sureCozemedi: Number(form.cozemedi.value) });
    form.remove();
    await sonra(yeni);
    bugunRozeti();
  });
}

// yeniBiten: az önce bitirilen işin kimliği; balonu o anda karalanır.
// kapatilan, cozulen: az önce kapatılan hatırlatma ve süre sonucu yazılan deneme (altlarında kısa bilgi çıkar)
// toparlandi: az önce "Haftayı toparla"nın sonucu. konuBitti: az önce "Bitirdim" denen konu
// Cevaplanmamış "bitti mi?" sorusu: { is, anahtar, konu, gun }. Uygulamadan çıkıp dönünce de dursun diye burada; ertesi gün sorulmaz
let konuSorusu = null;
// Uzun iş adı küçülür: 50'lik yazıda uzun kelime satıra sığmıyor
const isBoyu = (deger) => {
  const ad = String(deger ?? '');
  return ad.length > 44 ? 'uzun' : ad.length > 24 || ad.split(/\s+/).some((x) => x.length > 12) ? 'orta' : '';
};
async function bugunCiz({ yeniBiten = null, kapatilan = null, cozulen = null, toparlandi = null, konuBitti = '' } = {}) {
  const yer = document.getElementById('bugunIcerik');
  if (!yer) return;
  const { biten, planVar, planYolda, program, bekleyenIs, not, isler, yapilacak, bitenler, sonraki, seriGirdisi } = await planOku();
  const konuSor = konuSorusu?.gun === bugun() && program.cevap && konuDurumu(program.cevap, konuSorusu.anahtar, konuSorusu.konu) !== 2 ? konuSorusu : null;
  const sorular = await db.hepsi('sorular');
  const eksikler = { ...await eksikleriOku(sorular), oneAlinacak: program.hafta ? oneAlinacaklar(await programGirdisi(), bugun()).slice(0, 1) : [] };
  const yarimVar = Object.values(eksikler).some((x) => x.length);
  const takvim = await db.denemeTakvimi();
  const takvimBilgi = takvimDurumu(takvim, bugun());
  const tekrar = tekrarListesi(sorular, await tekrarKonulari());
  const tekrarVar = tekrar.bugun.length > 0 && !program.donuk;
  // Bugün tekrar çözüldü ve sırada soru kalmadıysa o da biten bir iş
  const tekrarBitti = !tekrar.bugun.length && sorular.some((x) => x.tekrar?.son && calismaGunu(x.tekrar.son) === bugun());
  const [seri, suren, odak, sureler = {}] = await Promise.all([seriOku(seriGirdisi), db.ayarGetir('odakSuren'), db.odakKayitlari(), db.ayarGetir('isSureleri')]);
  const acik = [...yer.querySelectorAll('details[open]')].map((d) => d.id);
  const on11 = program.cevap?.sinif === '11'; // sınavı gelecek yıl, bu yılın YKS'sine gün saymaz

  const dun = yerelGun(new Date(bugun() + 'T12:00:00').getTime() - 86400000);
  const url = (g) => (/^https:\/\//.test(g.url ?? '') ? esc(g.url) : '');
  const bilgi = (g) => {
    const b = biten[g.id];
    if (g.gunluk) return (b ? [b.yanlis !== undefined && `${b.yanlis} yanlış`, b.sure !== undefined && sureYaz(Number(b.sure))] : [`yaklaşık ${sureYaz(g.dk)}`, 'her gün'])
      .filter(Boolean).map(esc).join(', ');
    return [!(g.kendi && g.ad.includes(g.ders)) && g.ders, g.dk && sureYaz(Number(g.dk)), g.kendi ? 'kendin ekledin' : g.kalan && (g.kalan === dun ? 'dünden kaldı' : `${kisaTarih(g.kalan)} ${g.program ? 'programından' : 'planından'}`),
      b?.dogru !== undefined && `${b.dogru} doğru, ${b.yanlis} yanlış`, b?.sure !== undefined && !g.gunluk && sureYaz(Number(b.sure)),
      !b && bransMi(g) && sureler[g.id]?.basla && 'süre işliyor'].filter(Boolean).map(esc).join(', ');
  };
  // Kullanıcı kendi yazdığı konu tekrarından vazgeçebilir
  const kaldir = (g) => (g.kendi && !biten[g.id]
    ? `<button class="baglanti-dugme kucuk" type="button" data-kaldir="${esc(g.id)}" aria-label="Kaldır: ${esc(g.ad)}">Kaldır</button>` : '');
  // one: dokununca iş en üste geçer; videosu orada "Videoyu aç" ile açılır
  const satir = (g, one = false) => `<li class="gorev ${biten[g.id] ? 'bitti' : ''}${one ? 'one-alinir' : ''}" data-gorev="${esc(g.id)}">
      ${one ? simge('yukari') : ''}<div class="gorev-yazi">
        ${one ? `<button class="gorev-ad" type="button" data-one-getir aria-label="En üste al: ${esc(g.ad)}">${esc(g.ad)}</button>` : url(g) ? `<a class="gorev-ad" href="${url(g)}" target="_blank" rel="noopener">${esc(g.ad)}</a>` : `<span class="gorev-ad">${esc(g.ad)}</span>`}
        <span class="soluk kucuk">${bilgi(g)}</span> ${kaldir(g)}</div>
      <button class="buton" type="button" data-bitti aria-label="${biten[g.id] ? 'Geri al' : 'Bitti'}: ${esc(g.ad)}">${biten[g.id] ? 'Geri al' : 'Bitti'}</button>
    </li>`;
  const liste = (l) => `<ul class="gorevler">${l.map((g) => satir(g)).join('')}</ul>`;
  const katlanan = (id, baslik, icerik) =>
    `<details class="katlanan" id="${id}"${acik.includes(id) ? ' open' : ''}><summary>${baslik}${simge('asagi')}</summary>${icerik}</details>`;

  const toplam = isler.length + (tekrarVar || tekrarBitti ? 1 : 0);
  const bitenSayi = bitenler.length + (tekrarBitti ? 1 : 0);
  const kalanDk = yapilacak.reduce((t, g) => t + (Number(g.dk) || 0), 0);
  // Yedi günü dolan programın sorusu en öndedir; yenisi cevaptan sonra kurulur
  const [ilk, ...sonra] = program.haftaSor ? [null, ...yapilacak] : yapilacak;
  const brans = ilk && bransMi(ilk);

  const seriSatiri = seri ? seriYazisi(seri) : '';
  if (acikSayfa() === 'bugun') seriBasligi(seri, yeniBiten && seri?.bugun === 'tam');
  const ilerleme = toplam ? `
    <div class="ilerleme">
      <div class="ilerleme-cubuk" aria-hidden="true">${Array.from({ length: toplam }, (_, i) =>
        `<i class="${i < bitenSayi ? 'dolu' : ''}${yeniBiten && i === bitenSayi - 1 ? ' yeni' : ''}"></i>`).join('')}</div>
      <p role="status" tabindex="-1" id="ilerlemeYazi">${!bitenSayi ? `Bugün ${toplam} iş var` : bitenSayi < toplam ? `${toplam} işten ${bitenSayi} tanesi bitti` : 'Bugünün işleri bitti'}${
        kalanDk ? `, ${sureYaz(kalanDk)} ${yapilacak.some((g) => g.program || g.gunluk) ? '' : 'video '}kaldı` : ''}</p>
      ${seriSatiri}
    </div>` : seriSatiri && `<div class="ilerleme">${seriSatiri}</div>`;

  const tumu = new Map([...(seri?.kurtar?.eksik ?? []), ...yapilacak, ...bitenler, ...program.kacan, ...sonraki.flatMap((g) => g.gorevler)].map((g) => [g.id, g]));

  // Program dondurulduysa ya da kapatıldıysa kaçan günün işleri de istenmez
  const seriIsleri = seri?.kurtar && !program.donuk && (planVar || program.hafta)
    ? seriSatirlari(seri.kurtar, (x) => satir(tumu.get(x.id)), new Set([ilk, ...sonra].map((g) => g?.id))) : [];
  const bekleyenler = [tekrar.bugun.length && `${tekrar.bugun.length} tekrar sorusu`, bekleyenIs && `eklediğin ${bekleyenIs} konu işi`].filter(Boolean).join(' ve ');
  const gecKuruldu = program.hafta?.id === bugun() && !program.dinlenme;
  const planBagli = planYolda && !!(await bulut.durum());
  const siradaki = program.haftaSor ? haftaSorusu(program.onceki, biten) : program.donuk ? `
    <section class="kutu siradaki" aria-labelledby="siradakiAd">
      <h2 id="siradakiAd" class="orta">Programın donduruldu</h2>
      <p class="soluk">${uzunGun(program.donuk)} günü devam ediyor.${bekleyenler && ` O zamana kadar ${bekleyenler} bekliyor.`}</p>
      <div class="siradaki-dugmeler"><button class="buton" type="button" data-don-bitir>Şimdi devam et</button></div>
    </section>` : program.sinav && !ilk ? `
    <section class="kutu siradaki">
      ${program.sinav === 'yarin' ? `<h2 class="orta">Yarın sınavın var</h2>
      <p class="soluk">Bugün programında iş yok, dinlen. Kimliğini ve sınava giriş belgeni hazırla, erken yat.</p>` : program.sinav === 'gun' ? `<h2 class="orta">Başarılar!</h2>
      <p class="soluk">Bugün sınav günün, iş yok. Bu güne kadar çalıştın, kendine güven.</p>` : `<h2 class="orta">Sınavın bitti</h2>
      <p class="soluk">Geçmiş olsun. Programın durdu; yeni seneye çalışacaksan yeniden kurabilirsin.</p>
      <div class="siradaki-dugmeler"><a class="buton" href="#/program">Programımı yeniden kur</a></div>`}
    </section>` : ilk ? `
    <section class="kutu siradaki" data-gorev="${esc(ilk.id)}" aria-labelledby="siradakiAd">
      <p class="gizli-yazi">Sıradaki iş</p>
      <h2 id="siradakiAd" class="${isBoyu(ilk.ad)}">${esc(ilk.ad)}</h2>
      <p class="soluk siradaki-bilgi">${bilgi(ilk).replace(/(\d) dk/g, '$1 dakika')} ${kaldir(ilk)}</p>
      ${brans && sureler[ilk.id] ? `<p class="odak-sayac is-sayac" id="isSayac" role="timer">${sayacYazisi(gecenSn(sureler[ilk.id]))}</p>` : ''}
      <div class="siradaki-dugmeler">
        ${brans ? `<button class="buton${sureler[ilk.id] ? '' : ' birincil'}" type="button" data-sure="${sureler[ilk.id]?.basla ? 'durdur' : 'baslat'}">${
          sureler[ilk.id]?.basla ? 'Durdur' : sureler[ilk.id] ? 'Devam et' : 'Süre tut'}</button>` : ''}
        ${url(ilk) ? `<a class="buton birincil" href="${url(ilk)}" target="_blank" rel="noopener">${simge('oynat')}Videoyu aç</a>` : ''}
        <button class="buton ${url(ilk) || (brans && !sureler[ilk.id]) ? '' : 'birincil'}" type="button" data-bitti>Bitti</button>
      </div>
    </section>` : tekrarVar ? `
    <section class="kutu siradaki" aria-labelledby="siradakiAd">
      <p class="gizli-yazi">Sıradaki iş</p>
      <h2 id="siradakiAd">Tekrar: ${tekrar.bugun.length} soru</h2>
      <p class="soluk siradaki-bilgi">Günü gelen soruları yeniden çöz</p>
      <div class="siradaki-dugmeler"><a class="buton birincil" href="#/tekrar">Soruları çöz</a></div>
    </section>` : `
    <section class="kutu siradaki">
      <h2 class="orta">${toplam ? 'Hepsi bu kadar' : gecKuruldu ? 'Programın yarın başlıyor' : program.hafta ? 'Bugün dinlenme günün' : 'Bugün için görev yok'}</h2>
      <p class="soluk">${toplam ? `Bugünün işlerini tamamladın. ${yarimVar || seriIsleri.length ? 'İstersen aşağıdaki yarım kalanlara bak.' : 'İyi dinlen.'}` : gecKuruldu ? 'Bugün için vakit kalmadı.' : program.hafta ? 'Programında bugün iş yok.' : planVar ? 'Planına yeni iş eklenince burada görünür.'
        : 'Alanını ve boş saatlerini söyle, haftanı kuralım. Bugün ne çalışacağın her gün burada yazsın.'}</p>
      ${toplam || program.hafta || planVar ? '' : '<div class="siradaki-dugmeler"><a class="buton birincil" href="#/program">Haftalık programını kur</a></div>'}
    </section>`;

  // Tekrar, günün diğer işleri gibi listenin son satırı; sıradaki iş oysa yukarıda büyük durur
  const tekrarSatiri = (ilk || program.haftaSor || program.sinav) && tekrarVar ? `<li class="gorev">
      <div class="gorev-yazi"><a class="gorev-ad" href="#/tekrar">Tekrar: ${tekrar.bugun.length} soru</a>
        <span class="soluk kucuk">Yeniden çözeceğin sorular</span></div>
      <a class="buton" href="#/tekrar" aria-label="Çöz: tekrar soruları">Çöz</a></li>` : '';
  // Pazartesi geçen hafta öne çıkar, kaydı varsa
  const gecenOzet = new Date(`${bugun()}T12:00:00`).getDay() === 1 && Object.values(donemOzeti({ denemeler: await db.hepsi('denemeler'), sorular, biten, odak }, ...takvimHaftasi(bugun(), -1))).some(Boolean);
  const odakBugun = dakika(odakToplami(odak, bugun()).reduce((t, x) => t + x.sn, 0));
  const siradakiTekrar = tekrar.bugun.length ? `${tekrar.bugun.length} soru dönüşünü bekliyor` : tekrar.bekleyen.length ? `sıradaki ${kisaTarih(calismaGunu(tekrar.bekleyen[0].sonraki))}`
    : tekrar.konuBekleyen.length ? 'önce konu tekrarı' : 'bekleyen soru yok';

  yer.innerHTML = `
    <section class="bugun-alan">
      <p class="bugun-tarih">${new Date(`${bugun()}T12:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' })}${
        new Date().getHours() < GUN_SONU_SAAT ? ` <small class="soluk">(gün ${String(GUN_SONU_SAAT).padStart(2, '0')}.00'te biter)</small>` : ''}
        ${on11 ? '' : `<span>${sinavaKalan(bugun())}</span>`}</p>
    </section>
    ${yilOzetiZamani(bugun(), program.cevap?.sinif) ? `<section class="kutu yil-ozeti"><h2>Bu senenin özeti hazır</h2>
      <p class="soluk kucuk">Bir bak, ne kadar yol geldin.</p>
      <a class="buton birincil genis" href="#/ozet/yil">Özetime bak</a></section>` : ''}
    ${konuSor ? `<section class="kutu siradaki konu-sor" aria-labelledby="konuSorAd">
      <h2 id="konuSorAd" class="orta">${esc(konuSor.konu)} konusunun tamamı bitti mi?</h2>
      <p class="soluk kucuk">Bitirdiysen bu derste sıradaki konuya geçeriz. ${siradakiKonu(konuIsaretle(program.cevap, konuSor.anahtar, konuSor.konu, 1), konuSor.anahtar, bugun()) === konuSor.konu
        ? 'Daha varsa bu dersteki sonraki işin yine bu konu olur.' : 'Daha varsa konun listende bitmemiş olarak kalır.'}</p>
      <div class="siradaki-dugmeler esit"><button class="buton" type="button" data-konu-durum="1">Daha var</button>
        <button class="buton birincil" type="button" data-konu-durum="2">Bitirdim</button></div>
    </section>` : ''}
    ${planYolda ? `<section class="kutu siradaki" aria-labelledby="planYolda">
      <h2 id="planYolda" class="orta">Koç planın bu cihazda yok</h2>
      <p class="soluk">${planBagli ? "GitHub bağlı ama planın daha inmedi. İnternetin varsa uygulamayı kapatıp aç." : "Plan yedeğe girmez, GitHub'dan gelir."} Yaptığın işlerin işaretleri duruyor, plan gelince görünür.</p>
      <div class="siradaki-dugmeler">${planBagli ? '' : '<a class="buton birincil" href="#/ayarlar/gelismis">GitHub\'ı bağla</a>'}
        <button class="buton" type="button" data-plansiz>Plansız devam et</button></div>
    </section>` : ''}
    ${planYolda && !ilk && !tekrarVar ? '' : siradaki}
    ${konuBitti ? `<p class="kucuk soluk" role="status">${esc(konuBitti)} bitti diye işaretlendi. Unutmaman için ertesi gün, bir hafta ve üç hafta sonra kısa tekrarı gelecek. Yanlışsa <a href="#/program">Haftalık program</a>'dan düzelt.</p>` : ''}
    ${haftaNotu?.gun === bugun() && program.hafta ? `<p class="kucuk soluk hafta-notu" role="status">${haftaNotu.yazi}</p>` : ''}
    ${ilerleme}
    ${sonra.length || tekrarSatiri ? `<h2 class="gizli-yazi">Sonra</h2>
      <section class="kutu sonra"><ul class="gorevler">${sonra.map((g) => satir(g, !!ilk)).join('')}${tekrarSatiri}</ul></section>
      ${ilk && sonra.length ? '<p class="soluk kucuk sira-notu">Önce yapmak istediğin işe dokun, en üste gelsin.</p>' : ''}` : ''}
    ${program.donuk ? '' : '<a class="buton genis ekstra-is" href="#/ekstra">Ekstra iş gir</a>'}
    ${not ? `<p class="oneri">${esc(not)}</p>` : ''}
    ${kacanKutusu(program, (g) => satir(g), toparlandi, acik.includes('kacanIsler'))}
    ${siradakiDeneme(takvimBilgi, await db.hepsi('denemeler'), sorular)}
    ${yarimKalanlar(eksikler, kapatilan, cozulen, seriIsleri)}
    <a class="buton genis soru-ekle" href="#/sorular">Soru ekle</a>
    <p class="soluk kucuk soru-ekle-not">Test çözerken yapamadığın, tekrar çözmeye değer sorular</p>
    <div class="katlananlar">
    ${bitenler.length ? katlanan('bitenler', `Bitenler (${bitenSayi})`, liste(bitenler) + (tekrarBitti ? '<p class="soluk kucuk">Bugünün tekrar soruları da bitti.</p>' : '')) : ''}
    ${sonraki.length ? katlanan('sonrakiGunler', 'Sonraki günler', sonraki.map((g) => `<h3 class="gorev-baslik">${
      esc(new Date(g.tarih + 'T00:00:00').toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' }))
    }</h3>${liste(g.gorevler)}`).join('')) : ''}
    ${planVar ? '' : `<a class="katlanan" href="#/program"><span>Haftalık program <span class="soluk kucuk">${
      program.donuk ? `${uzunGun(program.donuk)} günü devam ediyor` : program.acik ? 'konularını işaretle, değiştir ya da dondur' : '6 soruyla kur'}</span></span>${simge('sag')}</a>`}
    <a class="katlanan" href="#/gunluk"><span>Paragraf ve problem <span class="soluk kucuk">${
      gunlukIsler(await db.gunlukSoru(), {}, '').map((g) => g.ad).join(', ') || 'istersen her gün birkaç soru'}</span></span>${simge('sag')}</a>
    <a class="katlanan" href="#/odak"><span>Odak sayacı <span class="soluk kucuk">${
      suren ? `${esc(suren.ders)}, sayaç çalışıyor` : odakBugun ? `bugün ${sureYaz(odakBugun)}` : 'ders çalışırken süreni tut'}</span></span>${simge('sag')}</a>
    <a class="katlanan" href="#/takvim"><span>Deneme takvimi <span class="soluk kucuk">${
      takvim.length ? `${takvim.length} deneme` : 'gireceğin denemelerin tarihini yaz'}</span></span>${simge('sag')}</a>
    <a class="katlanan" href="#/ozet${gecenOzet ? '/gecen' : ''}"><span>Haftanın özeti <span class="soluk kucuk">${
      gecenOzet ? 'geçen haftan hazır' : 'bu hafta neler yaptın'}</span></span>${simge('sag')}</a>
    ${tekrarVar ? '' : `<a class="katlanan" href="#/tekrar"><span>Tekrar listesi <span class="soluk kucuk">${siradakiTekrar}</span></span>${simge('sag')}</a>`}
    </div>`;

  yer.querySelectorAll('[data-bitti]').forEach((dugme) => dugme.addEventListener('click', async () => {
    const kap = dugme.closest('[data-gorev]');
    const g = tumu.get(kap.dataset.gorev);
    if ((g.tur === 'soru' || g.gunluk) && !biten[g.id]) return sonucSor(kap, dugme, g, sureler[g.id]);
    dugme.disabled = true;
    if (biten[g.id]) return gorevIsle(g.id, null);
    // Konunun durumu biliniyorsa ve bugün o dersten başka iş kalmadıysa bitip bitmediği sorulur
    const anahtar = g.kendi ? `${g.sinav}|${g.ders}` : g.anahtar;
    const konu = !g.kendi ? g.calisilan : g.tur === 'tekrar' && [0, 1].includes(konuDurumu(program.cevap, anahtar, g.konu)) ? g.konu : '';
    const sor = konu && (g.kendi || !yapilacak.some((x) => x.id !== g.id && !x.tekrar && x.anahtar === anahtar));
    await gorevIsle(g.id, { bitti: new Date().toISOString(), ...(g.calisilan !== undefined && { konu: g.calisilan }),
      ...(g.tekrar && { tekrar: `${g.anahtar}|${g.tekrar}`, asama: g.asama ?? 0 }) }, sor ? { anahtar, konu } : null);
  }));
  yer.querySelectorAll('.one-alinir').forEach((li) => li.addEventListener('click', async (e) => {
    // Sonucu yazılan iş varken sıra değişmez: yazdıkları silinirdi
    if (e.target.closest('button:not([data-one-getir]), a, form') || document.querySelector('.gorev-sonuc')) return;
    await db.oneGetir(li.dataset.gorev, bugun());
    await bugunCiz();
    const ad = document.getElementById('siradakiAd');
    ad?.setAttribute('tabindex', '-1');
    ad?.focus({ preventScroll: true });
    scrollTo({ top: 0, behavior: 'smooth' });
  }));
  yer.querySelector('[data-sure]')?.addEventListener('click', async (e) => {
    const dugme = e.currentTarget;
    dugme.disabled = true;
    try {
      await (dugme.dataset.sure === 'baslat' ? db.sureBaslat(ilk.id, biten) : db.sureDurdur(ilk.id));
    } catch (err) {
      return yazilamadi([dugme], dugme.parentElement, err);
    }
    await bugunCiz();
    document.querySelector('#bugunIcerik [data-sure]')?.focus({ preventScroll: true });
  });
  const isSayac = document.getElementById('isSayac');
  if (isSayac && sureler[ilk.id].basla) {
    const saat = setInterval(() => (isSayac.isConnected ? isSayac.textContent = sayacYazisi(gecenSn(sureler[ilk.id])) : clearInterval(saat)), 1000);
  }
  // Programın cevaplarını değiştiren düğmeler: yazılamazsa düğmeler açılır, nedeni söylenir
  const cevapDugmesi = (secici, degistir, sonra = () => ({}), listeye) => yer.querySelectorAll(secici).forEach((dugme) => dugme.addEventListener('click', async () => {
    if (dugme.disabled) return;
    const kap = dugme.closest('li, section');
    const dugmeler = [...kap.querySelectorAll('button')];
    dugmeler.forEach((d) => { d.disabled = true; });
    try {
      await db.programCevabi((c) => degistir(c, dugme.dataset), listeye);
    } catch (err) {
      return yazilamadi(dugmeler, kap.lastElementChild, err);
    }
    await bugunCiz(sonra(dugme.dataset));
  }));
  cevapDugmesi('[data-konu-durum]', (c, v) => konuIsaretle(c, konuSor.anahtar, konuSor.konu, Number(v.konuDurum), bugun()),
    (v) => {
      konuSorusu = null;
      // Konuları işaretlenmemiş derste yalnızca öne alma düşer (konuIsaretle), "işaretlendi" denmez
      return { konuBitti: v.konuDurum === '2' && konuDurumu(program.cevap, konuSor.anahtar, konuSor.konu) !== null ? konuSor.konu : '' };
    }, (l) => tekrarlariEkle(l, biten, bugun()));
  cevapDugmesi('[data-one-al]', (c, v) => oneAl(c, v.oneAl));
  cevapDugmesi('[data-one-alma]', (c, v) => ({ ...c, gec: [...(c.gec ?? []), v.oneAlma] }));
  yer.querySelectorAll('[data-hafta]').forEach((dugme) => dugme.addEventListener('click', async () => {
    if (dugme.disabled) return;
    const dugmeler = [...yer.querySelectorAll('[data-hafta]')];
    dugmeler.forEach((d) => { d.disabled = true; });
    try {
      const yeni = yukAyarla(program.cevap, dugme.dataset.hafta);
      await haftayiKur(yeni);
      haftaNotu = { gun: bugun(), yazi: yukNotu(dugme.dataset.hafta, yeni.carpan !== program.cevap.carpan) };
    } catch (err) {
      return yazilamadi(dugmeler, dugme.parentElement, err);
    }
    await bugunCiz();
    bugunRozeti();
  }));
  yer.querySelector('[data-plansiz]')?.addEventListener('click', async () => {
    await db.ayarKaydet('plansiz', true);
    await db.ayarSil('planBekliyor');
    bugunuTazele();
  });
  yer.querySelector('[data-don-bitir]')?.addEventListener('click', async (e) => {
    const dugme = e.currentTarget;
    dugme.disabled = true;
    try {
      await programaDevam(program.cevap);
    } catch (err) {
      return yazilamadi([dugme], dugme.parentElement, err);
    }
    await bugunCiz();
    bugunRozeti();
  });
  yer.querySelector('[data-toparla]')?.addEventListener('click', async (e) => {
    const dugme = e.currentTarget;
    dugme.disabled = true;
    let sonuc;
    try {
      sonuc = await haftayiYenidenDagit();
    } catch (err) {
      return yazilamadi([dugme], dugme, err);
    }
    await bugunCiz({ toparlandi: sonuc });
    bugunRozeti();
    document.getElementById('toparlandi')?.focus({ preventScroll: true });
  });
  yer.querySelectorAll('[data-kaldir]').forEach((dugme) => dugme.addEventListener('click', async () => {
    dugme.disabled = true;
    await db.konuTekrariSil(dugme.dataset.kaldir);
    await bugunCiz();
    bugunRozeti();
  }));
  yer.querySelectorAll('[data-takvimden-sil]').forEach((dugme) => dugme.addEventListener('click', async () => {
    dugme.disabled = true;
    await db.takvimdenSil(dugme.dataset.takvimdenSil);
    await bugunCiz();
    bugunRozeti();
  }));
  yer.querySelectorAll('[data-kapat]').forEach((dugme) => dugme.addEventListener('click', async () => {
    dugme.disabled = true;
    const { kapat: id, alan } = dugme.dataset;
    await hatirlatmaAyarla(id, alan, true);
    await bugunCiz({ kapatilan: { deneme: await db.getir('denemeler', id), alan } });
  }));
  yer.querySelector('[data-geri-al]')?.addEventListener('click', async (e) => {
    const { geriAl, alan } = e.currentTarget.dataset;
    e.currentTarget.disabled = true;
    await hatirlatmaAyarla(geriAl, alan, false);
    await bugunCiz();
  });
  yer.querySelectorAll('[data-sure-coz]').forEach((dugme) => dugme.addEventListener('click', () => {
    const { deneme } = eksikler.sureli.find((x) => x.deneme.id === dugme.dataset.sureCoz);
    sureSor(dugme.closest('.gorev'), dugme, deneme, sorular.filter((s) => s.denemeId === deneme.id), (yeni) => bugunCiz({ cozulen: yeni }));
  }));
}

// ---- Seri (hesabı seri.js'te) ----

// "Bugün" başlığının yanında ya ateş ya da ateşi elinde tutan maskot durur (maskot.js); dokununca yer değiştirirler.
// Bugünün programı bitene kadar ateş sönüktür. Uygulama açılınca maskot bir kez zıplar, ateş büyüyüp yerine geçer.
// Günün son işi bitince (bitti) tam ekran sahne açılır, günde bir kez.
const SERI_GORUNUM = 'seriGorunum'; // localStorage: 'maskot' seçildiyse maskot kalır
const KUTLAMA_GUNU = 'kutlamaGunu'; // localStorage: tam ekran sahnenin son açıldığı gün
let maskotGeldi = false;
let gizlendi = 0;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') gizlendi = Date.now();
  else if (gizlendi && Date.now() - gizlendi > 5 * 60000) maskotGeldi = false; // arka planda kaldıktan sonra dönmek de açılış sayılır
});
const seriEtiketi = (dugme) => `${dugme.dataset.sayi} günlük seri${dugme.classList.contains('sonuk') ? ', bugünün ateşi daha yanmadı' : ''}. ${dugme.classList.contains('maskotlu') ? 'Ateşi' : 'Maskotu'} göster`;
function seriBasligi(seri, bitti) {
  const baslik = document.getElementById('ustBaslik');
  if (!seri?.sayi) { baslik.textContent = 'Bugün'; return; }
  const kutla = bitti && localStorage.getItem(KUTLAMA_GUNU) !== bugun();
  const oynat = !kutla && (bitti || !maskotGeldi);
  const imza = `${seri.sayi} ${seri.bugun}`;
  if (!bitti && !oynat && baslik.querySelector('.seri-ates')?.dataset.imza === imza) return; // sayfa yenilenince süren canlandırma kesilmesin
  maskotGeldi = true;
  const durum = [seri.bugun === 'acik' && 'sonuk', seri.bugun === 'tam' && 'sevincli', localStorage.getItem(SERI_GORUNUM) === 'maskot' && 'maskotlu', oynat && 'acilis'].filter(Boolean);
  baslik.innerHTML = `Bugün<button type="button" class="${['seri-ates', ...durum].join(' ')}" data-imza="${imza}" data-sayi="${seri.sayi}">${sahneCiz(seri.sayi)}<span>${seri.sayi}<span class="seri-gun"> gün</span></span></button>`;
  const dugme = baslik.querySelector('.seri-ates');
  dugme.setAttribute('aria-label', seriEtiketi(dugme));
  if (!kutla) return;
  yerelYaz(KUTLAMA_GUNU, bugun());
  kutlamaAc(seri.sayi, dugme.querySelector('svg'), () => {
    durumCubugu();
    document.getElementById('ilerlemeYazi')?.focus({ preventScroll: true });
  });
  durumCubugu();
}
document.getElementById('ustBaslik').addEventListener('click', (e) => {
  const dugme = e.target.closest('.seri-ates');
  if (!dugme) return;
  const maskot = dugme.classList.toggle('maskotlu');
  dugme.classList.remove('acilis', 'geldi', 'gitti');
  dugme.classList.add(maskot ? 'geldi' : 'gitti');
  dugme.setAttribute('aria-label', seriEtiketi(dugme));
  yerelYaz(SERI_GORUNUM, maskot ? 'maskot' : 'ates');
});

function seriYazisi({ sayi, bugun: durum, kurtar, hakBitti, donen }) {
  const sonraki = ATESLER.find(([gun]) => gun > sayi)?.[0];
  const yazi = sayi ? [donen && 'Kaçan günü tamamladın, serin geri geldi.',
    durum !== 'acik' && `<b>${sayi} gün</b> üst üste.${sonraki ? ` Ateşin ${sonraki}. günde değişecek.` : ''}`].filter(Boolean).join(' ')
    : hakBitti ? 'Serin bozuldu. O ayın geri getirme hakları bitmişti.'
    : durum === 'acik' && !kurtar ? 'Bugünün programını bitirirsen serin başlar' : '';
  return yazi && `<p class="seri-satir">${yazi}</p>`;
}

// Bozulan seri: kaçan günün işleri süresi içinde biterse geri gelir. gorunen: zaten yukarıdaki listede duran işler
function seriSatirlari({ gun, sayi, sonAn, eksik, hak }, satir, gorunen) {
  const sa = Math.ceil((sonAn - Date.now()) / 3600000);
  const kalan = eksik.filter((x) => !gorunen.has(x.id));
  return [`<li class="gorev"><div class="gorev-yazi"><span class="gorev-ad">${sayi} günlük serin bozuldu</span>
        <span class="soluk kucuk">${gunYaz(gun)} gününden kalan ${eksik.length} işi ${sa} saat içinde bitirirsen geri gelir. ${hak} hakkın var, biri kullanılır.</span></div></li>`, ...kalan.map(satir)];
}

// ---- Ekstra iş: öğrenci günün işlerine kendi seçtiğini ekler, "Tekrar ekle" ile yazılanlar gibi durur ----

async function ekstraSayfasi() {
  const [denemeler, program] = await Promise.all([db.hepsi('denemeler'), programKayitlari()]);
  if (acikSayfa() !== 'ekstra') return; // bu arada başka sayfaya geçildi
  const alan = program.find((k) => k.id === CEVAP)?.alan;
  const bilinen = new Set([...denemeler.map((d) => d.tur), ...(alan ? programTurleri(alan) : [])]);
  // Girdiği sınavlar önce; öbürleri de seçilebilir (daha AYT denemesi girmemiş olabilir)
  const turler = Object.keys(SINAVLAR).filter((t) => dersler(t).length).sort((a, b) => bilinen.has(b) - bilinen.has(a));
  let is = '';
  ustCubuk('Ekstra iş gir', '#/bugun');
  ana.innerHTML = `
    <form class="kutu" id="ekstraForm">
      <h3 id="ekstraNe">Ne yapacaksın?</h3>
      <div class="cipler" role="group" aria-labelledby="ekstraNe">${['tekrar', 'soru', 'brans', 'konu'].map((k) =>
        `<button type="button" class="cip" data-is="${k}" aria-pressed="false">${KONU_ISLERI[k].ad}</button>`).join('')}</div>
      <label class="alan">Ders<select name="ders"><option value="">Ders seç</option>${turler.map((t) =>
        `<optgroup label="${esc(sinavAdi(t))}">${dersler(t).map((d) => `<option value="${esc(`${t}|${d.ad}`)}">${esc(d.ad)}</option>`).join('')}</optgroup>`).join('')}</select></label>
      <label class="alan" id="ekstraKonu" hidden>Konu<select name="konu"></select></label>
      <button class="buton birincil genis" disabled>Bugüne ekle</button>
    </form>`;
  const form = document.getElementById('ekstraForm');
  const { ders, konu } = form.elements;
  const ekle = form.querySelector('.genis');
  const secilen = () => {
    const [sinav, ad] = ders.value.split('|');
    return { sinav, ders: ad, konu: is === 'brans' ? '' : konu.value };
  };
  const yenile = () => {
    const onceki = konu.value;
    const konulari = ders.value ? dersBul(...ders.value.split('|')).konular : [];
    konu.innerHTML = `<option value="">${is === 'soru' ? 'Karışık' : 'Konu seç'}</option>${konulari.map((k) => `<option>${esc(k)}</option>`).join('')}`;
    if (konulari.includes(onceki)) konu.value = onceki;
    document.getElementById('ekstraKonu').hidden = !is || is === 'brans' || !ders.value;
    ekle.disabled = !is || !ders.value || (!konu.value && !['soru', 'brans'].includes(is));
    form.querySelector('.hata')?.remove();
  };
  form.querySelectorAll('[data-is]').forEach((b) => b.addEventListener('click', () => {
    is = b.dataset.is;
    form.querySelectorAll('[data-is]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    yenile();
  }));
  form.addEventListener('change', yenile);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (ekle.disabled) return;
    ekle.disabled = true; // çift dokunuşta iki iş eklenmesin
    try {
      const x = secilen();
      const [isler, biten] = [await db.kendiTekrarlari(), (await db.ayarGetir('gorevler')) ?? {}];
      if (isler.some((g) => !biten[g.id] && g.sinav === x.sinav && g.ders === x.ders && g.ad === isAdi(is, x))) {
        ekle.insertAdjacentHTML('afterend', '<p class="hata kucuk" role="alert">Bu iş zaten listende, bitirince yeniden ekleyebilirsin.</p>');
        return;
      }
      await db.konuTekrariEkle(is, x);
      location.hash = '#/bugun';
    } catch (err) {
      yazilamadi([ekle], ekle, err);
    }
  });
}

// ---- Haftanın ve yılın özeti (hesabı ozet.js'te) ----

const ozetVerisi = async () => ({ denemeler: await db.hepsi('denemeler'), sorular: await db.hepsi('sorular'),
  biten: (await db.ayarGetir('gorevler')) ?? {}, odak: await db.odakKayitlari() });
const binli = (n) => n.toLocaleString('tr-TR');

async function ozetSayfasi(hangi) {
  const gecenMi = hangi === 'gecen';
  const veri = await ozetVerisi();
  const [ilk, son] = takvimHaftasi(bugun(), gecenMi ? -1 : 0);
  const [o, onceki] = [donemOzeti(veri, ilk, son), donemOzeti(veri, ...takvimHaftasi(bugun(), gecenMi ? -2 : -1))];
  const satirlar = [['is', 'Biten iş'], ['deneme', 'Deneme'], ['eklenen', 'Eklediğin soru'], ['cozulen', "Tekrar'da çözdüğün soru"], ['gunluk', 'Paragraf ve problem sorusu'], ['odakDk', 'Odak sayacı']]
    .filter(([k]) => o[k]).map(([k, ad]) => {
      const yaz = (n) => (k === 'odakDk' ? sureYaz(n) : binli(n));
      // Yalnızca artış söylenir. Tekrar'daki eski cevaplar saklanmadığı için onda karşılaştırma yok
      const artti = k !== 'cozulen' && onceki[k] && o[k] > onceki[k];
      return `<li><span>${ad}${artti ? `<small class="soluk">önceki hafta ${esc(yaz(onceki[k]))}</small>` : ''}</span><b>${esc(yaz(o[k]))}</b></li>`;
    });
  ustCubuk('Haftanın özeti', '#/bugun');
  ana.innerHTML = `
    <nav class="segment" aria-label="Hangi hafta">
      <a href="#/ozet/gecen" data-yerinde ${gecenMi ? 'aria-current="page"' : ''}>Geçen hafta</a>
      <a href="#/ozet" data-yerinde ${gecenMi ? '' : 'aria-current="page"'}>Bu hafta</a>
    </nav>
    <p class="soluk kucuk">${kisaTarih(ilk)} ile ${kisaTarih(son)} arası</p>
    ${satirlar.length ? `<section class="kutu"><h2>${o.gun ? `${o.gun} gün çalıştın` : 'Yaptıkların'}</h2><ul class="ozet-liste">${satirlar.join('')}</ul></section>`
      : `<p class="kutu bos">${gecenMi ? 'Geçen haftadan kayıt yok.' : 'Bu hafta daha kayıt yok. Bir iş bitirince ya da deneme girince burada görünür.'}</p>`}`;
}

// Sınavdan önceki hafta: neden ekranı gibi kaydırılır. Yalnızca sayısı olan sayfalar çıkar, düşen net yazılmaz
async function yilOzetiSayfasi() {
  const seri = await seriOku((await planOku()).seriGirdisi);
  const o = yilOzeti(await ozetVerisi(), bugun(), Math.max(seri?.sayi ?? 0, enUzunSeri(seri?.sonuclar)));
  const net = (n) => sayiYaz(Math.round(n * 10) / 10);
  const sayfalar = [
    o.deneme && { sayi: binli(o.deneme), ad: 'deneme çözdün', alt: o.soru ? `Bu denemelerde ${binli(o.soru)} soruya cevap verdin, ${binli(o.dogru)} tanesi doğru.` : '', kart: 'deneme' },
    o.artis ? { sayi: `+${net(o.artis.fark)}`, ad: `net, ${sinavAdi(o.artis.tur)}`, alt: `İlk denemelerinde ortalaman ${net(o.artis.ilk)} netti, son denemelerinde ${net(o.artis.son)}.`, kart: `net arttı, ${sinavAdi(o.artis.tur)}` }
      : o.rekor && { sayi: sayiYaz(o.rekor.net), ad: `net, ${sinavAdi(o.rekor.tur)} rekorun`, alt: '', kart: `net, ${sinavAdi(o.rekor.tur)} rekorum` },
    o.cozulen && { sayi: binli(o.cozulen), ad: 'soruyu yeniden çözdün', alt: 'Denemede ya da testte yapamamıştın, sonra kendin çözdün.', kart: 'soruyu yeniden çözdüm' },
    o.duzelen.length && { sayi: binli(o.duzelen.length), ad: 'konuyu düzelttin', alt: `${o.duzelen.slice(0, 3).map((x) => x.konu).join(', ')}. Son denemelerinde bunlara hiç takılmadın.`, kart: 'konuyu düzelttim' },
    (o.is || o.odakDk >= 60) && { sayi: o.is ? binli(o.is) : sureYaz(o.odakDk), ad: o.is ? 'iş bitirdin' : 'odaklandın',
      alt: [o.is && o.odakDk >= 60 && `Odak sayacında ${sureYaz(o.odakDk)} çalıştın.`, o.enUzunSeri > 1 && `En uzun serin ${o.enUzunSeri} gün.`].filter(Boolean).join(' '), kart: o.is ? 'iş bitirdim' : 'odaklandım' },
  ].filter(Boolean);
  document.body.classList.add('kaydir-sayfasi', 'soru-sayfasi');
  ustCubuk('Bu senen', '#/bugun');
  ana.innerHTML = `<div class="kaydir" id="kaydir">
    <section class="kaydir-soru kaydir-son yil"><h2>Bu sene neler yaptın?</h2>
      <p>${sayfalar.length ? 'Kaydır, bakalım.' : 'Bu sene için kayıt yok ama önemli olan çalıştıkların.'}</p></section>
    ${sayfalar.map((x) => `<section class="kaydir-soru kaydir-son yil"><p class="yil-sayi${x.sayi.length > 6 ? ' uzun' : ''}">${esc(x.sayi)}</p><h2>${esc(x.ad)}</h2>${x.alt ? `<p>${esc(x.alt)}</p>` : ''}</section>`).join('')}
    <section class="kaydir-soru kaydir-son yil"><h2>Çok çalıştın</h2>
      <p>Umarız emeklerinin karşılığını alırsın. Sınavında başarılar dileriz!</p>
      ${sayfalar.length ? '<button class="buton birincil" type="button" id="yilPaylas">Özetimi paylaş</button><p class="kucuk hata" role="status" hidden></p>' : ''}
      <a class="buton" href="#/bugun">Bugün'e dön</a></section></div>`;
  const paylas = document.getElementById('yilPaylas');
  if (paylas) paylasDugmesi(paylas, ({ yilKarti }) => yilKarti(sayfalar.map((x) => ({ sayi: x.sayi, ad: x.kart }))), {
    ad: 'optik-kaydi-bu-senem.png', baslik: 'Yıl özetin', alt: 'Bu senenin sayıları', ipucu: 'Kartta yalnızca sayılar var, konuların yazmaz.' });
}

// ---- Odak sayacı (hesabı odak.js'te) ----

const dakika = (sn) => Math.round(sn / 60);
let odakMesaji = ''; // durdurunca sayfa yeniden çizilir, sonucu bir kez yazar

async function odakSayfasi() {
  const [kayitlar, suren, denemeler, program] = await Promise.all([db.odakKayitlari(), db.ayarGetir('odakSuren'), db.hepsi('denemeler'), programKayitlari()]);
  if (acikSayfa() !== 'odak') return; // bu arada başka sayfaya geçildi
  const alan = program.find((k) => k.id === CEVAP)?.alan;
  const turler = new Set([...denemeler.map((d) => d.tur), ...(alan ? programTurleri(alan) : [])]);
  const adlar = [...new Set(Object.keys(SINAVLAR).filter((t) => !turler.size || turler.has(t)).flatMap((t) => dersler(t).map((d) => d.ad)))];
  const son = kayitlar.at(-1)?.ders;
  if (son && !adlar.includes(son)) adlar.unshift(son);
  const gun = bugun();
  const sonlar = kayitlar.filter((k) => calismaGunu(k.basla) >= gunEkle(gun, -6)).reverse();
  const toplamlari = (baslik, l) => (l.length ? `<h3 class="baslik">${baslik}</h3>
    <div class="kutu">${cubuklar(l.map((x) => ({ etiket: esc(x.ders), deger: x.sn, degerYazi: sureYaz(dakika(x.sn)) })))}
      ${l.length > 1 ? `<p class="soluk kucuk">Toplam ${sureYaz(dakika(l.reduce((t, x) => t + x.sn, 0)))}</p>` : ''}</div>` : '');
  const mesaj = odakMesaji;
  odakMesaji = '';

  ustCubuk('Odak sayacı', '#/bugun');
  ana.innerHTML = `
    <section class="kutu odak">
      ${suren ? `<p class="odak-ders">${esc(suren.ders)}</p>
        <p class="odak-sayac" id="odakSayac" role="timer"></p>
        <button class="buton birincil genis" type="button" id="odakDur">Durdur</button>
        <p class="soluk kucuk">Uygulamadan çıksan da sayaç sürer.</p>`
      : `<label class="alan">Hangi derse çalışacaksın?
          <select id="odakDers">${son ? '' : '<option value="">Ders seç</option>'}${adlar.map((ad) => `<option${ad === son ? ' selected' : ''}>${esc(ad)}</option>`).join('')}</select></label>
        <button class="buton birincil genis" type="button" id="odakBasla"${son ? '' : ' disabled'}>Başlat</button>`}
      <p class="kucuk" id="odakMesaj" role="status"${mesaj ? '' : ' hidden'}>${esc(mesaj)}</p>
    </section>
    ${toplamlari('Bugün', odakToplami(kayitlar, gun))}
    ${toplamlari('Son 7 gün', odakToplami(kayitlar, gunEkle(gun, -6), gun))}
    ${sonlar.length ? `<details class="katlanan"><summary>Son 7 günün kayıtları (${sonlar.length})${simge('asagi')}</summary>
      <ul class="gorevler">${sonlar.map((k) => `<li class="gorev"><div class="gorev-yazi"><span class="gorev-ad">${esc(k.ders)}</span>
        <span class="soluk kucuk">${kisaTarih(calismaGunu(k.basla))}, ${new Date(k.basla).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}, ${sureYaz(dakika(k.sn))}</span></div>
        <button class="buton" type="button" data-odak-sil="${esc(k.id)}" aria-label="Sil: ${esc(k.ders)}">Sil</button></li>`).join('')}</ul></details>` : ''}`;
  const yenile = () => yerindeCiz(odakSayfasi);

  ana.querySelectorAll('[data-odak-sil]').forEach((b) => b.addEventListener('click', async () => {
    b.disabled = true;
    await db.odakSil(b.dataset.odakSil);
    yenile();
  }));
  if (!suren) {
    const [sec, basla] = [document.getElementById('odakDers'), document.getElementById('odakBasla')];
    sec.addEventListener('change', () => { basla.disabled = !sec.value; });
    basla.addEventListener('click', async () => {
      basla.disabled = true;
      await db.odakBaslat(sec.value);
      yenile();
    });
    return;
  }

  const gecen = () => Math.max(0, Math.floor((Date.now() - suren.basla) / 1000));
  const sayac = document.getElementById('odakSayac');
  const yaz = () => { sayac.textContent = sayacYazisi(gecen()); };
  yaz();
  const saat = setInterval(() => (sayac.isConnected ? yaz() : clearInterval(saat)), 1000);
  const bitir = async (sn) => {
    await db.odakBitir(suren, sn);
    odakMesaji = sn ? `${suren.ders} için ${sureYaz(dakika(sn))} kaydedildi.` : 'Kaydedilmedi.';
    yenile();
  };
  document.getElementById('odakDur').addEventListener('click', async (e) => {
    const [dugme, sn] = [e.currentTarget, gecen()];
    dugme.disabled = true;
    if (sn < EN_KISA_SN) {
      await db.odakBitir(suren, null);
      odakMesaji = '1 dakikadan kısa sürdü, kaydedilmedi.';
      return yenile();
    }
    if (sn <= UZUN_SN) return bitir(sn);
    // Unutulmuş olabilir: gerçek süreyi öğrenci yazar
    clearInterval(saat);
    dugme.insertAdjacentHTML('afterend', `<form class="gorev-sonuc"><p>Sayaç ${sureYaz(dakika(sn))} açık kaldı. Kaç dakika çalıştın?</p>
      <label class="kucuk">Dakika<input type="number" inputmode="numeric" min="1" max="${Math.min(1440, Math.floor(sn / 60))}" required></label>
      <button class="buton birincil">Kaydet</button><button class="buton" type="button">Kaydetme</button></form>`);
    dugme.hidden = true;
    const form = dugme.nextElementSibling;
    form.querySelector('input').focus();
    form.querySelector('[type="button"]').addEventListener('click', () => bitir(null));
    form.addEventListener('submit', (olay) => {
      olay.preventDefault();
      form.querySelector('.birincil').disabled = true;
      bitir(Number(form.querySelector('input').value) * 60);
    });
  });
}

// ---- Haftalık program (hesabı program.js'te) ----

async function programGirdisi(cevap) {
  const simdi = new Date();
  const [denemeler, sorular, takvim, kayitlar, biten, gunluk, hedefNetler] = await Promise.all([db.hepsi('denemeler'), db.hepsi('sorular'),
    db.denemeTakvimi(), programKayitlari(), db.ayarGetir('gorevler'), db.gunlukSoru(), db.hedefNetler()]);
  return { cevap: cevap ?? kayitlar.find((k) => k.id === CEVAP), denemeler, sorular, takvim, kayitlar, biten: biten ?? {}, gunlukDk: gunlukSuresi(gunluk), hedefNetler,
    // Gece yarısına kalan dakika, sonrasında (04:00'e kadar) 0: gece kurulan program bugüne iş yazmasın
    bugun: bugun(), kalanDk: simdi.getHours() < GUN_SONU_SAAT ? 0 : 24 * 60 - simdi.getHours() * 60 - simdi.getMinutes() };
}

// Bugünden (dondurulmuşsa dönüş gününden) başlayan yedi günü kurar, cevaplarla birlikte tek işlemde yazar
async function haftayiKur(cevap, ek = {}, gun = bugun()) {
  const girdi = { ...await programGirdisi(cevap), ...ek };
  haftaNotu = null;
  await db.programYaz(...(cevap.don > bugun() ? programiDondur(girdi, bugun(), cevap.don) : [cevap, ...haftaKur(girdi, gun)]));
}

const donukMu = (cevap) => !!cevap && !cevap.kapali && cevap.don > bugun();

// "Şimdi devam et": bugünden yeni bir hafta kurulur
const programaDevam = ({ don, ...cevap }) => haftayiKur(cevap);

const haftaSuruyor = (girdi, gun = bugun()) => !!programDurumu(girdi.kayitlar, girdi.biten, gun).hafta;

// "Haftayı toparla". Gece yarısı geçip hafta dolduysa null
async function haftayiYenidenDagit() {
  const girdi = await programGirdisi();
  if (!haftaSuruyor(girdi)) return null;
  const sonuc = haftayiToparla(girdi, bugun());
  await db.programYaz(sonuc.hafta);
  return sonuc;
}

// Takvime deneme eklenince o gün hafifler, silinince eski yükünü alır. Takvim o sırada kaydedilmiştir:
// program yazılamazsa hata atmaz, kullanıcıya söylenecek yazıyı döner
async function programaYansit(...tarihler) {
  try {
    const girdi = await programGirdisi();
    const gun = programGunu(girdi.cevap, bugun()); // dondurulmuşsa dönüş haftası
    if (haftaSuruyor(girdi, gun)) await db.programYaz(takvimiYansit(girdi, gun, tarihler));
    return '';
  } catch (err) {
    console.error(err);
    return `Takvimin kaydedildi ama haftalık programın güncellenemedi: ${err.message}`;
  }
}

// Kayıt yazılamadı (telefonda yer kalmamış olabilir): düğmeler yeniden açılır, nedeni öğenin altında yazar
function yazilamadi(dugmeler, oge, err, ne = 'Kaydedilemedi') {
  console.error(err);
  dugmeler.forEach((d) => { d.disabled = false; });
  if (oge.nextElementSibling?.matches('.hata')) oge.nextElementSibling.remove();
  oge.insertAdjacentHTML('afterend', `<p class="hata kucuk" role="alert">${ne}: ${esc(err.message)}</p>`);
}

const YUK_CEVAPLARI = [['az', 'Azdı'], ['tam', 'Tamdı'], ['cok', 'Çoktu']];
// Cevabın ne yaptığı görünsün. degisti: yük sınırına dayanmışsa hafta aynı kalır
const yukNotu = (cevap, degisti) => (cevap === 'tam' ? 'Yeni haftan kuruldu, yoğunluğu aynı.'
  : !degisti ? `Yeni haftan kuruldu. Yoğunluk artık daha fazla ${cevap === 'az' ? 'artmıyor' : 'azalmıyor'}; istersen Haftalık program'dan saatlerini değiştir.`
  : cevap === 'az' ? 'Yeni haftan kuruldu, geçen haftadan biraz yoğun.' : 'Yeni haftan kuruldu, geçen haftadan biraz hafif.');
function haftaSorusu(onceki, biten) {
  const isler = (onceki?.gunler ?? []).flatMap((g) => g.gorevler);
  return `<section class="kutu siradaki" aria-labelledby="siradakiAd">
      <p class="siradaki-etiket">Yeni haftan için tek soru</p>
      <h2 id="siradakiAd" class="orta">Geçen haftanın programı nasıldı?</h2>
      <p class="soluk">${isler.length ? `${isler.length} işten ${isler.filter((g) => biten[g.id]).length} tanesini yaptın. ` : ''}Yenisi cevabına ve son denemelerine göre kurulur.</p>
      <div class="siradaki-dugmeler esit">${YUK_CEVAPLARI.map(([k, ad]) => `<button class="buton" type="button" data-hafta="${k}">${ad}</button>`).join('')}</div>
      <p class="kucuk soluk">Bugün cevaplamazsan yarın aynı yoğunlukla kurulur.</p>
    </section>`;
}

// Önceki günlerin yapılmayanları bugüne yığılmaz; kullanıcı ya bitti der ya haftayı toparlar
function kacanKutusu({ kacan }, satir, toparlandi, acik) {
  const cikan = toparlandi && toparlandi.once - toparlandi.kalan;
  const bilgi = toparlandi ? `<p class="kucuk" role="status" tabindex="-1" id="toparlandi">${toparlandi.kalan
    ? `Haftan toparlandı: ${toparlandi.kalan} iş önündeki günlere dağıtıldı${cikan ? `, ${cikan} iş çıkarıldı` : ''}.`
    : 'Yapılmayan işler çıkarıldı.'}${toparlandi.sigmayanDeneme.length ? ` Kaçan ${toparlandi.sigmayanDeneme.join(' ve ')} denemen kalan günlere sığmadı.` : ''}</p>` : '';
  if (!kacan.length) return bilgi && `<section class="kutu eksikler">${bilgi}</section>`;
  return `<section class="kutu eksikler" aria-labelledby="kacanBaslik">
      <h2 id="kacanBaslik">Önceki günlerden ${kacan.length} iş kaldı</h2>
      <p class="soluk kucuk">Yaptıysan işaretle. Yapamadıysan haftanı toparla: işler önündeki günlere dağıtılır, sığmazsa en çok iş biriken dersten kısılır.</p>
      <button class="buton birincil genis" type="button" data-toparla>Haftayı toparla</button>
      <details class="kacan-isler" id="kacanIsler"${acik ? ' open' : ''}><summary>Kalan işleri göster</summary><ul class="gorevler">${kacan.map(satir).join('')}</ul></details>
      ${bilgi}
    </section>`;
}

// "28 Aralık Pazartesi"
const uzunGun = (tarih) => new Date(tarih + 'T00:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' });

// ---- Programı dondurma ----

const DONUSLER = [[1, 'Yarın'], [3, '3 gün sonra'], [7, '1 hafta sonra']];
const EN_UZUN_ARA = 30; // gün
function dondurmaHtml(don) {
  const form = `<form id="dondurForm" novalidate>
      <p class="soluk kucuk">Döneceğin güne kadar iş, paragraf, problem ve tekrar hatırlatması çıkmaz. Dönünce o günden başlayan yeni yedi gün kurulur, konuların kaldığı yerden sürer.</p>
      <div class="cipler">${DONUSLER.map(([n, ad]) => `<button type="button" class="cip" data-donus="${gunEkle(bugun(), n)}" aria-pressed="${gunEkle(bugun(), n) === don}">${ad}</button>`).join('')}</div>
      <label class="alan">Döneceğin gün
        <input type="date" name="don" min="${gunEkle(bugun(), 1)}" max="${gunEkle(bugun(), EN_UZUN_ARA)}" value="${don ?? ''}"></label>
      <p class="hata kucuk" role="alert" hidden></p>
      <button class="buton genis">${don ? 'Dönüş gününü değiştir' : 'Dondur'}</button>
    </form>`;
  return don ? `<section class="kutu dondur"><h3>Programın donduruldu</h3><p>${uzunGun(don)} günü devam ediyor.</p>
      <button class="buton birincil genis" type="button" id="donBitir">Şimdi devam et</button>
      <details><summary>Dönüş gününü değiştir</summary>${form}</details></section>`
    : `<details class="kutu dondur"><summary>Programı dondur <span class="soluk kucuk">tatil, hastalık</span></summary>${form}</details>`;
}

// eksikBul: programın cevaplarında eksik varsa yazısı
function dondurmaBagla(eksikBul, dondur, devam) {
  const form = document.getElementById('dondurForm');
  const hata = form.querySelector('.hata');
  const hataYaz = (metin) => { hata.textContent = metin; hata.hidden = !metin; };
  const isaretle = () => form.querySelectorAll('[data-donus]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.donus === form.elements.don.value)));
  form.addEventListener('click', (e) => {
    const b = e.target.closest('[data-donus]');
    if (!b) return;
    form.elements.don.value = b.dataset.donus;
    isaretle();
    hataYaz('');
  });
  form.elements.don.addEventListener('input', isaretle);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const don = form.elements.don.value;
    const dugme = form.querySelector('.genis');
    hataYaz(!don ? 'Döneceğin günü seç.' : don <= bugun() ? 'Dönüş günü en erken yarın olabilir.'
      : don > gunEkle(bugun(), EN_UZUN_ARA) ? `En çok ${EN_UZUN_ARA} gün dondurabilirsin.` : eksikBul());
    if (!hata.hidden || dugme.disabled) return;
    dugme.disabled = true;
    try {
      await dondur(don);
      location.hash = '#/bugun';
    } catch (err) {
      yazilamadi([dugme], dugme, err);
    }
  });
  const bitir = document.getElementById('donBitir');
  bitir?.addEventListener('click', async () => {
    const eksik = eksikBul();
    if (eksik) return yazilamadi([bitir], bitir, new Error(eksik));
    bitir.disabled = true;
    try {
      await devam();
      location.hash = '#/bugun';
    } catch (err) {
      yazilamadi([bitir], bitir, err);
    }
  });
}

// ---- Her gün paragraf ve problem (hesabı gunluk.js'te) ----

// Son 7 gün ve önceki 7 gün. Geçmiş'te TYT'nin altında ve ayar sayfasında; hiç çözülmediyse boş
async function gunlukBolumu() {
  const l = gunlukGidisat(await db.gunlukSoru(), (await db.ayarGetir('gorevler')) ?? {}, bugun());
  if (!l.length) return '';
  const donem = (ad, x) => (x ? `<li><span>${ad}</span><b>${[x.sure !== null && sureYaz(Math.max(1, Math.round(x.sure))), x.yanlis !== null && `${sayiYaz(Math.round(x.yanlis * 10) / 10)} yanlış`]
    .filter(Boolean).join(', ') || 'süre ve yanlış yazmadın'}</b><span class="soluk kucuk">${x.gun} günde ${x.soru} soru</span></li>` : '');
  return `<h3 class="baslik">Paragraf ve problem</h3>
    <div class="kutu gunluk-gidisat">${l.map((g) => `<h4>${g.ad} <span class="soluk kucuk">${g.adet} soruda ortalama</span></h4>
      <ul>${donem('Son 7 gün', g.son)}${donem('Önceki 7 gün', g.onceki)}</ul>`).join('')}
      <p class="soluk kucuk">Bunlar net hesabına girmez.</p></div>`;
}

async function gunlukSayfasi() {
  const ayar = await db.gunlukSoru();
  const program = programDurumu(await programKayitlari(), {}, bugun());
  const gidisat = await gunlukBolumu();
  if (!location.hash.startsWith('#/gunluk')) return; // bu arada başka sayfaya geçildi
  ustCubuk('Paragraf ve problem', '#/bugun');
  ana.innerHTML = `
    <p class="soluk">Günde kaç soru çözeceğini yaz, Bugün'deki işlerin arasında çıksın. İstemediğini boş bırak. Çözmediğin gün ertesi güne eklenmez.</p>
    <form class="kutu" id="gunlukForm">
      <div class="iki-alan">${Object.entries(GUNLUK).map(([tur, { ad }]) => `<label class="alan">Günde kaç ${ad.toLocaleLowerCase('tr')}?
        <input type="number" name="${tur}" min="0" max="${GUNLUK_EN_COK}" inputmode="numeric" placeholder="Örn. 20" value="${ayar.find((x) => x.id === tur)?.adet ?? ''}"></label>`).join('')}</div>
      ${program.acik ? `<p class="soluk kucuk">Süresi programındaki çalışma saatinden düşülür, dinlenme günlerinde çıkmaz.${program.hafta || program.donuk
        ? ` Sayıyı değiştirirsen programın ${program.donuk ? 'döneceğin günden' : 'bugünden'} başlayan yeni yedi gün olarak kurulur: bitirdiklerin durur, önceki günlerden kalanlar silinir.` : ''}</p>
      <p class="uyari kucuk" id="gunlukUyari" role="status" hidden></p>` : ''}
      <button class="buton birincil genis">Kaydet</button>
    </form>${gidisat}`;
  const form = document.getElementById('gunlukForm');
  const secilen = () => Object.keys(GUNLUK).map((id) => ({ id, adet: Math.trunc(Number(form.elements[id].value)) })).filter((x) => x.adet > 0);
  const uyar = () => {
    const yer = document.getElementById('gunlukUyari');
    const n = program.acik ? derssizGun(program.cevap, gunlukSuresi(secilen())) : 0;
    if (!yer) return;
    yer.hidden = !n;
    yer.textContent = n ? `Bu kadar soru günde ${sureYaz(gunlukSuresi(secilen()))} sürer; haftanın ${n} gününde derslere yer kalmaz.` : '';
  };
  uyar();
  form.addEventListener('input', uyar);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const dugme = form.querySelector('.genis');
    if (dugme.disabled) return;
    dugme.disabled = true;
    const gunlukDk = gunlukSuresi(secilen());
    try {
      // Önce program: yazılamazsa sayı da eski kalır, sonraki denemede fark yine görülür
      if ((program.hafta || program.donuk) && gunlukDk !== gunlukSuresi(ayar)) await haftayiKur(program.cevap, { gunlukDk });
      await db.gunlukYaz(secilen());
      location.hash = '#/bugun';
    } catch (err) {
      yazilamadi([dugme], dugme, err);
    }
  });
}

const GUNLER = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const GUN_ADLARI = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
const ZOR_SINIRI = 3;

const PROGRAM_TASLAK = 'programTaslagi'; // localStorage: { temel: üstüne yazıldığı kayıt, c: kaydedilmemiş cevaplar }
// Program okulun önüne geçmesin: hangi konuların yazılmayacağı (program.js OKUL_AYI)
const sinifNotu = (sinif) => ({
  11: 'Matematik, fen ve tarihte 12. sınıfın ve bu yıl daha işlenmemiş olan konular, sen öne almadıkça yazılmaz.',
  12: 'Okulda daha işlenmemiş matematik ve fen konuları, sen öne almadıkça yazılmaz.',
  mezun: 'Bütün konular sırayla yazılır.',
}[sinif] ?? 'Okulda daha işlenmemiş konuları yazmamak için soruyoruz.');

async function programSayfasi() {
  if ((await kocPlani()) || (await planBekliyor())) return location.replace('#/bugun');
  const eski = (await db.program()).find((k) => k.id === CEVAP);
  const [denemeler, gunlukDk] = [await db.hepsi('denemeler'), gunlukSuresi(await db.gunlukSoru())];
  if (!location.hash.startsWith('#/program')) return; // bu arada başka sayfaya geçildi
  const sonAlan = [...denemeler].sort((a, b) => b.tarih.localeCompare(a.tarih)).find((d) => d.tur !== 'TYT')?.tur;
  const temel = JSON.stringify(eski ?? null);
  const c = eski ? sinifiGuncelle(structuredClone(eski), bugun()) : { id: CEVAP, alan: ALANLAR[sonAlan] ? sonAlan : '', saat: [2, 2, 2, 2, 2, 4, 4], bitis: {}, zor: [], tarz: 'karisik', denemeGunleri: [], carpan: 1 };
  if (!c.sinif) for (const k in c.bitis) c.bitis[k] ||= 1; // v1.89'da 0 "Az" demekti
  c.durum ??= {};
  c.one ??= [];
  // Kaydedilmeden sayfadan çıkılırsa işaretlenenler durur; bu arada program değiştiyse taslak geçersizdir
  const ilkHali = JSON.stringify(c);
  let taslak = null;
  try { taslak = JSON.parse(localStorage.getItem(PROGRAM_TASLAK)); } catch { /* bozuksa yok say */ }
  if (taslak?.temel === temel) {
    for (const k in c) delete c[k]; // taslakta silinen alan (sıralama) eskisinden geri gelmesin
    Object.assign(c, taslak.c);
  } else taslak = null;
  const acik = !!eski && !eski.kapali;
  ustCubuk('Haftalık program', '#/bugun');
  const cip = (ad, alan, deger, secili, etiket = '') =>
    `<button type="button" class="cip" data-${alan}="${esc(deger)}" aria-pressed="${secili}"${etiket && ` aria-label="${etiket}"`}>${ad}</button>`;
  const donuk = acik && c.don > bugun();
  ana.innerHTML = `
    ${acik ? dondurmaHtml(donuk ? c.don : null) : ''}
    <p class="soluk">${donuk ? 'Cevaplarını değiştirip kaydedersen program döneceğin günden başlayarak yeniden kurulur.'
      : acik ? 'Cevaplarını değiştirip kaydedersen program bugünden başlayarak yeniden kurulur. Bitirdiğin işler durur.'
      : 'Altı soru, yaklaşık bir dakika; hedef sıralaman da varsa yedi. Her gün ne çalışacağın Bugün\'de yazar.'}</p>
    ${taslak ? '<p class="oneri" id="taslakNot">Kaydetmediğin cevapların duruyor. <button class="baglanti-dugme" type="button">Baştan al</button></p>' : ''}
    <form id="programForm" novalidate>
      <section class="kutu"><h3>1. Alanın ne?</h3>
        <div class="cipler" id="alanlar">${Object.entries(ALANLAR).map(([k, ad]) => cip(ad, 'alan', k, k === c.alan)).join('')}</div>
        <div class="cipler sinif">${[['11', '11. sınıfım'], ['12', '12. sınıfım'], ['mezun', 'Mezunum']].map(([k, ad]) => cip(ad, 'sinif', k, c.sinif === k)).join('')}</div>
        <p class="soluk kucuk" id="sinifNot">${sinifNotu(c.sinif)}</p></section>
      <section class="kutu"><h3>2. Hangi gün kaç saat çalışabilirsin?</h3>
        <p class="soluk kucuk">Okul ve dershane dışında, kendi başına. 0 dinlenme günü demek.</p>
        <div class="gun-saatleri">${GUNLER.map((g, i) => `<label>${g}<select name="saat${i}" aria-label="${GUN_ADLARI[i]}, saat">${
          Array.from({ length: Math.max(10, c.saat[i]) + 1 }, (_, s) => `<option${s === c.saat[i] ? ' selected' : ''}>${s}</option>`).join('')}</select></label>`).join('')}</div></section>
      <section class="kutu" id="bitisKutu"></section>
      <section class="kutu" id="zorKutu"></section>
      <section class="kutu"><h3>5. Nasıl çalışmayı seversin?</h3>
        <div class="cipler">${cip('Her gün karışık', 'tarz', 'karisik', c.tarz !== 'tek')}${cip('Dersleri tek tek bitirerek', 'tarz', 'tek', c.tarz === 'tek')}</div></section>
      <section class="kutu"><h3>6. Hangi günler deneme çözüyorsun?</h3>
        <p class="soluk kucuk">Kendi başına çözdüklerin; çözmüyorsan boş bırak. Deneme incelemesiyle 3,5 saat sürer, saati yetmeyen güne yazılmaz. Dershanedekileri Bugün'deki Deneme takvimi'ne yaz, o günler kendiliğinden hafifler.</p>
        <div class="cipler gun-cipleri">${GUNLER.map((g, i) => cip(g, 'gun', i, c.denemeGunleri.includes(i), GUN_ADLARI[i])).join('')}</div></section>
      <section class="kutu"><h3>7. Hedef sıralaman kaç? <span class="soluk kucuk">(isteğe bağlı)</span></h3>
        <p class="soluk kucuk">Yazarsan net hedefin bulunur; program, son denemelerinde hedefine en uzak kaldığın derslere daha çok yer verir.</p>
        <label class="kucuk">Başarı sırası<input type="text" inputmode="numeric" name="hedefSira" maxlength="9" placeholder="ör. 20000" value="${c.hedefSira ?? ''}"></label>
        <p class="kucuk" id="hedefSonuc" aria-live="polite"></p></section>
      <p class="hata" id="programHata" role="alert" hidden></p>
      <section class="kutu" id="dersSor" hidden><h3 tabindex="-1">Derslerini seçmedin</h3>
        <p>Böyle kurarsan işlerde konu adı çıkmaz, "kaldığın konudan devam et" yazar. Sonra Haftalık program'dan da seçebilirsin.</p>
        <p class="soluk kucuk">Bir derse hiç başlamadıysan "Hiç" de, program ilk konudan başlar.</p>
        <div class="siradaki-dugmeler esit"><button class="buton">Böyle kur</button>
          <button class="buton birincil" type="button" data-ders-sec>Derslerimi seç</button></div></section>
      <button class="buton birincil genis" id="programKur">${acik ? 'Kaydet ve yeniden kur' : 'Programımı kur'}</button>
      ${acik ? '<button class="buton genis program-kapat" type="button" data-program-kapat>Programı kapat</button>' : ''}
    </form>`;
  const form = document.getElementById('programForm');
  const hata = document.getElementById('programHata');

  // "Bir kısmı" denen dersin konuları. Hiç işaretlenmezse program konu adı yazmaz (program.js konuDurumu)
  const bitisMi = (anahtar, i) => (c.bitis[anahtar] === 2 ? 1 : c.bitis[anahtar]) === Number(i);
  const KONU_DURUMLARI = ['Bakmadım', 'Biraz', 'Bitti'];
  const konulari = (anahtar) => dersBul(...anahtar.split('|')).konular;
  const konuOzeti = (anahtar) => {
    const say = (n) => konulari(anahtar).filter((k) => c.durum[`${anahtar}|${k}`] === n).length;
    return say(1) + say(2) ? `Konular: ${say(2)}/${konulari(anahtar).length} bitti${say(1) ? `, ${say(1)} biraz` : ''}` : 'Konularını işaretle';
  };
  const oneSecenekleri = (anahtar) => {
    const secili = c.one.find((k) => k.startsWith(`${anahtar}|`) && c.durum[k] !== 2);
    const sirada = siradakiKonu({ ...c, one: [] }, anahtar, bugun());
    return `<option value="">Sırayla${sirada ? ` (${esc(sirada)})` : ''}</option>${konulari(anahtar).map((k) => `${anahtar}|${k}`).filter((k) => c.durum[k] !== 2)
      .map((k) => `<option value="${esc(k)}"${k === secili ? ' selected' : ''}>${esc(k.split('|')[2])}</option>`).join('')}`;
  };
  const konulariHtml = (anahtar, ac) => (![1, 2].includes(c.bitis[anahtar]) ? '' : `<details class="ders-konular"${ac ? ' open' : ''}><summary>${konuOzeti(anahtar)}</summary>
      <p class="soluk kucuk">Seçmediğin konu bakmadım sayılır. Hiçbirini seçmezsen program konu adı yazmaz, "kaldığın konudan devam et" der.</p>
      <button class="buton genis" type="button" data-konu-sonra>Sonra işaretlerim</button>
      <label class="kucuk">Önce hangi konu gelsin?<select data-one="${esc(anahtar)}">${oneSecenekleri(anahtar)}</select></label>
      ${konulari(anahtar).map((k) => `<div class="konu-durum"><span>${esc(k)}</span>
        <div class="segment" role="group" aria-label="${esc(k)}">${KONU_DURUMLARI.map((ad, i) =>
          `<button type="button" data-konu="${esc(`${anahtar}|${k}`)}" data-durum="${i}" aria-pressed="${i === (c.durum[`${anahtar}|${k}`] ?? 0)}">${ad}</button>`).join('')}</div></div>`).join('')}</details>`);

  // 3 ve 4 alana göre değişir
  function dersleriCiz() {
    const [bitisKutu, zorKutu] = ['bitisKutu', 'zorKutu'].map((x) => document.getElementById(x));
    zorKutu.hidden = !c.alan;
    if (!c.alan) {
      bitisKutu.innerHTML = '<h3>3 ve 4. Derslerin</h3><p class="soluk kucuk">Alanını seçince konularının ne kadarının bittiği ve zorlandığın dersler burada sorulur.</p>';
      return;
    }
    const liste = programDersleri(c.alan);
    const turler = programTurleri(c.alan);
    bitisKutu.innerHTML = `<h3>3. Konuların ne kadarı bitti?</h3>
      <p class="soluk kucuk">"Bir kısmı" dersen konularını tek tek işaretleyebilirsin; program da çalışacağın konunun adını yazar.</p>
      ${turler.map((tur) => `${turler.length > 1 ? `<h4 class="konu-grup">${esc(sinavAdi(tur))}</h4>` : ''}
        ${liste.filter((d) => d.tur === tur).map((d) => `<div class="ders-bitis"><span>${esc(d.ders)}</span>
          <div class="segment" role="group" aria-label="${esc(d.ad)}">${Object.entries(BITIS).map(([i, ad]) =>
            `<button type="button" data-ders="${esc(d.anahtar)}" data-bitis="${i}" aria-pressed="${bitisMi(d.anahtar, i)}">${ad}</button>`).join('')}</div>
          <div class="konu-yeri" data-konu-yeri="${esc(d.anahtar)}">${konulariHtml(d.anahtar)}</div></div>`).join('')}`).join('')}`;
    const bilinen = zorDersler(denemeler, c.alan);
    const adi = (a) => liste.find((d) => d.anahtar === a)?.ad;
    zorKutu.innerHTML = bilinen
      ? `<h3>4. En zorlandığın dersler</h3><p class="soluk kucuk">Denemelerine baktık, en çok net kaybettiklerin: <b>${bilinen.map((a) => esc(adi(a))).join(', ')}</b>. Program bunlara daha çok yer verir.</p>`
      : `<h3>4. En zorlandığın 3 ders hangisi?</h3><div class="cipler">${liste.map((d) => cip(esc(d.ad), 'zor', d.anahtar, c.zor.includes(d.anahtar))).join('')}</div>`;
  }
  dersleriCiz();

  const sec = (secici, secili) => form.querySelectorAll(secici).forEach((b) => b.setAttribute('aria-pressed', String(secili(b.dataset))));
  const degistir = (l, x) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]);
  const bittiYaz = (konu, gun) => {
    c.bittiGun = { ...c.bittiGun };
    if (gun) c.bittiGun[konu] = gun;
    else delete c.bittiGun[konu];
    if (!Object.keys(c.bittiGun).length) delete c.bittiGun;
  };
  form.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.type === 'button') hata.hidden = true; // seçim değişti, eski uyarı kalmasın
    const v = b.dataset;
    if (v.alan) {
      c.alan = v.alan;
      c.zor = [];
      sec('[data-alan]', (x) => x.alan === c.alan);
      dersleriCiz();
    } else if (v.bitis) {
      c.bitis[v.ders] = Number(v.bitis);
      for (const k of Object.keys({ ...eski?.bittiGun, ...c.bittiGun }).filter((x) => x.startsWith(`${v.ders}|`))) bittiYaz(k, v.bitis === '0' ? null : c.bittiGun?.[k] ?? eski?.bittiGun?.[k]);
      sec('[data-bitis]', (x) => bitisMi(x.ders, x.bitis));
      const yer = [...form.querySelectorAll('[data-konu-yeri]')].find((x) => x.dataset.konuYeri === v.ders);
      if (v.bitis !== '1' || !yer.innerHTML) yer.innerHTML = konulariHtml(v.ders, true);
    } else if (v.konu) {
      if (v.durum === '0') delete c.durum[v.konu];
      else c.durum[v.konu] = Number(v.durum);
      // Aralıklı tekrar: "Biraz"dan bitene geçen konu bugün bitmiş sayılır; "Bakmadım"dan geçen eskiden bitirilmiştir, tekrarı gelmez
      bittiYaz(v.konu, v.durum !== '2' ? null : eski?.bittiGun?.[v.konu] ?? (eski?.durum?.[v.konu] === 1 ? bugun() : null));
      sec(`[data-konu="${CSS.escape(v.konu)}"]`, (x) => Number(x.durum) === (c.durum[v.konu] ?? 0));
      const kap = b.closest('details');
      const secim = kap.querySelector('[data-one]');
      kap.querySelector('summary').textContent = konuOzeti(secim.dataset.one);
      secim.innerHTML = oneSecenekleri(secim.dataset.one);
    } else if ('konuSonra' in v) {
      const kap = b.closest('details');
      kap.open = false;
      kap.querySelector('summary').focus();
    } else if (v.sinif) {
      c.sinif = v.sinif;
      c.okulYili = okulYili(bugun());
      sec('[data-sinif]', (x) => x.sinif === c.sinif);
      document.getElementById('sinifNot').textContent = sinifNotu(c.sinif);
      form.querySelectorAll('[data-one]').forEach((x) => { x.innerHTML = oneSecenekleri(x.dataset.one); });
    } else if (v.zor) {
      const yeni = degistir(c.zor, v.zor);
      c.zor = yeni.slice(-ZOR_SINIRI); // dördüncü seçilince ilk seçilen kalkar
      sec('[data-zor]', (x) => c.zor.includes(x.zor));
    } else if (v.tarz) {
      c.tarz = v.tarz;
      sec('[data-tarz]', (x) => x.tarz === c.tarz);
    } else if (v.gun) {
      c.denemeGunleri = degistir(c.denemeGunleri, Number(v.gun));
      sec('[data-gun]', (x) => c.denemeGunleri.includes(Number(x.gun)));
    } else if ('dersSec' in v) {
      dersSor(false);
      document.getElementById('bitisKutu').scrollIntoView({ block: 'start' });
    } else if ('programKapat' in v) {
      // Yanlışlıkla basılmasın: geri açmak yeni bir hafta kurar, bu haftanın yapılmayan işleri gider
      if (!confirm('Programın kapansın mı? Bugün\'de iş çıkmaz, seri de sayılmaz. İstediğin zaman buradan yeniden kurabilirsin.')) return;
      b.disabled = true;
      try {
        const { don, ...cevap } = c;
        await db.programYaz({ ...cevap, kapali: true }); // yeni işaretlenen konular kaybolmasın
      } catch (err) {
        return yazilamadi([b], b, err);
      }
      location.hash = '#/bugun';
    }
  });
  // Hedef sıralama: yazdıkça bulunan netler görünür; kaydedilince hedef netlere de yazılır (haftayiKur onlara bakar)
  const hedefYeri = document.getElementById('hedefSonuc');
  const siraOku = () => basariSirasi(form.elements.hedefSira.value);
  // Net hedefleri yalnızca sıralama ya da alan değişince yazılır: Geçmiş'te elle değiştirilen hedef ezilmesin
  const hedefleriYaz = async () => {
    const n = siralamadanNet(c.alan, siraOku());
    if (!n || (c.alan === eski?.alan && siraOku() === eski.hedefSira)) return;
    await db.hedefYaz('TYT', n.tyt);
    if (n.ayt !== undefined && c.alan !== 'TYT') await db.hedefYaz(c.alan, n.ayt);
  };
  const hedefGoster = () => {
    const sira = siraOku();
    const n = sira && c.alan && siralamadanNet(c.alan, sira);
    hedefYeri.innerHTML = !form.elements.hedefSira.value.trim() ? '' : !c.alan ? 'Önce alanını seç.' : !n ? 'Sıralamayı rakamla yaz, ör. 20000.' : siralamaNetYazisi(c.alan, n);
  };
  form.elements.hedefSira.addEventListener('input', hedefGoster);
  form.addEventListener('click', (e) => { if (e.target.closest('[data-alan]')) hedefGoster(); });
  hedefGoster();
  form.addEventListener('change', (e) => {
    const { one: ders } = e.target.dataset;
    if (!ders) return;
    c.one = c.one.filter((k) => !k.startsWith(`${ders}|`));
    if (e.target.value) c.one.unshift(e.target.value);
  });
  document.querySelector('#taslakNot button')?.addEventListener('click', () => {
    localStorage.removeItem(PROGRAM_TASLAK);
    yerindeCiz(programSayfasi);
  });
  const cevaplariOku = () => {
    c.saat = GUNLER.map((_, i) => Number(form.elements[`saat${i}`].value));
    if (siraOku()) c.hedefSira = siraOku();
    else delete c.hedefSira;
  };
  const sakla = () => {
    cevaplariOku();
    try {
      if (JSON.stringify(c) === ilkHali) localStorage.removeItem(PROGRAM_TASLAK);
      else yerelYaz(PROGRAM_TASLAK, JSON.stringify({ temel, c }));
    } catch { /* yer yoksa taslak saklanmaz */ }
  };
  form.addEventListener('click', sakla); // yukarıdakilerden sonra çalışır
  form.addEventListener('change', sakla);
  const yetmeyenGun = () => {
    const l = yetmeyenDenemeGunleri(c, gunlukDk).sort().map((i) => GUN_ADLARI[i]);
    return l.length ? `${l.join(' ve ')} için yazdığın saat denemeye yetmiyor; deneme incelemesiyle 3,5 saat sürer${gunlukDk ? `, her günkü paragraf ve problemin de ${gunlukDk} dakika` : ''}. Saati artır ya da o günü deneme günlerinden çıkar.` : '';
  };
  const eksikBul = (kurarken = true) => { // dondurma ve devam, eskiden kaydedilmiş saat yüzünden takılmasın
    cevaplariOku();
    return !c.alan ? 'Önce alanını seç.' : !c.sinif ? 'Kaçıncı sınıfta ya da mezun mu olduğunu seç.' : !c.saat.some(Boolean) && !c.denemeGunleri.length ? 'En az bir güne çalışma saati yaz.'
      : (kurarken && yetmeyenGun()) || (form.elements.hedefSira.value.trim() && !siraOku() ? 'Hedef sıralamanı rakamla yaz, ör. 20000. İstemiyorsan boş bırak.' : '');
  };
  // Aşağıda değiştirilip kaydedilmemiş cevaplar da birlikte yazılır, kaybolmasın
  if (acik) dondurmaBagla(() => eksikBul(false), async (don) => { await hedefleriYaz(); return haftayiKur({ ...c, don }); }, async () => { await hedefleriYaz(); return programaDevam(c); });
  // İlk kuruluşta hiçbir dersin konuları seçilmediyse bir kez sorulur; boş geçmek serbest
  let soruldu = acik;
  const dersSor = (goster) => {
    document.getElementById('dersSor').hidden = !goster;
    document.getElementById('programKur').hidden = goster;
  };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const eksik = eksikBul();
    hata.textContent = eksik;
    hata.hidden = !eksik;
    const dugme = e.submitter ?? form.querySelector('.birincil');
    if (eksik || dugme.disabled) return;
    if (!soruldu && !Object.keys(c.bitis).length) {
      soruldu = true;
      dersSor(true);
      document.querySelector('#dersSor h3').focus({ preventScroll: true });
      return document.getElementById('dersSor').scrollIntoView({ block: 'center' });
    }
    dugme.disabled = true; // çift dokunuşta iki kez kurulmasın
    try {
      const { kapali, ...cevap } = c;
      await hedefleriYaz();
      await haftayiKur(cevap);
      location.hash = '#/bugun';
    } catch (err) {
      console.error(err);
      hata.textContent = 'Kaydedilemedi: ' + err.message;
      hata.hidden = false;
      dugme.disabled = false;
    }
  });
}

async function gorevIsle(id, kayit, konuSor = null) {
  await db.gorevKaydet(id, kayit);
  if (konuSor) konuSorusu = { ...konuSor, is: id, gun: bugun() };
  else if (konuSorusu?.is === id) konuSorusu = null; // iş geri alındı
  await bugunCiz({ yeniBiten: kayit ? id : null });
  bugunRozeti();
  // Ekran okuyucu yeni durumu okusun; sayfa kaymasın
  document.getElementById('ilerlemeYazi')?.focus({ preventScroll: true });
}

// Soru görevi bitince doğru ve yanlış sayısı, günlük paragraf ve problemde (isteğe bağlı) yanlış ve süre sorulur.
// Branş denemesinde süre de sorulur, tutulduysa (sayac) dolu gelir. Form açıkken sayaç gizlenir ama durmaz: "Vazgeç" denirse kaldığı yerden sürer
function sonucSor(kap, dugme, g, sayac) {
  const an = Date.now();
  const dk = sayac ? Math.max(1, Math.round(gecenSn(sayac, an) / 60)) : 0;
  dugme.hidden = true;
  const kutu = (ad, yazi, ek) => `<label class="kucuk">${yazi}<input type="number" name="${ad}" inputmode="numeric" ${ek}></label>`;
  kap.insertAdjacentHTML('beforeend', `<form class="gorev-sonuc">
    ${g.gunluk ? kutu('yanlis', 'Yanlış', `min="0" max="${g.adet}"`) + kutu('sure', 'Süre, dakika', 'min="1" max="600"')
      + '<p class="soluk kucuk">Boş bırakabilirsin. Yazarsan gelişimini Geçmiş\'te görürsün.</p>'
      : kutu('dogru', 'Doğru', 'min="0" max="500" required') + kutu('yanlis', 'Yanlış', 'min="0" max="500" required')
        + (bransMi(g) ? kutu('sure', 'Süre, dakika', `min="1" max="600"${dk && dk <= 600 ? ` value="${dk}"` : ''}`)
          + `<p class="soluk kucuk">${dk && dk <= 600 ? 'Süre sayaçtan geldi, istersen değiştir.' : 'Süreyi bilmiyorsan boş bırak.'}</p>` : '')}
    <button class="buton birincil">${g.gunluk ? 'Bitti' : 'Kaydet'}</button>
    <button class="buton" type="button" data-vazgec>Vazgeç</button>
  </form>`);
  const form = kap.querySelector('form');
  form.querySelector(g.gunluk ? '.birincil' : 'input').focus();
  form.querySelector('[data-vazgec]').addEventListener('click', () => {
    form.remove();
    dugme.hidden = false;
    dugme.focus();
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const kaydet = form.querySelector('button');
    kaydet.disabled = true;
    const sayilar = [...form.querySelectorAll('input')].filter((x) => x.value !== '').map((x) => [x.name, Number(x.value)]);
    try {
      if (sayac) await db.sureDurdur(g.id, an);
      await gorevIsle(g.id, { bitti: new Date().toISOString(), ...(g.gunluk && { adet: g.adet }), ...(g.calisilan !== undefined && { konu: g.calisilan }), ...Object.fromEntries(sayilar) });
    } catch (err) {
      yazilamadi([kaydet], form, err);
    }
  });
}

// Yeni plan gelince ya da uygulamaya dönülünce (gün değişmiş olabilir) yenile; sonuç yazılıyorsa formu silme
function bugunuTazele() {
  if (!document.querySelector('.gorev-sonuc')) bugunCiz();
  bugunRozeti();
}
window.addEventListener('plan', bugunuTazele);
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && bugunuTazele());
// Ekran açıkken gün (04:00) değişirse Bugün kendiliğinden yenilensin; dünün işleri ekranda kalmasın
let gorulenGun = bugun();
setInterval(() => {
  if (bugun() === gorulenGun) return;
  gorulenGun = bugun();
  if (document.visibilityState === 'visible' && location.hash.startsWith('#/bugun')) bugunuTazele();
}, 60000);

// Ana sayfanın üstü: her sınav türü için bir kutu (son net, değişim, rekor, sıralama).
// Gidişat grafiği Geçmiş sekmesinde.
function vitrinCiz(denemeler) {
  const yer = document.getElementById('vitrin');
  if (!yer) return;
  yer.outerHTML = vitrin(denemeler);
  document.querySelectorAll('#vitrin [data-siralama-gir]').forEach((d) =>
    d.addEventListener('click', () => {
      const deneme = denemeler.find((x) => x.id === d.dataset.siralamaGir);
      siralamaFormuAc(d.closest('[data-siralama-yeri]'), deneme, () => yerindeCiz(anaSayfa));
    })
  );
}

function vitrin(denemeler) {
  const yeniDugme = `<a class="buton birincil genis" href="#/yeni">Yeni deneme</a>`;
  if (!denemeler.length) {
    return `<section class="kutu bos-durum" id="vitrin"><h2>Henüz deneme yok</h2>
      <p class="soluk">Bir deneme çözdükten sonra sonuçlarını gir, yapamadığın soruları ekle.
      Hangi konuların sana en çok net kaybettirdiğini burada göreceksin.</p>
      ${yeniDugme}
    </section>`;
  }
  const turler = Object.keys(SINAVLAR).filter((k) => denemeler.some((d) => d.tur === k));
  const kutular = turler.map((tur) => {
    const g = gidisat(denemeler, tur);
    const son = g.son;
    const fark = g.onceki ? son.net - g.onceki.net : undefined;
    const siralama = son.siralama
      ? `Sıralama <b class="tek-satir">${siralamaYaz(son)}</b>`
      : `<button type="button" class="siralama-gir" data-siralama-gir="${esc(son.id)}">Sıralama gir</button>`;
    return `<div class="tur-kutu">
      <a class="tur-kutu-ust" href="#/deneme/${esc(son.id)}" aria-label="Son ${esc(sinavAdi(tur))} denemesini aç">
        <span class="tur-kutu-ad">${esc(sinavKisa(tur))} <span>${kisaTarih(son.tarih)}</span></span>
        <strong class="tur-kutu-net${sayiYaz(son.net).length > 5 ? ' uzun' : ''}">${sayiYaz(son.net)}</strong> <span class="gizli-yazi">net</span>
        ${degisimYaz(fark)}
      </a>
      ${g.yeniRekor ? '<p class="tur-kutu-satir">Yeni rekor</p>' : ''}
      <div class="tur-kutu-satir" data-siralama-yeri>${siralama}</div>
    </div>`;
  }).join('');
  return `<section class="vitrin" id="vitrin">
    <div class="tur-kutulari">${kutular}</div>
    ${yeniDugme}
  </section>`;
}

// "7 Ara" gibi kısa tarih
function kisaTarih(iso) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
}

// Sıralama ve katılımcı metnini denetler. Boş bırakılabilir; "12.345" gibi ayraçlar atılır.
function siralamaOku(siralamaMetin, katilimciMetin) {
  const oku = (v) => {
    v = String(v ?? '').replace(/[\s.,]/g, '');
    if (v === '') return null;
    return /^\d+$/.test(v) && Number(v) > 0 ? Number(v) : NaN;
  };
  const siralama = oku(siralamaMetin);
  const katilimci = oku(katilimciMetin);
  let hata = '';
  if (Number.isNaN(siralama) || Number.isNaN(katilimci)) hata = 'Sıralama ve katılımcı sayısı 0\'dan büyük tam sayı olmalı.';
  else if (katilimci && !siralama) hata = 'Katılımcı sayısını yazdıysan sıralamanı da yaz.';
  else if (siralama && katilimci && siralama > katilimci) hata = 'Sıralama, katılımcı sayısından büyük olamaz.';
  return { siralama, katilimci, hata };
}

// Bir yerin içine küçük sıralama formu açar; kaydedince veya vazgeçince sonra() çağrılır (sayfa yeniden çizilir)
function siralamaFormuAc(yer, deneme, sonra) {
  yer.innerHTML = `
    <form class="siralama-mini" novalidate>
      <label>Sıralaman<input type="text" inputmode="numeric" name="siralama" maxlength="9" placeholder="Örn. 12345" value="${deneme.siralama ?? ''}"></label>
      <label>Katılımcı <span class="soluk">(isteğe bağlı)</span><input type="text" inputmode="numeric" name="katilimci" maxlength="9" placeholder="Örn. 150000" value="${deneme.katilimci ?? ''}"></label>
      ${deneme.siralama ? '<p class="soluk kucuk">Silmek için kutuları boşaltıp kaydet.</p>' : ''}
      <p class="hata kucuk" role="alert" hidden></p>
      <div class="satir">
        <button class="buton birincil" type="submit">Kaydet</button>
        <button class="buton" type="button" data-vazgec>Vazgeç</button>
      </div>
    </form>`;
  const form = yer.querySelector('form');
  form.elements.siralama.focus();
  form.querySelector('[data-vazgec]').addEventListener('click', () => sonra(false));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const r = siralamaOku(form.elements.siralama.value, form.elements.katilimci.value);
    const hataYeri = form.querySelector('.hata');
    // Önceden sıralama girilmişse kutuyu boşaltıp kaydetmek sıralamayı siler
    const hata = r.hata || (!r.siralama && !deneme.siralama ? 'Sıralamanı yaz.' : '');
    hataYeri.textContent = hata;
    hataYeri.hidden = !hata;
    if (hata) return;
    const guncel = await db.getir('denemeler', deneme.id);
    await db.kaydet('denemeler', { ...guncel, siralama: r.siralama, katilimci: r.katilimci });
    sonra(true);
  });
}

// Eksenin yuvarlak değerleri, üç ile beş tane: [60, 70, 80, 90]. enKucuk: iki çizgi arası bundan az olmaz
function eksenDegerleri(enAz, enCok, enKucuk) {
  const ham = Math.max((enCok - enAz) / 3, enKucuk);
  const us = 10 ** Math.floor(Math.log10(ham) + 1e-9);
  const adim = [1, 2, 5, 10].map((x) => x * us).find((x) => x >= ham - 1e-9);
  const ilk = Math.floor(enAz / adim + 1e-9);
  const son = Math.max(ilk + 2, Math.ceil(enCok / adim - 1e-9));
  return Array.from({ length: son - ilk + 1 }, (_, i) => (ilk + i) * adim);
}

// Çizgi grafik: solda ölçek, her denemenin sütunu dokunulabilir. Seçilen denemenin değeri üstünde, bilgisi grafiğin altında yazar
// (açılışta son deneme). noktalar: [{ deger, id, baslik, ust, alt, rekor }] eskiden yeniye; ust ve alt: seçilince yazan iki satır.
// tersine: küçük değer yukarıda (sıralama). hedef: verilirse o değere kesik çizgi, ölçek ona göre açılır. enKucuk: ölçeğin en küçük aralığı.
function cizgiGrafik(noktalar, { etiket = '', tersine = false, yaz = sayiYaz, hedef = null, enKucuk = 1 } = {}) {
  const degerler = [...noktalar.map((x) => x.deger), ...(hedef === null ? [] : [hedef])];
  const eksen = eksenDegerleri(Math.min(...degerler), Math.max(...degerler), enKucuk);
  const n = noktalar.length;
  const y = (deger) => {
    const oran = (deger - eksen[0]) / (eksen.at(-1) - eksen[0]);
    return (100 * (tersine ? oran : 1 - oran)).toFixed(2);
  };
  const x = (i) => ((i + 0.5) / n) * 100;
  // Sıralamada ve dilimde 0 diye bir değer yok
  const yazilar = eksen.map((v) => (tersine && v <= 0 ? '' : yaz(v)));
  const sutunlar = noktalar.map((p, i) => {
    const hiza = x(i) > 88 ? ' sag' : x(i) < 12 ? ' sol' : '';
    // Çizgi değerin üstünden geçmesin: komşusu yukarıdaysa altına yazılır
    const altta = [noktalar[i - 1], noktalar[i + 1]].some((k) => k && Number(y(k.deger)) < Number(y(p.deger)) - 4) && Number(y(p.deger)) < 92;
    return `<button type="button" class="nokta${p.rekor ? ' rekor' : ''}" data-nokta="${i}" aria-pressed="${i === n - 1}" style="left:${((i / n) * 100).toFixed(2)}%;width:${(100 / n).toFixed(2)}%;--y:${y(p.deger)}%" title="${esc(p.baslik)}" aria-label="${esc(p.baslik)}"><span class="nokta-deger${hiza}${altta ? ' altta' : ''}">${yaz(p.deger)}</span></button>`;
  }).join('');
  return `<div class="grafik-kap" role="group" aria-label="${esc(etiket)}">
      <div class="grafik" style="--eksen:${Math.max(...yazilar.map((v) => v.length))}ch">
        ${eksen.map((v, i) => `<span class="eksen" style="top:${y(v)}%"><i>${yazilar[i]}</i></span>`).join('')}
        <div class="grafik-alan">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            ${hedef === null ? '' : `<line class="hedef" x1="0" x2="100" y1="${y(hedef)}" y2="${y(hedef)}"/>`}
            <polyline points="${noktalar.map((p, i) => `${x(i).toFixed(2)},${y(p.deger)}`).join(' ')}"/>
          </svg>
          ${hedef === null ? '' : `<span class="hedef-etiket" style="top:${y(hedef)}%">Hedef ${yaz(hedef)}</span>`}
          ${sutunlar}
        </div>
      </div>
      <div class="grafik-tarihler" style="--eksen:${Math.max(...yazilar.map((v) => v.length))}ch"><span>${kisaTarih(noktalar[0].tarih)}</span><span>${kisaTarih(noktalar[n - 1].tarih)}</span></div>
      <div class="secilen" aria-live="polite">${noktalar.map((p, i) => `
        <a href="#/deneme/${esc(p.id)}"${i === n - 1 ? '' : ' hidden'}><span><b>${esc(p.ust)}</b><span class="soluk">${p.alt}</span></span>${simge('sag')}</a>`).join('')}</div>
    </div>`;
}
function noktaSec(nokta) {
  const kap = nokta.closest('.grafik-kap');
  kap.querySelectorAll('.nokta').forEach((b) => b.setAttribute('aria-pressed', String(b === nokta)));
  [...kap.querySelector('.secilen').children].forEach((a, i) => { a.hidden = i !== Number(nokta.dataset.nokta); });
}
document.addEventListener('click', (e) => {
  const nokta = e.target.closest('.nokta');
  if (nokta) noktaSec(nokta);
});
// Çok denemede sütunlar parmaktan dar: grafikte parmağı yana kaydırınca altındaki deneme seçilir
document.addEventListener('pointermove', (e) => {
  if (!e.buttons || !e.target.closest?.('.grafik-alan')) return;
  const nokta = document.elementFromPoint(e.clientX, e.clientY)?.closest('.nokta');
  if (nokta && nokta.getAttribute('aria-pressed') !== 'true' && nokta.parentElement === e.target.closest('.grafik-alan')) noktaSec(nokta);
});

// Yüzdelik dilim: 0,8 → "0,8"; 12,34 → "12,3"
function yuzdeYaz(y) {
  return y.toLocaleString('tr-TR', { maximumFractionDigits: y < 1 ? 2 : 1 });
}

// "12.345 / 150.000" veya yalnızca "12.345"
function siralamaYaz(d) {
  if (!d?.siralama) return '';
  const s = d.siralama.toLocaleString('tr-TR');
  return d.katilimci ? `${s} / ${d.katilimci.toLocaleString('tr-TR')}` : s;
}

// "2,5 arttı" / "1 azaldı"; sözle söylenir, yalnızca renge dayanmaz
function degisimYaz(fark, neye = 'Aynı türdeki önceki denemeye göre') {
  if (fark === undefined) return '';
  if (Math.abs(fark) < 0.001) return `<span class="degisim ayni" title="${neye}">değişmedi</span>`;
  const artis = fark > 0;
  return `<span class="degisim ${artis ? 'artis' : 'dusus'}" title="${neye}">${sayiYaz(Math.abs(fark))} ${artis ? 'arttı' : 'azaldı'}</span>`;
}

// ---- Deneme formu (yeni ve düzenleme) ----

// soruSayisi: düzenlenen denemeye eklenmiş soru sayısı. Soru varsa tür değiştirilemez
// (soruların dersi ve konusu o türün listesinden seçildi).
// Yarım kalan yeni deneme: yanlışlıkla geri basılırsa ya da telefon uygulamayı kapatırsa sayılar kaybolmasın
const TASLAK = 'denemeTaslagi';
function taslakOku() {
  try {
    const t = JSON.parse(localStorage.getItem(TASLAK));
    return SINAVLAR[t?.tur] && t.alanlar ? t : null;
  } catch { return null; }
}

// Dikkat ve süre sayılarının denetimi (deneme formunda ve deneme sayfasındaki kutuda)
function kacanHatasi(dikkat, sure, kacan) {
  if ([dikkat, sure].some((x) => x !== null && (!Number.isInteger(x) || x < 0))) return 'Bu sayılar 0 veya daha büyük tam sayı olmalı.';
  if ((dikkat ?? 0) + (sure ?? 0) > kacan) return `Çözdüğün bölümlerde ${kacan} yanlış ve boşun var; ikisinin toplamı bundan fazla olamaz.`;
  return '';
}

// takvimden: Bugün'deki takvimden açıldıysa o kayıt. Yarım kalan deneme varsa önce o gelir
function denemeFormu(mevcut, soruSayisi = 0, takvimden = null) {
  const taslak = mevcut ? null : taslakOku();
  const planli = !taslak && SINAVLAR[takvimden?.tur] ? takvimden : null;
  const takvimId = taslak ? taslak.takvimId : planli?.id;
  let tur = mevcut?.tur ?? taslak?.tur ?? planli?.tur ?? 'TYT';
  const turKilitli = soruSayisi > 0;

  ustCubuk(mevcut ? 'Denemeyi düzenle' : 'Yeni deneme', mevcut ? `#/deneme/${mevcut.id}` : '#/');
  ana.innerHTML = `
    <form id="form" novalidate>
      ${taslak ? `<p class="kucuk taslak-notu">Yarım kalan denemen geri geldi.
        <button type="button" class="baglanti-dugme" id="taslakSil">Baştan başla</button></p>` : ''}
      <div class="segment" role="radiogroup" aria-label="Sınav türü">
        ${Object.entries(SINAVLAR).map(([k, s]) => `
          <button type="button" role="radio" data-tur="${k}" aria-label="${s.ad}" ${turKilitli && k !== tur ? 'disabled' : ''}>${s.kisa}</button>`).join('')}
      </div>
      ${turKilitli ? `<p class="soluk kucuk">Bu denemeye ${soruSayisi} soru eklendiği için türü değiştirilemez.</p>` : ''}
      <section class="kutu">
      <label class="alan">Tarih
        <input type="date" name="tarih" value="${esc(mevcut?.tarih ?? planli?.tarih ?? bugun())}" required>
      </label>
      <label class="alan">Deneme adı <span class="soluk">(isteğe bağlı)</span>
        <input type="text" name="ad" maxlength="60" placeholder="Örn. 3D Türkiye Geneli 4"
          value="${esc(mevcut?.ad ?? planli?.ad ?? '')}">
      </label>
      </section>
      <p class="soluk kucuk">Doğru ve yanlış sayısını yaz; boş kendiliğinden hesaplanır.</p>
      <div class="kutu" id="bolumler"></div>
      <div class="toplam-net" id="toplam"></div>
      <fieldset class="kutu siralama-alani" id="kacanAlani" hidden>
        <legend>Neden kaçtı? <span class="soluk">(isteğe bağlı)</span></legend>
        <p class="soluk kucuk" data-kacan>Dikkat hatalarını ve süren yetmeyen soruları tek tek eklemen gerekmez, sayısını yazman yeter.</p>
        <div class="iki-alan" data-kacan>
          <label class="alan">Kaçı dikkat hatası?
            <input type="number" inputmode="numeric" min="0" name="dikkat" value="${mevcut?.dikkat ?? ''}">
          </label>
          <label class="alan">Kaçına süre yetmedi?
            <input type="number" inputmode="numeric" min="0" name="sure" value="${mevcut?.sure ?? ''}">
          </label>
        </div>
        <div id="bakilmayan" hidden>
          <p class="kucuk" id="bakilmayanYazi"><span data-kacan>Hiç çözmediğin bölümler bu sayılara girmez.</span> Süren yetmediği için bakamadığın varsa seç:</p>
          <div class="cipler" role="group" aria-labelledby="bakilmayanYazi"></div>
        </div>
        <p class="hata kucuk" id="kacanHata" role="alert" hidden></p>
        <p class="kucuk" id="kacanSonuc"></p>
      </fieldset>
      <fieldset class="kutu siralama-alani">
        <legend>Sıralama <span class="soluk">(isteğe bağlı)</span></legend>
        <p class="soluk kucuk">Deneme sonucunda Türkiye geneli sıralaman yazıyorsa gir; gidişatta grafiği çıkar.</p>
        <div class="iki-alan">
          <label class="alan">Sıralaman
            <input type="text" inputmode="numeric" name="siralama" maxlength="9" placeholder="Örn. 12345"
              value="${mevcut?.siralama ?? ''}">
          </label>
          <label class="alan">Katılımcı sayısı
            <input type="text" inputmode="numeric" name="katilimci" maxlength="9" placeholder="Örn. 150000"
              value="${mevcut?.katilimci ?? ''}">
          </label>
        </div>
      </fieldset>
      <p class="hata" id="formHata" hidden></p>
      <button class="buton birincil genis" type="submit">Kaydet</button>
    </form>
    ${mevcut ? `
    <section class="sil-alani">
      <button class="buton tehlike genis" id="sil" type="button">Denemeyi sil</button>
      <p class="soluk kucuk">Deneme ve ona eklenen bütün sorular silinir. Geri alınamaz.</p>
    </section>` : ''}
  `;

  document.getElementById('sil')?.addEventListener('click', async () => {
    if (!confirm('Bu deneme ve ona eklenen sorular silinsin mi? Geri alınamaz.')) return;
    await db.denemeSil(mevcut.id);
    location.replace('#/'); // geri tuşu silinmiş denemeye dönmesin
  });

  const form = document.getElementById('form');
  const bolumlerKutu = document.getElementById('bolumler');

  // Eski denemede sosyal tek bölümdür; kullanıcı "Derslere böl" demedikçe öyle kalır
  let bolunmemis = !!mevcut?.bolumler.some((b) => b.ad === SOSYAL.ad);
  const bolumListesi = () => (bolunmemis && mevcut.tur === tur ? mevcut.bolumler : SINAVLAR[tur].bolumler);

  // Hiç çözülmemiş bölümlerden "süre yetmedi" diye seçilenlerin adları
  const sureBolumleri = new Set(mevcut ? mevcut.bolumler.filter((b) => b.sureYetmedi).map((b) => b.ad) : taslak?.sureBolumleri ?? []);

  // eski: kutulara yazılacak sayılar, bölüm adıyla eşleşir
  function bolumleriCiz(eski = mevcut?.tur === tur ? mevcut.bolumler : []) {
    form.querySelectorAll('[data-tur]').forEach((b) =>
      b.setAttribute('aria-checked', String(b.dataset.tur === tur))
    );
    bolumlerKutu.innerHTML = bolumListesi().map((b, i) => {
      const e = eski.find((x) => x.ad === b.ad);
      return `
      <div class="bolum" data-i="${i}">
        <div class="bolum-ust">
          <span class="bolum-ad">${esc(b.ad)} <span class="soluk">(${b.soru} soru)</span></span>
          <span class="bolum-net">Net <strong data-net>0</strong></span>
        </div>
        <div class="dyb">
          <label>D<input type="number" inputmode="numeric" min="0" max="${b.soru}"
            name="d${i}" aria-label="${esc(b.ad)} doğru" placeholder="0" value="${e?.d || ''}"></label>
          <label>Y<input type="number" inputmode="numeric" min="0" max="${b.soru}"
            name="y${i}" aria-label="${esc(b.ad)} yanlış" placeholder="0" value="${e?.y || ''}"></label>
          <label>B<output data-bos>${b.soru}</output></label>
        </div>
        <p class="hata kucuk" data-hata hidden></p>
        ${b.ad === SOSYAL.ad ? '<button type="button" class="baglanti-dugme" data-sosyal-bol>Derslere böl (tarih, coğrafya, felsefe, din)</button>' : ''}
      </div>`;
    }).join('');
    hesapla();
  }

  function sayiOku(ad) {
    const kutu = form.elements[ad];
    // "12,5" gibi sayı olmayan girişte tarayıcı değeri boş verir; 0 sanılmasın
    if (kutu.validity.badInput) return NaN;
    const v = kutu.value.trim();
    return v === '' ? 0 : Number(v);
  }

  // Her bölüm için boş ve net; hatalı bölümleri işaretler. Hata yoksa bölümleri döndürür.
  function hesapla() {
    let toplam = 0;
    let hataVar = false;
    const sonuc = bolumListesi().map((b, i) => {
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
      return { ad: b.ad, kisa: b.kisa, soru: b.soru, d, y, b: b.soru - d - y,
        ...(d + y === 0 && sureBolumleri.has(b.ad) && { sureYetmedi: true }) };
    });
    document.getElementById('toplam').innerHTML = hataVar
      ? 'Toplam net: –'
      : `Toplam net: <strong>${sayiYaz(toplam)}</strong>`;
    if (!hataVar) kacanlariYaz(sonuc);
    return hataVar ? null : sonuc;
  }

  // Kaçan soruların ayrımı: { dikkat, sure (girilmediyse null), hata }
  function kacanOku(bolumler) {
    const { kacan } = kacanDagilimi({ bolumler: bolumler.map((b) => ({ ...b, sureYetmedi: false })) });
    if (!kacan) return { dikkat: null, sure: null, hata: '', kacan };
    const oku = (ad) => {
      const kutu = form.elements[ad];
      return kutu.value === '' && !kutu.validity.badInput ? null : sayiOku(ad);
    };
    const dikkat = oku('dikkat');
    const sure = oku('sure');
    return { dikkat, sure, hata: kacanHatasi(dikkat, sure, kacan), kacan };
  }

  function kacanlariYaz(bolumler) {
    const { dikkat, sure, hata, kacan } = kacanOku(bolumler);
    const bakilmayan = bolumler.filter(cozulmemis);
    // Çözdüklerinin hepsi doğruysa sayılar gizlenir, süresi yetmediği için bakamadığı bölüm yine seçilir
    const alan = document.getElementById('kacanAlani');
    alan.hidden = !kacan && (!bakilmayan.length || bakilmayan.length === bolumler.length);
    alan.querySelectorAll('[data-kacan]').forEach((x) => (x.hidden = !kacan));
    const hataYeri = document.getElementById('kacanHata');
    hataYeri.textContent = hata;
    hataYeri.hidden = !hata;
    const { yapamadi } = kacanDagilimi({ bolumler, dikkat, sure });
    document.getElementById('kacanSonuc').innerHTML = hata || !kacan ? '' : yapamadi
      ? `Geriye yapamadığın <b>${yapamadi} soru</b> kalıyor. Kaydettikten sonra ${yapamadi < COK_SORU ? 'onları eklersin' : `en çok ${bolumler.some((b) => b.y) ? 'yanlışın' : 'boşun'} olan dersten başlarsın; hepsini bir günde eklemen gerekmez`}.`
      : 'Geriye yapamadığın soru kalmıyor.';
    const kutu = document.getElementById('bakilmayan');
    kutu.hidden = !bakilmayan.length;
    kutu.querySelector('.cipler').innerHTML = bakilmayan.map((b) =>
      `<button type="button" class="cip" data-sure-bolum="${esc(b.ad)}" aria-pressed="${sureBolumleri.has(b.ad)}">${esc(b.ad)} (${b.soru})</button>`).join('');
  }
  document.getElementById('kacanAlani').addEventListener('input', hesapla);
  document.getElementById('bakilmayan').addEventListener('click', (e) => {
    const ad = e.target.closest('[data-sure-bolum]')?.dataset.sureBolum;
    if (!ad) return;
    if (!sureBolumleri.delete(ad)) sureBolumleri.add(ad);
    hesapla();
    kacanOdak(ad);
    taslakYaz();
  });
  // Çipler yeniden çizildi; klavyeyle seçenin odağı kaybolmasın
  const kacanOdak = (ad) => document.querySelector(`[data-sure-bolum="${CSS.escape(ad)}"]`)?.focus({ preventScroll: true });

  function bilgiGirildiMi() {
    return [...bolumlerKutu.querySelectorAll('input')].some((i) => i.value !== '');
  }

  form.querySelectorAll('[data-tur]').forEach((b) =>
    b.addEventListener('click', () => {
      if (b.dataset.tur === tur || turKilitli) return;
      if (bilgiGirildiMi() && !confirm('Türü değiştirirsen girdiğin sayılar silinir. Devam edilsin mi?')) return;
      tur = b.dataset.tur;
      sureBolumleri.clear();
      form.elements.dikkat.value = form.elements.sure.value = '';
      bolumleriCiz();
      taslakYaz();
    })
  );

  function taslakYaz() {
    if (mevcut) return;
    const alanlar = Object.fromEntries([...form.elements].filter((x) => x.name).map((x) => [x.name, x.value]));
    const { tarih: _, ...girilen } = alanlar;
    if (Object.values(girilen).some(Boolean)) yerelYaz(TASLAK, JSON.stringify({ tur, alanlar, sureBolumleri: [...sureBolumleri], takvimId }));
    else localStorage.removeItem(TASLAK);
  }
  form.addEventListener('input', () => {
    document.getElementById('formHata').hidden = true; // düzeltilen hatanın yazısı ekranda kalmasın
    taslakYaz();
  });
  document.getElementById('taslakSil')?.addEventListener('click', () => {
    localStorage.removeItem(TASLAK);
    denemeFormu(undefined, 0, takvimden);
  });

  bolumlerKutu.addEventListener('input', (e) => {
    hesapla();
    sonrakiKutu(e);
  });
  // Dolu kutuya gelince sayı seçili olsun, yazınca eskisinin yerine geçsin
  bolumlerKutu.addEventListener('focusin', (e) => {
    if (e.target.matches('input')) e.target.select();
  });
  bolumlerKutu.addEventListener('click', (e) => {
    if (!e.target.closest('[data-sosyal-bol]')) return;
    const girilen = bolumListesi().map((b, i) => ({
      ad: b.ad, d: form.elements[`d${i}`].value, y: form.elements[`y${i}`].value,
    }));
    const sos = girilen.find((b) => b.ad === SOSYAL.ad);
    if ((sos.d || sos.y) && !confirm(`Sosyaldeki ${sos.d || 0} doğru ve ${sos.y || 0} yanlışı derslere kendin yazacaksın. Devam edilsin mi?`)) return;
    bolunmemis = false;
    bolumleriCiz(girilen);
    bolumlerKutu.querySelector(`[name="d${bolumListesi().findIndex((b) => b.ad === 'Tarih')}"]`).focus();
  });

  // Sayı tamamlanınca (bir rakam daha sığmıyorsa) sıradaki kutuya geçer: D → Y → sonraki dersin D'si.
  // 7 soruda 5 yazınca geçer; 40 soruda 3 yazınca 30'lar olabileceği için bekler.
  function sonrakiKutu(e) {
    const kutu = e.target;
    if (!kutu.matches('input') || e.inputType?.startsWith('delete') || kutu.value === '') return;
    const bolum = kutu.closest('.bolum');
    if (bolum.classList.contains('hatali')) return;
    const { soru } = bolumListesi()[bolum.dataset.i];
    const enCok = kutu.name[0] === 'y' ? soru - sayiOku(`d${bolum.dataset.i}`) : soru;
    const v = Number(kutu.value);
    if (v !== 0 && v * 10 <= enCok) return;
    const kutular = [...bolumlerKutu.querySelectorAll('input')];
    const sonraki = kutular[kutular.indexOf(kutu) + 1];
    if (sonraki) sonraki.focus();
    else kutu.blur(); // son kutu: klavye kapansın, toplam net ve Kaydet görünsün
  }

  let kaydediliyor = false;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (kaydediliyor) return; // çift dokunuşta iki deneme oluşmasın
    const hataYeri = document.getElementById('formHata');
    const bolumler = hesapla();
    const tarih = form.elements.tarih.value;
    let hata = '';
    const { siralama, katilimci, hata: siralamaHatasi } = siralamaOku(form.elements.siralama.value, form.elements.katilimci.value);
    const kacan = bolumler && kacanOku(bolumler);
    if (!bolumler) hata = 'Kırmızı bölümleri düzelt.';
    else if (!mevcut && !bolumler.some((b) => b.d || b.y)) hata = 'Önce doğru ve yanlış sayılarını yaz.';
    else if (kacan.hata) hata = kacan.hata;
    else if (!/^2\d{3}-\d\d-\d\d$/.test(tarih)) hata = tarih ? 'Tarihin yılını kontrol et.' : 'Tarih seç.';
    else if (tarih > bugun()) hata = 'Denemenin tarihi ileride olamaz.';
    else if (siralamaHatasi) hata = siralamaHatasi;
    hataYeri.textContent = hata;
    hataYeri.hidden = !hata;
    if (hata) return;

    const kayit = {
      id: mevcut?.id ?? db.yeniId(),
      tarih,
      tur,
      ad: form.elements.ad.value.trim(),
      bolumler,
      siralama,
      katilimci,
      dikkat: kacan.dikkat,
      sure: kacan.sure,
      olusturma: mevcut?.olusturma ?? Date.now(),
      ...(mevcut?.eklemeBitti && { eklemeBitti: true }),
    };
    // Süre yetmeyen soru sayısı değiştiyse evde çözme sonucu geçersizdir, yeniden sorulur
    if (mevcut && kacanDagilimi(mevcut).sure === kacanDagilimi(kayit).sure) {
      if (mevcut.sureCozemedi != null) kayit.sureCozemedi = mevcut.sureCozemedi;
      if (mevcut.sureGecildi) kayit.sureGecildi = true;
    }
    kaydediliyor = true;
    form.querySelector('button[type=submit]').disabled = true;
    try {
      await db.kaydet('denemeler', kayit);
    } catch (err) {
      kaydediliyor = false;
      form.querySelector('button[type=submit]').disabled = false;
      hataYeri.textContent = 'Kaydedilemedi: ' + err.message;
      hataYeri.hidden = false;
      return;
    }
    if (!mevcut) {
      localStorage.removeItem(TASLAK);
      // Takvimdeki karşılığı artık girildi; türü değiştirildiyse başka bir denemedir
      try {
        const ayniTur = (await db.denemeTakvimi()).filter((x) => x.tur === tur);
        const ayniGun = ayniTur.filter((x) => x.tarih === tarih);
        const girilen = ayniTur.find((x) => x.id === takvimId) ?? ayniGun.find((x) => x.ad === kayit.ad) ?? (ayniGun.length === 1 ? ayniGun[0] : null); // hangisi olduğu belli değilse ikisi de kalır
        if (girilen) await db.takvimdenSil(girilen.id);
      } catch (err) { console.error(err); } // deneme kaydedildi; takvimde kalan elle kaldırılır
      kullanimiSay();
    }
    location.replace(mevcut ? `#/deneme/${kayit.id}` : `#/kart/${kayit.id}`); // geri tuşu boş forma dönmesin
  });

  bolumleriCiz();
  if (taslak) {
    for (const [ad, deger] of Object.entries(taslak.alanlar)) if (form.elements[ad]) form.elements[ad].value = deger;
    hesapla();
  }
}

async function denemeDuzenle(id) {
  const d = await db.getir('denemeler', id);
  if (!d) return bulunamadi();
  denemeFormu(d, (await db.denemeninSorulari(d.id)).length);
}

// ---- Deneme detayı ----

function bulunamadi(ne = 'deneme') {
  ustCubuk('Bulunamadı', '#/');
  ana.innerHTML = `<section class="kutu bos-durum"><h2>Bu ${ne} yok</h2><p class="soluk">Silinmiş olabilir.</p>
    <a class="buton birincil genis" href="#/">Denemelere dön</a></section>`;
}

async function denemeDetay(id) {
  const d = await db.getir('denemeler', id);
  if (!d) return bulunamadi();
  const t = toplamlar(d);
  const g = gidisat(await db.hepsi('denemeler'), d.tur);
  const onceki = g.liste[g.liste.findIndex((x) => x.id === d.id) - 1];

  ustCubuk('Deneme', '#/', { href: `#/duzenle/${d.id}`, yazi: 'Düzenle' });
  ana.innerHTML = `
    <p class="soluk deneme-ust">${esc(sinavAdi(d.tur))}, ${gunYaz(d.tarih)}</p>
    ${d.ad ? `<h2 class="deneme-ad">${esc(d.ad)}</h2>` : ''}
    <div class="buyuk-net"><strong>${sayiYaz(t.net)}</strong> <span class="gizli-yazi">net</span>
      <p>${degisimYaz(onceki && t.net - onceki.net)}${g.liste.length > 1 ? `<span class="soluk">${g.rekor.id === d.id ? 'Rekorun' : `Rekor ${sayiYaz(g.rekor.net)}`}</span>` : ''}</p></div>
    <button class="buton birincil genis" type="button" id="soruyaIn" hidden></button>
    <div class="detay-siralama" id="detaySiralama">${d.siralama
      ? `Sıralama <b>${siralamaYaz(d)}</b>${d.katilimci ? ` <span class="soluk">ilk %${yuzdeYaz(d.siralama / d.katilimci * 100)}</span>` : ''}
         <button type="button" class="baglanti-dugme" id="siralamaDegistir">Değiştir</button>`
      : `<button type="button" class="siralama-gir" id="siralamaDegistir">Sıralama gir</button>`}</div>
    <table class="tablo">
      <thead><tr><th>Bölüm</th><th aria-label="Doğru">D</th><th aria-label="Yanlış">Y</th>
        <th aria-label="Boş">B</th><th>Net</th></tr></thead>
      <tbody>
        ${d.bolumler.map((b) => `
          <tr><td>${esc(b.ad)}</td><td>${b.d}</td><td class="${b.y ? 'yanlis' : 'soluk'}">${b.y}</td><td class="soluk">${b.b}</td>
          <td><strong>${sayiYaz(netHesapla(b.d, b.y))}</strong></td></tr>
          <tr class="optik-sira"><td class="optik-hucre" colspan="5">${optikCiz(b)}</td></tr>`).join('')}
      </tbody>
      ${d.bolumler.length > 1 ? `
      <tfoot><tr><td>Toplam</td><td>${t.d}</td><td>${t.y}</td><td>${t.b}</td>
        <td><strong>${sayiYaz(t.net)}</strong></td></tr></tfoot>` : ''}
    </table>

    <section class="kutu" id="raporOzet"></section>

    <section class="kutu eksikler" id="kacanOzet" hidden></section>

    <section class="kutu" id="soruBolumu">
      <div class="kutu-ust">
        <h3 id="soruBaslik">Yapamadığın sorular</h3>
        <span class="soluk kucuk" id="soruSayac"></span>
      </div>
      <p class="uyari kucuk" id="fazlaSoru" role="status" hidden></p>
      <p id="ilkDers" role="status" hidden></p>
      <p class="soluk kucuk">${!(t.y + t.b)
        ? 'Hepsi doğru. Yine de yeniden bakmak istediğin soru varsa sayfasını çek, üstüne parmağınla kutu çiz ve "Tekrar bakılacak" de.' : aiVar
        ? 'Kitapçığın sayfasını çek, yapamadığın soruların üstüne parmağınla kutu çiz. Konusunu AI bulur, nedenini sen kaydırarak seçersin.'
        : 'Kitapçığın sayfasını çek, yapamadığın soruların üstüne parmağınla kutu çiz. Dikkat hatalarını ve süren yetmeyenleri ekleme.'}
        ${t.y + t.b ? 'Fotoğraf çekmeden, yalnızca konusunu seçerek de ekleyebilirsin.' : ''}</p>
      ${d.eklemeBitti ? `<p class="kucuk" id="hatirlatmaKapali">Bugün sayfasındaki hatırlatma kapalı.
        <button class="baglanti-dugme" type="button">Yeniden aç</button></p>` : ''}
      ${fotoAlani()}
    </section>
    ${konuTekrarAlani}
    <button class="buton genis" type="button" id="netPaylas">Netlerini paylaş</button>
    <p class="kucuk hata" id="paylasHata" role="status" hidden></p>
    <button class="buton genis" type="button" id="ozetGonder">Öğretmenine özet gönder</button>
    <p class="kucuk hata" role="status" hidden></p>
  `;

  document.querySelector('#hatirlatmaKapali button')?.addEventListener('click', async () => {
    await hatirlatmaAyarla(d.id, 'eklemeBitti', false);
    delete d.eklemeBitti;
    document.getElementById('hatirlatmaKapali')?.remove();
  });
  // "Hepsini eklemen gerekmez" kutusu varsa oraya iner: soru sayısı göz korkutmasın, ekleme hemen altında
  document.getElementById('soruyaIn').addEventListener('click', () => {
    const kacan = document.getElementById('kacanOzet');
    (kacan.hidden ? document.getElementById('soruBolumu') : kacan).scrollIntoView({
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
  document.getElementById('siralamaDegistir').addEventListener('click', () =>
    siralamaFormuAc(document.getElementById('detaySiralama'), d, () => yerindeCiz(() => denemeDetay(d.id))));
  paylasDugmesi(document.getElementById('netPaylas'), ({ netKarti }) => netKarti(d, sinavAdi(d.tur), tarihYaz(d.tarih)), {
    ad: `optik-kaydi-${d.tarih}.png`, baslik: 'Netlerini paylaş', alt: 'Toplam netin ve derslerinin netleri',
    ipucu: 'Kartta yalnızca netlerin var, konuların yazmaz.',
  });
  paylasDugmesi(document.getElementById('ozetGonder'), ({ ozetResmi }) => ozetCiz(d.id, ozetResmi), {
    ad: `deneme-ozeti-${d.tarih}.png`, baslik: 'Öğretmenine özet gönder', alt: 'Netlerin, en çok net götüren konular ve nedenleri',
    ipucu: 'Netlerin, konuların ve nedenler yazar. Göndermeden önce bir bak.',
  });

  await soruBolumu(d, t);
}

// Dokunulunca yeniden okunur: sorular ve nedenler sayfa açıkken değişmiş olabilir
async function ozetCiz(id, ozetResmi) {
  const [d, denemeler, sorular] = [await db.getir('denemeler', id), await db.hepsi('denemeler'), await db.hepsi('sorular')];
  const o = denemeOzeti(d, denemeler, sorular, DONEM_SINIRI);
  const hedef = (await db.hedefNetler()).find((x) => x.id === d.tur)?.net;
  const fark = o.onceki === null ? 0 : o.net - o.onceki;
  return ozetResmi(d, sinavAdi(d.tur), tarihYaz(d.tarih), o, [
    o.onceki !== null && `Önceki deneme ${sayiYaz(o.onceki)} net${fark ? ` (${fark > 0 ? '+' : '−'}${sayiYaz(Math.abs(fark))})` : ''}`,
    hedef && `Hedef ${sayiYaz(hedef)} net`,
    d.siralama && `Sıralama ${siralamaYaz(d)}`,
  ].filter(Boolean));
}

// Özel denemelerde güzel bir şey söylenir; net düştüyse ondan söz edilmez. Resme de yazıldığı için hitapsızdır
function kartSatiri(k) {
  if (!k.durak) return '';
  if (k.artis) return `İlk ${sinavAdi(k.artis.tur)} denemesinden beri +${sayiYaz(k.artis.fark)} net`;
  if (k.cozulen) return `Sonradan çözülen ${k.cozulen} soru`;
  return k.dogru ? `Toplam ${sayiYaz(k.dogru)} doğru` : '';
}

// Optik kartın: girilen her deneme bir balon karalar. Denemeler sayfasında durur, yeni deneme kaydedilince de çıkar.
function optikKartHtml(k, yeni = false) {
  const satir = kartSatiri(k);
  return `<section class="optik-kart${yeni ? ' yeni' : ''}" aria-labelledby="optikKartAd">
      <div class="optik-kart-ust">
        <h2 id="optikKartAd">Optik kartın</h2>
        <button type="button" id="kartPaylas" aria-label="Optik kartını paylaş">Paylaş</button>
        <p class="kucuk" role="status" hidden></p>
      </div>
      <p class="optik-kart-sayi"><strong>${k.sayi}</strong> deneme</p>
      ${satir ? `<p class="optik-kart-satir">${esc(satir)}</p>` : ''}
      <div class="balonlar${k.balon > (yeni ? 40 : 20) ? ' sik' : ''}" role="img" aria-label="${k.balon} balonun ${k.sayi} tanesi dolu">${
        Array.from({ length: k.balon }, (_, i) => balon(i + 1, i < k.sayi, yeni && i === k.sayi - 1)).join('')}</div>
      <p class="optik-kart-alt">${k.sonraki}.&nbsp;denemene <b>${k.sonraki - k.sayi} deneme</b> kaldı</p>
    </section>`;
}

function kartPaylasBagla(k) {
  const satir = kartSatiri(k);
  paylasDugmesi(document.getElementById('kartPaylas'), ({ optikKartResmi }) => optikKartResmi(k, satir, KARALAMA, karalamaYonu), {
    ad: `optik-kartim-${k.sayi}.png`, baslik: 'Kartını paylaş', alt: `${k.sayi} deneme. ${satir}`,
    ipucu: 'Kartta konuların ve yanlışların yazmaz.',
  });
}

// Yeni deneme kaydedilince: son balon o anda karalanır
async function optikKartSayfasi(yeniId) {
  const denemeler = await db.hepsi('denemeler');
  if (!denemeler.some((d) => d.id === yeniId)) return location.replace('#/'); // kart orada duruyor
  const k = optikKart(denemeler, await db.hepsi('sorular'));
  ustCubuk(`${k.sayi}. denemen`, '#/');
  ana.innerHTML = `${optikKartHtml(k, true)}
    <button class="buton birincil genis" type="button" id="kartDevam">Devam et</button>`;
  // Geri tuşu ya da yenileme aynı denemeyi yeniden kutlamasın; çizilirken başka sayfaya dokunulduysa adres değişmez
  if (location.hash === `#/kart/${yeniId}`) history.replaceState(null, '', '#/kart');
  // replace: denemeden geri dönünce kart yeniden açılmasın
  document.getElementById('kartDevam').addEventListener('click', () => location.replace(`#/deneme/${yeniId}`));
  kartPaylasBagla(k);
}

// ciz: kart.js'i alıp resmi veren işlev. Hata, düğmenin hemen altındaki satıra yazılır.
function paylasDugmesi(dugme, ciz, bilgi) {
  const hata = dugme.nextElementSibling;
  dugme.addEventListener('click', async () => {
    dugme.disabled = true; // çift dokunuşta iki pencere açılmasın
    hata.hidden = true;
    try {
      // Üstteki importlarda değil: yarım kalan güncellemede dosya eksikse uygulamanın kalanı yine açılır
      const kart = await ciz(await import('./kart.js'));
      if (dugme.isConnected) kartPaylas(kart, bilgi);
    } catch (err) {
      console.error(err);
      hata.textContent = `Kart hazırlanamadı: ${err.message}`;
      hata.hidden = false;
    } finally {
      dugme.disabled = false;
    }
  });
}

// Kartın önizlemesi. Resim önceden hazırdır: iPhone paylaşma penceresini yalnızca dokunuşun hemen ardından açar
function kartPaylas(blob, { ad, baslik, alt, ipucu }) {
  const dosya = new File([blob], ad, { type: blob.type });
  const paylasilir = !!navigator.canShare?.({ files: [dosya] });
  const adres = URL.createObjectURL(blob);
  const pencere = document.createElement('dialog');
  pencere.className = 'secim-ekrani kart-ekrani';
  pencere.setAttribute('aria-label', baslik);
  pencere.innerHTML = `
    <div class="kes-ust"><button type="button" class="baglanti-dugme" data-kapat>Kapat</button></div>
    <img src="${adres}" alt="${esc(alt)}">
    <p class="kes-ipucu kucuk" role="status">${ipucu}${icTarayici && !paylasilir ? ' Resim inmezse ekran görüntüsü al.' : ''}</p>
    <div class="secim-alt">
      <a class="buton${paylasilir ? '' : ' birincil'}" href="${adres}" download="${esc(ad)}">Resmi indir</a>
      ${paylasilir ? '<button type="button" class="buton birincil" data-paylas>Paylaş</button>' : ''}
    </div>`;
  pencere.querySelector('[data-kapat]').addEventListener('click', () => pencere.close());
  pencere.querySelector('[data-paylas]')?.addEventListener('click', async () => {
    try {
      await navigator.share({ files: [dosya] });
    } catch (e) {
      // AbortError: kullanıcı vazgeçti; InvalidStateError: paylaşma penceresi zaten açık
      if (!['AbortError', 'InvalidStateError'].includes(e.name)) pencere.querySelector('.kes-ipucu').textContent = 'Paylaşılamadı. Resmi indirip oradan paylaşabilirsin.';
    }
  });
  pencere.addEventListener('close', () => {
    pencere.remove();
    setTimeout(() => URL.revokeObjectURL(adres), 60000); // indirme sürüyor olabilir
  });
  document.body.append(pencere);
  pencere.showModal();
}

// Kaçan soruların dökümü: dikkat ve süre sayıları, süre yetmeyenlerin evde çözülmesi, yapılamayanlar
function kacanOzetiCiz(deneme, sorular, sonra) {
  const yer = document.getElementById('kacanOzet');
  if (!yer || yer.querySelector('form')) return; // "Kaçını yine çözemedin?" yazılırken silinmesin
  const g = kacanDagilimi(deneme, sorular);
  const { eklenen, beklenen } = eklemeDurumu(deneme, sorular);
  // AI'lı kullanımda bütün kaçanlar fotoğraftan eklenir, nedenleri kaydırarak seçilir; sayı yazmak gerekmez
  yer.hidden = !g.kacan || (!g.girildi && (aiVar || eklenen >= beklenen));
  if (yer.hidden) return;
  if (!g.girildi) {
    yer.innerHTML = `<h2>Hepsini eklemen gerekmez</h2>
      <p class="kucuk">${g.kacan} yanlış ve boşun kaçı dikkat hatasıydı, kaçına süren yetmedi? Sayısını yazarsan
        yalnızca yapamadıklarını eklersin.</p>
      <button class="buton birincil genis" type="button" data-sayi-yaz>Sayıları yaz</button>`;
    yer.querySelector('[data-sayi-yaz]').addEventListener('click', () => kacanSor(yer, deneme, sorular, sonra));
    return;
  }
  const enCok = Math.max(beklenen, g.dikkat, g.sure);
  const satir = (ad, sayi, alt = '', dugme = '') => `<li class="gorev kacan-satir">
      ${cubukSatiri(ad, sayi, enCok, `${sayi} soru`)}
      ${alt ? `<span class="gorev-yazi soluk kucuk">${alt}</span>` : ''}${dugme}</li>`;
  yer.innerHTML = `<h2>Kaçan ${g.kacan} soru</h2>
    <ul class="gorevler">
      ${satir('Yapamadığın', beklenen)}
      ${g.dikkat ? satir('Dikkat hatası', g.dikkat) : ''}
      ${g.sure ? satir('Süre yetmedi', g.sure, g.sureCozemedi === null
        ? 'Henüz bakılmadı. Evde süre tutmadan çöz, sonra kaçını çözemediğini yaz.'
        : [g.sure > g.sureCozemedi && `${g.sure - g.sureCozemedi} tanesini evde çözdün, onlarda sorun yalnızca süreymiş.`,
          g.sureCozemedi && `Çözemediğin ${g.sureCozemedi} tanesi yapamadıklarının içinde.`].filter(Boolean).join(' '),
      `<button class="buton" type="button" data-sure-coz>${g.sureCozemedi === null ? 'Çözdüm' : 'Değiştir'}</button>`) : ''}
    </ul>
    <button class="baglanti-dugme" type="button" data-sayi-yaz>Sayıları değiştir</button>`;
  yer.querySelector('[data-sayi-yaz]').addEventListener('click', () => kacanSor(yer, deneme, sorular, sonra));
  const dugme = yer.querySelector('[data-sure-coz]');
  dugme?.addEventListener('click', () => sureSor(dugme.closest('.gorev'), dugme, deneme, sorular, sonra));
}

// Dikkat ve süre sayıları deneme sayfasındaki kutuda yazılır; bütün deneme düzenlemeye açılmaz
function kacanSor(yer, deneme, sorular, sonra) {
  const { kacan } = kacanDagilimi({ bolumler: deneme.bolumler.map((b) => ({ ...b, sureYetmedi: false })) });
  const bakilmayan = deneme.bolumler.filter(cozulmemis);
  yer.innerHTML = `<h2>Kaçı neden kaçtı?</h2>
    <form class="kacan-form" novalidate>
      <div class="iki-alan">
        <label class="alan">Dikkat hatası<input type="number" inputmode="numeric" min="0" name="dikkat" placeholder="0" value="${deneme.dikkat ?? ''}"></label>
        <label class="alan">Süre yetmedi<input type="number" inputmode="numeric" min="0" name="sure" placeholder="0" value="${deneme.sure ?? ''}"></label>
      </div>
      ${bakilmayan.length ? `<p class="kucuk" id="kutuBakilmayan">Süren yetmediği için hiç bakamadığın bölüm varsa seç:</p>
      <div class="cipler" role="group" aria-labelledby="kutuBakilmayan">${bakilmayan.map((b) =>
        `<button type="button" class="cip" data-bolum="${esc(b.ad)}" aria-pressed="${!!b.sureYetmedi}">${esc(b.ad)} (${b.soru})</button>`).join('')}</div>` : ''}
      <p class="kucuk" role="status" data-sonuc></p>
      <div class="satir"><button class="buton birincil">Kaydet</button><button class="buton" type="button" data-vazgec>Vazgeç</button></div>
    </form>`;
  const form = yer.querySelector('form');
  const sonuc = form.querySelector('[data-sonuc]');
  const oku = () => {
    const sayi = (k) => (k.validity.badInput ? NaN : k.value === '' ? null : Number(k.value));
    const secili = new Set([...form.querySelectorAll('[data-bolum][aria-pressed="true"]')].map((b) => b.dataset.bolum));
    const yeni = {
      dikkat: sayi(form.elements.dikkat),
      sure: sayi(form.elements.sure),
      bolumler: deneme.bolumler.map(({ sureYetmedi: _, ...b }) => ({ ...b, ...(secili.has(b.ad) && { sureYetmedi: true }) })),
    };
    return { yeni, hata: kacanHatasi(yeni.dikkat, yeni.sure, kacan) };
  };
  const tazele = () => {
    const { yeni, hata } = oku();
    sonuc.className = `kucuk ${hata ? 'hata' : ''}`;
    if (hata) sonuc.textContent = hata;
    else sonuc.innerHTML = `Geriye yapamadığın <b>${kacanDagilimi(yeni).yapamadi} soru</b> kalıyor.`;
    return !hata;
  };
  const kapat = () => { form.remove(); kacanOzetiCiz(deneme, sorular, sonra); };
  form.addEventListener('input', tazele);
  form.addEventListener('click', (e) => {
    if (e.target.closest('[data-vazgec]')) return kapat();
    const cip = e.target.closest('[data-bolum]');
    if (!cip) return;
    cip.setAttribute('aria-pressed', String(cip.getAttribute('aria-pressed') !== 'true'));
    tazele();
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const kaydet = form.querySelector('.birincil');
    if (!tazele() || kaydet.disabled) return;
    kaydet.disabled = true;
    const { yeni } = oku();
    // Süre yetmeyen soru sayısı değiştiyse evde çözme sonucu geçersizdir, yeniden sorulur
    if (kacanDagilimi(deneme).sure !== kacanDagilimi(yeni).sure) Object.assign(yeni, { sureCozemedi: null, sureGecildi: false });
    try {
      const kayit = await db.alanlariKaydet('denemeler', deneme.id, yeni);
      form.remove();
      sonra(kayit);
      bugunRozeti();
    } catch (err) {
      sonuc.className = 'kucuk hata';
      sonuc.textContent = `Kaydedilemedi: ${err.message}`;
      kaydet.disabled = false;
    }
  });
  tazele();
  form.elements.dikkat.focus({ preventScroll: true });
}

// ---- Deneme dışı test soruları ----
// Test çözerken yapılamayan sorular. Denemelerle aynı fotoğraf, analiz ve Tekrar yolunu kullanır;
// ama net kaybına ve deneme raporlarına karışmaz (denemeId 'test', sınav türü sorunun kendisinde).

const TEST = 'test';
const testKaynagi = (tur, tarih = '') => ({ id: TEST, test: true, tur, tarih });

// Sorunun ait olduğu deneme; test sorusunda deneme yerine geçen kayıt. Deneme silinmişse undefined
function kaynakBul(soru, denemeMap) {
  return soru.denemeId === TEST ? testKaynagi(soru.tur, yerelGun(soru.olusturma)) : denemeMap.get(soru.denemeId);
}
const kaynakYolu = (k) => (k.test ? '#/sorular' : `#/deneme/${k.id}`);
// Denemede eklenme sırasıyla; test soruları sürekli biriktiği için en yeni önce
async function kaynakSorulari(k) {
  const l = await db.denemeninSorulari(k.id);
  return k.test ? l.reverse() : l;
}

async function testSorulariSayfasi() {
  const kayitli = localStorage.getItem('testTuru');
  // Daha önce seçmediyse son denemesinin sınavı
  const sonTur = (await db.hepsi('denemeler')).sort((a, b) => b.tarih.localeCompare(a.tarih))[0]?.tur;
  const kaynak = testKaynagi(SINAVLAR[kayitli] ? kayitli : sonTur ?? 'TYT');
  ustCubuk('Test soruları', '#/bugun');
  ana.innerHTML = `
    <section class="kutu">
      <h3 id="testTurBaslik">Hangi sınavın sorusu?</h3>
      <div class="segment" role="radiogroup" aria-labelledby="testTurBaslik" id="testTur">
        ${Object.entries(SINAVLAR).map(([k, s]) =>
          `<button type="button" role="radio" data-tur="${k}" aria-label="${esc(s.ad)}" aria-checked="${k === kaynak.tur}">${esc(s.kisa)}</button>`).join('')}
      </div>
      <p class="soluk kucuk">Bilmediğin ya da çözümünü zor anladığın soruları ekle; dikkat hatalarını ekleme.
        Günde birkaç soru yeter. Nedenini seçtiğin soru sonra Tekrar'da karşına çıkar.</p>
      ${fotoAlani(true)}
    </section>
    ${konuTekrarAlani}`;
  document.getElementById('testTur').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tur]');
    if (!b) return;
    kaynak.tur = b.dataset.tur;
    yerelYaz('testTuru', kaynak.tur);
    document.querySelectorAll('#testTur [data-tur]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
  });
  await soruBolumu(kaynak);
}

// Geçmiş'teki bölüm: testte hangi konuda kaç soru yapılamadı. tur verilmezse bütün sınavlar
function testBolumu(sorular, tur = null) {
  const l = sorular.filter((s) => s.denemeId === TEST && (!tur || s.tur === tur));
  if (!l.length) return '';
  const { konular, konusuz } = denemeRaporu(l, true);
  konular.sort((a, b) => b.soru - a.soru || a.konu.localeCompare(b.konu, 'tr'));
  return `
    <h3 class="baslik">Test soruların</h3>
    <p class="soluk kucuk">Deneme dışında eklediğin ${l.length} soru. Net kaybına ve denemelerin konu listelerine karışmaz.</p>
    <div class="kutu">
      ${konular.length ? cubuklar(konular.slice(0, 10).map((g) => ({
        etiket: `${esc(g.konu)} <span class="soluk kucuk">${esc(g.ders)}</span>`, deger: g.soru, degerYazi: `${g.soru} soru`,
      }))) : ''}
      ${konusuz.soru ? `<p class="soluk kucuk">${konusuz.soru} sorunun konusu henüz belli değil.</p>` : ''}
      <a class="kisayol" href="#/sorular">Test sorularını aç</a>
    </div>`;
}

// ---- Konu tekrarı yazma ----
// Eklenen soruların konuları. Yanında nedene ve konunun durumuna göre "Tekrar ekle", "Konu çalışması ekle" ya da
// "Soru çözümü ekle" çıkar (tekrar.js onerilecekIs): konu Bugün'e iş olarak eklenir. Kendiliğinden eklenmez.

const konuTekrarAlani = '<section class="kutu eksikler" id="konuTekrar" hidden></section>';
const ILK_KONULAR = 5; // gerisi katlanır

let konuTekrarCizimi = 0;
async function konuTekrariCiz(sorular, kaynak) {
  const no = ++konuTekrarCizimi;
  const sinavi = (s) => s.tur ?? kaynak.tur;
  const [isler, biten] = [await db.kendiTekrarlari(), (await db.ayarGetir('gorevler')) ?? {}];
  const durumlar = new Map(); // sınav → konulariOku
  for (const x of new Set(sorular.map(sinavi))) durumlar.set(x, await konulariOku(x));
  const cevap = (await programKayitlari()).find((k) => k.id === CEVAP);
  const kendisi = (g) => durumlar.get(g.sinav).kendi.get(konuAnahtari(g));
  const kocu = (g) => durumlar.get(g.sinav).koc?.get(g.konu);
  // Konuyu çalışmak gerekiyorsa eklenmiş soru çözümü onun yerine geçmez
  const isleriBul = (g) => isler.filter((x) => konuAnahtari(x) === konuAnahtari(g) && (!x.sinav || x.sinav === g.sinav) && (x.tur !== 'calis' || !['konu', 'tekrar'].includes(g.is)));
  const elleEkli = (g) => isleriBul(g).some((x) => !biten[x.id]);
  const eklenmisti = (g) => isleriBul(g).length > 0 || !!kendisi(g);
  const yer = document.getElementById('konuTekrar');
  if (!yer || no !== konuTekrarCizimi) return; // bu arada daha yenisi çizildi
  const gruplar = new Map();
  for (const s of sorular) {
    if (!s.konu || s.tekrar?.ogrenildi || bakilacakMi(s)) continue;
    const a = `${sinavi(s)}|${konuAnahtari(s)}`;
    const g = gruplar.get(a) ?? { sinav: sinavi(s), ders: s.ders, konu: s.konu, soru: 0, bilgi: 0, anlamadim: 0 };
    g.soru++;
    if (s.foto && s.hataTuru === 'bilgi') g.sorulacak = true; // fotoğrafsız soru Tekrar'a girmez
    if (s.hataTuru in g) g[s.hataTuru]++;
    gruplar.set(a, g);
  }
  for (const g of gruplar.values()) g.is = onerilecekIs(g.bilgi ? 'bilgi' : g.anlamadim ? 'anlamadim' : '', konuDurumu(cevap, `${g.sinav}|${g.ders}`, g.konu));
  // Konu eksikleri önce
  const liste = [...gruplar.entries()].sort(([, a], [, b]) => b.bilgi - a.bilgi || b.soru - a.soru || a.konu.localeCompare(b.konu, 'tr'));
  yer.hidden = !liste.length;
  if (!liste.length) return;

  const satir = ([anahtar, g]) => {
    const kendi = kendisi(g);
    const koc = kocu(g);
    const bilgi = [g.ders, `${g.soru} soru`, g.bilgi && (g.bilgi === g.soru ? 'konu eksiği' : `${g.bilgi} tanesi konu eksiği`),
      !kendi?.acik && kendi?.bitti && `${kisaTarih(calismaGunu(kendi.bitti))} günü tekrar ettin`].filter(Boolean).map(esc).join(', ');
    const dugme = elleEkli(g) ? `<button class="buton" type="button" data-tekrar-sil="${esc(anahtar)}" aria-label="Geri al: ${esc(g.konu)}">Geri al</button>`
      : koc?.acik || kendi?.acik || !g.is ? ''
      : `<button class="buton ${eklenmisti(g) ? '' : 'birincil'}" type="button" data-tekrar-yaz="${esc(anahtar)}" aria-label="${KONU_ISLERI[g.is].dugme}: ${esc(g.konu)}">${KONU_ISLERI[g.is].dugme}</button>`;
    const durum = elleEkli(g) ? (donukMu(cevap) ? 'Eklendi, dönüşünü bekliyor' : "Bugün'e eklendi") : kendi?.acik ? 'Programında var' : koc?.acik ? 'Planında var' : '';
    return `<li class="gorev"><div class="gorev-yazi"><span class="gorev-ad">${esc(g.konu)}</span>
      ${durum ? `<span class="rozet">${simge('onay')}${durum}</span>` : ''}
      <span class="soluk kucuk">${bilgi}</span></div>${dugme}</li>`;
  };
  const acikti = yer.querySelector('details')?.open;
  // Üç grup: eklenebilecekler, eklenmiş (ya da çalışılmış) olanlar, iş önerilmeyenler
  const ekliMi = ([, g]) => eklenmisti(g) || !!kocu(g)?.acik;
  const ekliler = liste.filter(ekliMi);
  const eklenecek = liste.filter((x) => x[1].is && !ekliMi(x));
  const diger = liste.filter((x) => !x[1].is && !ekliMi(x));
  const ilk = Math.max(0, ILK_KONULAR - eklenecek.length - ekliler.length);
  const kalan = diger.slice(ilk);
  const gruplu = [[eklenecek.every(([, g]) => g.bilgi) ? 'Konu eksiğin olanlar' : 'Ekleyebileceklerin', eklenecek], ['Eklenenler', ekliler], ['Diğer konular', diger.slice(0, ilk)]].filter(([, l]) => l.length);
  yer.innerHTML = `<h2>Yapamadığın konular</h2>
    <p class="soluk kucuk">${liste.some(([, g]) => g.bilgi)
      ? `Konu eksiğin olan konuyu eklersen Bugün'e iş olarak gelir${!liste.some(([, g]) => g.sorulacak) ? '.' : `; sorusu, onu bitirdikten bir gün sonra sorulur. ${
        [...durumlar.values()].some((d) => d.koc) ? 'Eklemezsen plandaki konu tekrarını bekler.' : `Eklemezsen soru ${ARALIK.ilk} gün sonra gelir.`}`}`
      : 'Bir soruyu "Konu eksiği" diye işaretlersen konusuna buradan tekrar ekleyebilirsin.'}</p>
    ${eklenecek.length > 1 ? `<button class="buton birincil genis" type="button" id="hepsineTekrar">${
      eklenecek.every(([, g]) => g.is === 'tekrar') ? 'Hepsine tekrar ekle' : 'Hepsini ekle'} (${eklenecek.length} konu)</button>` : ''}
    ${gruplu.map(([ad, l]) => `${gruplu.length > 1 ? `<h3 class="konu-grup">${ad}</h3>` : ''}
      <ul class="gorevler${l === ekliler ? ' ekli' : ''}">${l.map(satir).join('')}</ul>`).join('')}
    ${kalan.length ? `<details${acikti ? ' open' : ''}><summary>${kalan.length} konu daha</summary>
      <ul class="gorevler">${kalan.map(satir).join('')}</ul></details>` : ''}`;

  document.getElementById('hepsineTekrar')?.addEventListener('click', async (e) => {
    e.currentTarget.disabled = true;
    for (const [, g] of eklenecek) await db.konuTekrariEkle(g.is, g);
    await konuTekrariCiz(sorular, kaynak);
    bugunRozeti();
  });
  yer.querySelectorAll('[data-tekrar-yaz], [data-tekrar-sil]').forEach((dugme) => dugme.addEventListener('click', async () => {
    dugme.disabled = true; // çift dokunuşta iki iş eklenmesin
    const { tekrarYaz, tekrarSil } = dugme.dataset;
    if (tekrarYaz) {
      const g = gruplar.get(tekrarYaz);
      await db.konuTekrariEkle(g.is, g);
    } else {
      // Yalnızca en son eklenen: "Ekstra iş gir"le aynı konuya başka iş de yazılmış olabilir
      const son = isleriBul(gruplar.get(tekrarSil)).filter((x) => !biten[x.id]).at(-1);
      if (son) await db.konuTekrariSil(son.id);
    }
    await konuTekrariCiz(sorular, kaynak);
    const yeni = [...yer.querySelectorAll('[data-tekrar-yaz], [data-tekrar-sil]')]
      .find((b) => (b.dataset.tekrarYaz ?? b.dataset.tekrarSil) === (tekrarYaz ?? tekrarSil));
    yeni?.focus({ preventScroll: true });
    bugunRozeti();
  }));
}

// ---- Yanlış/boş soru fotoğrafları ----

// Fotoğraf düğmeleri, durum yazıları ve soru listesi (deneme ve test soruları sayfalarında; soruBolumu doldurur)
// tekSoru: testte çoğu zaman tek bir soru çekilir, büyük düğme odur; denemede sayfa çekilir
const fotoAlani = (tekSoru = false) => `
      <div class="foto-sec">
        ${tekSoru ? `<label class="buton birincil tek-soru">${simge('kamera')}<span>Soru çek<small>Kamerayı tek soruya tut</small></span>
          <input type="file" id="tekKamera" accept="image/*" capture="environment" class="gizli-dosya">
        </label>` : ''}
        <label class="buton${tekSoru ? '' : ' birincil'}">${simge('sayfa')}<span>Sayfa çek<small>Birden çok soru</small></span>
          <input type="file" id="kamera" accept="image/*" capture="environment" class="gizli-dosya">
        </label>
        <label class="buton">${simge('galeri')}<span>Galeriden<small>Fotoğraf seç</small></span>
          <input type="file" id="galeri" accept="image/*" multiple class="gizli-dosya">
        </label>
      </div>
      <div class="oneri" id="yarimFoto" hidden></div>
      <button type="button" class="buton genis" id="elleAc" aria-expanded="false" aria-controls="elleForm" hidden>Fotoğrafsız ekle</button>
      <form class="elle-form" id="elleForm" hidden></form>
      <p class="kucuk" id="fotoDurum" role="status" hidden></p>
      <button type="button" class="buton genis ai-dugme" id="analizEt" hidden></button>
      <p class="kucuk" id="analizDurum" role="status" hidden></p>
      <a class="buton birincil genis neden-ac" id="hataKisayol" hidden></a>
      <div class="soru-izgara" id="sorular"></div>
      <button type="button" class="baglanti-dugme" id="hepsiniGoster" hidden></button>
      <p class="is-bandi" id="isBandi" aria-hidden="true" hidden></p>`;

// Fotoğrafları göstermek için açılan geçici adresler; sayfa değişince bırakılır.
let acikUrller = [];
function fotoUrl(blob) {
  const u = URL.createObjectURL(blob);
  acikUrller.push(u);
  return u;
}
// Fotoğraf sayfaya konmadan önce açılır; boyutu img'ye yazılır ki yer baştan ayrılsın ve sayfa kaymasın
async function hazirFoto(blob) {
  const src = fotoUrl(blob);
  const img = new Image();
  img.src = src;
  try { await img.decode(); } catch { /* açılamazsa boyutsuz gösterilir */ }
  return { src, boyut: img.naturalWidth ? ` width="${img.naturalWidth}" height="${img.naturalHeight}"` : '' };
}
function urlleriBirak() {
  acikUrller.forEach((u) => URL.revokeObjectURL(u));
  acikUrller = [];
}

// Deneme sayfasındaki kartın yazısı: konu, altında "Yanlış, Konu eksiği"
function konuEtiketi(s) {
  if (s.konu) {
    const ek = s.ilgiliKonular?.length
      ? ` <span class="ilgili-sayi" title="İlgili: ${esc(s.ilgiliKonular.join(', '))}">+${s.ilgiliKonular.length}</span>` : '';
    return `<span class="konu-etiket">${esc(s.konu)}${ek}</span>`;
  }
  if (!s.foto || !aiVar) return `<span class="konu-etiket soluk">Konu seçilmedi</span>`;
  if (s.analizHata) return `<span class="konu-etiket hata">Analiz edilemedi</span>`;
  return `<span class="konu-etiket soluk">Analiz edilmedi</span>`;
}

function hataEtiketi(s) {
  return `<span class="hata-etiket">${durumAdi(s)}${bakilacakMi(s) ? '' : `, ${s.hataTuru ? esc(hataTuruAdi(s.hataTuru)) : '<b>nedeni seçilmedi</b>'}`}</span>`;
}

async function ayarlariOku() {
  return {
    anahtar: await aiAnahtari(),
    model: (await db.ayarGetir('geminiModel')) ?? VARSAYILAN_MODEL,
    isaretModeli: (await db.ayarGetir('isaretModeli')) ?? ISARET_VARSAYILAN,
    aiAyirir: (await db.ayarGetir('soruAyirma')) === 'ai',
  };
}

// Tek bir soruyu analiz edip kaydeder. Hata olursa soruya yazar ve hatayı fırlatır.
// AI cevabı gelene kadar kullanıcı soruyu değiştirmiş ya da silmiş olabilir: kaydetmeden önce
// soru veritabanından yeniden okunur, yalnızca AI alanları yazılır; silinmişse hiçbir şey yazılmaz.
// Bellekteki soru nesnesi de güncellenir (ekran için).
async function soruAnalizi(soru, tur, ayarlar, durumBildir) {
  let alanlar;
  try {
    const sonuc = await soruyuAnalizEt(soru, tur, ayarlar, durumBildir);
    alanlar = { ...sonuc, analizHata: '', analizTarihi: Date.now(), elle: false };
  } catch (e) {
    if (!(e instanceof AiHatasi)) console.error(e);
    // Anahtar/kota gibi genel hatalar soruya yazılmaz; soru tekrar denenebilir kalır.
    if (!(e instanceof AiHatasi && e.durdur)) {
      soru.analizHata = e.message;
      await db.alanlariKaydet('sorular', soru.id, { analizHata: e.message });
      analizBildir(soru.id);
    }
    throw e;
  }
  Object.assign(soru, alanlar);
  await db.alanlariKaydet('sorular', soru.id, alanlar);
  analizBildir(soru.id);
}

// Kaydırmalı ekrandaki konu yazıları yenilensin. id yoksa toplu analiz bitmiş ya da durmuştur
const analizBildir = (id) => window.dispatchEvent(new CustomEvent('soruAnalizi', { detail: id }));

// Konu listesinin üstünde o derste son seçilenler durur. Sınavlar ayrı tutulur: TYT Matematik'te seçilen, AYT Matematik'te çıkmaz.
// Eklenmiş sorulardan okunur, ayrıca saklanmaz; bu oturumda seçilenler öne geçer.
const SON_KONU = 3;
let secilenKonular = []; // bu oturumda seçilenler, en yeni önce: 'TYT|Matematik|Kümeler'
let kayitliKonular = []; // eklenmiş soruların konuları, aynı biçimde
async function secilenKonulariOku() {
  const tur = new Map((await db.hepsi('denemeler')).map((d) => [d.id, d.tur]));
  kayitliKonular = (await db.hepsi('sorular')).filter((s) => s.konu).sort((a, b) => (b.olusturma ?? 0) - (a.olusturma ?? 0))
    .map((s) => `${tur.get(s.denemeId) ?? s.tur}|${s.ders}|${s.konu}`);
}
function konuSecildi(tur, ders, konu) {
  if (!konu) return;
  const k = `${tur}|${ders}|${konu}`;
  secilenKonular = [k, ...secilenKonular.filter((x) => x !== k)];
}
const sonKonular = (tur, ders) => [...new Set([...secilenKonular, ...kayitliKonular])].filter((k) => k.startsWith(`${tur}|${ders}|`)).map((k) => k.split('|')[2]);
function konuSecenekleri(ders, secili, son) {
  const konular = ders?.konular ?? [];
  const ust = son.filter((k) => konular.includes(k)).slice(0, SON_KONU);
  const liste = konular.map((k) => `<option${k === secili ? ' selected' : ''}>${esc(k)}</option>`).join('');
  return `<option value="">${ders ? 'Konu seç' : 'Önce ders seç'}</option>${ust.length ? `<optgroup label="Son seçtiklerin">${
    ust.map((k) => `<option>${esc(k)}</option>`).join('')}</optgroup><optgroup label="Bütün konular">${liste}</optgroup>` : liste}`;
}

// Sorunun yalnızca verilen alanlarını kaydeder: önce güncel kayıt okunur (arka planda AI analizi
// yazmış olabilir), sonra alanlar üstüne yazılır. Soru silinmişse geri getirilmez.
async function soruAlanlariniKaydet(soru, alanlar) {
  Object.assign(soru, alanlar);
  const guncel = await db.alanlariKaydet('sorular', soru.id, alanlar);
  if (guncel) Object.assign(soru, { ...guncel, foto: soru.foto });
}

// ---- Seçim ekranı (AI'lı kullanım): ayrılan sorulardan yapamadıklarını seç ----
// sayfalar: [{ adaylar: [{foto, numara, isaret, okuma}], bolundu }]. Sonuç: [{ aday, secim: 'yanlis'|'bos' }], vazgeçilirse null. secim 'tekrar' da olabilir (tekrar bakılacak)
// Yanlış bölünen sayfa "kendim keseyim" ile ayrılır (bolundu: false); o sayfa sonra soruKesme'ye gider
const SECIMLER = [['yanlis', 'Yanlış'], ['bos', 'Boş'], ['tekrar', 'Tekrar bakılacak']];

// sirada: bundan sonra kesilecek başka sayfa da var. devam: yarım kalmış fotoğraflar, vazgeçerken sorulur
// Tarayıcı pencereyi sormadan kapatırsa sonuç undefined
const VAZGEC_SORUSU = 'Vazgeçersen bu fotoğraflar ve işaretlediklerin silinir. Çıkılsın mı?';
function soruSecimi(sayfalar, uyarilar, sirada = false, devam = false) {
  const hepsi = sayfalar.map((s) => s.adaylar);
  const birakilan = new Map(); // "kendim keseyim" denen sayfanın seçimleri; geri alınca döner
  return new Promise((coz) => {
    const pencere = document.createElement('dialog');
    pencere.className = 'secim-ekrani';
    const secim = new Map(); // "sayfa-aday" → seçim
    const urller = [];
    // Kontrol kalemiyle işaretlenmiş sorular baştan seçili gelir; kullanıcı düzeltir
    sayfalar.forEach((s, si) => s.adaylar.forEach((a, ai) => {
      if (a.isaret === 'bos' || a.isaret === 'yanlis') secim.set(`${si}-${ai}`, a.isaret);
    }));
    const aiSecti = secim.size > 0;
    // Tek aday varsa (tek soru fotoğrafı) baştan seçili gelsin
    if (sayfalar.length === 1 && sayfalar[0].adaylar.length === 1 && !secim.size) secim.set('0-0', 'yanlis');

    function ciz() {
      urller.splice(0).forEach((u) => URL.revokeObjectURL(u));
      const url = (b) => { const u = URL.createObjectURL(b); urller.push(u); return u; };
      const kesilecek = sirada || sayfalar.some((s) => !s.bolundu);
      pencere.innerHTML = `
        <div class="secim-ic">
          <div class="secim-ust">
            <h2>Hangi soruları yapamadın?</h2>
            <p class="soluk kucuk">Yanlış yaptığın, boş bıraktığın ya da yeniden bakmak istediğin sorulara dokun. Nedenini sonra seçersin.</p>
            ${aiSecti ? `<p class="secim-ai kucuk">Kontrol kalemiyle işaretlenmiş sorular seçildi.
              Yanlışsa dokunarak düzelt.</p>` : ''}
            ${uyarilar.map((u) => `<p class="uyari kucuk">${esc(u)}</p>`).join('')}
          </div>
          ${sayfalar.map((s, si) => `
            <section class="secim-sayfa">
              <div class="secim-sayfa-ust">
                <span class="soluk kucuk">${sayfalar.length > 1 ? `Fotoğraf ${si + 1}, ` : ''}${s.bolundu ? `${s.adaylar.length} soru bulundu` : 'Bunu birazdan kendin keseceksin'}</span>
                <button type="button" class="baglanti-dugme kucuk" data-bolme="${si}">${s.bolundu ? 'Yanlış ayrıldı, kendim keseyim' : 'Geri al'}</button>
              </div>
              <div class="secim-izgara">
                ${s.adaylar.map((a, ai) => {
                  const anahtar = `${si}-${ai}`;
                  const sec = secim.get(anahtar);
                  return `
                  <div class="secim-kart${sec ? ' secili' : ''}">
                    <button type="button" class="secim-foto" data-sec="${anahtar}" aria-pressed="${!!sec}"
                      aria-label="${a.numara ? `${esc(a.numara)}. soru` : `Soru ${ai + 1}`}${sec ? ', seçili' : ''}">
                      <img src="${url(a.foto)}" alt="">
                      ${a.numara ? `<span class="soru-no">${esc(a.numara)}</span>` : ''}
                      <span class="secim-isaret" aria-hidden="true">${sec ? simge('onay') : ''}</span>
                    </button>
                    ${sec ? `<div class="mini-segment secim-durum">${SECIMLER.map(([k, ad]) => `
                      <button type="button" data-durum-sec="${anahtar}" data-deger="${k}" aria-pressed="${sec === k}">${ad}</button>`).join('')}
                    </div>` : ''}
                    ${a.okuma ? `<p class="secim-okuma soluk kucuk">${esc(a.okuma)}</p>` : ''}
                  </div>`;
                }).join('')}
              </div>
            </section>`).join('')}
        </div>
        <div class="secim-alt">
          <button type="button" class="buton" data-vazgec>Vazgeç</button>
          <button type="button" class="buton birincil" data-ekle ${secim.size || kesilecek ? '' : 'disabled'}>${kesilecek ? 'Kesmeye geç' : secim.size ? `${secim.size} soruyu ekle` : 'Soru seç'}</button>
        </div>`;
    }

    function bitir(sonuc) {
      coz(sonuc);
      pencere.close();
      urller.forEach((u) => URL.revokeObjectURL(u));
      pencere.remove();
    }

    pencere.addEventListener('click', (e) => {
      const d = e.target.closest('button');
      if (!d) return;
      if (d.dataset.sec) {
        secim.has(d.dataset.sec) ? secim.delete(d.dataset.sec) : secim.set(d.dataset.sec, 'yanlis');
      } else if (d.dataset.durumSec) {
        secim.set(d.dataset.durumSec, d.dataset.deger);
      } else if (d.dataset.bolme !== undefined) {
        const si = Number(d.dataset.bolme);
        const s = sayfalar[si];
        s.bolundu = !s.bolundu;
        s.adaylar = s.bolundu ? hepsi[si] : [];
        if (s.bolundu) birakilan.get(si).forEach(([k, v]) => secim.set(k, v));
        else {
          birakilan.set(si, [...secim].filter(([k]) => k.startsWith(`${si}-`)));
          birakilan.get(si).forEach(([k]) => secim.delete(k));
        }
      } else if (d.hasAttribute('data-vazgec')) {
        if (!devam || confirm(VAZGEC_SORUSU)) bitir(null);
        return;
      } else if (d.hasAttribute('data-ekle')) {
        const sonuc = [];
        sayfalar.forEach((s, si) => s.adaylar.forEach((a, ai) => {
          const sec = secim.get(`${si}-${ai}`);
          if (sec) sonuc.push({ aday: a, secim: sec });
        }));
        return bitir(sonuc);
      } else return;
      const kaydirma = pencere.querySelector('.secim-ic')?.scrollTop ?? 0;
      ciz();
      pencere.querySelector('.secim-ic').scrollTop = kaydirma;
    });
    pencere.addEventListener('cancel', (e) => { e.preventDefault(); if (confirm(VAZGEC_SORUSU)) bitir(null); });
    pencere.addEventListener('close', () => bitir());

    ciz();
    document.body.append(pencere);
    pencere.showModal();
  });
}

// ---- Soru kesme (AI'sız kullanım ve AI'ın ayıramadığı sayfalar): sayfa fotoğrafında sorunun üstüne parmakla kutu çizilir ----
// sayfalar: [Blob], not: neden burada olduğu (AI ayıramadıysa). Sonuç: [{ aday: { sayfa, kutu }, secim: 'yanlis'|'bos'|'tekrar' }]; kutu: [üst, sol, alt, sağ], 0–1000
const KOSE_ALANI = 30;     // köşeyi tutmak için parmağın en çok bu kadar uzağı (piksel)
const EN_KUCUK_KUTU = 24;  // bundan ince kutu yanlışlıkla çizilmiştir (piksel)

// secilen: önceki ekranda seçilmiş soru sayısı; buradan vazgeçilse de eklenirler
// Tarayıcı pencereyi sormadan kapatırsa sonuç null (kutular saklıysa) ya da o ana kadar kesilenler; bakilmayan: kutu çizilmemiş sayfalar
// tek: fotoğrafta tek soru var; bütünü seçili açılır, Yanlış / Boş seçilince biter.
// devam: yarım kalmış fotoğraflar, vazgeçerken sorulur. sakla(durum): her değişiklikte çağrılır. kalan: daha önce saklanan durum { no, donusler, kesilenler: [[fotoğraf sırası, kutu, seçim]] }
function soruKesme(sayfalar, not = '', secilen = 0, { devam = false, sakla = null, kalan = null, tek = false } = {}) {
  return new Promise((coz) => {
    const bitenler = []; // önceki fotoğraflardan kesilenler
    let no = 0;
    let kutular = [];    // bu fotoğrafta: { kutu, secim }; secim boşsa Yanlış / Boş daha seçilmedi
    let secili = null;
    let cizim = null;    // süren parmak hareketi
    let mesgul = true;   // fotoğraf açılıyor
    let kilit = 0;       // düğmeler değişince kısa süre basılmaz: çift dokunuş yerine gelen düğmeye gitmesin
    let adres = '';
    const asillar = [...sayfalar];
    const donusler = kalan?.donusler ?? sayfalar.map(() => 0); // fotoğraf kaç çeyrek çevrildi; hep aslından çevrilir ki yazı bozulmasın

    const pencere = document.createElement('dialog');
    pencere.className = 'secim-ekrani kes-ekrani';
    pencere.setAttribute('aria-label', 'Yapamadığın soruları işaretle');
    pencere.innerHTML = `
      <div class="kes-ust"><button type="button" class="baglanti-dugme" data-vazgec>Vazgeç</button><span class="kucuk soluk" data-no></span><button type="button" class="baglanti-dugme" data-dondur>Döndür</button></div>
      <div class="kes-alan"><div class="kes-sayfa"><img alt="Sayfa fotoğrafı" draggable="false"><div data-kutular></div></div></div>
      <p class="kes-ipucu kucuk" role="status"></p>
      <div class="secim-alt"></div>`;
    const bul = (secici) => pencere.querySelector(secici);
    const alan = bul('.kes-alan');
    const sayfaYeri = bul('.kes-sayfa');
    const img = bul('img');

    const kesilenler = () => [...bitenler, ...kutular.filter((k) => k.secim)
      .map((k) => ({ aday: { sayfa: sayfalar[no], kutu: k.kutu }, secim: k.secim }))];

    function kutulariCiz() {
      bul('[data-kutular]').innerHTML = kutular.map((k) => {
        const [ust, sol, alt, sag] = k.kutu.map((v) => v / 10);
        return `<div class="kes-kutu ${k.secim}${k === secili ? ' secili' : ''}" style="top:${ust}%;left:${sol}%;width:${sag - sol}%;height:${alt - ust}%">
          ${k.secim ? `<span>${durumAdi({ durum: k.secim })}</span>` : ''}${k === secili ? '<i></i><i></i><i></i><i></i>' : ''}</div>`;
      }).join('');
    }
    function ciz() {
      sakla?.({ no, donusler, kesilenler: kesilenler().map(({ aday, secim }) => [sayfalar.indexOf(aday.sayfa), aday.kutu, secim]) });
      kutulariCiz();
      const son = no === sayfalar.length - 1;
      const n = kesilenler().length;
      bul('[data-no]').textContent = sayfalar.length > 1 ? `Fotoğraf ${no + 1} / ${sayfalar.length}` : '';
      bul('.kes-ipucu').textContent = secili ? `Yanlış mıydı, boş mu, yoksa yalnızca yeniden mi bakacaksın? ${tek ? 'Fazlalık varsa kutuyu köşelerinden daralt.' : 'Kutuyu köşelerinden düzeltebilirsin.'}`
        : kutular.length ? 'Sıradaki soruya kutu çiz. Değiştirmek için kutuya dokun.'
        : `${not && !bitenler.length ? `${not} ` : ''}Yapamadığın sorunun üstüne parmağınla kutu çiz.`;
      bul('.secim-alt').innerHTML = secili
        ? `${SECIMLER.map(([k, ad]) =>
          `<button type="button" class="buton" data-deger="${k}" aria-pressed="${secili.secim === k}">${ad}</button>`).join('')}
          <button type="button" class="buton tehlike" data-sil>Sil</button>`
        : `${kutular.length ? '' : '<button type="button" class="buton" data-tam>Kesmeden ekle</button>'}
          ${son && !n ? '' : `<button type="button" class="buton birincil" data-ileri>${
            son ? `Bitti (${n} soru)` : kutular.length ? 'Sıradaki fotoğraf' : 'Bu fotoğrafı geç'}</button>`}`;
    }

    async function sayfaAc() {
      secili = tek ? { kutu: [0, 0, 1000, 1000], secim: '' } : null;
      kutular = tek ? [secili] : [];
      await sayfaGoster();
    }
    async function kaldigiYerdenAc() {
      try {
        for (let i = 0; i < sayfalar.length; i++) if (donusler[i]) sayfalar[i] = await dondur(asillar[i], donusler[i]);
      } catch (e) { // çevrilemeyen fotoğrafta kutular yanlış yere düşerdi; saklı kayda dokunulmaz, sonra yeniden denenir
        return kapat(Promise.reject(e));
      }
      if (!pencere.open) return;
      no = kalan.no;
      for (const [i, kutu, secim] of kalan.kesilenler) {
        if (i === no) kutular.push({ kutu, secim });
        else bitenler.push({ aday: { sayfa: sayfalar[i], kutu }, secim });
      }
      await sayfaGoster();
    }
    // Fotoğraf yan çekildiyse; çizilmiş kutular da birlikte döner
    async function sayfaDondur() {
      if (cizim) return;
      mesgul = true;
      try {
        const donus = (donusler[no] + 1) % 4;
        const yeni = await dondur(asillar[no], donus);
        if (!pencere.open) return;
        donusler[no] = donus;
        sayfalar[no] = yeni;
        kutular.forEach((k) => { const [ust, sol, alt, sag] = k.kutu; k.kutu = [sol, 1000 - alt, sag, 1000 - ust]; });
        await sayfaGoster();
      } catch (e) {
        console.error(e);
        bul('.kes-ipucu').textContent = 'Fotoğraf döndürülemedi.';
      }
      mesgul = false;
    }
    async function sayfaGoster() {
      mesgul = true;
      URL.revokeObjectURL(adres);
      img.src = adres = URL.createObjectURL(sayfalar[no]);
      ciz();
      try { await img.decode(); } catch { /* boyutu bilinmezse alanı kaplar */ }
      if (img.naturalWidth) sayfaYeri.style.setProperty('--oran', img.naturalWidth / img.naturalHeight);
      mesgul = false;
    }
    function sayfaBitti() {
      if (no === sayfalar.length - 1) return kapat(kesilenler());
      bitenler.splice(0, Infinity, ...kesilenler());
      no++;
      sayfaAc();
    }
    function kapat(sonuc) {
      coz(sonuc);
      pencere.close();
    }
    // Geri hareketi yanlışlıkla da yapılabilir (kutu ekranın kenarından çizilirken); vazgeçince fotoğraflar silindiği için hep sorulur
    function vazgec(geri) {
      if ((!geri && !devam && !kutular.length && !bitenler.length) || confirm(secilen
        ? `Burada çizdiklerin eklenmeden çıkılsın mı? Önceki ekranda seçtiğin ${secilen} soru yine eklenecek.` : VAZGEC_SORUSU)) kapat([]);
    }

    // Parmağın sayfadaki yeri (0–1000, sayfanın dışına taşmaz) ve bir pikselin o ölçekteki karşılığı
    const olcu = (e) => {
      const r = sayfaYeri.getBoundingClientRect();
      const sinirla = (v) => Math.min(1000, Math.max(0, v));
      return { x: sinirla((e.clientX - r.left) / r.width * 1000), y: sinirla((e.clientY - r.top) / r.height * 1000), px: 1000 / r.width, py: 1000 / r.height };
    };
    // Parmak hızlı kaldırılınca tarayıcı bunu kaydırma sayıp ardından gelen "Yanlış / Boş" dokunuşunu yutuyordu
    alan.addEventListener('touchstart', (e) => { if (e.touches.length === 1) e.preventDefault(); }, { passive: false });
    alan.addEventListener('pointerdown', (e) => {
      if (cizim) return cizimiGeriAl(); // ikinci parmak: çizmek değil, yakınlaştırmak istedi
      if (mesgul || !e.isPrimary || e.button) return;
      try { alan.setPointerCapture(e.pointerId); } catch { /* yakalanamasa da olur */ }
      const { x, y, px, py } = olcu(e);
      cizim = { id: e.pointerId, basX: e.clientX, basY: e.clientY, x0: x, y0: y, dx: 0, dy: 0, k: null,
        geri: { kutular, secili, kutu: secili?.kutu } };
      if (!secili) return;
      // Köşeden tutulduysa karşı köşe sabit kalır
      const [ust, sol, alt, sag] = secili.kutu;
      const [kose] = [[sol, ust, sag, alt], [sag, ust, sol, alt], [sol, alt, sag, ust], [sag, alt, sol, ust]]
        .map(([kx, ky, x0, y0]) => ({ x0, y0, dx: kx - x, dy: ky - y, uzak: Math.hypot((kx - x) / px, (ky - y) / py) }))
        .sort((a, b) => a.uzak - b.uzak);
      if (kose.uzak <= KOSE_ALANI) Object.assign(cizim, kose, { k: secili });
    });
    alan.addEventListener('pointermove', (e) => {
      if (cizim?.id !== e.pointerId) return;
      if (!cizim.k) {
        if (Math.hypot(e.clientX - cizim.basX, e.clientY - cizim.basY) < 8) return;
        cizim.k = { kutu: [0, 0, 0, 0], secim: '' };
        kutular = [...kutular.filter((k) => k.secim), cizim.k]; // Yanlış / Boş seçilmemiş kutunun yerine yenisi
        secili = cizim.k;
      }
      const { x, y } = olcu(e);
      const x1 = Math.min(1000, Math.max(0, x + cizim.dx));
      const y1 = Math.min(1000, Math.max(0, y + cizim.dy));
      cizim.k.kutu = [Math.min(cizim.y0, y1), Math.min(cizim.x0, x1), Math.max(cizim.y0, y1), Math.max(cizim.x0, x1)];
      kutulariCiz();
    });
    function cizimiGeriAl() {
      ({ kutular, secili } = cizim.geri);
      if (secili) secili.kutu = cizim.geri.kutu;
      cizim = null;
      ciz();
    }
    alan.addEventListener('pointercancel', (e) => { if (cizim?.id === e.pointerId) cizimiGeriAl(); });
    alan.addEventListener('pointerup', (e) => {
      if (cizim?.id !== e.pointerId) return;
      const { x, y, px, py } = olcu(e);
      if (cizim.k) {
        const [ust, sol, alt, sag] = cizim.k.kutu;
        if ((sag - sol) / px < EN_KUCUK_KUTU || (alt - ust) / py < EN_KUCUK_KUTU) return cizimiGeriAl();
      } else if (!secili || secili.secim) {
        // Dokunuş: altındaki kutu (iç içeyse son çizilen) seçilir, boş yere dokununca seçim kalkar
        secili = kutular.findLast(({ kutu: [ust, sol, alt, sag] }) => y >= ust && y <= alt && x >= sol && x <= sag) ?? null;
      }
      cizim = null;
      ciz();
    });

    pencere.addEventListener('click', (e) => {
      const d = e.target.closest('button');
      if (!d || mesgul || Date.now() < kilit) return;
      kilit = Date.now() + 350;
      if (d.dataset.deger) {
        secili.secim = d.dataset.deger;
        const tam = kutular.length === 1 && secili.kutu.join() === '0,0,1000,1000';
        secili = null;
        if (tam || tek) return sayfaBitti(); // "Kesmeden ekle" ya da "Soru çek": bu fotoğrafta başka soru yok
      } else if (d.hasAttribute('data-sil')) {
        kutular = kutular.filter((k) => k !== secili);
        secili = null;
      } else if (d.hasAttribute('data-tam')) {
        secili = { kutu: [0, 0, 1000, 1000], secim: '' };
        kutular = [secili];
      } else if (d.hasAttribute('data-ileri')) {
        return sayfaBitti();
      } else if (d.hasAttribute('data-dondur')) {
        return sayfaDondur();
      } else return vazgec(false);
      ciz();
    });
    pencere.addEventListener('cancel', (e) => { e.preventDefault(); vazgec(true); });
    // Tarayıcı pencereyi sormadan kapatırsa (telefonda art arda geri) işaretlenenler kaybolmaz: saklıysa oradan devam edilir, değilse eklenir
    pencere.addEventListener('close', () => {
      const l = kesilenler();
      l.bakilmayan = sayfalar.slice(no).filter((s) => !l.some((k) => k.aday.sayfa === s));
      coz(sakla ? null : l);
      URL.revokeObjectURL(adres);
      pencere.remove();
    });

    document.body.append(pencere);
    pencere.showModal();
    if (kalan) kaldigiYerdenAc();
    else sayfaAc();
  });
}

// Süren toplu analiz (deneme id'si). Sayfadan çıkıp dönünce ikinci bir analiz başlamasın.
let surenAnaliz = null;
// Fotoğraflar sırayla işlenir: biri işlenirken çekilen fotoğraf sıraya girer, seçim ekranları üst üste açılmaz
const AYNI_ANDA = 3; // aynı anda AI'a giden sayfa; ücretsiz kotanın dakikalık sınırını da aşmasın
let fotoSirasi = Promise.resolve();
let siradakiFoto = 0;
const islenenYarimlar = new Set(); // bu oturumda işlenen ya da sırada olan fotoğraf grupları; "yarım kaldı" denmez
// Öteki sekmede işlenenler de sayılmaz (kilit, sekme kapanınca kendiliğinden kalkar). Okunamazsa sayfa yine açılsın
async function bekleyenYarimlar() {
  try {
    const kilitli = new Set((await navigator.locks?.query())?.held.map((k) => k.name));
    return (await db.yarimlar()).filter((y) => !islenenYarimlar.has(y.id) && !kilitli.has(`yarim-${y.id}`));
  } catch (e) {
    console.error(e);
    return [];
  }
}
const yarimKilitle = (id, is) => (navigator.locks ? navigator.locks.request(`yarim-${id}`, is) : is());

// deneme: deneme kaydı ya da testKaynagi. t: denemenin toplamları (test sorularında yok)
const ILK_SORULAR = 4;
let acikListe = ''; // "hepsini göster" denen deneme; soruya girip dönünce açık kalsın
async function soruBolumu(deneme, t) {
  const kutu = document.getElementById('sorular');
  const durumYazi = document.getElementById('fotoDurum');
  const analizYazi = document.getElementById('analizDurum');
  const analizDugme = document.getElementById('analizEt');
  let sorular = await kaynakSorulari(deneme);
  // Bu sayfa hâlâ açık mı? (Kullanıcı başka sayfaya geçince eski ekrana yazılmaz.)
  const ekranda = () => kutu.isConnected;

  function yaz(yer, metin, tur) {
    if (!ekranda()) return;
    yer.textContent = metin;
    yer.className = 'kucuk ' + tur;
    yer.hidden = !metin;
  }
  // Fotoğraf satırı (ayırma ve sıra) ile analiz satırı ayrı: biri ötekinin yazısını ezmez
  let fotoMetni = '';
  let fotoTuru = 'soluk';
  function durumGoster(metin, tur = 'soluk') {
    fotoMetni = metin;
    fotoTuru = tur;
    const sira = siradakiFoto ? `Sırada ${siradakiFoto} fotoğraf daha var.` : '';
    yaz(durumYazi, [metin, sira].filter(Boolean).join(' '), tur);
    bandiGuncelle();
  }
  const siraYenile = () => durumGoster(fotoMetni, fotoTuru);
  let analizMetni = '';
  let analizTuru = 'soluk';
  function analizGoster(metin, tur = 'soluk') {
    analizMetni = metin;
    analizTuru = tur;
    yaz(analizYazi, metin, tur);
    bandiGuncelle();
    // "Bütün sorular analiz edildi" gibi bitiş yazısı birkaç saniye sonra kaybolur
    if (tur === 'basari') setTimeout(() => { if (analizMetni === metin) analizGoster(''); }, 5000);
  }

  // İş sürerken durum yazısı ekranın dışında kaldıysa (kameradan dönünce sayfa yukarıda açılır)
  // aynı yazı menünün üstünde sabit bir şeritte görünür.
  const bant = document.getElementById('isBandi');
  const yazidaGorunuyor = new Map([[durumYazi, false], [analizYazi, false]]);
  let dugmeGorunuyor = false;
  function bandiGuncelle() {
    if (!ekranda()) return;
    let metin = '';
    if (!durumYazi.hidden && fotoTuru === 'soluk' && !yazidaGorunuyor.get(durumYazi)) metin = durumYazi.textContent;
    // "Analiz sürüyor…" butonu ekrandaysa şerit çıkmaz (v1.26'da butonun üstüne biniyordu)
    else if (surenAnaliz === deneme.id && analizMetni && analizTuru === 'soluk'
      && !yazidaGorunuyor.get(analizYazi) && !dugmeGorunuyor) metin = analizMetni;
    bant.textContent = metin;
    bant.hidden = !metin;
  }
  const gozcu = new IntersectionObserver((girdiler) => {
    for (const g of girdiler) yazidaGorunuyor.set(g.target, g.isIntersecting);
    bandiGuncelle();
  }, { rootMargin: '0px 0px -120px 0px' }); // alttaki menünün ve şeridin kapladığı yer sayılmaz
  gozcu.observe(durumYazi);
  gozcu.observe(analizYazi);
  // Buton için yalnızca alttaki menünün kapladığı yer sayılmaz
  new IntersectionObserver(([g]) => {
    dugmeGorunuyor = g.isIntersecting;
    bandiGuncelle();
  }, { rootMargin: '0px 0px -64px 0px' }).observe(analizDugme);

  function ustBilgiyiYaz() {
    if (!ekranda()) return;
    const analizSuruyor = surenAnaliz === deneme.id;
    raporOzetiCiz(deneme, sorular);
    konuTekrariCiz(sorular, deneme);
    if (t) {
      const { eklenen, beklenen } = eklemeDurumu(deneme, sorular);
      const ekleYazi = beklenen && !eklenen ? `${aiVar ? 'Kaçan' : 'Yapamadığın'} ${beklenen} soruyu ekle` : '';
      document.getElementById('soruBaslik').textContent = ekleYazi || (!(t.y + t.b) ? 'Tekrar bakılacak sorular' : aiVar ? 'Kaçan sorular' : 'Yapamadığın sorular');
      const inDugme = document.getElementById('soruyaIn');
      // Eklenecek yanlışı olmayan denemede de (hepsi doğru gibi) yeniden bakılacak soru eklenebilir
      const ilk = deneme.eklemeBitti ? null : ilkDers(deneme, sorular);
      inDugme.textContent = ilk ? 'Soru eklemeye başla' : ekleYazi || 'Tekrar bakılacak soru ekle';
      const ilkYeri = document.getElementById('ilkDers');
      ilkYeri.hidden = !ilk;
      ilkYeri.innerHTML = ilk ? `${eklenen ? 'Sırada' : 'Önce'} ${ilkDersYazi(ilk)}. Hepsini bir günde eklemen gerekmez.` : '';
      inDugme.hidden = !!beklenen && (!ekleYazi || !!deneme.eklemeBitti);
      document.getElementById('soruSayac').textContent = eklenen && beklenen ? `${eklenen} / ${beklenen}` : '';
      kacanOzetiCiz(deneme, sorular, (yeni) => {
        Object.assign(deneme, yeni);
        ustBilgiyiYaz();
      });
    }
    const fazla = document.getElementById('fazlaSoru');
    if (fazla) {
      const yazi = fazlaYazisi(deneme, sorular);
      fazla.hidden = !yazi;
      fazla.textContent = yazi;
    }
    const bekleyen = aiVar ? sorular.filter((s) => s.foto && !s.konu).length : 0;
    analizDugme.hidden = bekleyen === 0;
    analizDugme.disabled = analizSuruyor;
    analizDugme.textContent = analizSuruyor ? 'Analiz sürüyor…' : `AI ile analiz et (${bekleyen} soru)`;
    if (analizSuruyor) analizDugme.hidden = false;
    bandiGuncelle();
    const isaretsiz = sorular.filter(nedenBekler);
    const kisayol = document.getElementById('hataKisayol');
    kisayol.hidden = isaretsiz.length === 0;
    kisayol.href = `#/nedenler/${deneme.id}`;
    kisayol.textContent = `${aiVar ? 'Nedenlerini' : 'Konu ve nedenini'} seç (${isaretsiz.length} soru)`;
  }

  if (surenAnaliz === deneme.id) setTimeout(() => analizGoster('Analiz sürüyor; bitince bu sayfa kendiliğinden yenilenecek.'));

  function soruKarti(s, sira) {
    return `
      <div class="soru-kart" data-id="${esc(s.id)}">
        <a class="soru-foto" href="#/soru/${esc(s.id)}" aria-label="Soru ${sira}, aç" tabindex="-1">
          ${s.foto ? `<img src="${fotoUrl(s.foto)}" alt="Soru ${sira}" loading="lazy">` : '<span class="fotosuz">Fotoğrafsız</span>'}
          ${s.numara ? `<span class="soru-no">${esc(s.numara)}</span>` : ''}
        </a>
        <a class="soru-bilgi" href="#/soru/${esc(s.id)}"><span class="gizli-yazi">Soru ${sira}</span>${konuEtiketi(s)}${hataEtiketi(s)}</a>
      </div>`;
  }

  // İlk dört soru görünür, gerisi düğmeyle açılır
  function kisalt() {
    const kisa = sorular.length > ILK_SORULAR && acikListe !== deneme.id;
    kutu.classList.toggle('kisa', kisa);
    const dugme = document.getElementById('hepsiniGoster');
    dugme.hidden = !kisa;
    dugme.textContent = `${sorular.length} sorunun hepsini göster`;
  }

  const ilkSayi = sorular.length;
  function ciz() {
    // Ekranda olmayan eski sayfa çizilmez: urlleriBirak açık sayfanın fotoğraflarını bozardı
    if (!ekranda()) return;
    if (sorular.length > ilkSayi) acikListe = deneme.id; // yeni eklenen soru sonda, görünsün
    kisalt();
    urlleriBirak();
    kutu.innerHTML = sorular.map((s, i) => soruKarti(s, i + 1)).join('');
    ustBilgiyiYaz();
  }

  function kartBilgisiniYenile(soru) {
    if (!ekranda()) return;
    const yer = kutu.querySelector(`[data-id="${CSS.escape(soru.id)}"] .soru-bilgi`);
    if (yer) yer.innerHTML = konuEtiketi(soru) + hataEtiketi(soru);
  }

  // Fotoğraflar (sayfa ya da tek soru) → kullanıcı yapamadıklarını kutuyla keser → eklenir → AI konusunu bulur.
  // Ayarlarda "AI ayırsın" seçiliyse soruları AI ayırır, kullanıcı seçer; ayırma başarısızsa ya da yanlışsa kullanıcı soruları kendisi keser.
  // yarimId: fotoğrafların saklandığı kayıt (saklanamadıysa null). devam: yarım kalmıştı.
  // Yalnızca true dönerse (sorular eklendi ya da kullanıcı vazgeçti) kayıt silinir; öbür durumlarda kullanıcı yeniden deneyebilir.
  async function fotoEkle(dosyalar, tur, yarimId, devam, tek = false) {
    const resimler = [...dosyalar].filter((f) => f.type.startsWith('image/') || f.type === '');
    if (!resimler.length) {
      durumGoster('Seçtiğin dosya fotoğraf değil.', 'hata');
      return true;
    }
    const ayarlar = await ayarlariOku();
    const kalan = yarimId && await db.kesimGetir(yarimId); // kutular çizilirken yarım kaldıysa kesmeye oradan devam edilir
    const sayfalar = []; // her fotoğraf: { sira: resimler'deki yeri, sayfa, adaylar, bolundu: AI sorulara ayırdı mı }
    const uyarilar = new Set();
    let ayirmaKapali = false;
    let kesmeNotu = '';
    const acilamayan = [];
    let biten = 0;
    const etiket = () => (resimler.length > 1 ? ` (${biten}/${resimler.length} sayfa bitti)` : '');
    const ayir = async (kayit) => {
        if (ayirmaKapali) return;
        const { sayfa } = kayit;
        durumGoster(`AI soruları ayırıyor${etiket()}…`);
        let kutular = [];
        try {
          const ayrilan = await sayfayiAyir(sayfa, ayarlar, (bilgi) => durumGoster(bilgi + etiket()));
          kutular = ayrilan.sorular;
          if (ayrilan.uyari) uyarilar.add(ayrilan.uyari);
        } catch (e) {
          if (!(e instanceof AiHatasi)) console.error(e);
          kesmeNotu = `AI ayıramadı: ${e.message}`;
          if (e instanceof AiHatasi && e.durdur) ayirmaKapali = true;
        }
        biten++;
        durumGoster(`AI soruları ayırıyor${etiket()}…`);
        if (!kutular.length) {
          kesmeNotu ||= 'AI bu fotoğrafta soru bulamadı.';
          return;
        }
        kayit.adaylar = kutular.map((k) => ({ foto: k.foto, numara: k.numara, isaret: k.isaret, okuma: k.okuma }));
        kayit.bolundu = true;
    };
    try {
      // Sayfalar aynı anda ayrılır (en çok AYNI_ANDA); fotoğraflar bellek dolmasın diye tek tek hazırlanır
      const surenler = new Set();
      for (const [sira, resim] of resimler.entries()) {
        if (!surenler.size) durumGoster('Fotoğraf hazırlanıyor…');
        const sayfa = await sayfaHazirla(resim);
        if (!sayfa) {
          acilamayan.push(sira);
          biten++;
          continue;
        }
        const kayit = { sira, sayfa, adaylar: [], bolundu: false };
        sayfalar.push(kayit);
        if (kalan || tek || !ayarlar.anahtar || !ayarlar.aiAyirir) continue;
        if (surenler.size >= AYNI_ANDA) await Promise.race(surenler);
        const is = ayir(kayit).finally(() => surenler.delete(is));
        surenler.add(is);
      }
      await Promise.all(surenler);
    } catch (e) {
      console.error(e);
      durumGoster(`Fotoğraf eklenemedi: ${e.message}`, 'hata');
      return false;
    }
    durumGoster('');
    if (devam && (!ekranda() || location.hash !== kaynakYolu(deneme))) return false; // "Devam et"ten sonra başka sayfaya geçildi: üstüne açılmaz, kutular durur
    let metin = '';
    if (kalan && kalan.sira.some((x) => acilamayan.includes(x))) {
      durumGoster('Fotoğrafların bir kısmı şu an açılamadı. İşaretlediklerin duruyor; sayfayı yenileyip yeniden dene.', 'hata');
      return false;
    }
    if (acilamayan.length) {
      metin = `${resimler.length > 1 ? `${acilamayan.length} fotoğraf` : 'Fotoğraf'} açılamadı. Bozuk ya da desteklenmeyen türde olabilir; ekran görüntüsünü alıp onu ekle.`;
      if (!sayfalar.length) {
        durumGoster(metin, 'hata');
        return false;
      }
      uyarilar.add(metin);
    }

    const ayrilanlar = sayfalar.filter((s) => s.bolundu);
    const sirada = ayrilanlar.length < sayfalar.length;
    if (sirada && kesmeNotu) uyarilar.add(`${kesmeNotu} Ayrılamayan fotoğrafı birazdan kendin keseceksin.`);
    const secilenler = ayrilanlar.length ? await soruSecimi(ayrilanlar, [...uyarilar], sirada, devam) : [];
    if (!secilenler) return secilenler === null;
    // Geçen sefer açılamayıp şimdi açılan fotoğraf, kutuların sırası bozulmasın diye bu işten sonraya kalır
    const kesilecekler = sayfalar.filter((s) => !s.bolundu && (!kalan || kalan.sira.includes(s.sira)));
    const kesilecek = kesilecekler.map((s) => s.sayfa);
    const kalacak = new Set([...acilamayan, ...(kalan ? sayfalar.filter((s) => !kesilecekler.includes(s)).map((s) => s.sira) : [])]);
    const siraBul = (sayfa) => kesilecekler[kesilecek.indexOf(sayfa)].sira;
    // AI'ın ayırdığı sayfa da varsa kutular saklanmaz: yeniden açılınca AI başka sayfaları ayırabilir, sıra tutmaz
    const sakla = yarimId && !ayrilanlar.length
      ? (durum) => db.kesimKaydet(yarimId, { ...durum, sira: kesilecekler.map((s) => s.sira) }).catch((e) => console.error(e)) : null;
    let kapandi = false; // tarayıcı kesme ekranını sormadan kapattı
    if (kesilecek.length) {
      let kesilenler;
      try {
        kesilenler = await soruKesme(kesilecek, kesmeNotu, secilenler.length, { devam, sakla, kalan, tek });
      } catch (e) {
        console.error(e);
        durumGoster('Fotoğraflar şu an hazırlanamadı. İşaretlediklerin duruyor; sayfayı yenileyip yeniden dene.', 'hata');
        return false;
      }
      if (!kesilenler) return false;
      kapandi = !!kesilenler.bakilmayan;
      kesilenler.bakilmayan?.forEach((s) => kalacak.add(siraBul(s)));
      secilenler.push(...kesilenler);
    }
    if (kesilecek.length) durumGoster(secilenler.length ? 'Sorular ekleniyor…' : metin, secilenler.length ? 'soluk' : 'hata');
    if (!secilenler.length) return !kapandi;
    const baslangic = Date.now();
    const yeniler = [];
    let kesilemeyen = 0;
    let eklenen = 0;
    let kaydedildi = true;
    try {
      for (let i = 0; i < secilenler.length; i++) {
        const { aday, secim } = secilenler[i];
        // Kesilemeyen soru (bellek azsa) kaydedilmez, ötekiler eklenir; fotoğrafı boş kayıt yedeği bozardı
        const foto = aday.foto ?? await kirp(aday.sayfa, aday.kutu, 0).catch((e) => console.error(e));
        if (!foto) {
          kesilemeyen++;
          kalacak.add(siraBul(aday.sayfa));
          continue;
        }
        yeniler.push({
          id: db.yeniId(),
          denemeId: deneme.id,
          ...(deneme.test ? { tur } : {}),
          foto,
          numara: aday.numara || '',
          durum: secim,
          hataTuru: '',
          olusturma: baslangic + i,
        });
      }
      if (!yeniler.length) throw new Error('Fotoğraftan kesilemediler; sayfayı yenileyip yeniden dene.');
      const goster = (l) => (deneme.test ? sorular.unshift(...l.reverse()) : sorular.push(...l));
      if (yarimId) {
        await db.sorulariEkle(yeniler, yarimId, resimler.filter((_, i) => kalacak.has(i)));
        goster([...yeniler]);
      } else {
        // Fotoğraflar saklanamadıysa yer azdır: tek tek yazılır ki sığanlar kalsın
        for (const soru of yeniler) {
          await db.kaydet('sorular', soru);
          goster([soru]);
          eklenen++;
        }
      }
      if (kesilemeyen) metin = `${kesilemeyen} soru fotoğraftan kesilemedi, ${yeniler.length} soru eklendi. ${yarimId ? 'Eksik olanın sayfası duruyor, "Devam et" ile yalnızca onu kes.' : 'Eksik olanın sayfasını yeniden ekle.'} ${metin}`;
      if (kesilecek.length || metin) durumGoster(metin, 'hata');
    } catch (e) {
      console.error(e);
      kaydedildi = false;
      durumGoster(`${eklenen ? `${eklenen} soru eklendi, kalanı kaydedilemedi` : 'Sorular kaydedilemedi'}: ${e.message}`, 'hata');
    }
    // Eklenen sorular hemen konu analizine girsin
    if (ekranda()) {
      ciz();
      if (ayarlar.anahtar && !surenAnaliz) hepsiniAnalizEt();
    } else {
      // Fotoğraf işlenirken sayfa yeniden çizildi (sıralama değişti, başka sayfaya gidip dönüldü):
      // eski ekran çizilmez; aynı deneme açıksa yeni eklenen sorularla yeniden çizilir.
      if (ayarlar.anahtar && !surenAnaliz) hepsiniAnalizEt();
      if (location.hash === kaynakYolu(deneme)) yonlendir();
    }
    return kaydedildi && !kalacak.size;
  }

  // saklama: fotoğrafların kaydedilip kaydedilmediği (söz); yarım kalmış fotoğraflarda verilmez
  function sirayaKoy(dosyalar, tur, id, saklama, tek) {
    islenenYarimlar.add(id);
    siradakiFoto++;
    siraYenile();
    let bitti;
    const onceki = fotoSirasi;
    fotoSirasi = yarimKilitle(id, () => onceki
      .then(async () => {
        siradakiFoto--;
        const sakli = saklama ? await saklama : true;
        bitti = await fotoEkle(dosyalar, tur, sakli ? id : null, !saklama, tek);
        if (sakli && bitti) await db.yarimSil(id);
      }))
      .catch((err) => console.error(err))
      .finally(() => {
        islenenYarimlar.delete(id);
        if (ekranda()) return yarimCiz();
        if (!bitti && location.hash === kaynakYolu(deneme)) yonlendir();
      })
      .catch((err) => console.error(err)); // yoksa sıradaki fotoğraf atlanır
  }

  // Sayfa yenilendiği ya da tarayıcı kapandığı için soruları eklenmemiş fotoğraflar
  async function yarimCiz() {
    const l = (await bekleyenYarimlar()).filter((y) => y.denemeId === deneme.id);
    if (!ekranda()) return;
    const yer = document.getElementById('yarimFoto');
    const n = l.reduce((t, y) => t + y.dosyalar.length, 0);
    yer.hidden = !n;
    yer.innerHTML = n ? `<p>Çektiğin ${n} fotoğrafın soruları eklenmedi. Fotoğraflar duruyor, kaldığın yerden devam edebilirsin.</p>
      <div class="satir"><button type="button" class="buton birincil" data-devam>Devam et</button>
        <button type="button" class="buton" data-yarim-sil>Sil</button></div>` : '';
    yer.querySelector('[data-devam]')?.addEventListener('click', () => {
      yer.hidden = true;
      l.filter((y) => !islenenYarimlar.has(y.id)).forEach((y) => sirayaKoy(y.dosyalar, y.tur, y.id));
    });
    yer.querySelector('[data-yarim-sil]')?.addEventListener('click', async () => {
      if (!confirm(`Soruları eklenmemiş ${n} fotoğraf silinsin mi?`)) return;
      yer.hidden = true;
      for (const y of l) await db.yarimSil(y.id);
      bugunRozeti();
    });
  }

  // Bekleyen soruları sırayla analiz eder. Analiz sürerken eklenen sorular da (bu sayfadan ya da sayfa yeniden
  // açıldıktan sonra eklenmiş olsun) aynı turda analiz edilir; her soru bir turda en fazla bir kez denenir.
  async function hepsiniAnalizEt() {
    if (surenAnaliz) return;
    surenAnaliz = deneme.id;
    ustBilgiyiYaz();
    const denenen = new Set();
    let tamam = 0;
    let hatali = 0;
    try {
      const ayarlar = await ayarlariOku();
      const bekleyenler = async () => (await kaynakSorulari(deneme)).filter((s) => s.foto && !s.konu && !denenen.has(s.id));
      for (let kuyruk = await bekleyenler(); kuyruk.length; kuyruk = await bekleyenler()) {
        for (const kayit of kuyruk) {
          denenen.add(kayit.id);
          // Bu sayfada gösterilen nesne varsa onu kullan (kart güncellensin)
          const soru = sorular.find((s) => s.id === kayit.id) ?? kayit;
          if (!(await db.getir('sorular', soru.id))) continue; // bu arada silindi
          const sira = tamam + hatali + 1;
          analizGoster(`Analiz ediliyor (${sira}/${sira + kuyruk.length - kuyruk.indexOf(kayit) - 1})…`);
          try {
            await soruAnalizi(soru, soru.tur ?? deneme.tur, ayarlar, (bilgi) => analizGoster(bilgi));
            tamam++;
          } catch (e) {
            if (e instanceof AiHatasi && e.durdur) {
              analizGoster(e.message, 'hata');
              if (/Ayarlar/.test(e.message) && ekranda()) {
                analizYazi.insertAdjacentHTML('beforeend', ' <a href="#/ayarlar">Ayarlar\'a git</a>');
              }
              return;
            }
            hatali++;
          }
          kartBilgisiniYenile(soru);
        }
      }
      analizGoster(
        hatali
          ? `${tamam} soru analiz edildi, ${hatali} soru analiz edilemedi. Soruya dokunup ayrıntıya bakabilirsin.`
          : 'Bütün sorular analiz edildi.',
        hatali ? 'hata' : 'basari'
      );
    } finally {
      surenAnaliz = null;
      analizBildir();
      if (ekranda()) ustBilgiyiYaz();
      // Kullanıcı sayfadan çıkıp aynı denemeye döndüyse o ekranı güncel sonuçlarla yeniden çiz
      else if (location.hash === kaynakYolu(deneme)) yonlendir();
    }
  }

  for (const id of ['tekKamera', 'kamera', 'galeri']) {
    document.getElementById(id)?.addEventListener('change', async (e) => {
      const dosyalar = [...e.target.files];
      e.target.value = '';
      if (!dosyalar.length) return;
      const yarimId = db.yeniId();
      // Saklanamazsa (telefonda yer yoksa) ekleme yine sürer, yalnızca yarım kalırsa geri gelmez
      sirayaKoy(dosyalar, deneme.tur, yarimId, db.yarimKaydet({ id: yarimId, denemeId: deneme.id, tur: deneme.tur, dosyalar, olusturma: Date.now() })
        .then(() => true, (err) => { console.error(err); return false; }), id === 'tekKamera');
    });
  }

  analizDugme.addEventListener('click', hepsiniAnalizEt);

  // Fotoğrafsız ekleme: konu elle seçilir, AI gerekmez. Yalnızca denemede; test sorusu Tekrar için
  // eklenir, Tekrar da fotoğraf ister. Eklenince ders ve Yanlış/Boş kalır, sıradaki soru hızlı girilsin.
  function elleFormuKur() {
    const ac = document.getElementById('elleAc');
    const form = document.getElementById('elleForm');
    ac.hidden = false;
    let durum = 'yanlis';
    let hataTuru = '';
    form.innerHTML = `
      <label class="alan">Ders
        <select id="elleDers"><option value="">Ders seç</option>${dersler(deneme.tur).map((x) =>
          `<option>${esc(x.ad)}</option>`).join('')}</select>
      </label>
      <label class="alan">Konu
        <select id="elleKonu"></select>
      </label>
      <div class="mini-segment genis-segment" role="group" aria-label="Yanlış mı, boş mu?">
        ${SECIMLER.filter(([k]) => k !== 'tekrar').map(([k, ad]) => `<button type="button" data-elle-durum="${k}" data-deger="${k}">${ad}</button>`).join('')}
      </div>
      <div class="alan" id="elleNeden">Neden kaçtı? <span class="soluk">(isteğe bağlı)</span></div>
      <div class="cipler" role="group" aria-labelledby="elleNeden">
        ${nedenler().map((h) => `<button type="button" class="cip" data-elle-hata="${h.kod}">${h.ad}</button>`).join('')}
      </div>
      <button type="submit" class="buton birincil genis">Ekle</button>
      <p class="kucuk" id="elleMesaj" role="status"></p>
      <p class="kucuk soluk">Rapora ve Geçmiş'e girer. Tekrar'da çıkmaz; orada soruyu yeniden çözmek için fotoğrafı gerekir.</p>`;
    const ders = document.getElementById('elleDers');
    const konu = document.getElementById('elleKonu');
    const ekle = form.querySelector('[type="submit"]');
    const tazele = () => {
      form.querySelectorAll('[data-elle-durum]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.elleDurum === durum)));
      form.querySelectorAll('[data-elle-hata]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.elleHata === hataTuru)));
      ekle.disabled = !konu.value;
    };
    const konulariYaz = () => {
      const x = dersBul(deneme.tur, ders.value);
      konu.innerHTML = konuSecenekleri(x, '', sonKonular(deneme.tur, x?.ad));
      konu.disabled = !x;
      tazele();
    };
    konulariYaz();
    ac.addEventListener('click', () => {
      form.hidden = !form.hidden;
      ac.setAttribute('aria-expanded', String(!form.hidden));
      ac.textContent = form.hidden ? 'Fotoğrafsız ekle' : 'Kapat';
    });
    ders.addEventListener('change', konulariYaz);
    konu.addEventListener('change', tazele);
    form.addEventListener('click', (e) => {
      const b = e.target.closest('[data-elle-durum], [data-elle-hata]');
      if (!b) return;
      if (b.dataset.elleDurum) durum = b.dataset.elleDurum;
      else hataTuru = hataTuru === b.dataset.elleHata ? '' : b.dataset.elleHata;
      tazele();
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!konu.value || ekle.disabled) return;
      ekle.disabled = true; // çift dokunuşta aynı soru iki kez eklenmesin
      const mesaj = document.getElementById('elleMesaj');
      const soru = {
        id: db.yeniId(), denemeId: deneme.id, numara: '', durum, hataTuru,
        ders: ders.value, konu: konu.value, elle: true, olusturma: Date.now(),
      };
      try {
        await db.kaydet('sorular', soru);
      } catch (err) {
        console.error(err);
        mesaj.className = 'kucuk hata';
        mesaj.textContent = `Eklenemedi: ${err.message}`;
        return tazele();
      }
      sorular.push(soru);
      konuSecildi(deneme.tur, soru.ders, soru.konu);
      konulariYaz();
      hataTuru = '';
      tazele();
      mesaj.className = 'kucuk basari';
      mesaj.textContent = `Eklendi: ${soru.konu} (${soru.durum === 'bos' ? 'Boş' : 'Yanlış'}).`;
      ciz();
    });
  }
  if (!deneme.test) {
    await secilenKonulariOku();
    elleFormuKur();
  }

  document.getElementById('hepsiniGoster').addEventListener('click', () => {
    acikListe = deneme.id;
    kisalt();
    kutu.querySelector(`.soru-kart:nth-child(${ILK_SORULAR + 1}) .soru-bilgi`)?.focus();
  });

  ciz();
  await yarimCiz();
  await konuTekrariCiz(sorular, deneme); // "Bitti"den gelince sayfa bu listeye iner; önce çizilmiş olsun
}

// ---- Tek soru sayfası: büyük fotoğraf, analiz, elle düzeltme ----

async function soruSayfasi(id) {
  const soru = await db.getir('sorular', id);
  const deneme = soru && (soru.denemeId === TEST ? kaynakBul(soru) : await db.getir('denemeler', soru.denemeId));
  if (!soru || !deneme) {
    return bulunamadi('soru');
  }
  const kardesler = await kaynakSorulari(deneme);
  const yol = esc(kaynakYolu(deneme));
  const sira = kardesler.findIndex((s) => s.id === id);
  const onceki = kardesler[sira - 1];
  const sonraki = kardesler[sira + 1];
  const tur = deneme.tur;

  const foto = soru.foto && await hazirFoto(soru.foto);
  await secilenKonulariOku();
  ustCubuk(`Soru ${sira + 1} / ${kardesler.length}`, kaynakYolu(deneme));
  sekmeSec(deneme.test ? 'sorular' : 'soru');
  ana.innerHTML = `
    ${foto ? `<button type="button" class="soru-buyuk" id="buyut" aria-label="Fotoğrafı büyüt">
      <img src="${foto.src}"${foto.boyut} alt="Soru ${sira + 1}">
      ${soru.numara ? `<span class="soru-no">${esc(soru.numara)}. soru</span>` : ''}
      <span class="buyut-etiket" aria-hidden="true">${simge('buyut')} Büyüt</span>
    </button>` : `<p class="soluk kucuk">${bakilacakMi(soru) ? 'Bu sorunun fotoğrafı bu cihazda yok;' : 'Bu soru fotoğrafsız eklendi; rapora girer,'} Tekrar'da çıkmaz.</p>`}
    <div class="mini-segment genis-segment" id="durum">
      <button type="button" data-durum="yanlis" aria-pressed="${soru.durum === 'yanlis'}">Yanlış</button>
      <button type="button" data-durum="bos" aria-pressed="${soru.durum === 'bos'}">Boş</button>
      ${foto || bakilacakMi(soru) ? `<button type="button" data-durum="tekrar" aria-pressed="${bakilacakMi(soru)}">Tekrar bakılacak</button>` : ''}
    </div>

    <section class="kutu">
      <h3 id="nedenBaslik"></h3>
      <div class="cipler" id="hataTuru">
        ${nedenler(soru.hataTuru).map((h) => `
          <button type="button" class="cip" data-hata="${h.kod}" aria-pressed="${soru.hataTuru === h.kod}">${h.ad}</button>`).join('')}
      </div>
      <div id="evdeYer"></div>
      <p class="kucuk soluk tekrar-not" id="tekrarNot" hidden></p>
    </section>

    <section class="kutu">
      <div class="kutu-ust">
        <h3>Konu</h3>
        <span class="kucuk soluk" id="kayitDurum"></span>
      </div>
      <p class="kucuk hata" id="analizHata" ${soru.analizHata ? '' : 'hidden'}>${esc(soru.analizHata)}</p>
      ${deneme.test ? `<label class="alan">Sınav
        <select id="sinav">${Object.entries(SINAVLAR).map(([k, s]) =>
          `<option value="${k}"${k === tur ? ' selected' : ''}>${esc(s.ad)}</option>`).join('')}</select>
      </label>` : ''}
      <label class="alan">Ders
        <select id="ders"></select>
      </label>
      <label class="alan">Ana konu
        <select id="konu"></select>
      </label>
      <p class="kucuk soluk">Sorunun asıl ölçtüğü konu.${deneme.test ? '' : ' Net kaybı bu konuya yazılır.'}</p>
      <div class="alan">İlgili konular <span class="soluk">(isteğe bağlı, en fazla ${ILGILI_SINIRI})</span>
        <div class="ilgili-liste" id="ilgiliListe"></div>
        <select id="ilgiliEkle" aria-label="İlgili konu ekle"></select>
      </div>
      <label class="alan">Alt konu <span class="soluk">(isteğe bağlı)</span>
        <textarea id="altKonu" maxlength="80" rows="1" class="uzayan">${esc(soru.altKonu)}</textarea>
      </label>
      <div class="ipucu" id="ipucu" ${soru.ipucu ? '' : 'hidden'}>
        <strong>AI ipucu</strong> <span class="soluk kucuk">yanlış olabilir</span><p>${esc(soru.ipucu)}</p>
      </div>
      <p class="kucuk soluk" id="analizBilgi"></p>
      <button type="button" class="buton" id="analizEt" ${soru.foto && aiVar ? '' : 'hidden'}></button>
    </section>

    <nav class="soru-gezinti" aria-label="Sorular arasında geçiş">
      <div>
        ${onceki ? `<a class="buton" href="#/soru/${esc(onceki.id)}">${simge('sol')} Önceki</a>` : `<a class="buton" href="${yol}">${simge('sol')} ${deneme.test ? 'Liste' : 'Deneme'}</a>`}
        <span class="soluk kucuk">${sira + 1} / ${kardesler.length}</span>
        ${sonraki ? `<a class="buton birincil" href="#/soru/${esc(sonraki.id)}">Sonraki ${simge('sag')}</a>` : `<a class="buton birincil" href="${yol}/konular">Bitti ✓</a>`}
      </div>
    </nav>
    <div class="satir">
      <button type="button" class="buton tehlike" id="soruSil">Soruyu sil</button>
    </div>
  `;

  const dersSec = document.getElementById('ders');
  const konuSec = document.getElementById('konu');
  const altKonu = document.getElementById('altKonu');
  // Yazı uzayınca kutu da uzar; Enter yeni satır açmaz
  const altKonuBoyu = () => { altKonu.style.height = 'auto'; altKonu.style.height = `${altKonu.scrollHeight + 2}px`; };
  altKonu.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); altKonu.blur(); } });
  altKonu.addEventListener('input', () => {
    if (/\n/.test(altKonu.value)) altKonu.value = altKonu.value.replace(/\s*\n+\s*/g, ' ');
    altKonuBoyu();
  });
  requestAnimationFrame(altKonuBoyu);
  const analizDugme = document.getElementById('analizEt');
  let geciciHata = '';

  function dersSecenekleri(liste, secili, bosYazi) {
    return `<option value="">${bosYazi}</option>` + liste.map((x) =>
      `<option${x === secili ? ' selected' : ''}>${esc(x)}</option>`).join('');
  }

  function konulariDoldur() {
    const ders = dersBul(tur, dersSec.value);
    konuSec.innerHTML = konuSecenekleri(ders, soru.konu, sonKonular(tur, ders?.ad));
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
    ekle.innerHTML = '<option value="">İlgili konu ekle</option>' + dersler(tur).map((d) => `
      <optgroup label="${esc(d.ad)}">${d.konular
        .filter((k) => k !== soru.konu && !liste.includes(k))
        .map((k) => `<option>${esc(k)}</option>`).join('')}</optgroup>`).join('');
  }

  function formuDoldur() {
    dersSec.innerHTML = dersSecenekleri(dersler(tur).map((d) => d.ad), soru.ders, 'Ders seç');
    konulariDoldur();
    ilgilileriDoldur();
    if (document.activeElement !== altKonu) { altKonu.value = soru.altKonu ?? ''; altKonuBoyu(); }
    const ipucu = document.getElementById('ipucu');
    ipucu.hidden = !soru.ipucu;
    ipucu.querySelector('p').textContent = soru.ipucu ?? '';
    const hata = document.getElementById('analizHata');
    hata.textContent = geciciHata || soru.analizHata || '';
    hata.hidden = !hata.textContent;
    document.getElementById('analizBilgi').textContent = !soru.foto || !aiVar ? '' : soru.elle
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
    const konu = dersSec.value ? konuSec.value : '';
    konuSecildi(tur, dersSec.value, konu);
    await soruAlanlariniKaydet(soru, {
      ders: dersSec.value,
      konu,
      ilgiliKonular: ilgiliKonulariDuzelt(tur, soru.ilgiliKonular, konu),
      altKonu: altKonu.value.trim(),
      elle: true,
      analizHata: '',
    });
    if (!altKonu.isConnected) return; // başka sayfaya geçildiyse kayıt yapıldı, ekran tazelenmez
    formuDoldur();
    kaydedildi();
  }

  // Test sorusunun sınavı değişince konu listesi de değişir; yeni listede olmayan konu silinir
  document.getElementById('sinav')?.addEventListener('change', async (e) => {
    const yeni = e.target.value;
    const ders = konununDersi(yeni, soru.konu);
    await soruAlanlariniKaydet(soru, {
      tur: yeni,
      ders: ders?.ad ?? '',
      konu: ders ? soru.konu : '',
      ilgiliKonular: ders ? ilgiliKonulariDuzelt(yeni, soru.ilgiliKonular, soru.konu) : [],
    });
    if (e.target.isConnected) yerindeCiz(() => soruSayfasi(id));
  });

  dersSec.addEventListener('change', () => {
    soru.konu = '';
    konulariDoldur();
    elleKaydet();
  });
  konuSec.addEventListener('change', elleKaydet);
  // Alt konu yazılırken kısa bir beklemeyle kaydedilir; sayfadan çıkılırsa hemen kaydedilir.
  let altKonuZamanlayici = null;
  const altKonuKaydet = () => {
    if (altKonuZamanlayici === null) return;
    clearTimeout(altKonuZamanlayici);
    altKonuZamanlayici = null;
    if (altKonu.value.trim() !== (soru.altKonu ?? '')) elleKaydet();
  };
  altKonu.addEventListener('input', () => {
    clearTimeout(altKonuZamanlayici);
    altKonuZamanlayici = setTimeout(altKonuKaydet, 600);
  });
  altKonu.addEventListener('change', () => { altKonuZamanlayici ??= 0; altKonuKaydet(); });
  document.addEventListener('visibilitychange', altKonuKaydet);
  // Sayfadan çıkınca bu soruya ait dinleyici bırakılır (yoksa her açılan soruda bir tane birikiyordu)
  window.addEventListener('hashchange', () => {
    altKonuKaydet();
    document.removeEventListener('visibilitychange', altKonuKaydet);
  }, { once: true });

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

  // Bu soru Tekrar listesinde mi, ne zaman gelecek?
  async function tekrarNotuYaz() {
    document.getElementById('nedenBaslik').textContent = bakilacakMi(soru) ? 'Yeniden bakacaksın' : 'Neden kaçtı?';
    document.getElementById('hataTuru').hidden = bakilacakMi(soru);
    document.getElementById('evdeYer').innerHTML = evdeSorulurMu(soru) ? evdeHtml(soru) : '';
    const not = document.getElementById('tekrarNot');
    const d = tekrarDurumu(soru, await tekrarKonulari());
    not.hidden = !d;
    if (!d) return;
    not.textContent = d.asama === 'ogrenildi'
      ? 'Tekrar listesinde öğrenildi olarak işaretli.'
      : d.asama === 'konu'
        ? 'Bu soru Tekrar listesinde; konu tekrarını bitirince konusu gizli olarak sorulacak.'
      : d.asama === 'bugun'
        ? 'Bu soru Tekrar listesinde; bugün konusu gizli olarak yeniden çözebilirsin.'
        : `Bu soru Tekrar listesine girdi; ${kisaTarih(calismaGunu(d.sonraki))} günü konusu gizli olarak karşına çıkacak.`;
  }
  tekrarNotuYaz();

  let eskiNeden = {};
  document.getElementById('durum').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-durum]');
    if (!b) return;
    // Tekrar bakılacak sorunun nedeni olmaz; yanlışlıkla dokunan geri dönünce eski nedeni yerine gelir
    const yeni = b.dataset.durum;
    if (yeni === 'tekrar' && !bakilacakMi(soru)) eskiNeden = { hataTuru: soru.hataTuru, evdeCozdu: soru.evdeCozdu, ...(soru.tekrar?.ogrenildi && { tekrar: soru.tekrar }) };
    await soruAlanlariniKaydet(soru, { durum: yeni, ...(yeni === 'tekrar' ? { hataTuru: '', evdeCozdu: undefined, ...(soru.tekrar?.ogrenildi && { tekrar: undefined }) } : bakilacakMi(soru) ? eskiNeden : {}) });
    if (!b.isConnected) return;
    tekrarNotuYaz();
    document.querySelectorAll('#durum [data-durum]').forEach((x) =>
      x.setAttribute('aria-pressed', String(x === b)));
    kaydedildi();
  });

  document.getElementById('evdeYer').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-evde]');
    if (!b) return;
    await evdeKaydet(soru, b);
    if (!b.isConnected) return;
    tekrarNotuYaz();
    kaydedildi();
  });

  document.getElementById('hataTuru').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-hata]');
    if (!b) return;
    // Seçiliye tekrar dokununca seçim kalkar.
    await soruAlanlariniKaydet(soru, { hataTuru: soru.hataTuru === b.dataset.hata ? '' : b.dataset.hata });
    tekrarNotuYaz();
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
    // Cevap gelene kadar başka soruya geçildiyse sonuç o sorunun ekranına yazılmasın (kayıt yine yapıldı)
    if (!analizDugme.isConnected) return;
    analizDugme.disabled = false;
    formuDoldur();
  });

  document.getElementById('buyut')?.addEventListener('click', (e) =>
    fotoBuyut(e.currentTarget.querySelector('img').src));

  document.getElementById('soruSil').addEventListener('click', async () => {
    if (!confirm('Bu soru silinsin mi?')) return;
    await db.soruSil(soru.id);
    location.replace(sonraki ? `#/soru/${sonraki.id}` : onceki ? `#/soru/${onceki.id}` : kaynakYolu(deneme));
  });

  formuDoldur();
}

// Süre yetmeyen soru sonradan çözüldüyse Tekrar'da sorulmaz (tekrar.js evdeCozdu). Tekrar'da cevaplanmış soruda sorulmaz
const evdeSorulurMu = (s) => sureMi(s) && !!s.foto && !s.tekrar;
const evdeHtml = (s) => `<div class="evde"><span>Sonradan çözebildin mi?</span>${[[false, 'Çözemedim'], [true, 'Çözdüm']].map(([deger, ad]) =>
  `<button type="button" class="cip" data-evde="${deger}" aria-pressed="${s.evdeCozdu === deger}">${ad}</button>`).join('')}</div>`;
// Seçiliye yeniden dokununca cevap kalkar
const evdeKaydet = (s, dugme) => {
  const deger = dugme.dataset.evde === 'true';
  return soruAlanlariniKaydet(s, { evdeCozdu: s.evdeCozdu === deger ? null : deger });
};

// ---- Kaydırmalı neden seçimi ----
// Nedeni seçilmemiş sorular Reels gibi tam ekran, alt alta (iki temada da siyah); seçince sıradakine kayar. Konu eksiğinde (konusu işaretliyse Yapamadım'da da) önce iş ekleme düğmesi çıkar.
// AI'sız kullanımda konu da burada elle seçilir.

const nedenAciklamasi = `<p class="kucuk soluk"><b>Konu eksiği:</b> konuyu bilmiyordum.<br><b>Yapamadım:</b> konuyu biliyordum, soruyu çözemedim.</p>`;

async function nedenlerSayfasi(id) {
  const kaynak = id === TEST ? testKaynagi('') : await db.getir('denemeler', id);
  if (!kaynak) return bulunamadi();
  const hepsi = await kaynakSorulari(kaynak);
  const sorular = hepsi.filter(nedenBekler);
  const donus = esc(`${kaynakYolu(kaynak)}/konular`);
  await secilenKonulariOku();
  document.body.classList.add('kaydir-sayfasi');
  ustCubuk('Neden kaçtı?', kaynakYolu(kaynak));
  ana.innerHTML = `<div class="kaydir-cubuk" id="kaydirCubuk" aria-hidden="true">${'<i></i>'.repeat(sorular.length)}</div>
  <div class="kaydir" id="kaydir">
    ${sorular.map((s, i) => `
      <section class="kaydir-soru${s.durum === 'bos' ? '' : ' yanlis'}" data-id="${esc(s.id)}" aria-label="Soru ${i + 1} / ${sorular.length}">
        ${s.foto ? `<button type="button" class="kaydir-foto" aria-label="Fotoğrafı büyüt"><img src="${fotoUrl(s.foto)}" alt="Soru ${i + 1}" loading="lazy"></button>`
          : '<p class="kaydir-foto fotosuz">Fotoğrafsız</p>'}
        <span class="kaydir-patla" aria-hidden="true"></span>
        <div class="kaydir-nedenler" role="group" aria-label="Neden kaçtı?">${nedenler().map((h) =>
          `<button type="button" data-neden="${h.kod}" aria-pressed="false"><span>${simge(h.kod)}</span>${h.ad}</button>`).join('')}</div>
        <p class="kaydir-ust kucuk"><b>${s.durum === 'bos' ? 'Boş' : 'Yanlış'}</b>${s.numara ? `${esc(s.numara)}. soru` : ''}<span>${i + 1} / ${sorular.length}</span></p>
        ${aiVar ? '<p class="kaydir-konu kucuk"></p>'
          : '<div class="kaydir-secim"><select data-ders aria-label="Ders"></select><select data-konu aria-label="Konu"></select></div>'}
        <div class="kaydir-tekrar" role="status">${i ? '' : nedenAciklamasi}</div>
      </section>`).join('')}
    <section class="kaydir-soru kaydir-son">
      <span class="kaydir-onay" aria-hidden="true">${simge('onay')}</span>
      <h2>${sorular.length ? 'Hepsi bu kadar' : 'Nedeni seçilmemiş soru yok'}</h2>
      <p id="kaydirOzet"></p>
      <div id="kaydirKonular"></div>
      <a class="buton birincil" href="${donus}">${kaynak.test ? 'Test sorularına dön' : 'Denemeye dön'}</a>
    </section></div>`;
  const kap = document.getElementById('kaydir');

  const kay = (bolum) => {
    const yumusak = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    bolum.nextElementSibling?.scrollIntoView({ behavior: yumusak ? 'smooth' : 'auto' });
  };
  // Seçim biraz görünsün, sonra kaysın. Bu arada kullanıcı kendisi kaydırdıysa ya da vazgeçtiyse kaymaz
  const birazdanKay = (bolum, soru, kod) => setTimeout(() => {
    if (!bolum.isConnected || soru.hataTuru !== kod) return;
    if (Math.abs(bolum.getBoundingClientRect().top - kap.getBoundingClientRect().top) < 40) kay(bolum);
  }, 450);

  const konuYaz = (bolum, s) => {
    bolum.querySelector('.kaydir-konu').innerHTML = s.konu ? `${esc(s.ders)}: <b>${esc(s.konu)}</b>`
      : surenAnaliz === kaynak.id && !s.analizHata ? '<span class="soluk">Konusu bulunuyor…</span>'
      : `<a href="#/soru/${esc(s.id)}">Konusunu seç</a>`;
  };

  // Süre seçilince: sonradan çözebildin mi. Konu eksiği ya da Yapamadım seçilince: nedene ve konunun durumuna göre iş ekleme düğmesi (tekrar.js onerilecekIs) ya da konunun zaten eklendiği. Beklenecek bir şey yoksa false döner
  async function tekrarYaz(bolum, s) {
    const yer = bolum.querySelector('.kaydir-tekrar');
    if (!s.hataTuru) { yer.innerHTML = s === sorular[0] ? nedenAciklamasi : ''; return false; }
    if (evdeSorulurMu(s)) {
      yer.innerHTML = evdeHtml(s);
      return s.evdeCozdu == null;
    }
    const konuBekle = !aiVar && !s.konu;
    if (!konuBekle && s.hataTuru !== 'bilgi' && !(s.hataTuru === 'anlamadim' && s.konu)) { yer.innerHTML = ''; return false; }
    if (!s.konu) {
      yer.innerHTML = `<p class="kucuk soluk">${konuBekle ? 'Konusunu da seçersen raporda çıkar. Seçmeyeceksen kaydırıp geç.'
        : 'Konusu belli olunca tekrarını buradan ya da deneme sayfasından ekleyebilirsin.'}</p>`;
      return true;
    }
    const [neden, a, sinav] = [s.hataTuru, konuAnahtari(s), s.tur ?? kaynak.tur];
    const [d, kayitlar, isler, biten] = [await konulariOku(sinav), await programKayitlari(), await db.kendiTekrarlari(), (await db.ayarGetir('gorevler')) ?? {}];
    if (s.hataTuru !== neden) return false;
    const is = onerilecekIs(neden, konuDurumu(kayitlar.find((k) => k.id === CEVAP), `${sinav}|${s.ders}`, s.konu));
    if (!is) { yer.innerHTML = ''; return false; }
    if (d.kendi.get(a)?.acik || d.koc?.get(s.konu)?.acik || isler.some((x) => konuAnahtari(x) === a && (!x.sinav || x.sinav === sinav) && !biten[x.id] && (is === 'soru' || x.tur !== 'calis'))) {
      yer.innerHTML = '<p class="kucuk soluk">Bu konu işlerinde var.</p>';
      return false;
    }
    yer.innerHTML = `<button type="button" class="buton birincil genis" data-tekrar="${is}" aria-label="${KONU_ISLERI[is].dugme}: ${esc(s.konu)}">${KONU_ISLERI[is].dugme}</button>
      <p class="kucuk soluk">Eklemeyeceksen kaydırıp geç.</p>`;
    return true;
  }

  // Neden (AI'sızken konu da) seçildiyse ve sorulacak bir şey kalmadıysa sıradakine kayar
  async function devam(bolum, soru) {
    const kod = soru.hataTuru;
    if (!(await tekrarYaz(bolum, soru)) && kod) birazdanKay(bolum, soru, kod);
  }

  // Son ekranda uygulamanın asıl cevabı: bu denemede en çok net götüren konular (önceden işaretlenen sorular da sayılır)
  function konularYaz() {
    const { enCok } = denemeRaporu(kaynak.test ? [] : hepsi);
    document.getElementById('kaydirKonular').innerHTML = enCok.length ? `<h3>${enCokBaslik(enCok)}</h3>${enCokListesi(enCok)}` : '';
  }

  function ozetYaz() {
    document.getElementById('kaydirOzet').innerHTML = nedenler()
      .map((h) => [h, sorular.filter((s) => s.hataTuru === h.kod).length])
      .filter(([, n]) => n).map(([h, n]) => `${h.ad} <b>${n}</b>`).join(', ');
    [...document.getElementById('kaydirCubuk').children].forEach((c, i) => c.classList.toggle('dolu', !!sorular[i].hataTuru));
  }

  // AI'sız: ders ve konu listeleri. Seçilen ders, dersi seçilmemiş sonraki sorulara da gelir
  const dersYaz = (bolum, s, ders) => {
    const tur = s.tur ?? kaynak.tur;
    const liste = dersler(tur);
    const secili = dersBul(tur, ders) ?? (liste.length === 1 ? liste[0] : null);
    const secenek = (ad, x) => `<option${ad === x ? ' selected' : ''}>${esc(ad)}</option>`;
    bolum.querySelector('[data-ders]').innerHTML = '<option value="">Ders seç</option>' + liste.map((d) => secenek(d.ad, secili?.ad)).join('');
    const konu = bolum.querySelector('[data-konu]');
    konu.innerHTML = konuSecenekleri(secili, s.konu, sonKonular(tur, secili?.ad));
    konu.disabled = !secili;
  };
  sorular.forEach((s, i) => (aiVar ? konuYaz(kap.children[i], s) : dersYaz(kap.children[i], s, s.ders)));
  konularYaz();
  kap.addEventListener('change', async (e) => {
    const bolum = e.target.closest('.kaydir-soru');
    const i = sorular.findIndex((s) => s.id === bolum?.dataset.id);
    if (i < 0) return;
    const soru = sorular[i];
    const ders = bolum.querySelector('[data-ders]').value;
    const dersDegisti = e.target.matches('[data-ders]');
    const konu = dersDegisti ? '' : e.target.value;
    const kayit = soruAlanlariniKaydet(soru, {
      ders, konu, ilgiliKonular: ilgiliKonulariDuzelt(soru.tur ?? kaynak.tur, soru.ilgiliKonular, konu), elle: true, analizHata: '',
    });
    konuSecildi(soru.tur ?? kaynak.tur, ders, konu);
    // Sıradaki sorunun konu listesinde bu konu da üstte görünsün; seçili bir şeyi değiştirmez
    if (konu) sorular.forEach((s, j) => { if (j > i && !s.konu && kap.children[j].querySelector('[data-ders]').value === ders) dersYaz(kap.children[j], s, ders); });
    if (dersDegisti) {
      dersYaz(bolum, soru, ders);
      sorular.forEach((s, j) => { if (j > i && !s.ders) dersYaz(kap.children[j], s, ders); });
    }
    await kayit;
    if (!bolum.isConnected) return;
    konularYaz();
    await devam(bolum, soru);
  });
  let sonNeden = {};
  kap.addEventListener('click', async (e) => {
    const bolum = e.target.closest('.kaydir-soru');
    const soru = sorular.find((s) => s.id === bolum?.dataset.id);
    if (!soru) return;
    // detail 0: klavye ya da ekran okuyucu düğmenin kendisine basar
    if (e.target.closest('.kaydir-foto img') || (e.target.matches('.kaydir-foto') && e.detail === 0)) return fotoBuyut(bolum.querySelector('img').src);
    const tekrar = e.target.closest('[data-tekrar]');
    if (tekrar) {
      tekrar.disabled = true; // çift dokunuşta iki iş eklenmesin
      await db.konuTekrariEkle(tekrar.dataset.tekrar, { ...soru, sinav: soru.tur ?? kaynak.tur });
      await tekrarYaz(bolum, soru);
      bugunRozeti();
      return birazdanKay(bolum, soru, soru.hataTuru);
    }
    const evde = e.target.closest('[data-evde]');
    if (evde) {
      // Çift dokunuşta cevap silinmesin; kaldırmak soru sayfasında
      if (String(soru.evdeCozdu) !== evde.dataset.evde) await evdeKaydet(soru, evde);
      if (!bolum.isConnected) return;
      bugunRozeti();
      return devam(bolum, soru);
    }
    const dugme = e.target.closest('[data-neden]');
    if (!dugme) return;
    // Çift dokunuş seçileni geri almasın
    const ayni = sonNeden.dugme === dugme && e.timeStamp - sonNeden.an < 450;
    sonNeden = { dugme, an: e.timeStamp };
    if (ayni) return;
    const kod = soru.hataTuru === dugme.dataset.neden ? '' : dugme.dataset.neden;
    await soruAlanlariniKaydet(soru, { hataTuru: kod });
    if (!bolum.isConnected) return;
    bolum.querySelectorAll('[data-neden]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.neden === kod)));
    bolum.querySelector('.kaydir-patla').innerHTML = kod ? simge(kod) : '';
    ozetYaz();
    bugunRozeti();
    await devam(bolum, soru);
  });

  // Analiz arka planda sürüyorsa konular geldikçe yazılır
  const analizGeldi = async (e) => {
    if (!aiVar) return;
    if (!e.detail) return sorular.forEach((s, i) => konuYaz(kap.children[i], s));
    const i = sorular.findIndex((s) => s.id === e.detail);
    if (i < 0 || !kap.isConnected) return;
    const g = await db.getir('sorular', e.detail);
    if (!g || !kap.isConnected) return;
    Object.assign(sorular[i], { ders: g.ders, konu: g.konu, analizHata: g.analizHata });
    konuYaz(kap.children[i], sorular[i]);
    konularYaz();
    if (sorular[i].hataTuru === 'bilgi') tekrarYaz(kap.children[i], sorular[i]);
  };
  window.addEventListener('soruAnalizi', analizGeldi);
  window.addEventListener('hashchange', () => window.removeEventListener('soruAnalizi', analizGeldi), { once: true });
}

// Tam ekran fotoğraf: iki parmakla ya da tekerlekle yakınlaştırma, çift dokunuşla büyütme/küçültme,
// büyükken parmakla kaydırma. Fotoğraf hep alanın içinde kalır.
const EN_BUYUK = 5;
const CIFT_BUYUK = 2.5;

function fotoBuyut(src) {
  const pencere = document.createElement('dialog');
  pencere.className = 'buyuk-foto';
  pencere.innerHTML = `
    <div class="foto-alan"><img src="${src}" alt="Soru fotoğrafı" draggable="false"></div>
    <p class="kucuk foto-ipucu">İki parmakla ya da çift dokunarak yakınlaştır</p>
    <button type="button" class="buton">Kapat</button>`;
  const alan = pencere.querySelector('.foto-alan');
  const img = pencere.querySelector('img');
  let s = 1; let tx = 0; let ty = 0;
  // Fotoğrafın dönüşümsüz sol üst köşesi (ekran koordinatı); dönüşümden etkilenmez
  const taban = () => {
    const a = alan.getBoundingClientRect();
    return { x: a.left + img.offsetLeft, y: a.top + img.offsetTop };
  };

  function uygula() {
    // Fotoğraf alandan küçükse ortalanır, büyükse kenarları alanın dışına taşamaz (boşluk kalmaz)
    const a = alan.getBoundingClientRect();
    const { x: bx, y: by } = taban();
    const sinirla = (t, bas, boy, alanBas, alanBoy) => (boy <= alanBoy
      ? alanBas + (alanBoy - boy) / 2 - bas
      : Math.min(alanBas - bas, Math.max(alanBas + alanBoy - boy - bas, t)));
    if (s <= 1) { s = 1; tx = 0; ty = 0; } else {
      tx = sinirla(tx, bx, img.offsetWidth * s, a.left, a.width);
      ty = sinirla(ty, by, img.offsetHeight * s, a.top, a.height);
    }
    img.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
  }

  // P noktası (ekran koordinatı) yerinde kalacak biçimde ölçeği değiştirir
  function yakinlastir(yeni, px, py) {
    yeni = Math.min(EN_BUYUK, Math.max(1, yeni));
    const { x: bx, y: by } = taban();
    const k = yeni / s;
    tx = px - bx - k * (px - bx - tx);
    ty = py - by - k * (py - by - ty);
    s = yeni;
    uygula();
  }

  const noktalar = new Map();
  const ortaVeUzaklik = () => {
    const [p, q] = [...noktalar.values()];
    return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, d: Math.hypot(p.x - q.x, p.y - q.y) || 1 };
  };
  let sonDokunus = null; // çift dokunuşu yakalamak için: { zaman, x, y }
  let basla = null;      // dokunuş kaydırmaya dönüştü mü

  alan.addEventListener('pointerdown', (e) => {
    try { alan.setPointerCapture(e.pointerId); } catch { /* yakalanamasa da olur */ }
    noktalar.set(e.pointerId, { x: e.clientX, y: e.clientY });
    basla = noktalar.size === 1 ? { x: e.clientX, y: e.clientY, kaydi: false } : null;
  });
  alan.addEventListener('pointermove', (e) => {
    const eski = noktalar.get(e.pointerId);
    if (!eski) return;
    if (noktalar.size === 2) {
      const once = ortaVeUzaklik();
      noktalar.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const sonra = ortaVeUzaklik();
      tx += sonra.x - once.x;
      ty += sonra.y - once.y;
      yakinlastir(s * sonra.d / once.d, sonra.x, sonra.y);
      return;
    }
    noktalar.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (basla && Math.hypot(e.clientX - basla.x, e.clientY - basla.y) > 8) basla.kaydi = true;
    if (s > 1) {
      tx += e.clientX - eski.x;
      ty += e.clientY - eski.y;
      uygula();
    }
  });
  const birak = (e) => {
    if (!noktalar.delete(e.pointerId)) return;
    if (e.type !== 'pointerup' || noktalar.size || !basla || basla.kaydi) return;
    const simdi = Date.now();
    if (sonDokunus && simdi - sonDokunus.zaman < 350 && Math.hypot(e.clientX - sonDokunus.x, e.clientY - sonDokunus.y) < 30) {
      sonDokunus = null;
      yakinlastir(s > 1 ? 1 : CIFT_BUYUK, e.clientX, e.clientY);
    } else {
      sonDokunus = { zaman: simdi, x: e.clientX, y: e.clientY };
    }
  };
  alan.addEventListener('pointerup', birak);
  alan.addEventListener('pointercancel', birak);
  alan.addEventListener('wheel', (e) => {
    e.preventDefault();
    yakinlastir(s * Math.exp(-e.deltaY / 300), e.clientX, e.clientY);
  }, { passive: false });

  pencere.addEventListener('click', (e) => {
    if (e.target === pencere || e.target.closest('button')) pencere.close();
  });
  pencere.addEventListener('close', () => pencere.remove());
  document.body.append(pencere);
  pencere.showModal();
}

// ---- Deneme raporu ----

function kayipYaz(n) {
  return `${sayiYaz(n)} net kayıp`;
}

const ilkDersYazi = (ilk) => `en çok ${ilk.yanlis ? 'yanlışın' : 'boşun'} olan ders: <b>${esc(ilk.ad)}</b>, ${yanlisBosYaz(ilk)}`;
function yanlisBosYaz(g) {
  return [g.yanlis && `${g.yanlis} yanlış`, g.bos && `${g.bos} boş`].filter(Boolean).join(' ');
}

const enCokBaslik = (enCok) => `En çok net götüren ${enCok.length === 3 ? '3 ' : ''}konu`;
const enCokListesi = (enCok) => `<ol class="ilk-uc">
      ${enCok.map((g) => `
        <li>
          <span class="ilk-uc-ad"><strong>${esc(g.konu)}</strong>
            <span class="soluk kucuk">${esc(g.ders)}, ${yanlisBosYaz(g)}</span></span>
          <span class="kayip">${kayipYaz(g.kayip)}</span>
        </li>`).join('')}
    </ol>`;

// Deneme sayfasındaki kısa özet: en çok net götüren 3 konu
function raporOzetiCiz(deneme, sorular) {
  const yer = document.getElementById('raporOzet');
  if (!yer) return;
  const r = denemeRaporu(sorular);
  const konusuz = r.konusuz.sorular[0];
  const konuSec = konusuz && !aiVar ? `<p class="kucuk">${r.konusuz.soru} sorunun konusu seçilmedi.
    <a href="#/soru/${esc(konusuz.id)}">Konusunu seç</a></p>` : '';
  if (!r.konular.length) {
    yer.innerHTML = konuSec ? `<h3>En çok net götüren konular</h3>
      <p class="soluk kucuk">Sorularının konusunu seçince burada görünecek.</p>${konuSec}` : `
      <h3>En çok net götüren konular</h3>
      <p class="soluk kucuk">Aşağıdan yapamadığın soruları ekleyince, konusu belli olanlar burada görünecek.</p>`;
    return;
  }
  yer.innerHTML = `
    <h3>${enCokBaslik(r.enCok)}</h3>
    ${enCokListesi(r.enCok)}
    ${konuSec}
    <a class="kisayol" href="#/rapor/${esc(deneme.id)}">Raporun tamamı ve tekrar önerileri</a>`;
}

// Yatay çubuklar: tek ölçü, tek renk; değer her satırda yazılı.
const cubukSatiri = (etiket, deger, enBuyuk, yazi) => `<div class="cubuk-satir">
      <div class="cubuk-ust"><span>${etiket}</span><span class="cubuk-deger">${yazi}</span></div>
      <div class="cubuk"><i style="width:${enBuyuk ? Math.max(2, (deger / enBuyuk) * 100) : 0}%"></i></div>
    </div>`;
function cubuklar(satirlar) {
  const enBuyuk = Math.max(...satirlar.map((s) => s.deger));
  return `<div class="cubuklar">${satirlar.map((s) => cubukSatiri(s.etiket, s.deger, enBuyuk, s.degerYazi)).join('')}</div>`;
}

// Bir konunun kartı (deneme raporu ve geçmiş ortak kullanır)
const MINI_FOTO_SINIRI = 4; // bir satır; fazlası "+6"ya dokununca açılır
function konuKarti(g, i, { altSatir, ekSatir = '', soruAdi = () => 'Soru' }) {
  const hataSayilari = {};
  g.sorular.forEach((s) => s.hataTuru && (hataSayilari[s.hataTuru] = (hataSayilari[s.hataTuru] ?? 0) + 1));
  const nedenler = HATA_TURLERI.filter((h) => hataSayilari[h.kod])
    .map((h) => `${h.ad} (${hataSayilari[h.kod]})`).join(', ');
  // En yeni sorular önce
  const fotolar = g.sorular.filter((s) => s.foto).reverse();
  const fazla = fotolar.length > MINI_FOTO_SINIRI ? fotolar.length - MINI_FOTO_SINIRI + 1 : 0;
  return `
    <details class="rapor-kart"${i ? '' : ' open'}>
      <summary>
        <span class="ilk-uc-ad"><strong>${esc(g.konu)}</strong><span class="soluk">${altSatir}</span></span>
        <span class="kayip">${kayipYaz(g.kayip)}</span>${simge('asagi')}${ekSatir}
      </summary>
      ${g.altKonular.length ? `<p class="kucuk"><b>Alt konular:</b> ${g.altKonular.map(esc).join(', ')}</p>` : ''}
      ${Object.keys(g.ilgililer).length ? `<p class="kucuk"><b>İlgili konular:</b> ${Object.entries(g.ilgililer)
        .sort((x, y) => y[1] - x[1]).map(([k, n]) => `${esc(k)}${n > 1 ? ` (${n})` : ''}`).join(', ')}</p>` : ''}
      ${nedenler ? `<p>Neden kaçtı: ${nedenler}</p>` : ''}
      <p>${esc(tekrarOnerisi(g))}</p>
      ${g.ipuclari.length ? `
        <details class="kucuk"><summary>AI ipuçları (${g.ipuclari.length}) <span class="soluk">yanlış olabilir</span></summary>
          <ul>${g.ipuclari.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        </details>` : ''}
      <div class="mini-sorular${fazla ? ' kisa' : ''}">
        ${fotolar.map((s) => `
          <a href="#/soru/${esc(s.id)}" aria-label="${soruAdi(s)}">
            <img src="${fotoUrl(s.foto)}" alt="${soruAdi(s)}" loading="lazy">
          </a>`).join('')}
        ${fazla ? `<button type="button" class="mini-fazla" aria-label="${fazla} soru daha göster">+${fazla}</button>` : ''}
      </div>
    </details>`;
}

document.addEventListener('click', (e) => {
  const fazla = e.target.closest('.mini-fazla');
  if (!fazla) return;
  fazla.parentElement.classList.remove('kisa');
  fazla.parentElement.children[MINI_FOTO_SINIRI - 1].focus();
  fazla.remove();
});

async function raporSayfasi(id) {
  const deneme = await db.getir('denemeler', id);
  if (!deneme) return bulunamadi();
  const sorular = await db.denemeninSorulari(id);

  ustCubuk('Deneme raporu', `#/deneme/${deneme.id}`);
  const ust = `
    <p class="soluk deneme-ust">${esc(sinavAdi(deneme.tur))}, ${gunYaz(deneme.tarih)}</p>
    ${deneme.ad ? `<h2 class="deneme-ad">${esc(deneme.ad)}</h2>` : ''}`;

  if (sorular.every(bakilacakMi)) {
    ana.innerHTML = ust + `<p class="kutu bos">Bu denemeye henüz yapamadığın soru eklenmedi.</p>` + nedenBolumu(nedenDokumu([deneme], sorular));
    return;
  }
  ana.innerHTML = ust + raporIcerigi(deneme, sorular);
}

// Denemede yazılandan çok soru eklendiyse uyarı (deneme sayfası ve rapor); fazlalık yoksa boş
function fazlaYazisi(deneme, sorular) {
  const l = fazlaSorular(deneme, sorular);
  if (!l.length) return '';
  const sayi = (x, hangi) => [x.yanlis > x.y && `${x[hangi[0]]} yanlış`, x.bos > x.b && `${x[hangi[1]]} boş`].filter(Boolean).join(' ve ');
  return `${l.map((x) => `${x.ad ? `${x.ad} bölümüne` : 'Bu denemeye'} ${sayi(x, ['y', 'b'])} yazmıştın, ${sayi(x, ['yanlis', 'bos'])} soru ekli.`).join(' ')
  } Rapor fazla kayıp gösterir: sorunun dersini ve Yanlış / Boş seçimini ya da denemede yazdığın sayıları kontrol et.`;
}

// Deneme raporunun gövdesi; ilk açılıştaki örnek de bunu kullanır
function raporIcerigi(deneme, sorular) {
  const r = denemeRaporu(sorular);
  const nedenler = nedenDokumu([deneme], sorular);
  const sirasi = new Map(sorular.map((s, i) => [s.id, i + 1]));
  const fazla = fazlaYazisi(deneme, sorular);
  const { eklenen, beklenen } = eklemeDurumu(deneme, sorular);
  const enCokKartlari = r.enCok.map((g, i) => konuKarti(g, i, {
    altSatir: `${esc(g.ders)}, ${yanlisBosYaz(g)}`,
    soruAdi: (s) => `Soru ${sirasi.get(s.id)}`,
  })).join('');

  return `
    <p>Eklenen <b>${r.toplam.soru} soru</b> toplam <b>${sayiYaz(r.toplam.kayip)} net</b> götürdü.</p>
    ${fazla ? `<p class="uyari kucuk">${esc(fazla)}</p>` : ''}
    ${eklenen < beklenen ? `<p class="soluk kucuk">Yapamadığın ${beklenen} sorudan ${eklenen} tanesi eklendi. Konular yalnızca eklenen sorulara göre sıralandı.</p>` : ''}
    ${r.konusuz.soru ? `
      <p class="uyari kucuk">${r.konusuz.soru} sorunun konusu belli değil (${kayipYaz(r.konusuz.kayip)}), konu sıralamasına girmedi.
        <a href="#/deneme/${esc(deneme.id)}">${aiVar ? 'Analiz et' : 'Konularını seç'}</a></p>` : ''}

    ${r.enCok.length ? `<h3 class="baslik">En çok net götüren ${r.enCok.length === 3 ? '3 ' : ''}konu</h3><div class="kutu">${enCokKartlari}</div>` : ''}

    ${r.konular.length > 3 ? `
      <h3 class="baslik">Konulara göre net kaybı</h3>
      <div class="kutu">${cubuklar(r.konular.map((g) => ({
        etiket: `${esc(g.konu)} <span class="soluk kucuk">${esc(g.ders)}</span>`,
        deger: g.kayip,
        degerYazi: `${g.soru} soru, ${kayipYaz(g.kayip)}`,
      })))}</div>` : ''}

    ${nedenBolumu(nedenler)}
  `;
}

// Nedenlere göre net kaybı (deneme raporu ve Geçmiş). satirlar: nedenDokumu() sonucu
function nedenBolumu(satirlar) {
  if (!satirlar.length) return '';
  return `
    <h3 class="baslik">Neden kaçtı?</h3>
    <div class="kutu">${cubuklar(satirlar.map((h) => ({
      etiket: h.ad ? esc(h.ad) : '<span class="soluk">Nedeni seçilmemiş</span>',
      deger: h.kayip,
      degerYazi: `${h.soru} soru, ${kayipYaz(h.kayip)}`,
    })))}
    ${satirlar.some((h) => ['dikkat', 'sureCozdu', 'sureBekliyor'].includes(h.kod))
      ? '<p class="soluk kucuk">Dikkat ve süre kaybı, yazdığın sayılardan yaklaşık hesaplanır.</p>' : ''}</div>`;
}

// ---- Geçmiş: bütün denemelerde konulara göre kayıp ve tekrar eden hatalar ----

const DONEM_SINIRI = 5; // "Son 5 deneme" filtresi
async function gecmisSayfasi(turParam, donemParam) {
  const denemeler = await db.hepsi('denemeler');
  ustCubuk('Geçmiş');
  const ust = '';
  // Sorular eskiden yeniye: konu kartında "en yeni önce" sıralaması doğru çıksın
  const tumSorular = (await db.hepsi('sorular')).sort((a, b) => (a.olusturma ?? 0) - (b.olusturma ?? 0));
  if (!denemeler.length) {
    ana.innerHTML = ust + `<section class="kutu bos-durum"><h2>Henüz deneme yok</h2>
      <p class="soluk">Denemelerini girdikçe net grafiğin, derslerinin gidişi ve tekrar eden hataların burada çıkar.</p>
      <a class="buton birincil genis" href="#/yeni">Yeni deneme</a></section>` + await gunlukBolumu() + testBolumu(tumSorular);
    return;
  }
  const enYeni = [...denemeler].sort((a, b) => b.tarih.localeCompare(a.tarih) || b.olusturma - a.olusturma)[0];
  const tur = SINAVLAR[turParam] ? turParam : enYeni.tur;
  const sayilar = {};
  denemeler.forEach((d) => (sayilar[d.tur] = (sayilar[d.tur] ?? 0) + 1));
  const sonN = donemParam === `son${DONEM_SINIRI}` ? DONEM_SINIRI : null;
  const r = gecmisRaporu(denemeler, tumSorular, tur, sonN);
  const gunluk = tur === 'TYT' ? await gunlukBolumu() : '';

  // Yalnızca denemesi ya da test sorusu olan türler (ve TYT); tek tür varsa seçecek bir şey yok
  const turler = Object.keys(SINAVLAR).filter((k) => k === 'TYT' || k === tur || sayilar[k] || tumSorular.some((s) => s.denemeId === TEST && s.tur === k));
  const sekmeler = turler.length < 2 ? '' : `
    <nav class="segment" aria-label="Sınav türü">
      ${turler.map((k) => `<a href="#/gecmis/${k}" ${k === tur ? 'aria-current="page"' : ''} title="${SINAVLAR[k].ad}">${SINAVLAR[k].kisa}</a>`).join('')}
    </nav>`;

  if (!r.denemeSayisi) {
    ana.innerHTML = ust + sekmeler + `<p class="kutu bos">Bu türde henüz deneme yok.</p>` + gunluk + testBolumu(tumSorular, tur);
    return;
  }
  const g = { ...gidisat(denemeler, tur), hedef: (await db.hedefNetler()).find((x) => x.id === tur)?.net };
  const gidisatBolumu = gidisatCiz(g, tur) + derslerin(dersGidisati(g.liste, tur), kacDeneme(g.liste.length)) + siralamaCiz(g, tur);
  const donemSecici = r.toplamDeneme > DONEM_SINIRI ? `
    <nav class="segment donem" aria-label="Hangi denemeler hesaba girsin">
      <a href="#/gecmis/${tur}" data-yerinde ${sonN ? '' : 'aria-current="page"'}>${r.toplamDeneme} denemenin hepsi</a>
      <a href="#/gecmis/${tur}/son${DONEM_SINIRI}" data-yerinde ${sonN ? 'aria-current="page"' : ''}>Son ${DONEM_SINIRI} deneme</a>
    </nav>` : '';
  if (!r.toplam.soru) {
    ana.innerHTML = ust + sekmeler + gidisatBolumu + `
      <h3 class="baslik">Tekrar eden hatalar</h3>
      ${sonN ? donemSecici : ''}
      <p class="soluk kutu">${r.denemeSayisi === 1 ? 'Denemene' : `${sonN ? 'Son ' : ''}${r.denemeSayisi} denemeden hiçbirine`} henüz soru eklemedin.
      Yapamadığın soruları ekledikçe hangi konularda takılıp kaldığın burada görünür.</p>` + nedenBolumu(r.nedenler) + gunluk + testBolumu(tumSorular, tur);
    gidisatOlaylari(g, tur);
    return;
  }

  let tekrarBolumu;
  if (r.tekrarEdenler.length) {
    const kartlar = r.tekrarEdenler.map((x, i) => konuKarti(x, i, { altSatir: `${esc(x.ders)}, ${x.soru} soru`, ekSatir: cikmaSeridi(x.cikti) }));
    const kalan = kartlar.length - ILK_KONULAR;
    tekrarBolumu = `<p class="soluk kucuk">En az ${TEKRAR_ESIGI} denemede takıldığın konular. Noktalar soru eklediğin son denemeler: en yenisi sağda, kırmızı olanda takıldın.</p>
      <div class="kutu">${kartlar.slice(0, kalan > 1 ? ILK_KONULAR : undefined).join('')}${kalan > 1 ? `
        <details class="katlanan konu-gerisi"><summary>${kalan} konu daha${simge('asagi')}</summary>${kartlar.slice(ILK_KONULAR).join('')}</details>` : ''}</div>`;
  } else if (r.sorusuOlan < TEKRAR_ESIGI) {
    tekrarBolumu = `<p class="soluk kucuk kutu">Tekrar eden hataları görmek için en az ${TEKRAR_ESIGI} denemeye soru ekle.</p>`;
  } else {
    tekrarBolumu = `<p class="soluk kucuk kutu">Şimdilik hiçbir konu birden fazla denemede çıkmadı.</p>`;
  }

  // İlgili konuları AI belirler; ücretsiz halde gösterilmez
  const ortakBolumu = aiVar && r.ortakEksikler.length ? `
    <h3 class="baslik">Ortak eksikler</h3>
    <p class="soluk kucuk">Farklı konuların sorularında "ilgili konu" olarak çıkan konular. Bunları tekrar etmek
      birkaç konuda birden net kazandırabilir. İlgili konuları AI belirler; yanlış olabilir.</p>
    <div class="kutu">${r.ortakEksikler.slice(0, 6).map((o) => `
      <div class="ortak-satir">
        <b>${esc(o.konu)}</b>
        <span class="soluk kucuk">${o.anaKonular.length} farklı konuda, ${o.soru} soruda: ${o.anaKonular.slice(0, 4).map(esc).join(', ')}${o.anaKonular.length > 4 ? '…' : ''}</span>
      </div>`).join('')}
    </div>` : '';

  const eksikNot = [
    r.sorusuOlan < r.denemeSayisi && `Soru eklemediğin ${r.denemeSayisi - r.sorusuOlan} deneme bu listelere girmedi.`,
    r.konusuz.soru && `Konusunu seçmediğin ${r.konusuz.soru} soru da (${kayipYaz(r.konusuz.kayip)}) burada yok.`,
  ].filter(Boolean).join(' ');

  ana.innerHTML = ust + sekmeler + gidisatBolumu + `
    <h3 class="baslik">Tekrar eden hatalar</h3>
    ${donemSecici}
    ${tekrarBolumu}
    ${r.konular.length ? `<details class="katlanan konu-kaybi" id="konuKaybi"${document.getElementById('konuKaybi')?.open ? ' open' : ''}>
    <summary>Bütün konular, net kaybına göre${simge('asagi')}</summary>
    <div class="kutu"><p class="soluk kucuk">Eklediğin ${r.toplam.soru} soru toplam ${sayiYaz(r.toplam.kayip)} net götürdü.</p>${cubuklar(r.konular.map((x) => ({
      etiket: `${esc(x.konu)} <span class="soluk kucuk">${esc(x.ders)}</span>`,
      deger: x.kayip,
      degerYazi: `${x.denemeSayisi} denemede ${kayipYaz(x.kayip)}`,
    })))}</div>
    </details>` : ''}
    ${eksikNot ? `<p class="soluk kucuk eksik-not">${eksikNot}</p>` : ''}

    ${ortakBolumu}
    ${nedenBolumu(r.nedenler)}
    ${gunluk}
    ${testBolumu(tumSorular, tur)}
  `;
  gidisatOlaylari(g, tur);
}

// Konunun son denemelerde çıkıp çıkmadığı: ●○●●, en yenisi sağda. cikti: rapor.js gecmisRaporu
const SERIT_SINIRI = 8;
function cikmaSeridi(cikti) {
  const temiz = cikti.length - 1 - cikti.lastIndexOf(true);
  const yazi = temiz > 1 ? `son ${temiz} denemede yok` : `${cikti.length} denemede ${cikti.filter(Boolean).length} kez`;
  return `<span class="cikma"><span class="cikma-serit" aria-hidden="true">${cikti.slice(-SERIT_SINIRI).map((x) => `<i${x ? ' class="cikti"' : ''}></i>`).join('')}</span>
    <span class="soluk">${yazi}</span></span>`;
}

// Derslerin son ortalaması ve önceki ortalamadan farkı. liste: rapor.js dersGidisati, k: kaç denemenin ortalaması
function derslerin(liste, k) {
  if (liste.length < 2) return '';
  const birlik = (v) => ortalamaYaz(v, k);
  const neye = k > 1 ? `önceki ${k} denemeye göre` : 'önceki denemeye göre';
  const enCok = liste.reduce((a, b) => (b.soru - b.son > a.soru - a.son + 1e-9 ? b : a));
  const farkVar = liste.some((x) => x.onceki !== null);
  return `
    <h3 class="baslik">Derslerin</h3>
    <p class="soluk kucuk">${k > 1 ? `Son ${k} denemenin ortalaması` : 'Son denemen'}${farkVar ? `, yanında ${neye} fark` : ''}</p>
    <div class="kutu ders-listesi">${liste.map((x) => `
      <div class="ders-satir">
        <div class="ders-ust"><b>${esc(x.ad)}</b><span>${x.onceki === null ? '' : dersFarki(x.son - x.onceki, neye, k)}<strong>${birlik(x.son)}</strong><span class="soluk"> / ${x.soru}</span></span></div>
        <div class="cubuk"><i style="width:${Math.min(100, Math.max(0, (x.son / x.soru) * 100)).toFixed(1)}%"></i></div>
        ${x.alt.length ? `<p class="ders-alt">${x.alt.map((a) => `<span>${esc(a.ad)} <b>${birlik(a.son)}</b> / ${a.soru}</span>`).join('')}</p>` : ''}
      </div>`).join('')}
      ${enCok.soru - enCok.son >= 0.05 ? `<p class="ders-sonuc">En çok neti <b>${esc(enCok.ad)}</b> götürüyor: ${k > 1 ? 'deneme başına ' : ''}<b class="kayip">${birlik(enCok.soru - enCok.son)} net</b>.</p>` : ''}
    </div>`;
}
// Tek denemenin neti olduğu gibi (2,75), birkaç denemenin ortalaması tek ondalıkla yazılır
const ortalamaYaz = (v, k) => sayiYaz(k > 1 ? Math.round(v * 10) / 10 : v);
const dersFarki = (fark, neye, k) => (Math.abs(fark) < 0.05 ? `<span class="ders-fark" title="${neye}">aynı</span>`
  : `<span class="ders-fark${fark > 0 ? ' artis' : ''}" title="${neye}">${ortalamaYaz(Math.abs(fark), k)} ${fark > 0 ? 'arttı' : 'azaldı'}</span>`);

// Net grafiğinde seçili bölüm (tür başına; grafikBolumleri sırası, -1 = toplam net). Sayfa açık kaldıkça hatırlanır.
const grafikBolumu = {};

const denemeGunu = (x) => `${gunYaz(x.tarih)}${x.ad ? `, ${x.ad}` : ''}`;

function netGrafigiHtml(g, tur, bolum) {
  const ad = sinavAdi(tur);
  const bolumAdi = bolum >= 0 ? grafikBolumleri(tur)[bolum]?.ad : '';
  // Sosyal dersleri ayrı girilmemiş eski denemeler Tarih, Coğrafya… grafiğinde yer almaz
  const uygun = bolumAdi ? g.liste.filter((x) => bolumBul(x.bolumler, bolumAdi)) : g.liste;
  const liste = uygun.slice(-GECMIS_GRAFIK_SINIRI);
  if (liste.length < 2) return `<p class="soluk kucuk">Grafik için ${esc(bolumAdi)} neti ayrı girilmiş en az iki deneme gerekiyor.</p>`;
  const deger = (x) => {
    if (!bolumAdi) return x.net;
    const b = bolumBul(x.bolumler, bolumAdi);
    return netHesapla(b.d, b.y);
  };
  // Rekor: seçili ölçüde en yüksek değere ilk ulaşan deneme (tüm denemeler içinde)
  const rekor = uygun.reduce((a, b) => (deger(b) > deger(a) + 1e-9 ? b : a));
  return cizgiGrafik(liste.map((x) => {
    const t = bolumAdi ? bolumBul(x.bolumler, bolumAdi) : toplamlar(x);
    return { deger: deger(x), id: x.id, tarih: x.tarih, rekor: x === rekor, ust: denemeGunu(x), alt: `${t.d} doğru, ${t.y} yanlış, ${t.b} boş${x === rekor ? ', rekorun' : ''}`,
      baslik: `${denemeGunu(x)}: ${sayiYaz(deger(x))} net${bolumAdi ? ` (${bolumAdi})` : ''}` };
  }), {
    etiket: `${ad} ${bolumAdi ? bolumAdi + ' ' : ''}netleri, eskiden yeniye`,
    hedef: bolumAdi ? null : g.hedef ?? null,
  });
}

function gidisatOlaylari(g, tur) {
  document.querySelectorAll('[data-grafik-bolum]').forEach((b) =>
    b.addEventListener('click', () => {
      grafikBolumu[tur] = Number(b.dataset.grafikBolum);
      document.getElementById('netGrafik').innerHTML = netGrafigiHtml(g, tur, grafikBolumu[tur]);
      document.querySelectorAll('[data-grafik-bolum]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    })
  );
  document.querySelector('#hedefNet button').addEventListener('click', () => hedefFormuAc(g, tur));
}

// Grafiğin altındaki satır: hedef toplam nettir, ders seçilince de değişmez
function hedefHtml(g) {
  if (!g.hedef) return '<button type="button" class="siralama-gir">Hedef net yaz</button>';
  const kalan = g.hedef - g.son.net;
  // Yukarıda ortalama yazıyorsa hedefin neye göre olduğu söylenir
  return `<span>${kacDeneme(g.liste.length) > 1 ? 'Son denemende ' : ''}${sayiYaz(g.hedef)} net ${kalan > 0 ? `hedefine <b>${sayiYaz(kalan)} net</b> kaldı` : kalan ? 'hedefini geçtin' : 'hedefine ulaştın'}</span>
    <button type="button" class="baglanti-dugme">Değiştir</button>`;
}

// "20.000" → 20000; sıralama değilse null (üst sınır program.js programGecerliMi ile aynı)
function basariSirasi(yazi) {
  const n = Number(yazi.replace(/[.,\s]/g, '') || 0);
  return Number.isInteger(n) && n > 0 && n <= 3000000 ? n : null;
}

// "2026'da bu sıraya yerleşenler yaklaşık TYT 95, AYT 69 net yapmıştı" (programda ve hedef net formunda)
function siralamaNetYazisi(alan, n) {
  const aralik = (net, s) => `<b>${sayiYaz(net)}</b> (${sayiYaz(Math.max(0, net - s))}-${sayiYaz(net + s)})`;
  const ikinci = n.ayt === undefined || alan === 'TYT' ? '' : `, ${alan === 'YDT' ? 'YDT' : 'AYT'} ${aralik(n.ayt, n.sapma.ayt)}`;
  return `${SIRALAMA_YILI}'da bu sıraya yerleşenler yaklaşık TYT ${aralik(n.tyt, n.sapma.tyt)}${ikinci} net yapmıştı.${
    n.disinda === 'ust' ? ' Bu kadar yüksek sıralama için az veri var, en üst değer yazıldı.' : n.disinda === 'alt' ? ' Bu sıralama için veri az, en yakın değer yazıldı.' : ''
  } Diploma notun 80'den düşükse birkaç net fazlasını hedefle.`;
}

// Hedef net formunda sıralamanın hangi tabloyla çevrileceği: AYT türlerinde kendisi, TYT'de programdaki ya da son denemedeki alan
async function hedefAlani(tur) {
  if (tur !== 'TYT') return tur;
  const alan = (await db.program()).find((k) => k.id === CEVAP)?.alan;
  if (alan) return alan;
  return (await db.hepsi('denemeler')).sort((a, b) => b.tarih.localeCompare(a.tarih)).find((d) => ALANLAR[d.tur] && d.tur !== 'TYT')?.tur ?? 'TYT';
}

async function hedefFormuAc(g, tur) {
  const yer = document.getElementById('hedefNet');
  const alan = ALANLAR[tur] || tur === 'TYT' ? await hedefAlani(tur) : null; // MSÜ gibi türlerde sıralama tablosu yok
  if (!yer?.isConnected) return; // bu arada başka sayfaya geçildi
  const enCok = enCokNet(tur);
  const kapat = () => {
    yer.innerHTML = hedefHtml(g);
    yer.querySelector('button').addEventListener('click', () => hedefFormuAc(g, tur));
    yer.querySelector('button').focus();
  };
  yer.innerHTML = `
    <form class="siralama-mini" novalidate>
      <label>${esc(sinavAdi(tur))} hedefin, toplam net<input type="text" inputmode="decimal" name="net" maxlength="6" placeholder="En çok ${enCok}" value="${g.hedef ? sayiYaz(g.hedef) : ''}"></label>
      ${g.hedef ? '<p class="soluk kucuk">Silmek için kutuyu boşaltıp kaydet.</p>' : ''}
      ${alan ? `<details class="siralamadan"><summary>Sıralamadan bul</summary>
        <label>Hedef sıralaman<input type="text" inputmode="numeric" name="sira" maxlength="9" placeholder="ör. 20000"></label>
        <p class="kucuk" data-sira-sonuc aria-live="polite"></p>
        <label class="kucuk" data-ikinci hidden><input type="checkbox" name="ikinci" checked> <span></span></label></details>` : ''}
      <p class="hata kucuk" role="alert" hidden></p>
      <div class="satir">
        <button class="buton birincil" type="submit">Kaydet</button>
        <button class="buton" type="button" data-vazgec>Vazgeç</button>
      </div>
    </form>`;
  const form = yer.querySelector('form');
  form.elements.net.focus();
  form.querySelector('[data-vazgec]').addEventListener('click', kapat);
  // Sıralama yazılınca bu türün neti kutuya gelir; öbür türün (TYT ↔ AYT) hedefi de istenirse birlikte kaydedilir
  let ikinci = null;
  form.elements.sira?.addEventListener('input', () => {
    const m = form.elements.sira.value.trim();
    const n = siralamadanNet(alan, basariSirasi(m));
    const sonuc = form.querySelector('[data-sira-sonuc]');
    const kutu = form.querySelector('[data-ikinci]');
    sonuc.innerHTML = !m ? '' : n ? siralamaNetYazisi(alan, n) : 'Sıralamayı rakamla yaz, ör. 20000.';
    const buNet = n && (tur === 'TYT' ? n.tyt : n.ayt);
    if (buNet !== undefined && buNet !== null && buNet !== false) form.elements.net.value = sayiYaz(buNet);
    ikinci = !n ? null : tur === 'TYT' ? (alan !== 'TYT' && n.ayt !== undefined ? { tur: alan, net: n.ayt } : null) : { tur: 'TYT', net: n.tyt };
    kutu.hidden = !ikinci;
    if (ikinci) kutu.querySelector('span').textContent = `${sinavAdi(ikinci.tur)} hedefimi de ${sayiYaz(ikinci.net)} net yap`;
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const hataYeri = form.querySelector('.hata');
    const hataYaz = (hata) => { hataYeri.textContent = hata; hataYeri.hidden = !hata; };
    const metin = form.elements.net.value.trim().replace(',', '.');
    const net = /^\d+(\.\d{1,2})?$/.test(metin) ? Number(metin) : 0;
    const siliniyor = !metin && g.hedef;
    if (!siliniyor && !(net > 0 && net <= enCok)) return hataYaz(`Hedefin 0'dan büyük, en çok ${enCok} olabilir.`);
    try {
      await db.hedefYaz(tur, siliniyor ? null : net);
      if (!siliniyor && ikinci && form.elements.ikinci?.checked) await db.hedefYaz(ikinci.tur, ikinci.net);
    } catch (err) {
      return hataYaz('Kaydedilemedi: ' + err.message);
    }
    if (!form.isConnected) return; // bu arada başka sayfaya geçildi
    g.hedef = siliniyor ? undefined : net;
    if (g.liste.length >= 2) document.getElementById('netGrafik').innerHTML = netGrafigiHtml(g, tur, grafikBolumu[tur] ?? -1);
    kapat();
  });
}

// Geçmişin üstü: son denemelerin ortalaması, net grafiği, rekor / ortalama / en iyi sıralama
const GECMIS_GRAFIK_SINIRI = 20;
function gidisatCiz(g, tur) {
  const ad = sinavAdi(tur);
  const liste = g.liste.slice(-GECMIS_GRAFIK_SINIRI);
  const netGrafigi = liste.length >= 2
    ? netGrafigiHtml(g, tur, grafikBolumu[tur] ?? -1)
    : `<p class="soluk kucuk">Grafik için en az iki ${esc(ad)} denemesi gerekiyor.</p>`;
  const bolumler = grafikBolumleri(tur);
  const bolumSecici = liste.length >= 2 && bolumler.length > 1 ? `
    <div class="cipler bolum-secici" role="group" aria-label="Grafikte gösterilecek bölüm">
      ${[{ ad: 'Toplam' }, ...bolumler].map((b, i) => `
        <button type="button" class="cip" data-grafik-bolum="${i - 1}" aria-pressed="${(grafikBolumu[tur] ?? -1) === i - 1}">${esc(b.ad)}</button>`).join('')}
    </div>` : '';

  const egilim = sonOrtalama(g.liste.map((x) => x.net));
  const buyuk = sayiYaz(egilim.k > 1 ? Math.round(egilim.son * 10) / 10 : egilim.son);
  const neye = egilim.k > 1 ? `önceki ${egilim.k} denemeye göre` : 'önceki denemene göre';
  const fark = egilim.onceki === null ? undefined : Math.round((egilim.son - egilim.onceki) * (egilim.k > 1 ? 10 : 100)) / (egilim.k > 1 ? 10 : 100);
  const rakamlar = [
    { ad: 'Rekor', deger: sayiYaz(g.rekor.net), alt: gunYaz(g.rekor.tarih), href: g.rekor.id },
    { ad: 'Ortalama', deger: sayiYaz(Math.round(g.ortalama * 10) / 10), alt: `${g.liste.length} deneme` },
  ];
  if (g.enIyiSiralama) {
    const e = g.enIyiSiralama;
    rakamlar.push(g.siralamaOlcu === 'yuzde'
      ? { ad: 'En iyi dilim', deger: `%${yuzdeYaz(e.yuzde)}`, alt: gunYaz(e.tarih), href: e.id }
      : { ad: 'En iyi sıra', deger: e.siralama.toLocaleString('tr-TR'),
        alt: e.katilimci ? `${e.katilimci.toLocaleString('tr-TR')} kişide` : gunYaz(e.tarih), href: e.id });
  }
  // Tek denemede hepsi aynı sayı olurdu
  const rakamHtml = g.liste.length < 2 ? '' : `<div class="rakamlar">${rakamlar.map((k) => {
    const ic = `<span class="rakam-ad">${k.ad}</span><strong>${k.deger}</strong><span class="rakam-alt">${k.alt}</span>`;
    return k.href ? `<a class="rakam" href="#/deneme/${esc(k.href)}">${ic}</a>` : `<div class="rakam">${ic}</div>`;
  }).join('')}</div>`;

  return `
    <section class="gidisat-yuzey"><h3 class="gizli-yazi">Net gidişatı</h3>
    <p class="ortalama-ad">${egilim.k > 1 ? `Son ${egilim.k} denemenin ortalaması` : `Son denemen, ${gunYaz(g.son.tarih)}`}</p>
    <div class="buyuk-net"><strong${buyuk.length > 4 ? ' class="uzun"' : ''}>${buyuk}</strong> <span class="gizli-yazi">net</span>
      ${fark === undefined ? '' : `<span>${degisimYaz(fark, neye)}<span class="soluk">${neye}</span></span>`}</div>
    <div class="gidisat">
      ${bolumSecici}
      <div id="netGrafik">${netGrafigi}</div>
      <div class="hedef-satiri" id="hedefNet">${hedefHtml(g)}</div>
    </div>
    ${rakamHtml}</section>`;
}

// Sıralama grafiği; en az iki denemede sıralama girilmişse
function siralamaCiz(g, tur) {
  const ad = sinavAdi(tur);
  const sirali = g.siraliListe.slice(-GECMIS_GRAFIK_SINIRI);
  if (sirali.length >= 2) {
    const yuzdeMi = g.siralamaOlcu === 'yuzde';
    const aciklama = yuzdeMi
      ? `Yüzdelik dilim, çizgi yukarı çıktıkça iyi.${g.disarida ? ` Katılımcı sayısını girmediğin ${g.disarida} deneme burada yok.` : ''}`
      : 'Çizgi yukarı çıktıkça iyi. Katılımcı sayısını da girersen denemeler yüzdelik dilimle karşılaştırılır.';
    return `
      <h3 class="baslik">Sıralama</h3>
      <p class="soluk kucuk">${aciklama}</p>
      <div class="kutu">
        ${cizgiGrafik(sirali.map((x) => ({ deger: g.siralamaDegeri(x), id: x.id, tarih: x.tarih, rekor: x === g.enIyiSiralama, ust: denemeGunu(x),
          alt: `${siralamaYaz(x)}${x === g.enIyiSiralama ? ', en iyin' : ''}`,
          baslik: `${denemeGunu(x)}: ${siralamaYaz(x)}${yuzdeMi ? ` (ilk %${yuzdeYaz(x.yuzde)})` : ''}` })),
          { tersine: true, etiket: `${ad} ${yuzdeMi ? 'yüzdelik dilimleri' : 'sıralamaları'}, eskiden yeniye`, enKucuk: yuzdeMi ? 0.1 : 1,
            yaz: yuzdeMi ? (v) => `%${yuzdeYaz(v)}` : (v) => v.toLocaleString('tr-TR') })}
      </div>`;
  }
  return '';
}

// ---- Tekrar çöz ----

let tekrarMesaji = ''; // son cevaptan sonra gösterilecek kısa bilgi

// Eklenmemiş konu eksiği sorusu çözülemeyince konusu için bir kez teklif: { sinav, ders, konu, is }. Soruyla birlikte çıkmaz, ipucu olurdu.
let tekrarTeklifi = null;
const teklifHtml = (t) => (t ? `<section class="kutu" id="tekrarTeklif">
    <p class="teklif-yazi">Az önceki soru konu eksiğinden gitmişti: <b>${esc(t.konu)}</b>. ${KONU_ISLERI[t.is].ad} yazalım mı?</p>
    <div class="siradaki-dugmeler esit"><button class="buton" type="button" data-teklif="hayir">Şimdi değil</button>
      <button class="buton birincil" type="button" data-teklif="ekle">Ekle</button></div></section>` : '');
function teklifBagla(t) {
  const kutu = document.getElementById('tekrarTeklif');
  kutu?.addEventListener('click', async (e) => {
    const dugme = e.target.closest('[data-teklif]');
    if (!dugme || dugme.disabled) return;
    kutu.querySelectorAll('button').forEach((d) => { d.disabled = true; });
    if (dugme.dataset.teklif === 'hayir') return kutu.remove();
    try {
      await db.konuTekrariEkle(t.is, t);
    } catch (err) {
      return yazilamadi([...kutu.querySelectorAll('button')], kutu.lastElementChild, err);
    }
    const bekler = donukMu((await programKayitlari()).find((k) => k.id === CEVAP));
    kutu.innerHTML = `<p class="kucuk" role="status"><b>${esc(t.konu)}</b> ${bekler ? 'eklendi, programın devam edince Bugün\'de çıkar' : "Bugün'deki işlerine eklendi"}.</p>`;
    bugunRozeti();
  });
}

async function tekrarSayfasi(mod) {
  ustCubuk('Tekrar', '#/bugun');
  const [tumSorular, denemeler] = await Promise.all([db.hepsi('sorular'), db.hepsi('denemeler')]);
  const denemeMap = new Map(denemeler.map((d) => [d.id, d]));
  const konular = await tekrarKonulari();
  const kocVar = !!(await kocPlani());
  const cevap = (await programKayitlari()).find((k) => k.id === CEVAP);
  const l = tekrarListesi(tumSorular.filter((s) => kaynakBul(s, denemeMap)), konular);
  const erken = mod === 'erken';
  // Erken tekrarda bugün cevaplanan soru yeniden sorulmaz: arka arkaya iki "Çözdüm" öğrenildi sayılmasın
  const erkenler = [...l.bekleyen.map((x) => x.soru), ...l.konuBekleyen].filter((s) => !s.tekrar?.son || calismaGunu(s.tekrar.son) !== bugun());
  const sira = erken ? [...l.bugun, ...erkenler] : l.bugun;
  const mesaj = tekrarMesaji;
  const teklif = tekrarTeklifi;
  tekrarMesaji = '';
  tekrarTeklifi = null;

  const ciz = () => tekrarSayfasi(mod);
  const aciklama = `
    <p class="soluk kucuk tekrar-aciklama">Buraya fotoğrafını ekleyip nedenini seçtiğin ya da "Tekrar bakılacak" dediğin sorular gelir. Soru eklendikten ${ARALIK.ilk} gün sonra
      konusu gizli olarak sorulur. Konu eksiği olan soruya tekrar eklediysen önce konu tekrarını bitirmen beklenir${
        kocVar ? '; eklemediysen plandaki konu tekrarını bekler' : ''}.
      Çözemezsen ${ARALIK.cozemedim} gün sonra yeniden gelir; çözersen ${ARALIK.cozdum} gün sonra bir kez daha, ikinci kez
      de çözersen öğrenildi sayılır.</p>`;

  if (!l.bugun.length && !l.bekleyen.length && !l.konuBekleyen.length && !l.ogrenildi.length) {
    ana.innerHTML = `
      <section class="kutu bos-durum"><h2>Tekrar listen boş</h2>${aciklama}
      <a class="buton birincil genis" href="#/sorular">Soru ekle</a></section>`;
    return;
  }

  const rakamlar = `<div class="rakamlar">
    <div class="rakam"><span class="rakam-ad">Bugün</span><strong>${l.bugun.length}</strong><span class="rakam-alt">soru</span></div>
    <div class="rakam"><span class="rakam-ad">Sırada</span><strong>${l.bekleyen.length + l.konuBekleyen.length}</strong><span class="rakam-alt">${
      l.bekleyen.length ? `ilki ${kisaTarih(calismaGunu(l.bekleyen[0].sonraki))}` : 'soru'}</span></div>
    <div class="rakam"><span class="rakam-ad">Öğrenildi</span><strong>${l.ogrenildi.length}</strong><span class="rakam-alt">soru</span></div>
  </div>`;
  const konuAdlari = [...new Set(l.konuBekleyen.map((s) => s.konu))];
  const konuHtml = konuAdlari.length && !erken ? `<p class="soluk kucuk">Önce konusunu tekrar et: <b>${
    konuAdlari.map(esc).join(', ')}</b>. Konu tekrarını bitirince sorusu buraya gelir.</p>` : '';
  const mesajHtml = (mesaj ? `<p class="tekrar-mesaj" role="status">${mesaj}</p>` : '') + teklifHtml(teklif);

  if (!sira.length) {
    ana.innerHTML = `${mesajHtml}${rakamlar}
      <div class="kutu tekrar-bitti">
        <p><b>Bugünlük tekrar yok.</b></p>
        ${l.bekleyen.length ? `<p class="soluk kucuk">Sıradaki soru ${gunYaz(calismaGunu(l.bekleyen[0].sonraki))} günü gelecek.
          Sınav yaklaştıysa beklemeden de çözebilirsin.</p>` : ''}
        ${konuHtml}
        ${erkenler.length ? `<a class="buton" href="#/tekrar/erken">Erken tekrar et (${erkenler.length} soru)</a>` : ''}
      </div>${aciklama}`;
    teklifBagla(teklif);
    return;
  }

  const s = sira[0];
  const d = kaynakBul(s, denemeMap);
  const yer = d.test ? 'Testte' : 'Denemede';
  const tekCozum = tekCozumYeterMi(s);
  const ilkAciklama = bakilacakMi(s) ? 'Yeniden bakmak için ayırdığın soru.' : !sureMi(s)
    ? `İlk çözüşte: <b>${esc(hataTuruAdi(s.hataTuru))}</b>`
    : s.durum === 'bos'
      ? `${yer} bu soruya süre yetmediği için bakamamıştın. Şimdi sakin kafayla çöz.`
      : `${yer} bu soruda süre yetmemişti. Şimdi sakin kafayla çöz.`;
  const foto = await hazirFoto(s.foto);
  ana.innerHTML = `
    ${mesajHtml}
    ${rakamlar}
    ${erken ? `<p class="soluk kucuk">Erken tekrar: zamanı gelmemiş sorular da sırayla geliyor. <a href="#/tekrar">Yalnızca bugünküler</a></p>` : ''}
    <section class="kutu tekrar-kart">
      <div class="kart-ust">
        <span>${esc(sinavAdi(d.tur))}${d.test ? ' testi' : ''}</span>
        <span class="soluk">${gunYaz(d.tarih)}${s.numara ? `, ${esc(s.numara)}. soru` : ''}</span>
      </div>
      <p class="kucuk">${ilkAciklama}${s.tekrar?.sayi ? ` <span class="soluk">(${s.tekrar.sayi + 1}. deneyiş)</span>` : ''}</p>
      <button type="button" class="soru-buyuk" id="buyut" aria-label="Fotoğrafı büyüt">
        <img src="${foto.src}"${foto.boyut} alt="Tekrar sorusu">
        <span class="buyut-etiket" aria-hidden="true">${simge('buyut')} Büyüt</span>
      </button>
      ${s.konu || s.ipucu ? `
      <details class="tekrar-ipucu">
        <summary>${s.ipucu ? 'Konuyu ve ipucunu göster' : 'Konusunu göster'}</summary>
        ${s.konu ? `<p><b>${esc(s.ders)}: ${esc(s.konu)}</b>${s.altKonu ? `, <span class="soluk">${esc(s.altKonu)}</span>` : ''}</p>` : ''}
        ${s.ipucu ? `<p class="kucuk">${esc(s.ipucu)} <span class="soluk">(AI ipucu, yanlış olabilir)</span></p>` : ''}
      </details>` : ''}
      <div id="tekrarCevap" class="tekrar-dugmeler">
        <button type="button" class="buton" id="cozemedim">Çözemedim</button>
        <button type="button" class="buton birincil" id="cozdum">${simge('onay')} Çözdüm</button>
      </div>
      <a class="kucuk" href="#/soru/${esc(s.id)}">Sorunun sayfasını aç</a>
    </section>
    ${aciklama}`;

  teklifBagla(teklif);
  document.getElementById('buyut').addEventListener('click', () => fotoBuyut(document.querySelector('#buyut img').src));

  // Çift dokunuşta ikinci cevap yazılmasın: ilk "Çözdüm" kaydedilince ikincisi soruyu "öğrenildi" sayıyordu
  let cevaplandi = false;
  async function sonrakine(alanlar, metin, yeniTeklif = null) {
    if (cevaplandi) return;
    cevaplandi = true;
    document.querySelectorAll('#tekrarCevap button').forEach((b) => (b.disabled = true));
    const kart = document.getElementById('tekrarCevap');
    await soruAlanlariniKaydet(s, alanlar);
    // Bu arada başka sayfaya geçildiyse o sayfanın üstüne Tekrar ekranı çizilmesin
    if (!kart.isConnected) return bugunRozeti();
    tekrarMesaji = metin;
    tekrarTeklifi = yeniTeklif;
    window.scrollTo(0, 0);
    await yerindeCiz(() => tekrarSayfasi(mod));
    bugunRozeti();
  }

  document.getElementById('cozdum').addEventListener('click', () => {
    if (cevaplandi) return;
    const alanlar = cozdumSonucu(s);
    const metin = tekCozum
      ? 'Çözdün: demek ki sorun süreymiş. Bu soru listeden çıktı; hız çalışması iyi gelir.'
      : alanlar.tekrar.ogrenildi
        ? 'Öğrenildi. İki kez üst üste çözdün; bu soru listeden çıktı.'
        : `Güzel! ${ARALIK.cozdum} gün sonra bir kez daha gelecek.`;
    sonrakine(alanlar, metin);
  });

  document.getElementById('cozemedim').addEventListener('click', async () => {
    const eklenen = await konulariOku(d.tur);
    if (cevaplandi) return;
    const alanlar = cozemedimSonucu(s);
    const a = konuAnahtari(s);
    // Konu eklendiyse, plandaysa ya da bu konu için bir kez teklif edildiyse sorulmaz
    const sorulsun = s.hataTuru === 'bilgi' && s.konu && !eklenen.kendi.has(a) && !eklenen.koc?.get(s.konu)?.acik
      && !tumSorular.some((x) => x.tekrar?.teklif && konuAnahtari(x) === a && kaynakBul(x, denemeMap)?.tur === d.tur);
    if (sorulsun) alanlar.tekrar.teklif = true;
    const teklifi = sorulsun ? { sinav: d.tur, ders: s.ders, konu: s.konu, is: onerilecekIs('bilgi', konuDurumu(cevap, `${d.tur}|${s.ders}`, s.konu)) } : null;
    sonrakine(alanlar, tekCozum
      ? `${ARALIK.cozemedim} gün sonra yeniden gelecek; artık iki kez üst üste çözene kadar arada sorulacak.`
      : `${ARALIK.cozemedim} gün sonra yeniden gelecek.${s.hataTuru === 'bilgi' && !teklifi ? ' Arada konuyu tekrar etmeyi dene.' : ''}`, teklifi);
  });
}

// ---- Ayarlar ----

const YEDEK_HATIRLATMA_GUN = 14;
function gunFarki(iso) {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
}

async function sonYedegiYaz() {
  const yer = document.getElementById('sonYedek');
  if (!yer) return;
  const son = await db.ayarGetir('sonYedek');
  const h = await hesap.durum();
  const bulutVar = !!(await db.ayarGetir('bulut'))?.son || !!(h?.oturum && h.son); // otomatik kayıt açıksa uyarı rengi gerekmez
  const gun = son ? Math.round((Date.parse(bugun()) - Date.parse(yerelGun(Date.parse(son)))) / 86400000) : Infinity; // takvim günü
  yer.textContent = !son ? 'Henüz yedek almadın'
    : `Son yedek: ${new Date(son).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}${gun <= 0 ? ' (bugün)' : ` (${gun} gün önce)`}`;
  yer.classList.toggle('eski', !bulutVar && gun >= YEDEK_HATIRLATMA_GUN);
}

// Otomatik kayıt kutusu: bağlı değilse kurulum adımları, bağlıysa durum
const GITHUB_DEPO = `https://github.com/new?name=${bulut.DEPO}&visibility=private`;
const GITHUB_ANAHTAR = `https://github.com/settings/personal-access-tokens/new?name=${bulut.DEPO}&expires_in=366&contents=write`;

const tarihSaat = (iso) => new Date(iso).toLocaleString('tr-TR',
  { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

// Kutudaki butona basınca: kilitle, çalıştır, hata olursa yaz
function kutuBagla(kutu, mesajId) {
  return (id, is) => document.getElementById(id)?.addEventListener('click', async () => {
    const dugmeler = kutu.querySelectorAll('button');
    const yaz = (metin, tur) => {
      const mesaj = document.getElementById(mesajId); // kutu bu arada yeniden çizilmiş olabilir
      if (!mesaj) return;
      mesaj.textContent = metin;
      mesaj.className = 'kucuk ' + tur;
      mesaj.hidden = false;
    };
    dugmeler.forEach((d) => (d.disabled = true));
    try {
      await is(yaz);
    } catch (e) {
      yaz(e.message, 'hata');
    } finally {
      dugmeler.forEach((d) => (d.disabled = false));
    }
  });
}

async function bulutCiz() {
  const b = await bulut.durum();
  const kutu = document.getElementById('bulutKutu');
  if (!kutu) return;
  const bagla = kutuBagla(kutu, 'bulutMesaj');

  if (!b) {
    // Anahtar yazılırken yeniden çizilip silinmesin
    if (document.getElementById('bulutAnahtar')) return;
    kutu.innerHTML = `
      <h3>Otomatik kayıt</h3>
      <p class="soluk kucuk">Denemelerin ve soru fotoğrafların, GitHub hesabındaki yalnızca senin görebildiğin
        gizli bir depoya kendiliğinden kaydedilir. Bir kez kurman yeter.</p>
      <ol class="adimlar kucuk">
        <li><a href="${GITHUB_DEPO}" target="_blank" rel="noopener">Gizli depoyu aç</a>: adı
          <b>${bulut.DEPO}</b>, görünürlüğü <b>Private</b> olsun. En alttaki <b>Create repository</b>'ye bas.</li>
        <li><a href="${GITHUB_ANAHTAR}" target="_blank" rel="noopener">Anahtar al</a>: <b>Repository access</b>
          bölümünde <b>Only select repositories</b>'i seç, listeden <b>${bulut.DEPO}</b>'i işaretle.
          İzinlerde <b>Contents: Read and write</b> yazmalı. <b>Generate token</b>'a bas, çıkan anahtarı kopyala.</li>
        <li>Anahtarı aşağıya yapıştırıp <b>Bağla</b>'ya bas.</li>
      </ol>
      <label class="alan">GitHub anahtarı
        <input type="password" id="bulutAnahtar" autocomplete="off" spellcheck="false" placeholder="github_pat_…">
      </label>
      <button class="buton birincil" type="button" id="bulutBagla">Bağla</button>
      <p class="kucuk" id="bulutMesaj" role="status" hidden></p>
      <p class="soluk kucuk">Anahtar yalnızca bu cihazda saklanır.</p>`;
    bagla('bulutBagla', async (yaz) => {
      const token = document.getElementById('bulutAnahtar').value.trim();
      if (!token) return yaz('Önce anahtarı yapıştır.', 'hata');
      yaz('Bağlanıyor…', 'soluk');
      await bulut.baglan(token);
    });
    return;
  }

  if (b.cakisma) {
    const n = b.cakisma.denemeSayisi;
    kutu.innerHTML = `
      <h3>Otomatik kayıt</h3>
      <p class="kucuk uyari">Bulutta başka bir cihazdan (ya da bu tarayıcının eski kaydından) ${n} deneme
        var${b.cakisma.tarih ? `, son kayıt ${tarihSaat(b.cakisma.tarih)}` : ''}. Hangisi kalsın?</p>
      <div class="satir">
        <button class="buton" type="button" id="bulutGetir">Buluttakini getir</button>
        <button class="buton" type="button" id="bulutBuCihaz">Bu cihazdakini kullan</button>
        <button class="buton" type="button" id="bulutKes">Bağlantıyı kes</button>
      </div>
      <p class="kucuk" id="bulutMesaj" role="status" hidden></p>`;
    bagla('bulutGetir', async (yaz) => {
      if (!confirm(`Bu cihazdaki denemelerin yerine buluttaki ${n} deneme gelecek. Devam edilsin mi?`)) return;
      yaz('Getiriliyor…', 'soluk');
      await hesap.kayitDegisirken(() => bulut.buluttanGetir((i, toplam) => yaz(`Fotoğraflar getiriliyor: ${i} / ${toplam}`, 'soluk')));
      hesap.esitle();
    });
    bagla('bulutBuCihaz', async (yaz) => {
      if (!confirm(`Buluttaki ${n} denemenin yerine bu cihazdakiler yazılacak. Devam edilsin mi?`)) return;
      yaz('Gönderiliyor…', 'soluk');
      await bulut.buCihaziKullan();
    });
  } else {
    const [metin, tur] = bulut.suren ? [bulut.suren, 'soluk']
      : b.hata ? [b.hata.mesaj, 'hata']
      : b.son ? ['Bütün verilerin kayıtlı.', 'basari'] : ['Bağlandı.', 'soluk'];
    kutu.innerHTML = `
      <h3>Otomatik kayıt</h3>
      <p class="kucuk ${tur}" style="margin-left:0" id="bulutMesaj" role="status">${esc(metin)}</p>
      ${b.son ? `<p class="soluk kucuk">Son kayıt: ${tarihSaat(b.son)}</p>` : ''}
      <div class="satir">
        <button class="buton" type="button" id="bulutGonder"${bulut.suren ? ' disabled' : ''}>Şimdi kaydet</button>
        <button class="buton" type="button" id="bulutKes">Bağlantıyı kes</button>
      </div>
      <p class="soluk kucuk">Değişiklikler kendiliğinden
        <a href="https://github.com/${esc(b.login)}/${bulut.DEPO}" target="_blank" rel="noopener">gizli depona</a> gider.</p>`;
    bagla('bulutGonder', () => bulut.esitle());
  }
  bagla('bulutKes', async () => {
    if (!confirm('Otomatik kayıt kapansın mı? Bu cihazdaki ve buluttaki verilerin silinmez.')) return;
    await bulut.baglantiyiKes();
  });
}
window.addEventListener('bulut', bulutCiz);

// Hesap kutusu: girilmemişse giriş düğmesi, girilmişse durum
async function hesapCiz() {
  const h = await hesap.durum();
  const kutu = document.getElementById('hesapKutu');
  if (!kutu) return;
  const bagla = kutuBagla(kutu, 'hesapMesaj');
  const mesaj = (metin, tur) => `<p class="kucuk ${tur}" style="margin-left:0" id="hesapMesaj" role="status"${metin ? '' : ' hidden'}>${esc(metin)}</p>`;

  if (!h?.oturum) {
    kutu.innerHTML = `
      <h3>Hesap</h3>
      <p>Giriş yaparsan denemelerin kendiliğinden yedeklenir. Telefonun değişince giriş yapman yeter.</p>
      ${icTarayici ? `<p class="kucuk uyari">Google girişi bu uygulamanın içinde çalışmaz. Önce ${iosMu ? "Safari'de" : "Chrome'da"} aç.</p>`
        : `<button class="buton birincil genis" type="button" id="hesapGir"${hesap.suren ? ' disabled' : ''}>Google ile giriş yap</button>`}
      ${mesaj(hesap.suren || hesap.girisHatasi || h?.hata?.mesaj || '', hesap.suren ? 'soluk' : 'hata')}
      ${h?.hata ? '<button class="baglanti-dugme" type="button" id="hesapsiz">Hesapsız devam et</button>' : ''}
      <p class="soluk kucuk">İsteğe bağlı. Adını ve e-postanı almayız. <a href="#/gizlilik">Neler kaydedilir?</a></p>`;
    bagla('hesapGir', () => hesap.girisBaslat());
    bagla('hesapsiz', () => hesap.uyariyiKapat());
    return;
  }

  if (h.soru) {
    const { hesapta, program: hesaptaProgram } = h.soru;
    const program = (await db.program()).length > 0;
    const buradaki = async () => {
      const [d, s] = [(await db.hepsi('denemeler')).length, (await db.hepsi('sorular')).length];
      return d || s ? `${d} deneme ve ${s} soru${program ? ' ile haftalık programın' : ''}` : program ? 'haftalık programın' : 'paragraf ve problem ayarın';
    };
    const burada = await buradaki();
    kutu.innerHTML = `
      <h3>Bu cihazdaki denemeler ne olsun?</h3>
      <p>Bu cihazda ${burada}, hesabında ${hesapta} deneme var.${h.yabanci ? ' Bu cihaz daha önce başka bir hesaba bağlıydı.' : ''}${
        program && hesaptaProgram ? ' Birleştirirsen haftalık program olarak hesabındaki kalır.' : ''}</p>
      <div class="satir">
        <button class="buton birincil" type="button" id="hesapBirlestir">İkisini birleştir</button>
        <button class="buton" type="button" id="hesapGetir">Yalnızca hesabımdakiler</button>
        <button class="buton" type="button" id="hesapCik">Çıkış yap</button>
      </div>
      ${mesaj('', '')}
      <p class="soluk kucuk">Denemeler senin değilse, örneğin telefonu kardeşin de kullandıysa, birleştirme.</p>`;
    bagla('hesapBirlestir', () => hesap.sec('birlestir'));
    bagla('hesapGetir', async () => {
      if (!confirm(`Bu cihazdaki ${await buradaki()} silinecek, yerine hesabındaki ${hesapta} deneme gelecek. Devam edilsin mi?`)) return;
      await hesap.sec('hesaptaki');
    });
  } else {
    const [metin, tur] = hesap.suren ? [hesap.suren, 'soluk']
      : h.hata ? [h.hata.mesaj, 'hata']
      : h.son ? ['Denemelerin hesabında kayıtlı.', 'basari'] : ['Giriş yapıldı.', 'soluk'];
    kutu.innerHTML = `
      <h3>Hesap</h3>
      ${mesaj(metin, tur)}
      ${h.son ? `<p class="soluk kucuk">Son kayıt: ${tarihSaat(h.son)}</p>` : ''}
      ${h.yerYok ? '<p class="kucuk uyari">Fotoğraflara ayrılan yer doldu. Denemelerin kaydediliyor, yeni fotoğraflar yalnızca bu cihazda duruyor.</p>' : ''}
      <div class="satir">
        <button class="buton" type="button" id="hesapGonder"${hesap.suren ? ' disabled' : ''}>Şimdi kaydet</button>
        <button class="buton" type="button" id="hesapCik">Çıkış yap</button>
        <button class="buton tehlike" type="button" id="hesapSil">Hesabımı sil</button>
      </div>
      ${h.kota ? `<p class="soluk kucuk">Hesabındaki soru fotoğrafı: ${h.fotolar.length} / ${h.kota}. Yer dolunca, çözüp bitirdiğin en eski soruların
        fotoğrafı hesabından silinir, bu cihazda kalır.</p>` : ''}`;
    bagla('hesapGonder', () => hesap.esitle());
    bagla('hesapSil', async () => {
      if (!confirm('Hesabın ve sunucudaki kopya silinsin mi? Bu cihazdaki denemelerin durur, ama artık yedeklenmez.')) return;
      await hesap.hesabiSil();
    });
  }
  bagla('hesapCik', async () => {
    if (!confirm('Çıkış yapılsın mı? Denemelerin bu cihazda ve hesabında durur, yeni girdiklerin hesabına gitmez.')) return;
    await hesap.esitle(); // son girdikleri de hesabına gitsin
    if ((await hesap.durum())?.hata && !confirm('Son değişiklikler hesabına gönderilemedi, yalnızca bu cihazda duruyor. Yine de çıkılsın mı?')) return;
    await hesap.cikis();
  });
}
window.addEventListener('hesap', hesapCiz);

// Öteki cihazda yazılanlar yalnızca bu sayfalar açıkken ve bir şey yazılmıyorken alınır
const LISTE_SAYFALARI = ['', 'bugun', 'gecmis', 'ayarlar'];
const acikSayfa = () => location.hash.replace(/^#\/?/, '').split('/')[0];
const bosta = () => LISTE_SAYFALARI.includes(acikSayfa()) && !document.querySelector('.gorev-sonuc, .siralama-mini')
  && !document.activeElement?.matches('input, textarea, select');
window.addEventListener('hesap-veri', () => {
  if (acikSayfa() !== 'ayarlar' && bosta()) yonlendir();
});

// Tema seçimi bu cihazda kalır (index.html'deki temaUygula okur)
function temaSecimi() {
  const dugmeler = [...document.querySelectorAll('[data-tema-sec]')];
  const yaz = () => {
    const secim = localStorage.getItem('tema') ?? '';
    dugmeler.forEach((d) => d.setAttribute('aria-checked', String(d.dataset.temaSec === secim)));
    document.getElementById('temaNot').textContent = secim ? 'Telefonun teması ne olursa olsun böyle kalır.' : 'Telefonunun temasına uyar.';
  };
  dugmeler.forEach((d) => d.addEventListener('click', () => {
    if (d.dataset.temaSec) yerelYaz('tema', d.dataset.temaSec);
    else localStorage.removeItem('tema');
    window.temaUygula();
    yaz();
  }));
  yaz();
}

// Hatırlatma (hatirlatma.js). iPhone bildirimi yalnızca ana ekrana eklenmiş uygulamaya verir
const hatirlatmaOlur = () => !icTarayici && (hatirlatma.destekVar() || (iosMu && !kuruluMu()));

// Samsung Internet'ten yüklenen uygulamada ve yüklü durdukça sekmede de izin sorusu çıkmıyor (hatirlatma.js), kodla aşılamıyor; Chrome'da çalışıyor.
// Eskisi en son kaldırılır, veri kaybolmasın. Son satır, bize ekran görüntüsü atan için
const izinYardimi = () => `<div class="oneri" id="izinYardimi">${hatirlatma.samsungMu ? `
      <p><b>Samsung Internet'ten eklenen uygulamada telefon izin sorusunu göstermeyebiliyor.</b> Chrome'da çalışıyor, şöyle geç:</p>
      <ol class="adimlar"><li>Aşağıdan <b>Yedek al</b>, dosyanın indiğini gör.</li>
      <li><b>Chrome'u aç</b>, şu adrese gir:
        <p class="site-adresi">${esc(location.origin + location.pathname)}</p>
        <button class="buton birincil" type="button" data-kopyala>Adresi kopyala</button></li>
      <li>Orada Ayarlar'dan <b>Yedekten geri yükle</b>. Denemelerinin geldiğini gör.</li>
      <li>Hatırlatma'yı <b>Açık</b> yap, izin ver, <b>Deneme bildirimi gönder</b>'e dokun.</li>
      <li>Chrome'un menüsünden ana ekrana ekle. Eski uygulamayı en son kaldır.</li></ol>` : `
      <p><b>Hatırlatma açılamadı.</b></p>
      <ol class="adimlar"><li>Telefonunun <b>Ayarlar</b>'ında <b>Uygulamalar</b>'dan Optik Kaydı'nı, listede yoksa kullandığın tarayıcıyı bul, <b>Bildirimler</b>'e izin ver. Sonra buraya dönüp yeniden "Açık"a dokun.</li>
      ${iosMu ? '' : `<li>Olmazsa Chrome'a geç: aşağıdan <b>Yedek al</b>, siteyi Chrome'da aç, Ayarlar'dan <b>Yedekten geri yükle</b>, Hatırlatma'yı orada aç. Denemelerini orada görmeden eskisini silme.</li>`}</ol>`}
      <p class="soluk kucuk">Bize yazarsan bunu da ekle: izin ${Notification.permission}, cevap ${hatirlatma.izinCevabi() ?? 'yok'}, ${esc(navigator.userAgent.match(/SamsungBrowser\/\d+|Edg\w*\/\d+|Firefox\/\d+|Chrome\/\d+/)?.[0] ?? 'başka tarayıcı')}, ${kuruluMu() ? 'ana ekran' : 'tarayıcı'}.</p></div>`;
function siradakiBildirimYaz(a) {
  const yer = document.getElementById('siradakiBildirim');
  if (!yer || !a) return;
  const gun = hatirlatma.siradaki(a);
  yer.textContent = gun ? `Sıradaki bildirim: ${uzunGun(gun)}, saat ${String(a.saat).padStart(2, '0')}.00.`
    : gun === null ? 'Şu an hatırlatılacak iş ya da soru yok, o yüzden bildirim gelmez.' : 'Sıradaki bildirim daha kaydedilemedi. İnternete bağlanıp uygulamayı yeniden aç.';
}
async function hatirlatmaCiz(mesaj = '', hata = false) {
  const kutu = document.getElementById('hatirlatma');
  if (!kutu) return;
  const baslik = '<h3 id="hatirlatmaBaslik">Hatırlatma</h3>';
  if (!hatirlatma.destekVar()) {
    kutu.innerHTML = `${baslik}<p class="soluk kucuk">Uygulamayı ana ekrana ekleyip oradan açınca, programında iş ya da yeniden çözeceğin soru olan günler bildirim alabilirsin.</p>`;
    return;
  }
  const a = await hatirlatma.durum();
  const acik = !!a && hatirlatma.izinli() && !hatirlatma.yarimIstek();
  const samsungda = hatirlatma.samsungMu && kuruluMu();
  kutu.innerHTML = `${baslik}
    <p class="soluk kucuk">Programında iş kalan ya da yeniden çözmen gereken soru olan günler telefonuna bildirim gelir; o günün işlerini saatten önce bitirirsen gelmez. Üst üste üç bildirimde uygulamayı açmazsan durur, açınca yeniden başlar.</p>
    <div class="segment" role="radiogroup" aria-labelledby="hatirlatmaBaslik">
      ${[['', 'Kapalı'], ['1', 'Açık']].map(([k, ad]) => `<button type="button" role="radio" data-hatirlat="${k}" aria-checked="${acik === !!k}">${ad}</button>`).join('')}
    </div>
    ${acik ? `<label class="alan hatirlatma-saat">Saat kaçta?<select>${hatirlatma.SAATLER.map((s) => `<option value="${s}"${s === a.saat ? ' selected' : ''}>${String(s).padStart(2, '0')}.00</option>`).join('')}</select></label>
    <p class="kucuk soluk" id="siradakiBildirim"></p>
    <button class="buton genis" type="button" id="bildirimDene">Deneme bildirimi gönder</button>` : ''}
    <p class="kucuk ${hata ? 'hata' : 'soluk'}" role="status"${mesaj ? '' : ' hidden'}>${esc(mesaj)}</p>
    ${!acik && ((samsungda && !hatirlatma.izinli()) || hatirlatma.yarimIstek()) ? izinYardimi() : ''}`;
  siradakiBildirimYaz(a);
  adresiKopyala(kutu);
  const yap = async (is) => {
    kutu.querySelectorAll('button, select').forEach((x) => { x.disabled = true; });
    const yazi = kutu.querySelector('[role=status]');
    yazi.className = 'kucuk soluk';
    yazi.textContent = hatirlatma.izinli() ? 'Kaydediliyor…' : 'Telefonun izin sorarsa "İzin ver"e dokun.';
    yazi.hidden = false;
    try {
      if (await is() === false) return hatirlatmaCiz('Bildirim izni verilmedi. Aşağıdaki yolu dene.', true);
    } catch (e) {
      console.error(e);
      return hatirlatmaCiz(e.goster ? e.message : 'Kaydedilemedi. İnternetine bakıp yeniden dene.', true);
    }
    await hatirlatmaCiz();
  };
  kutu.querySelectorAll('[data-hatirlat]').forEach((d) => d.addEventListener('click', () => {
    if (!!d.dataset.hatirlat !== acik) yap(() => (acik ? hatirlatma.kapat() : hatirlatma.ac(a?.saat ?? hatirlatma.VARSAYILAN_SAAT)));
  }));
  kutu.querySelector('select')?.addEventListener('change', (e) => yap(() => hatirlatma.ac(Number(e.target.value))));
  kutu.querySelector('#bildirimDene')?.addEventListener('click', async (e) => {
    const yazi = kutu.querySelector('[role=status]');
    e.target.disabled = true;
    yazi.hidden = false;
    yazi.className = 'kucuk soluk';
    yazi.textContent = 'Gönderiliyor, 20 saniye bekle…';
    try {
      yazi.textContent = await hatirlatma.dene()
        ? 'Bildirim bu cihaza ulaştı. Ekranında görmediysen telefonunun Ayarlar, Bildirimler bölümünde Optik Kaydı\'na, listede yoksa kullandığın tarayıcıya (örneğin Samsung Internet) izin ver.'
          + (hatirlatma.samsungMu && kuruluMu() ? ' Yine görünmezse uygulamayı Samsung Internet yerine Chrome\'dan eklemen gerekebilir; önce yedek al.' : '')
        : 'Bildirim 20 saniyede ulaşmadı. Telefonunun Ayarlar, Uygulamalar bölümünde kullandığın tarayıcının pil kullanımını "Kısıtlanmamış" yap, sonra yeniden dene.';
    } catch (err) {
      console.error(err);
      yazi.className = 'kucuk hata';
      yazi.textContent = err.goster ? err.message : 'Deneme bildirimi gönderilemedi. İnternetine bak, biraz sonra yeniden dene.';
    }
    e.target.disabled = false;
  });
}

// Hatırlatmanın günleri. tekrar: yeniden sorulacak sorular, her soru için bir gün; program dondurulduysa dönüş gününden önce olmaz.
// program: seriye sayılan işlerden bitmemişi olan günler { gun, n }; n 0: haftanın "nasıldı?" sorusu
async function hatirlatmaGunleri() {
  const { bugun: simdi, bekleyen } = tekrarListesi(await db.hepsi('sorular'), await tekrarKonulari());
  const { biten, planVar, program, seriGirdisi } = await planOku();
  const enErken = program.donuk ?? bugun();
  const gunler = Array.from({ length: 14 }, (_, i) => gunEkle(bugun(), i));
  const isleri = gunler.map((gun) => ({ gun, n: gununIsleri(seriGirdisi, gun).filter((x) => !biten[x.id]).length })).filter((x) => x.n);
  const soru = program.hafta ? gunEkle(program.hafta.id, 7) : bugun(); // "nasıldı?" günü; sınav haftasında sorulmaz
  if (!planVar && programDurumu(seriGirdisi.kayitlar, biten, soru).haftaSor) isleri.push({ gun: soru, n: 0 });
  return {
    tekrar: [...simdi.map(() => enErken), ...bekleyen.map((x) => calismaGunu(x.sonraki)).map((g) => (g < enErken ? enErken : g))],
    program: isleri,
  };
}

// ---- Gizlilik ----
// Uygulamanın gerçekte yaptığını yazar; dışarıya veri gönderen bir özellik eklenirse burası da değişmeli.
const hesapGorunur = async () => !!(await hesap.durum()) || (!!hesap.GOOGLE_KIMLIK
  && (hesap.HERKESE_ACIK || localStorage.getItem(AI_AYARI) === '1' || !!(await db.ayarGetir('geminiAnahtar'))));

async function gizlilikSayfasi(nereden) {
  // Yeni kullanıcı AI'ı ve otomatik kaydı görmez, burada da yazmaz. Bağlantısı kesilmiş depoda kopya durabileceği için
  // yalnızca şu an açık olana bakılmaz
  const gelismis = !!(await db.ayarGetir('geminiAnahtar')) || !!(await db.ayarGetir('bulut')) || localStorage.getItem(AI_AYARI) === '1';
  const hesapVar = await hesapGorunur();
  const hesapYazisi = !hesapVar ? '' : `
      <h3>Giriş yaparsan</h3>
      <p>Giriş isteğe bağlı, uygulama hesapsız da aynı çalışır. Google'dan yalnızca hesabının numarasını alırız; adını, e-postanı ve şifreni almayız.</p>
      <p>Girince denemelerin, netlerin, eklediğin soruların konuları ve nedenleri, bitirdiğin işler ve yazdığın sonuçları, eklediğin işler, deneme takvimin, haftalık programın, bitirdiğini işaretlediğin konular, hedef netin, günlük paragraf ve problem sonuçların, odak sayacındaki sürelerin ve serin Cloudflare'daki
        sunucumuza kopyalanır. Soru fotoğrafların da belli bir sayıya kadar kopyalanır; dolunca en eskiler sunucudan silinir, cihazında kalır.</p>
      <p>Bu kopyayı kimseyle paylaşmayız, reklam için kullanmayız. Sunucuyu biz yönettiğimiz için kopyaya erişebiliriz.</p>
      <p>Ayarlar'daki <b>Hesabımı sil</b> düğmesi sunucudaki her şeyi siler. Cloudflare'ın kendi yedeğinde birkaç gün daha kalabilir. Çıkış yapmak kopyayı silmez.</p>`;
  const ek = !gelismis ? '' : `
      <h3>Açtıysan: AI analizi</h3>
      <p>Pro halinde çektiğin soru ve sayfa fotoğrafları, sınavın türü ve sorunun yanlış mı boş mu olduğu Google'ın Gemini servisine
        gönderilir. Ücretsiz kotada Google bunları ürünlerini geliştirmek için kullanabilir, çalışanları inceleyebilir.</p>
      <h3>Açtıysan: otomatik kayıt</h3>
      <p>Denemelerin ve fotoğrafların kendi GitHub hesabındaki gizli depoya kopyalanır. Burada silmek ya da bağlantıyı kesmek
        oradaki kopyayı silmez; onun için depoyu GitHub'dan da sil.</p>`;
  ustCubuk('Gizlilik', nereden === 'tanitim' ? '#/hosgeldin' : '#/ayarlar');
  ana.innerHTML = `<section class="kutu gizlilik">
      <p><b>Kısaca: ${hesapVar ? 'Denemelerin, netlerin ve fotoğrafların bu cihazda durur. Giriş yapmadıkça bize gelmez.' : 'üyelik yok. Denemelerin, netlerin ve fotoğrafların bu cihazda durur, bize gelmez.'}${gelismis ? ' Sonradan açılan iki özellik aşağıda ayrıca yazıyor.' : ''}</b></p>
      <h3>Neler kaydedilir?</h3>
      <p>Girdiğin denemeler, eklediğin soru fotoğrafları, seçtiğin konular, deneme takvimin, haftalık programın, bitirdiğini işaretlediğin konular, hedef netin, günlük paragraf ve problem sonuçların, odak sayacındaki derslerin ve süreleri, programını hangi günler bitirdiğin (serin) ve ayarların. Hepsi bu cihazdaki tarayıcının içinde saklanır.</p>
      <h3>Kim görebilir?</h3>
      <p>${hesapVar ? 'Giriş yapmadıysan denemelerini' : 'Denemelerini'}, netlerini, konularını ve fotoğraflarını biz göremeyiz. Reklam ve seni izleyen bir araç yok. Bu cihazı kullanan başka biri uygulamayı açarsa kayıtlarını görebilir.</p>
      <h3>Cihazından ne çıkar?</h3>
      <p>Netlerini, optik kartını, deneme özetini ya da yedek dosyanı paylaşırsan o çıkar. Deneme özetinde konuların ve soruların neden kaçtığı da yazar.</p>
      <p>Kaç kişinin kullandığını bilmek için uygulama bize şunları sayı olarak bildirir: ilk kez açıldı, bu ay açıldı, ilk deneme girildi,
        üçüncü deneme girildi. Kim olduğun, netin ya da konuların gitmez; bizde yalnızca o günün toplamı durur.</p>
      <p>Uygulamadan bize yazarsan yazdığın metin, tarih ve uygulamanın sürümü gelir, adın gelmez. Yazına adını ya da numaranı ekleme. Yazılar biz silene kadar durur; hangisinin senin olduğunu bilemeyiz.
        Bir hata ekranında <b>Bize bildir</b>'e basarsan hatanın yazısı, hangi sayfada çıktığı, uygulamanın sürümü ve tarayıcının adıyla sürümü (telefonunun modeli de yazabilir) gelir. Instagram'dan yazarsan mesajın hesabınla gelir.</p>
      <p>Hatırlatmayı açarsan telefonunun bildirim adresi, seçtiğin saat ve sıradaki bildirimin günü sunucumuza yazılır (deneme bildirimi istersen yalnızca adres gider); kaç işin ya da sorun olduğu,
        konuların yazılmaz. Bildirim, tarayıcının sahibi olan şirketin (Google, Apple, Mozilla ya da Microsoft) üzerinden gelir. Kapatınca sunucudan silinir; uygulamayı hiç açmazsan üçüncü bildirimden sonra da silinir. Kapattığın an internetin yoksa sıradaki bildirim denemesinde silinir.</p>
      <p>Bunlar Cloudflare'daki küçük sunucumuza gider. Bağlanırken IP adresin Cloudflare'a ulaşır
        (<a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener">gizlilik metni</a>); biz onu yalnızca art arda gelen istekleri sınırlamak için o an kullanırız, kaydetmeyiz.</p>
      <p>Site GitHub'da duruyor. Uygulama açılırken IP adresin gibi bağlantı bilgileri, her sitede olduğu gibi, barındıran şirkete
        (<a href="https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement" target="_blank" rel="noopener">GitHub'ın gizlilik metni</a>) ulaşır.</p>
      ${hesapYazisi}${ek}
      <h3>Kim sorumlu?</h3>
      <p>Bize gelen bilgilerden veri sorumlusu olarak Mustafa Çetinkaya sorumludur.</p>
      <h3>Neden ve neye dayanarak?</h3>
      <p>Bunlar sen uygulamayı kullanırken internet üzerinden, otomatik olarak gelir. Kişisel Verilerin Korunması Kanunu'ndaki (KVKK) dayanağı:</p>
      <ul>
        <li>Hatırlatma${hesapVar ? ' ve hesap' : ''}: senin açtığın hizmeti verebilmek (madde 5/2-c).</li>
        <li>Kullanan sayısı, bize yazdıkların ve bağlantı bilgin: uygulamayı düzeltmek ve sunucuyu korumak için meşru menfaatimiz (madde 5/2-f).</li>
      </ul>
      <p>Hiçbirini satmayız, reklam için kullanmayız. Yalnızca yukarıda adı geçen şirketlere, siteyi, sunucuyu ve bildirimi çalıştırmak için gider. Bu şirketlerin sunucuları yurt dışındadır.</p>
      <h3>Hakların</h3>
      <p>KVKK'nın 11. maddesine göre verinin işlenip işlenmediğini, ne için kullanıldığını ve yurt içinde ya da dışında kime gittiğini sorabilirsin. Yanlışsa düzeltilmesini, gerekmiyorsa silinmesini ve bunun verinin gittiği yerlere de bildirilmesini isteyebilirsin.
        Yalnızca otomatik bir incelemeyle aleyhine çıkan sonuca itiraz edebilir, kanuna aykırı kullanımdan zarar gördüysen zararının giderilmesini isteyebilirsin.</p>
      <p>Başvurunu en geç 30 gün içinde, ücretsiz cevaplarız. Cevabı yeterli bulmazsan Kişisel Verileri Koruma Kurulu'na şikâyet edebilirsin.</p>
      <h3>Nasıl silerim?</h3>
      <p>Bir denemeyi Düzenle ekranının altından, hepsini Ayarlar'daki <b>Bütün verilerimi sil</b>'den silersin. Yedeğin yoksa geri gelmez.</p>
      <h3>Sorun ya da başvuru</h3>
      <p>Verilerinle ilgili bir isteğin varsa <a href="mailto:optikkaydi@gmail.com">optikkaydi@gmail.com</a> adresine yaz. Başka bir sorun için Instagram'da <a href="${GERI_BILDIRIM}" target="_blank" rel="noopener">@optikkaydi</a> hesabına da yazabilirsin.</p>
      <p class="soluk kucuk">Son değişiklik: 30 Aralık 2026</p>
    </section>`;
}

// Ayarlar'daki dokunulan satır: ad, altında kısa açıklama, sağda ok
const ayarSatiri = (ad, alt = '') => `<span><b>${ad}</b>${alt}</span>${simge('sag')}`;

async function kayitliYazisi() {
  const [denemeSayisi, soruSayisi] = [(await db.hepsi('denemeler')).length, (await db.hepsi('sorular')).length];
  return denemeSayisi || soruSayisi ? `${[denemeSayisi && `${denemeSayisi} deneme`, soruSayisi && `${soruSayisi} soru`].filter(Boolean).join(' ve ')} bu cihazda kayıtlı.` : 'Girdiğin her şey bu cihazda saklanır.';
}

async function ayarlarSayfasi() {
  const denemeSayisi = (await db.hepsi('denemeler')).length;
  const b = await db.ayarGetir('bulut');
  // Gemini ve GitHub yeni kullanıcıya görünmez; kurmuş olan ya da sürüm yazısına 7 kez dokunan görür
  const gelismis = !!(await db.ayarGetir('geminiAnahtar')) || localStorage.getItem(AI_AYARI) === '1' || !!b;

  ustCubuk('Ayarlar');
  const hesapKutu = (await hesapGorunur()) ? '<section class="kutu" id="hesapKutu"></section>' : '';
  const gorunum = `
    <section class="kutu">
      <h3 id="temaBaslik">Tema</h3>
      <div class="segment" role="radiogroup" aria-labelledby="temaBaslik">
        ${[['', 'Otomatik'], ['acik', 'Açık'], ['koyu', 'Koyu']].map(([k, ad]) =>
          `<button type="button" role="radio" data-tema-sec="${k}">${ad}</button>`).join('')}
      </div>
      <p class="soluk kucuk" id="temaNot"></p>
    </section>`;
  const hatirlatmaKutusu = hatirlatmaOlur() ? '<section class="kutu" id="hatirlatma"></section>' : '';
  const veriler = `
    <section class="kutu">
      <h3>Verilerin</h3>
      <p class="soluk kucuk"><span id="kayitli">${await kayitliYazisi()}</span> <span id="veriYeri"></span></p>
      <div class="ayar-liste">
        <button class="ayar-satir" type="button" id="yedekAl">${ayarSatiri('Yedek al', '<small id="sonYedek"></small>')}</button>
        <label class="ayar-satir">${ayarSatiri('Yedekten geri yükle', '<small>Daha önce aldığın yedek dosyasını seç</small>')}
          <input type="file" id="yedekDosya" accept="application/json,.json" class="gizli-dosya">
        </label>
        <button class="ayar-satir tehlike" type="button" id="hepsiniSil" aria-expanded="false" aria-controls="silOnay">${ayarSatiri('Bütün verilerimi sil')}</button>
      </div>
      <p class="kucuk" id="yedekMesaj" role="status" hidden></p>
      <div id="silOnay" hidden>
        <p id="silMetin"></p>
        <div class="satir">
          <button class="buton" type="button" id="silVazgec">Vazgeç</button>
          <button class="buton tehlike" type="button" id="silEvet">Hepsini sil</button>
        </div>
      </div>
    </section>`;
  const hakkinda = `
    <section class="kutu ayar-liste">
      <a class="ayar-satir" href="#/gizlilik">${ayarSatiri('Gizlilik', '<small>Neler kaydedilir, kim görebilir</small>')}</a>
      ${gelismis ? `<a class="ayar-satir" href="#/ayarlar/gelismis">${ayarSatiri('Geliştirici ayarları',
        `<small>${b?.cakisma || b?.hata ? 'Otomatik kayıtta sorun var' : 'Pro / Ücretsiz, Gemini, GitHub'}</small>`)}</a>` : ''}
    </section>`;
  ana.innerHTML = hesapKutu + kurulumAlani() + gorunum + hatirlatmaKutusu + veriler + geriBildirimKutusu(true) + hakkinda
    + `<p class="surum">Optik Kaydı, sürüm ${SURUM}</p>`;
  let dokunma = 0;
  ana.querySelector('.surum').addEventListener('click', () => {
    if (++dokunma < 7) return;
    yerelYaz(AI_AYARI, '1');
    yonlendir();
  });
  geriBildirimBagla(denemeSayisi);
  kurulumCiz();
  temaSecimi();
  hatirlatmaCiz();
  sonYedegiYaz();
  hesapCiz();
  yedekDugmeleri();
  silDugmeleri();
}

// Hesaptaki kopyadan söz eden iki yazı; hesap açılınca, kapanınca ya da silinince yenilenir
async function kopyaYazilari() {
  const h = await hesap.durum();
  const b = await bulut.durum();
  const [yer, metin] = ['veriYeri', 'silMetin'].map((id) => document.getElementById(id));
  if (!yer) return;
  const hesapta = h?.oturum && h.gonderilen && !h.soru && !h.hata;
  yer.textContent = hesapta ? 'Denemelerin hesabında da duruyor.'
    : 'Tarayıcının verilerini silersen ya da telefon değiştirirsen kaybolur; ara sıra yedek al.';
  metin.innerHTML = `Denemelerin, soruların, fotoğrafların, programın ve ayarların bu cihazdan silinir. Geri getirilemez; istersen önce yedek al.${
    h?.oturum ? ` Hesabından da çıkılır.${hesapta ? ' Hesabındaki kopya durur; onu da silmek istiyorsan önce yukarıdan <b>Hesabımı sil</b>.' : ''}` : ''}${
    b?.gonderilen && !b.hata && !b.cakisma ? ' GitHub\'daki kopya durur.' : ''}`;
}
window.addEventListener('hesap', kopyaYazilari);
window.addEventListener('bulut', kopyaYazilari);

function silDugmeleri() {
  kopyaYazilari();
  const ac = document.getElementById('hepsiniSil');
  const onay = document.getElementById('silOnay');
  const goster = (acik) => {
    onay.hidden = !acik;
    ac.setAttribute('aria-expanded', String(acik));
    if (acik) onay.scrollIntoView({ block: 'nearest' });
  };
  ac.addEventListener('click', () => goster(onay.hidden));
  document.getElementById('silVazgec').addEventListener('click', () => goster(false));
  document.getElementById('silEvet').addEventListener('click', async () => {
    const dugmeler = onay.querySelectorAll('button');
    dugmeler.forEach((d) => (d.disabled = true));
    try {
      // Önce bağlantılar kesilir: silinenler hesaptaki ve GitHub'daki kopyadan da silinmesin
      const [girili, bagli] = [!!(await hesap.durum())?.oturum, !!(await bulut.durum())];
      if (girili) await hesap.esitle();
      if (bagli) await bulut.esitle();
      const [h, b] = [await hesap.durum(), await bulut.durum()];
      const gitmeyen = [girili && (h?.hata || h?.soru || !h?.gonderilen) && 'hesabına', bagli && (b?.hata || b?.cakisma || !b?.gonderilen) && 'GitHub\'a'].filter(Boolean);
      if (gitmeyen.length && !confirm(`Bu cihazdakiler ${gitmeyen.join(' ve ')} gönderilemedi, silersen kaybolabilir. Yine de silinsin mi?`)) {
        dugmeler.forEach((d) => (d.disabled = false));
        return;
      }
      if (h?.oturum) await hesap.cikis();
      if (bagli) await bulut.baglantiyiKes();
      await hatirlatma.kapat().catch((e) => console.warn(e));
      await db.herSeyiSil();
      [TASLAK, PROGRAM_TASLAK, TANITIM, GERI_BILDIRIM_SORULDU, AI_AYARI, UCRETSIZ_DENE, 'testTuru'].forEach((k) => localStorage.removeItem(k));
      history.replaceState(null, '', './');
      location.reload(); // bellekte kalan hiçbir şey geri yazılmasın
    } catch (err) {
      yazilamadi(dugmeler, onay, err, 'Silinemedi');
    }
  });
}

// Pro / Ücretsiz, GitHub'a otomatik kayıt ve Gemini anahtarı: yalnızca kurmuş olan ya da 7 dokunuşla açan görür
async function gelismisSayfasi() {
  const anahtar = (await db.ayarGetir('geminiAnahtar')) ?? '';
  const model = (await db.ayarGetir('geminiModel')) ?? VARSAYILAN_MODEL;
  const isaretModeli = (await db.ayarGetir('isaretModeli')) ?? ISARET_VARSAYILAN;
  const ayirma = await db.ayarGetir('soruAyirma');
  const acildi = localStorage.getItem(AI_AYARI) === '1';
  if (!anahtar && !acildi && !(await db.ayarGetir('bulut')) && !(await planBekliyor())) return location.replace('#/ayarlar');

  ustCubuk('Geliştirici ayarları', '#/ayarlar');
  ana.innerHTML = `
    <section class="kutu">
      <h3 id="halBaslik">Hangi hali denensin?</h3>
      <div class="segment" role="radiogroup" aria-labelledby="halBaslik" id="hal">
        ${[['', "Pro (AI'lı)"], ['1', 'Ücretsiz']].map(([k, ad]) =>
          `<button type="button" role="radio" data-hal="${k}" aria-checked="${k === (localStorage.getItem(UCRETSIZ_DENE) ?? '')}">${ad}</button>`).join('')}
      </div>
      <p class="soluk kucuk">Denemelerin ikisinde de aynı kalır, anahtarın silinmez. Pro için aşağıda Gemini anahtarı kayıtlı olmalı.</p>
    </section>
    <section class="kutu ayar-liste"><a class="ayar-satir" href="#/ozet/yil">${ayarSatiri('Yıl özetini gör', '<small>Herkese sınavdan önceki hafta açılır</small>')}</a></section>
    <section class="kutu" id="bulutKutu"></section>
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
      <p class="kucuk" id="anahtarMesaj" role="status" hidden></p>
      <p class="soluk kucuk">Anahtar yalnızca bu cihazda saklanır, yedek dosyasına yazılmaz.</p>

      <details class="gelismis">
        <summary>AI seçenekleri <span class="soluk">(değiştirmen gerekmez)</span></summary>
        <label class="alan">Konu analizi
          <select id="model" data-ayar="geminiModel"></select>
        </label>
        <label class="alan">Sayfadaki soruları kim ayırsın
          <select id="soruAyirma">
            <option value="ben">Kendim kutuyla keserim</option>
            <option value="ai"${ayirma === 'ai' ? ' selected' : ''}>AI ayırsın</option>
          </select>
        </label>
        <label class="alan">AI ayırırsa kullanılacak model
          <select id="isaretModeli" data-ayar="isaretModeli"></select>
        </label>
        <p class="soluk kucuk" id="modelAciklama">
          Konu analizi soru başına 1 istek harcar, onu kotası bol olan Flash Lite yapar. Soruları AI ayırırsa sayfa başına
          1 istek de güçlü modelden (Flash) gider; onun günlük kotası biterse o gün soruları da Lite ayırır.
        </p>
        <span class="basari kucuk" id="modelMesaj" hidden>Kaydedildi</span>
      </details>
    </section>
    ${acildi && !anahtar ? '<button class="buton genis" type="button" id="gelismisKapat">Bu sayfayı yeniden gizle</button>' : ''}`;
  document.getElementById('hal')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-hal]');
    if (!b) return;
    if (b.dataset.hal) yerelYaz(UCRETSIZ_DENE, '1');
    else localStorage.removeItem(UCRETSIZ_DENE);
    document.querySelectorAll('#hal [data-hal]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
  });
  document.getElementById('gelismisKapat')?.addEventListener('click', () => {
    localStorage.removeItem(AI_AYARI);
    localStorage.removeItem(UCRETSIZ_DENE);
    location.replace('#/ayarlar');
  });
  bulutCiz();
  aiAyarlari(anahtar, model, isaretModeli);
}

function aiAyarlari(anahtar, model, isaretModeli) {
  const anahtarKutu = document.getElementById('anahtar');
  document.getElementById('goster').addEventListener('click', (e) => {
    const gizli = anahtarKutu.type === 'password';
    anahtarKutu.type = gizli ? 'text' : 'password';
    e.target.textContent = gizli ? 'Gizle' : 'Göster';
  });

  // Model listeleri: başta önerilen, ardından anahtarın erişebildiği modeller (Flash'lar önce).
  const secimler = [
    { kutu: document.getElementById('model'), secili: model,
      oneri: { ad: VARSAYILAN_MODEL, baslik: 'Önerilen: en yeni Flash Lite (otomatik)' } },
    { kutu: document.getElementById('isaretModeli'), secili: isaretModeli,
      oneri: { ad: ISARET_VARSAYILAN, baslik: 'Önerilen: en yeni Flash (otomatik)' } },
  ];
  function modelleriCiz(modeller = []) {
    for (const s of secimler) {
      const liste = [s.oneri, ...modeller.filter((m) => m.ad !== s.oneri.ad)];
      if (!liste.some((m) => m.ad === s.secili)) liste.push({ ad: s.secili, baslik: s.secili });
      s.kutu.innerHTML = liste.map((m) =>
        `<option value="${esc(m.ad)}"${m.ad === s.secili ? ' selected' : ''}>${esc(m.baslik)}</option>`).join('');
    }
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
      anahtarDurumu(localStorage.getItem(UCRETSIZ_DENE) ? 'Anahtar çalışıyor. AI için yukarıdan Pro\'yu seç.'
        : 'Anahtar çalışıyor. AI analizi kullanıma hazır.', 'basari');
    } catch (err) {
      anahtarDurumu(err instanceof AiHatasi ? err.message : 'Anahtar denenemedi.', 'hata');
    }
  }

  const kaydetDugme = document.getElementById('ayarKaydet');
  kaydetDugme.addEventListener('click', async () => {
    kaydetDugme.disabled = true;
    await db.ayarKaydet('geminiAnahtar', anahtarKutu.value.trim());
    localStorage.removeItem(AI_AYARI); // bölüm artık anahtara bağlı; anahtar silindiyse bir dahaki açılışta görünmez
    await anahtariDene(false);
    kaydetDugme.disabled = false;
  });

  const kaydedildi = () => {
    const m = document.getElementById('modelMesaj');
    m.hidden = false;
    setTimeout(() => (m.hidden = true), 2000);
  };
  for (const s of secimler) {
    s.kutu.addEventListener('change', async () => {
      s.secili = s.kutu.value;
      await db.ayarKaydet(s.kutu.dataset.ayar, s.secili);
      kaydedildi();
    });
  }
  document.getElementById('soruAyirma').addEventListener('change', async (e) => {
    await db.ayarKaydet('soruAyirma', e.target.value);
    kaydedildi();
  });

  if (anahtar) anahtariDene(true);
}

function yedekDugmeleri() {
  const yedekMesaj = document.getElementById('yedekMesaj');
  function mesaj(metin, hata = false) {
    yedekMesaj.textContent = metin;
    yedekMesaj.className = 'kucuk ' + (hata ? 'hata' : 'basari');
    yedekMesaj.hidden = false;
  }

  document.getElementById('yedekAl').addEventListener('click', async () => {
    const dugme = document.getElementById('yedekAl');
    dugme.disabled = true;
    mesaj('Yedek hazırlanıyor…');
    let yedek;
    try {
      yedek = await db.yedekDosyasi();
    } catch (err) {
      mesaj('Yedek hazırlanamadı: ' + err.message, true);
      return;
    } finally {
      dugme.disabled = false;
    }
    const url = URL.createObjectURL(yedek.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `optik-kaydi-yedek-${bugun()}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    // Telefonda indirme yavaş başlayabilir; adresi hemen bırakma
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    // Tarayıcı dosyanın gerçekten kaydedildiğini söylemez: tarihi ancak öğrenci dosyayı görünce yazarız, yoksa 14 günlük uyarı boşuna susar
    const zaman = new Date().toISOString();
    mesaj(`Dosya hazırlandı: ${yedek.denemeSayisi} deneme ve ${yedek.soruSayisi} soru.${
      yedek.okunamayan ? ` ${yedek.okunamayan} sorunun fotoğrafı okunamadı, o sorular fotoğrafsız yazıldı.` : ''}`);
    yedekMesaj.insertAdjacentHTML('beforeend', `<span class="yedek-soru"><b>${esc(a.download)}</b> telefonunun İndirilenler klasöründe mi? Bakmadan "Evet" deme.
      <span class="satir"><button class="buton" type="button" data-indi="1">Evet, orada</button><button class="buton" type="button" data-indi="">Hayır</button></span></span>`);
    yedekMesaj.querySelectorAll('[data-indi]').forEach((d) => d.addEventListener('click', async () => {
      if (!d.dataset.indi) {
        return mesaj(`Yedek alınmadı sayıldı. Telefonunda yer olduğuna bak, sonra yeniden dene.${icTarayici ? ' Bu tarayıcı dosya indiremiyor olabilir; siteyi Chrome ya da Safari\'de aç.' : ''}`, true);
      }
      try {
        await db.ayarKaydet('sonYedek', zaman);
      } catch (err) {
        return mesaj('Yedeğin duruyor ama tarihi yazılamadı: ' + err.message, true);
      }
      mesaj('Yedeğin alındı. Dosyayı bilgisayarına ya da Drive\'a da koyarsan telefonun kaybolsa bile durur.');
      sonYedegiYaz();
    }));
  });

  document.getElementById('yedekDosya').addEventListener('change', async (e) => {
    const dosya = e.target.files[0];
    e.target.value = '';
    if (!dosya) return;
    try {
      mesaj('Dosya okunuyor…');
      const veri = await db.yedekOku(dosya);
      db.yedekDenetle(veri); // yanlış dosyada soru sorulmadan söylensin
      const n = veri.denemeler.length;
      const girili = !!(await hesap.durum())?.oturum;
      if (girili) await hesap.esitle(); // yerine yenisi gelmeden son değişiklikler hesaba gitsin
      const gitmeyen = girili && (await hesap.durum())?.hata ? ' Bu cihazda olup hesabına henüz gitmeyen değişiklikler silinecek.' : '';
      if (!confirm(girili ? `Yedekteki ${n} deneme hesabındakilerle birleşecek.${gitmeyen} Devam edilsin mi?`
        : `Bu cihazdaki denemelerin yerine yedekteki ${n} deneme gelecek. Devam edilsin mi?`)) return mesaj('Vazgeçtin, bir şey değişmedi.');
      await hesap.kayitDegisirken(() => db.yedektenYukle(veri));
      hesap.esitle();
      mesaj(await planBekliyor() ? 'Yedek geri yüklendi. Koç planın yedeğe girmez, GitHub\'ı bağlayınca gelir.' : 'Yedek geri yüklendi.');
      sahipsizYarimlariSil().catch((err) => console.error(err)).then(bugunRozeti);
      kayitliYazisi().then((yazi) => { const yer = document.getElementById('kayitli'); if (yer) yer.textContent = yazi; });
    } catch (err) {
      mesaj(err instanceof SyntaxError ? 'Dosya okunamadı.' : err.message, true);
    }
  });
}

// ---- Başlat ----

const kullanimiSay = () => db.hepsi('denemeler').then((d) => say(bugun(), d.length)).catch(() => {});

// Denemesi silinmiş (ya da yedekten yüklenince gitmiş) yarım fotoğraflar yer kaplamasın
async function sahipsizYarimlariSil() {
  for (const y of await db.yarimlar()) {
    if (y.denemeId !== TEST && !(await db.getir('denemeler', y.denemeId))) await db.yarimSil(y.id);
  }
}

window.addEventListener('hashchange', () => {
  // Telefonda kaydırarak geri gidilince büyük fotoğraf ve kart yeni sayfanın üstünde kalmasın. Kesme ekranı kalır: çizilen kutular kaybolmasın
  document.querySelectorAll('dialog.buyuk-foto, dialog.kart-ekrani, dialog.seri-kutla').forEach((x) => x.close());
  yonlendir();
});
const giris = hesap.donusuOku(); // Google'dan dönüldüyse Ayarlar açılır
// Planı olan kullanıcı uygulamayı açınca önce bugünün işlerini görür; olmayan denemelerini
const acilis = !location.hash && await planOku().catch(() => null);
if (acilis && (acilis.yapilacak.length || acilis.program.haftaSor)) history.replaceState(null, '', '#/bugun');
// Adres uygulamanın içinden kopyalanmış olabilir (#/bugun gibi); verisi olmayan cihazda yine tanıtım açılır
else if (!giris && !location.hash.startsWith('#/gizlilik') && await ilkAcilisMi().catch(() => false)) history.replaceState(null, '', '#/hosgeldin');
// İzin sorusu uygulamayı baştan başlattıysa öğrenci kaldığı yere, Ayarlar'a döner
const izinYarim = hatirlatma.yeniYarim();
if (izinYarim) history.replaceState(null, '', '#/ayarlar');
await db.eskiHatalariCevir().catch(() => {});
await sahipsizYarimlariSil().catch((e) => console.error(e));
yonlendir();
bulut.baslat();
hesap.baslat(bosta);
hatirlatma.baslat(hatirlatmaGunleri, siradakiBildirimYaz);
if (izinYarim) {
  hatirlatma.yarimiBitir().catch((e) => console.warn(e)).then(() => cizimSirasi).then(() => hatirlatmaCiz())
    .then(() => document.getElementById('hatirlatma')?.scrollIntoView({ block: 'center' }));
}
if (giris) hesap.girisBitir(giris);
else hesap.esitle();
kullanimiSay();
import('./kart.js').catch(() => {}); // şimdiden alınır: uygulama açıkken yeni sürüm inerse onun kart.js'i eskisiyle karışmasın

// Tarayıcıdan verileri kalıcı saklamasını iste: yer azalınca IndexedDB kendiliğinden silinmesin.
// (Ana ekrana eklenmiş uygulamada genelde sessizce onaylanır; onaylanmasa da uygulama çalışır.)
navigator.storage?.persisted?.().then((kalici) => kalici || navigator.storage.persist()).catch(() => {});

if ('serviceWorker' in navigator) {
  let dokunuldu = false; // userActivation eski iPhone'larda yok
  let acildi = performance.timeOrigin;
  let gizlendi = Infinity;
  for (const olay of ['pointerdown', 'keydown']) addEventListener(olay, () => { dokunuldu = true; }, { capture: true });
  // Yeni sürüm arkada indi. Uygulama daha yeni açıldıysa ve bir şeye dokunulmadıysa hemen ona geçilir; yoksa sonraki açılışta
  const yeniyeGec = async () => {
    const no = Number(SURUM.split('.')[1]); // 1.99 → yks-analiz-v99
    const eskiyim = (await caches.keys()).some((ad) => Number(ad.match(/^yks-analiz-v(\d+)$/)?.[1]) > no);
    if (eskiyim && !giris && Date.now() - acildi < 20000 && !dokunuldu && !geriBildirimYazisi && bosta()) location.reload();
  };
  navigator.serviceWorker.addEventListener('controllerchange', yeniyeGec);
  // Hiç kapatılmayan uygulama: uzun süre arkada kaldıysa dönüş, yeni açılış sayılır.
  // Kısa gidişler sayılmaz: kameradan ya da galeriden dönerken yenilenirse seçilen fotoğraf kaybolur
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'hidden') {
      gizlendi = Date.now();
      return;
    }
    if (Date.now() - gizlendi < 30 * 60000) return;
    acildi = Date.now();
    dokunuldu = false;
    yeniyeGec(); // dokunulduğu için geçilmemiş sürüm hazır olabilir
    (await navigator.serviceWorker.getRegistration())?.update().catch(() => { /* internet yok */ });
  });
  // Bildirime dokunuldu, uygulama zaten açıktı: yazılan bir şey ya da açık pencere yoksa Tekrar ya da Bugün açılır
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data === 'hatirlatma-geldi' && document.visibilityState === 'visible') hatirlatma.yenile();
    if (['tekrar', 'bugun'].includes(e.data) && !['yeni', 'duzenle', 'program', 'gunluk', 'ekstra', 'takvim', 'nedenler'].includes(acikSayfa())
      && !document.querySelector('dialog[open], .gorev-sonuc, .siralama-mini, .elle-form:not([hidden])') && !document.activeElement?.matches('input, textarea, select')) location.hash = `#/${e.data}`;
  });
  navigator.serviceWorker.register('sw.js').catch(() => { /* yerelde http ile çalışırken olmayabilir */ });
}
