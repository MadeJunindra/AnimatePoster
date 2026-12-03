// Timeline + frame drawing. render(g, t) draws the whole poster at time t (seconds).
import { S, ROLE_COLORS, ROLE_NAMES } from './state.js';
import { ENTRANCES, LOOPS, PRESETS, roleKey } from './effects/animations.js';
import { BACKGROUNDS } from './effects/backgrounds.js';
import { prog, outCubic } from './effects/easing.js';

const preset = () => PRESETS[S.preset] || PRESETS.pas;

/** give every node a start time n.s and its entrance length n.d */
export function schedule() {
  const P = preset(), sp = P.tune.sp;
  const byPos = (a, b) => a.box[1] - b.box[1] || a.box[0] - b.box[0];
  const top = [...S.nodes].sort(byPos);
  const stag = Math.min(.16, 3 / Math.max(1, top.length)) * sp; let end = 0;
  const sub = (n, s) => {
    const e = ENTRANCES[P.entrance[roleKey(n)]] || ENTRANCES.fadeUp;
    n.s = s; n.d = e.dur * sp; end = Math.max(end, s + n.d);
    let j = 0;
    for (const c of [...n.children].sort(byPos)) {
      const cs = c.kind === 'image' ? s + .3 * sp : c.kind === 'panel' ? s + .45 * sp : s + (.5 + j++ * .1) * sp;
      sub(c, cs);
    }
  };
  top.forEach((n, i) => sub(n, .2 + i * stag + (n.kind === 'cta' ? .25 : 0)));
  S.introEnd = end;
}

function transform(n, t) {
  const P = preset(), role = roleKey(n);
  const T = { dx: 0, dy: 0, sc: 1, rot: 0, al: 1, clip: null };
  const c = { n, box: n.box, parentBox: n.parent && n.parent.box, o: P.tune, p: prog(t, n.s, n.d), k: t - n.s - n.d };
  (ENTRANCES[P.entrance[role]] || ENTRANCES.fadeUp).fn(T, c);
  if (c.k > 0) { const L = LOOPS[P.loop[role] || 'none']; if (L) L.fn(T, c); }
  if (n.kind === 'image' && n.parent) T.clip = n.parent.box; // photos stay inside their card
  return T;
}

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

function drawNode(g, n, t, P) {
  if (t < n.s - .001) return;
  const T = transform(n, t); if (T.al <= .003 || T.sc <= .01) return;
  const [x0, y0, x1, y1] = n.box, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, role = roleKey(n);
  g.save();
  if (T.clip) { g.beginPath(); g.rect(T.clip[0], T.clip[1], T.clip[2] - T.clip[0], T.clip[3] - T.clip[1]); g.clip(); }
  g.globalAlpha *= T.al;
  g.translate(cx + T.dx, cy + T.dy); if (T.rot) g.rotate(T.rot * Math.PI / 180); if (T.sc !== 1) g.scale(T.sc, T.sc); g.translate(-cx, -cy);
  // shine goes on the card holding the price when there is one
  const shine = (P.extra[role] === 'shine' && !n.parent) || n.children.some(c => P.extra[roleKey(c)] === 'shine');
  if (P.extra[role] === 'rings') rings(g, n, t);
  g.drawImage(shine ? shined(n, t) : n.cv, x0, y0);
  for (const c of n.children) drawNode(g, c, t, P);
  g.restore();
}

let parts = [];
export function seedParts() { let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647; parts = Array.from({ length: 80 }, () => ({ x: r(), y: r(), v: r(), l: r(), w: r() })); }
seedParts();

export function render(g, t, boxes = false) {
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  g.fillStyle = `rgb(${S.bg})`; g.fillRect(0, 0, S.W, S.H);
  const dark = .3 * S.bg[0] + .6 * S.bg[1] + .1 * S.bg[2] <= 128;
  const env = { W: S.W, H: S.H, bg: S.bg, accent: S.accent, parts, dark, ink: dark ? [243, 240, 232] : [14, 14, 14] };
  const B = BACKGROUNDS[S.bgfx] || BACKGROUNDS.none;
  if (!S.nodes.length && S.img) { // fallback for busy posters: slow push-in on the whole image
    const z = 1.02 + .08 * t / S.dur; g.save(); g.translate(S.W / 2, S.H / 2); g.scale(z, z); g.drawImage(S.img, -S.W / 2, -S.H / 2, S.W, S.H); g.restore();
    B.draw(g, t, env); return;
  }
  B.draw(g, t, env);
  const P = preset(); for (const n of S.nodes) drawNode(g, n, t, P);
  if (boxes) {
    g.lineWidth = 4; g.font = '600 26px Inter,sans-serif';
    for (const n of S.flat) {
      const [x0, y0, x1, y1] = n.box, col = ROLE_COLORS[n.kind], lab = ROLE_NAMES[n.kind];
      g.strokeStyle = col; g.setLineDash(n.kind === 'panel' ? [14, 8] : []); g.strokeRect(x0, y0, x1 - x0, y1 - y0);
      const tw = g.measureText(lab).width + 14; g.fillStyle = col; g.fillRect(x0, y0 - 30, tw, 30);
      g.fillStyle = n.kind === 'cta' ? '#000' : '#fff'; g.fillText(lab, x0 + 7, y0 - 7);
    }
    g.setLineDash([]);
  }
}
