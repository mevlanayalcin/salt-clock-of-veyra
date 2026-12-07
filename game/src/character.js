// character.js — Maren and Warden Orlov: silhouette rigs, path walking, gestures and scarf physics.
import { TAU } from './painter.js';

const SPEED = 250;

/** A walking, gesturing figure. `scale` is set from the depth of the floor it stands on. */
export function createActor(kind, x, y) {
  return {
    kind, x, y, face: 1, tx: x, ty: y, moving: false, hurry: false, phase: 0, pose: 'idle', poseT: 0, aim: 0,
    t: 0, scale: 1, step: false, onArrive: null, handX: x, handY: y,
    scarf: Array.from({ length: 9 }, (_, i) => ({ x: x - i * 9, y: y - 150 + i * 2, px: x - i * 9, py: y - 150 + i * 2 })),
  };
}

export function insidePoly(pts, x, y) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** The nearest point of a convex walk polygon to (x, y). */
export function clampToWalk(pts, x, y) {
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
/** Perspective scale of a figure standing at depth y in a room whose floor runs yTop..yBot. */
export function depthScale(room, y) {
  return 0.74 + 0.26 * Math.max(0, Math.min(1, (y - room.yTop) / (room.yBot - room.yTop)));
}
export function walkTo(a, x, y, hurry, room) {
  [a.tx, a.ty] = clampToWalk(room.walk, x, y);
  a.moving = Math.hypot(a.tx - a.x, a.ty - a.y) > 1;
  a.hurry = !!hurry;
  if (!a.moving) { const cb = a.onArrive; a.onArrive = null; if (cb) cb(); }
}

function updateScarf(a, dt, wind) {
  const s = a.scarf, bob = a.moving ? -Math.abs(Math.sin(a.phase)) * 5 : Math.sin(a.t * 2.2) * 1.2;
  s[0].x = a.x - a.face * 6 * a.scale;
  s[0].y = a.y - (151 - bob) * a.scale;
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
/** Advance one figure by dt: walking, pose timers, scarf. Sets `a.step` on each footfall. */
export function updateActor(a, dt, room) {
  a.t += dt;
  a.scale = depthScale(room, a.y);
  if (a.poseT > 0) a.poseT = Math.max(0, a.poseT - dt);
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
    c.fillStyle = col;
    c.beginPath();
    edge.forEach(([nx, ny], i) => (i ? c.lineTo(s[i].x + nx + off, s[i].y + ny + off) : c.moveTo(s[i].x + nx + off, s[i].y + ny + off)));
    for (let i = n - 1; i >= 0; i--) c.lineTo(s[i].x - edge[i][0] + off, s[i].y - edge[i][1] + off);
    c.closePath();
    c.fill();
  }
}

/** Maren: ochre waxed-canvas cloak cut long at the back, lantern-belt, madder scarf, auburn bun. */
export function drawMaren(c, a, lightX) {
  const s = a.scale, mv = a.moving, ph = a.phase;
  const bob = (mv ? -Math.abs(Math.sin(ph)) * 5 : Math.sin(a.t * 2.2) * 1.2) / s, str = mv ? Math.sin(ph) : 0;
  const rim = Math.sign(lightX - a.x) * a.face, hem = -str * 6;
  drawScarf(c, a);
  c.save();
  c.translate(a.x, a.y);
  c.scale(a.face * s, s);
  c.fillStyle = 'rgba(4,8,22,0.4)';
  c.beginPath(); c.ellipse(0, 3, 42, 9, 0, 0, TAU); c.fill();
  for (const k of [-1, 1]) {
    const fx = k * str * 20 + 3, lift = Math.max(0, k * Math.cos(ph)) * 7 * (mv ? 1 : 0);
    c.strokeStyle = k < 0 ? '#1c2130' : '#2a3146';
    c.lineWidth = 11;
    c.lineCap = 'round';
    c.beginPath(); c.moveTo(k * 4 + 2, -86); c.quadraticCurveTo(fx * 0.5 + 5, -46, fx, -12 - lift); c.stroke();
    c.fillStyle = k < 0 ? '#2a1c14' : '#40291c';
    c.beginPath(); c.moveTo(fx - 8, -15 - lift); c.lineTo(fx + 7, -15 - lift); c.quadraticCurveTo(fx + 19, -9 - lift, fx + 18, -lift * 0.3); c.lineTo(fx - 8, -lift * 0.3); c.closePath(); c.fill();
  }
  c.translate(0, bob);
  c.fillStyle = '#c8862a';
  c.beginPath();
  c.moveTo(6, -150); c.quadraticCurveTo(25, -146, 26, -112); c.lineTo(32 + hem * 0.5, -58);
  c.quadraticCurveTo(10, -40, -42 + hem, -20); c.quadraticCurveTo(-38, -82, -24, -142); c.quadraticCurveTo(-14, -155, 6, -150);
  c.fill();
  c.fillStyle = 'rgba(104,58,14,0.55)';
  c.beginPath(); c.moveTo(-6, -150); c.lineTo(-24, -142); c.quadraticCurveTo(-38, -82, -42 + hem, -20); c.lineTo(-22 + hem * 0.7, -40); c.quadraticCurveTo(-18, -100, -6, -150); c.fill();
  c.strokeStyle = 'rgba(96,54,14,0.5)';
  c.lineWidth = 2;
  c.beginPath(); c.moveTo(4, -138); c.quadraticCurveTo(0, -90, -8 + hem * 0.5, -42); c.moveTo(14, -136); c.quadraticCurveTo(18, -96, 16 + hem * 0.4, -52); c.stroke();
  c.fillStyle = '#a86c1e';
  c.beginPath(); c.ellipse(-15, -147, 14, 9, -0.3, 0, TAU); c.fill();
  c.strokeStyle = '#33241a';
  c.lineWidth = 6;
  c.beginPath(); c.moveTo(-25, -104); c.quadraticCurveTo(0, -99, 27, -106); c.stroke();
  c.fillStyle = '#d0a04e';
  c.fillRect(14, -108, 7, 8);
  c.fillStyle = '#ffd98a';
  c.fillRect(-10, -92, 9, 13);
  c.strokeStyle = '#2a2018';
  c.lineWidth = 1.6;
  c.strokeRect(-10, -92, 9, 13);
  c.beginPath(); c.moveTo(-5.5, -92); c.lineTo(-5.5, -99); c.stroke();
  c.fillStyle = '#dcae86';
  c.fillRect(0, -156, 8, 8);
  c.fillStyle = '#4a2a1c';
  c.beginPath(); c.ellipse(2, -174, 15.5, 15, 0, 0, TAU); c.fill();
  c.beginPath(); c.arc(-15, -181, 8, 0, TAU); c.fill();
  c.fillStyle = '#e9bd94';
  c.beginPath(); c.ellipse(7, -168, 11.5, 13.5, 0, 0, TAU); c.fill();
  c.beginPath(); c.moveTo(16, -173); c.lineTo(22, -166); c.lineTo(16, -163); c.fill();
  c.fillStyle = '#2a1a14';
  c.beginPath(); c.ellipse(13, -171, 1.8, 2.5, 0, 0, TAU); c.fill();
  c.strokeStyle = '#4a2a1c';
  c.lineWidth = 1.5;
  c.beginPath(); c.moveTo(9, -176); c.lineTo(17, -175); c.stroke();
  c.strokeStyle = '#a85a4a';
  c.beginPath(); c.moveTo(13, -159); c.lineTo(17, -160); c.stroke();
  c.fillStyle = '#b8443a';
  c.beginPath(); c.ellipse(1, -151, 13, 7, 0.1, 0, TAU); c.fill();
  const th = a.poseT > 0 ? a.aim : 0.2 - str * 0.35;
  const sx = 9, sy = -138, ex = sx + 26 * Math.sin(th * 0.7 + 0.1), ey = sy + 26 * Math.cos(th * 0.7 + 0.1);
  const hx = ex + 26 * Math.sin(th * 1.25), hy = ey + 26 * Math.cos(th * 1.25);
  c.strokeStyle = '#b0731f';
  c.lineWidth = 12;
  c.beginPath(); c.moveTo(sx, sy); c.lineTo(ex, ey); c.stroke();
  c.lineWidth = 10;
  c.beginPath(); c.moveTo(ex, ey); c.lineTo(hx, hy); c.stroke();
  c.fillStyle = '#e9bd94';
  c.beginPath(); c.arc(hx, hy, 5.5, 0, TAU); c.fill();
  if (rim) {
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = 'rgba(255,196,110,0.55)';
    c.lineWidth = 3;
    c.beginPath();
    if (rim > 0) { c.moveTo(24, -140); c.lineTo(26, -112); c.lineTo(32 + hem * 0.5, -60); } else { c.moveTo(-24, -140); c.quadraticCurveTo(-38, -82, -42 + hem, -22); }
    c.stroke();
  }
  c.restore();
  a.handX = a.x + a.face * s * hx;
  a.handY = a.y + s * (hy + bob);
}

/** Warden Orlov: tall, broad, navy watch-coat and shoulder cape, wide hat, grey beard, boat-hook staff. */
export function drawOrlov(c, a, lightX) {
  const s = a.scale, rim = Math.sign(lightX - a.x) * a.face, talk = a.pose === 'talk' ? 1 : 0;
  c.save();
  c.translate(a.x, a.y);
  c.scale(a.face * s, s);
  c.fillStyle = 'rgba(4,8,22,0.4)';
  c.beginPath(); c.ellipse(0, 3, 50, 10, 0, 0, TAU); c.fill();
  c.strokeStyle = '#3d2c22';
  c.lineWidth = 5;
  c.lineCap = 'round';
  c.beginPath(); c.moveTo(-36, 0); c.lineTo(-34, -232); c.stroke();
  c.strokeStyle = '#8a8f9a';
  c.lineWidth = 3;
  c.beginPath(); c.arc(-34, -240, 8, 0.4, 5.2); c.stroke();
  c.fillStyle = '#141a26';
  c.beginPath(); c.roundRect(-26, -18, 26, 18, 5); c.roundRect(4, -18, 28, 18, 5); c.fill();
  c.translate(0, Math.sin(a.t * 1.6) * 1.5);
  c.fillStyle = '#27364d';
  c.beginPath(); c.moveTo(0, -178); c.quadraticCurveTo(30, -174, 33, -150); c.lineTo(38, -16); c.lineTo(-40, -16); c.lineTo(-35, -150); c.quadraticCurveTo(-30, -174, 0, -178); c.fill();
  c.fillStyle = 'rgba(12,18,32,0.5)';
  c.beginPath(); c.moveTo(-4, -176); c.lineTo(-35, -150); c.lineTo(-40, -16); c.lineTo(-14, -16); c.quadraticCurveTo(-12, -90, -4, -176); c.fill();
  c.fillStyle = '#3c4f6b';
  c.beginPath(); c.moveTo(0, -180); c.quadraticCurveTo(32, -176, 36, -150); c.lineTo(37, -122); c.quadraticCurveTo(18, -112, 0, -124); c.quadraticCurveTo(-18, -112, -38, -122); c.lineTo(-37, -150); c.quadraticCurveTo(-32, -176, 0, -180); c.fill();
  c.fillStyle = '#d0a04e';
  for (const y of [-104, -80, -56, -34]) { c.beginPath(); c.arc(24, y, 3, 0, TAU); c.fill(); }
  c.fillStyle = '#161c28';
  c.fillRect(-38, -112, 75, 6);
  c.fillStyle = '#d0a04e';
  c.fillRect(16, -115, 9, 12);
  c.fillStyle = '#d9a882';
  c.beginPath(); c.ellipse(5, -192, 13, 14, 0, 0, TAU); c.fill();
  c.beginPath(); c.moveTo(15, -197); c.quadraticCurveTo(24, -190, 16, -186); c.fill();
  c.fillStyle = '#ddd6c6';
  c.beginPath(); c.moveTo(-9, -192); c.quadraticCurveTo(2, -184, 19, -186); c.quadraticCurveTo(24, -170, 14, -152); c.quadraticCurveTo(4, -136, -6, -150); c.quadraticCurveTo(-14, -168, -9, -192); c.fill();
  c.strokeStyle = '#b9b2a2';
  c.lineWidth = 1.5;
  c.beginPath(); c.moveTo(4, -180); c.quadraticCurveTo(8, -164, 4, -148); c.moveTo(12, -180); c.quadraticCurveTo(15, -166, 11, -154); c.stroke();
  c.fillStyle = '#2a1a14';
  c.beginPath(); c.ellipse(12, -196, 1.8, 2.2, 0, 0, TAU); c.fill();
  c.strokeStyle = '#ddd6c6';
  c.lineWidth = 3;
  c.beginPath(); c.moveTo(6, -201); c.lineTo(17, -200); c.stroke();
  c.fillStyle = '#1b2434';
  c.beginPath(); c.roundRect(-14, -226, 34, 24, 6); c.fill();
  c.beginPath(); c.ellipse(3, -204, 33, 7, 0, 0, TAU); c.fill();
  c.fillStyle = '#d0a04e';
  c.beginPath(); c.arc(9, -215, 4, 0, TAU); c.fill();
  const th = talk ? 1.25 + Math.sin(a.t * 5) * 0.25 : a.pose === 'point' ? 1.5 : 0.15;
  const sx = 17, sy = -160, ex = sx + 28 * Math.sin(th * 0.7 + 0.1), ey = sy + 28 * Math.cos(th * 0.7 + 0.1);
  const hx = ex + 28 * Math.sin(th * 1.2), hy = ey + 28 * Math.cos(th * 1.2);
  c.strokeStyle = '#31425c';
  c.lineWidth = 14;
  c.beginPath(); c.moveTo(sx, sy); c.lineTo(ex, ey); c.stroke();
  c.lineWidth = 12;
  c.beginPath(); c.moveTo(ex, ey); c.lineTo(hx, hy); c.stroke();
  c.fillStyle = '#d9a882';
  c.beginPath(); c.arc(hx, hy, 6.5, 0, TAU); c.fill();
  if (rim) {
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = 'rgba(255,176,90,0.85)';
    c.lineWidth = 4;
    c.beginPath();
    if (rim > 0) { c.moveTo(33, -150); c.lineTo(38, -18); c.moveTo(26, -204); c.lineTo(36, -204); c.moveTo(18, -188); c.quadraticCurveTo(24, -170, 14, -152); } else { c.moveTo(-35, -150); c.lineTo(-40, -18); c.moveTo(-30, -204); c.lineTo(-20, -204); c.moveTo(-9, -192); c.quadraticCurveTo(-14, -168, -6, -150); }
    c.stroke();
  }
  c.restore();
}

/** Draw either figure; `lightX` is the room's key light, which decides where the rim light falls. */
export function drawActor(c, a, t, lightX) {
  if (a.kind === 'orlov') drawOrlov(c, a, lightX); else drawMaren(c, a, lightX);
}
