// BACKGROUND EFFECTS — drawn behind every element, every frame.
// draw(g, t, env)  env = { W, H, bg:[r,g,b], accent:[r,g,b], parts:[{x,y,v,l,w}] (seeded 0..1 randoms), ink:[r,g,b] }
// To add one: add an entry with a short Indonesian name and a draw function. It shows up in the UI automatically.
const rgb = c => `rgb(${c})`;
const rgba = (c, a) => `rgba(${c},${a})`;
const shade = (c, k) => c.map(v => Math.max(0, Math.min(255, v + k)));

export const BACKGROUNDS = {
  none: { name: 'Polos', draw() {} },

  rain: { name: 'Hujan', draw(g, t, e) {
    g.strokeStyle = rgb(shade(e.bg, e.dark ? 22 : -22)); g.lineCap = 'round';
    for (const p of e.parts.slice(0, 70)) {
      const sp = 1500 + 800 * p.v, ln = 40 + 70 * p.l, x = -200 + p.x * (e.W + 500);
      const y = (p.y * (e.H + 300) + t * sp) % (e.H + 300) - 150;
      g.lineWidth = p.w > .66 ? 4 : 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x - ln * .22, y + ln); g.stroke();
    }
  } },

  spark: { name: 'Kilau', draw(g, t, e) {
    for (const p of e.parts.slice(0, 40)) {
      const tw = Math.sin(t * 2.2 + p.v * 20); if (tw <= 0) continue;
      const s = (8 + 16 * p.l) * tw, x = p.x * e.W, y = p.y * e.H;
      g.fillStyle = rgba(e.accent, .9 * tw); g.beginPath(); g.moveTo(x, y - s);
      g.quadraticCurveTo(x, y, x + s, y); g.quadraticCurveTo(x, y, x, y + s);
      g.quadraticCurveTo(x, y, x - s, y); g.quadraticCurveTo(x, y, x, y - s); g.fill();
    }
  } },

  bokeh: { name: 'Bokeh', draw(g, t, e) {
    for (const p of e.parts.slice(0, 14)) {
      const r = 60 + 140 * p.l, x = p.x * e.W + 40 * Math.sin(t * .5 + p.v * 9), span = e.H + 2 * r;
      const y = ((p.y * e.H - t * (18 + 30 * p.v)) % span + span) % span - r;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, rgba(e.accent, .3)); gr.addColorStop(1, rgba(e.accent, 0));
      g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
  } },

  confetti: { name: 'Konfeti', draw(g, t, e) {
    const cols = [e.accent, e.ink, shade(e.bg, e.dark ? 40 : -40)];
    for (const p of e.parts.slice(0, 50)) {
      const sp = 160 + 200 * p.v, y = (p.y * (e.H + 100) + t * sp) % (e.H + 100) - 50;
      const x = p.x * e.W + 30 * Math.sin(t * 2 + p.l * 10);
      g.save(); g.translate(x, y); g.rotate(t * (2 + 3 * p.w) + p.v * 6);
      g.fillStyle = rgb(cols[Math.floor(p.w * 3) % 3]); g.fillRect(-9, -4 * Math.abs(Math.cos(t * 4 + p.l * 7)) - 1, 18, 8 * Math.abs(Math.cos(t * 4 + p.l * 7)) + 2);
      g.restore();
    }
  } },

  bubbles: { name: 'Gelembung', draw(g, t, e) {
    g.lineWidth = 3;
    for (const p of e.parts.slice(0, 30)) {
      const r = 10 + 30 * p.l, span = e.H + 2 * r;
      const y = ((p.y * span - t * (120 + 140 * p.v)) % span + span) % span - r;
      const x = p.x * e.W + 18 * Math.sin(t * 1.6 + p.v * 12);
      g.strokeStyle = rgba(shade(e.bg, e.dark ? 60 : -50), .7); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
      g.fillStyle = rgba([255, 255, 255], .5); g.beginPath(); g.arc(x - r * .35, y - r * .35, r * .18, 0, Math.PI * 2); g.fill();
    }
  } },

  snow: { name: 'Salju', draw(g, t, e) {
    g.fillStyle = e.dark ? 'rgba(255,255,255,.75)' : rgba(shade(e.bg, -35), .9);
    for (const p of e.parts.slice(0, 70)) {
      const r = 3 + 7 * p.l, sp = 70 + 110 * p.v, span = e.H + 40;
      const y = (p.y * span + t * sp) % span - 20, x = p.x * e.W + 40 * Math.sin(t * .9 + p.w * 9);
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
  } },

  dust: { name: 'Debu aksen', draw(g, t, e) {
    for (const p of e.parts.slice(0, 60)) {
      const r = 2 + 6 * p.l, a = .35 + .45 * Math.abs(Math.sin(t * 1.3 + p.v * 9));
      const x = (p.x * e.W + t * (10 + 25 * p.w)) % e.W, y = (p.y * e.H - t * (8 + 20 * p.v) + e.H) % e.H;
      g.fillStyle = rgba(e.accent, a); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
  } },

  streaks: { name: 'Garis cahaya', draw(g, t, e) {
    g.save(); g.translate(e.W / 2, e.H / 2); g.rotate(-.5);
    for (const p of e.parts.slice(0, 7)) {
      const len = 500 + 700 * p.l, wd = 10 + 30 * p.w, span = e.W * 2 + len;
      const x = ((p.x * span + t * (500 + 500 * p.v)) % span) - e.W - len / 2, y = (p.y - .5) * e.H * 1.4;
      const gr = g.createLinearGradient(x, 0, x + len, 0);
      gr.addColorStop(0, rgba(e.accent, 0)); gr.addColorStop(.7, rgba(e.accent, .35)); gr.addColorStop(1, rgba(e.accent, 0));
      g.fillStyle = gr; g.fillRect(x, y - wd / 2, len, wd);
    }
    g.restore();
  } },

  gradient: { name: 'Gradasi bergerak', draw(g, t, e) {
    const a = t * .35, cx = e.W / 2 + Math.cos(a) * e.W * .45, cy = e.H / 2 + Math.sin(a * .8) * e.H * .35, r = e.H * .55;
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r);
    gr.addColorStop(0, rgba(e.accent, .32)); gr.addColorStop(1, rgba(e.accent, 0));
    g.fillStyle = gr; g.fillRect(0, 0, e.W, e.H);
    const cx2 = e.W - cx, cy2 = e.H - cy, gr2 = g.createRadialGradient(cx2, cy2, 0, cx2, cy2, r * .8);
    gr2.addColorStop(0, rgba(shade(e.bg, e.dark ? 50 : -40), .5)); gr2.addColorStop(1, rgba(e.bg, 0));
    g.fillStyle = gr2; g.fillRect(0, 0, e.W, e.H);
  } },

  grain: { name: 'Grain film', draw(g, t, e) {
    const tile = grainTile(Math.floor(t * 12) % 4);
    g.save(); g.globalAlpha = e.dark ? .10 : .08; g.fillStyle = g.createPattern(tile, 'repeat'); g.fillRect(0, 0, e.W, e.H); g.restore();
    // soft vignette
    const vg = g.createRadialGradient(e.W / 2, e.H / 2, e.H * .35, e.W / 2, e.H / 2, e.H * .75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(0,0,0,${e.dark ? .35 : .12})`);
    g.fillStyle = vg; g.fillRect(0, 0, e.W, e.H);
  } },

  grid: { name: 'Grid jalan', draw(g, t, e) {
    const s = 90, off = (t * 30) % s; g.strokeStyle = rgba(shade(e.bg, e.dark ? 30 : -30), .8); g.lineWidth = 2; g.beginPath();
    for (let x = -s + off; x < e.W + s; x += s) { g.moveTo(x, 0); g.lineTo(x, e.H); }
    for (let y = -s + off; y < e.H + s; y += s) { g.moveTo(0, y); g.lineTo(e.W, y); }
    g.stroke();
  } },
};

const tiles = [];
function grainTile(i) { // 4 cached noise tiles, cycled for a moving film grain
  if (tiles[i]) return tiles[i];
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'), d = g.createImageData(256, 256); let s = 99 + i * 7919;
  for (let k = 0; k < d.data.length; k += 4) { s = s * 16807 % 2147483647; const v = s & 255; d.data[k] = d.data[k + 1] = d.data[k + 2] = v; d.data[k + 3] = 255; }
  g.putImageData(d, 0, 0); return (tiles[i] = c);
}
