// painter.js — gouache toolkit, atmospheric lighting and the four hand-painted room backdrops.
// A room is painted once per story state into a cached offscreen canvas: sky, a graded "land" layer,
// warm and cool light pools, then paper grain. Nothing here is a flat geometric box: every mass is a
// wash (mottled fill, clipped brush dabs, ragged edge).
export const W = 1280;
export const H = 720;
export const TAU = Math.PI * 2;
export const FONT = 'Palatino, "Palatino Linotype", "Book Antiqua", P052, "URW Palladio L", Georgia, "Bitstream Charter", "Liberation Serif", serif';

// Anchors shared with world.js: hotspots and walking targets stand on these.
export const QUAY = { clock: [445, 248, 58], gate: [410, 452], door: [615, 450], wheel: [724, 430], lamp: [778, 300], orlov: [884, 508], brazier: [972, 508], board: [1152, 366], skiff: [1076, 520], arch: [86, 468], steps: [104, 560] };
export const FOUNDRY = { bell: [640, 290], bench: [270, 470], flask: [352, 430], chest: [850, 530], rack: [240, 290], chalk: [872, 276], forge: [1130, 400], anvil: [985, 524], door: [52, 486] };
export const CISTERN = { mural: [620, 262], valve: [150, 330], satchel: [1128, 584], mirrors: [[360, 430], [640, 404], [920, 430]], vault: [1015, 300], pool: [640, 494, 300, 40], eye: [640, 492], stairs: [60, 560] };
export const BELFRY = { wheel: [640, 392, 96], cradle: [640, 300], anchor: [640, 262], crank: [1096, 430], lantern: [150, 300], view: [640, 300], stairs: [70, 570] };

// ---- colour and randomness
export function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hexes = new Map();
function rgb(hex) {
  let v = hexes.get(hex);
  if (!v) {
    const n = parseInt(hex.slice(1), 16);
    v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    hexes.set(hex, v);
  }
  return v;
}
const lift = (v, l) => Math.max(0, Math.min(255, Math.round(l >= 0 ? v + (255 - v) * l : v * (1 + l))));
/** A hex colour lightened (l > 0) or darkened (l < 0) by a fraction, as rgba(). */
export function tone(hex, l = 0, a = 1) {
  const [r, g, b] = rgb(hex);
  return `rgba(${lift(r, l)},${lift(g, l)},${lift(b, l)},${a})`;
}
/** The same, as a hex string that can be fed back into tone(). */
export function shade(hex, l = 0) {
  const [r, g, b] = rgb(hex);
  return '#' + [r, g, b].map((v) => lift(v, l).toString(16).padStart(2, '0')).join('');
}

// ---- shapes
export const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
/** A lumpy closed outline around an ellipse; `j` is the radial jitter. */
export function blob(cx, cy, rx, ry, n = 14, j = 0.16, seed = 1) {
  const r = makeRng(seed);
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU, k = 1 + (r() - 0.5) * 2 * j;
    return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
  });
}
/** Points of a round-headed arch: `w` wide, `h` tall, standing on `base`. */
export function archPts(cx, base, w, h, n = 10) {
  const r = w / 2, sy = base - h + r;
  return [[cx - r, base], ...Array.from({ length: n + 1 }, (_, i) => [cx + Math.cos(Math.PI + (i / n) * Math.PI) * r, sy + Math.sin(Math.PI + (i / n) * Math.PI) * r]), [cx + r, base]];
}
function bounds(pts) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return [x0, y0, x1 - x0, y1 - y0];
}
export function tracePath(c, pts, smooth = false) {
  c.beginPath();
  if (!smooth) {
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  } else {
    const n = pts.length;
    c.moveTo((pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2);
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n];
      c.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
    }
  }
  c.closePath();
}
export function archPath(c, cx, base, w, h) { tracePath(c, archPts(cx, base, w, h)); }
export function archStroke(c, cx, base, w, h) {
  const r = w / 2, sy = base - h + r;
  c.beginPath(); c.moveTo(cx - r, base); c.lineTo(cx - r, sy); c.arc(cx, sy, r, Math.PI, TAU); c.lineTo(cx + r, base);
}

// ---- brushwork
/** Gouache wash: base fill, clipped brush dabs of varying tone, and a broken darker edge. */
export function wash(c, pts, col, o = {}) {
  const { a = 1, dabs = 30, vary = 0.1, seed = 3, dw = 46, dh = 11, ang = 0.3, edge = 0.3, smooth = false, grad = null } = o;
  const [x0, y0, w, h] = bounds(pts);
  const r = makeRng(seed * 7919 + Math.round(x0 * 3 + y0 * 5));
  const trace = () => tracePath(c, pts, smooth);
  c.save();
  trace();
  c.globalAlpha = a;
  c.fillStyle = grad ?? col;
  c.fill();
  c.clip();
  const n = Math.round(dabs * Math.min(5, Math.max(0.3, (w * h) / 30000)));
  for (let i = 0; i < n; i++) {
    c.fillStyle = tone(col, (r() - 0.5) * 2 * vary, 0.08 + r() * 0.14);
    c.beginPath();
    c.ellipse(x0 + r() * w, y0 + r() * h, dw * (0.3 + r()), dh * (0.3 + r()), (r() - 0.5) * ang, 0, TAU);
    c.fill();
  }
  c.restore();
  if (edge) {
    c.save();
    c.globalAlpha = a * edge;
    c.strokeStyle = tone(col, -0.45);
    c.lineWidth = 1.5;
    c.setLineDash([8 + r() * 12, 5 + r() * 9]);
    trace();
    c.stroke();
    c.restore();
  }
}
/** A soft radial light. `mode` is the composite operation: 'screen' for glow, 'multiply' for shade. */
export function glow(c, x, y, r, col, a = 0.5, mode = 'screen', ry = r) {
  c.save();
  c.globalCompositeOperation = mode;
  c.translate(x, y);
  c.scale(1, ry / r);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, tone(col, 0, a));
  g.addColorStop(0.45, tone(col, 0, a * 0.42));
  g.addColorStop(1, tone(col, 0, 0));
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.fill();
  c.restore();
}
/** A lantern's light cone falling from (x, y). */
export function cone(c, x, y, spread, len, col, a = 0.3, lean = 0) {
  c.save();
  c.globalCompositeOperation = 'screen';
  const g = c.createLinearGradient(0, y, 0, y + len);
  g.addColorStop(0, tone(col, 0, a));
  g.addColorStop(1, tone(col, 0, 0));
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(x - 6, y);
  c.lineTo(x + 6, y);
  c.lineTo(x + spread + lean, y + len);
  c.lineTo(x - spread + lean, y + len);
  c.closePath();
  c.fill();
  c.restore();
}
/** Streaky reflection of a light on wet ground. */
export function reflect(c, x, y0, y1, w, col, a) {
  c.save();
  c.globalCompositeOperation = 'screen';
  const g = c.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, tone(col, 0, a));
  g.addColorStop(1, tone(col, 0, 0));
  c.fillStyle = g;
  for (let i = 0; i < 10; i++) {
    const t = i / 10, ww = w * (0.3 + t);
    c.fillRect(x - ww * (0.5 + 0.35 * Math.sin(i * 2.3)), y0 + (y1 - y0) * t, ww, (y1 - y0) / 13);
  }
  c.restore();
}
/** Coursed stone blocks clipped to a polygon. */
export function masonry(c, pts, o = {}) {
  const { bw = 44, bh = 22, col = '#bdb7a5', seed = 3, vary = 0.13, a = 1 } = o;
  const r = makeRng(seed);
  const [x0, y0, w, h] = bounds(pts);
  wash(c, pts, col, { dabs: 16, seed, a });
  c.save();
  tracePath(c, pts);
  c.clip();
  c.globalAlpha = a;
  for (let j = 0, yy = y0 - bh * 0.3; yy < y0 + h; j++, yy += bh) {
    for (let xx = x0 - (j % 2) * bw * 0.5 - r() * 8; xx < x0 + w; xx += bw * (0.82 + r() * 0.36)) {
      const ww = bw * (0.82 + r() * 0.36);
      c.fillStyle = tone(col, (r() - 0.5) * 2 * vary, 0.35 + r() * 0.4);
      c.fillRect(xx + 1, yy + 1, ww - 2, bh - 2);
      c.fillStyle = tone(col, 0.3, 0.3);
      c.fillRect(xx + 1, yy + 1, ww - 3, 2);
      c.fillStyle = tone(col, -0.5, 0.55);
      c.fillRect(xx, yy + bh - 1.5, ww, 1.5);
      c.fillRect(xx + ww - 1.5, yy, 1.5, bh);
    }
  }
  c.restore();
}
/** Wet cobbles in perspective: rows grow toward the viewer, each stone with a top glint. */
export function cobbles(c, x, y, w, h, o = {}) {
  const { col = '#6c7890', rows = 10, seed = 5, curve = 1.3 } = o;
  const r = makeRng(seed);
  wash(c, box(x, y, w, h), shade(col, -0.42), { dabs: 30, seed, edge: 0 });
  for (let j = 0; j < rows; j++) {
    const y0 = y + h * (j / rows) ** curve, ch = y + h * ((j + 1) / rows) ** curve - y0, cw = 12 + 44 * (j / rows);
    for (let xx = x - r() * cw; xx < x + w; xx += cw * (0.86 + r() * 0.28)) {
      const ww = cw * (0.84 + r() * 0.2);
      c.fillStyle = tone(col, (r() - 0.5) * 0.36);
      c.beginPath(); c.roundRect(xx + 1, y0 + 1, ww - 2, ch - 2, ch * 0.3); c.fill();
      c.fillStyle = tone(col, 0.42, 0.2 + r() * 0.22);
      c.beginPath(); c.roundRect(xx + 2.5, y0 + 1.5, ww - 6, ch * 0.28, ch * 0.15); c.fill();
    }
  }
}
let grainTile;
/** Paper tooth and canvas weave over the whole frame. */
export function grain(c, a = 0.5) {
  if (!grainTile) {
    grainTile = document.createElement('canvas');
    grainTile.width = grainTile.height = 256;
    const g = grainTile.getContext('2d'), im = g.createImageData(256, 256), r = makeRng(99);
    for (let i = 0; i < im.data.length; i += 4) {
      const v = r(), weave = (i / 4) % 256 % 3 === 0 || Math.floor(i / 4 / 256) % 3 === 0 ? 1.35 : 1;
      const s = v < 0.5 ? 0 : 255;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = s;
      im.data[i + 3] = Math.min(255, Math.abs(v - 0.5) * 150 * weave);
    }
    g.putImageData(im, 0, 0);
  }
  c.save();
  c.globalAlpha = a;
  c.globalCompositeOperation = 'overlay';
  c.fillStyle = c.createPattern(grainTile, 'repeat');
  c.fillRect(0, 0, W, H);
  c.restore();
}
/** Large soft blooms that break up even fills, the way a wet wash dries unevenly. */
export function mottle(c, seed, col, a = 0.06, n = 120) {
  const r = makeRng(seed);
  for (let i = 0; i < n; i++) glow(c, r() * W, r() * H, 40 + r() * 130, col, a * (0.4 + r()), i % 2 ? 'screen' : 'multiply', 20 + r() * 60);
}
export function vignette(c, a = 0.5) {
  const g = c.createRadialGradient(W / 2, H * 0.46, H * 0.42, W / 2, H * 0.46, H * 1.05);
  g.addColorStop(0, 'rgba(4,8,24,0)');
  g.addColorStop(1, `rgba(4,8,24,${a})`);
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
}
function layer() {
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  return cv;
}
/** Multiply a transparent layer by a vertical colour ramp, touching only its painted pixels. */
function grade(l, top, bottom) {
  const m = layer(), mc = m.getContext('2d');
  mc.drawImage(l.canvas, 0, 0);
  mc.globalCompositeOperation = 'source-in';
  const g = mc.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  mc.fillStyle = g;
  mc.fillRect(0, 0, W, H);
  l.globalCompositeOperation = 'multiply';
  l.drawImage(m, 0, 0);
  l.globalCompositeOperation = 'source-over';
}
/** A little hanging lantern: bracket, cap, glass, flame. */
function lantern(c, x, y, s = 1) {
  c.fillStyle = '#161b26';
  c.fillRect(x - 9 * s, y - 15 * s, 18 * s, 4 * s);
  c.fillRect(x - 1.5 * s, y - 22 * s, 3 * s, 8 * s);
  c.beginPath(); c.moveTo(x - 8 * s, y - 11 * s); c.lineTo(x, y - 19 * s); c.lineTo(x + 8 * s, y - 11 * s); c.fill();
  wash(c, [[x - 8 * s, y - 11 * s], [x + 8 * s, y - 11 * s], [x + 6 * s, y + 9 * s], [x - 6 * s, y + 9 * s]], '#ffd98a', { dabs: 3, dw: 6, dh: 4, seed: 4, edge: 0.5 });
  c.fillStyle = '#161b26';
  c.fillRect(x - 7 * s, y + 9 * s, 14 * s, 3 * s);
  c.fillRect(x - 8 * s, y - 11 * s, 1.6 * s, 20 * s);
  c.fillRect(x + 6.4 * s, y - 11 * s, 1.6 * s, 20 * s);
}

// ---- 1. Tide-Gate Quay
function paintQuay(c, st) {
  const open = !!(st.flags ?? {}).lockOpen, r = makeRng(11);
  const g = c.createLinearGradient(0, 0, 0, 372);
  g.addColorStop(0, '#0a1433'); g.addColorStop(0.45, '#12305c'); g.addColorStop(0.8, '#1d5a70'); g.addColorStop(1, '#3d8f90');
  c.fillStyle = g;
  c.fillRect(0, 0, W, 470);
  glow(c, 300, 372, 460, '#5cb8ac', 0.3, 'screen', 110);
  glow(c, 760, 204, 210, '#bfeae2', 0.42, 'screen');
  for (let i = 0; i < 90; i++) {
    const s = r() < 0.12 ? 2.2 : 1.3;
    c.fillStyle = tone('#d6eef2', 0, 0.25 + r() * 0.6);
    c.fillRect(r() * W, r() * 300, s, s);
  }
  wash(c, blob(760, 204, 31, 31, 18, 0.02, 5), '#f3f4e3', { dabs: 8, vary: 0.06, seed: 5, edge: 0.25 });
  [[170, 168, 250, 30], [520, 128, 250, 26], [930, 150, 300, 36], [1150, 250, 230, 28], [650, 262, 250, 22], [250, 268, 190, 20], [990, 300, 200, 16], [60, 96, 200, 26]].forEach(([x, y, rx, ry], i) => {
    wash(c, blob(x, y, rx, ry, 16, 0.3, 20 + i), '#0b1840', { a: 0.5, dabs: 26, dw: 80, dh: 11, seed: 30 + i, edge: 0.15, smooth: true });
    wash(c, blob(x + 14, y + ry * 0.5, rx * 0.8, ry * 0.36, 14, 0.3, 50 + i), '#58a6ac', { a: 0.2, dabs: 12, dw: 60, dh: 7, seed: 60 + i, edge: 0, smooth: true });
  });
  wash(c, blob(822, 238, 190, 12, 14, 0.3, 77), '#10244c', { a: 0.55, dabs: 10, seed: 77, edge: 0, smooth: true });

  const L = layer(), l = L.getContext('2d');
  const sg = l.createLinearGradient(0, 356, 0, 470);
  sg.addColorStop(0, '#3d8d98'); sg.addColorStop(1, '#1d4d69');
  l.fillStyle = sg;
  l.fillRect(0, 356, W, 120);
  for (let i = 0; i < 110; i++) {
    l.fillStyle = tone('#9fdcd6', 0, 0.05 + r() * 0.14);
    l.fillRect(r() * W, 360 + r() * 100, 20 + r() * 70, 1 + r() * 1.5);
  }
  const hillY = (x) => 354 - 50 * Math.max(0, Math.sin(((x - 720) / 560) * Math.PI)) ** 1.2;
  const hill = [[690, 358]];
  for (let x = 700; x <= 1280; x += 14) hill.push([x, hillY(x) - r() * 5]);
  hill.push([1280, 358]);
  wash(l, hill, '#1b3a56', { dabs: 24, seed: 9, edge: 0 });
  for (let i = 0; i < 17; i++) {
    const x = 770 + i * 29 + r() * 9, y = hillY(x) - 4, w = 15 + r() * 10, h = 9 + r() * 8;
    l.fillStyle = tone('#28506c', (r() - 0.5) * 0.3);
    l.fillRect(x, y - h, w, h + 5);
    l.fillStyle = '#17324a';
    l.beginPath(); l.moveTo(x - 2, y - h); l.lineTo(x + w / 2, y - h - 7); l.lineTo(x + w + 2, y - h); l.fill();
    l.fillStyle = tone('#ffd27a', 0, 0.6 + r() * 0.4);
    l.fillRect(x + 3 + r() * (w - 8), y - h + 3, 2, 2.5);
  }
  for (const [x, h] of [[204, 34], [744, 30], [772, 42], [808, 28], [1178, 32]]) {
    l.strokeStyle = '#0e2036';
    l.lineWidth = 1.6;
    l.beginPath(); l.moveTo(x, 356); l.lineTo(x, 356 - h); l.moveTo(x - 7, 356 - h * 0.7); l.lineTo(x + 7, 356 - h * 0.7); l.stroke();
    l.fillStyle = '#0e2036';
    l.fillRect(x - 9, 353, 18, 4);
  }
  l.fillStyle = '#d9d6c8';
  l.fillRect(1234, 296, 8, 44);
  l.fillStyle = '#6b4a2a';
  l.fillRect(1232, 290, 12, 7);

  masonry(l, [[222, 452], [234, 316], [698, 316], [710, 452]], { bw: 54, bh: 24, col: '#bdb7a5', seed: 21 });
  wash(l, box(226, 310, 480, 12), '#d9d2be', { dabs: 10, seed: 22, edge: 0.4 });
  masonry(l, [[346, 180], [544, 180], [558, 312], [332, 312]], { bw: 40, bh: 20, col: '#c3bdaa', seed: 23 });
  wash(l, box(336, 174, 218, 10), '#dcd5c1', { dabs: 6, seed: 24 });
  wash(l, box(326, 304, 238, 10), '#d9d2be', { dabs: 6, seed: 25 });
  for (const s of [-1, 1]) {
    const x = 445 + s * 118;
    masonry(l, [[x - 12, 312], [x - 9, 236], [x + 9, 236], [x + 12, 312]], { bw: 16, bh: 18, col: '#b3ad9b', seed: 26 + s });
    wash(l, [[x - 13, 240], [x, 224], [x + 13, 240]], '#a39d8c', { dabs: 3, seed: 28 });
  }
  archPath(l, 410, 452, 216, 126);
  const ag = l.createLinearGradient(0, 326, 0, 452);
  ag.addColorStop(0, '#07131f'); ag.addColorStop(0.62, '#123f52'); ag.addColorStop(1, '#2f8791');
  l.fillStyle = ag;
  l.fill();
  for (let i = 0; i < 16; i++) {
    l.fillStyle = tone('#a6e6df', 0, 0.1 + r() * 0.25);
    l.fillRect(318 + r() * 170, 420 + r() * 28, 8 + r() * 22, 1.5);
  }
  archStroke(l, 410, 452, 228, 132);
  l.lineWidth = 14;
  l.strokeStyle = '#d6cfbb';
  l.stroke();
  l.lineWidth = 1.5;
  l.strokeStyle = tone('#6e6a5e', 0, 0.7);
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI + (i / 12) * Math.PI;
    l.beginPath(); l.moveTo(410 + Math.cos(a) * 107, 434 + Math.sin(a) * 107); l.lineTo(410 + Math.cos(a) * 121, 434 + Math.sin(a) * 121); l.stroke();
  }
  masonry(l, box(382, 114, 126, 62), { bw: 20, bh: 13, col: '#c8c2af', seed: 29 });
  for (const x of [403, 445, 487]) { archPath(l, x, 174, 26, 46); l.fillStyle = '#151a26'; l.fill(); }
  const dome = [];
  for (let i = 0; i <= 12; i++) { const a = Math.PI + (i / 12) * Math.PI; dome.push([445 + Math.cos(a) * 76, 116 + Math.sin(a) * 40]); }
  wash(l, dome, '#8f6d3a', { dabs: 14, seed: 31, vary: 0.2, dw: 20, dh: 6 });
  l.fillStyle = '#6b4f28';
  l.fillRect(443, 60, 4, 18);
  l.beginPath(); l.arc(445, 60, 5, 0, TAU); l.fill();
  l.strokeStyle = '#3b352c';
  l.lineWidth = 2;
  for (let x = 376; x <= 514; x += 9) { l.beginPath(); l.moveTo(x, 162); l.lineTo(x, 176); l.stroke(); }
  l.beginPath(); l.moveTo(372, 162); l.lineTo(518, 162); l.stroke();

  if (open) {
    archPath(l, 615, 450, 54, 92);
    l.fillStyle = '#0b1422';
    l.fill();
    for (let i = 0; i < 5; i++) { l.fillStyle = tone('#4d6a86', -i * 0.12); l.fillRect(594 + i * 3, 440 - i * 9, 40 - i * 6, 4); }
    wash(l, [[588, 450], [588, 372], [600, 362], [600, 450]], '#8a6a3a', { dabs: 6, dw: 10, dh: 5, seed: 33 });
  } else {
    wash(l, archPts(615, 450, 54, 92), '#8a6a3a', { dabs: 10, dw: 12, dh: 6, seed: 33, vary: 0.16 });
    l.strokeStyle = tone('#4a3418', 0, 0.8);
    l.lineWidth = 1.5;
    l.beginPath(); l.moveTo(615, 360); l.lineTo(615, 450); l.stroke();
    l.fillStyle = '#c9994a';
    for (const y of [372, 392, 430, 446]) for (const x of [596, 634]) { l.beginPath(); l.arc(x, y, 2, 0, TAU); l.fill(); }
    l.beginPath(); l.arc(615, 412, 11, 0, TAU); l.fill();
    l.fillStyle = '#3a2812';
    l.beginPath(); l.moveTo(615, 404); l.lineTo(621, 418); l.lineTo(609, 418); l.closePath(); l.fill();
    l.fillRect(613, 418, 4, 3);
  }
  archStroke(l, 615, 450, 62, 96);
  l.lineWidth = 6;
  l.strokeStyle = '#d2cbb7';
  l.stroke();
  l.fillStyle = '#161b26';
  l.fillRect(614, 342, 2, 8);
  lantern(l, 615, 356, 0.8);

  cobbles(l, 0, 452, W, 268, { col: '#8793ad', rows: 13, seed: 31, curve: 1.55 });
  wash(l, box(176, 446, 1104, 9), '#cfc8b4', { dabs: 12, seed: 34 });
  const wg = l.createLinearGradient(0, 486, 0, 720);
  wg.addColorStop(0, '#24607a'); wg.addColorStop(1, '#12344e');
  l.fillStyle = wg;
  l.fillRect(1006, 488, 274, 232);
  wash(l, box(996, 480, 284, 9), '#cfc8b4', { dabs: 8, seed: 35 });
  wash(l, box(996, 480, 11, 240), '#c4bda9', { dabs: 8, seed: 36 });
  for (let i = 0; i < 30; i++) { l.fillStyle = tone('#7fd0cc', 0, 0.06 + r() * 0.12); l.fillRect(1012 + r() * 260, 494 + r() * 220, 14 + r() * 50, 1.5); }

  masonry(l, [[0, 126], [180, 150], [186, 470], [0, 470]], { bw: 46, bh: 24, col: '#b4ad9b', seed: 41 });
  wash(l, [[0, 108], [188, 136], [188, 154], [0, 128]], '#7c4a38', { dabs: 12, seed: 42, vary: 0.2 });
  archPath(l, 86, 468, 110, 200);
  const fg = l.createLinearGradient(0, 268, 0, 468);
  fg.addColorStop(0, '#3a1a0c'); fg.addColorStop(0.55, '#c96a22'); fg.addColorStop(1, '#ffd27a');
  l.fillStyle = fg;
  l.fill();
  l.fillStyle = '#2a1208';
  l.beginPath(); l.moveTo(52, 372); l.quadraticCurveTo(52, 340, 68, 336); l.lineTo(68, 326); l.lineTo(72, 326); l.lineTo(72, 336); l.quadraticCurveTo(88, 340, 88, 372); l.closePath(); l.fill();
  l.fillRect(69, 316, 2, 12);
  l.fillRect(22, 430, 128, 38);
  l.fillStyle = '#ffb24a';
  l.fillRect(34, 440, 40, 6);
  archStroke(l, 86, 468, 124, 207);
  l.lineWidth = 13;
  l.strokeStyle = '#d6cfbb';
  l.stroke();
  l.fillStyle = '#161b26';
  l.fillRect(84, 222, 3, 12);
  wash(l, box(60, 232, 52, 28), '#5a3b26', { dabs: 6, dw: 12, dh: 5, seed: 43 });
  l.fillStyle = '#e8d9a8';
  l.beginPath(); l.moveTo(86, 237); l.quadraticCurveTo(78, 240, 77, 252); l.lineTo(95, 252); l.quadraticCurveTo(94, 240, 86, 237); l.fill();

  wash(l, [[8, 498], [190, 498], [190, 720], [8, 720]], '#0a1826', { dabs: 10, seed: 44, edge: 0 });
  for (let i = 0; i < 7; i++) {
    l.fillStyle = tone('#8f9ab0', -0.1 - i * 0.11);
    l.fillRect(8, 506 + i * 30, 182 - i * 6, 8);
    l.fillStyle = tone('#3fb8ae', 0, 0.1 + i * 0.05);
    l.fillRect(8, 514 + i * 30, 182 - i * 6, 22);
  }
  wash(l, [[4, 490], [196, 490], [196, 500], [4, 500]], '#cfc8b4', { dabs: 8, seed: 45 });
  wash(l, [[188, 490], [198, 490], [198, 720], [188, 720]], '#c4bda9', { dabs: 8, seed: 46 });
  l.strokeStyle = '#141a26';
  l.lineWidth = 3;
  for (const x of [204, 236, 268]) { l.beginPath(); l.moveTo(x, 548); l.lineTo(x, 498); l.stroke(); }
  l.beginPath(); l.moveTo(198, 498); l.lineTo(276, 498); l.stroke();

  masonry(l, box(698, 440, 52, 46), { bw: 26, bh: 16, col: '#aaa496', seed: 47 });
  l.fillStyle = '#5d4424';
  l.beginPath(); l.arc(724, 430, 15, 0, TAU); l.fill();
  l.fillStyle = '#161b26';
  l.fillRect(803, 262, 7, 214);
  l.fillRect(796, 468, 21, 8);
  l.lineWidth = 4;
  l.strokeStyle = '#161b26';
  l.beginPath(); l.moveTo(806, 270); l.quadraticCurveTo(806, 250, 778, 254); l.lineTo(778, 276); l.stroke();
  lantern(l, 778, 300, 1);
  l.strokeStyle = '#1c1a1c';
  l.lineWidth = 5;
  for (const dx of [-30, 0, 30]) { l.beginPath(); l.moveTo(972 + dx, 510); l.lineTo(972 + dx * 0.25, 432); l.stroke(); }
  wash(l, [[932, 420], [1012, 420], [1000, 444], [944, 444]], '#3a3230', { dabs: 8, dw: 12, dh: 5, seed: 48, vary: 0.2 });
  wash(l, blob(972, 418, 34, 9, 12, 0.2, 49), '#ff8a2a', { dabs: 8, dw: 8, dh: 4, seed: 49, vary: 0.3, edge: 0 });

  l.fillStyle = '#4a3526';
  l.fillRect(1082, 300, 7, 168);
  l.fillRect(1222, 300, 7, 168);
  wash(l, box(1090, 318, 126, 96), '#6f5036', { dabs: 14, dw: 30, dh: 5, seed: 51, vary: 0.18 });
  wash(l, [[1074, 320], [1155, 292], [1236, 320]], '#3f2d22', { dabs: 10, seed: 52, vary: 0.2 });
  wash(l, box(1100, 326, 54, 76), '#ece2c6', { dabs: 8, dw: 10, dh: 4, seed: 53, vary: 0.06 });
  l.fillStyle = tone('#4a3a2a', 0, 0.7);
  for (let i = 0; i < 9; i++) l.fillRect(1106, 334 + i * 7, 30 + (i % 3) * 6, 1.5);
  wash(l, box(1162, 330, 44, 30), '#dccba6', { dabs: 4, seed: 54, vary: 0.06 });
  wash(l, box(1160, 368, 46, 38), '#e6dabb', { dabs: 4, seed: 55, vary: 0.06 });
  l.fillStyle = '#a63a2a';
  l.beginPath(); l.arc(1196, 398, 4, 0, TAU); l.fill();
  l.fillStyle = '#161b26';
  l.fillRect(1075, 322, 8, 2);
  lantern(l, 1076, 346, 0.8);
  wash(l, [[1236, 426], [1276, 426], [1280, 470], [1232, 470]], '#6a4a30', { dabs: 10, dw: 8, dh: 12, seed: 56, vary: 0.2, ang: 1.4 });
  l.fillStyle = '#2a2420';
  l.fillRect(1234, 438, 44, 3);
  l.fillRect(1233, 458, 46, 3);

  wash(l, [[1030, 544], [1290, 530], [1300, 606], [1062, 612], [1034, 586]], '#3b2d27', { dabs: 20, dw: 40, dh: 6, seed: 57, vary: 0.2 });
  l.strokeStyle = '#9a7650';
  l.lineWidth = 4;
  l.beginPath(); l.moveTo(1030, 544); l.quadraticCurveTo(1160, 548, 1290, 530); l.stroke();
  l.fillStyle = '#5a4334';
  l.fillRect(1110, 552, 70, 7);
  l.fillRect(1200, 546, 60, 7);
  l.fillStyle = '#4a362a';
  l.fillRect(1050, 498, 8, 50);
  wash(l, box(1056, 508, 36, 16), '#b58a44', { dabs: 5, dw: 8, dh: 4, seed: 58, vary: 0.2 });
  l.fillStyle = '#2a2018';
  l.fillRect(1088, 512, 8, 8);
  l.strokeStyle = '#b9a98a';
  l.lineWidth = 2;
  l.beginPath(); l.moveTo(1054, 506); l.quadraticCurveTo(1020, 540, 1004, 494); l.stroke();
  for (const [x, y] of [[300, 458], [566, 458], [1004, 482]]) {
    l.fillStyle = '#1a2030';
    l.beginPath(); l.roundRect(x - 7, y - 20, 14, 24, 4); l.fill();
    l.beginPath(); l.roundRect(x - 10, y - 24, 20, 7, 3); l.fill();
  }

  wash(l, [[538, 180], [546, 180], [560, 312], [550, 312]], '#f2f7f8', { a: 0.5, dabs: 6, seed: 61, edge: 0 });
  wash(l, [[688, 318], [698, 318], [710, 452], [700, 452]], '#f2f7f8', { a: 0.45, dabs: 6, seed: 62, edge: 0 });
  wash(l, [[222, 452], [234, 316], [252, 316], [242, 452]], '#27304e', { a: 0.4, dabs: 6, seed: 63, edge: 0 });
  wash(l, [[346, 180], [360, 180], [350, 312], [332, 312]], '#27304e', { a: 0.35, dabs: 6, seed: 64, edge: 0 });
  grade(l, '#7e8ece', '#8a9ad8');
  c.drawImage(L, 0, 0);

  for (let i = 0; i < 24; i++) {
    const y = 360 + i * 3.8, w = (10 + i * 1.7) * (0.6 + r());
    c.fillStyle = tone('#d8f3ea', 0, 0.34 - i * 0.01);
    c.fillRect(760 - w / 2 + (r() - 0.5) * 8, y, w, 1.6);
  }
  glow(c, 445, 248, 230, '#ffb040', 0.42, 'screen');
  glow(c, 445, 146, 54, '#ffb04a', 0.5, 'screen');
  clockFace(c, 445, 248, 58);
  glow(c, 615, 360, 96, '#ffb04a', 0.55, 'screen');
  glow(c, 615, 452, 90, '#ffb04a', 0.28, 'screen', 24);
  glow(c, 86, 396, 190, '#ff9a3a', 0.5, 'screen', 160);
  glow(c, 110, 500, 150, '#ff9a3a', 0.3, 'screen', 50);
  glow(c, 972, 420, 260, '#ff8a2a', 0.62, 'screen');
  glow(c, 972, 560, 250, '#ff8f3a', 0.55, 'screen', 74);
  cone(c, 778, 306, 150, 250, '#ffb85a', 0.3);
  glow(c, 778, 520, 170, '#ffb85a', 0.36, 'screen', 54);
  glow(c, 1120, 380, 130, '#ffb85a', 0.42, 'screen');
  glow(c, 100, 610, 200, '#2fe0c8', 0.42, 'screen', 120);
  glow(c, 760, 204, 320, '#a8e0dc', 0.3, 'screen');
  glow(c, 640, 360, 520, '#4fa8a8', 0.22, 'screen', 120);
  reflect(c, 760, 462, 520, 70, '#bfeae2', 0.2);
  reflect(c, 1160, 500, 610, 120, '#9fdcd6', 0.22);
  glow(c, 1240, 292, 30, '#fff0b0', 0.7, 'screen');
  // amber light pooled on the wet cobbles under the brazier, the streetlamp, the tower doorway and the archway
  for (const [x, y, r, col, a] of [[972, 566, 260, '#ff8f3a', 0.6], [778, 536, 190, '#ffb85a', 0.46], [615, 506, 140, '#ffb04a', 0.4], [104, 490, 170, '#ff9a3a', 0.5]]) {
    glow(c, x, y, r, col, a * 0.75, 'screen', r * 0.3);
    reflect(c, x, y - 26, y + 96, r * 0.85, col, a);
  }
  reflect(c, 445, 462, 600, 90, '#ffb040', 0.18);
  for (let i = 0; i < 30; i++) {
    const x = 716 + r() * 560, y = hillY(x) + 6 + r() * 16;
    c.fillStyle = tone('#ffd27a', 0, 0.45 + r() * 0.5);
    c.fillRect(x, y, 1.8, 1.8);
  }
  mottle(c, 5, '#ffffff', 0.05);
  grain(c, 0.5);
  vignette(c, 0.5);
  glow(c, 104, 606, 230, '#2fe0c8', 0.5, 'screen', 130);
}

/** The Salt Clock's dial: bronze bezel, luminous amber face, hour ticks and a tide sub-dial. */
export function clockFace(c, cx, cy, r) {
  wash(c, blob(cx, cy, r + 9, r + 9, 28, 0.01, 3), '#5d401c', { dabs: 10, seed: 3, vary: 0.2, edge: 0.5 });
  wash(c, blob(cx, cy, r + 4, r + 4, 28, 0.01, 4), '#c9994a', { dabs: 8, seed: 4, vary: 0.15, edge: 0 });
  const g = c.createRadialGradient(cx, cy - 8, 4, cx, cy, r);
  g.addColorStop(0, '#fff6d2'); g.addColorStop(0.55, '#f8cd74'); g.addColorStop(1, '#dd9538');
  c.fillStyle = g;
  c.beginPath(); c.arc(cx, cy, r - 3, 0, TAU); c.fill();
  c.strokeStyle = '#4a2f14';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU, k = i % 3 ? 17 : 23;
    c.lineWidth = i % 3 ? 2 : 4.5;
    c.beginPath(); c.moveTo(cx + Math.cos(a) * (r - 8), cy + Math.sin(a) * (r - 8)); c.lineTo(cx + Math.cos(a) * (r - k), cy + Math.sin(a) * (r - k)); c.stroke();
  }
  c.lineWidth = 1.5;
  c.beginPath(); c.arc(cx, cy, r - 29, 0, TAU); c.stroke();
  c.fillStyle = '#c98a3a';
  c.beginPath(); c.arc(cx, cy + 24, 11, 0, TAU); c.fill();
  c.fillStyle = '#4a2f14';
  c.beginPath(); c.arc(cx + 4, cy + 24, 8, 0, TAU); c.fill();
}

/** Moving parts of the Quay, drawn every frame over the backdrop. */
export function drawGate(c, lift) {
  const [cx, base] = QUAY.gate;
  c.save();
  archPath(c, cx, base, 216, 126);
  c.clip();
  c.strokeStyle = '#3d2e1c';
  c.lineWidth = 5;
  for (let x = cx - 99; x <= cx + 99; x += 22) { c.beginPath(); c.moveTo(x, 320); c.lineTo(x, base - lift); c.stroke(); }
  c.lineWidth = 4;
  for (let y = 356; y < base - lift; y += 30) { c.beginPath(); c.moveTo(cx - 110, y); c.lineTo(cx + 110, y); c.stroke(); }
  c.strokeStyle = 'rgba(214,160,84,0.55)';
  c.lineWidth = 1.5;
  for (let x = cx - 97; x <= cx + 99; x += 22) { c.beginPath(); c.moveTo(x, 320); c.lineTo(x, base - lift); c.stroke(); }
  c.restore();
}
export function drawSluiceWheel(c, ang, pinned) {
  const [x, y] = QUAY.wheel;
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  c.strokeStyle = '#6b4a22';
  c.lineWidth = 9;
  c.beginPath(); c.arc(0, 0, 31, 0, TAU); c.stroke();
  c.strokeStyle = '#d0a04e';
  c.lineWidth = 4;
  c.beginPath(); c.arc(0, 0, 32, 0, TAU); c.stroke();
  c.lineWidth = 4;
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * 30, Math.sin(a) * 30); c.stroke(); }
  c.fillStyle = '#e8c070';
  c.beginPath(); c.arc(0, 0, 8, 0, TAU); c.fill();
  c.restore();
  if (pinned) {
    c.fillStyle = '#3a2812';
    c.fillRect(x - 5, y - 5, 10, 10);
    c.fillStyle = '#f0d48a';
    c.fillRect(x - 2.5, y - 2.5, 5, 5);
  }
}
/** Flickering flames; `s` scales the tongues. */
export function drawFlames(c, x, y, t, s = 1, n = 5) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const ph = t * (5 + i * 1.3) + i * 2.1, dx = (i - (n - 1) / 2) * 11 * s;
    const h = (26 + 16 * Math.sin(ph) + 9 * Math.sin(ph * 2.3)) * s * (1 - Math.abs(i - (n - 1) / 2) * 0.14);
    const sway = Math.sin(ph * 0.7) * 6 * s;
    for (const [k, col] of [[1, 'rgba(255,96,20,0.5)'], [0.62, 'rgba(255,170,60,0.6)'], [0.3, 'rgba(255,240,180,0.7)']]) {
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(x + dx - 9 * s * k, y);
      c.quadraticCurveTo(x + dx - 10 * s * k, y - h * 0.5 * k, x + dx + sway * k, y - h * k);
      c.quadraticCurveTo(x + dx + 10 * s * k, y - h * 0.5 * k, x + dx + 9 * s * k, y);
      c.fill();
    }
  }
  c.restore();
}
export function drawClockHands(c, cx, cy, r, hours, minutes) {
  const hand = (ang, len, w) => {
    c.save();
    c.translate(cx, cy);
    c.rotate(ang - Math.PI / 2);
    c.fillStyle = '#2a1a0a';
    c.beginPath(); c.moveTo(-8, -w); c.lineTo(len, -w * 0.35); c.lineTo(len + 6, 0); c.lineTo(len, w * 0.35); c.lineTo(-8, w); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,220,150,0.5)';
    c.fillRect(0, -w * 0.6, len, 1.2);
    c.restore();
  };
  hand(((hours % 12) + minutes / 60) / 12 * TAU, r * 0.48, 4.5);
  hand((minutes / 60) * TAU, r * 0.76, 3);
  c.fillStyle = '#2a1a0a';
  c.beginPath(); c.arc(cx, cy, 5, 0, TAU); c.fill();
  c.fillStyle = '#d0a04e';
  c.beginPath(); c.arc(cx, cy, 2.2, 0, TAU); c.fill();
}

// ---- 2. Bell-Foundry Workshop
function paintFoundry(c, st) {
  const r = makeRng(23), L = layer(), l = L.getContext('2d');
  masonry(l, box(0, 0, W, 488), { bw: 66, bh: 34, col: '#9a8f82', seed: 71, vary: 0.1 });
  cobbles(l, 0, 486, W, 234, { col: '#8a7c6e', rows: 7, seed: 72, curve: 1.4 });
  wash(l, box(0, 88, W, 28), '#4a3424', { dabs: 24, dw: 90, dh: 5, seed: 73, vary: 0.2 });
  wash(l, box(0, 480, W, 10), '#6b5a4c', { dabs: 10, seed: 74 });
  archPath(l, 52, 486, 84, 214);
  const dg = l.createLinearGradient(0, 272, 0, 486);
  dg.addColorStop(0, '#0d1f44'); dg.addColorStop(1, '#3a7f96');
  l.fillStyle = dg;
  l.fill();
  l.fillStyle = '#bcd8e0';
  l.beginPath(); l.arc(70, 318, 9, 0, TAU); l.fill();
  l.fillStyle = '#0d1f44';
  l.beginPath(); l.arc(74, 316, 8, 0, TAU); l.fill();
  archStroke(l, 52, 486, 98, 221);
  l.lineWidth = 12;
  l.strokeStyle = '#c9bda8';
  l.stroke();
  l.fillStyle = '#3d2a1c';
  l.fillRect(150, 186, 8, 200); l.fillRect(322, 186, 8, 200); l.fillRect(144, 190, 192, 9); l.fillRect(144, 372, 192, 8);
  [176, 200, 224, 248, 272].forEach((x, i) => {
    const len = 60 + i * 22;
    wash(l, box(x - 3, 199, 6, len), '#c79a4e', { dabs: 3, dw: 3, dh: 14, seed: 80 + i, vary: 0.2, edge: 0.4, ang: 1.5 });
    l.fillStyle = '#e9dfc4';
    l.fillRect(x - 5, 199 + len, 10, 7);
  });
  l.fillStyle = '#e9dfc4';
  l.fillRect(292, 199, 22, 13);
  wash(l, box(788, 192, 172, 168), '#3d2c22', { dabs: 8, seed: 85 });
  wash(l, box(796, 200, 156, 152), '#2c3b3c', { dabs: 14, dw: 30, dh: 10, seed: 86, vary: 0.08 });
  wash(l, [[98, 452], [452, 452], [466, 476], [86, 476]], '#7a5636', { dabs: 16, dw: 60, dh: 5, seed: 87, vary: 0.2 });
  wash(l, box(98, 476, 356, 56), '#5a3d27', { dabs: 12, seed: 88, vary: 0.15 });
  l.fillStyle = '#2e1f14';
  for (const x of [108, 226, 344]) l.fillRect(x, 484, 100, 40);
  l.fillStyle = '#c9994a';
  for (const x of [158, 276, 394]) { l.beginPath(); l.arc(x, 504, 4, 0, TAU); l.fill(); }
  l.fillStyle = '#3a2818';
  l.fillRect(100, 532, 12, 40); l.fillRect(440, 532, 12, 40);
  l.strokeStyle = '#b58a44';
  l.lineWidth = 4;
  l.beginPath(); l.moveTo(140, 452); l.lineTo(150, 410); l.lineTo(186, 396); l.stroke();
  l.fillStyle = 'rgba(190,230,235,0.45)';
  l.beginPath(); l.arc(202, 394, 19, 0, TAU); l.fill();
  l.strokeStyle = '#d0a04e';
  l.beginPath(); l.arc(202, 394, 19, 0, TAU); l.stroke();
  for (const [x, y, k] of [[244, 446, 11], [270, 449, 8]]) {
    l.fillStyle = '#a67c3d';
    l.beginPath();
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, rr = i % 2 ? k : k + 3; l.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    l.fill();
  }
  l.fillStyle = '#3a3a44';
  l.fillRect(404, 428, 34, 24); l.fillRect(396, 420, 50, 10);
  l.fillStyle = '#b58a44';
  l.fillRect(292, 430, 16, 22); l.fillRect(286, 450, 28, 4);
  wash(l, [[290, 406], [310, 406], [307, 430], [293, 430]], '#ffd98a', { dabs: 2, seed: 89, edge: 0.4 });
  masonry(l, [[1008, 488], [1008, 252], [1056, 150], [1262, 150], [1280, 252], [1280, 488]], { bw: 50, bh: 26, col: '#a39484', seed: 90 });
  archPath(l, 1130, 488, 172, 176);
  const fg = l.createLinearGradient(0, 312, 0, 488);
  fg.addColorStop(0, '#2a0d04'); fg.addColorStop(0.5, '#ff6a1a'); fg.addColorStop(1, '#ffe08a');
  l.fillStyle = fg;
  l.fill();
  wash(l, blob(1130, 474, 72, 14, 14, 0.2, 91), '#ffb347', { dabs: 10, dw: 10, dh: 4, seed: 91, vary: 0.3, edge: 0 });
  archStroke(l, 1130, 488, 186, 183);
  l.lineWidth = 13;
  l.strokeStyle = '#c9b9a2';
  l.stroke();
  wash(l, box(1040, 492, 200, 20), '#8a7a6a', { dabs: 8, seed: 92 });
  wash(l, [[950, 506], [1022, 506], [1010, 520], [996, 520], [1000, 544], [972, 544], [976, 520], [962, 520]], '#2e3038', { dabs: 8, dw: 14, dh: 4, seed: 93, vary: 0.2 });
  wash(l, box(770, 512, 162, 60), '#5d4230', { dabs: 14, dw: 40, dh: 5, seed: 94, vary: 0.2 });
  l.fillStyle = '#26262e';
  for (const x of [786, 846, 906]) l.fillRect(x, 512, 9, 60);
  l.fillRect(770, 566, 162, 6);
  l.fillStyle = '#c9994a';
  l.fillRect(838, 520, 26, 22);
  l.fillStyle = '#1a1410';
  l.fillRect(848, 528, 6, 8);
  grade(l, '#b494a0', '#a47c84');
  c.drawImage(L, 0, 0);
  glow(c, 1130, 430, 540, '#ff7a22', 0.7, 'screen');
  glow(c, 640, 330, 460, '#ff9a40', 0.22, 'screen');
  glow(c, 1130, 580, 430, '#ff8a30', 0.5, 'screen', 130);
  reflect(c, 1130, 500, 700, 320, '#ff8a30', 0.45);
  glow(c, 300, 420, 230, '#ffb85a', 0.62, 'screen');
  glow(c, 270, 530, 230, '#ffb85a', 0.3, 'screen', 60);
  glow(c, 52, 400, 180, '#3f8fb0', 0.45, 'screen', 200);
  glow(c, 150, 300, 580, '#16244e', 0.5, 'multiply');
  glow(c, 640, 250, 280, '#ff9a40', 0.18, 'screen');
  glow(c, 872, 276, 140, '#ffb060', 0.22, 'screen');
  c.save();
  c.translate(802, 220);
  c.rotate(-0.03);
  c.fillStyle = 'rgba(236,240,228,0.92)';
  c.font = `italic 15px ${FONT}`;
  ['VALVE WEEPING GREEN?', 'oil + patience.', 'A cracked bell still sings', 'if you find its TRUE NOTE.', 'The fork knows.'].forEach((s, i) => c.fillText(s, 0, i * 21));
  c.strokeStyle = 'rgba(236,240,228,0.85)';
  c.lineWidth = 2;
  c.beginPath(); c.moveTo(112, 110); c.quadraticCurveTo(114, 82, 130, 80); c.quadraticCurveTo(146, 82, 148, 110); c.closePath(); c.stroke();
  c.beginPath(); c.arc(130, 114, 3, 0, TAU); c.stroke();
  c.beginPath();
  for (let x = 0; x <= 96; x += 4) c.lineTo(x, 122 + Math.sin(x * 0.3) * 4);
  c.stroke();
  c.restore();
  mottle(c, 6, '#ffffff', 0.05);
  grain(c, 0.5);
  vignette(c, 0.55);
}

// ---- 3. Sunken Cistern & Prism Vault
function paintCistern(c, st) {
  const drained = !!(st.flags ?? {}).drained, r = makeRng(31), L = layer(), l = L.getContext('2d');
  wash(l, box(0, 0, W, 176), '#3b465e', { dabs: 30, seed: 101 });
  masonry(l, box(0, 150, W, 362), { bw: 70, bh: 36, col: '#9aa6a4', seed: 102, vary: 0.1 });
  l.strokeStyle = '#5d6884';
  l.lineWidth = 11;
  for (const x of [330, 910, 1120]) {
    l.beginPath(); l.moveTo(x, 166); l.quadraticCurveTo(x - 60, 44, x - 250, 0); l.moveTo(x, 166); l.quadraticCurveTo(x + 60, 44, x + 250, 0); l.stroke();
  }
  for (const [x, w] of [[165, 250], [1015, 180]]) { archStroke(l, x, 510, w, 336); l.lineWidth = 12; l.strokeStyle = '#bcc6c0'; l.stroke(); }
  cobbles(l, 0, 506, W, 214, { col: '#8395a1', rows: 7, seed: 103, curve: 1.4 });
  for (const x of [330, 910, 1120]) {
    wash(l, box(x - 18, 176, 36, 330), '#b6c0bb', { dabs: 20, dw: 8, dh: 40, seed: 110 + x, ang: 1.5, vary: 0.12 });
    wash(l, box(x - 18, 176, 12, 330), '#27304e', { a: 0.35, dabs: 8, seed: 111 + x, edge: 0 });
    wash(l, box(x - 28, 160, 56, 20), '#c9d2cc', { dabs: 5, seed: 112 + x });
    wash(l, box(x - 30, 500, 60, 22), '#c9d2cc', { dabs: 5, seed: 113 + x });
  }
  for (let i = 0; i < 5; i++) {
    l.fillStyle = tone('#b9c6c8', -i * 0.06);
    l.fillRect(0, 520 - i * 14, 120 - i * 22, 8);
    l.fillStyle = tone('#566a78', -i * 0.05);
    l.fillRect(0, 528 - i * 14, 120 - i * 22, 8);
  }
  l.fillStyle = '#566a68';
  l.fillRect(142, 150, 16, 160);
  wash(l, blob(150, 330, 20, 20, 12, 0.08, 114), '#6f8a80', { dabs: 8, dw: 6, dh: 6, seed: 114, vary: 0.25 });
  for (let i = 0; i < 14; i++) { l.fillStyle = tone('#5fd0a8', 0, 0.3 + r() * 0.4); l.beginPath(); l.arc(150 + (r() - 0.5) * 40, 330 + (r() - 0.5) * 40, 1.5 + r() * 3, 0, TAU); l.fill(); }
  wash(l, box(360, 196, 520, 138), '#7c8a89', { dabs: 16, seed: 106 });
  l.strokeStyle = '#c8d1ca';
  l.lineWidth = 3;
  l.strokeRect(366, 202, 508, 126);
  ['gull', 'anchor', 'moon'].forEach((k, i) => {
    const x = 450 + i * 170;
    glyph(l, k, x, 238, 1.7, '#e2ebe3');
    l.strokeStyle = '#e2ebe3';
    l.lineWidth = 2;
    if (i === 1) {
      l.beginPath(); l.arc(x, 286, 9, 0, TAU); l.stroke();
      for (let a = 0; a < 8; a++) { l.beginPath(); l.moveTo(x + Math.cos(a * 0.785) * 13, 286 + Math.sin(a * 0.785) * 13); l.lineTo(x + Math.cos(a * 0.785) * 18, 286 + Math.sin(a * 0.785) * 18); l.stroke(); }
    } else {
      const sx = x + (i ? 12 : -12);
      l.beginPath(); l.moveTo(x - 30, 290); l.lineTo(x + 30, 290); l.stroke();
      l.beginPath(); l.arc(sx, 290, 10, Math.PI, TAU); l.stroke();
      for (let a = 0; a < 5; a++) { const an = Math.PI + (a + 0.5) * 0.628; l.beginPath(); l.moveTo(sx + Math.cos(an) * 14, 290 + Math.sin(an) * 14); l.lineTo(sx + Math.cos(an) * 20, 290 + Math.sin(an) * 20); l.stroke(); }
    }
  });
  const [vx, vy] = CISTERN.vault;
  wash(l, blob(vx, vy, 70, 70, 24, 0.01, 115), '#5d401c', { dabs: 12, seed: 115, vary: 0.2, edge: 0.5 });
  wash(l, blob(vx, vy, 60, 60, 24, 0.01, 116), '#8f6d3a', { dabs: 16, dw: 18, dh: 8, seed: 116, vary: 0.22, edge: 0.3 });
  l.fillStyle = '#d0a04e';
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; l.beginPath(); l.arc(vx + Math.cos(a) * 65, vy + Math.sin(a) * 65, 2.6, 0, TAU); l.fill(); }
  CISTERN.mirrors.forEach(([x, y], i) => {
    masonry(l, box(x - 22, y + 36, 44, 96), { bw: 22, bh: 16, col: '#a9b5b2', seed: 117 + i });
    wash(l, box(x - 27, y + 30, 54, 10), '#c9d2cc', { dabs: 4, seed: 120 + i });
    wash(l, box(x - 11, y + 62, 22, 26), '#6b4a22', { dabs: 3, seed: 123 + i, edge: 0.4 });
    glyph(l, ['gull', 'anchor', 'moon'][i], x, y + 75, 0.8, '#e8c070');
  });
  wash(l, [[1100, 566], [1152, 560], [1160, 596], [1104, 602]], '#6f4c31', { dabs: 10, dw: 14, dh: 6, seed: 126, vary: 0.2 });
  wash(l, [[1100, 566], [1152, 560], [1156, 578], [1104, 584]], '#86603c', { dabs: 6, dw: 14, dh: 5, seed: 127, vary: 0.2 });
  l.fillStyle = '#d0a04e';
  l.fillRect(1125, 578, 8, 9);
  l.strokeStyle = '#4a3220';
  l.lineWidth = 3;
  l.beginPath(); l.moveTo(1104, 568); l.quadraticCurveTo(1086, 540, 1118, 530); l.stroke();
  const [px, py, rx, ry] = CISTERN.pool;
  if (drained) {
    wash(l, blob(px, py, rx + 16, ry + 10, 26, 0.04, 107), '#bccac7', { dabs: 16, seed: 107 });
    const pg = l.createRadialGradient(px, py, 10, px, py, rx);
    pg.addColorStop(0, '#b4fff2'); pg.addColorStop(0.4, '#37d8ca'); pg.addColorStop(1, '#0f6f7c');
    l.save();
    tracePath(l, blob(px, py, rx, ry, 26, 0.03, 108), true);
    l.fillStyle = pg;
    l.fill();
    l.clip();
    for (let i = 0; i < 46; i++) { l.fillStyle = tone('#e8fff8', 0, 0.08 + r() * 0.22); l.fillRect(px - rx + r() * rx * 2, py - ry + r() * ry * 2, 10 + r() * 50, 1.5); }
    l.restore();
  } else {
    const wg = l.createLinearGradient(0, 452, 0, 720);
    wg.addColorStop(0, '#2f959c'); wg.addColorStop(0.3, '#186d7d'); wg.addColorStop(1, '#0b3146');
    l.fillStyle = wg;
    l.fillRect(0, 452, W, 268);
    for (let i = 0; i < 110; i++) { l.fillStyle = tone('#b8fff2', 0, 0.05 + r() * 0.16); l.fillRect(r() * W, 456 + r() * 260, 14 + r() * 70, 1.5); }
    l.fillStyle = tone('#d8fff6', 0, 0.55);
    l.fillRect(0, 452, W, 2);
  }
  grade(l, '#7f9cc4', '#6a8cb8');
  c.drawImage(L, 0, 0);
  // lights: bioluminescent water from below, cold daylight from the stair
  glow(c, 640, 520, 640, drained ? '#2fe6d0' : '#1fb8b0', drained ? 0.5 : 0.4, 'screen', 170);
  glow(c, 640, 300, 520, '#22b8c0', 0.2, 'screen');
  glow(c, 60, 470, 170, '#5fa8d8', 0.35, 'screen', 150);
  reflect(c, 58, 560, 700, 90, '#ffb85a', 0.25);
  if (drained) { glow(c, px, py, rx, '#8ffff0', 0.55, 'screen', ry); reflect(c, 640, 540, 700, 420, '#2fe6d0', 0.3); glow(c, 575, 262, 210, '#7fe8dc', 0.2, 'screen'); }
  else glow(c, 640, 470, 640, '#3fd8cc', 0.35, 'screen', 90);
  c.save();
  c.font = `600 14px ${FONT}`;
  c.textAlign = 'center';
  ['GULL · DAWN', 'ANCHOR · NOON', 'MOON · DUSK'].forEach((s, i) => {
    c.fillStyle = 'rgba(10,24,34,0.75)';
    c.fillText(s, 451 + i * 170, 319);
    c.fillStyle = 'rgba(236,244,236,0.95)';
    c.fillText(s, 450 + i * 170, 318);
  });
  c.restore();
  mottle(c, 7, '#ffffff', 0.05);
  grain(c, 0.5);
  vignette(c, 0.5);
  // the storm lantern left on the stair: the one warm thing in all that turquoise
  lantern(c, 58, 498, 0.9);
  glow(c, 58, 498, 70, '#ffd98a', 0.9, 'screen');
  glow(c, 58, 498, 230, '#ffb85a', 0.7, 'screen');
}

/** One of the three carved glyphs: 'gull' | 'anchor' | 'moon'. */
export function glyph(c, kind, x, y, s, col) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.strokeStyle = c.fillStyle = col;
  c.lineWidth = 2;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  if (kind === 'gull') {
    c.moveTo(-12, 2); c.quadraticCurveTo(-6, -9, 0, 0); c.quadraticCurveTo(6, -9, 12, 2); c.stroke();
    c.beginPath(); c.arc(0, 4, 1.6, 0, TAU); c.fill();
  } else if (kind === 'anchor') {
    c.arc(0, -8, 3, 0, TAU); c.stroke();
    c.beginPath(); c.moveTo(0, -5); c.lineTo(0, 10); c.moveTo(-6, -1); c.lineTo(6, -1);
    c.moveTo(-9, 3); c.quadraticCurveTo(-8, 11, 0, 10); c.quadraticCurveTo(8, 11, 9, 3); c.stroke();
  } else {
    c.arc(0, 0, 9, 0.7, 5.3); c.quadraticCurveTo(-4, 0, 6.9, -5.8); c.closePath(); c.fill();
  }
  c.restore();
}
/** A salt-crystal mirror in its bronze gimbal; `facing` is 0 midnight, 1 dawn, 2 noon, 3 dusk. */
export function drawMirror(c, i, facing, lit) {
  const [x, y] = CISTERN.mirrors[i], w = facing % 2 ? 8 : 21;
  c.strokeStyle = '#6b4a22';
  c.lineWidth = 6;
  c.beginPath(); c.arc(x, y, 35, 0, TAU); c.stroke();
  c.strokeStyle = '#d0a04e';
  c.lineWidth = 2;
  c.beginPath(); c.arc(x, y, 36, 0, TAU); c.stroke();
  wash(c, [[x, y - 46], [x + w, y - 24], [x + w, y + 24], [x, y + 46], [x - w, y + 24], [x - w, y - 24]], '#bff2ec', { dabs: 8, dw: 7, dh: 14, seed: 300 + i, vary: 0.1, edge: 0.5, ang: 1.5 });
  c.fillStyle = 'rgba(255,255,255,0.65)';
  c.beginPath(); c.moveTo(x - w * 0.6, y - 22); c.lineTo(x - w * 0.15, y - 36); c.lineTo(x - w * 0.15, y + 18); c.lineTo(x - w * 0.6, y + 8); c.fill();
  if (lit) glow(c, x, y, 70, '#b8fff2', 0.6, 'screen');
  const [dx, dy] = [[0, -1], [1, 0], [0, 1], [-1, 0]][facing];
  c.fillStyle = '#f0d48a';
  c.beginPath();
  c.moveTo(x + dx * 13, y + 52 + dy * 9);
  c.lineTo(x + dx * 2 - dy * 7, y + 52 + dy * 2);
  c.lineTo(x + dx * 2 + dy * 7, y + 52 + dy * 2);
  c.fill();
}
/** The vault's light-lock: closed bronze iris, or an open niche with the Amber Prism. */
export function drawVault(c, open, t, hasPrism) {
  const [x, y] = CISTERN.vault;
  if (open > 0.02) {
    c.save();
    c.beginPath(); c.arc(x, y, 56, 0, TAU); c.clip();
    c.fillStyle = '#0a1420';
    c.fillRect(x - 60, y - 60, 120, 120);
    c.fillStyle = '#3d4a5c';
    c.fillRect(x - 16, y + 22, 32, 40);
    c.fillStyle = '#566a7c';
    c.fillRect(x - 22, y + 16, 44, 8);
    if (hasPrism) {
      glow(c, x, y - 4, 80, '#ffb040', 0.75, 'screen');
      wash(c, [[x, y - 34], [x + 13, y - 16], [x + 10, y + 10], [x, y + 18], [x - 10, y + 10], [x - 13, y - 16]], '#ffb648', { dabs: 8, dw: 5, dh: 10, seed: 310, vary: 0.15, edge: 0.5, ang: 1.5 });
      c.fillStyle = 'rgba(255,250,220,0.8)';
      c.beginPath(); c.moveTo(x - 8, y - 16); c.lineTo(x - 2, y - 28); c.lineTo(x - 2, y + 6); c.lineTo(x - 8, y + 2); c.fill();
    }
    c.restore();
    c.strokeStyle = '#8f6d3a';
    c.lineWidth = 7;
    c.beginPath(); c.arc(x, y, 56, 0, TAU * (1 - open) + 0.001, TAU); c.stroke();
  }
  c.fillStyle = open > 0.5 ? 'rgba(255,240,190,0.25)' : '#9fe8e0';
  c.beginPath(); c.arc(x, y, 15, 0, TAU); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.7)';
  c.beginPath(); c.arc(x - 5, y - 5, 4, 0, TAU); c.fill();
  if (open <= 0.02) glow(c, x, y, 40 + Math.sin(t * 2) * 6, '#9fe8e0', 0.35, 'screen');
}

// ---- 4. Lantern Belfry
function paintBelfry(c, st) {
  const dawn = !!(st.flags ?? {}).dawn, r = makeRng(41);
  const g = c.createLinearGradient(0, 100, 0, 400);
  if (dawn) { g.addColorStop(0, '#2c3f78'); g.addColorStop(0.45, '#b8788e'); g.addColorStop(0.8, '#ffb47a'); g.addColorStop(1, '#ffe6a8'); }
  else { g.addColorStop(0, '#0c1432'); g.addColorStop(0.5, '#1e3462'); g.addColorStop(1, '#44698f'); }
  c.fillStyle = g;
  c.fillRect(180, 90, 920, 420);
  if (dawn) { glow(c, 640, 392, 460, '#ffd27a', 0.75, 'screen', 240); wash(c, blob(640, 390, 44, 44, 20, 0.02, 3), '#fff3c4', { dabs: 8, seed: 3, edge: 0.2 }); }
  else glow(c, 780, 200, 280, '#6f8fd0', 0.32, 'screen');
  const cc = dawn ? ['#7a5a86', '#ff9f8a'] : ['#0d1638', '#6a90c0'];
  [[300, 190, 240, 40], [620, 158, 300, 44], [960, 200, 260, 40], [480, 250, 220, 26], [860, 270, 240, 28], [240, 290, 160, 22], [1080, 300, 160, 20]].forEach(([x, y, rx, ry], i) => {
    wash(c, blob(x, y, rx, ry, 16, 0.32, 120 + i), cc[0], { a: dawn ? 0.5 : 0.72, dabs: 26, dw: 80, dh: 11, seed: 130 + i, edge: 0.15, smooth: true });
    wash(c, blob(x + 12, y + ry * 0.5, rx * 0.8, ry * 0.36, 14, 0.3, 150 + i), cc[1], { a: 0.42, dabs: 12, dw: 60, dh: 7, seed: 160 + i, edge: 0, smooth: true });
  });
  if (!dawn) {
    const bolt = (pts, w, a) => {
      c.strokeStyle = `rgba(214,230,255,${a})`;
      c.lineWidth = w;
      c.lineJoin = c.lineCap = 'round';
      c.beginPath();
      pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.stroke();
    };
    const fork = [[330, 132], [323, 158], [335, 176], [319, 204], [329, 224], [313, 258], [318, 296]];
    glow(c, 324, 168, 170, '#a8c4ff', 0.42, 'screen', 76);
    bolt(fork, 10, 0.1);
    bolt(fork, 5, 0.26);
    bolt(fork, 1.7, 0.92);
    bolt([[335, 176], [353, 198], [349, 222], [366, 248]], 1.1, 0.62);
    bolt([[319, 204], [301, 228], [297, 258]], 1, 0.5);
    bolt([[329, 224], [345, 246], [342, 274]], 0.9, 0.45);
  }
  const sg = c.createLinearGradient(0, 392, 0, 500);
  sg.addColorStop(0, dawn ? '#f0a878' : '#27496a'); sg.addColorStop(1, dawn ? '#5a6f9a' : '#0e2238');
  c.fillStyle = sg;
  c.fillRect(180, 392, 920, 110);
  for (let i = 0; i < 90; i++) { c.fillStyle = tone(dawn ? '#fff0c0' : '#9fc4e0', 0, 0.06 + r() * 0.16); c.fillRect(180 + r() * 920, 396 + r() * 90, 14 + r() * 60, 1.5); }
  for (const [x0, x1, yb] of [[190, 470, 470], [820, 1090, 462]]) {
    for (let x = x0; x < x1; x += 20 + r() * 14) {
      const w = 18 + r() * 16, h = 16 + r() * 26;
      c.fillStyle = tone(dawn ? '#5a4a6a' : '#141f38', (r() - 0.5) * 0.3);
      c.fillRect(x, yb - h, w, h + 30);
      c.fillStyle = tone(dawn ? '#3a2e48' : '#0c1528', 0);
      c.beginPath(); c.moveTo(x - 2, yb - h); c.lineTo(x + w / 2, yb - h - 9); c.lineTo(x + w + 2, yb - h); c.fill();
      if (!dawn || r() < 0.3) { c.fillStyle = tone('#ffd27a', 0, 0.5 + r() * 0.5); c.fillRect(x + 4 + r() * (w - 9), yb - h + 5, 2.5, 3); }
    }
  }
  c.fillStyle = dawn ? '#6a5a70' : '#1b2a44';
  c.fillRect(1010, 330, 9, 70);
  glow(c, 1014, 326, dawn ? 16 : 40, '#fff0b0', 0.8, 'screen');
  glow(c, 300, 452, dawn ? 14 : 34, '#ff8a2a', 0.8, 'screen');

  // the room: piers, mullions, parapet, floor, lantern housing, crank, stair hatch
  const L = layer(), l = L.getContext('2d');
  masonry(l, box(0, 0, 210, 500), { bw: 52, bh: 28, col: '#a59c8e', seed: 171 });
  masonry(l, box(1070, 0, 210, 500), { bw: 52, bh: 28, col: '#a59c8e', seed: 172 });
  masonry(l, box(180, 0, 920, 110), { bw: 60, bh: 30, col: '#9c9386', seed: 173 });
  for (const x of [490, 790]) wash(l, box(x - 11, 100, 22, 356), '#b9b0a0', { dabs: 14, dw: 6, dh: 30, seed: 174 + x, ang: 1.5 });
  masonry(l, box(196, 446, 888, 46), { bw: 40, bh: 22, col: '#b3aa9a', seed: 176 });
  wash(l, box(190, 438, 900, 10), '#d2c9b6', { dabs: 12, seed: 177 });
  cobbles(l, 0, 490, W, 230, { col: '#8a7c70', rows: 8, seed: 178, curve: 1.4 });
  wash(l, [[96, 250], [204, 250], [214, 356], [86, 356]], '#8f6d3a', { dabs: 16, dw: 14, dh: 8, seed: 179, vary: 0.2 });
  l.fillStyle = '#5d4424';
  l.fillRect(132, 356, 36, 134);
  l.fillRect(104, 484, 92, 12);
  l.fillStyle = '#6b4a22';
  l.fillRect(1076, 396, 44, 62);
  l.strokeStyle = '#2a2622';
  l.lineWidth = 3;
  l.setLineDash([5, 3]);
  l.beginPath(); l.moveTo(1098, 396); l.lineTo(1098, 250); l.lineTo(1040, 232); l.stroke();
  l.setLineDash([]);
  wash(l, [[0, 520], [118, 520], [118, 720], [0, 720]], '#1c1410', { dabs: 8, seed: 180 });
  for (let i = 0; i < 4; i++) { l.fillStyle = tone('#9a8468', -i * 0.14); l.fillRect(0, 532 + i * 26, 118 - i * 20, 9); }
  for (const s of [-1, 1]) {
    const x = 640 + s * 112;
    wash(l, [[x - 16, 506], [x - 9, 252], [x + 9, 252], [x + 16, 506]], '#8f6d3a', { dabs: 12, dw: 6, dh: 40, seed: 181 + s, ang: 1.5, vary: 0.2 });
  }
  wash(l, box(518, 240, 244, 16), '#a67c3d', { dabs: 10, dw: 30, dh: 5, seed: 183, vary: 0.2 });
  wash(l, box(512, 500, 256, 14), '#7a5a2c', { dabs: 10, dw: 30, dh: 5, seed: 184, vary: 0.2 });
  wash(l, box(548, 300, 12, 110), '#6b4a22', { dabs: 4, seed: 185 });
  wash(l, box(720, 300, 12, 110), '#6b4a22', { dabs: 4, seed: 186 });
  grade(l, dawn ? '#a890a0' : '#6f7fb8', dawn ? '#b89a94' : '#7a86bc');
  c.drawImage(L, 0, 0);
  glow(c, 150, 300, 250, '#ffb85a', 0.65, 'screen');
  glow(c, 150, 300, 90, '#fff0c0', 0.6, 'screen');
  glow(c, 640, 394, 560, '#5f9fc0', 0.3, 'screen', 56);
  glow(c, 150, 560, 240, '#ffb85a', 0.3, 'screen', 70);
  glow(c, 60, 600, 150, '#ff9a3a', 0.4, 'screen', 110);
  if (dawn) { glow(c, 640, 400, 760, '#ffb070', 0.5, 'screen', 300); reflect(c, 640, 500, 700, 520, '#ffc27a', 0.45); }
  else { glow(c, 640, 300, 560, '#5a78c8', 0.22, 'screen'); reflect(c, 640, 500, 640, 300, '#6f8fd0', 0.2); }
  mottle(c, 9, '#ffffff', 0.05);
  grain(c, 0.5);
  vignette(c, 0.5);
}
/** One storm shutter; `open` slides it outward behind the pier (side -1 left, 1 right). */
export function drawShutter(c, side, open) {
  const x0 = side < 0 ? 196 : 794, w = 290 * (1 - open * 0.88);
  const xs = side < 0 ? x0 : x0 + 290 - w;
  wash(c, box(xs, 100, w, 346), '#4a382c', { dabs: 18, dw: 8, dh: 60, seed: 190, ang: 1.5, vary: 0.2 });
  c.strokeStyle = 'rgba(20,14,10,0.6)';
  c.lineWidth = 2;
  for (let x = xs + 24; x < xs + w; x += 24) { c.beginPath(); c.moveTo(x, 100); c.lineTo(x, 446); c.stroke(); }
  c.fillStyle = '#26262e';
  for (const y of [130, 270, 410]) c.fillRect(xs, y, w, 9);
  c.fillStyle = 'rgba(255,200,130,0.12)';
  c.fillRect(xs, 100, w * 0.3, 346);
}

// ---- dynamic props
/** The suspended bronze tide-bell; `swing` in radians, `clapper` when its clapper is fitted. */
export function drawBell(c, swing, clapper) {
  c.save();
  c.translate(FOUNDRY.bell[0], 116);
  c.rotate(swing);
  c.strokeStyle = '#26221e';
  c.lineWidth = 4;
  c.setLineDash([6, 3]);
  c.beginPath(); c.moveTo(-46, 0); c.lineTo(-40, 48); c.moveTo(46, 0); c.lineTo(40, 48); c.stroke();
  c.setLineDash([]);
  wash(c, box(-58, 44, 116, 20), '#4a3424', { dabs: 6, dw: 20, dh: 4, seed: 201 });
  wash(c, [[-30, 64], [-44, 96], [-52, 150], [-66, 196], [-92, 222], [-96, 236], [96, 236], [92, 222], [66, 196], [52, 150], [44, 96], [30, 64]], '#b58a44', { dabs: 40, dw: 14, dh: 30, seed: 202, vary: 0.16, ang: 1.3, edge: 0.4 });
  for (let i = 0; i < 9; i++) { c.fillStyle = tone('#4f9f8a', 0, 0.18 + (i % 3) * 0.08); c.fillRect(-58 + i * 13, 150 + (i % 4) * 16, 5, 34 + (i % 3) * 12); }
  c.strokeStyle = 'rgba(70,48,20,0.7)';
  c.lineWidth = 3;
  for (const yy of [100, 152, 202]) { c.beginPath(); c.moveTo(-(44 + (yy - 96) * 0.19), yy); c.lineTo(44 + (yy - 96) * 0.19, yy); c.stroke(); }
  c.fillStyle = 'rgba(255,232,176,0.4)';
  c.beginPath(); c.ellipse(-27, 142, 9, 56, 0.1, 0, TAU); c.fill();
  c.strokeStyle = '#2a1a0c';
  c.lineWidth = 2.5;
  c.beginPath(); c.moveTo(42, 236); c.lineTo(35, 208); c.lineTo(45, 192); c.lineTo(38, 172); c.stroke();
  if (clapper) {
    c.strokeStyle = '#5d4424';
    c.lineWidth = 5;
    c.beginPath(); c.moveTo(0, 120); c.lineTo(0, 242); c.stroke();
    c.fillStyle = '#8f6d3a';
    c.beginPath(); c.arc(0, 246, 11, 0, TAU); c.fill();
  }
  c.restore();
}
export function drawChestLid(c, open) {
  const x = FOUNDRY.chest[0] - 85, y = FOUNDRY.chest[1] - 18;
  if (open) {
    wash(c, [[x + 6, y], [x + 14, y - 74], [x + 158, y - 74], [x + 166, y]], '#4a3424', { dabs: 10, dw: 40, dh: 6, seed: 210, vary: 0.2 });
    glow(c, x + 85, y - 10, 70, '#ffcf7a', 0.5, 'screen');
  } else {
    wash(c, [[x - 4, y], [x + 8, y - 24], [x + 162, y - 24], [x + 174, y]], '#6b4c33', { dabs: 10, dw: 40, dh: 6, seed: 211, vary: 0.2 });
    c.fillStyle = '#26262e';
    for (const dx of [16, 76, 136]) c.fillRect(x + dx, y - 24, 9, 24);
  }
}
export function drawFlask(c) {
  const [x, y] = FOUNDRY.flask;
  wash(c, [[x - 5, y - 18], [x + 5, y - 18], [x + 5, y - 8], [x + 13, y + 6], [x + 9, y + 18], [x - 9, y + 18], [x - 13, y + 6], [x - 5, y - 8]], '#e8b24a', { dabs: 6, dw: 5, dh: 8, seed: 220, vary: 0.15, edge: 0.6 });
  c.fillStyle = '#5a3b26';
  c.fillRect(x - 4, y - 23, 8, 6);
  c.fillStyle = 'rgba(255,255,255,0.6)';
  c.fillRect(x - 7, y, 2.5, 12);
}
export function drawRackFork(c) {
  const x = 303, y = 204;
  c.strokeStyle = '#e0b060';
  c.lineWidth = 4;
  c.lineCap = 'round';
  c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 34); c.moveTo(x - 8, y + 34); c.lineTo(x + 8, y + 34); c.moveTo(x - 8, y + 34); c.lineTo(x - 8, y + 84); c.moveTo(x + 8, y + 34); c.lineTo(x + 8, y + 84); c.stroke();
}
export function drawGreatWheel(c, ang, anchor, prism, t, running, lit = false) {
  const [x, y, r] = BELFRY.wheel;
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  c.fillStyle = '#6b4a22';
  c.beginPath();
  for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU, rr = i % 2 ? r : r - 12; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  c.fill();
  c.strokeStyle = '#b58a44';
  c.lineWidth = 12;
  c.beginPath(); c.arc(0, 0, r - 18, 0, TAU); c.stroke();
  c.lineWidth = 7;
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * (r - 20), Math.sin(a) * (r - 20)); c.stroke(); }
  c.strokeStyle = '#e0b868';
  c.lineWidth = 2;
  c.beginPath(); c.arc(0, 0, r - 13, 0, TAU); c.stroke();
  c.fillStyle = '#d0a04e';
  c.beginPath(); c.arc(0, 0, 15, 0, TAU); c.fill();
  c.restore();
  const rock = running ? Math.sin(t * 5) * 0.16 : 0.3;
  if (anchor) {
    c.save();
    c.translate(BELFRY.anchor[0], BELFRY.anchor[1]);
    c.rotate(rock);
    c.strokeStyle = '#8f6d3a';
    c.lineWidth = 10;
    c.lineCap = 'round';
    c.beginPath(); c.moveTo(-74, 44); c.quadraticCurveTo(-60, -6, 0, 0); c.quadraticCurveTo(60, -6, 74, 44); c.stroke();
    c.strokeStyle = '#e0b868';
    c.lineWidth = 3;
    c.beginPath(); c.moveTo(-74, 44); c.quadraticCurveTo(-60, -6, 0, 0); c.quadraticCurveTo(60, -6, 74, 44); c.stroke();
    c.fillStyle = '#d0a04e';
    c.beginPath(); c.arc(0, 0, 9, 0, TAU); c.fill();
    c.restore();
  }
  const [cx, cy] = BELFRY.cradle;
  c.strokeStyle = '#b58a44';
  c.lineWidth = 5;
  c.lineCap = 'round';
  c.beginPath(); c.moveTo(cx - 20, cy + 30); c.lineTo(cx - 26, cy - 4); c.moveTo(cx + 20, cy + 30); c.lineTo(cx + 26, cy - 4); c.moveTo(cx - 24, cy + 30); c.lineTo(cx + 24, cy + 30); c.stroke();
  if (prism) {
    glow(c, cx, cy, lit ? 120 : 50, '#ffb040', 0.7, 'screen');
    wash(c, [[cx, cy - 36], [cx + 14, cy - 16], [cx + 11, cy + 12], [cx, cy + 20], [cx - 11, cy + 12], [cx - 14, cy - 16]], '#ffb648', { dabs: 8, dw: 5, dh: 10, seed: 310, vary: 0.15, edge: 0.5, ang: 1.5 });
    c.fillStyle = 'rgba(255,250,220,0.8)';
    c.beginPath(); c.moveTo(cx - 9, cy - 16); c.lineTo(cx - 2, cy - 29); c.lineTo(cx - 2, cy + 7); c.lineTo(cx - 9, cy + 2); c.fill();
  }
  if (prism && lit) {
    // the seated prism throws the lantern's light out through the turning wheel and the window bays
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + t * 0.12 + Math.sin(i * 2.1) * 0.22, len = 400 + 170 * Math.sin(i * 1.7 + t * 0.5), wd = 0.075 + 0.035 * Math.sin(i * 3.3);
      const g = c.createLinearGradient(cx, cy, cx + Math.cos(a) * len, cy + Math.sin(a) * len);
      g.addColorStop(0, 'rgba(255,216,140,0.36)');
      g.addColorStop(0.45, 'rgba(255,190,110,0.13)');
      g.addColorStop(1, 'rgba(255,180,100,0)');
      c.fillStyle = g;
      c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a - wd) * len, cy + Math.sin(a - wd) * len); c.lineTo(cx + Math.cos(a + wd) * len, cy + Math.sin(a + wd) * len); c.closePath(); c.fill();
    }
    c.restore();
  }
}
/** The great lantern's lens and, when the shutters are open, its beam across the room. */
export function drawGreatLens(c, t, on) {
  const [x, y] = BELFRY.lantern;
  const g = c.createRadialGradient(x, y, 4, x, y, 46);
  g.addColorStop(0, '#fff6d0'); g.addColorStop(0.6, '#ffcf7a'); g.addColorStop(1, '#c98a3a');
  c.fillStyle = g;
  c.beginPath(); c.arc(x, y, 46, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(120,80,30,0.6)';
  c.lineWidth = 2;
  for (const k of [14, 26, 38]) { c.beginPath(); c.arc(x, y, k, 0, TAU); c.stroke(); }
  if (on) {
    c.save();
    c.globalCompositeOperation = 'screen';
    const bg = c.createLinearGradient(x, 0, 900, 0);
    bg.addColorStop(0, 'rgba(255,214,140,0.5)'); bg.addColorStop(1, 'rgba(255,214,140,0)');
    c.fillStyle = bg;
    c.beginPath(); c.moveTo(x + 30, y - 20); c.lineTo(900, BELFRY.cradle[1] - 60); c.lineTo(900, BELFRY.cradle[1] + 60); c.lineTo(x + 30, y + 20); c.fill();
    c.restore();
  }
}
export function drawCrank(c, ang, handle) {
  const [x, y] = BELFRY.crank;
  c.save();
  c.translate(x, y);
  c.fillStyle = '#d0a04e';
  c.beginPath(); c.arc(0, 0, 9, 0, TAU); c.fill();
  c.rotate(ang);
  if (handle) {
    c.strokeStyle = '#b58a44';
    c.lineWidth = 7;
    c.lineCap = 'round';
    c.beginPath(); c.moveTo(0, 0); c.lineTo(34, 0); c.lineTo(34, 26); c.stroke();
    c.strokeStyle = '#f0d48a';
    c.lineWidth = 3;
    c.beginPath(); c.moveTo(0, 0); c.lineTo(34, 0); c.stroke();
  }
  c.restore();
  if (!handle) { c.fillStyle = '#1a1410'; c.fillRect(x - 4, y - 4, 8, 8); }
}

// ---- room dispatch
const PAINTERS = { quay: paintQuay, foundry: paintFoundry, cistern: paintCistern, belfry: paintBelfry };
const cache = new Map();
/** The cached backdrop for a room in its current story state. */
export function paintRoom(id, st) {
  const f = st.flags ?? {}, key = `${id}:${id === 'quay' ? +!!f.lockOpen : id === 'cistern' ? +!!f.drained : id === 'belfry' ? +!!f.dawn : 0}`;
  let cv = cache.get(key);
  if (!cv) {
    cv = layer();
    PAINTERS[id](cv.getContext('2d'), st);
    cache.set(key, cv);
  }
  return cv;
}
