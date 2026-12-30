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

if (NATIVE && typeof NATIVE.scanPage === 'function') {
  const LS_SCAN = 'koalabel.scan.v1';
  const sc = Object.assign({ color: '1', dpi: '300' }, lsGet(LS_SCAN, {}));
  const fresh = () => ({ id: 0, at: 0, name: '', pages: [] });
  let doc = fresh(), scSeq = 0;
  $('openScan').hidden = false;
  $('scColor').value = sc.color; $('scDpi').value = sc.dpi;
  const keep = () => { sc.color = $('scColor').value; sc.dpi = $('scDpi').value; lsSet(LS_SCAN, sc); };
  $('scColor').onchange = keep; $('scDpi').onchange = keep;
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
  const PAGE_KEYS = ['blob', 'dpi'];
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
  const nameOf = d => d.name || defName(d.at);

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
        const pages = await loadPages(r.id); await saving; freePages(doc);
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

  // ---- Scanner ----
  let scCb = null;
  const askScan = (color, dpi) => new Promise((res, rej) => { scCb = { id: ++scSeq, res, rej }; NATIVE.scanPage(scSeq, color, dpi); });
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
  $('scGo').onclick = () => scanning($('scGo'), async () => {
    const d = doc;
    d.pages.push(await askScan($('scColor').value === '1', +$('scDpi').value)); store();
    setTimeout(() => $('scPages').lastElementChild && $('scPages').lastElementChild.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 80);
  });

  // ---- Enregistrer, partager, imprimer ----
  function busyBtn(f) {
    return async e => {
      const btn = e.currentTarget, t = btn.innerHTML; btn.disabled = true; btn.textContent = '…';
      try { await f(); } catch (err) { say(err.message); } finally { btn.disabled = false; btn.innerHTML = t; }
    };
  }
  const printPages = async (pages, name, copies = 1) => NATIVE.printPdf(await blobToB64(await scanPdf(pages, { a4: true, copies })), name + '.pdf');
  $('scSave').onclick = busyBtn(async () => NATIVE.save(await blobToB64(await scanPdf(doc.pages)), nameOf(doc) + '.pdf'));
  $('scShare').onclick = busyBtn(async () => NATIVE.share(await blobToB64(await scanPdf(doc.pages)), nameOf(doc) + '.pdf'));
  $('scPrint').onclick = busyBtn(() => printPages(doc.pages, nameOf(doc)));
  $('scNew').onclick = async () => { if ($('scGo').disabled) return; await saving; freePages(doc); doc = fresh(); say(''); paint(); paintOld(); };
}
