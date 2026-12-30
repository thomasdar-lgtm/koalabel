'use strict';
/* Scanner (eSCL, imprimante Epson en Wi-Fi).
   Un document = des pages JPEG, gardé sur le téléphone à chaque changement (base « koalabel-scans », séparée des étiquettes).
   Le PDF est écrit ici en y plaçant les JPEG tels quels : même netteté que le scan, fichier léger. */

// JPEG → { w, h, n (composantes : 1 = gris, 3 = couleur) }
function jpegInfo(u8) {
  for (let i = 2; i + 9 < u8.length;) {
    if (u8[i] !== 0xFF) { i++; continue; }
    const m = u8[i + 1];
    if (m === 0xFF) { i++; continue; }
    if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return { h: u8[i + 5] << 8 | u8[i + 6], w: u8[i + 7] << 8 | u8[i + 8], n: u8[i + 9] };
    if (m === 0xD8 || m === 0x01 || (m >= 0xD0 && m <= 0xD7)) { i += 2; continue; }
    i += 2 + (u8[i + 2] << 8 | u8[i + 3]);
  }
  return null;
}
/* pages : [{ blob, dpi }]. a4 = pour imprimer : chaque page centrée sur une feuille A4, à sa taille réelle (réduite seulement si elle dépasse).
   Sinon la page du PDF a la taille réelle du scan. copies : pages répétées, sans répéter les images dans le fichier. */
async function scanPdf(pages, { a4 = false, copies = 1 } = {}) {
  const enc = new TextEncoder(), parts = [], off = []; let len = 0;
  const put = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
  const obj = (n, head, body) => { off[n] = len; put(`${n} 0 obj\n${head}\n`); if (body) { put('stream\n'); put(body); put('\nendstream\n'); } put('endobj\n'); };
  put('%PDF-1.4\n'); put(new Uint8Array([37, 226, 227, 207, 211, 10]));
  const kids = []; let next = 3;
  for (const p of pages) {
    const u8 = new Uint8Array(await p.blob.arrayBuffer()), j = jpegInfo(u8);
    if (!j || !j.w || !j.h) throw new Error('Page illisible');
    const iw = j.w * 72 / p.dpi, ih = j.h * 72 / p.dpi;
    let pw = iw, ph = ih, w = iw, h = ih;
    if (a4) {
      [pw, ph] = iw > ih * 1.05 && iw > 595.28 ? [841.89, 595.28] : [595.28, 841.89];
      const k = Math.min(1, pw / iw, ph / ih); w = iw * k; h = ih * k;
    }
    const im = next++, ct = next++, pg = next++, f = v => v.toFixed(2);
    obj(im, `<</Type/XObject/Subtype/Image/Width ${j.w}/Height ${j.h}/ColorSpace/${j.n === 1 ? 'DeviceGray' : 'DeviceRGB'}/BitsPerComponent 8/Filter/DCTDecode/Length ${u8.length}>>`, u8);
    const c = `q ${f(w)} 0 0 ${f(h)} ${f((pw - w) / 2)} ${f((ph - h) / 2)} cm /I Do Q`;
    obj(ct, `<</Length ${c.length}>>`, enc.encode(c));
    const page = `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${f(pw)} ${f(ph)}]/Resources<</XObject<</I ${im} 0 R>>>>/Contents ${ct} 0 R>>`;
    obj(pg, page); kids.push({ first: pg, page });
  }
  const list = kids.map(k => k.first);
  for (let c = 1; c < copies; c++) for (const k of kids) { const n = next++; obj(n, k.page); list.push(n); }
  obj(1, '<</Type/Catalog/Pages 2 0 R>>');
  obj(2, `<</Type/Pages/Count ${list.length}/Kids[${list.map(n => n + ' 0 R').join(' ')}]>>`);
  const xref = len;
  put(`xref\n0 ${next}\n0000000000 65535 f \n` + off.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join(''));
  put(`trailer\n<</Size ${next}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}

// Base des scans : « docs » = fiche légère pour la liste, « pages » = les images
let scDbP = null;
function scDb() {
  if (!scDbP) scDbP = new Promise((res, rej) => {
    const r = indexedDB.open('koalabel-scans', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('docs', { keyPath: 'id' }); r.result.createObjectStore('pages', { keyPath: 'id' }); };
    r.onsuccess = () => res(r.result); r.onerror = () => { scDbP = null; rej(r.error); };
  });
  return scDbP;
}
async function scTx(mode, fn) {
  const db = await scDb();
  return new Promise((res, rej) => {
    const tx = db.transaction(['docs', 'pages'], mode), req = fn(tx.objectStore('docs'), tx.objectStore('pages'));
    let out; if (req) req.onsuccess = () => { out = req.result; };
    tx.oncomplete = () => res(out); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error);
  });
}

/* Retouches d'une page, toujours refaites depuis le scan d'origine :
   rot = quarts de tour, ang = redressement en degrés, crop = [x0, y0, x1, y1] en fractions de la page tournée. */
const SCAN_MAX = 5000;   // côté le plus long d'une page retouchée (mémoire du téléphone)
const scanEdited = p => !!(p.rot || p.ang || p.crop || p.doc);
function scanDraw(im, p, k, crop) {   // k = échelle ; crop = null pour la page entière
  const q = (p.rot || 0) & 3, W = (q & 1 ? im.height : im.width) * k, H = (q & 1 ? im.width : im.height) * k, r = crop || [0, 0, 1, 1];
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round((r[2] - r[0]) * W)); c.height = Math.max(1, Math.round((r[3] - r[1]) * H));
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.imageSmoothingQuality = 'high'; x.translate(W / 2 - r[0] * W, H / 2 - r[1] * H); x.rotate(q * Math.PI / 2 + (p.ang || 0) * Math.PI / 180);
  x.drawImage(im, -im.width * k / 2, -im.height * k / 2, im.width * k, im.height * k);
  return c;
}
/* Mode « document net » : fond du papier ramené au blanc, texte renforcé, couleurs gardées.
   Le blanc est mesuré par zones (papier jauni, ombre de reliure), sans descendre sous 72 % du blanc général :
   un aplat foncé reste foncé. */
function scanClean(c) {
  const w = c.width, h = c.height, x = c.getContext('2d', { willReadFrequently: true });
  const gw = 24, gh = Math.max(4, Math.round(24 * h / w)), sw = gw * 12, sh = gh * 12;
  const t = document.createElement('canvas'); t.width = sw; t.height = sh;
  const tx = t.getContext('2d', { willReadFrequently: true }); tx.imageSmoothingQuality = 'high'; tx.drawImage(c, 0, 0, sw, sh);
  const s = tx.getImageData(0, 0, sw, sh).data, lum = i => (s[i] * 77 + s[i + 1] * 151 + s[i + 2] * 28) >> 8;
  // couleur du papier : moyenne des points les plus clairs
  const hist = new Uint32Array(256); for (let i = 0; i < s.length; i += 4) hist[lum(i)]++;
  // le papier = le niveau clair le plus fréquent (une bordure de couvercle plus blanche ne trompe pas la mesure)
  let top = 255, n = 0; while (top > 0 && (n += hist[top]) < sw * sh * .02) top--;
  let pk = top, best = 0; for (let v = top; v > Math.max(120, top - 70); v--) { const a = (hist[v - 1] || 0) + hist[v] + (hist[v + 1] || 0); if (a > best) { best = a; pk = v; } }
  const P = [0, 0, 0]; let m = 0; for (let i = 0; i < s.length; i += 4) if (Math.abs(lum(i) - pk) <= 3) { P[0] += s[i]; P[1] += s[i + 1]; P[2] += s[i + 2]; m++; }
  for (let k = 0; k < 3; k++) P[k] = m ? P[k] / m : 255;
  // éclairage local : niveau clair (80e centile) de chaque zone, comparé au papier
  let g = new Float32Array(gw * gh); const cell = new Uint8Array(144);
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    let q = 0; for (let y = 0; y < 12; y++) for (let z = 0; z < 12; z++) cell[q++] = lum(((gy * 12 + y) * sw + gx * 12 + z) * 4);
    const v = cell.slice().sort()[115] / pk; g[gy * gw + gx] = v < .72 ? 1 : Math.min(1, v);
  }
  for (let r = 0; r < 2; r++) { const o = g.slice(); for (let y = 0; y < gh; y++) for (let z = 0; z < gw; z++) { let a = 0, b = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const Y = y + j, X = z + i; if (Y >= 0 && X >= 0 && Y < gh && X < gw) { a += o[Y * gw + X]; b++; } } g[y * gw + z] = a / b; } }
  // courbe : ≥ 88 % du papier = blanc, ≤ 18 % = noir
  const lut = new Uint8ClampedArray(1024); for (let i = 0; i < 1024; i++) lut[i] = 255 * Math.pow(clamp((i / 800 - .18) / .7, 0, 1), 1.25);
  const line = new Float32Array(w);
  for (let y0 = 0; y0 < h; y0 += 256) {   // par bandes : mémoire limitée
    const H = Math.min(256, h - y0), im = x.getImageData(0, y0, w, H), d = im.data;
    for (let y = 0, i = 0; y < H; y++) {
      const fy = clamp((y0 + y + .5) / h * gh - .5, 0, gh - 1), a = Math.floor(fy), b = Math.min(gh - 1, a + 1), v = fy - a;
      for (let z = 0; z < w; z++) { const fx = clamp((z + .5) / w * gw - .5, 0, gw - 1), p = Math.floor(fx), q = Math.min(gw - 1, p + 1), u = fx - p; line[z] = 800 / ((g[a * gw + p] * (1 - u) + g[a * gw + q] * u) * (1 - v) + (g[b * gw + p] * (1 - u) + g[b * gw + q] * u) * v); }
      for (let z = 0; z < w; z++, i += 4) {
        const r = Math.min(1023, d[i] / P[0] * line[z]), e = Math.min(1023, d[i + 1] / P[1] * line[z]), b2 = Math.min(1023, d[i + 2] / P[2] * line[z]);
        const sat = Math.min(.75, (Math.max(r, e, b2) - Math.min(r, e, b2)) / 320);   // zones colorées : teinte d'origine en partie gardée
        const f = sat * 255 / 800, u = 1 - sat;
        d[i] = u * lut[r | 0] + r * f; d[i + 1] = u * lut[e | 0] + e * f; d[i + 2] = u * lut[b2 | 0] + b2 * f;
      }
    }
    x.putImageData(im, 0, y0);
  }
}
async function scanRender(p) {
  if (!p.src) { p.src = p.blob; p.sdpi = p.dpi; }
  if (!scanEdited(p)) { p.blob = p.src; p.dpi = p.sdpi; delete p.src; delete p.sdpi; return; }
  const im = await createImageBitmap(p.src);
  try {
    const dpi = Math.floor(p.sdpi * Math.min(1, SCAN_MAX / Math.max(im.width, im.height)));
    const c = scanDraw(im, p, dpi / p.sdpi, p.crop);
    if (p.doc) scanClean(c);
    const b = await new Promise(res => c.toBlob(res, 'image/jpeg', .9)); c.width = c.height = 0;
    if (!b) throw new Error('Retouche impossible');
    p.blob = b; p.dpi = dpi;
  } finally { im.close(); }
}
/* Zone occupée par un document plus petit que la vitre (ticket, carte) : lignes et colonnes assez foncées ou colorées.
   Renvoie [x0, y0, x1, y1] en fractions, ou null si rien de net. */
function scanBox(c, marginPx = 0, tol = 22, sat = 26) {
  const w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data, row = new Uint32Array(h), col = new Uint32Array(w), hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) hist[(d[i] * 77 + d[i + 1] * 151 + d[i + 2] * 28) >> 8]++;
  let white = 255, n = 0; while (white > 0 && (n += hist[white]) < w * h * .02) white--;   // blanc du couvercle
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    if (((r * 77 + g * 151 + b * 28) >> 8) < white - tol || Math.max(r, g, b) - Math.min(r, g, b) > sat) { row[y]++; col[x]++; }
  }
  const span = (a, min) => { let i = 0, j = a.length - 1; while (i < j && a[i] < min) i++; while (j > i && a[j] < min) j--; return [i, j + 1]; };
  const [y0, y1] = span(row, Math.max(2, w * .008)), [x0, x1] = span(col, Math.max(2, h * .008));
  if (x1 - x0 < w * .03 || y1 - y0 < h * .03) return null;
  return [Math.max(0, x0 - marginPx) / w, Math.max(0, y0 - marginPx) / h, Math.min(w, x1 + marginPx) / w, Math.min(h, y1 + marginPx) / h];
}

if (NATIVE && typeof NATIVE.scanPage === 'function') {
  const LS_SCAN = 'koalabel.scan.v1';
  const sc = Object.assign({ color: '1', dpi: '300', doc: '0' }, lsGet(LS_SCAN, {}));
  const fresh = () => ({ id: 0, at: 0, name: '', pages: [] });
  let doc = fresh(), scSeq = 0;
  $('openScan').hidden = false;
  $('scColor').value = sc.color; $('scDpi').value = sc.dpi; $('scDoc').value = sc.doc;
  const keep = () => { sc.color = $('scColor').value; sc.dpi = $('scDpi').value; sc.doc = $('scDoc').value; lsSet(LS_SCAN, sc); };
  $('scColor').onchange = keep; $('scDpi').onchange = keep; $('scDoc').onchange = keep;
  $('openScan').onclick = () => { $('scan').classList.add('on'); paintOld(); };
  $('closeScan').onclick = () => $('scan').classList.remove('on');
  const say = t => { $('scSt').textContent = t || ''; };

  // Adresse d'affichage d'une page, refaite quand l'image change
  const pageUrl = p => { if (p.urlOf !== p.blob) { if (p.url) URL.revokeObjectURL(p.url); p.url = URL.createObjectURL(p.blob); p.urlOf = p.blob; } return p.url; };
  const freePages = d => d.pages.forEach(p => { if (p.url) URL.revokeObjectURL(p.url); p.url = p.urlOf = null; });

  // ---- Garder le document ----
  async function thumb(blob) {
    const im = await createImageBitmap(blob), k = 160 / Math.max(im.width, im.height), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); im.close();
    return c.toDataURL('image/jpeg', .8);
  }
  // blob = image finale ; src/sdpi = scan d'origine (gardé dès qu'on retouche, pour pouvoir revenir en arrière)
  const PAGE_KEYS = ['blob', 'dpi', 'src', 'sdpi', 'rot', 'ang', 'crop', 'doc'];
  let saving = Promise.resolve();
  function store() {   // enregistrements l'un après l'autre, dans l'ordre des changements
    const d = doc;
    saving = saving.then(async () => {
      if (!d.pages.length) { if (d.id) await scTx('readwrite', (a, b) => { a.delete(d.id); b.delete(d.id); }); d.id = 0; return; }
      const list = d.pages.map(p => Object.fromEntries(PAGE_KEYS.filter(k => p[k] !== undefined).map(k => [k, p[k]])));
      const th = await thumb(list[0].blob);
      if (!d.id) { d.at = d.at || Date.now(); d.id = d.at; }
      await scTx('readwrite', (a, b) => { a.put({ id: d.id, at: d.at, name: d.name, n: list.length, thumb: th }); b.put({ id: d.id, pages: list }); });
      persistOnce();
    }).catch(e => { console.warn('Scan', e); say('Ce scan n\'a pas pu être gardé dans l\'app : enregistre-le ou partage-le.'); });
    return saving;
  }
  const loadPages = async id => { const r = await scTx('readonly', (a, b) => b.get(id)); return r ? r.pages : []; };

  const defName = at => { const d = new Date(at || Date.now()), z = n => String(n).padStart(2, '0'); return `Scan ${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}h${z(d.getMinutes())}`; };
  const nameOf = d => (d.name || '').replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').replace(/^[ .]+|[ .]+$/g, '') || defName(d.at);
  $('scName').oninput = () => { doc.name = $('scName').value.trim(); clearTimeout(nameT); nameT = setTimeout(store, 500); };
  $('scName').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
  let nameT = null;

  let oldSeq = 0;
  async function paintOld() {
    const seq = ++oldSeq; let l = [];
    try { await saving; l = await scTx('readonly', a => a.getAll()); } catch (e) { }
    if (seq !== oldSeq) return;
    l = l.filter(r => r.id !== doc.id).sort((a, b) => b.at - a.at);
    $('scOld').hidden = !l.length;
    const box = $('scList'); box.innerHTML = '';
    for (const r of l) {
      const el = document.createElement('div'); el.className = 'scrow';
      const when = new Date(r.at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
      el.innerHTML = `<div class="go"><img alt="" src="${r.thumb}"><div class="t"><b>${esc(nameOf(r))}</b><small>${when} · ${r.n} page${r.n > 1 ? 's' : ''}</small></div></div>
        <button class="ib sm" data-a="print" aria-label="Imprimer">${I_PRINT}</button><button class="ib sm" data-a="del" aria-label="Supprimer">✕</button>`;
      el.querySelector('.go').onclick = async () => {
        if ($('scGo').disabled) return;
        $('scName').blur(); clearTimeout(nameT); await store(); const pages = await loadPages(r.id); freePages(doc);
        doc = { id: r.id, at: r.at, name: r.name || '', pages }; say(''); paint(); paintOld(); $('scan').querySelector('.stbody').scrollTop = 0;
      };
      el.querySelector('[data-a=print]').onclick = busyBtn(async () => printPages(await loadPages(r.id), nameOf(r)));
      twoTap(el.querySelector('[data-a=del]'), '?', async () => { try { await scTx('readwrite', (a, b) => { a.delete(r.id); b.delete(r.id); }); } catch (e) { } paintOld(); });
      box.appendChild(el);
    }
  }

  // ---- Pages du document en cours ----
  const paint = () => {
    const box = $('scPages'); box.innerHTML = '';
    doc.pages.forEach((p, k) => {
      const el = document.createElement('div'); el.className = 'pg';
      el.innerHTML = `<img alt=""><span>${k + 1}</span><button aria-label="Retirer la page">✕</button>`;
      el.querySelector('img').src = pageUrl(p);
      twoTap(el.querySelector('button'), '?', () => { if (p.url) URL.revokeObjectURL(p.url); doc.pages.splice(k, 1); paint(); store(); });
      el.onclick = e => { if (!e.target.closest('button')) svOpen(k); };
      box.appendChild(el);
    });
    $('scAct').hidden = !doc.pages.length;
    if (document.activeElement !== $('scName')) $('scName').value = doc.name;
    $('scName').placeholder = defName(doc.at);
    if (!$('scGo').disabled) $('scGo').textContent = doc.pages.length ? 'Scanner une autre page' : 'Scanner la page';
  };
  // Page en grand : pincer pour zoomer, glisser pour se déplacer, double appui = ×2,5 ou retour ; glisser de côté = page suivante
  const sv = { k: 0, z: 1, x: 0, y: 0, pts: new Map(), start: null, tap: 0 };
  const svImg = $('svImg'), svBox = $('svBox');
  const svApply = () => {
    const W = svBox.clientWidth, H = svBox.clientHeight, f = svImg.naturalWidth ? Math.min(W / svImg.naturalWidth, H / svImg.naturalHeight) : 1;
    const mx = Math.max(0, (svImg.naturalWidth * f * sv.z - W) / 2), my = Math.max(0, (svImg.naturalHeight * f * sv.z - H) / 2);
    sv.x = clamp(sv.x, -mx, mx); sv.y = clamp(sv.y, -my, my);
    svImg.style.transform = `translate(${sv.x}px,${sv.y}px) scale(${sv.z})`;
  };
  // Zoom en gardant le point touché (px, py, mesurés depuis le centre) sous le doigt
  const svZoom = (z, px, py, from = sv) => {
    z = clamp(z, 1, 8);
    const r = z / from.z; sv.x = px - (px - from.x) * r; sv.y = py - (py - from.y) * r; sv.z = z;
  };
  const svShow = k => {
    sv.k = k; sv.z = 1; sv.x = sv.y = 0; sv.pts.clear(); sv.start = null;
    svImg.src = pageUrl(doc.pages[k]); svImg.style.transform = '';
    $('svTitle').textContent = doc.pages.length > 1 ? `Page ${k + 1} sur ${doc.pages.length}` : 'Page 1';
    $('svDoc').classList.toggle('on', !!doc.pages[k].doc);
    $('svNav').hidden = doc.pages.length < 2; $('svPrev').disabled = k === 0; $('svNext').disabled = k === doc.pages.length - 1;
  };
  const svOpen = k => { $('scView').classList.add('on'); svShow(k); };
  $('svClose').onclick = () => $('scView').classList.remove('on');
  $('svPrev').onclick = () => { if (sv.k > 0) svShow(sv.k - 1); };
  $('svNext').onclick = () => { if (sv.k < doc.pages.length - 1) svShow(sv.k + 1); };
  const svMid = () => {
    const b = svBox.getBoundingClientRect(), P = [...sv.pts.values()], n = P.length;
    return { x: P.reduce((a, p) => a + p.x, 0) / n - b.left - b.width / 2, y: P.reduce((a, p) => a + p.y, 0) / n - b.top - b.height / 2,
      d: n > 1 ? Math.hypot(P[0].x - P[1].x, P[0].y - P[1].y) : 0 };
  };
  const svGrab = () => { sv.start = sv.pts.size ? Object.assign(svMid(), { z: sv.z, ox: sv.x, oy: sv.y }) : null; };
  svBox.onpointerdown = e => {
    try { svBox.setPointerCapture(e.pointerId); } catch (_) { }
    if (!sv.pts.size) sv.g = { x: e.clientX, y: e.clientY, t: e.timeStamp, multi: false };
    sv.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (sv.pts.size > 1) sv.g.multi = true;
    svGrab();
  };
  svBox.onpointermove = e => {
    if (!sv.pts.has(e.pointerId)) return;
    sv.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const m = svMid(), s = sv.start;
    if (sv.pts.size > 1 && s.d) svZoom(s.z * m.d / s.d, s.x, s.y, { x: s.ox, y: s.oy, z: s.z });
    else { sv.x = s.ox; sv.y = s.oy; }
    sv.x += m.x - s.x; sv.y += m.y - s.y;
    svApply();
  };
  const svUp = e => {
    if (!sv.pts.delete(e.pointerId)) return;
    if (sv.pts.size) { svGrab(); return; }
    const g = sv.g, dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (e.type !== 'pointerup' || g.multi) return;
    if (Math.hypot(dx, dy) < 10) {
      if (e.timeStamp - sv.tap < 320) {
        sv.tap = 0;
        const b = svBox.getBoundingClientRect();
        if (sv.z > 1.05) { sv.z = 1; sv.x = sv.y = 0; } else svZoom(2.5, e.clientX - b.left - b.width / 2, e.clientY - b.top - b.height / 2);
        svApply();
      } else sv.tap = e.timeStamp;
    } else if (sv.z <= 1.05 && Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) (dx < 0 ? $('svNext') : $('svPrev')).click();
  };
  svBox.onpointerup = svUp; svBox.onpointercancel = svUp;
  window.addEventListener('resize', () => { if ($('scView').classList.contains('on')) svApply(); });

  // ---- Tourner, recadrer ----
  async function edit(k, f) {   // f change les réglages de la page, puis l'image est refaite
    const p = doc.pages[k], keepOld = { rot: p.rot, ang: p.ang, crop: p.crop, blob: p.blob, dpi: p.dpi, src: p.src, sdpi: p.sdpi };
    f(p);
    try { await scanRender(p); store(); } catch (e) { Object.assign(p, keepOld); say(e.message); }
    paint(); if ($('scView').classList.contains('on')) svShow(k);
  }
  let editing = false;
  const once = f => async () => { if (editing) return; editing = true; try { await f(); } finally { editing = false; } };
  $('svRot').onclick = once(() => edit(sv.k, p => {
    p.rot = ((p.rot || 0) + 1) & 3;
    if (p.crop) p.crop = [1 - p.crop[3], p.crop[0], 1 - p.crop[1], p.crop[2]];   // le cadre tourne avec la page
  }));
  $('svDoc').onclick = once(() => edit(sv.k, p => { p.doc = p.doc ? 0 : 1; }));
  const cr = { r: [0, 0, 1, 1], ang: 0, im: null, p: null, g: null };
  const crFit = () => { const q = (cr.p.rot || 0) & 1, w = q ? cr.im.height : cr.im.width, h = q ? cr.im.width : cr.im.height, B = $('crBox'); return { w, h, k: Math.min((B.clientWidth - 40) / w, (B.clientHeight - 40) / h) }; };
  function crPaint() {
    const { w, h, k } = crFit(), W = w * k, H = h * k, B = $('crBox'), L = (B.clientWidth - W) / 2, T = (B.clientHeight - H) / 2;
    if (cr.drawn !== cr.ang + '/' + k) {
      const c = scanDraw(cr.im, { rot: cr.p.rot, ang: cr.ang }, k * Math.min(2, devicePixelRatio || 1), null), v = $('crCv');
      v.width = c.width; v.height = c.height; v.getContext('2d').drawImage(c, 0, 0); cr.drawn = cr.ang + '/' + k;
      v.style.cssText = `left:${L}px;top:${T}px;width:${W}px;height:${H}px`;
    }
    const r = cr.r; $('crR').style.cssText = `left:${L + r[0] * W}px;top:${T + r[1] * H}px;width:${(r[2] - r[0]) * W}px;height:${(r[3] - r[1]) * H}px`;
    $('crAng').value = cr.ang; $('crAngV').textContent = String(cr.ang).replace('.', ',') + '°';
  }
  const crClose = () => { $('scCrop').classList.remove('on'); if (cr.im) { cr.im.close(); cr.im = null; } };
  $('svCrop').onclick = once(async () => {
    const p = doc.pages[sv.k];
    if (cr.im) cr.im.close();
    const full = await createImageBitmap(p.src || p.blob), k = Math.min(1, 1600 / Math.max(full.width, full.height));
    cr.im = k < 1 ? await createImageBitmap(full, { resizeWidth: Math.round(full.width * k), resizeHeight: Math.round(full.height * k), resizeQuality: 'high' }) : full;
    if (cr.im !== full) full.close();
    cr.p = p; cr.k = sv.k; cr.r = p.crop ? p.crop.slice() : [0, 0, 1, 1]; cr.ang = p.ang || 0; cr.drawn = '';
    $('scCrop').classList.add('on'); crPaint();
  });
  $('crClose').onclick = crClose;
  $('crAng').oninput = e => { cr.ang = +e.target.value; crPaint(); };
  $('crAll').onclick = () => { cr.r = [0, 0, 1, 1]; cr.ang = 0; crPaint(); };
  $('crAuto').onclick = () => { const b = scanBox($('crCv'), 4); if (b) cr.r = b; crPaint(); };
  $('crOk').onclick = once(async () => {
    const r = cr.r, full = r[0] < .002 && r[1] < .002 && r[2] > .998 && r[3] > .998, ang = cr.ang, k = cr.k; crClose();
    await edit(k, p => { p.ang = ang; p.crop = full ? null : r.slice(); });
  });
  $('crR').onpointerdown = e => {
    e.preventDefault(); $('crR').setPointerCapture(e.pointerId);
    if (cr.g) return;
    cr.g = { id: e.pointerId, h: e.target.dataset.h || 'move', x: e.clientX, y: e.clientY, r: cr.r.slice() };
  };
  $('crR').onpointermove = e => {
    const g = cr.g; if (!g || g.id !== e.pointerId) return;
    const { w, h, k } = crFit(), min = .04, r = g.r.slice(); let dx = (e.clientX - g.x) / (w * k), dy = (e.clientY - g.y) / (h * k);
    if (g.h === 'move') { dx = clamp(dx, -r[0], 1 - r[2]); dy = clamp(dy, -r[1], 1 - r[3]); r[0] += dx; r[2] += dx; r[1] += dy; r[3] += dy; }
    else {
      if (g.h.includes('w')) r[0] = clamp(r[0] + dx, 0, r[2] - min);
      if (g.h.includes('e')) r[2] = clamp(r[2] + dx, r[0] + min, 1);
      if (g.h.includes('n')) r[1] = clamp(r[1] + dy, 0, r[3] - min);
      if (g.h.includes('s')) r[3] = clamp(r[3] + dy, r[1] + min, 1);
    }
    cr.r = r; crPaint();
  };
  $('crR').onpointerup = $('crR').onpointercancel = e => { if (cr.g && cr.g.id === e.pointerId) cr.g = null; };
  window.addEventListener('resize', () => { if (cr.im && $('scCrop').classList.contains('on')) crPaint(); });

  // ---- Scanner ----
  let scCb = null;
  const askScan = (color, dpi, w = 210, h = 297) => new Promise((res, rej) => { scCb = { id: ++scSeq, res, rej }; NATIVE.scanArea(scSeq, color, dpi, w, h); });
  window.__koaScan = (id, err, b64, dpi) => {
    if (!scCb || id !== scCb.id) return;
    const c = scCb; scCb = null;
    if (err) c.rej(new Error(err)); else c.res({ blob: new Blob([b64ToU8(b64)], { type: 'image/jpeg' }), dpi });
  };
  // Un seul scan à la fois ; btn affiche l'avancement
  async function scanning(btn, f) {
    if (scCb) return;
    const t = btn.textContent; $('scGo').disabled = true; btn.disabled = true; btn.textContent = 'Scan en cours…'; say('');
    try { await f(); } catch (e) { say(e.message); }
    finally { btn.textContent = t; btn.disabled = false; $('scGo').disabled = false; paint(); }
  }
  async function newPage(dpi) {
    const p = await askScan($('scColor').value === '1', dpi);
    if ($('scDoc').value === '1') { p.doc = 1; await scanRender(p); }
    return p;
  }
  $('scGo').onclick = () => scanning($('scGo'), async () => {
    const d = doc;
    d.pages.push(await newPage(+$('scDpi').value)); store();
    setTimeout(() => $('scPages').lastElementChild && $('scPages').lastElementChild.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 80);
  });

  // Photocopie : scan puis fenêtre d'impression, sans garder la page
  let qty = 1; const setQty = n => { qty = clamp(n, 1, 30); $('scQty').textContent = qty; };
  $('scMinus').onclick = () => setQty(qty - 1); $('scPlus').onclick = () => setQty(qty + 1);
  $('scCopy').onclick = () => scanning($('scCopy'), async () => {
    const p = await newPage(Math.max(300, +$('scDpi').value));
    await printPages([p], 'Photocopie', qty, $('scColor').value === '1'); setQty(1);
  });

  // Carte recto verso : deux scans du coin de la vitre (115 × 115 mm), réunis à taille réelle sur une page A4
  let card = null;
  const cardStep = () => {
    $('scCard').hidden = !card; $('scCardGo').hidden = !!card; if (!card) return;
    const v = card.length === 1;
    $('scCardT').textContent = v ? 'Carte : verso' : 'Carte : recto';
    $('scCardP').textContent = v ? 'Retourne la carte et repose-la au même endroit.' : 'Pose la carte face contre la vitre, dans le coin marqué d\'un repère.';
    $('scCardOk').textContent = v ? 'Scanner le verso' : 'Scanner le recto';
  };
  $('scCardGo').onclick = () => { if (!scCb) { card = []; say(''); cardStep(); } };
  $('scCardNo').onclick = () => { if (!scCb) { card = null; say(''); cardStep(); } };
  // La carte seule, détourée ; zone entière si elle n'est pas repérée nettement
  async function cardFace(p) {
    const im = await createImageBitmap(p.blob), k = Math.min(1, 700 / Math.max(im.width, im.height)), mm = p.dpi / 25.4;
    let b = scanBox(scanDraw(im, {}, k, null), 1.5 * mm * k, 11, 12);
    if (b && ((b[2] - b[0]) * im.width < 35 * mm || (b[3] - b[1]) * im.height < 35 * mm)) b = null;
    const c = scanDraw(im, {}, 1, b); im.close(); return c;
  }
  async function cardPage(faces) {
    const dpi = faces[0].dpi, mm = dpi / 25.4, c = document.createElement('canvas'); c.width = Math.round(210 * mm); c.height = Math.round(297 * mm);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    for (let k = 0; k < 2; k++) {
      const f = await cardFace(faces[k]), z = dpi / faces[k].dpi, w = f.width * z, h = f.height * z, r = Math.min(1, 135 * mm / h);
      x.drawImage(f, (c.width - w * r) / 2, c.height * (k ? .73 : .27) - h * r / 2, w * r, h * r);
    }
    const b = await new Promise(res => c.toBlob(res, 'image/jpeg', .92)); c.width = c.height = 0;
    if (!b) throw new Error('Page impossible à créer'); return { blob: b, dpi };
  }
  $('scCardOk').onclick = () => scanning($('scCardOk'), async () => {
    card.push(await askScan($('scColor').value === '1', 300, 115, 115));
    if (card.length === 2) {
      const two = card; card = null;
      const p = await cardPage(two);
      if ($('scDoc').value === '1') { p.doc = 1; await scanRender(p); }
      doc.pages.push(p); store();
    }
  }).then(cardStep);

  // ---- Enregistrer, partager, imprimer ----
  function busyBtn(f) {
    return async e => {
      const btn = e.currentTarget, t = btn.innerHTML; btn.disabled = true; btn.textContent = '…';
      try { await f(); } catch (err) { say(err.message); } finally { btn.disabled = false; btn.innerHTML = t; }
    };
  }
  const printPages = async (pages, name, copies = 1, color = true) => NATIVE.printDoc(await blobToB64(await scanPdf(pages, { a4: true, copies })), name + '.pdf', color);
  $('scSave').onclick = busyBtn(async () => NATIVE.save(await blobToB64(await scanPdf(doc.pages)), nameOf(doc) + '.pdf'));
  // Images : une par page, numérotées s'il y en a plusieurs
  $('scImg').onclick = busyBtn(async () => {
    const n = doc.pages.length, base = nameOf(doc);
    for (let k = 0; k < n; k++) NATIVE.saveImage(await blobToB64(doc.pages[k].blob), base + (n > 1 ? ' - ' + (k + 1) : '') + '.jpg', k === n - 1);
  });
  $('scShare').onclick = busyBtn(async () => NATIVE.share(await blobToB64(await scanPdf(doc.pages)), nameOf(doc) + '.pdf'));
  $('scPrint').onclick = busyBtn(() => printPages(doc.pages, nameOf(doc)));
  $('scNew').onclick = async () => { if ($('scGo').disabled) return; $('scName').blur(); clearTimeout(nameT); await store(); freePages(doc); doc = fresh(); say(''); paint(); paintOld(); };
}
