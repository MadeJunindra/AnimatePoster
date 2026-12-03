import { S, ROLE_NAMES, ROLE_COLORS } from './state.js';
import { loadImage, segmentAll, makeLayerData, placeLayer } from './segment.js';
import { render, schedule, outSize, hitTest, toPoster } from './render.js';
import { exportVideo } from './export.js';
import { PRESETS, ENTRANCES, LOOPS, EXTRAS, ROLES, roleOf, roleKey } from './effects/animations.js';
import { BACKGROUNDS } from './effects/backgrounds.js';

const $ = id => document.getElementById(id);
const cv = $('cv'), ctx = cv.getContext('2d');
const status = t => { $('status').textContent = t; };
const OPTS = {
  format: { mp4: { name: 'MP4' }, gif: { name: 'GIF (WhatsApp)' } },
  ratio: { '9:16': { name: '9:16 Story' }, '4:5': { name: '4:5 Feed' }, '1:1': { name: '1:1' } },
};

/* ---------- segmented pickers, built from the registries ---------- */
function picker(el, reg, key, after) {
  el.textContent = '';
  for (const [id, e] of Object.entries(reg)) {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.v = id; b.textContent = e.name;
    b.setAttribute('aria-pressed', S[key] === id);
    b.onclick = () => {
      for (const x of el.children) x.setAttribute('aria-pressed', x === b);
      S[key] = id; if (after) after(); save();
    };
    el.append(b);
  }
}

/* ---------- remembered settings ---------- */
const KEYS = ['preset', 'bgfx', 'dur', 'ratio', 'outro', 'format'];
function save() { try { localStorage.setItem('nm-settings', JSON.stringify(Object.fromEntries(KEYS.map(k => [k, S[k]])))); } catch { /* private mode */ } }
try {
  const s = JSON.parse(localStorage.getItem('nm-settings') || '{}');
  if (PRESETS[s.preset]) S.preset = s.preset; if (BACKGROUNDS[s.bgfx]) S.bgfx = s.bgfx;
  if (s.dur >= 6 && s.dur <= 15) S.dur = s.dur; if (OPTS.ratio[s.ratio]) S.ratio = s.ratio;
  if (OPTS.format[s.format]) S.format = s.format; S.outro = !!s.outro;
} catch { /* ignore */ }

function sizeCanvas() { const { W, H } = outSize(); cv.width = W; cv.height = H; $('frame').style.setProperty('--ar', `${W}/${H}`); }
function restart() { S.t0 = performance.now(); S.tPause = 0; S.playing = true; $('play').textContent = 'Jeda'; }
function reschedule() { if (S.img) schedule(); restart(); }

picker($('preset'), PRESETS, 'preset', () => { reschedule(); showEditor(); });
picker($('bgfx'), BACKGROUNDS, 'bgfx', restart);
picker($('format'), OPTS.format, 'format', exportLabel);
picker($('ratio'), OPTS.ratio, 'ratio', () => { sizeCanvas(); restart(); });
$('dur').value = S.dur; $('durv').textContent = S.dur + ' dtk';
$('outro').checked = S.outro;
function exportLabel() { $('export').textContent = S.format === 'gif' ? 'Buat GIF' : 'Buat video MP4'; }
exportLabel();

/* ---------- loading a poster ---------- */
function tags() {
  const cnt = {};
  for (const n of S.flat) { const k = ROLE_NAMES[roleOf(n)]; cnt[k] = cnt[k] || { n: 0, c: ROLE_COLORS[roleOf(n)] }; cnt[k].n++; }
  const ul = $('tags'); ul.textContent = '';
  for (const [k, v] of Object.entries(cnt)) { const li = document.createElement('li'), sp = document.createElement('span'); sp.style.background = v.c; li.append(sp, `${k} ${v.n}`); ul.append(li); }
}
function loadBlob(blob, label, keepLayers = false, then) {
  const url = URL.createObjectURL(blob), img = new Image();
  img.onload = () => {
    try {
      loadImage(img); S.manual = []; if (!keepLayers) S.layers = []; S.posLayer = null; $('pos').hidden = true; $('frame').classList.remove('positioning'); setDraw(false); layerList();
      const msg = segmentAll();
      for (const n of S.flat) n.ov = {};
      S.sel = null; sizeCanvas(); schedule(); tags(); showEditor(); status(msg);
      $('empty').hidden = true; $('result').hidden = true; restart();
      if (then) then();
    } catch (e) { status('Gagal membaca gambar: ' + e.message); }
    URL.revokeObjectURL(url);
  };
  img.onerror = () => status('File ini bukan gambar yang bisa dibaca.');
  img.src = url;
  S.name = (label || 'poster').replace(/\.[^.]+$/, '').replace(/[^\w\- ]+/g, '').trim() || 'poster';
  $('fname').textContent = label || 'Gambar tempelan';
}

$('pick').onclick = () => $('file').click();
$('file').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; routeFiles(fs); };
const stage = $('stage'); let depth = 0;
stage.addEventListener('dragenter', e => { e.preventDefault(); depth++; stage.classList.add('over'); });
stage.addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; stage.classList.remove('over'); } });
stage.addEventListener('dragover', e => e.preventDefault());
stage.addEventListener('drop', e => {
  e.preventDefault(); depth = 0; stage.classList.remove('over');
  routeFiles([...e.dataTransfer.files]);
});

/* ---------- layers: transparent PNGs stacked on the poster ---------- */
const readImg = blob => new Promise((res, rej) => { const u = URL.createObjectURL(blob), im = new Image(); im.onload = () => { URL.revokeObjectURL(u); res(im); }; im.onerror = rej; im.src = u; });
function hasAlpha(im) {
  const c = document.createElement('canvas'), w = 256, h = Math.max(1, Math.round(im.naturalHeight * 256 / im.naturalWidth)); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true; return false;
}
async function addLayers(files) {
  if (!S.img) { status('Masukkan poster dasar dulu, baru tambah layer.'); return; }
  let firstOdd = -1;
  for (const f of files) {
    try {
      const im = await readImg(f), L = { name: f.name || 'Layer', im, nw: im.naturalWidth, nh: im.naturalHeight };
      placeLayer(L); makeLayerData(L); S.layers.push(L);
      if (L.s * L.nw < S.W - 1 && firstOdd < 0) firstOdd = S.layers.length - 1;
    } catch { status(`${f.name} tidak bisa dibaca.`); }
  }
  layerList(); resegment();
  if (firstOdd >= 0) { startPos(firstOdd); status('Layer ditaruh di tengah. Geser dan ubah ukurannya di preview, lalu klik Selesai.'); }
}

/* ---------- moving / resizing a layer on the preview ---------- */
function startPos(i) {
  if (S.drawMode) setDraw(false);
  S.posLayer = i; S.sel = null; showEditor();
  const L = S.layers[i]; L.s0 = L.s0 || L.s;
  $('pos').hidden = false; $('posName').textContent = L.name; $('posSize').value = Math.round(L.s / L.s0 * 100); $('posSizeV').textContent = $('posSize').value + '%';
  $('frame').classList.add('positioning'); layerList();
  if (matchMedia('(max-width:820px)').matches) $('stage').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function endPos() {
  if (S.posLayer == null) return; const L = S.layers[S.posLayer];
  S.posLayer = null; $('pos').hidden = true; $('frame').classList.remove('positioning');
  if (L) { makeLayerData(L); }
  layerList(); resegment();
}
const resizeAround = (L, s) => { const cx = L.x + L.nw * L.s / 2, cy = L.y + L.nh * L.s / 2; L.s = s; L.x = cx - L.nw * s / 2; L.y = cy - L.nh * s / 2; };
$('posSize').oninput = e => { const L = S.layers[S.posLayer]; if (!L) return; resizeAround(L, L.s0 * e.target.value / 100); $('posSizeV').textContent = e.target.value + '%'; };
$('posCenter').onclick = () => { const L = S.layers[S.posLayer]; if (!L) return; L.x = (S.W - L.nw * L.s) / 2; L.y = (S.H - L.nh * L.s) / 2; };
$('posDone').onclick = endPos;

/** dropped files: opaque image = new base poster, transparent PNGs = layers on top */
async function routeFiles(files) {
  files = files.filter(f => f.type.startsWith('image/')); if (!files.length) return;
  const info = [];
  for (const f of files) { try { info.push({ f, alpha: hasAlpha(await readImg(f)) }); } catch { /* skip */ } }
  const base = info.find(x => !x.alpha), layers = info.filter(x => x !== base && x.alpha).map(x => x.f);
  if (base) loadBlob(base.f, base.f.name, false, () => { if (layers.length) addLayers(layers); });
  else if (layers.length) addLayers(layers);
}
function layerList() {
  const ul = $('layers'); ul.textContent = ''; ul.hidden = !S.layers.length; $('layerNote').hidden = S.layers.length < 2;
  S.layers.forEach((L, i) => {
    const li = document.createElement('li'), nm = document.createElement('span'); nm.textContent = `${i + 1}. ${L.name}`; li.append(nm);
    const mk = (txt, label, fn, dis) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'mini'; b.textContent = txt; b.setAttribute('aria-label', label); b.disabled = dis; b.onclick = fn; li.append(b); };
    mk('Atur', 'Atur posisi layer', () => (S.posLayer === i ? endPos() : startPos(i)), false);
    if (S.posLayer === i) li.classList.add('on');
    mk('↑', 'Naikkan layer', () => { [S.layers[i], S.layers[i + 1]] = [S.layers[i + 1], S.layers[i]]; layerList(); resegment(); }, i === S.layers.length - 1 || S.posLayer != null);
    mk('↓', 'Turunkan layer', () => { [S.layers[i], S.layers[i - 1]] = [S.layers[i - 1], S.layers[i]]; layerList(); resegment(); }, i === 0 || S.posLayer != null);
    mk('✕', 'Hapus layer', () => { if (S.posLayer != null) { S.posLayer = null; $('pos').hidden = true; $('frame').classList.remove('positioning'); } S.layers.splice(i, 1); layerList(); resegment(); }, false);
    ul.append(li);
  });
}
$('addLayer').onclick = () => $('layerFile').click();
$('layerFile').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) addLayers(fs); };
document.addEventListener('paste', e => { const it = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith('image/')); if (it) loadBlob(it.getAsFile(), 'Gambar tempelan'); });
if ('launchQueue' in window) window.launchQueue.setConsumer(async p => { if (p.files?.length) { const f = await p.files[0].getFile(); loadBlob(f, f.name); } });

/* ---------- element editor ---------- */
function fill(sel, reg, presetId, presetName) {
  sel.textContent = '';
  const o = document.createElement('option'); o.value = ''; o.textContent = `Ikut preset (${presetName})`; sel.append(o);
  for (const [id, e] of Object.entries(reg)) { const x = document.createElement('option'); x.value = id; x.textContent = e.name; sel.append(x); }
}
/** re-run detection after the hand-marked boxes changed; keep edits of elements whose box is unchanged */
function resegment(selectIdx) {
  const key = n => (n.layer || 0) + ':' + n.box.join(',');
  const keep = new Map(S.flat.map(n => [key(n), n.ov]));
  const msg = segmentAll();
  for (const n of S.flat) n.ov = keep.get(key(n)) || {};
  S.sel = selectIdx != null ? S.flat.find(n => n.manualIdx === selectIdx) || null : null;
  schedule(); tags(); showEditor(); status(msg); restart();
}
function setDraw(on) {
  S.drawMode = on; $('mark').setAttribute('aria-pressed', on); $('mark').textContent = on ? 'Selesai menandai' : 'Tandai elemen manual';
  $('markHint').hidden = !on; $('frame').classList.toggle('drawing', on);
}
$('mark').onclick = () => { if (S.posLayer != null) endPos(); setDraw(!S.drawMode); if (S.drawMode) { S.sel = null; showEditor(); } };
$('unmarkAll').onclick = () => { S.manual = []; resegment(); };
$('edUnmark').onclick = () => { const n = S.sel; if (!n || n.manualIdx == null) return; S.manual.splice(n.manualIdx, 1); resegment(); };

function showEditor() {
  const n = S.sel;
  $('unmarkAll').hidden = !S.manual.length; $('edUnmark').hidden = !(n && n.manualIdx != null);
  $('edEmpty').hidden = !!n; $('ed').hidden = !n; $('resetAll').disabled = !S.flat.some(x => Object.keys(x.ov || {}).length);
  if (!n) return;
  const P = PRESETS[S.preset], k = roleKey(n);
  $('edTitle').textContent = `Elemen: ${ROLE_NAMES[roleOf(n)]}`;
  const role = $('edRole'); role.textContent = '';
  for (const r of ROLES) { if (r === 'vline') continue; const o = document.createElement('option'); o.value = r; o.textContent = r === 'hline' ? 'Garis' : ROLE_NAMES[r]; role.append(o); }
  role.value = roleOf(n) === 'vline' ? 'hline' : roleOf(n);
  role.disabled = n.kind === 'panel'; // a card's layout depends on its children; keep it a card
  fill($('edIn'), ENTRANCES, P.entrance[k], ENTRANCES[P.entrance[k]]?.name || '-');
  fill($('edLoop'), LOOPS, P.loop[k] || 'none', LOOPS[P.loop[k] || 'none'].name);
  fill($('edExtra'), EXTRAS, P.extra[k] || 'none', EXTRAS[P.extra[k] || 'none'].name);
  $('edIn').value = n.ov.entrance || ''; $('edLoop').value = n.ov.loop || ''; $('edExtra').value = n.ov.extra || '';
  $('edDelay').value = n.ov.delay || 0; $('edDelayV').textContent = fmtDelay(n.ov.delay || 0);
  $('edHide').checked = !!n.ov.hidden;
}
const fmtDelay = v => (v > 0 ? '+' : '') + (+v).toFixed(1) + ' dtk';
function edit(key, val) {
  const n = S.sel; if (!n) return;
  if (val === '' || val === false || val === 0) delete n.ov[key]; else n.ov[key] = val;
  if (key === 'kind' && val === n.kind) delete n.ov.kind;
  schedule(); tags(); showEditor();
  // replay from just before this element so the change is visible right away
  S.tPause = Math.max(0, n.s - .4); S.t0 = performance.now() - S.tPause * 1000; S.playing = true; $('play').textContent = 'Jeda';
}
$('edRole').onchange = e => edit('kind', e.target.value);
$('edIn').onchange = e => edit('entrance', e.target.value);
$('edLoop').onchange = e => edit('loop', e.target.value);
$('edExtra').onchange = e => edit('extra', e.target.value);
$('edDelay').oninput = e => { $('edDelayV').textContent = fmtDelay(e.target.value); };
$('edDelay').onchange = e => edit('delay', +e.target.value);
$('edHide').onchange = e => edit('hidden', e.target.checked);
$('edReset').onclick = () => { if (S.sel) { S.sel.ov = {}; schedule(); tags(); showEditor(); restart(); } };
$('edDone').onclick = () => { S.sel = null; showEditor(); };
$('resetAll').onclick = () => { for (const n of S.flat) n.ov = {}; S.sel = null; schedule(); tags(); showEditor(); restart(); };

const canvasXY = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
let drag = null;
let mv = null;
const HANDLE = 44;
function layerBox(L) { return [L.x, L.y, L.x + L.nw * L.s, L.y + L.nh * L.s]; }
cv.addEventListener('pointerdown', e => {
  if (S.posLayer == null) return;
  const L = S.layers[S.posLayer], p = toPoster(...canvasXY(e)), [a, b, c, d] = layerBox(L);
  const corner = [[a, b], [c, b], [a, d], [c, d]].some(([x, y]) => Math.abs(p[0] - x) < HANDLE && Math.abs(p[1] - y) < HANDLE);
  const inside = p[0] >= a && p[0] <= c && p[1] >= b && p[1] <= d;
  if (!corner && !inside) return;
  e.preventDefault(); cv.setPointerCapture(e.pointerId);
  const cx = (a + c) / 2, cy = (b + d) / 2;
  mv = { kind: corner ? 'scale' : 'move', p0: p, x0: L.x, y0: L.y, s0: L.s, r0: Math.hypot(p[0] - cx, p[1] - cy) || 1 };
});
cv.addEventListener('pointermove', e => {
  if (!mv) return; const L = S.layers[S.posLayer], p = toPoster(...canvasXY(e));
  if (mv.kind === 'move') { L.x = mv.x0 + p[0] - mv.p0[0]; L.y = mv.y0 + p[1] - mv.p0[1]; }
  else {
    const cx = mv.x0 + L.nw * mv.s0 / 2, cy = mv.y0 + L.nh * mv.s0 / 2, r = Math.hypot(p[0] - cx, p[1] - cy);
    L.s = Math.max(mv.s0 * .05, mv.s0 * r / mv.r0); L.x = cx - L.nw * L.s / 2; L.y = cy - L.nh * L.s / 2;
    $('posSize').value = Math.round(L.s / L.s0 * 100); $('posSizeV').textContent = $('posSize').value + '%';
  }
});
cv.addEventListener('pointerup', () => { mv = null; });
document.addEventListener('keydown', e => {
  if (S.posLayer == null || !e.key.startsWith('Arrow') || /INPUT|SELECT/.test(document.activeElement?.tagName || '')) return;
  const L = S.layers[S.posLayer], k = e.shiftKey ? 10 : 2; e.preventDefault();
  if (e.key === 'ArrowLeft') L.x -= k; if (e.key === 'ArrowRight') L.x += k; if (e.key === 'ArrowUp') L.y -= k; if (e.key === 'ArrowDown') L.y += k;
});
cv.addEventListener('pointerdown', e => {
  if (!S.drawMode || !S.img || S.posLayer != null) return;
  e.preventDefault(); cv.setPointerCapture(e.pointerId);
  const p = toPoster(...canvasXY(e)); drag = { a: p, b: p };
});
cv.addEventListener('pointermove', e => { if (drag) drag.b = toPoster(...canvasXY(e)); });
cv.addEventListener('pointerup', e => {
  if (!drag) return; drag.b = toPoster(...canvasXY(e));
  const cl = (v, m) => Math.max(0, Math.min(m, v));
  const box = [cl(Math.min(drag.a[0], drag.b[0]), S.W), cl(Math.min(drag.a[1], drag.b[1]), S.H), cl(Math.max(drag.a[0], drag.b[0]), S.W), cl(Math.max(drag.a[1], drag.b[1]), S.H)];
  drag = null;
  if (box[2] - box[0] < 12 || box[3] - box[1] < 12) return;
  S.manual.push(box.map(Math.round)); status('Memproses…');
  setTimeout(() => resegment(S.manual.length - 1), 20);
});
const dragBox = () => drag && [Math.min(drag.a[0], drag.b[0]), Math.min(drag.a[1], drag.b[1]), Math.max(drag.a[0], drag.b[0]), Math.max(drag.a[1], drag.b[1])];

cv.addEventListener('click', e => {
  if (S.drawMode || S.posLayer != null || !S.img || !S.nodes.length) return;
  const [x, y] = canvasXY(e);
  const n = hitTest(x, y);
  // clicking the same spot again walks up to the card that holds it
  S.sel = n && S.sel && (S.sel === n) && n.parent ? n.parent : n;
  showEditor();
  if (S.sel && matchMedia('(max-width:820px)').matches) $('edCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
});
document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (S.posLayer != null) endPos(); else if (S.drawMode) setDraw(false); else if (S.sel) { S.sel = null; showEditor(); } });

/* ---------- playback ---------- */
$('dur').oninput = e => { S.dur = +e.target.value; $('durv').textContent = S.dur + ' dtk'; save(); if (S.img) schedule(); };
$('outro').onchange = e => { S.outro = e.target.checked; save(); reschedule(); };
$('boxes').onchange = e => { S.boxes = e.target.checked; };
$('play').onclick = () => { S.playing = !S.playing; $('play').textContent = S.playing ? 'Jeda' : 'Putar'; if (S.playing) S.t0 = performance.now() - S.tPause * 1000; };
$('scrub').oninput = e => { S.playing = false; $('play').textContent = 'Putar'; S.tPause = e.target.value / 1000 * S.dur; };

let exporting = false;
function loop() {
  if (!exporting && S.img) {
    let t = S.tPause;
    if (S.playing) { t = ((performance.now() - S.t0) / 1000) % S.dur; S.tPause = t; $('scrub').value = Math.round(t / S.dur * 1000); }
    render(ctx, t, { boxes: S.boxes, sel: S.sel, drag: dragBox(), pos: S.posLayer != null ? S.layers[S.posLayer] : null, posIdx: S.posLayer });
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

/* ---------- export + save/share ---------- */
let last = null;
const progress = (p, msg) => { $('bar').hidden = false; $('barI').style.width = (p * 100).toFixed(1) + '%'; if (msg) status(msg); };
$('export').onclick = async () => {
  if (!S.img || exporting) return;
  if (S.posLayer != null) endPos();
  exporting = true; $('export').disabled = true; $('result').hidden = true;
  try {
    const { blob, ext } = await exportVideo(ctx, progress);
    const tag = S.ratio === '9:16' ? 'story' : S.ratio.replace(':', 'x');
    last = new File([blob], `${S.name} ${tag}.${ext}`, { type: blob.type });
    const url = URL.createObjectURL(blob);
    $('out').hidden = ext === 'gif'; $('outImg').hidden = ext !== 'gif';
    if (ext === 'gif') $('outImg').src = url; else $('out').src = url;
    $('result').hidden = false;
    $('share').hidden = !(navigator.canShare && navigator.canShare({ files: [last] }));
    const mb = (blob.size / 1048576).toFixed(1);
    progress(1, ext === 'mp4' ? `Video MP4 siap (${mb} MB).` : ext === 'gif' ? `GIF siap (${mb} MB).` : `Video siap (WebM, ${mb} MB). Browser ini belum bisa MP4.`);
  } catch (e) { status('Gagal membuat video: ' + (e.message || e)); }
  finally { exporting = false; $('export').disabled = false; restart(); }
};
$('save').onclick = () => { if (!last) return; const a = document.createElement('a'); a.href = URL.createObjectURL(last); a.download = last.name; document.body.append(a); a.click(); a.remove(); };
$('share').onclick = async () => { if (!last) return; try { await navigator.share({ files: [last], title: 'Story' }); } catch (e) { if (e.name !== 'AbortError') status('Tidak bisa membagikan: ' + e.message); } };

/* ---------- start with the sample poster ---------- */
fetch('sample.png').then(r => { if (!r.ok) throw new Error(); return r.blob(); })
  .then(b => loadBlob(b, 'Contoh: poster GoPro Hero 12 Nolo'))
  .catch(() => { $('empty').textContent = 'Tarik poster ke sini, atau klik "Pilih gambar".'; });

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});
window.__S = S;
