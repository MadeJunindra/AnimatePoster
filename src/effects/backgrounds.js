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

  grid: { name: 'Grid jalan', draw(g, t, e) {
    const s = 90, off = (t * 30) % s; g.strokeStyle = rgba(shade(e.bg, e.dark ? 30 : -30), .8); g.lineWidth = 2; g.beginPath();
    for (let x = -s + off; x < e.W + s; x += s) { g.moveTo(x, 0); g.lineTo(x, e.H); }
    for (let y = -s + off; y < e.H + s; y += s) { g.moveTo(0, y); g.lineTo(e.W, y); }
    g.stroke();
  } },
};
