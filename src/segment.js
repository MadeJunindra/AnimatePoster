// Poster analysis: find the flat background, cut the poster into elements
// (recursive XY-cut, recursing into flat-coloured cards), make a layer per element
// and guess each element's role.
import { S } from './state.js';

const dAt = (i, c) => { const D = S.D; return Math.max(Math.abs(D[i] - c[0]), Math.abs(D[i + 1] - c[1]), Math.abs(D[i + 2] - c[2])); };
const dc = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));

/** most common colour (16 levels per channel) in a box, sampled every 2px */
function mode(x0, y0, x1, y1, skip) {
  const W = S.W, D = S.D, m = new Map(); let n = 0;
  for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) {
    const i = (y * W + x) * 4; if (skip && skip(i)) continue; n++;
    const k = (D[i] >> 4) << 8 | (D[i + 1] >> 4) << 4 | (D[i + 2] >> 4);
    const e = m.get(k); if (e) { e[0]++; e[1] += D[i]; e[2] += D[i + 1]; e[3] += D[i + 2]; } else m.set(k, [1, D[i], D[i + 1], D[i + 2]]);
  }
  let best = null; for (const e of m.values()) if (!best || e[0] > best[0]) best = e;
  return best ? { c: [best[1] / best[0] | 0, best[2] / best[0] | 0, best[3] / best[0] | 0], frac: best[0] / n } : { c: [0, 0, 0], frac: 0 };
}

/** flood fill from the border of a box over pixels where near(i) is true */
function flood(x0, y0, w, h, near) {
  const out = new Uint8Array(w * h), q = new Int32Array(w * h); let qh = 0, qt = 0;
  const push = (x, y) => { const k = y * w + x; if (out[k]) return; if (!near(((y0 + y) * S.W + x0 + x) * 4)) return; out[k] = 1; q[qt++] = k; };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (qh < qt) { const k = q[qh++], x = k % w, y = (k / w) | 0; if (x > 0) push(x - 1, y); if (x < w - 1) push(x + 1, y); if (y > 0) push(x, y - 1); if (y < h - 1) push(x, y + 1); }
  return out;
}

function segment(box, bgs, depth, parent) {
  const [X0, Y0, X1, Y1] = box, w = X1 - X0, h = Y1 - Y0, local = bgs[bgs.length - 1], anc = bgs.slice(0, -1);
  // pixels of outer backgrounds reachable from this card's border (rounded corners, notches)
  const out = anc.length ? flood(X0, Y0, w, h, i => anc.some(c => dAt(i, c) < 20)) : null;
  const seg = { x: X0, y: Y0, w, out: out ? out.slice() : null };
  if (out) for (let r = 0; r < 2; r++) { // grow by 2px to swallow anti-aliased edges
    const o2 = out.slice();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = y * w + x; if (o2[k]) continue; if ((x > 0 && o2[k - 1]) || (x < w - 1 && o2[k + 1]) || (y > 0 && o2[k - w]) || (y < h - 1 && o2[k + w])) out[k] = 1; }
  }
  const fg = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = y * w + x; if (out && out[k]) continue; if (dAt(((Y0 + y) * S.W + X0 + x) * 4, local) > 26) fg[k] = 1; }
  const leaves = [];
  if (depth > 0) { // thin isolated rules inside cards (dashed lines, dividers)
    const cc = new Int32Array(w); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cc[x] += fg[y * w + x];
    for (let x = 0; x < w;) {
      if (cc[x] > .3 * h) {
        let e = x; while (e + 1 < w && cc[e + 1] > .3 * h) e++;
        if (e - x < 8 && (x < 3 || cc[x - 3] < .12 * h) && (e + 3 >= w || cc[e + 3] < .12 * h)) {
          let a = h, b = 0; for (let y = 0; y < h; y++) for (let xx = x; xx <= e; xx++) if (fg[y * w + xx]) { a = Math.min(a, y); b = Math.max(b, y); fg[y * w + xx] = 0; }
          leaves.push({ box: [X0 + x, Y0 + a, X0 + e + 1, Y0 + b + 1], kind: 'vline' });
        }
        x = e + 1;
      } else x++;
    }
    const rc = new Int32Array(h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) rc[y] += fg[y * w + x];
    for (let y = 0; y < h;) {
      if (rc[y] > .5 * w) {
        let e = y; while (e + 1 < h && rc[e + 1] > .5 * w) e++;
        if (e - y < 8 && (y < 3 || rc[y - 3] < .12 * w) && (e + 3 >= h || rc[e + 3] < .12 * w)) {
          let a = w, b = 0; for (let yy = y; yy <= e; yy++) for (let x = 0; x < w; x++) if (fg[yy * w + x]) { a = Math.min(a, x); b = Math.max(b, x); fg[yy * w + x] = 0; }
          leaves.push({ box: [X0 + a, Y0 + y, X0 + b + 1, Y0 + e + 1], kind: 'hline' });
        }
        y = e + 1;
      } else y++;
    }
  }
  // XY-cut: split on empty rows (>=5px), else on empty columns (>=18px)
  const stack = [[0, 0, w, h]];
  while (stack.length) {
    const [x0, y0, x1, y1] = stack.pop();
    const rows = []; for (let y = y0; y < y1; y++) { let s = 0; for (let x = x0; x < x1; x++) s += fg[y * w + x]; rows.push(s); }
    const a = rows.findIndex(v => v > 0); if (a < 0) continue; let b = rows.length - 1; while (rows[b] === 0) b--;
    const rs = []; let s = a;
    for (let i = a; i <= b;) { if (rows[i] === 0) { let e = i; while (rows[e] === 0) e++; if (e - i >= 5) { rs.push([s, i]); s = e; } i = e; } else i++; }
    rs.push([s, b + 1]);
    if (rs.length > 1) { for (const [p, q] of rs) stack.push([x0, y0 + p, x1, y0 + q]); continue; }
    const ty0 = y0 + a, ty1 = y0 + b + 1;
    const cols = []; for (let x = x0; x < x1; x++) { let c = 0; for (let y = ty0; y < ty1; y++) c += fg[y * w + x]; cols.push(c); }
    const ca = cols.findIndex(v => v > 0); let cb = cols.length - 1; while (cols[cb] === 0) cb--;
    const cs = []; s = ca;
    for (let i = ca; i <= cb;) { if (cols[i] === 0) { let e = i; while (cols[e] === 0) e++; if (e - i >= 18) { cs.push([s, i]); s = e; } i = e; } else i++; }
    cs.push([s, cb + 1]);
    if (cs.length > 1) { for (const [p, q] of cs) stack.push([x0 + p, ty0, x0 + q, ty1]); continue; }
    const bx = [X0 + x0 + ca, Y0 + ty0, X0 + x0 + cb + 1, Y0 + ty1];
    if ((bx[2] - bx[0]) * (bx[3] - bx[1]) >= 40) leaves.push({ box: bx });
  }
  const nodes = [];
  for (const L of leaves) {
    const [a, b, c, d] = L.box, lw = c - a, lh = d - b;
    const node = { box: L.box, bgs, parent, children: [], kind: L.kind || null, depth, seg };
    if (!node.kind && lw >= 140 && lh >= 120 && depth < 3) { // a flat-coloured card? then look inside it
      const m = mode(a, b, c, d, i => dAt(i, local) < 26 || anc.some(cc => dAt(i, cc) < 20));
      if (m.frac > .45 && dc(m.c, local) > 30) {
        let tot = 0, non = 0, hit = 0; const per = [];
        for (let x = a + 2; x < c - 2; x += 2) per.push([x, b + 2], [x, d - 3]);
        for (let y = b + 2; y < d - 2; y += 2) per.push([a + 2, y], [c - 3, y]);
        for (const [x, y] of per) { const i = (y * S.W + x) * 4; tot++; if (dAt(i, local) < 26) continue; non++; if (dAt(i, m.c) < 30) hit++; }
        if (non > .5 * tot && hit > .6 * non) { node.kind = 'panel'; node.color = m.c; node.children = segment(L.box, bgs.concat([m.c]), depth + 1, node); }
      }
    }
    nodes.push(node);
  }
  return nodes;
}

/** cut-out canvas for one element; a card's own layer has its children painted over in the card colour */
function makeLayer(n) {
  const [x0, y0, x1, y1] = n.box, w = x1 - x0, h = y1 - y0, local = n.bgs[n.bgs.length - 1];
  const A = flood(x0, y0, w, h, i => dAt(i, local) < 14), sg = n.seg, B = sg.out ? new Uint8Array(w * h) : null;
  if (B) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) B[y * w + x] = sg.out[(y0 + y - sg.y) * sg.w + x0 + x - sg.x];
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), id = g.createImageData(w, h), P = id.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x, i = ((y0 + y) * S.W + x0 + x) * 4, o = k * 4;
    P[o] = S.D[i]; P[o + 1] = S.D[i + 1]; P[o + 2] = S.D[i + 2]; P[o + 3] = (A[k] || (B && B[k])) ? 0 : 255;
  }
  if (n.kind === 'panel') for (const ch of n.children) {
    const cd = ch.alpha, [cx0, cy0, cx1, cy1] = ch.box, cw = cx1 - cx0;
    for (let y = cy0; y < cy1; y++) for (let x = cx0; x < cx1; x++) if (cd[(y - cy0) * cw + x - cx0]) {
      const o = ((y - y0) * w + x - x0) * 4; P[o] = n.color[0]; P[o + 1] = n.color[1]; P[o + 2] = n.color[2]; P[o + 3] = 255;
    }
  }
  g.putImageData(id, 0, 0); n.cv = c;
  n.alpha = new Uint8Array(w * h); for (let k = 0; k < w * h; k++) n.alpha[k] = P[k * 4 + 3] ? 1 : 0;
}
function buildLayers(nodes) { for (const n of nodes) { buildLayers(n.children); makeLayer(n); } }

/** photo-like if many pixels sit off the line between the element colour and its background */
function isImage(n) {
  const [x0, y0, x1, y1] = n.box, w = x1 - x0, h = y1 - y0; if (w < 100 || h < 100) return false;
  const B = n.bgs[n.bgs.length - 1], A = mode(x0, y0, x1, y1, i => dAt(i, B) < 26).c;
  const AB = [A[0] - B[0], A[1] - B[1], A[2] - B[2]], L2 = AB[0] ** 2 + AB[1] ** 2 + AB[2] ** 2 || 1; let n2 = 0, off = 0;
  for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) {
    if (!n.alpha[(y - y0) * w + x - x0]) continue; const i = (y * S.W + x) * 4;
    const p = [S.D[i] - B[0], S.D[i + 1] - B[1], S.D[i + 2] - B[2]];
    let t = (p[0] * AB[0] + p[1] * AB[1] + p[2] * AB[2]) / L2; t = Math.max(0, Math.min(1, t));
    n2++; if (Math.hypot(p[0] - t * AB[0], p[1] - t * AB[1], p[2] - t * AB[2]) > 40) off++;
  }
  return n2 > 0 && off / n2 > .12;
}

function classify() {
  const top = S.nodes, H = S.H, W = S.W;
  const walk = ns => {
    for (const n of ns) {
      const [x0, y0, x1, y1] = n.box, w = x1 - x0, h = y1 - y0;
      if (!n.kind) {
        if (h <= 10 && w >= 60) n.kind = 'hline';
        else if (w <= 10 && h >= 60) n.kind = 'vline';
        else if (isImage(n)) n.kind = 'image';
        else if (n.depth === 0 && w <= 170 && h <= 170 && w / h > .6 && w / h < 1.6 && y0 < H * .18) n.kind = 'badge';
        else if (n.depth === 0 && h >= 75) n.kind = 'reveal';
        else n.kind = 'text';
      }
      walk(n.children);
    }
    for (const n of ns.filter(n => n.kind === 'panel')) { // tallest text in a card = the price / key number
      const tx = n.children.filter(c => c.kind === 'text'); if (tx.length < 2) continue;
      const hs = tx.map(c => c.box[3] - c.box[1]).sort((a, b) => a - b);
      const big = tx.reduce((a, b) => (b.box[3] - b.box[1]) > (a.box[3] - a.box[1]) ? b : a);
      if (big.box[3] - big.box[1] >= 1.4 * hs[hs.length >> 1]) big.kind = 'hero';
    }
  };
  walk(top);
  const low = top.filter(n => n.kind !== 'hline' && n.kind !== 'vline').sort((a, b) => b.box[3] - a.box[3])[0];
  if (low) { const [x0, y0, x1, y1] = low.box, h = y1 - y0, w = x1 - x0; if ((y0 + y1) / 2 > H * .68 && h >= 36 && h <= 180 && w >= 150 && w < W * .92 && low.kind !== 'image') low.kind = 'cta'; }
}

/** load an <img> into state and detect its elements. returns a short status line */
export function analyse(img) {
  const W = 1080, H = Math.round(img.naturalHeight * W / img.naturalWidth / 2) * 2;
  S.W = W; S.H = H;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, W, H);
  S.D = g.getImageData(0, 0, W, H).data; S.img = c;
  S.bg = mode(0, 0, W, H, i => { const p = i / 4, x = p % W, y = (p / W) | 0; return x > 8 && x < W - 9 && y > 8 && y < H - 9; }).c;
  // accent: most vivid colour covering a real share of the poster
  const m = new Map(), D = S.D; let n = 0;
  for (let i = 0; i < D.length; i += 28) { n++; const k = (D[i] >> 4) << 8 | (D[i + 1] >> 4) << 4 | (D[i + 2] >> 4); const e = m.get(k); if (e) { e[0]++; e[1] += D[i]; e[2] += D[i + 1]; e[3] += D[i + 2]; } else m.set(k, [1, D[i], D[i + 1], D[i + 2]]); }
  let best = null, bs = -1;
  for (const e of m.values()) { if (e[0] < n * .004) continue; const c3 = [e[1] / e[0], e[2] / e[0], e[3] / e[0]], mx = Math.max(...c3), mn = Math.min(...c3), sc = (mx ? (mx - mn) / mx : 0) * mx; if (sc > bs) { bs = sc; best = c3.map(v => v | 0); } }
  const light = .3 * S.bg[0] + .6 * S.bg[1] + .1 * S.bg[2] > 128;
  S.accent = bs > 60 ? best : (light ? [14, 14, 14] : [255, 255, 255]);
  S.nodes = [];
  if (mode(0, 0, W, H).frac > .25) {
    S.nodes = segment([0, 0, W, H], [S.bg], 0, null); buildLayers(S.nodes); classify();
  }
  S.flat = []; const f = ns => { for (const x of ns) { S.flat.push(x); f(x.children); } }; f(S.nodes);
  return S.nodes.length ? `${S.flat.length} elemen terdeteksi.` : 'Latar poster tidak polos, jadi dipakai efek zoom pelan untuk seluruh gambar.';
}
