import { S, ROLE_NAMES, ROLE_COLORS } from './state.js';
import { analyse } from './segment.js';
import { render, schedule } from './render.js';
import { exportVideo } from './export.js';
import { PRESETS } from './effects/animations.js';
import { BACKGROUNDS } from './effects/backgrounds.js';

const $ = id => document.getElementById(id);
const cv = $('cv'), ctx = cv.getContext('2d');
const status = t => { $('status').textContent = t; };

/* ---------- effect pickers, built from the registries ---------- */
function picker(el, reg, key) {
  el.textContent = '';
  for (const [id, e] of Object.entries(reg)) {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.v = id; b.textContent = e.name;
    b.setAttribute('aria-pressed', S[key] === id);
    b.onclick = () => {
      for (const x of el.children) x.setAttribute('aria-pressed', x === b);
      S[key] = id; if (key === 'preset') schedule(); restart(); save();
    };
    el.append(b);
  }
}

/* ---------- remembered settings ---------- */
function save() { try { localStorage.setItem('nm-settings', JSON.stringify({ preset: S.preset, bgfx: S.bgfx, dur: S.dur })); } catch { /* private mode */ } }
try { const s = JSON.parse(localStorage.getItem('nm-settings') || '{}'); if (PRESETS[s.preset]) S.preset = s.preset; if (BACKGROUNDS[s.bgfx]) S.bgfx = s.bgfx; if (s.dur >= 6 && s.dur <= 15) S.dur = s.dur; } catch { /* ignore */ }

picker($('preset'), PRESETS, 'preset');
picker($('bgfx'), BACKGROUNDS, 'bgfx');
$('dur').value = S.dur; $('durv').textContent = S.dur + ' dtk';

function restart() { S.t0 = performance.now(); S.tPause = 0; S.playing = true; $('play').textContent = 'Jeda'; }

/* ---------- loading a poster ---------- */
function tags() {
  const cnt = {};
  for (const n of S.flat) { const k = ROLE_NAMES[n.kind]; cnt[k] = cnt[k] || { n: 0, c: ROLE_COLORS[n.kind] }; cnt[k].n++; }
  const ul = $('tags'); ul.textContent = '';
  for (const [k, v] of Object.entries(cnt)) { const li = document.createElement('li'), sp = document.createElement('span'); sp.style.background = v.c; li.append(sp, `${k} ${v.n}`); ul.append(li); }
}
function loadBlob(blob, label) {
  const url = URL.createObjectURL(blob), img = new Image();
  img.onload = () => {
    try {
      const msg = analyse(img);
      cv.width = S.W; cv.height = S.H; $('frame').style.setProperty('--ar', `${S.W}/${S.H}`);
      schedule(); tags(); status(msg); $('empty').hidden = true; $('result').hidden = true; restart();
    } catch (e) { status('Gagal membaca gambar: ' + e.message); }
    URL.revokeObjectURL(url);
  };
  img.onerror = () => status('File ini bukan gambar yang bisa dibaca.');
  img.src = url;
  S.name = (label || 'poster').replace(/\.[^.]+$/, '').replace(/[^\w\- ]+/g, '').trim() || 'poster';
  $('fname').textContent = label || 'Gambar tempelan';
}

$('pick').onclick = () => $('file').click();
$('file').onchange = e => { const f = e.target.files[0]; if (f) loadBlob(f, f.name); e.target.value = ''; };
const stage = $('stage'); let depth = 0;
stage.addEventListener('dragenter', e => { e.preventDefault(); depth++; stage.classList.add('over'); });
stage.addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; stage.classList.remove('over'); } });
stage.addEventListener('dragover', e => e.preventDefault());
stage.addEventListener('drop', e => {
  e.preventDefault(); depth = 0; stage.classList.remove('over');
  const f = [...e.dataTransfer.files].find(f => f.type.startsWith('image/')); if (f) loadBlob(f, f.name);
});
document.addEventListener('paste', e => { const it = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith('image/')); if (it) loadBlob(it.getAsFile(), 'Gambar tempelan'); });

// Opened from the share sheet / "Open with" (PWA launch_handler + file_handlers)
if ('launchQueue' in window) window.launchQueue.setConsumer(async p => { if (p.files?.length) { const f = await p.files[0].getFile(); loadBlob(f, f.name); } });

/* ---------- playback ---------- */
$('dur').oninput = e => { S.dur = +e.target.value; $('durv').textContent = S.dur + ' dtk'; save(); };
$('boxes').onchange = e => { S.boxes = e.target.checked; };
$('play').onclick = () => { S.playing = !S.playing; $('play').textContent = S.playing ? 'Jeda' : 'Putar'; if (S.playing) S.t0 = performance.now() - S.tPause * 1000; };
$('scrub').oninput = e => { S.playing = false; $('play').textContent = 'Putar'; S.tPause = e.target.value / 1000 * S.dur; };

let exporting = false;
function loop() {
  if (!exporting && S.img) {
    let t = S.tPause;
    if (S.playing) { t = ((performance.now() - S.t0) / 1000) % S.dur; S.tPause = t; $('scrub').value = Math.round(t / S.dur * 1000); }
    render(ctx, t, S.boxes);
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

/* ---------- export + save/share ---------- */
let last = null;
const progress = (p, msg) => { $('bar').hidden = false; $('barI').style.width = (p * 100).toFixed(1) + '%'; if (msg) status(msg); };
$('export').onclick = async () => {
  if (!S.img || exporting) return;
  exporting = true; $('export').disabled = true; $('result').hidden = true;
  try {
    const { blob, ext } = await exportVideo(ctx, progress);
    last = new File([blob], `${S.name} story.${ext}`, { type: blob.type });
    $('out').src = URL.createObjectURL(blob); $('result').hidden = false;
    $('share').hidden = !(navigator.canShare && navigator.canShare({ files: [last] }));
    progress(1, ext === 'mp4' ? 'Video MP4 siap.' : 'Video siap (format WebM, browser ini belum bisa MP4).');
  } catch (e) { status('Gagal membuat video: ' + (e.message || e)); }
  finally { exporting = false; $('export').disabled = false; restart(); }
};
$('save').onclick = () => { if (!last) return; const a = document.createElement('a'); a.href = $('out').src; a.download = last.name; document.body.append(a); a.click(); a.remove(); };
$('share').onclick = async () => { if (!last) return; try { await navigator.share({ files: [last], title: 'Story' }); } catch (e) { if (e.name !== 'AbortError') status('Tidak bisa membagikan: ' + e.message); } };

/* ---------- start with the sample poster ---------- */
fetch('sample.png').then(r => { if (!r.ok) throw new Error(); return r.blob(); })
  .then(b => loadBlob(b, 'Contoh: poster GoPro Hero 12 Nolo'))
  .catch(() => { $('empty').textContent = 'Tarik poster ke sini, atau klik "Pilih gambar".'; });

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});
window.__S = S;
