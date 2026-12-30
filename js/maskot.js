// Serinin ateşi ve maskot: çizimleri ve gün bitince açılan tam ekran sahne. Hareketler style.css'te ("Seri: maskot ve ateş")

// Seri uzadıkça ateş değişir: [kaçıncı günden, üst renk, alt renk, içi, kıvılcım sayısı]. Yalnızca görünüş, ateşe bağlı bir özellik yok
export const ATESLER = [[1, '#bcd0ff', '#8fb0ff', '#f1f5ff', 0], [3, '#8db2ff', '#5484ff', '#e3ecff', 0], [7, '#5b9bff', '#1c5cff', '#cfe6ff', 0],
  [14, '#4fd0ff', '#1c5cff', '#e2f8ff', 1], [30, '#3f8bff', '#1a2fd0', '#8fe6ff', 2], [100, '#a58bff', '#3a2be0', '#d3f3ff', 3]];
const KIVILCIM = [[20.6, 6.2, 1.3], [3.4, 7.4, 1.1], [18.2, 2.4, .9]];
const DIS = 'M12.300 1.800c.9 0 1.500.5 2 1.200 1.700 2.500 5.700 5.900 5.700 11.200a8 8 0 0 1-16 0c0-2.400.8-4.300 1.900-5.700.7-.9 1.900-.7 2.300.3.2.5.4.9.7 1.200.7-2.300.9-4.400 1.500-6.500.3-1 .9-1.700 1.900-1.700Z';
const IC = 'M12 11.400c.6 0 1 .3 1.300.8.9 1.300 2.500 2.600 2.500 4.700a3.800 3.800 0 0 1-7.600 0c0-2.100 1.600-3.400 2.500-4.700.3-.5.7-.8 1.300-.8Z';

const atesSirasi = (sayi) => Math.max(0, ATESLER.filter(([gun]) => sayi >= gun).length - 1);

function atesCiz(sayi, gulen = false) {
  const sira = atesSirasi(sayi);
  const [, ust, alt, ic, kivilcim] = ATESLER[sira];
  return `<g transform="translate(62 56) scale(6.25)"><g class="a-sonuk"><path d="${DIS}"/><path d="${IC}"/></g>
    <g class="a-yanik"><linearGradient id="ates${sira}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ust}"/><stop offset="1" stop-color="${alt}"/></linearGradient>
      <g class="a-govde"><path fill="url(#ates${sira})" d="${DIS}"/><path fill="${ic}" d="${IC}"/>${gulen ? '<path class="a-yuz" d="M9.700 16.300q.75-1.100 1.500 0M12.800 16.300q.75-1.100 1.500 0M11.200 17.900q.8.8 1.600 0"/>' : ''}</g>
      ${KIVILCIM.slice(0, kivilcim).map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${ust}"/>`).join('')}</g></g>`;
}

// Maskot (optik kâğıdı) ve ateşi. Ateş ortada büyük ya da maskotun elinde küçük durur (.maskotlu); .sonuk: bugünün programı daha bitmedi,
// .sevincli: bitti. Maskotun üzülen hali bilerek yok.
// Ateş, kolun hareketini aynen izlesin diye aynı kapların içinde ayrıca çizilir: maskot saklanınca o kalır.
// tutusur: tam ekran sahnede maskotun korkan yüzü, elinden koluna ve kâğıdına yayılan ateş; kâğıdın biçimini donustur() ateşinkine çevirir
const KAGIT = 'M66 44h84l24 24v138H66z';
// Yayılan ateşin dalgalı kenarı: merkezden dilim dilim
const CEPHE = Array.from({ length: 13 }, (_, i) => [[(i + .5) * 27.7, i % 2 ? 128 : 114], [(i + 1) * 27.7, 92]].map(([a, u]) => `${Math.round(u * Math.cos(a * Math.PI / 180))} ${Math.round(u * Math.sin(a * Math.PI / 180))}`))
  .reduce((yol, [uc, dip]) => `${yol}Q${uc} ${dip}`, 'M92 0');
const SON = [35.75, 29.6, 8.4375]; // tam ekrandaki büyük ateşin yeri ve boyu; style.css'teki ".seri-kutla .m-ates" ve --b ile aynı yer
export function sahneCiz(sayi, tutusur = false) {
  const sira = atesSirasi(sayi);
  const balon = [0, 1, 2].flatMap((s) => [0, 1, 2, 3].map((i) => `<circle cx="${88 + i * 20}" cy="${140 + s * 20}" r="6"${i === [1, 3, 0][s] ? ' fill="#1c5cff" stroke="#1c5cff"' : ''}/>`)).join('');
  return `<svg class="sahne" viewBox="0 0 230 234" aria-hidden="true"><g transform="translate(-22 -14)">
    <g class="m-saklan" fill="none" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">
      <ellipse class="m-golge" cx="120" cy="244" rx="46" ry="5" fill="currentColor"/>
      <g class="m-boy" stroke="currentColor"><path class="m-bacak m-sol" d="M104 204v34h-12"/><path class="m-bacak m-sag" d="M136 204v34h12"/>
        <g class="m-govde"><path class="m-kol-sol" d="M66 146q-18 14-14 36"/><path class="m-kol-sag" d="M174 146q20 4 30-18"/>
          <g stroke="#10182b"><path class="m-bicim m-cizgi" fill="#fff" d="${KAGIT}"/><path class="m-kat" fill="#8fb0ff" d="M150 44v24h24z"/><g stroke-width="4">${balon}</g>
            <g class="m-yuz"><path stroke-width="12" d="M101 93h.1M135 93h.1"/><path d="M108 109q10 8 20 0"/></g>
            <g class="m-yuz-sevinc"><path d="M93 96q8-12 16 0M127 96q8-12 16 0"/><path fill="#10182b" d="M106 109h24q-2 14-12 14t-12-14z"/></g>
            ${tutusur ? `<clipPath id="kagitKirp"><path class="m-bicim" d="${KAGIT}"/></clipPath>
            <g clip-path="url(#kagitKirp)" stroke="none"><g transform="translate(174 146)"><path class="m-cephe" fill="${ATESLER[sira][3]}" d="${CEPHE}Z"/><path class="m-cephe m-ardi" fill="url(#ates${sira})" d="${CEPHE}Z"/></g></g>
            <path class="m-bicim m-ton" stroke="none" fill="url(#ates${sira})" d="${KAGIT}"/>
            <g stroke="none" transform="translate(${SON[0]} ${SON[1]}) scale(${SON[2]})"><path class="m-oz" fill="${ATESLER[sira][3]}" d="${IC}"/></g>
            <g class="m-yuz-korku" stroke-width="4"><circle cx="101" cy="92" r="11" fill="#fff"/><circle cx="135" cy="92" r="11" fill="#fff"/><g class="m-bebek" fill="#10182b" stroke="none"><circle cx="101" cy="92" r="4"/><circle cx="135" cy="92" r="4"/></g>
              <path stroke-width="5" d="M90 74l12-5M146 74l-12-5"/><ellipse cx="118" cy="117" rx="6" ry="8" fill="#10182b"/></g>` : ''}</g>
          ${tutusur ? `<g class="m-kol-yan" stroke-linecap="round"><path pathLength="1" stroke="url(#ates${sira})" stroke-width="17" d="M205 127q-11 23-31 19"/><path pathLength="1" stroke="${ATESLER[sira][3]}" d="M205 127q-11 23-31 19"/></g>` : ''}</g></g></g>
    <g class="m-boy"><g class="m-govde"><g class="m-kol-sag"><g class="m-gecik"><g class="m-ates">${atesCiz(sayi, tutusur)}</g></g></g></g></g></g></svg>`;
}

// Bir yolun çevresinde eşit aralıklı noktalar, alttaki noktadan başlayarak
function cevre(d, [x, y, boy], alt) {
  const yol = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  yol.setAttribute('d', d);
  const [n, uzunluk] = [150, yol.getTotalLength()];
  const l = Array.from({ length: n }, (_, i) => yol.getPointAtLength(uzunluk * i / n)).map((k) => [x + k.x * boy, y + k.y * boy]);
  const uzak = l.map((k) => Math.hypot(k[0] - alt[0], k[1] - alt[1]));
  const ilk = uzak.indexOf(Math.min(...uzak));
  return [...l.slice(ilk), ...l.slice(0, ilk)];
}

// Tutuşan kâğıdın biçimi yanan koldan başlayarak dalgalana dalgalana büyük ateşin biçimine döner. Safari `d` canlandıramadığı için elle çizilir;
// zamanı style.css'teki k-olcu verir. Canlandırma yoksa (hareketi azalt) hiç çalışmaz, ateş zaten yerinde durur
function donustur(pencere) {
  const olcu = pencere.getAnimations?.({ subtree: true }).find((a) => a.animationName === 'k-olcu');
  if (!olcu) return;
  const kagit = cevre(KAGIT, [0, 0, 1], [120, 206]);
  const ates = cevre(DIS, SON, [137, 217]);
  const gecikme = kagit.map(([x, y]) => Math.min(1, Math.hypot(x - 174, y - 146) / 150)); // kola uzak kenar sonra erir
  const bicimler = pencere.querySelectorAll('.m-bicim');
  const ciz = () => {
    if (!pencere.isConnected) return;
    const p = olcu.effect.getComputedTiming().progress ?? 0;
    if (p > 0) {
      const t = olcu.currentTime / 1000;
      const d = kagit.map(([x, y], i) => {
        const h = Math.min(1, Math.max(0, p * 1.38 - gecikme[i] * .38));
        const k = h * h * (3 - 2 * h);
        const [gx, gy] = [x + (ates[i][0] - x) * k, y + (ates[i][1] - y) * k];
        // Alev dilleri: yukarı doğru uzar, tepede en uzun, dipte yok
        const dil = Math.sin(Math.PI * h) * Math.max(0, (212 - gy) / 170) ** 1.4 * (.5 + .5 * Math.sin(gx * .21 + t * 9)) * (.75 + .25 * Math.sin(gx * .09 - t * 13));
        return `${(gx + dil * 5 * Math.sin(t * 9 + gy * .05)).toFixed(1)} ${(gy - dil * 34).toFixed(1)}`;
      });
      bicimler.forEach((b) => b.setAttribute('d', `M${d.join('L')}Z`));
      pencere.querySelector('.m-cizgi').setAttribute('stroke-width', Math.max(0, 7 * (1 - p * 2)));
    }
    if (p < 1) requestAnimationFrame(ciz);
  };
  ciz();
}

// Günün programı bitti: maskotun salladığı sönük ateş bir anda yanar, maskot irkilir, tutuşur ve ateşe dönüşür. yer: başlıktaki ateş, sahne oradan açılır.
// İlk dokunuş sahneyi sonuna sarar, düğme kapatır
export function kutlamaAc(sayi, yer, kapaninca) {
  const pencere = document.createElement('dialog');
  pencere.className = 'seri-kutla';
  pencere.setAttribute('aria-labelledby', 'kutlaBaslik');
  const k = yer.getBoundingClientRect();
  pencere.style.setProperty('--yer', `${Math.round(k.left + k.width / 2)}px ${Math.round(k.top + k.height / 2)}px`);
  const sonraki = ATESLER.find(([gun]) => gun > sayi)?.[0];
  pencere.innerHTML = `<div class="kutla-isik"></div>
    <div class="kutla-sahne"><i class="kutla-halka"></i>${sahneCiz(sayi, true)}${Array.from({ length: 12 }, (_, i) => `<i class="kutla-kivilcim" style="--a:${i * 30 + 8}deg;--u:${[150, 118, 134][i % 3]}px"></i>`).join('')}</div>
    <h2 id="kutlaBaslik">${sayi}<span> gün</span></h2>
    <p>${sayi === 1 ? 'Serin başladı.' : 'Programını üst üste bitirdin.'} ${sayi > 1 && ATESLER.some(([gun]) => gun === sayi) ? 'Ateşin yeni rengini aldı.' : sonraki ? `Ateşin ${sonraki}. günde değişecek.` : ''}</p>
    <button type="button" class="buton">Devam et</button>`;
  const titres = (desen) => {
    if (navigator.userActivation?.hasBeenActive && !matchMedia('(prefers-reduced-motion: reduce)').matches) navigator.vibrate?.(desen);
  };
  pencere.addEventListener('click', (e) => {
    const suren = pencere.getAnimations?.({ subtree: true }).filter((a) => a.playState !== 'finished' && a.effect.getComputedTiming().iterations !== Infinity) ?? [];
    if (suren.length) { titres(0); suren.forEach((a) => a.finish()); }
    else if (e.target.closest('button')) pencere.close();
  });
  pencere.addEventListener('close', () => {
    titres(0);
    pencere.remove();
    kapaninca();
  });
  document.body.append(pencere);
  pencere.showModal();
  donustur(pencere);
  titres([0, 880, 14, 1390, 12, 1844, 26]);
}
