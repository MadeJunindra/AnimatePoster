// Timeline + frame drawing. render(g, t, opts) draws one output frame at time t (seconds).
import { S, ROLE_COLORS, ROLE_NAMES } from './state.js';
import { ENTRANCES, LOOPS, PRESETS, fxOf, roleOf } from './effects/animations.js';
import { BACKGROUNDS } from './effects/backgrounds.js';
import { prog, outCubic, clamp } from './effects/easing.js';

const preset = () => PRESETS[S.preset] || PRESETS.pas;
const RATIOS = { '9:16': null, '4:5': 1350 / 1080, '1:1': 1 };

/** output video size for the chosen ratio; 9:16 keeps the poster's own shape */
export function outSize() {
  const r = RATIOS[S.ratio];
  return r ? { W: 1080, H: Math.round(1080 * r / 2) * 2 } : { W: S.W, H: S.H };
}
/** where the poster sits inside the output frame */
export function layout(W, H) {
  const sc = Math.min(W / S.W, H / S.H);
  return { sc, ox: (W - S.W * sc) / 2, oy: (H - S.H * sc) / 2 };
}

/** give every node a start n.s, entrance length n.d and, with the outro on, an exit start n.e */
export function schedule() {
  const P = preset(), sp = P.tune.sp;
  const byPos = (a, b) => a.box[1] - b.box[1] || a.box[0] - b.box[0];
  const top = [...S.nodes].sort(byPos);
  const stag = Math.min(.16, 3 / Math.max(1, top.length)) * sp; let end = 0;
  const sub = (n, s) => {
    const id = fxOf(n, P).entrance, e = ENTRANCES[id];
    n.seed = ((n.box[0] * 73 + n.box[1] * 151) % 997) / 997;
    if (id === 'none') { n.s = n.parent ? n.parent.s : 0; n.d = .01; }
    else { n.s = Math.max(0, s + (n.ov?.delay || 0)); n.d = e.dur * sp; }
    if (!n.ov?.hidden) end = Math.max(end, n.s + n.d);
    let j = 0;
    for (const c of [...n.children].sort(byPos)) {
      const cs = c.kind === 'image' ? n.s + .3 * sp : c.kind === 'panel' ? n.s + .45 * sp : n.s + (.5 + j++ * .1) * sp;
      sub(c, cs);
    }
  };
  top.forEach((n, i) => sub(n, .2 + i * stag + (roleOf(n) === 'cta' ? .25 : 0)));
  S.introEnd = end;
  // outro: leave in reverse order of arrival, finishing .3s before the end
  const all = S.flat.filter(n => !n.ov?.hidden).sort((a, b) => b.s - a.s || b.depth - a.depth);
  const so = Math.min(.07, .9 / Math.max(1, all.length));
  all.forEach((n, i) => { n.dOut = Math.min(.45, Math.max(.25, n.d * .6)); n.e = S.dur - .3 - n.dOut - (all.length - 1 - i) * so; });
  // children must not outlive their card
  for (const n of S.flat) if (n.parent) n.e = Math.min(n.e, n.parent.e);
}

function transform(n, t, P, fx) {
  const T = { dx: 0, dy: 0, sc: 1, sx: 1, sy: 1, rot: 0, al: 1, clip: null, glitch: 0 };
  let p = prog(t, n.s, n.d);
  if (S.outro) p = Math.min(p, 1 - prog(t, n.e, n.dOut));
  const c = { n, box: n.box, parentBox: n.parent && n.parent.box, o: P.tune, p, k: t - n.s - n.d, seed: n.seed };
  if (fx.entrance !== 'none' || S.outro) (ENTRANCES[fx.entrance] || ENTRANCES.fadeUp).fn(T, c);
  if (fx.entrance === 'none' && S.outro) ENTRANCES.fade.fn(T, c);
  if (c.k > 0) LOOPS[fx.loop].fn(T, c);
  if (roleOf(n) === 'image' && n.parent) T.clip = n.parent.box; // photos stay inside their card
  return T;
}

/* ---------- extras ---------- */
const tmp = document.createElement('canvas');
function shined(n, t) { // white band sweeping across the layer every 3.2s after the intro
  const k = t - S.introEnd - .6; if (k <= 0) return n.cv;
  const q = (k % 3.2) / .7; if (q >= 1) return n.cv;
  tmp.width = n.cv.width; tmp.height = n.cv.height;
  const g = tmp.getContext('2d'); g.drawImage(n.cv, 0, 0); g.globalCompositeOperation = 'source-atop';
  const W = tmp.width, H = tmp.height, bx = -200 + q * (W + 400);
  const gr = g.createLinearGradient(bx - 80, 0, bx + 80, 0);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.5, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.setTransform(1, 0, -.35, 1, H * .2, 0); g.fillRect(-W, 0, W * 3, H);
  return tmp;
}
function rings(g, n, t) { // accent outlines growing out of a pill-shaped button
  const k = t - n.s - n.d; if (k <= 0) return; const [x0, y0, x1, y1] = n.box;
  for (let r = 0; r < 3; r++) {
    if (k < r * 1.6 / 3) continue;
    const q = ((k / 1.6) - r / 3) % 1, gr = 14 + 46 * outCubic(q), ww = x1 - x0 + 2 * gr - 12, hh = y1 - y0 + 2 * gr - 12;
    g.save(); g.globalAlpha *= (1 - q) * .85; g.strokeStyle = `rgb(${S.accent})`; g.lineWidth = 6;
    g.beginPath(); g.roundRect(x0 + 6 - gr, y0 + 6 - gr, ww, hh, hh / 2); g.stroke(); g.restore();
  }
}
function underline(g, n, t) {
  const k = t - n.s - n.d; if (k <= 0) return; const [x0, , x1, y1] = n.box, h = n.box[3] - n.box[1];
  const th = Math.max(5, Math.round(h * .09));
  g.fillStyle = `rgb(${S.accent})`; g.fillRect(x0, y1 + th, (x1 - x0) * outCubic(clamp(k / .5)), th);
}
function sparkle(g, n, t) {
  const k = t - n.s - n.d; if (k <= 0) return; const [x0, y0, x1, y1] = n.box;
  const pts = [[x0 - 10, y0 + 10], [x1 + 6, y0 - 6], [x1 - 20, y1 + 12], [x0 + 30, y1 + 4]];
  g.fillStyle = `rgb(${S.accent})`;
  pts.forEach(([x, y], i) => {
    const tw = Math.sin(k * 3 + i * 1.7 + n.seed * 6); if (tw <= 0) return; const s = 18 * tw * clamp(k * 2);
    g.beginPath(); g.moveTo(x, y - s); g.quadraticCurveTo(x, y, x + s, y); g.quadraticCurveTo(x, y, x, y + s);
    g.quadraticCurveTo(x, y, x - s, y); g.quadraticCurveTo(x, y, x, y - s); g.fill();
  });
}
function tint(n, key, col) {
  if (n[key]) return n[key];
  const c = document.createElement('canvas'); c.width = n.cv.width; c.height = n.cv.height;
  const g = c.getContext('2d'); g.drawImage(n.cv, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = col; g.fillRect(0, 0, c.width, c.height);
  return (n[key] = c);
}
function drawGlitch(g, n, src, x0, y0, amt, t) {
  const w = src.width, h = src.height; let r = (Math.floor(t * 24) * 7919 + Math.floor(n.seed * 1e4)) % 2147483647 || 1;
  const rnd = () => (r = r * 16807 % 2147483647) / 2147483647;
  const sh = 14 * amt;
  g.save(); g.globalAlpha *= .6 * amt;
  g.drawImage(tint(n, '_red', '#ff2a4d'), x0 - sh, y0); g.drawImage(tint(n, '_cyan', '#00e5ff'), x0 + sh, y0);
  g.restore();
  const bands = 9;
  for (let i = 0; i < bands; i++) {
    const sy = Math.floor(i * h / bands), hh = Math.ceil(h / bands), off = rnd() < .55 ? (rnd() - .5) * 90 * amt : 0;
    g.drawImage(src, 0, sy, w, hh, x0 + off, y0 + sy, w, hh);
  }
}

function drawNode(g, n, t, P) {
  if (n.ov?.hidden) return;
  if (t < n.s - .001) return;
  const fx = fxOf(n, P), T = transform(n, t, P, fx);
  if (T.al <= .003 || T.sc <= .01) return;
  const [x0, y0, x1, y1] = n.box, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  g.save();
  if (T.clip) { g.beginPath(); g.rect(T.clip[0], T.clip[1], T.clip[2] - T.clip[0], T.clip[3] - T.clip[1]); g.clip(); }
  g.globalAlpha *= T.al;
  const still = !T.rot && T.sc === 1 && T.sx === 1 && T.sy === 1;
  if (still) g.translate(Math.round(T.dx), Math.round(T.dy)); // whole pixels: no resampling blur on resting elements
  else {
    g.translate(cx + T.dx, cy + T.dy); if (T.rot) g.rotate(T.rot * Math.PI / 180);
    g.scale(T.sc * T.sx, T.sc * T.sy); g.translate(-cx, -cy);
  }
  // a card holding the price gets the shine; so does a top-level element that asks for it
  const shine = (fx.extra === 'shine' && !n.parent) || n.children.some(c => !c.ov?.hidden && fxOf(c, P).extra === 'shine');
  if (fx.extra === 'rings') rings(g, n, t);
  const src = shine ? shined(n, t) : n.cv;
  if (T.glitch > .01) drawGlitch(g, n, src, x0, y0, T.glitch, t); else g.drawImage(src, x0, y0);
  if (fx.extra === 'underline') underline(g, n, t);
  if (fx.extra === 'sparkle') sparkle(g, n, t);
  for (const c of n.children) drawNode(g, c, t, P);
  g.restore();
}

// hand-marked elements sit on top of what they were cut out of, later marks on top of earlier ones
const zOf = n => (n.layer || 0) * 1000 + (n.manualIdx ?? -1);
const drawOrder = () => [...S.nodes].sort((a, b) => zOf(a) - zOf(b));

let parts = [];
export function seedParts() { let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647; parts = Array.from({ length: 80 }, () => ({ x: r(), y: r(), v: r(), l: r(), w: r() })); }
seedParts();

/** opts: { boxes, sel: node, drag: [x0,y0,x1,y1], pos: layer being positioned, posIdx } */
export function render(g, t, opts = {}) {
  const { W, H } = outSize(), L = layout(W, H);
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.imageSmoothingQuality = 'high';
  g.fillStyle = `rgb(${S.bg})`; g.fillRect(0, 0, W, H);
  const dark = .3 * S.bg[0] + .6 * S.bg[1] + .1 * S.bg[2] <= 128;
  const env = { W, H, bg: S.bg, accent: S.accent, parts, dark, ink: dark ? [243, 240, 232] : [14, 14, 14] };
  const B = BACKGROUNDS[S.bgfx] || BACKGROUNDS.none;
  if (!S.nodes.length && S.img) { // busy posters: slow push-in on the whole image
    const z = (1.02 + .08 * t / S.dur) * L.sc;
    g.save(); g.translate(W / 2, H / 2); g.scale(z, z); g.drawImage(S.img, -S.W / 2, -S.H / 2, S.W, S.H); g.restore();
    B.draw(g, t, env); return;
  }
  const plate = S.basePlate || S.plate;
  if (plate) { g.setTransform(L.sc, 0, 0, L.sc, L.ox, L.oy); g.drawImage(plate, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0); }
  B.draw(g, t, env);
  g.setTransform(L.sc, 0, 0, L.sc, L.ox, L.oy);
  const P = preset();
  for (const n of drawOrder()) if (!(opts.pos && n.layer === opts.posIdx + 1)) drawNode(g, n, t, P);
  if (opts.pos) { // layer being positioned: draw it whole, with its box and corner handles
    const L = opts.pos, w = L.nw * L.s, h = L.nh * L.s;
    g.drawImage(L.im, L.x, L.y, w, h);
    g.lineWidth = 4; g.setLineDash([16, 10]); g.strokeStyle = '#0e0e0e'; g.strokeRect(L.x, L.y, w, h); g.setLineDash([]);
    for (const [x, y] of [[L.x, L.y], [L.x + w, L.y], [L.x, L.y + h], [L.x + w, L.y + h]]) {
      g.fillStyle = '#d7ff3a'; g.fillRect(x - 16, y - 16, 32, 32); g.lineWidth = 4; g.strokeStyle = '#0e0e0e'; g.strokeRect(x - 16, y - 16, 32, 32);
    }
  }
  if (opts.boxes) {
    g.lineWidth = 4; g.font = '600 26px Inter,sans-serif';
    for (const n of S.flat) {
      const [x0, y0, x1, y1] = n.box, k = roleOf(n), col = ROLE_COLORS[k], lab = ROLE_NAMES[k] + (n.ov?.hidden ? ' (sembunyi)' : '');
      g.strokeStyle = col; g.setLineDash(k === 'panel' ? [14, 8] : []); g.strokeRect(x0, y0, x1 - x0, y1 - y0);
      const tw = g.measureText(lab).width + 14; g.fillStyle = col; g.fillRect(x0, y0 - 30, tw, 30);
      g.fillStyle = k === 'cta' ? '#000' : '#fff'; g.fillText(lab, x0 + 7, y0 - 7);
    }
    g.setLineDash([]);
  }
  if (opts.drag) {
    const [a, b, c, d] = opts.drag;
    g.fillStyle = 'rgba(215,255,58,.18)'; g.fillRect(a, b, c - a, d - b);
    g.lineWidth = 4; g.setLineDash([16, 10]); g.strokeStyle = '#0e0e0e'; g.strokeRect(a, b, c - a, d - b); g.setLineDash([]);
  }
  if (S.drawMode) for (const [a, b, c, d] of S.manual) { g.lineWidth = 3; g.setLineDash([6, 6]); g.strokeStyle = '#d7ff3a'; g.strokeRect(a, b, c - a, d - b); g.setLineDash([]); }
  if (opts.sel) {
    const [x0, y0, x1, y1] = opts.sel.box;
    g.lineWidth = 6; g.setLineDash([]); g.strokeStyle = '#0e0e0e'; g.strokeRect(x0 - 8, y0 - 8, x1 - x0 + 16, y1 - y0 + 16);
    g.lineWidth = 4; g.setLineDash([16, 10]); g.lineDashOffset = -t * 40; g.strokeStyle = '#d7ff3a'; g.strokeRect(x0 - 8, y0 - 8, x1 - x0 + 16, y1 - y0 + 16);
    g.setLineDash([]);
  }
}

/** output-canvas pixels -> poster pixels */
export function toPoster(x, y) { const { W, H } = outSize(), L = layout(W, H); return [(x - L.ox) / L.sc, (y - L.oy) / L.sc]; }

/** deepest element under a point given in output-canvas pixels */
export function hitTest(x, y) {
  const [px, py] = toPoster(x, y);
  let best = null;
  for (const n of S.flat) {
    const [x0, y0, x1, y1] = n.box;
    if (px >= x0 - 6 && px <= x1 + 6 && py >= y0 - 6 && py <= y1 + 6) {
      const a = (x1 - x0) * (y1 - y0); if (!best || a < best.a) best = { n, a };
    }
  }
  return best && best.n;
}
