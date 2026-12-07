// painter.js — gouache toolkit, one-point perspective architecture, lighting and the four room backdrops.
// A room is painted once per story state into a cached canvas: sky, a graded land layer, light pools, grain.
export const W = 1280, H = 720, TAU = Math.PI * 2;
export const FONT = 'Palatino, "Palatino Linotype", "Book Antiqua", P052, "URW Palladio L", Georgia, "Bitstream Charter", "Liberation Serif", serif';
export const QUAY = { clock: [445, 248, 58], gate: [410, 452], door: [615, 450], wheel: [724, 430], lamp: [778, 300], orlov: [884, 508], brazier: [972, 508], board: [1152, 366], skiff: [1076, 520], arch: [86, 468], steps: [104, 560] };
export const CISTERN = { mural: [620, 262], valve: [150, 330], satchel: [1128, 584], mirrors: [[360, 430], [640, 404], [920, 430]], vault: [1015, 300], pool: [640, 494, 300, 40], eye: [640, 492], stairs: [60, 560] };
const FOUNDRY = { bell: [640, 290], chest: [850, 530], flask: [372, 430] };
const BELFRY = { wheel: [640, 392, 96], cradle: [640, 300], anchor: [640, 262], crank: [1096, 430], lantern: [150, 300] };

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
export function tone(hex, l = 0, a = 1) {
  const [r, g, b] = rgb(hex);
  return `rgba(${lift(r, l)},${lift(g, l)},${lift(b, l)},${a})`;
}
function shade(hex, l = 0) {
  const [r, g, b] = rgb(hex);
  return '#' + [r, g, b].map((v) => lift(v, l).toString(16).padStart(2, '0')).join('');
}
const grad = (c, x0, y0, x1, y1, stops) => {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  stops.forEach(([o, col]) => g.addColorStop(o, col));
  return g;
};

// ---- shapes
const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
function blob(cx, cy, rx, ry, n = 14, j = 0.16, seed = 1) {
  const r = makeRng(seed);
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU, k = 1 + (r() - 0.5) * 2 * j;
    return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
  });
}
function archPts(cx, base, w, h, n = 10) {
  const r = w / 2, sy = base - h + r;
  return [[cx - r, base], ...Array.from({ length: n + 1 }, (_, i) => [cx + Math.cos(Math.PI + (i / n) * Math.PI) * r, sy + Math.sin(Math.PI + (i / n) * Math.PI) * r]), [cx + r, base]];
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
function archPath(c, cx, base, w, h) { tracePath(c, archPts(cx, base, w, h)); }
function archStroke(c, cx, base, w, h) {
  const r = w / 2, sy = base - h + r;
  c.beginPath(); c.moveTo(cx - r, base); c.lineTo(cx - r, sy); c.arc(cx, sy, r, Math.PI, TAU); c.lineTo(cx + r, base);
}
const F = (c, pts, col, smooth) => { c.fillStyle = col; tracePath(c, pts, smooth); c.fill(); };
const Z = (c, x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
const O = (c, x, y, r, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke(); };
const Q = (c, x0, y0, cx, cy, x1, y1, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(cx, cy, x1, y1); c.stroke(); };
const dot = (c, x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
const S = (c, x1, y1, x2, y2, col, w = 1.5) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); };

// ---- brushwork
function wash(c, pts, col, o = {}, e) {
  const { a = 1, dabs = 30, vary = 0.13, seed = 3, dw = 46, dh = 11, ang = 0.3, edge = 0.3, smooth = false, grad: g = null } = typeof o === 'number' ? { dabs: o, edge: e ?? 0.3 } : o;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const r = makeRng(seed * 7919 + Math.round(x0 * 3 + y0 * 5)), w = x1 - x0, h = y1 - y0;
  const trace = () => tracePath(c, pts, smooth);
  c.save();
  trace();
  c.globalAlpha = a;
  c.fillStyle = g ?? col;
  c.fill();
  c.clip();
  const n = Math.round(dabs * Math.min(5, Math.max(0.3, (w * h) / 30000)));
  for (let i = 0; i < n; i++) {
    c.fillStyle = tone(col, (r() - 0.5) * 2 * vary, 0.1 + r() * 0.18);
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
const R = (c, x, y, w, h, col, o) => wash(c, box(x, y, w, h), col, o);
export function glow(c, x, y, r, col, a = 0.5, mode = 1, ry = r) {
  c.save();
  c.globalCompositeOperation = mode === 1 ? 'screen' : mode;
  c.translate(x, y);
  c.scale(1, ry / r);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, tone(col, 0, a));
  g.addColorStop(0.45, tone(col, 0, a * 0.42));
  g.addColorStop(1, tone(col, 0, 0));
  dot(c, 0, 0, r, g);
  c.restore();
}
function reflect(c, x, y0, y1, w, col, a) {
  c.save();
  c.globalCompositeOperation = 'screen';
  c.fillStyle = grad(c, 0, y0, 0, y1, [[0, tone(col, 0, a)], [1, tone(col, 0, 0)]]);
  for (let i = 0; i < 10; i++) {
    const t = i / 10, ww = w * (0.3 + t);
    c.fillRect(x - ww * (0.5 + 0.35 * Math.sin(i * 2.3)), y0 + (y1 - y0) * t, ww, (y1 - y0) / 13);
  }
  c.restore();
}
function ink(c, pts, a = 0.5, w = 2) {
  c.save();
  c.globalAlpha = a;
  c.strokeStyle = '#0a0f22';
  c.lineWidth = w;
  c.lineJoin = 'round';
  tracePath(c, pts);
  c.stroke();
  c.restore();
}
function masonry(c, pts, o = {}) {
  const { bw = 44, bh = 22, col = '#bdb7a5', seed = 3, vary = 0.13, a = 1 } = o;
  const r = makeRng(seed);
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  wash(c, pts, col, { dabs: 16, seed, a });
  c.save();
  tracePath(c, pts);
  c.clip();
  c.globalAlpha = a;
  for (let j = 0, yy = y0 - bh * 0.3; yy < y1; j++, yy += bh) {
    for (let xx = x0 - (j % 2) * bw * 0.5 - r() * 8; xx < x1; xx += bw * (0.82 + r() * 0.36)) {
      const ww = bw * (0.82 + r() * 0.36);
      Z(c, xx + 1, yy + 1, ww - 2, bh - 2, tone(col, (r() - 0.5) * 2 * vary, 0.35 + r() * 0.4));
      Z(c, xx + 1, yy + 1, ww - 3, 2, tone(col, 0.3, 0.3));
      Z(c, xx, yy + bh - 1.5, ww, 1.5, tone(col, -0.5, 0.55));
      c.fillRect(xx + ww - 1.5, yy, 1.5, bh);
    }
  }
  c.restore();
}
function perspFloor(c, y0, y1, vx, vy, o = {}) {
  const { col = '#6c7890', rows = 10, cols = 24, seed = 5, curve = 1.5, board = false } = o;
  const r = makeRng(seed), k0 = (y0 - vy) / (y1 - vy), half = (W / k0) * 0.56, ys = Array.from({ length: rows + 1 }, (_, j) => y0 + (y1 - y0) * (j / rows) ** curve);
  wash(c, box(0, y0, W, y1 - y0), shade(col, -0.6), { dabs: 20, seed, edge: 0 });
  for (let i = 0; i < cols; i++) {
    const xa = vx + (i / cols - 0.5) * 2 * half, xb = vx + ((i + 1) / cols - 0.5) * 2 * half, off = board ? (r() - 0.5) * (y1 - y0) / rows : 0;
    for (let j = 0; j < rows; j++) {
      const ya = ys[j] + (j ? off : 0), yb = ys[j + 1] + (j + 1 < rows ? off : 0), ka = (ya - vy) / (y1 - vy), kb = (yb - vy) / (y1 - vy), g = 1.4, kc = ka + (kb - ka) * 0.22;
      F(c, [[vx + (xa - vx) * ka + g, ya + g], [vx + (xb - vx) * ka - g, ya + g], [vx + (xb - vx) * kb - g, yb - g], [vx + (xa - vx) * kb + g, yb - g]], tone(col, (r() - 0.5) * 0.3));
      F(c, [[vx + (xa - vx) * ka + g, ya + g], [vx + (xb - vx) * ka - g, ya + g], [vx + (xb - vx) * kc - g, ya + (yb - ya) * 0.22 + g], [vx + (xa - vx) * kc + g, ya + (yb - ya) * 0.22 + g]], tone(col, 0.42, 0.14 + r() * 0.2));
    }
  }
}
function perspWall(c, side, x0, vx, vy, col, seed) {
  const r = makeRng(seed), xe = side < 0 ? 0 : W, kb = (x0 - vx) / (xe - vx);
  const X = (k) => vx + (xe - vx) * k, Y = (k, y) => vy + ((y - vy) * k) / kb;
  wash(c, [[xe, Y(1, 0)], [x0, 0], [x0, 486], [xe, Y(1, 486)]], col, { dabs: 30, seed, vary: 0.16 });
  for (let y = 18, j = 0; y < 486; y += 34, j++) {
    S(c, xe, Y(1, y), x0, y, tone(col, -0.5, 0.7));
    for (let k = 1; k > kb; k *= 0.94) {
      const kk = k * (j % 2 ? 0.97 : 1);
      if (kk <= kb) break;
      S(c, X(kk), Y(kk, y), X(kk), Y(kk, Math.min(486, y + 34)), tone(col, -0.5, 0.7));
      if (r() < 0.3) { Z(c, X(kk) - 2, Y(kk, y) + 3, 14, 12, tone(col, (r() - 0.5) * 0.3, 0.5)); }
    }
  }
  ink(c, [[xe, Y(1, 0)], [x0, 0], [x0, 486], [xe, Y(1, 486)]], 0.6, 2.5);
}
function cumulus(c, cx, cy, w, h, seed, dark, lit) {
  const r = makeRng(seed), n = 5 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1) - 0.5, x = cx + u * w * 0.8 + (r() - 0.5) * 20, rad = h * (0.7 + r() * 0.5) * (1 - Math.abs(u) * 1.1), y = cy - rad * 0.35;
    wash(c, blob(x, y, rad * 1.25, rad, 12, 0.22, seed + i), dark, { a: 0.85, dabs: 10, dw: 30, dh: 8, edge: 0, smooth: true });
    wash(c, blob(x - rad * 0.2, y - rad * 0.32, rad * 0.9, rad * 0.5, 10, 0.25, seed + 9 + i), lit, { a: 0.5, dw: 22, dh: 6, edge: 0, smooth: true });
  }
  wash(c, blob(cx, cy + h * 0.35, w * 0.62, h * 0.42, 14, 0.2, seed + 40), dark, { a: 0.7, dabs: 14, dw: 50, dh: 9, edge: 0, smooth: true });
}
function shimmer(c, x0, x1, y0, y1, col, seed, n, a) {
  const r = makeRng(seed);
  for (let i = 0; i < n; i++) {
    const k = r(), y = y0 + (y1 - y0) * k ** 1.6;
    Z(c, x0 + r() * (x1 - x0), y, (14 + r() * 60) * (0.4 + k), 1 + k * 1.6, tone(col, 0, a * (0.25 + r() * 0.75) * (1 - k * 0.5)));
  }
}
function curb(c, cx, cy, rx, ry, h, col) {
  const front = Array.from({ length: 25 }, (_, i) => [cx + Math.cos((i / 24) * Math.PI) * rx, cy + Math.sin((i / 24) * Math.PI) * ry]);
  wash(c, [...front, ...front.map(([x, y]) => [x, y + h]).reverse()], shade(col, -0.32), { dabs: 22, dw: 9, dh: 24, ang: 1.5, vary: 0.2 });
  wash(c, blob(cx, cy, rx, ry, 28, 0.01, 3), col, { dabs: 16, dw: 30, dh: 6, vary: 0.12 });
  ink(c, front, 0.45, 2);
}
let grainTile;
function grain(c, a = 0.25) {
  if (!grainTile) {
    grainTile = document.createElement('canvas');
    grainTile.width = grainTile.height = 256;
    const g = grainTile.getContext('2d'), im = g.createImageData(256, 256), r = makeRng(99);
    for (let i = 0; i < im.data.length; i += 4) {
      const v = r(), weave = (i / 4) % 256 % 3 === 0 || Math.floor(i / 4 / 256) % 3 === 0 ? 1.35 : 1, s = v < 0.5 ? 0 : 255;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = s;
      im.data[i + 3] = Math.min(255, Math.abs(v - 0.5) * 150 * weave);
    }
    g.putImageData(im, 0, 0);
  }
  c.save();
  c.globalAlpha = a;
  c.globalCompositeOperation = 'overlay';
  Z(c, 0, 0, W, H, c.createPattern(grainTile, 'repeat'));
  c.restore();
}
function mottle(c, seed, col, a = 0.06, n = 120) {
  const r = makeRng(seed);
  for (let i = 0; i < n; i++) glow(c, r() * W, r() * H, 40 + r() * 130, col, a * (0.4 + r()), i % 2 ? 'screen' : 'multiply', 20 + r() * 60);
}
function vignette(c, a = 0.6) {
  const g = c.createRadialGradient(W / 2, H * 0.46, H * 0.4, W / 2, H * 0.46, H * 1.02);
  g.addColorStop(0, 'rgba(4,8,24,0)');
  g.addColorStop(1, `rgba(4,8,24,${a})`);
  Z(c, 0, 0, W, H, g);
}
function layer() {
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  return cv;
}
function grade(l, top, bottom) {
  const m = layer(), mc = m.getContext('2d');
  mc.drawImage(l.canvas, 0, 0);
  mc.globalCompositeOperation = 'source-in';
  mc.fillStyle = grad(mc, 0, 0, 0, H, [[0, top], [1, bottom]]);
  mc.fillRect(0, 0, W, H);
  l.globalCompositeOperation = 'multiply';
  l.drawImage(m, 0, 0);
  l.globalCompositeOperation = 'source-over';
}
function finish(c, seed, vig = 0.62) {
  mottle(c, seed, '#ffffff', 0.05);
  grain(c, 0.25);
  vignette(c, vig);
}
function frame(c, pts, seed) {
  wash(c, pts, '#080c1a', { dabs: 16, vary: 0.25, seed, edge: 0 });
  ink(c, pts, 0.7, 2.5);
}
function lantern(c, x, y, s = 1) {
  Z(c, x - 9 * s, y - 15 * s, 18 * s, 4 * s, '#161b26');
  c.fillRect(x - 1.5 * s, y - 22 * s, 3 * s, 8 * s);
  F(c, [[x - 8 * s, y - 11 * s], [x, y - 19 * s], [x + 8 * s, y - 11 * s]], '#161b26');
  wash(c, [[x - 8 * s, y - 11 * s], [x + 8 * s, y - 11 * s], [x + 6 * s, y + 9 * s], [x - 6 * s, y + 9 * s]], '#ffd98a', { dw: 6, dh: 4, edge: 0.5 });
  c.fillRect(x - 7 * s, y + 9 * s, 14 * s, 3 * s);
  c.fillRect(x - 8 * s, y - 11 * s, 1.6 * s, 20 * s);
  c.fillRect(x + 6.4 * s, y - 11 * s, 1.6 * s, 20 * s);
}
function gear(c, x, y, r, teeth, ang, col) {
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  c.fillStyle = shade(col, -0.35);
  c.beginPath();
  for (let i = 0; i < teeth * 2; i++) { const a = (i / (teeth * 2)) * TAU, rr = i % 2 ? r : r - r * 0.13; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  c.fill();
  O(c, 0, 0, r * 0.8, col, r * 0.13);
  c.lineWidth = r * 0.075;
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.78); c.stroke(); }
  O(c, 0, 0, r * 0.86, tone(col, 0.45, 0.7), 1.5);
  dot(c, 0, 0, r * 0.16, tone(col, 0.2));
  c.restore();
}

// ---- 1. Tide-Gate Quay
function paintQuay(c, st) {
  const open = !!(st.flags ?? {}).lockOpen, r = makeRng(11);
  Z(c, 0, 0, W, 470, grad(c, 0, 0, 0, 372, [[0, '#0a1433'], [0.45, '#12305c'], [0.8, '#1d5a70'], [1, '#3d8f90']]));
  glow(c, 300, 372, 460, '#5cb8ac', 0.3, 1, 110);
  glow(c, 760, 204, 210, '#bfeae2', 0.42);
  for (let i = 0; i < 90; i++) { const s = r() < 0.12 ? 2.2 : 1.3; Z(c, r() * W, r() * 300, s, s, tone('#d6eef2', 0, 0.25 + r() * 0.6)); }
  wash(c, blob(760, 204, 31, 31, 18, 0.02, 5), '#f3f4e3', { vary: 0.06, edge: 0.25 });
  [[170, 178, 430, 40, 20], [540, 140, 470, 44, 30], [950, 160, 520, 50, 40], [1140, 262, 400, 36, 50], [650, 276, 430, 30, 60], [250, 280, 330, 26, 70], [80, 104, 340, 34, 80]].forEach(([x, y, w, h, s]) => cumulus(c, x, y, w, h, s, '#0b1840', '#8fc4d0'));
  wash(c, blob(822, 240, 190, 12, 14, 0.3, 77), '#10244c', { a: 0.55, dabs: 10, edge: 0, smooth: true });

  const L = layer(), l = L.getContext('2d');
  Z(l, 0, 356, W, 120, grad(l, 0, 356, 0, 470, [[0, '#3d8d98'], [1, '#1d4d69']]));
  shimmer(l, 0, W, 360, 452, '#9fdcd6', 21, 150, 0.3);
  for (let i = 0; i < 24; i++) { const y = 360 + i * 3.8, w = (10 + i * 1.7) * (0.6 + r()); Z(l, 760 - w / 2 + (r() - 0.5) * 8, y, w, 1.6, tone('#d8f3ea', 0, 0.34 - i * 0.01)); }
  const hillY = (x) => 354 - 50 * Math.max(0, Math.sin(((x - 720) / 560) * Math.PI)) ** 1.2;
  wash(l, [[690, 358], ...Array.from({ length: 42 }, (_, i) => [700 + i * 14, hillY(700 + i * 14) - r() * 5]), [1280, 358]], '#1b3a56', 24, 0);
  for (let i = 0; i < 17; i++) {
    const x = 770 + i * 29 + r() * 9, y = hillY(x) - 4, w = 15 + r() * 10, h = 9 + r() * 8;
    Z(l, x, y - h, w, h + 5, tone('#28506c', (r() - 0.5) * 0.3));
    F(l, [[x - 2, y - h], [x + w / 2, y - h - 7], [x + w + 2, y - h]], '#17324a');
    Z(l, x + 3 + r() * (w - 8), y - h + 3, 2, 2.5, tone('#ffd27a', 0, 0.6 + r() * 0.4));
  }
  for (const [x, s] of [[204, 1], [744, 0.8], [806, 1.1], [1178, 0.9]]) {
    F(l, [[x - 17 * s, 349], [x + 17 * s, 349], [x + 11 * s, 356], [x - 11 * s, 356]], '#0e2036');
    S(l, x, 349, x, 349 - 36 * s, '#0e2036', 1.6);
    S(l, x - 8 * s, 349 - 26 * s, x + 8 * s, 349 - 26 * s, '#0e2036', 1.3);
    F(l, [[x + 2, 349 - 34 * s], [x + 13 * s, 349 - 8 * s], [x + 2, 349 - 6 * s]], '#16304a');
  }
  Z(l, 1234, 296, 8, 44, '#d9d6c8');
  Z(l, 1232, 290, 12, 7, '#6b4a2a');

  masonry(l, [[222, 452], [234, 316], [698, 316], [710, 452]], { bw: 54, bh: 24, col: '#bdb7a5' });
  R(l, 226, 310, 480, 12, '#d9d2be', { dabs: 10, edge: 0.4 });
  masonry(l, [[346, 180], [544, 180], [558, 312], [332, 312]], { bw: 40, bh: 20, col: '#c3bdaa' });
  R(l, 336, 174, 218, 10, '#dcd5c1', 6);
  R(l, 326, 304, 238, 10, '#d9d2be', 6);
  for (const s of [-1, 1]) {
    const x = 445 + s * 118;
    masonry(l, [[x - 12, 312], [x - 9, 236], [x + 9, 236], [x + 12, 312]], { bw: 16, bh: 18, col: '#b3ad9b' + s });
    wash(l, [[x - 13, 240], [x, 224], [x + 13, 240]], '#a39d8c', 3);
  }
  archPath(l, 410, 452, 216, 126);
  l.fillStyle = grad(l, 0, 326, 0, 452, [[0, '#07131f'], [0.62, '#123f52'], [1, '#2f8791']]);
  l.fill();
  shimmer(l, 310, 510, 418, 450, '#a6e6df', 5, 18, 0.4);
  archStroke(l, 410, 452, 228, 132);
  l.lineWidth = 14;
  l.strokeStyle = '#d6cfbb';
  l.stroke();
  for (let i = 0; i <= 12; i++) { const a = Math.PI + (i / 12) * Math.PI; S(l, 410 + Math.cos(a) * 107, 434 + Math.sin(a) * 107, 410 + Math.cos(a) * 121, 434 + Math.sin(a) * 121, tone('#6e6a5e', 0, 0.7)); }
  masonry(l, box(382, 114, 126, 62), { bw: 20, bh: 13, col: '#c8c2af' });
  for (const x of [403, 445, 487]) { archPath(l, x, 174, 26, 46); l.fillStyle = '#151a26'; l.fill(); }
  wash(l, Array.from({ length: 13 }, (_, i) => [445 + Math.cos(Math.PI + (i / 12) * Math.PI) * 76, 116 + Math.sin(Math.PI + (i / 12) * Math.PI) * 40]), '#8f6d3a', { dabs: 14, vary: 0.2, dw: 20, dh: 6 });
  Z(l, 443, 60, 4, 18, '#6b4f28');
  l.beginPath(); l.arc(445, 60, 5, 0, TAU); l.fill();
  for (let x = 376; x <= 514; x += 9) S(l, x, 162, x, 176, '#3b352c', 2);
  S(l, 372, 162, 518, 162, '#3b352c', 2);
  wash(l, [[538, 180], [546, 180], [560, 312], [550, 312]], '#f2f7f8', { a: 0.5, edge: 0 });
  wash(l, [[688, 318], [698, 318], [710, 452], [700, 452]], '#f2f7f8', { a: 0.45, edge: 0 });
  wash(l, [[222, 452], [234, 316], [252, 316], [242, 452]], '#27304e', { a: 0.4, edge: 0 });
  wash(l, [[346, 180], [360, 180], [350, 312], [332, 312]], '#27304e', { a: 0.35, edge: 0 });
  ink(l, [[222, 452], [234, 316], [698, 316], [710, 452]], 0.5);
  ink(l, [[346, 180], [544, 180], [558, 312], [332, 312]], 0.5);

  if (open) {
    archPath(l, 615, 450, 54, 92);
    l.fillStyle = '#0b1422';
    l.fill();
    for (let i = 0; i < 5; i++) { Z(l, 594 + i * 3, 440 - i * 9, 40 - i * 6, 4, tone('#4d6a86', -i * 0.12)); }
    wash(l, [[588, 450], [588, 372], [600, 362], [600, 450]], '#8a6a3a', { dw: 10, dh: 5 });
  } else {
    wash(l, archPts(615, 450, 54, 92), '#8a6a3a', { dabs: 10, dw: 12, dh: 6, vary: 0.16 });
    S(l, 615, 360, 615, 450, tone('#4a3418', 0, 0.8));
    l.fillStyle = '#c9994a';
    for (const y of [372, 392, 430, 446]) for (const x of [596, 634]) { l.beginPath(); l.arc(x, y, 2, 0, TAU); l.fill(); }
    l.beginPath(); l.arc(615, 412, 11, 0, TAU); l.fill();
    F(l, [[615, 404], [621, 418], [609, 418]], '#3a2812');
    l.fillRect(613, 418, 4, 3);
  }
  archStroke(l, 615, 450, 62, 96);
  l.lineWidth = 6;
  l.strokeStyle = '#d2cbb7';
  l.stroke();
  Z(l, 614, 342, 2, 8, '#161b26');
  lantern(l, 615, 356, 0.8);

  perspFloor(l, 452, 720, 445, 356, { col: '#8793ad', rows: 11, cols: 26 });
  R(l, 176, 446, 1104, 9, '#cfc8b4', 12);
  Z(l, 1006, 488, 274, 232, grad(l, 0, 486, 0, 720, [[0, '#24607a'], [1, '#12344e']]));
  shimmer(l, 1010, 1280, 492, 700, '#7fd0cc', 8, 50, 0.3);
  R(l, 996, 480, 284, 9, '#cfc8b4', 8);
  R(l, 996, 480, 11, 240, '#c4bda9', 8);

  masonry(l, [[0, 126], [180, 150], [186, 470], [0, 470]], { bw: 46, bh: 24, col: '#b4ad9b' });
  wash(l, [[0, 108], [188, 136], [188, 154], [0, 128]], '#7c4a38', { dabs: 12, vary: 0.2 });
  archPath(l, 86, 468, 110, 200);
  l.fillStyle = grad(l, 0, 268, 0, 468, [[0, '#3a1a0c'], [0.55, '#c96a22'], [1, '#ffd27a']]);
  l.fill();
  F(l, [[52, 372], [52, 348], [60, 338], [68, 336], [68, 326], [72, 326], [72, 336], [80, 338], [88, 348], [88, 372]], '#2a1208', true);
  Z(l, 69, 316, 2, 12, '#2a1208');
  l.fillRect(22, 430, 128, 38);
  Z(l, 34, 440, 40, 6, '#ffb24a');
  archStroke(l, 86, 468, 124, 207);
  l.lineWidth = 13;
  l.strokeStyle = '#d6cfbb';
  l.stroke();
  Z(l, 84, 222, 3, 12, '#161b26');
  R(l, 60, 232, 52, 28, '#5a3b26', { dw: 12, dh: 5 });
  l.fillStyle = '#e8d9a8';
  l.beginPath(); l.moveTo(86, 237); l.quadraticCurveTo(78, 240, 77, 252); l.lineTo(95, 252); l.quadraticCurveTo(94, 240, 86, 237); l.fill();

  wash(l, [[8, 498], [190, 498], [190, 720], [8, 720]], '#0a1826', 10, 0);
  for (let i = 0; i < 7; i++) {
    Z(l, 8, 506 + i * 30, 182 - i * 6, 8, tone('#8f9ab0', -0.1 - i * 0.11));
    Z(l, 8, 514 + i * 30, 182 - i * 6, 22, tone('#3fb8ae', 0, 0.1 + i * 0.05));
  }
  R(l, 4, 490, 192, 10, '#cfc8b4', 8);
  R(l, 188, 490, 10, 230, '#c4bda9', 8);
  for (const x of [204, 236, 268]) S(l, x, 548, x, 498, '#141a26', 3);
  S(l, 198, 498, 276, 498, '#141a26', 3);

  masonry(l, box(698, 440, 52, 46), { bw: 26, bh: 16, col: '#aaa496' });
  dot(l, 724, 430, 15, '#5d4424');
  Z(l, 803, 262, 7, 214, '#161b26');
  l.fillRect(796, 468, 21, 8);
  l.strokeStyle = '#161b26';
  l.lineWidth = 4;
  l.beginPath(); l.moveTo(806, 270); l.quadraticCurveTo(806, 250, 778, 254); l.lineTo(778, 276); l.stroke();
  lantern(l, 778, 300, 1);
  for (const dx of [-30, 0, 30]) S(l, 972 + dx, 510, 972 + dx * 0.25, 432, '#1c1a1c', 5);
  wash(l, [[932, 420], [1012, 420], [1000, 444], [944, 444]], '#3a3230', { dw: 12, dh: 5, vary: 0.2 });
  wash(l, blob(972, 418, 34, 9, 12, 0.2, 49), '#ff8a2a', { dw: 8, dh: 4, vary: 0.3, edge: 0 });

  Z(l, 1082, 300, 7, 168, '#4a3526');
  l.fillRect(1222, 300, 7, 168);
  R(l, 1090, 318, 126, 96, '#6f5036', { dabs: 14, dw: 30, dh: 5, vary: 0.18 });
  wash(l, [[1074, 320], [1155, 292], [1236, 320]], '#3f2d22', { dabs: 10, vary: 0.2 });
  R(l, 1100, 326, 54, 76, '#ece2c6', { dw: 10, dh: 4, vary: 0.06 });
  l.fillStyle = tone('#4a3a2a', 0, 0.7);
  for (let i = 0; i < 9; i++) l.fillRect(1106, 334 + i * 7, 30 + (i % 3) * 6, 1.5);
  R(l, 1162, 330, 44, 30, '#dccba6', { vary: 0.06 });
  R(l, 1160, 368, 46, 38, '#e6dabb', { vary: 0.06 });
  dot(l, 1196, 398, 4, '#a63a2a');
  Z(l, 1075, 322, 8, 2, '#161b26');
  lantern(l, 1076, 346, 0.8);
  wash(l, [[1236, 426], [1276, 426], [1280, 470], [1232, 470]], '#6a4a30', { dabs: 10, dw: 8, dh: 12, vary: 0.2, ang: 1.4 });
  Z(l, 1234, 438, 44, 3, '#2a2420');
  l.fillRect(1233, 458, 46, 3);

  wash(l, [[1030, 544], [1290, 530], [1300, 606], [1062, 612], [1034, 586]], '#3b2d27', { dabs: 20, dw: 40, dh: 6, vary: 0.2 });
  for (const k of [0.3, 0.55, 0.8]) { Q(l, 1032 + k * 6, 544 + k * 44, 1160, 548 + k * 50, 1292, 532 + k * 62, tone('#1c1410', 0, 0.7), 1.6); }
  for (let x = 1076; x < 1290; x += 26) S(l, x, 546, x + 3, 598, tone('#1c1410', 0, 0.5), 2);
  Q(l, 1030, 544, 1160, 548, 1290, 530, '#9a7650', 4);
  Z(l, 1110, 552, 70, 7, '#5a4334');
  l.fillRect(1200, 546, 60, 7);
  S(l, 1128, 560, 1250, 574, '#8a6a4a', 4);
  Z(l, 1050, 498, 8, 50, '#4a362a');
  R(l, 1056, 508, 36, 16, '#b58a44', { dw: 8, dh: 4, vary: 0.2 });
  Z(l, 1088, 512, 8, 8, '#2a2018');
  Q(l, 1054, 506, 1020, 540, 1004, 494, '#b9a98a', 2);
  for (const [x, y] of [[300, 458], [566, 458], [1004, 482]]) {
    l.fillStyle = '#1a2030';
    l.beginPath(); l.roundRect(x - 7, y - 20, 14, 24, 4); l.fill();
    l.beginPath(); l.roundRect(x - 10, y - 24, 20, 7, 3); l.fill();
  }

  grade(l, '#7e8ece', '#8a9ad8');
  c.drawImage(L, 0, 0);

  for (let i = 0; i < 24; i++) { const y = 360 + i * 3.8, w = (10 + i * 1.7) * (0.6 + r()); Z(c, 760 - w / 2 + (r() - 0.5) * 8, y, w, 1.6, tone('#d8f3ea', 0, 0.34 - i * 0.01)); }
  glow(c, 445, 248, 230, '#ffb040', 0.42);
  glow(c, 445, 146, 54, '#ffb04a', 0.5);
  clockFace(c, 445, 248, 58);
  glow(c, 615, 360, 96, '#ffb04a', 0.55);
  glow(c, 615, 452, 90, '#ffb04a', 0.28, 1, 24);
  glow(c, 86, 396, 190, '#ff9a3a', 0.5, 1, 160);
  glow(c, 972, 420, 260, '#ff8a2a', 0.62);
  glow(c, 972, 560, 250, '#ff8f3a', 0.55, 1, 74);
  glow(c, 778, 520, 170, '#ffb85a', 0.36, 1, 54);
  glow(c, 1120, 380, 130, '#ffb85a', 0.42);
  glow(c, 760, 204, 320, '#a8e0dc', 0.3);
  glow(c, 640, 360, 520, '#4fa8a8', 0.22, 1, 120);
  glow(c, 1240, 292, 30, '#fff0b0', 0.7);
  // amber light pooled on the wet paving under the brazier, the streetlamp, the tower doorway and the archway
  for (const [x, y, rad, col, a] of [[972, 566, 260, '#ff8f3a', 0.6], [778, 536, 190, '#ffb85a', 0.46], [615, 506, 140, '#ffb04a', 0.4], [104, 490, 170, '#ff9a3a', 0.5]]) {
    glow(c, x, y, rad, col, a * 0.75, 1, rad * 0.3);
    reflect(c, x, y - 26, y + 96, rad * 0.85, col, a);
  }
  reflect(c, 445, 462, 600, 90, '#ffb040', 0.18);
  reflect(c, 760, 462, 520, 70, '#bfeae2', 0.2);
  reflect(c, 1160, 500, 610, 120, '#9fdcd6', 0.22);
  for (let i = 0; i < 30; i++) { const x = 716 + r() * 560; Z(c, x, hillY(x) + 6 + r() * 16, 1.8, 1.8, tone('#ffd27a', 0, 0.45 + r() * 0.5)); }
  finish(c, 5);
  glow(c, 104, 606, 230, '#2fe0c8', 0.5, 1, 130);
  frame(c, [[0, 380], [20, 374], [27, 720], [0, 720]], 61);
  frame(c, [[1256, 452], [1280, 446], [1280, 720], [1250, 720]], 62);
  c.strokeStyle = '#2a2620';
  c.lineWidth = 5;
  for (const y of [470, 482, 494]) { c.beginPath(); c.ellipse(1266, y, 18, 6, 0, 0, TAU); c.stroke(); }
  c.strokeStyle = 'rgba(255,196,120,0.25)';
  c.lineWidth = 1.5;
  S(c, 20, 376, 27, 720, 'rgba(255,196,120,0.25)', 1.5);
}

function clockFace(c, cx, cy, r) {
  wash(c, blob(cx, cy, r + 9, r + 9, 28, 0.01, 3), '#5d401c', { dabs: 10, vary: 0.2, edge: 0.5 });
  wash(c, blob(cx, cy, r + 4, r + 4, 28, 0.01, 4), '#c9994a', { vary: 0.15, edge: 0 });
  dot(c, cx, cy, r - 3, grad(c, 0, cy - r, 0, cy + r, [[0, '#fff6d2'], [0.55, '#f8cd74'], [1, '#dd9538']]));
  c.strokeStyle = '#4a2f14';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU, k = i % 3 ? 17 : 23;
    c.lineWidth = i % 3 ? 2 : 4.5;
    c.beginPath(); c.moveTo(cx + Math.cos(a) * (r - 8), cy + Math.sin(a) * (r - 8)); c.lineTo(cx + Math.cos(a) * (r - k), cy + Math.sin(a) * (r - k)); c.stroke();
  }
  c.lineWidth = 1.5;
  c.beginPath(); c.arc(cx, cy, r - 29, 0, TAU); c.stroke();
  dot(c, cx, cy + 24, 11, '#c98a3a');
  dot(c, cx + 4, cy + 24, 8, '#4a2f14');
}

// ---- 2. Bell-Foundry Workshop
function paintFoundry(c, st) {
  const r = makeRng(23), L = layer(), l = L.getContext('2d');
  masonry(l, box(120, 0, 1040, 488), { bw: 66, bh: 34, col: '#9a8f82', vary: 0.1 });
  perspWall(l, -1, 120, 640, 400, '#6e5e54', 72);
  perspWall(l, 1, 1160, 640, 400, '#6e5e54', 73);
  perspFloor(l, 486, 720, 640, 400, { col: '#52443a', rows: 9, cols: 18 });
  R(l, 0, 480, W, 8, '#5a4a40', 10);
  R(l, 0, 0, W, 62, '#1c1512', 20, 0);
  for (const [x1, y1, x2, y2] of [[120, 0, 330, 116], [1160, 0, 950, 116], [120, 62, 640, 96], [1160, 62, 640, 96]]) { l.strokeStyle = '#2e2018'; l.lineWidth = 16; l.beginPath(); l.moveTo(x1, y1); l.lineTo(x2, y2); l.stroke(); S(l, x1, y1, x2, y2, tone('#6a4c34', 0, 0.5), 3); }
  R(l, 0, 88, W, 28, '#4a3424', { dabs: 24, dw: 90, dh: 5, vary: 0.2 });
  for (const [x, len] of [[212, 96], [496, 70], [790, 84], [1010, 110]]) {
    l.strokeStyle = '#1c1816';
    l.lineWidth = 3;
    l.setLineDash([6, 3]);
    S(l, x, 116, x, 116 + len, '#1c1816', 3);
    l.setLineDash([]);
    l.beginPath(); l.arc(x, 116 + len + 7, 7, -0.4, 3.6); l.lineWidth = 3; l.stroke();
  }
  archPath(l, 176, 486, 84, 214);
  l.fillStyle = grad(l, 0, 272, 0, 486, [[0, '#0d1f44'], [1, '#3a7f96']]);
  l.fill();
  dot(l, 194, 318, 9, '#bcd8e0');
  dot(l, 198, 316, 8, '#0d1f44');
  archStroke(l, 176, 486, 98, 221);
  l.lineWidth = 20;
  l.strokeStyle = '#b9ad98';
  l.stroke();
  archStroke(l, 176, 486, 88, 216);
  l.lineWidth = 7;
  l.strokeStyle = '#5e5448';
  l.stroke();
  for (let i = 0; i <= 9; i++) { const a = Math.PI + (i / 9) * Math.PI; S(l, 176 + Math.cos(a) * 41, 313 + Math.sin(a) * 41, 176 + Math.cos(a) * 58, 313 + Math.sin(a) * 58, tone('#4a4038', 0, 0.8)); }
  Z(l, 292, 186, 8, 200, '#3d2a1c');
  l.fillRect(464, 186, 8, 200);
  l.fillRect(286, 190, 192, 9);
  l.fillRect(286, 372, 192, 8);
  [318, 342, 366, 390, 414].forEach((x, i) => {
    R(l, x - 3, 199, 6, 60 + i * 22, '#c79a4e', { dw: 3, dh: 14, vary: 0.2, edge: 0.4, ang: 1.5 });
    Z(l, x - 5, 259 + i * 22, 10, 7, '#e9dfc4');
  });
  Z(l, 434, 199, 22, 13, '#e9dfc4');
  R(l, 788, 192, 172, 168, '#3d2c22', 8);
  R(l, 796, 200, 156, 152, '#2c3b3c', { dabs: 14, dw: 30, dh: 10, vary: 0.08 });
  wash(l, [[230, 452], [584, 452], [598, 476], [218, 476]], '#5e422a', { dabs: 16, dw: 60, dh: 5, vary: 0.2 });
  R(l, 230, 476, 356, 56, '#3c2819', { dabs: 12, vary: 0.15 });
  l.fillStyle = '#2e1f14';
  for (const x of [240, 358, 476]) l.fillRect(x, 484, 100, 40);
  l.fillStyle = '#c9994a';
  for (const x of [290, 408, 526]) { l.beginPath(); l.arc(x, 504, 4, 0, TAU); l.fill(); }
  Z(l, 232, 532, 12, 40, '#3a2818');
  l.fillRect(572, 532, 12, 40);
  l.strokeStyle = '#b58a44';
  l.lineWidth = 4;
  l.beginPath(); l.moveTo(262, 452); l.lineTo(272, 410); l.lineTo(284, 400); l.stroke();
  dot(l, 300, 396, 19, 'rgba(190,230,235,0.45)');
  l.strokeStyle = '#d0a04e';
  l.beginPath(); l.arc(300, 396, 19, 0, TAU); l.stroke();
  for (const [x, y, k] of [[520, 446, 11], [546, 449, 8]]) {
    l.fillStyle = '#a67c3d';
    l.beginPath();
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, rr = i % 2 ? k : k + 3; l.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    l.fill();
  }
  Z(l, 566, 428, 22, 24, '#3a3a44');
  l.fillRect(560, 420, 34, 10);
  Z(l, 462, 430, 16, 22, '#b58a44');
  l.fillRect(456, 450, 28, 4);
  wash(l, [[460, 406], [480, 406], [477, 430], [463, 430]], '#ffd98a', { edge: 0.4 });
  wash(l, [[1008, 488], [1008, 300], [1040, 150], [1250, 150], [1280, 300], [1280, 488]], '#4a4442', { dabs: 30, dw: 12, dh: 40, ang: 1.5, vary: 0.2 });
  ink(l, [[1008, 488], [1008, 300], [1040, 150], [1250, 150], [1280, 300], [1280, 488]], 0.6, 2.5);
  l.fillStyle = '#8a7a6a';
  for (const [x, y] of [[1024, 320], [1024, 360], [1024, 400], [1262, 320], [1262, 360], [1262, 400], [1060, 170], [1120, 170], [1180, 170]]) { l.beginPath(); l.arc(x, y, 3, 0, TAU); l.fill(); }
  archPath(l, 1130, 488, 172, 176);
  l.fillStyle = grad(l, 0, 312, 0, 488, [[0, '#2a0d04'], [0.5, '#ff6a1a'], [1, '#ffe08a']]);
  l.fill();
  wash(l, blob(1130, 476, 76, 15, 14, 0.2, 91), '#7a1c08', { dabs: 12, dw: 10, dh: 4, vary: 0.3, edge: 0 });
  wash(l, blob(1124, 472, 56, 10, 12, 0.25, 92), '#ff8a2a', { dabs: 10, dw: 8, dh: 4, vary: 0.3, edge: 0 });
  archStroke(l, 1130, 488, 186, 183);
  l.lineWidth = 12;
  l.strokeStyle = '#6a6058';
  l.stroke();
  R(l, 1040, 492, 200, 20, '#8a7a6a', 8);
  S(l, 1034, 250, 1030, 410, '#1c1816', 3);
  S(l, 1042, 250, 1046, 410, '#1c1816', 3);
  O(l, 1038, 244, 7, '#1c1816', 3);
  F(l, [[1232, 404], [1280, 388], [1280, 462], [1232, 446]], '#5a3a26', true);
  S(l, 1232, 404, 1232, 446, '#c9994a', 4);
  wash(l, [[950, 506], [1022, 506], [1010, 520], [996, 520], [1000, 544], [972, 544], [976, 520], [962, 520]], '#2e3038', { dw: 14, dh: 4, vary: 0.2 });
  wash(l, [[770, 512], [776, 506], [926, 506], [932, 512], [932, 572], [770, 572]], '#6a4a30', { dabs: 18, dw: 40, dh: 5, vary: 0.2 });
  for (const y of [526, 542, 558]) S(l, 772, y, 930, y, tone('#2a1a10', 0, 0.6));
  for (const x of [786, 846, 906]) {
    Z(l, x, 506, 10, 66, '#26262e');
    l.fillStyle = '#8a8f9a';
    for (const y of [514, 536, 558]) { l.beginPath(); l.arc(x + 5, y, 1.8, 0, TAU); l.fill(); }
  }
  R(l, 838, 512, 26, 26, '#d0a04e', { dw: 6, dh: 6, vary: 0.2 });
  dot(l, 851, 522, 3.5, '#1a1410');
  l.fillRect(849.5, 523, 3, 8);
  ink(l, [[770, 512], [776, 506], [926, 506], [932, 512], [932, 572], [770, 572]], 0.6, 2);

  grade(l, '#b494a0', '#a47c84');
  c.drawImage(L, 0, 0);
  glow(c, 1130, 430, 470, '#ff7a22', 0.62);
  glow(c, 1130, 580, 400, '#ff8a30', 0.42, 1, 120);
  glow(c, 640, 330, 420, '#ff9a40', 0.12);
  reflect(c, 1130, 500, 700, 320, '#ff8a30', 0.5);
  glow(c, 470, 420, 170, '#ffb85a', 0.55);
  glow(c, 420, 530, 200, '#ffb85a', 0.1, 1, 50);
  glow(c, 380, 290, 190, '#ffb060', 0.24);
  glow(c, 176, 400, 180, '#3f8fb0', 0.45, 1, 200);
  glow(c, 150, 300, 580, '#16244e', 0.5, 'multiply');
  glow(c, 872, 276, 140, '#ffb060', 0.22);
  glow(c, 930, 540, 90, '#ff8a30', 0.4, 1, 50);
  S(c, 932, 512, 932, 572, 'rgba(255,170,80,0.6)', 3);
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
  finish(c, 6, 0.66);
  frame(c, [[0, 0], [150, 0], [96, 40], [34, 250], [0, 250]], 81);
  frame(c, [[1280, 0], [1130, 0], [1184, 40], [1246, 250], [1280, 250]], 82);
}

// ---- 3. Sunken Cistern & Prism Vault
function paintCistern(c, st) {
  const drained = !!(st.flags ?? {}).drained, r = makeRng(31), L = layer(), l = L.getContext('2d');
  R(l, 0, 0, W, 176, '#3b465e', 30);
  masonry(l, box(0, 150, W, 362), { bw: 70, bh: 36, col: '#9aa6a4', vary: 0.1 });
  for (const x of [330, 910, 1120]) { l.strokeStyle = '#5d6884'; l.lineWidth = 11; l.beginPath(); l.moveTo(x, 166); l.quadraticCurveTo(x - 60, 44, x - 250, 0); l.moveTo(x, 166); l.quadraticCurveTo(x + 60, 44, x + 250, 0); l.stroke(); }
  for (const [x, w] of [[165, 250], [1015, 180]]) { archStroke(l, x, 510, w, 336); l.lineWidth = 12; l.strokeStyle = '#bcc6c0'; l.stroke(); }
  perspFloor(l, 506, 720, 640, 380, { col: '#7f948f', rows: 9, cols: 20 });
  for (const x of [330, 910, 1120]) {
    R(l, x - 18, 176, 36, 330, '#b6c0bb', { dabs: 20, dw: 8, dh: 40, ang: 1.5, vary: 0.12 });
    R(l, x - 18, 176, 12, 330, '#27304e', { a: 0.35, edge: 0 });
    R(l, x - 28, 160, 56, 20, '#c9d2cc', 5);
    R(l, x - 30, 500, 60, 22, '#c9d2cc', 5);
    ink(l, box(x - 18, 176, 36, 330), 0.45);
  }
  for (let i = 0; i < 40; i++) { l.fillStyle = tone('#5f8f6a', 0, 0.2 + r() * 0.3); l.beginPath(); l.ellipse(r() * W, 512 + r() * 200, 8 + r() * 22, 3 + r() * 5, 0, 0, TAU); l.fill(); }
  for (let i = 0; i < 5; i++) {
    Z(l, 0, 520 - i * 14, 120 - i * 22, 8, tone('#b9c6c8', -i * 0.06));
    Z(l, 0, 528 - i * 14, 120 - i * 22, 8, tone('#566a78', -i * 0.05));
  }
  wash(l, [[138, 150], [162, 150], [162, 312], [138, 312]], '#6a5a3a', { dabs: 10, dw: 6, dh: 30, ang: 1.5, vary: 0.25 });
  for (const y of [190, 250, 312]) R(l, 132, y - 4, 36, 8, '#8a7446', { dw: 8, dh: 3 });
  wash(l, blob(150, 330, 22, 22, 12, 0.08, 114), '#6f8a80', { dw: 6, dh: 6, vary: 0.25 });
  for (let i = 0; i < 16; i++) { dot(l, 150 + (r() - 0.5) * 44, 330 + (r() - 0.5) * 44, 1.5 + r() * 3, tone('#5fd0a8', 0, 0.3 + r() * 0.4)); }
  R(l, 360, 196, 520, 138, '#7c8a89', 16);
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
      for (let a = 0; a < 8; a++) S(l, x + Math.cos(a * 0.785) * 13, 286 + Math.sin(a * 0.785) * 13, x + Math.cos(a * 0.785) * 18, 286 + Math.sin(a * 0.785) * 18, '#e2ebe3', 2);
    } else {
      const sx = x + (i ? 12 : -12);
      S(l, x - 30, 290, x + 30, 290, '#e2ebe3', 2);
      l.beginPath(); l.arc(sx, 290, 10, Math.PI, TAU); l.stroke();
      for (let a = 0; a < 5; a++) { const an = Math.PI + (a + 0.5) * 0.628; S(l, sx + Math.cos(an) * 14, 290 + Math.sin(an) * 14, sx + Math.cos(an) * 20, 290 + Math.sin(an) * 20, '#e2ebe3', 2); }
    }
  });
  const [vx, vy] = CISTERN.vault;
  wash(l, blob(vx, vy, 84, 84, 26, 0.01, 118), '#3f4a4c', { dabs: 14, vary: 0.15, edge: 0.5 });
  wash(l, blob(vx, vy, 70, 70, 24, 0.01, 115), '#5d401c', { dabs: 12, vary: 0.2, edge: 0.5 });
  wash(l, blob(vx, vy, 60, 60, 24, 0.01, 116), '#8f6d3a', { dabs: 16, dw: 18, dh: 8, vary: 0.22, edge: 0.3 });
  l.fillStyle = '#d0a04e';
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; l.beginPath(); l.arc(vx + Math.cos(a) * 65, vy + Math.sin(a) * 65, 2.6, 0, TAU); l.fill(); }
  ink(l, blob(vx, vy, 70, 70, 24, 0.01, 115), 0.5);
  CISTERN.mirrors.forEach(([x, y], i) => {
    masonry(l, box(x - 22, y + 36, 44, 96), { bw: 22, bh: 16, col: '#a9b5b2' + i });
    R(l, x - 27, y + 30, 54, 10, '#c9d2cc', 4);
    R(l, x - 16, y + 22, 32, 9, '#b58a44', { dw: 8, dh: 3, vary: 0.2 });
    R(l, x - 11, y + 62, 22, 26, '#6b4a22', { edge: 0.4 });
    glyph(l, ['gull', 'anchor', 'moon'][i], x, y + 75, 0.8, '#e8c070');
    ink(l, box(x - 22, y + 36, 44, 96), 0.45);
  });
  wash(l, [[1100, 566], [1152, 560], [1160, 596], [1104, 602]], '#6f4c31', { dabs: 10, dw: 14, dh: 6, vary: 0.2 });
  wash(l, [[1100, 566], [1152, 560], [1156, 578], [1104, 584]], '#86603c', { dw: 14, dh: 5, vary: 0.2 });
  Z(l, 1125, 578, 8, 9, '#d0a04e');
  Q(l, 1104, 568, 1086, 540, 1118, 530, '#4a3220', 3);
  ink(l, [[1100, 566], [1152, 560], [1160, 596], [1104, 602]], 0.5);
  const [px, py, rx, ry] = CISTERN.pool;
  if (drained) {
    curb(l, px, py, rx + 22, ry + 12, 20, '#b4c2bf');
    l.fillStyle = c.createRadialGradient(px, py, 10, px, py, rx);
    l.fillStyle = grad(l, px - rx, 0, px + rx, 0, [[0, '#0f6f7c'], [0.5, '#6ff0e0'], [1, '#0f6f7c']]);
    l.beginPath(); l.ellipse(px, py, rx, ry, 0, 0, TAU); l.fill();
    shimmer(l, px - rx, px + rx, py - ry + 4, py + ry - 4, '#e8fff8', 108, 46, 0.4);
  } else {
    Z(l, 0, 452, W, 268, grad(l, 0, 452, 0, 720, [[0, '#2f959c'], [0.3, '#186d7d'], [1, '#0b3146']]));
    shimmer(l, 0, W, 456, 716, '#b8fff2', 109, 110, 0.24);
    Z(l, 0, 452, W, 2, tone('#d8fff6', 0, 0.55));
  }
  grade(l, '#7f9cc4', '#6a8cb8');
  c.drawImage(L, 0, 0);
  glow(c, 640, 520, 640, drained ? '#2fe6d0' : '#1fb8b0', drained ? 0.5 : 0.4, 1, 170);
  glow(c, 640, 300, 520, '#22b8c0', 0.2);
  glow(c, 60, 470, 170, '#5fa8d8', 0.35, 1, 150);
  if (drained) {
    glow(c, px, py, rx, '#8ffff0', 0.55, 1, ry);
    reflect(c, 640, 540, 700, 420, '#2fe6d0', 0.3);
    glow(c, 620, 262, 240, '#7fe8dc', 0.2);
    c.strokeStyle = 'rgba(150,255,236,0.13)';
    c.lineWidth = 2;
    for (let i = 0; i < 9; i++) { c.beginPath(); for (let x = 140; x <= 1140; x += 20) c.lineTo(x, 44 + i * 12 + Math.sin(x * 0.02 + i * 1.7) * 9); c.stroke(); }
  } else glow(c, 640, 470, 640, '#3fd8cc', 0.35, 1, 90);
  c.font = `600 14px ${FONT}`;
  c.textAlign = 'center';
  ['GULL · DAWN', 'ANCHOR · NOON', 'MOON · DUSK'].forEach((s, i) => {
    c.fillStyle = 'rgba(10,24,34,0.75)';
    c.fillText(s, 451 + i * 170, 319);
    c.fillStyle = 'rgba(236,244,236,0.95)';
    c.fillText(s, 450 + i * 170, 318);
  });
  finish(c, 7, 0.6);
  lantern(c, 104, 462, 0.9);
  glow(c, 104, 462, 70, '#ffd98a', 0.9);
  glow(c, 104, 462, 230, '#ffb85a', 0.7);
  glow(c, 1128, 574, 80, '#ffb85a', 0.4, 1, 46);
  S(c, 1100, 566, 1152, 560, 'rgba(255,214,150,0.7)', 2);
  frame(c, [[0, 0], [44, 0], [52, 250], [40, 720], [0, 720]], 91);
  frame(c, [[1280, 0], [1236, 0], [1228, 250], [1240, 720], [1280, 720]], 92);
}

function glyph(c, kind, x, y, s, col) {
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

// ---- 4. Lantern Belfry
function paintBelfry(c, st) {
  const dawn = !!(st.flags ?? {}).dawn, r = makeRng(41);
  Z(c, 180, 90, 920, 420, grad(c, 0, 100, 0, 400, dawn ? [[0, '#2c3f78'], [0.45, '#b8788e'], [0.8, '#ffb47a'], [1, '#ffe6a8']] : [[0, '#0c1432'], [0.5, '#1e3462'], [1, '#44698f']]));
  if (dawn) { glow(c, 640, 392, 460, '#ffd27a', 0.75, 1, 240); wash(c, blob(640, 390, 44, 44, 20, 0.02, 3), '#fff3c4', { edge: 0.2 }); }
  else glow(c, 780, 200, 280, '#6f8fd0', 0.32);
  [[300, 196, 440, 52, 120], [620, 162, 520, 56, 130], [960, 206, 460, 50, 140], [480, 256, 380, 34, 150], [860, 276, 420, 36, 160], [240, 296, 280, 30, 170], [1080, 304, 280, 28, 180]].forEach(([x, y, w, h, s]) => cumulus(c, x, y, w, h, s, dawn ? '#7a5a86' : '#0d1638', dawn ? '#ff9f8a' : '#7fa8e8'));
  if (!dawn) {
    const bolt = (pts, w, a) => {
      c.strokeStyle = `rgba(214,230,255,${a})`;
      c.lineWidth = w;
      c.lineJoin = c.lineCap = 'round';
      c.beginPath();
      pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.stroke();
    };
    const fork = [[330, 126], [323, 154], [335, 174], [319, 202], [329, 224], [313, 258], [318, 300]];
    glow(c, 324, 170, 190, '#a8c4ff', 0.5, 1, 90);
    for (const [w, a] of [[16, 0.07], [8, 0.16], [3.5, 0.4], [1.6, 0.95]]) bolt(fork, w, a);
    for (const [br, a] of [[[[335, 174], [353, 198], [349, 222], [366, 250]], 0.7], [[[319, 202], [301, 228], [297, 260]], 0.6], [[[329, 224], [345, 246], [342, 276]], 0.5], [[[323, 154], [306, 176], [308, 196]], 0.45]]) { bolt(br, 3, a * 0.3); bolt(br, 1.1, a); }
  }
  Z(c, 180, 392, 920, 110, grad(c, 0, 392, 0, 500, dawn ? [[0, '#f0a878'], [1, '#5a6f9a']] : [[0, '#27496a'], [1, '#0e2238']]));
  shimmer(c, 180, 1100, 396, 486, dawn ? '#fff0c0' : '#9fc4e0', 41, 90, 0.26);
  for (const [x0, x1, yb] of [[190, 470, 470], [820, 1090, 462]]) {
    for (let x = x0; x < x1; x += 20 + r() * 14) {
      const w = 18 + r() * 16, h = 16 + r() * 26;
      Z(c, x, yb - h, w, h + 30, tone(dawn ? '#5a4a6a' : '#141f38', (r() - 0.5) * 0.3));
      F(c, [[x - 2, yb - h], [x + w / 2, yb - h - 9], [x + w + 2, yb - h]], dawn ? '#3a2e48' : '#0c1528');
      if (!dawn || r() < 0.3) { Z(c, x + 4 + r() * (w - 9), yb - h + 5, 2.5, 3, tone('#ffd27a', 0, 0.5 + r() * 0.5)); }
    }
  }
  Z(c, 1010, 330, 9, 70, dawn ? '#6a5a70' : '#1b2a44');
  glow(c, 1014, 326, dawn ? 16 : 40, '#fff0b0', 0.8);
  glow(c, 300, 452, dawn ? 14 : 34, '#ff8a2a', 0.8);

  const L = layer(), l = L.getContext('2d');
  masonry(l, box(0, 0, 210, 500), { bw: 52, bh: 28, col: '#a59c8e' });
  masonry(l, box(1070, 0, 210, 500), { bw: 52, bh: 28, col: '#a59c8e' });
  masonry(l, box(180, 0, 920, 110), { bw: 60, bh: 30, col: '#9c9386' });
  for (const x of [490, 790]) R(l, x - 11, 100, 22, 356, '#b9b0a0', { dabs: 14, dw: 6, dh: 30, ang: 1.5 });
  masonry(l, box(196, 446, 888, 46), { bw: 40, bh: 22, col: '#b3aa9a' });
  R(l, 190, 438, 900, 10, '#d2c9b6', 12);
  perspFloor(l, 490, 720, 640, 380, { col: '#8a725a', rows: 3, cols: 30, board: true });
  for (let i = 0; i < 60; i++) { const x = 40 + r() * 1200, y = 500 + r() * 210; Z(l, x, y, 2, 2, '#2a2420'); }
  wash(l, box(520, 590, 240, 70), '#1a1c22', { edge: 0.6 });
  for (let x = 532; x < 760; x += 16) S(l, x, 592, x, 658, '#4a4e58', 3);
  for (const y of [604, 626, 648]) S(l, 522, y, 758, y, '#4a4e58', 3);
  wash(l, [[0, 520], [150, 520], [150, 720], [0, 720]], '#1c1410', 8);
  for (let i = 0; i < 5; i++) { Z(l, 0, 532 + i * 30, 150 - i * 24, 10, tone('#9a8468', -i * 0.13)); }
  S(l, 150, 520, 150, 470, '#3a2a1c', 7);
  S(l, 0, 476, 158, 466, '#5a4230', 7);
  wash(l, [[106, 246], [194, 246], [202, 356], [98, 356]], '#8f6d3a', { dabs: 16, dw: 12, dh: 30, ang: 1.5, vary: 0.2 });
  wash(l, [[112, 246], [150, 212], [188, 246]], '#b58a44', 8);
  Z(l, 138, 356, 24, 128, '#2e3038');
  l.fillRect(100, 484, 100, 12);
  for (const x of [112, 188]) { l.fillRect(x - 3, 440, 6, 46); S(l, x, 440, 150, 400, '#2e3038', 5); }
  l.fillStyle = '#8a8f9a';
  for (const x of [108, 192]) for (const y of [488, 492]) l.fillRect(x - 2, y, 4, 3);
  for (const x of [116, 150, 184]) R(l, x - 2, 246, 4, 110, '#5d4424', { dw: 2, dh: 20, ang: 1.5 });
  l.strokeStyle = '#5d4424';
  l.lineWidth = 5;
  l.beginPath(); l.ellipse(150, 300, 64, 15, 0, 0, TAU); l.stroke();
  ink(l, [[106, 246], [194, 246], [202, 356], [98, 356]], 0.5);
  R(l, 1076, 396, 44, 62, '#6b4a22', { vary: 0.2 });
  l.strokeStyle = '#2a2622';
  l.lineWidth = 3;
  l.setLineDash([5, 3]);
  l.beginPath(); l.moveTo(1098, 396); l.lineTo(1098, 250); l.lineTo(1040, 232); l.stroke();
  l.setLineDash([]);
  for (const s of [-1, 1]) {
    const x = 640 + s * 122;
    wash(l, [[x - 17, 506], [x - 10, 252], [x + 10, 252], [x + 17, 506]], '#3a3c46', { dabs: 12, dw: 6, dh: 40, ang: 1.5, vary: 0.2 });
    l.fillStyle = '#8a8f9a';
    for (let y = 280; y < 500; y += 44) { l.beginPath(); l.arc(x, y, 2.4, 0, TAU); l.fill(); }
  }
  R(l, 506, 240, 268, 16, '#4a4c58', { dabs: 10, dw: 30, dh: 5, vary: 0.2 });
  R(l, 500, 500, 280, 14, '#34363e', { dabs: 10, dw: 30, dh: 5, vary: 0.2 });
  ink(l, box(506, 240, 268, 16), 0.5);
  grade(l, dawn ? '#a890a0' : '#6f7fb8', dawn ? '#b89a94' : '#7a86bc');
  c.drawImage(L, 0, 0);
  glow(c, 150, 300, 250, '#ffb85a', 0.65);
  glow(c, 150, 300, 90, '#fff0c0', 0.6);
  glow(c, 150, 560, 240, '#ffb85a', 0.3, 1, 70);
  glow(c, 70, 600, 150, '#ff9a3a', 0.4, 1, 110);
  if (dawn) { glow(c, 640, 400, 760, '#ffb070', 0.5, 1, 300); reflect(c, 640, 500, 700, 520, '#ffc27a', 0.45); }
  else { glow(c, 640, 300, 560, '#5a78c8', 0.22); reflect(c, 640, 500, 640, 300, '#6f8fd0', 0.2); }
  finish(c, 9, 0.62);
  wash(c, [[0, 0], [330, 0], [0, 190]], '#120e0c', { dabs: 14, dw: 60, dh: 8, vary: 0.2, edge: 0 });
  wash(c, [[1280, 0], [950, 0], [1280, 190]], '#120e0c', { dabs: 14, dw: 60, dh: 8, vary: 0.2, edge: 0 });
  S(c, 330, 0, 0, 190, 'rgba(255,196,120,0.22)', 2);
  S(c, 950, 0, 1280, 190, 'rgba(160,190,255,0.2)', 2);
}

// ---- moving parts, drawn every frame over the backdrop
export function drawGate(c, lift) {
  const [cx, base] = QUAY.gate;
  c.save();
  archPath(c, cx, base, 216, 126);
  c.clip();
  for (let x = cx - 99; x <= cx + 99; x += 22) { S(c, x, 320, x, base - lift, '#3d2e1c', 5); S(c, x + 2, 320, x + 2, base - lift, 'rgba(214,160,84,0.55)', 1.5); }
  for (let y = 356; y < base - lift; y += 30) S(c, cx - 110, y, cx + 110, y, '#3d2e1c', 4);
  c.restore();
}
export function drawSluiceWheel(c, ang, pinned) {
  const [x, y] = QUAY.wheel;
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  O(c, 0, 0, 31, '#6b4a22', 9);
  O(c, 0, 0, 32, '#d0a04e', 4);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; S(c, 0, 0, Math.cos(a) * 30, Math.sin(a) * 30, '#d0a04e', 4); }
  dot(c, 0, 0, 8, '#e8c070');
  c.restore();
  if (pinned) { Z(c, x - 5, y - 5, 10, 10, '#3a2812'); Z(c, x - 2.5, y - 2.5, 5, 5, '#f0d48a'); }
}
export function drawFlames(c, x, y, t, s = 1, n = 5) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const ph = t * (5 + i * 1.3) + i * 2.1, dx = (i - (n - 1) / 2) * 11 * s, k = 1 - Math.abs(i - (n - 1) / 2) * 0.14;
    const h = (26 + 16 * Math.sin(ph) + 9 * Math.sin(ph * 2.3)) * s * k, sway = Math.sin(ph * 0.7) * 6 * s;
    for (const [q, col] of [[1, 'rgba(255,96,20,0.5)'], [0.62, 'rgba(255,170,60,0.6)'], [0.3, 'rgba(255,240,180,0.7)']]) {
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(x + dx - 9 * s * q, y);
      c.quadraticCurveTo(x + dx - 10 * s * q, y - h * 0.5 * q, x + dx + sway * q, y - h * q);
      c.quadraticCurveTo(x + dx + 10 * s * q, y - h * 0.5 * q, x + dx + 9 * s * q, y);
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
    Z(c, 0, -w * 0.6, len, 1.2, 'rgba(255,220,150,0.5)');
    c.restore();
  };
  hand((((hours % 12) + minutes / 60) / 12) * TAU, r * 0.48, 4.5);
  hand((minutes / 60) * TAU, r * 0.76, 3);
  dot(c, cx, cy, 5, '#2a1a0a');
  dot(c, cx, cy, 2.2, '#d0a04e');
}
export function drawBell(c, swing, clapper, t) {
  const [x] = FOUNDRY.bell;
  c.save();
  c.translate(x, 116);
  c.rotate(swing);
  c.lineCap = 'round';
  for (const s of [-1, 1]) {
    c.strokeStyle = '#1c1816';
    c.lineWidth = 6;
    c.beginPath(); c.moveTo(s * 46, 0); c.lineTo(s * 40, 48); c.stroke();
    c.strokeStyle = '#8a6a44';
    c.lineWidth = 3;
    c.setLineDash([4, 4]);
    c.beginPath(); c.moveTo(s * 46, 0); c.lineTo(s * 40, 48); c.stroke();
    c.setLineDash([]);
  }
  wash(c, box(-60, 44, 120, 20), '#4a3424', { dw: 20, dh: 4 });
  for (const s of [-1, 1]) R(c, s * 52 - 6, 38, 12, 32, '#6b4a2a', { dw: 4, dh: 10, ang: 1.5 });
  const prof = [[-30, 64], [-44, 96], [-52, 150], [-66, 196], [-92, 222], [-96, 236], [96, 236], [92, 222], [66, 196], [52, 150], [44, 96], [30, 64]];
  wash(c, prof, '#b58a44', { dabs: 30, dw: 12, dh: 30, vary: 0.14, ang: 1.3, edge: 0.5, grad: grad(c, -96, 0, 96, 0, [[0, '#5a3c18'], [0.3, '#a67a38'], [0.62, '#d9a850'], [0.8, '#f6d58a'], [1, '#8a5a22']]) });
  for (let i = 0; i < 10; i++) { Z(c, -70 + i * 14, 178 + (i % 4) * 12, 6, 26 + (i % 3) * 10, tone('#4f9f8a', 0, 0.2 + (i % 3) * 0.09)); }
  c.fillStyle = 'rgba(255,244,200,0.5)';
  c.beginPath(); c.ellipse(46, 150, 7, 58, -0.1, 0, TAU); c.fill();
  c.fillStyle = 'rgba(40,24,8,0.4)';
  c.beginPath(); c.ellipse(-56, 160, 12, 60, 0.12, 0, TAU); c.fill();
  const crack = [[42, 236], [35, 208], [45, 192], [38, 172], [44, 158]];
  c.lineJoin = 'round';
  for (const [w, col] of [[9, `rgba(255,170,70,${0.3 + 0.12 * Math.sin(t * 4)})`], [3, '#fff0b8']]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); crack.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b))); c.stroke(); }
  if (clapper) {
    S(c, 0, 120, 0, 242, '#5d4424', 5);
    dot(c, 0, 246, 11, '#8f6d3a');
  }
  c.restore();
}
export function drawChestLid(c, open) {
  const x = FOUNDRY.chest[0] - 85, y = FOUNDRY.chest[1] - 18;
  if (open) {
    wash(c, [[x + 6, y], [x + 16, y - 70], [x + 156, y - 70], [x + 166, y]], '#4a3424', { dabs: 10, dw: 40, dh: 6, vary: 0.2 });
    for (const dx of [26, 86, 146]) S(c, x + dx, y - 70, x + dx - 6, y, '#26262e', 8);
    F(c, [[x + 4, y], [x + 166, y], [x + 160, y + 8], [x + 10, y + 8]], '#c9b48a');
  } else {
    wash(c, [[x - 4, y], [x + 8, y - 24], [x + 162, y - 24], [x + 174, y]], '#6b4c33', { dabs: 10, dw: 40, dh: 6, vary: 0.2 });
    for (const dx of [16, 76, 136]) { Z(c, x + dx, y - 24, 10, 24, '#26262e'); }
    S(c, x + 174, y - 22, x + 174, y, 'rgba(255,170,80,0.6)', 3);
  }
}
export function drawFlask(c) {
  const [x, y] = FOUNDRY.flask;
  wash(c, [[x - 5, y - 18], [x + 5, y - 18], [x + 5, y - 8], [x + 13, y + 6], [x + 9, y + 18], [x - 9, y + 18], [x - 13, y + 6], [x - 5, y - 8]], '#e8b24a', { dw: 5, dh: 8, vary: 0.15, edge: 0.6 });
  Z(c, x - 4, y - 23, 8, 6, '#5a3b26');
  Z(c, x - 7, y, 2.5, 12, 'rgba(255,255,255,0.6)');
}
export function drawRackFork(c) {
  const x = 447, y = 204;
  c.strokeStyle = '#e0b060';
  c.lineWidth = 4;
  c.lineCap = 'round';
  c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 34); c.moveTo(x - 8, y + 34); c.lineTo(x + 8, y + 34); c.moveTo(x - 8, y + 34); c.lineTo(x - 8, y + 84); c.moveTo(x + 8, y + 34); c.lineTo(x + 8, y + 84); c.stroke();
}
export function drawMirror(c, i, facing, lit) {
  const [x, y] = CISTERN.mirrors[i], w = facing % 2 ? 8 : 21;
  for (const s of [-1, 1]) { S(c, x + s * 36, y, x + s * 20, y + 26, '#6b4a22', 7); S(c, x + s * 36, y, x + s * 20, y + 26, '#d0a04e', 2.5); }
  O(c, x, y, 35, '#6b4a22', 6);
  O(c, x, y, 36, '#d0a04e', 2);
  wash(c, [[x, y - 46], [x + w, y - 24], [x + w, y + 24], [x, y + 46], [x - w, y + 24], [x - w, y - 24]], '#bff2ec', { dw: 7, dh: 14 + i, vary: 0.1, edge: 0.5, ang: 1.5 });
  c.fillStyle = 'rgba(255,255,255,0.65)';
  c.beginPath(); c.moveTo(x - w * 0.6, y - 22); c.lineTo(x - w * 0.15, y - 36); c.lineTo(x - w * 0.15, y + 18); c.lineTo(x - w * 0.6, y + 8); c.fill();
  if (lit) glow(c, x, y, 70, '#b8fff2', 0.6);
  const [dx, dy] = [[0, -1], [1, 0], [0, 1], [-1, 0]][facing];
  F(c, [[x + dx * 13, y + 52 + dy * 9], [x + dx * 2 - dy * 7, y + 52 + dy * 2], [x + dx * 2 + dy * 7, y + 52 + dy * 2]], '#f0d48a');
}
export function drawVault(c, open, t, hasPrism) {
  const [x, y] = CISTERN.vault;
  if (open > 0.02) {
    c.save();
    c.beginPath(); c.arc(x, y, 56, 0, TAU); c.clip();
    Z(c, x - 60, y - 60, 120, 120, '#0a1420');
    Z(c, x - 16, y + 22, 32, 40, '#3d4a5c');
    Z(c, x - 22, y + 16, 44, 8, '#566a7c');
    if (hasPrism) {
      glow(c, x, y - 4, 80, '#ffb040', 0.75);
      wash(c, [[x, y - 34], [x + 13, y - 16], [x + 10, y + 10], [x, y + 18], [x - 10, y + 10], [x - 13, y - 16]], '#ffb648', { dw: 5, dh: 10, vary: 0.15, edge: 0.5, ang: 1.5 });
      c.fillStyle = 'rgba(255,250,220,0.8)';
      c.beginPath(); c.moveTo(x - 8, y - 16); c.lineTo(x - 2, y - 28); c.lineTo(x - 2, y + 6); c.lineTo(x - 8, y + 2); c.fill();
    }
    c.restore();
    c.strokeStyle = '#8f6d3a';
    c.lineWidth = 7;
    c.beginPath(); c.arc(x, y, 56, 0, TAU * (1 - open) + 0.001, TAU); c.stroke();
  }
  dot(c, x, y, 15, open > 0.5 ? 'rgba(255,240,190,0.25)' : '#9fe8e0');
  dot(c, x - 5, y - 5, 4, 'rgba(255,255,255,0.7)');
  if (open <= 0.02) glow(c, x, y, 40 + Math.sin(t * 2) * 6, '#9fe8e0', 0.35);
}
export function drawShutter(c, side, open) {
  const x0 = side < 0 ? 196 : 794, w = 290 * (1 - open * 0.88), xs = side < 0 ? x0 : x0 + 290 - w;
  R(c, xs, 100, w, 346, '#4a382c', { dabs: 18, dw: 8, dh: 60, ang: 1.5, vary: 0.2 });
  for (let x = xs + 24; x < xs + w; x += 24) S(c, x, 100, x, 446, 'rgba(20,14,10,0.6)', 2);
  c.fillStyle = '#26262e';
  for (const y of [130, 270, 410]) c.fillRect(xs, y, w, 9);
  Z(c, xs, 100, w * 0.3, 346, 'rgba(255,200,130,0.12)');
}
export function drawGreatWheel(c, ang, anchor, prism, t, running, lit = false) {
  const [x, y, r] = BELFRY.wheel, [cx, cy] = BELFRY.cradle;
  gear(c, x - 132, y - 62, 44, 20, -ang * 2.1, '#b58a44');
  gear(c, x + 132, y - 62, 50, 22, -ang * 1.9 + 0.2, '#c9994a');
  gear(c, x, y, r, 44, ang, '#c9994a');
  const sw = running ? Math.sin(t * 2.6) * 0.24 : 0.1;
  c.lineCap = 'round';
  S(c, cx, BELFRY.anchor[1], cx + Math.sin(sw) * 150, BELFRY.anchor[1] + Math.cos(sw) * 150, '#8f6d3a', 5);
  dot(c, cx + Math.sin(sw) * 150, BELFRY.anchor[1] + Math.cos(sw) * 150, 17, grad(c, cx - 16, 0, cx + 16, 0, [[0, '#8c591a'], [0.5, '#fbe39e'], [1, '#a86c1e']]));
  c.strokeStyle = '#1a130b';
  c.lineWidth = 2;
  c.stroke();
  if (anchor) {
    c.save();
    c.translate(BELFRY.anchor[0], BELFRY.anchor[1]);
    c.rotate(running ? Math.sin(t * 5) * 0.16 : 0.3);
    for (const [w, col] of [[10, '#8f6d3a'], [3, '#e0b868']]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(-74, 44); c.quadraticCurveTo(-60, -6, 0, 0); c.quadraticCurveTo(60, -6, 74, 44); c.stroke(); }
    dot(c, 0, 0, 9, '#d0a04e');
    c.restore();
  }
  c.strokeStyle = '#b58a44';
  c.lineWidth = 5;
  c.beginPath(); c.moveTo(cx - 20, cy + 30); c.lineTo(cx - 26, cy - 4); c.moveTo(cx + 20, cy + 30); c.lineTo(cx + 26, cy - 4); c.moveTo(cx - 24, cy + 30); c.lineTo(cx + 24, cy + 30); c.stroke();
  if (prism) {
    glow(c, cx, cy, lit ? 120 : 50, '#ffb040', 0.7);
    wash(c, [[cx, cy - 36], [cx + 14, cy - 16], [cx + 11, cy + 12], [cx, cy + 20], [cx - 11, cy + 12], [cx - 14, cy - 16]], '#ffb648', { dw: 5, dh: 10, vary: 0.15, edge: 0.5, ang: 1.5 });
    c.fillStyle = 'rgba(255,250,220,0.8)';
    c.beginPath(); c.moveTo(cx - 9, cy - 16); c.lineTo(cx - 2, cy - 29); c.lineTo(cx - 2, cy + 7); c.lineTo(cx - 9, cy + 2); c.fill();
  }
  if (prism && lit) {
    // the seated prism throws the lantern's light out through the turning wheels and the window bays
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + t * 0.12 + Math.sin(i * 2.1) * 0.22, len = 400 + 170 * Math.sin(i * 1.7 + t * 0.5), wd = 0.075 + 0.035 * Math.sin(i * 3.3);
      c.fillStyle = grad(c, cx, cy, cx + Math.cos(a) * len, cy + Math.sin(a) * len, [[0, 'rgba(255,216,140,0.36)'], [0.45, 'rgba(255,190,110,0.13)'], [1, 'rgba(255,180,100,0)']]);
      c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a - wd) * len, cy + Math.sin(a - wd) * len); c.lineTo(cx + Math.cos(a + wd) * len, cy + Math.sin(a + wd) * len); c.closePath(); c.fill();
    }
    c.restore();
  }
}
export function drawGreatLens(c, t, on) {
  const [x, y] = BELFRY.lantern;
  const g = c.createRadialGradient(x, y, 3, x, y, 46);
  g.addColorStop(0, '#fffbe6');
  g.addColorStop(0.35, '#ffe6a0');
  g.addColorStop(0.7, '#f0b24a');
  g.addColorStop(1, '#a86c1e');
  dot(c, x, y, 46, g);
  c.strokeStyle = 'rgba(110,70,20,0.7)';
  for (const k of [10, 20, 30, 40]) { c.lineWidth = k === 20 ? 3 : 1.6; c.beginPath(); c.arc(x, y, k, 0, TAU); c.stroke(); }
  c.fillStyle = 'rgba(255,255,255,0.75)';
  c.beginPath(); c.ellipse(x - 14, y - 16, 9, 5, -0.6, 0, TAU); c.fill();
  if (on) {
    c.save();
    c.globalCompositeOperation = 'screen';
    c.fillStyle = grad(c, x, 0, 900, 0, [[0, 'rgba(255,214,140,0.5)'], [1, 'rgba(255,214,140,0)']]);
    c.beginPath(); c.moveTo(x + 30, y - 20); c.lineTo(900, BELFRY.cradle[1] - 60); c.lineTo(900, BELFRY.cradle[1] + 60); c.lineTo(x + 30, y + 20); c.fill();
    c.restore();
  }
}
export function drawCrank(c, ang, handle) {
  const [x, y] = BELFRY.crank;
  c.save();
  c.translate(x, y);
  dot(c, 0, 0, 9, '#d0a04e');
  c.rotate(ang);
  if (handle) {
    c.lineCap = 'round';
    S(c, 0, 0, 34, 0, '#b58a44', 7);
    S(c, 34, 0, 34, 26, '#b58a44', 7);
    S(c, 0, 0, 34, 0, '#f0d48a', 2.5);
  }
  c.restore();
  if (!handle) { Z(c, x - 4, y - 4, 8, 8, '#1a1410'); }
}

// ---- room dispatch
const PAINTERS = { quay: paintQuay, foundry: paintFoundry, cistern: paintCistern, belfry: paintBelfry };
const cache = new Map();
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
