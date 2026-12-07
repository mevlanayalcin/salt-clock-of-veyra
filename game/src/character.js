// character.js — Maren and Warden Orlov: shaded rigs, path walking, gestures, crouch and scarf physics.
import { TAU, tracePath } from './painter.js';
import { drawItemIcon } from './inventory.js';

const SPEED = 250;
const lin = (c, x0, y0, x1, y1, stops) => {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  stops.forEach(([o, col]) => g.addColorStop(o, col));
  return g;
};
const fill = (c, pts, style, smooth) => { c.fillStyle = style; tracePath(c, pts, smooth); c.fill(); };
const line = (c, x1, y1, x2, y2, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); };
const limb = (c, x0, y0, cx, cy, x1, y1, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(cx, cy, x1, y1); c.stroke(); };

export function createActor(kind, x, y) {
  return {
    kind, x, y, face: 1, tx: x, ty: y, moving: false, hurry: false, phase: 0, pose: 'idle', poseT: 0, aim: 0, crouch: 0, inHand: null,
    t: 0, scale: 1, step: false, onArrive: null,
    scarf: Array.from({ length: 9 }, (_, i) => ({ x: x - i * 9, y: y - 150 + i * 2, px: x - i * 9, py: y - 150 + i * 2 })),
  };
}
function insidePoly(pts, x, y) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function clampToWalk(pts, x, y) {
  if (insidePoly(pts, x, y)) return [x, y];
  let best = [pts[0][0], pts[0][1]], bd = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
    const dx = x2 - x1, dy = y2 - y1, k = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)));
    const px = x1 + dx * k, py = y1 + dy * k, d = (px - x) ** 2 + (py - y) ** 2;
    if (d < bd) { bd = d; best = [px, py]; }
  }
  return best;
}
function depthScale(room, y) {
  return 0.74 + 0.26 * Math.max(0, Math.min(1, (y - room.yTop) / (room.yBot - room.yTop)));
}
export function walkTo(a, x, y, hurry, room) {
  [a.tx, a.ty] = clampToWalk(room.walk, x, y);
  a.moving = Math.hypot(a.tx - a.x, a.ty - a.y) > 1;
  a.hurry = !!hurry;
  a.pose = 'idle';
  if (!a.moving) { const cb = a.onArrive; a.onArrive = null; if (cb) cb(); }
}

function updateScarf(a, dt, wind) {
  const s = a.scarf, bob = a.moving ? -Math.abs(Math.sin(a.phase)) * 5 : Math.sin(a.t * 2.2) * 1.2;
  s[0].x = a.x - a.face * 6 * a.scale;
  s[0].y = a.y - (151 - bob - a.crouch * 64) * a.scale;
  for (let i = 1; i < s.length; i++) {
    const p = s[i], vx = (p.x - p.px) * 0.94, vy = (p.y - p.py) * 0.94;
    p.px = p.x;
    p.py = p.y;
    const gust = wind * (1 + 0.5 * Math.sin(a.t * 2.3 + i * 0.7) + 0.3 * Math.sin(a.t * 5.1 + i));
    p.x += vx - gust * 900 * dt * dt;
    p.y += vy + (420 + 380 * Math.sin(a.t * 3.3 + i * 0.9)) * dt * dt;
  }
  for (let k = 0; k < 3; k++) {
    for (let i = 1; i < s.length; i++) {
      const p = s[i], q = s[i - 1], dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy) || 1, f = (d - 9 * a.scale) / d;
      p.x -= dx * f;
      p.y -= dy * f;
    }
  }
}
export function updateActor(a, dt, room) {
  a.t += dt;
  a.scale = depthScale(room, a.y);
  if (a.poseT > 0) a.poseT = Math.max(0, a.poseT - dt);
  a.crouch += ((a.pose === 'crouch' ? 1 : 0) - a.crouch) * Math.min(1, dt * 9);
  if (a.moving) {
    const dx = a.tx - a.x, dy = a.ty - a.y, d = Math.hypot(dx, dy), sp = (a.hurry ? 2.3 : 1) * SPEED * (0.75 + 0.3 * a.scale) * dt;
    if (Math.abs(dx) > 2) a.face = dx > 0 ? 1 : -1;
    const before = Math.floor(a.phase / Math.PI);
    a.phase += dt * (a.hurry ? 17 : 11);
    if (Math.floor(a.phase / Math.PI) !== before) a.step = true;
    if (d <= sp) {
      a.x = a.tx;
      a.y = a.ty;
      a.moving = false;
      const cb = a.onArrive;
      a.onArrive = null;
      if (cb) cb();
    } else {
      a.x += (dx / d) * sp;
      a.y += (dy / d) * sp;
    }
  }
  updateScarf(a, dt, room.wind ?? 1);
}

function drawScarf(c, a) {
  const s = a.scarf;
  for (const [n, col, wd, off] of [[6, '#8a3029', 0.8, 5], [9, '#b8443a', 1, 0]]) {
    const edge = [];
    for (let i = 0; i < n; i++) {
      const p = s[i], q = s[Math.min(n - 1, i + 1)], w = (9 - i * 0.55) * wd * a.scale;
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1;
      edge.push([(-dy / d) * w, (dx / d) * w]);
    }
    fill(c, [...edge.map(([nx, ny], i) => [s[i].x + nx + off, s[i].y + ny + off]), ...edge.map(([nx, ny], i) => [s[i].x - nx + off, s[i].y - ny + off]).reverse()], col);
  }
}
function arm(c, sx, sy, th, len, sleeve, skin, held, t) {
  const ex = sx + len * Math.sin(th * 0.7 + 0.1), ey = sy + len * Math.cos(th * 0.7 + 0.1), hx = ex + len * Math.sin(th * 1.25), hy = ey + len * Math.cos(th * 1.25);
  limb(c, sx, sy, ex, ey, ex, ey, sleeve, 13);
  limb(c, ex, ey, hx, hy, hx, hy, sleeve, 10);
  limb(c, hx - 5 * Math.sin(th * 1.25), hy - 5 * Math.cos(th * 1.25), hx - 3 * Math.sin(th * 1.25), hy - 3 * Math.cos(th * 1.25), hx, hy, 'rgba(255,236,190,0.5)', 10);
  c.fillStyle = skin;
  c.beginPath(); c.arc(hx, hy, 5.6, 0, TAU); c.fill();
  if (held) drawItemIcon(c, held, hx + 6 * Math.sin(th * 1.25), hy + 6 * Math.cos(th * 1.25), 0.46);
  return [hx, hy];
}

function drawMaren(c, a, lightX, held) {
  const s = a.scale, mv = a.moving, ph = a.phase, cr = a.crouch;
  const bob = (mv ? -Math.abs(Math.sin(ph)) * 5 : Math.sin(a.t * 2.2) * 1.2) / s, str = mv ? Math.sin(ph) : 0, rim = Math.sign(lightX - a.x) * a.face, hem = -str * 6;
  const coat = lin(c, -44, 0, 33, 0, rim > 0 ? [[0, '#6e4210'], [0.5, '#c8862a'], [1, '#f6c56a']] : [[0, '#f6c56a'], [0.45, '#c8862a'], [1, '#6e4210']]);
  drawScarf(c, a);
  c.save();
  c.translate(a.x, a.y);
  c.scale(a.face * s, s);
  c.fillStyle = 'rgba(4,8,22,0.46)';
  c.beginPath(); c.ellipse(-rim * 9, 4, 46, 9, 0, 0, TAU); c.fill();
  for (const k of [-1, 1]) {
    const fx = k * str * 20 + 4, lift = Math.max(0, k * Math.cos(ph)) * 7 * (mv ? 1 : 0), hip = -86 + cr * 62;
    limb(c, k * 4 + 2, hip, fx * 0.5 + 6 + cr * 20, (hip - 12) / 2 + cr * 8, fx, -13 - lift, k < 0 ? '#1a2230' : '#273244', 11);
    fill(c, [[fx - 9, -18 - lift], [fx + 7, -18 - lift], [fx + 19, -9 - lift], [fx + 18, -lift * 0.3], [fx - 9, -lift * 0.3]], k < 0 ? '#2a1c14' : '#4a3020');
    c.fillStyle = k < 0 ? '#3a281c' : '#6a4630';
    c.fillRect(fx - 9, -21 - lift, 16, 4);
    c.fillStyle = 'rgba(255,220,170,0.4)';
    c.fillRect(fx + 5, -9 - lift, 11, 2);
  }
  c.translate(0, bob + cr * 64);
  const hb = -18 - cr * 58, hm = -38 - cr * 40, hf = -56 - cr * 22;
  fill(c, [[6, -150], [24, -144], [27, -112], [24, -100], [33 + hem * 0.5, hf], [8, hm], [-44 + hem, hb], [-26, -98], [-24, -142], [-8, -152]], coat, true);
  fill(c, [[-8, -150], [-24, -142], [-26, -98], [-44 + hem, hb], [-24 + hem * 0.7, hb - 20], [-18, -100]], 'rgba(84,46,10,0.42)', true);
  fill(c, [[4, -150], [22, -142], [15, -114], [8, -128]], '#8f581a');
  fill(c, [[-6, -150], [6, -148], [8, -128], [0, -134]], '#a86c1e');
  line(c, 4, -150, 22, -142, 'rgba(255,232,176,0.65)', 1.5);
  c.fillStyle = '#a86c1e';
  c.beginPath(); c.ellipse(-15, -147, 14, 9, -0.3, 0, TAU); c.fill();
  limb(c, -26, -102, 0, -97, 25, -106, '#33241a', 6);
  c.fillStyle = '#e6b866';
  c.fillRect(12, -110, 9, 9);
  c.fillStyle = '#5a3a22';
  c.beginPath(); c.roundRect(-22, -100, 15, 17, 3); c.fill();
  c.fillStyle = '#ffd98a';
  c.fillRect(18, -92, 9, 13);
  c.strokeStyle = '#2a2018';
  c.lineWidth = 1.6;
  c.strokeRect(18, -92, 9, 13);
  c.fillStyle = '#d9a680';
  c.fillRect(0, -158, 8, 10);
  c.fillStyle = '#4a2a1c';
  c.beginPath(); c.ellipse(1, -174, 16, 15.5, 0, 0, TAU); c.fill();
  c.beginPath(); c.arc(-16, -182, 8.5, 0, TAU); c.fill();
  fill(c, [[7, -182], [19, -172], [18.5, -165], [7, -155], [-4, -160], [-6, -176]], lin(c, 0, 0, 20, 0, [[0, '#d9a680'], [1, '#f6d0a8']]), true);
  fill(c, [[15, -174], [22, -166], [15, -163]], '#eec09a');
  c.fillStyle = '#2a1a14';
  c.beginPath(); c.ellipse(12.5, -171.5, 1.9, 2.6, 0, 0, TAU); c.fill();
  line(c, 8, -177, 16.5, -176, '#4a2a1c', 1.6);
  line(c, 12.5, -159.5, 17, -160.5, '#a85a4a', 1.5);
  c.fillStyle = 'rgba(226,120,100,0.32)';
  c.beginPath(); c.arc(10, -164, 3, 0, TAU); c.fill();
  line(c, -13, -180, 13, -185, '#e6b866', 2);
  c.strokeStyle = '#e6b866';
  c.lineWidth = 1.6;
  c.beginPath(); c.arc(15, -185, 4, 0, TAU); c.stroke();
  c.fillStyle = '#b8443a';
  c.beginPath(); c.ellipse(1, -151, 13, 7, 0.1, 0, TAU); c.fill();
  c.fillStyle = 'rgba(255,190,170,0.4)';
  c.beginPath(); c.ellipse(4, -153, 8, 3, 0.1, 0, TAU); c.fill();
  const reach = a.poseT > 0 || a.pose === 'raise';
  arm(c, 9, -138, reach ? (a.pose === 'raise' ? 2.4 : a.aim) : 0.2 - str * 0.35, reach ? 31 : 26, lin(c, -6, 0, 16, 0, [[0, '#8a5418'], [1, '#dba040']]), '#eec09a', held, a.t);
  if (rim) {
    c.globalCompositeOperation = 'lighter';
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(255,200,120,0.62)';
    c.lineWidth = 3;
    c.beginPath();
    if (rim > 0) { c.moveTo(23, -142); c.lineTo(27, -112); c.lineTo(33 + hem * 0.5, hf); } else { c.moveTo(-24, -140); c.quadraticCurveTo(-30, -90, -44 + hem, hb); }
    c.stroke();
  }
  c.restore();
}

function drawOrlov(c, a, lightX) {
  const s = a.scale, rim = Math.sign(lightX - a.x) * a.face, talk = a.pose === 'talk';
  const coat = lin(c, -42, 0, 40, 0, rim > 0 ? [[0, '#0a101c'], [0.55, '#1c283c'], [1, '#4c5e80']] : [[0, '#4c5e80'], [0.45, '#1c283c'], [1, '#0a101c']]);
  c.save();
  c.translate(a.x, a.y);
  c.scale(a.face * s, s);
  c.fillStyle = 'rgba(4,8,22,0.46)';
  c.beginPath(); c.ellipse(-rim * 10, 4, 56, 10, 0, 0, TAU); c.fill();
  line(c, -38, 0, -36, -236, '#3d2c22', 5);
  c.strokeStyle = '#9aa0ac';
  c.lineWidth = 3;
  c.beginPath(); c.arc(-36, -244, 8, 0.4, 5.2); c.stroke();
  c.fillStyle = '#141a26';
  c.beginPath(); c.roundRect(-30, -20, 28, 20, 5); c.roundRect(4, -20, 32, 20, 5); c.fill();
  c.fillStyle = 'rgba(160,180,210,0.3)';
  c.fillRect(-28, -18, 24, 2);
  c.fillRect(6, -18, 28, 2);
  c.translate(0, Math.sin(a.t * 1.6) * 1.5);
  fill(c, [[0, -180], [30, -174], [34, -150], [40, -16], [-42, -16], [-36, -150], [-30, -174]], coat, true);
  line(c, 22, -150, 27, -20, 'rgba(8,12,22,0.5)', 2);
  for (const y of [-104, -80, -56, -34]) { c.fillStyle = '#d0a04e'; c.beginPath(); c.arc(28, y, 3, 0, TAU); c.fill(); }
  fill(c, [[0, -182], [33, -176], [38, -150], [39, -120], [18, -110], [0, -122], [-18, -110], [-40, -120], [-39, -150], [-33, -176]], lin(c, -40, 0, 39, 0, rim > 0 ? [[0, '#141c2c'], [0.55, '#2c3c56'], [1, '#66789c']] : [[0, '#66789c'], [0.45, '#2c3c56'], [1, '#141c2c']]), true);
  line(c, -40, -120, -18, -110, 'rgba(255,220,170,0.28)', 1.5);
  line(c, 0, -122, 18, -110, 'rgba(255,220,170,0.28)', 1.5);
  line(c, 18, -110, 39, -120, 'rgba(255,220,170,0.28)', 1.5);
  c.fillStyle = '#161c28';
  c.fillRect(-39, -112, 78, 7);
  c.fillStyle = '#d0a04e';
  c.fillRect(16, -116, 10, 14);
  fill(c, [[5, -207], [18, -205], [19, -188], [7, -180], [-7, -188], [-8, -204]], lin(c, -8, 0, 19, 0, [[0, '#b98460'], [1, '#f0c49a']]), true);
  fill(c, [[15, -199], [25, -191], [16, -186]], '#e6b690');
  fill(c, [[-10, -193], [2, -185], [20, -187], [25, -170], [15, -150], [3, -136], [-7, -150], [-15, -168]], '#a9a294', true);
  fill(c, [[-6, -190], [4, -184], [19, -186], [22, -170], [13, -153], [3, -142], [-5, -154], [-11, -170]], '#d6cfc0', true);
  fill(c, [[8, -186], [20, -186], [23, -170], [14, -152], [5, -144], [8, -166]], 'rgba(255,248,226,0.75)', true);
  c.fillStyle = '#2a1a14';
  c.beginPath(); c.ellipse(12, -197, 1.9, 2.3, 0, 0, TAU); c.fill();
  line(c, 6, -203, 18, -201.5, '#ddd6c6', 3.2);
  fill(c, [[6, -187], [20, -189], [27, -183], [18, -181], [8, -182]], '#f4ecd8', true);
  fill(c, [[-15, -204], [-15, -224], [4, -230], [21, -224], [21, -204]], '#1b2434', true);
  c.fillStyle = '#2e3a52';
  c.fillRect(-15, -211, 36, 6);
  fill(c, [[4, -206], [38, -204], [33, -197], [8, -199]], '#0f1520', true);
  c.fillStyle = '#e6b866';
  c.beginPath(); c.arc(10, -218, 4.5, 0, TAU); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.7)';
  c.fillRect(8, -220, 2, 2);
  arm(c, 17, -160, talk ? 1.25 + Math.sin(a.t * 5) * 0.25 : 0.15, 28, lin(c, 6, 0, 30, 0, [[0, '#1c2638'], [1, '#4a5f84']]), '#e2b08a', null, a.t);
  c.fillStyle = '#e2b08a';
  c.beginPath(); c.arc(-36, -118, 6.5, 0, TAU); c.fill();
  if (rim) {
    c.globalCompositeOperation = 'lighter';
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(255,180,96,0.75)';
    c.lineWidth = 4;
    c.beginPath();
    if (rim > 0) { c.moveTo(34, -150); c.lineTo(40, -18); c.moveTo(22, -204); c.lineTo(38, -203); c.moveTo(19, -186); c.quadraticCurveTo(25, -170, 15, -150); } else { c.moveTo(-36, -150); c.lineTo(-42, -18); c.moveTo(-15, -204); c.lineTo(-8, -204); c.moveTo(-10, -193); c.quadraticCurveTo(-15, -168, -7, -150); }
    c.stroke();
  }
  c.restore();
}

export function drawActor(c, a, t, lightX) {
  if (a.kind === 'orlov') drawOrlov(c, a, lightX); else drawMaren(c, a, lightX, a.inHand);
}
