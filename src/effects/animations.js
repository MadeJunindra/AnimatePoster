// ANIMATION EFFECTS
// Three kinds, each a registry you can add to:
//   ENTRANCES  how an element arrives          fn(T, c)  c.p = 0..1 progress
//   LOOPS      what it does after it arrived   fn(T, c)  c.k = seconds since arrival
//   EXTRAS     overlays drawn with the element (drawn in src/render.js)
// T is the element transform:
//   { dx, dy, sc, sx, sy, rot (deg), al (0..1), clip: [x0,y0,x1,y1] | null, glitch: 0..1 }
// c also carries: n (the node), box, parentBox, o (preset tuning: amp, bo, rot), seed (0..1 per element)
//
// PRESETS map each detected role to effects from these registries. Any element can override
// its role's effects in the editor (click it in the preview).
import { clamp, outCubic, outExpo, outBack, outBounce } from './easing.js';

const h = c => c.box[3] - c.box[1];
const w = c => c.box[2] - c.box[0];

export const ENTRANCES = {
  none:      { name: 'Tanpa animasi',   dur: .01, fn() {} },
  fade:      { name: 'Pudar',           dur: .6,  fn(T, c) { T.al = c.p; } },
  fadeUp:    { name: 'Muncul naik',     dur: .7,  fn(T, c) { T.dy = 28 * c.o.amp * (1 - outCubic(c.p)); T.al = c.p; } },
  fadeDown:  { name: 'Muncul turun',    dur: .7,  fn(T, c) { T.dy = -28 * c.o.amp * (1 - outCubic(c.p)); T.al = c.p; } },
  maskReveal:{ name: 'Buka dari bawah', dur: .8,  fn(T, c) { T.dy = h(c) * 1.05 * (1 - outExpo(c.p)); T.clip = c.box; } },
  maskDown:  { name: 'Buka dari atas',  dur: .8,  fn(T, c) { T.dy = -h(c) * 1.05 * (1 - outExpo(c.p)); T.clip = c.box; } },
  slideUp:   { name: 'Geser naik',      dur: .75, fn(T, c) { T.dy = 240 * c.o.amp * (1 - outCubic(c.p)); T.al = clamp(c.p * 2); } },
  slideLeft: { name: 'Geser dari kanan',dur: .7,  fn(T, c) { T.dx = 300 * c.o.amp * (1 - outCubic(c.p)); T.al = clamp(c.p * 2); } },
  slideRight:{ name: 'Geser dari kiri', dur: .7,  fn(T, c) { T.dx = -300 * c.o.amp * (1 - outCubic(c.p)); T.al = clamp(c.p * 2); } },
  slideSide: { name: 'Geser dari sisi terdekat', dur: .7, fn(T, c) {
    const [x0, , x1] = c.box, pb = c.parentBox || [0, 0, 1080, 0];
    const dir = x1 >= pb[2] - 6 ? 1 : x0 <= pb[0] + 6 ? -1 : 0;
    if (dir) { T.dx = dir * 320 * c.o.amp * (1 - outBack(c.p, c.o.bo * .8)); T.rot = -dir * 8 * c.o.rot * (1 - outCubic(c.p)); }
    else T.dy = 200 * c.o.amp * (1 - outCubic(c.p));
    T.al = clamp(c.p * 2.5);
  } },
  dropBounce:{ name: 'Jatuh memantul',  dur: .9,  fn(T, c) { T.dy = -320 * c.o.amp * (1 - outBounce(c.p)); T.al = clamp(c.p * 4); } },
  pop:       { name: 'Pop',             dur: .85, fn(T, c) { T.sc = .55 + .45 * outBack(c.p, c.o.bo); T.rot = -14 * c.o.rot * (1 - outCubic(c.p)); T.al = clamp(c.p * 3); } },
  popBounce: { name: 'Pop memantul',    dur: .55, fn(T, c) { T.sc = .4 + .6 * outBack(c.p, c.o.bo * 1.8); T.al = clamp(c.p * 3); } },
  zoomIn:    { name: 'Zoom dari besar', dur: .7,  fn(T, c) { T.sc = 1 + .5 * (1 - outCubic(c.p)); T.al = c.p; } },
  stamp:     { name: 'Cap / stempel',   dur: .4,  fn(T, c) { const q = 1 - c.p; T.sc = 1 + 1.4 * q * q; T.rot = 7 * c.o.rot * q * (c.seed > .5 ? 1 : -1); T.al = clamp(c.p * 4); } },
  flip:      { name: 'Balik kartu',     dur: .7,  fn(T, c) { T.sx = Math.max(.001, Math.sin(outBack(c.p, c.o.bo * .6) * Math.PI / 2)); T.al = clamp(c.p * 3); } },
  spinPop:   { name: 'Putar masuk',     dur: .8,  fn(T, c) { T.sc = outBack(c.p, c.o.bo); T.rot = 200 * c.o.rot * (1 - outCubic(c.p)); T.al = clamp(c.p * 3); } },
  typewriter:{ name: 'Ketik',           dur: 1.0, fn(T, c) {
    // stepped left-to-right reveal, roughly one step per character
    const steps = Math.max(4, Math.round(w(c) / (h(c) * .55))), q = Math.floor(c.p * steps) / steps;
    T.clip = [c.box[0], c.box[1] - 2, c.box[0] + w(c) * (c.p >= 1 ? 1 : q), c.box[3] + 2];
  } },
  slot:      { name: 'Gulung slot',     dur: .9,  fn(T, c) { const r = 1 - outCubic(c.p); T.dy = c.p >= 1 ? 0 : -h(c) * 1.1 * ((r * 3) % 1); T.clip = c.box; } },
  glitch:    { name: 'Glitch',          dur: .6,  fn(T, c) { T.glitch = 1 - c.p; T.al = c.p < .15 ? (Math.floor(c.p * 40) % 2) : 1; } },
  wipe:      { name: 'Sapu',            dur: .6,  fn(T, c) {
    const [x0, y0, x1, y1] = c.box, q = outCubic(c.p);
    T.clip = (x1 - x0) >= (y1 - y0) ? [x0, y0 - 2, x0 + (x1 - x0) * q, y1 + 2] : [x0 - 2, y0, x1 + 2, y0 + (y1 - y0) * q];
  } },
  ctaPop:    { name: 'Tombol pop',      dur: .6,  fn(T, c) { T.sc = .6 + .4 * outBack(c.p, c.o.bo * 1.5); T.al = clamp(c.p * 3); } },
};

export const LOOPS = {
  none:    { name: 'Diam',        fn() {} },
  float:   { name: 'Melayang',    fn(T, c) { const e = clamp(c.k * 2); T.dy += 9 * c.o.amp * Math.sin(2 * Math.PI * c.k / 2.6) * e; } },
  floatTilt:{ name: 'Melayang miring', fn(T, c) { const e = clamp(c.k * 2); T.dy += 9 * c.o.amp * Math.sin(2 * Math.PI * c.k / 2.6) * e; T.rot += 2.2 * c.o.rot * Math.sin(2 * Math.PI * c.k / 3.4) * e; } },
  pulse:   { name: 'Berdenyut',   fn(T, c) { T.sc *= 1 + .035 * Math.sin(2 * Math.PI * c.k / .8) * clamp(c.k * 3); } },
  breathe: { name: 'Bernapas',    fn(T, c) { T.sc *= 1 + .015 * Math.sin(2 * Math.PI * c.k / 2.2) * clamp(c.k * 2); } },
  wiggle:  { name: 'Goyang',      fn(T, c) { const ph = c.k % 3; if (ph < .5) T.rot += 4 * Math.sin(ph * 4 * Math.PI) * (1 - ph * 2); } },
  swing:   { name: 'Ayun',        fn(T, c) { T.rot += 3 * Math.sin(2 * Math.PI * c.k / 2) * clamp(c.k * 2); } },
  zoomSlow:{ name: 'Zoom pelan',  fn(T, c) { T.sc *= 1 + Math.min(.12, c.k * .02); } },
  blink:   { name: 'Kedip',       fn(T, c) { const ph = (c.k + c.seed) % 2.4; if (ph > 2.1) T.al *= .25; } },
  glitchy: { name: 'Glitch sesekali', fn(T, c) { const ph = (c.k + c.seed * 3) % 3; if (ph > 2.75) T.glitch = Math.max(T.glitch, .7); } },
};

export const EXTRAS = {
  none:      { name: 'Tidak ada' },
  shine:     { name: 'Kilau lewat' },
  rings:     { name: 'Cincin berdenyut' },
  underline: { name: 'Garis bawah aksen' },
  sparkle:   { name: 'Bintang kecil' },
};

// role -> effect ids. `panelNested` is a card inside another card.
const BASE = {
  entrance: { panel: 'slideUp', panelNested: 'slideSide', image: 'pop', reveal: 'maskReveal', hero: 'popBounce',
              badge: 'spinPop', hline: 'wipe', vline: 'wipe', cta: 'ctaPop', text: 'fadeUp' },
  loop:     { image: 'float', cta: 'pulse' },
  extra:    { hero: 'shine', cta: 'rings' },
};
const mk = (name, tune, over = {}) => ({
  name, tune,
  entrance: { ...BASE.entrance, ...(over.entrance || {}) },
  loop: { ...BASE.loop, ...(over.loop || {}) },
  extra: { ...BASE.extra, ...(over.extra || {}) },
});

export const PRESETS = {
  halus:   mk('Halus',   { amp: .6,  sp: 1.15, bo: .6,  rot: 0 },   { loop: { cta: 'breathe' } }),
  pas:     mk('Pas',     { amp: 1,   sp: 1,    bo: 1.4, rot: 1 }),
  energik: mk('Energik', { amp: 1.35,sp: .8,   bo: 2.4, rot: 1.4 }, { entrance: { hero: 'stamp' }, loop: { badge: 'wiggle' }, extra: { image: 'sparkle' } }),
  minimal: mk('Minimal', { amp: .5,  sp: 1.2,  bo: 0,   rot: 0 },
    { entrance: { panel: 'fade', panelNested: 'fade', image: 'fade', reveal: 'fadeUp', hero: 'fade', badge: 'fade', cta: 'fade', text: 'fade' },
      loop: { image: 'none', cta: 'none' }, extra: { hero: 'none', cta: 'none' } }),
  ketik:   mk('Ketik',   { amp: .8,  sp: 1,    bo: 1,   rot: .5 },
    { entrance: { reveal: 'typewriter', text: 'typewriter', hero: 'slot', panel: 'fade', panelNested: 'flip' }, loop: { cta: 'blink' } }),
  glitch:  mk('Glitch',  { amp: 1,   sp: .85,  bo: 1.2, rot: .6 },
    { entrance: { reveal: 'glitch', text: 'glitch', hero: 'glitch', image: 'glitch', badge: 'glitch', panel: 'slideUp' },
      loop: { reveal: 'glitchy', image: 'glitchy' } }),
};

export const ROLES = ['panel', 'image', 'reveal', 'hero', 'text', 'badge', 'cta', 'hline', 'vline'];
export const roleOf = n => (n.ov && n.ov.kind) || n.kind;
export const roleKey = n => { const r = roleOf(n); return r === 'panel' && n.depth > 0 ? 'panelNested' : r; };
/** effect ids used for a node: its own override first, then the preset's choice for its role */
export const fxOf = (n, P) => {
  const k = roleKey(n), ov = n.ov || {};
  return {
    entrance: ENTRANCES[ov.entrance] ? ov.entrance : (P.entrance[k] || 'fadeUp'),
    loop: LOOPS[ov.loop] ? ov.loop : (P.loop[k] || 'none'),
    extra: EXTRAS[ov.extra] ? ov.extra : (P.extra[k] || 'none'),
  };
};
