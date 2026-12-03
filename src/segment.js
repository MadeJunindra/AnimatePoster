// Poster analysis: find the background (flat or textured), cut the poster into elements
// (recursive XY-cut, recursing into flat-coloured cards), honour boxes the user marked by hand,
// make a layer per element and guess each element's role.
import { S } from './state.js';

let BGM = null;   // textured posters: 1 per pixel that belongs to the background
let TAKEN = null; // 1 per pixel claimed by a hand-marked element

const dAt = (i, c) => { const D = S.D; return Math.max(Math.abs(D[i] - c[0]), Math.abs(D[i + 1] - c[1]), Math.abs(D[i + 2] - c[2])); };
const dc = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
/** is pixel i "background colour c"? the poster background uses the texture mask when there is one */
const near = (c, i, thr) => (BGM && c === S.bg ? BGM[i >> 2] === 1 : dAt(i, c) < thr);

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

/** flood fill from the border of a w×h grid over cells where pass(k) is true */
function floodGrid(w, h, pass) {
  const out = new Uint8Array(w * h), q = new Int32Array(w * h); let qh = 0, qt = 0;
  const push = k => { if (out[k] || !pass(k)) return; out[k] = 1; q[qt++] = k; };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (qh < qt) { const k = q[qh++], x = k % w; if (x > 0) push(k - 1); if (x < w - 1) push(k + 1); if (k >= w) push(k - w); if (k < (h - 1) * w) push(k + w); }
  return out;
}
const flood = (x0, y0, w, h, nearFn) => floodGrid(w, h, k => nearFn(((y0 + ((k / w) | 0)) * S.W + x0 + k % w) * 4));

/* ---------- background model ---------- */
function buildBackground() {
  const W = S.W, H = S.H, D = S.D, B = 8;
  let border = []; for (let y = 0; y < H; y += 3) for (let x = 0; x < W; x += 3) if (x < B || x >= W - B || y < B || y >= H - B) border.push((y * W + x) * 4);
  S.bg = mode(0, 0, W, H, i => { const p = i / 4, x = p % W, y = (p / W) | 0; return x > B && x < W - B - 1 && y > B && y < H - B - 1; }).c;
  const ds = border.map(i => dAt(i, S.bg)).sort((a, b) => a - b), p = q => ds[Math.min(ds.length - 1, Math.floor(ds.length * q))];
  BGM = null; S.plate = null; S.textured = false;
  if (p(.9) < 8) return; // flat background: exact colour matching works
  // textured: background = close to the median border colour AND grainy (not perfectly flat)
  S.textured = true;
  // elements can touch the poster edge (flags, people): only use border pixels that look like the background
  const m0 = S.bg; border = border.filter(i => dAt(i, m0) < 18);
  const med = [0, 1, 2].map(ch => { const v = border.map(i => D[i + ch]).sort((a, b) => a - b); return v[v.length >> 1]; });
  S.bg = med;
  const ds2 = border.map(i => dAt(i, med)).sort((a, b) => a - b);
  const T = Math.max(14, Math.min(40, ds2[Math.floor(ds2.length * .97)] + 6));
  // anything brighter than the brightest background seen on the border is an element (white cards, flags)
  const lum = i => D[i] * .3 + D[i + 1] * .59 + D[i + 2] * .11;
  const ls = border.map(lum).sort((a, b) => a - b), lumMax = ls[Math.floor(ls.length * .99)] + 3;
  const fg = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, d = dAt(i, med);
    const hue = Math.abs((D[i + 2] - D[i]) - (med[2] - med[0])) + Math.abs((D[i + 1] - D[i]) - (med[1] - med[0]));
    if (d >= T || hue > 9 || lum(i) > lumMax) { fg[y * W + x] = 1; continue; }
    if (d <= 6 || x === 0 || y === 0 || x === W - 1 || y === H - 1) continue;
    let s = 0; // flatness: mean abs difference to the 8 neighbours
    for (let yy = -1; yy <= 1; yy++) for (let xx = -1; xx <= 1; xx++) { const j = i + (yy * W + xx) * 4; s += Math.abs(D[i] - D[j]) + Math.abs(D[i + 1] - D[j + 1]) + Math.abs(D[i + 2] - D[j + 2]); }
    if (s / 24 < 1) fg[y * W + x] = 1;
  }
  BGM = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { // drop specks: a foreground pixel needs foreground neighbours
    const k = y * W + x; if (!fg[k]) { BGM[k] = 1; continue; }
    let c = 0; for (let yy = -1; yy <= 1; yy++) for (let xx = -1; xx <= 1; xx++) { const a = x + xx, b = y + yy; if (a >= 0 && b >= 0 && a < W && b < H && fg[b * W + a]) c++; }
    if (c < 4) BGM[k] = 1;
  }
  // background plate: the real texture, with element areas filled by the local average + grain
  const BS = 32, bw = Math.ceil(W / BS), bh = Math.ceil(H / BS), acc = new Float64Array(bw * bh * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = y * W + x; if (!BGM[k]) continue; const b = ((y / BS | 0) * bw + (x / BS | 0)) * 4; acc[b] += D[k * 4]; acc[b + 1] += D[k * 4 + 1]; acc[b + 2] += D[k * 4 + 2]; acc[b + 3]++; }
  const blk = new Float64Array(bw * bh * 3), have = new Uint8Array(bw * bh);
  for (let b = 0; b < bw * bh; b++) if (acc[b * 4 + 3] > 20) { have[b] = 1; for (let c = 0; c < 3; c++) blk[b * 3 + c] = acc[b * 4 + c] / acc[b * 4 + 3]; }
  for (let pass = 0; pass < 200; pass++) { // spread known blocks into empty ones
    let left = 0; const nh = have.slice();
    for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
      const b = by * bw + bx; if (have[b]) continue; left++; let n = 0; const s = [0, 0, 0];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = bx + dx, Y = by + dy; if (X < 0 || Y < 0 || X >= bw || Y >= bh) continue; const o = Y * bw + X; if (!have[o]) continue; n++; for (let c = 0; c < 3; c++) s[c] += blk[o * 3 + c]; }
      if (n) { for (let c = 0; c < 3; c++) blk[b * 3 + c] = s[c] / n; nh[b] = 1; }
    }
    have.set(nh); if (!left) break;
  }
  const pc = document.createElement('canvas'); pc.width = W; pc.height = H; const pg = pc.getContext('2d'), id = pg.createImageData(W, H), P = id.data;
  let r = 12345;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = y * W + x, o = k * 4;
    if (BGM[k]) { P[o] = D[o]; P[o + 1] = D[o + 1]; P[o + 2] = D[o + 2]; }
    else {
      const fx = Math.max(0, Math.min(bw - 1.001, x / BS - .5)), fy = Math.max(0, Math.min(bh - 1.001, y / BS - .5));
      const ix = fx | 0, iy = fy | 0, tx = fx - ix, ty = fy - iy, jx = Math.min(bw - 1, ix + 1), jy = Math.min(bh - 1, iy + 1);
      r = r * 16807 % 2147483647; const n = (r % 7) - 3;
      for (let ch = 0; ch < 3; ch++) {
        const a = blk[(iy * bw + ix) * 3 + ch], b = blk[(iy * bw + jx) * 3 + ch], c = blk[(jy * bw + ix) * 3 + ch], d = blk[(jy * bw + jx) * 3 + ch];
        P[o + ch] = (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty + n;
      }
    }
    P[o + 3] = 255;
  }
  pg.putImageData(id, 0, 0); S.plate = pc;
}

/* ---------- hand-marked elements ---------- */
function claimManual(fg, X0, Y0, w) {
  const out = [];
  TAKEN = new Uint8Array(S.W * S.H);
  S.manual.forEach((mb, idx) => {
    const bx0 = Math.max(0, Math.round(mb[0])), by0 = Math.max(0, Math.round(mb[1])), bx1 = Math.min(S.W, Math.round(mb[2])), by1 = Math.min(S.H, Math.round(mb[3]));
    const bw = bx1 - bx0, bh = by1 - by0; if (bw < 4 || bh < 4) return;
    const isFg = (x, y) => fg[(y - Y0) * w + (x - X0)] === 1;
    const m = mode(bx0, by0, bx1, by1, i => { const p = i / 4; return !isFg(p % S.W, (p / S.W) | 0); });
    let fgCount = 0; for (let y = by0; y < by1; y++) for (let x = bx0; x < bx1; x++) if (isFg(x, y)) fgCount++;
    const mask = new Uint8Array(bw * bh);
    if (m.frac > .35 && fgCount > 50) {
      // a solid shape (card, button): its main colour + everything it encloses, nothing it only touches
      const comp = new Uint8Array(bw * bh);
      for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { const i = ((by0 + y) * S.W + bx0 + x) * 4; if (isFg(bx0 + x, by0 + y) && dAt(i, m.c) < 40) comp[y * bw + x] = 1; }
      const reach = floodGrid(bw, bh, k => !comp[k]);
      for (let k = 0; k < bw * bh; k++) mask[k] = reach[k] ? 0 : 1;
    } else {
      for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) if (isFg(bx0 + x, by0 + y)) mask[y * bw + x] = 1;
    }
    for (let r = 0; r < 2; r++) { // take the anti-aliased fringe too, so no thin outline stays behind
      const m2 = mask.slice();
      for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
        const k = y * bw + x; if (m2[k] || !isFg(bx0 + x, by0 + y)) continue;
        if ((x > 0 && m2[k - 1]) || (x < bw - 1 && m2[k + 1]) || (y > 0 && m2[k - bw]) || (y < bh - 1 && m2[k + bw])) mask[k] = 1;
      }
    }
    // tight box around the mask
    let a = bw, b = bh, c = -1, d = -1;
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) if (mask[y * bw + x]) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; }
    if (c < 0) return;
    const tw = c - a + 1, th = d - b + 1, tm = new Uint8Array(tw * th);
    for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
      if (!mask[(y + b) * bw + x + a]) continue; const gx = bx0 + a + x, gy = by0 + b + y;
      if (TAKEN[gy * S.W + gx]) continue; // an earlier mark already owns this pixel
      tm[y * tw + x] = 1; TAKEN[gy * S.W + gx] = 1; fg[(gy - Y0) * w + (gx - X0)] = 0;
    }
    out.push({ box: [bx0 + a, by0 + b, bx0 + a + tw, by0 + b + th], mask: tm, manualIdx: idx });
  });
  return out;
}

/* ---------- XY-cut segmentation ---------- */
function segment(box, bgs, depth, parent) {
  const [X0, Y0, X1, Y1] = box, w = X1 - X0, h = Y1 - Y0, local = bgs[bgs.length - 1], anc = bgs.slice(0, -1);
  // pixels of outer backgrounds reachable from this card's border (rounded corners, notches), and
  // for a hand-marked card everything outside its shape
  let out = anc.length ? flood(X0, Y0, w, h, i => anc.some(c => near(c, i, 20))) : null;
  if (parent && parent.mask) { out = out || new Uint8Array(w * h); for (let k = 0; k < w * h; k++) if (!parent.mask[k]) out[k] = 1; }
  const seg = { x: X0, y: Y0, w, out: out ? out.slice() : null };
  if (out) for (let r = 0; r < 2; r++) { // grow by 2px to swallow anti-aliased edges
    const o2 = out.slice();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = y * w + x; if (o2[k]) continue; if ((x > 0 && o2[k - 1]) || (x < w - 1 && o2[k + 1]) || (y > 0 && o2[k - w]) || (y < h - 1 && o2[k + w])) out[k] = 1; }
  }
  const fg = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = y * w + x; if (out && out[k]) continue; if (!near(local, ((Y0 + y) * S.W + X0 + x) * 4, 26)) fg[k] = 1; }
  const leaves = [];
  if (depth === 0 && S.manual.length) for (const m of claimManual(fg, X0, Y0, w)) leaves.push({ ...m, kind: null });
  else if (depth === 0) TAKEN = null;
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
    const node = { box: L.box, bgs, parent, children: [], kind: L.kind || null, depth, seg, mask: L.mask || null, manualIdx: L.manualIdx ?? null,
      inManual: !!(parent && (parent.mask || parent.inManual)) };
    if (!node.kind && lw >= 140 && lh >= 90 && depth < 3) { // a flat-coloured card? then look inside it
      const inMask = i => { if (!node.mask) return true; const p = i / 4, x = p % S.W - a, y = ((p / S.W) | 0) - b; return node.mask[y * lw + x] === 1; };
      const m = mode(a, b, c, d, i => !inMask(i) || near(local, i, 26) || anc.some(cc => near(cc, i, 20)));
      if (m.frac > (node.mask ? .4 : .45) && dc(m.c, local) > (node.mask ? 18 : 30)) {
        let tot = 0, non = 0, hit = 0; const per = [];
        for (let x = a + 2; x < c - 2; x += 2) per.push([x, b + 2], [x, d - 3]);
        for (let y = b + 2; y < d - 2; y += 2) per.push([a + 2, y], [c - 3, y]);
        for (const [x, y] of per) { const i = (y * S.W + x) * 4; tot++; if (!inMask(i) || near(local, i, 26)) continue; non++; if (dAt(i, m.c) < 30) hit++; }
        const solid = node.mask ? true : (non > .5 * tot && hit > .6 * non);
        if (solid && (lh >= 120 || node.mask)) { node.kind = 'panel'; node.color = m.c; node.children = segment(L.box, bgs.concat([m.c]), depth + 1, node); }
      }
    }
    nodes.push(node);
  }
  return nodes;
}

/* ---------- layers ---------- */
function inpaint(P, w, h, hole) { // fill holes outward from their edges (premultiplied average of 8 neighbours)
  let left = 0; for (let k = 0; k < w * h; k++) if (hole[k]) { left++; P[k * 4 + 3] = 0; }
  for (let pass = 0; pass < 400 && left; pass++) {
    const fill = [];
    for (let k = 0; k < w * h; k++) {
      if (!hole[k]) continue; const x = k % w, y = (k / w) | 0; let n = 0, r = 0, g = 0, b = 0, a = 0;
      for (let yy = -1; yy <= 1; yy++) for (let xx = -1; xx <= 1; xx++) {
        const X = x + xx, Y = y + yy; if ((!xx && !yy) || X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; if (hole[j]) continue;
        const o = j * 4, al = P[o + 3] / 255; n++; r += P[o] * al; g += P[o + 1] * al; b += P[o + 2] * al; a += al;
      }
      if (n) fill.push([k, r, g, b, a, n]);
    }
    if (!fill.length) break;
    for (const [k, r, g, b, a, n] of fill) { const o = k * 4; P[o] = a ? r / a : 0; P[o + 1] = a ? g / a : 0; P[o + 2] = a ? b / a : 0; P[o + 3] = Math.round(a / n * 255); hole[k] = 0; left--; }
  }
}

/** cut-out canvas for one element; a card's own layer has its children painted over in the card colour */
function makeLayer(n) {
  const [x0, y0, x1, y1] = n.box, w = x1 - x0, h = y1 - y0, local = n.bgs[n.bgs.length - 1];
  const sg = n.seg, A = n.mask ? null : flood(x0, y0, w, h, i => near(local, i, 14)), B = sg.out ? new Uint8Array(w * h) : null;
  if (B) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) B[y * w + x] = sg.out[(y0 + y - sg.y) * sg.w + x0 + x - sg.x];
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), id = g.createImageData(w, h), P = id.data;
  const hole = TAKEN && !n.mask && !n.inManual ? new Uint8Array(w * h) : null;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x, i = ((y0 + y) * S.W + x0 + x) * 4, o = k * 4;
    P[o] = S.D[i]; P[o + 1] = S.D[i + 1]; P[o + 2] = S.D[i + 2];
    const vis = n.mask ? n.mask[k] : !(A[k] || (B && B[k]));
    P[o + 3] = vis ? S.D[i + 3] : 0; // layers keep their own soft edges
    if (hole && vis && TAKEN[i >> 2]) hole[k] = 1;
  }
  if (hole) inpaint(P, w, h, hole);
  if (n.kind === 'panel') for (const ch of n.children) {
    const cd = ch.alpha, [cx0, cy0, cx1, cy1] = ch.box, cw = cx1 - cx0;
    for (let y = cy0; y < cy1; y++) for (let x = cx0; x < cx1; x++) if (cd[(y - cy0) * cw + x - cx0]) {
      const o = ((y - y0) * w + x - x0) * 4; P[o] = n.color[0]; P[o + 1] = n.color[1]; P[o + 2] = n.color[2]; P[o + 3] = 255;
    }
  }
  g.putImageData(id, 0, 0); n.cv = c;
  n.alpha = new Uint8Array(w * h); for (let k = 0; k < w * h; k++) n.alpha[k] = P[k * 4 + 3] > 127 ? 1 : 0;
}
function buildLayers(nodes) { for (const n of nodes) { buildLayers(n.children); makeLayer(n); } }

/** photo-like if many pixels sit off the line between the element colour and its background */
function isImage(n) {
  const [x0, y0, x1, y1] = n.box, w = x1 - x0, h = y1 - y0; if (w < 100 || h < 100) return false;
  const B = n.bgs[n.bgs.length - 1], A = mode(x0, y0, x1, y1, i => near(B, i, 26)).c;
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
        else if (n.depth === 0 && w <= 170 && h <= 170 && w / h > .6 && w / h < 1.6 && y0 < H * .3) n.kind = 'badge';
        else if (n.depth === 0 && h >= 75) n.kind = 'reveal';
        else n.kind = 'text';
      }
      walk(n.children);
    }
    for (const n of ns.filter(n => n.kind === 'panel')) { // tallest text in a card = the price / key number
      const tx = n.children.filter(c => c.kind === 'text' || c.kind === 'reveal'); if (tx.length < 2) continue;
      const hs = tx.map(c => c.box[3] - c.box[1]).sort((a, b) => a - b);
      const big = tx.reduce((a, b) => (b.box[3] - b.box[1]) > (a.box[3] - a.box[1]) ? b : a);
      if (big.box[3] - big.box[1] >= 1.4 * hs[hs.length >> 1]) big.kind = 'hero';
    }
  };
  walk(top);
  const low = top.filter(n => n.kind !== 'hline' && n.kind !== 'vline' && n.kind !== 'image').sort((a, b) => b.box[3] - a.box[3])[0];
  if (low) { const [x0, y0, x1, y1] = low.box, h = y1 - y0, w = x1 - x0; if ((y0 + y1) / 2 > H * .6 && h >= 36 && h <= 180 && w >= 150 && w < W * .92) low.kind = 'cta'; }
}

/** sharp downscale: halve step by step, then one high-quality draw (a single 4x drawImage aliases badly) */
export function hqDraw(g, img, x, y, w, h) {
  let src = img, sw = img.naturalWidth || img.width, sh = img.naturalHeight || img.height;
  while (sw > w * 2 && sh > h * 2) {
    const c = document.createElement('canvas'); c.width = Math.round(sw / 2); c.height = Math.round(sh / 2);
    const cg = c.getContext('2d'); cg.imageSmoothingQuality = 'high'; cg.drawImage(src, 0, 0, c.width, c.height);
    src = c; sw = c.width; sh = c.height;
  }
  g.imageSmoothingQuality = 'high'; g.drawImage(src, x, y, w, h);
}

/** load an <img> into state (pixels, background, accent). call segmentAll() after */
export function loadImage(img) {
  const W = 1080, H = Math.round(img.naturalHeight * W / img.naturalWidth / 2) * 2;
  S.W = W; S.H = H;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true }); hqDraw(g, img, 0, 0, W, H);
  S.D = g.getImageData(0, 0, W, H).data; S.img = c; S.srcW = img.naturalWidth;
  buildBackground();
  // accent: most vivid colour covering a real share of the poster
  const m = new Map(), D = S.D; let n = 0;
  for (let i = 0; i < D.length; i += 28) { n++; const k = (D[i] >> 4) << 8 | (D[i + 1] >> 4) << 4 | (D[i + 2] >> 4); const e = m.get(k); if (e) { e[0]++; e[1] += D[i]; e[2] += D[i + 1]; e[3] += D[i + 2]; } else m.set(k, [1, D[i], D[i + 1], D[i + 2]]); }
  let best = null, bs = -1;
  for (const e of m.values()) { if (e[0] < n * .004) continue; const c3 = [e[1] / e[0], e[2] / e[0], e[3] / e[0]], mx = Math.max(...c3), mn = Math.min(...c3), sc = (mx ? (mx - mn) / mx : 0) * mx; if (sc > bs) { bs = sc; best = c3.map(v => v | 0); } }
  const light = .3 * S.bg[0] + .6 * S.bg[1] + .1 * S.bg[2] > 128;
  S.accent = bs > 60 ? best : (light ? [14, 14, 14] : [255, 255, 255]);
}

/** where a layer image sits on the poster: full frame if it has the poster's shape,
 *  otherwise at the poster's own pixel density (or half the width) in the middle */
export function placeLayer(L) {
  const W = S.W, H = S.H;
  if (Math.abs(L.nw / L.nh - W / H) < .01) { L.s = W / L.nw; L.x = 0; L.y = 0; return; }
  let s = S.srcW ? W / S.srcW : 1; const w = L.nw * s;
  if (w > W * .9 || w < W * .08) s = W * .5 / L.nw;
  if (L.nh * s > H * .9) s = H * .9 / L.nh;
  L.s = s; L.x = (W - L.nw * s) / 2; L.y = (H - L.nh * s) / 2;
}
/** draw a layer at its position into poster-sized pixels: transparent = background, the rest = elements */
export function makeLayerData(L) {
  const c = document.createElement('canvas'); c.width = S.W; c.height = S.H;
  const g = c.getContext('2d', { willReadFrequently: true });
  hqDraw(g, L.im, L.x, L.y, L.nw * L.s, L.nh * L.s);
  L.D = g.getImageData(0, 0, S.W, S.H).data;
}
function segmentLayer(L, idx) {
  const save = { D: S.D, bg: S.bg, BGM, TAKEN, manual: S.manual, nodes: S.nodes };
  try {
    S.D = L.D; S.bg = save.bg.slice(); S.manual = []; TAKEN = null; // new bg reference: near() then reads the mask below
    BGM = new Uint8Array(S.W * S.H); for (let k = 0; k < BGM.length; k++) BGM[k] = L.D[k * 4 + 3] < 16 ? 1 : 0;
    const nodes = segment([0, 0, S.W, S.H], [S.bg], 0, null); buildLayers(nodes);
    S.nodes = nodes; classify();
    for (const n of nodes) n.layer = idx + 1;
    return nodes;
  } finally { S.D = save.D; S.bg = save.bg; BGM = save.BGM; TAKEN = save.TAKEN; S.manual = save.manual; S.nodes = save.nodes; }
}

/** detect elements (keeps hand-marked boxes in S.manual, adds S.layers on top). returns a short status line */
export function segmentAll() {
  const W = S.W, H = S.H;
  let bgShare;
  if (BGM) { let s = 0; for (let k = 0; k < BGM.length; k += 7) s += BGM[k]; bgShare = s / Math.ceil(BGM.length / 7); }
  else { let n = 0, t = 0; for (let i = 0; i < S.D.length; i += 28) { t++; if (dAt(i, S.bg) < 26) n++; } bgShare = n / t; }
  S.nodes = []; S.basePlate = null;
  if (bgShare > .2 || S.manual.length) { S.nodes = segment([0, 0, W, H], [S.bg], 0, null); buildLayers(S.nodes); classify(); }
  const baseCount = S.nodes.length;
  let layerNodes = [];
  S.layers.forEach((L, i) => { layerNodes = layerNodes.concat(segmentLayer(L, i)); });
  if (!baseCount && layerNodes.length) S.basePlate = S.img; // busy poster + layers: poster stays still behind them
  S.nodes = S.nodes.concat(layerNodes);
  S.flat = []; const f = ns => { for (const x of ns) { S.flat.push(x); f(x.children); } }; f(S.nodes);
  const tex = S.textured ? ' Latar bertekstur dipertahankan.' : '';
  const lay = S.layers.length ? ` ${S.layers.length} layer ditumpuk.` : '';
  return S.nodes.length ? `${S.flat.length} elemen terdeteksi.${tex}${lay}` : 'Latar poster terlalu ramai untuk dipotong otomatis. Dipakai efek zoom pelan; tandai elemen manual atau tambah layer untuk menganimasikannya.';
}
