// ui.js — everything drawn over the scene: the dialogue plate with its portraits, choices, the HUD strip
// (room crest, inventory, keycaps), hotspot glints, the verb cursor, and the title, help and ending cards.
import { W, H, FONT, TAU, glow, tracePath } from './painter.js';
import { drawItemIcon } from './inventory.js';
import { SPEAKER, FINALE } from './dialogue.js';
import { ROOMS } from './world.js';

export const SLOT_X = 371, SLOT_Y = 636, SLOT = 78, SLOT_STEP = 92;
const PLATE_X = 150, PLATE_W = 980, TEXT_X = 248, TEXT_W = 856, STRIP_Y = 630;
const CHAPTER = { quay: ['I', 'HARBOR QUAY'], foundry: ['II', 'BELL FOUNDRY'], cistern: ['III', 'SUNKEN CISTERN'], belfry: ['IV', 'CLOCK BELFRY'] };
export const HELP = [
  ['Click', 'walk, inspect, take, talk, go'], ['Right-click', 'look at anything'], ['Double-click', 'hurry'],
  ['Click an item', 'hold it, then click a hotspot to use it'], ['1 - 6', 'hold or put back an item'], ['Esc', 'put back / close'],
  ['Tab', 'step through hotspots, Enter uses'], ['H', 'show or hide all hotspots'],
  ['Space / Enter', 'next line; 1-9 or arrows pick a choice'], ['Arrows', 'walk'], ['M', 'sound on / off'], ['?', 'this help'],
];

export function slotAt(x, y) {
  if (y < SLOT_Y || y > SLOT_Y + SLOT) return -1;
  const i = Math.floor((x - SLOT_X) / SLOT_STEP);
  return i >= 0 && i < 6 && (x - SLOT_X) % SLOT_STEP <= SLOT ? i : -1;
}
export function choiceAt(g, x, y) {
  const n = g.choices?.length ?? 0;
  for (let i = 0; i < n; i++) if (x >= PLATE_X && x <= PLATE_X + 560 && y >= g.choiceY + 6 + i * 36 && y < g.choiceY + 40 + i * 36) return i;
  return -1;
}
export function wrapText(c, text, maxW) {
  const out = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      if (c.measureText(line ? `${line} ${word}` : word).width > maxW && line) { out.push(line); line = word; } else line = line ? `${line} ${word}` : word;
    }
    out.push(line);
  }
  return out;
}
function balance(c, text, maxW) {
  const lines = wrapText(c, text, maxW);
  if (lines.length < 2) return lines;
  const widest = Math.max(...text.split(' ').map((w) => c.measureText(w).width));
  const even = wrapText(c, text, Math.min(maxW, Math.max(widest, (c.measureText(text).width / lines.length) * 1.08)));
  return even.length === lines.length ? even : lines;
}
const brass = (c, x0, y0, x1, y1) => {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, '#fbe39e');
  g.addColorStop(0.5, '#dfa23e');
  g.addColorStop(1, '#8c591a');
  return g;
};
const fill = (c, pts, style, smooth) => { c.fillStyle = style; tracePath(c, pts, smooth); c.fill(); };
const dot = (c, x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
function panel(c, x, y, w, h, r = 10) {
  c.fillStyle = 'rgba(9,14,32,0.92)';
  c.beginPath(); c.roundRect(x, y, w, h, r); c.fill();
  const g = c.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, 'rgba(255,200,120,0.12)');
  g.addColorStop(1, 'rgba(255,200,120,0)');
  c.fillStyle = g;
  c.fill();
  c.strokeStyle = brass(c, x, y, x + w, y + h);
  c.lineWidth = 2;
  c.beginPath(); c.roundRect(x, y, w, h, r); c.stroke();
  c.strokeStyle = 'rgba(255,220,160,0.22)';
  c.lineWidth = 1;
  c.beginPath(); c.roundRect(x + 4, y + 4, w - 8, h - 8, r - 3); c.stroke();
}
function label(c, text, x, y, size, col, align = 'left', italic = false, weight = 400) {
  c.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${FONT}`;
  c.textAlign = align;
  c.fillStyle = col;
  c.fillText(text, x, y);
}
function sparkle(c, x, y, r, a) {
  c.save();
  c.globalAlpha = Math.max(0, a);
  c.fillStyle = '#ffe6b0';
  for (const k of [1, 0.28]) {
    c.beginPath(); c.moveTo(x, y - r * k); c.lineTo(x + r * 0.22, y - r * 0.22 * k); c.lineTo(x + r * k, y); c.lineTo(x + r * 0.22, y + r * 0.22 * k);
    c.lineTo(x, y + r * k); c.lineTo(x - r * 0.22, y + r * 0.22 * k); c.lineTo(x - r * k, y); c.lineTo(x - r * 0.22, y - r * 0.22 * k); c.closePath(); c.fill();
  }
  c.restore();
}
function medallion(c, x, y, a, t) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  const h = c.createRadialGradient(x, y, 0, x, y, 26);
  h.addColorStop(0, `rgba(255,196,110,${0.46 * a})`);
  h.addColorStop(0.5, `rgba(255,170,80,${0.17 * a})`);
  h.addColorStop(1, 'rgba(255,170,80,0)');
  c.fillStyle = h;
  c.beginPath(); c.arc(x, y, 26, 0, TAU); c.fill();
  c.restore();
  const r = 11.5 + Math.sin(t * 3) * 0.8;
  c.save();
  c.translate(x, y);
  c.globalAlpha = Math.min(1, a + 0.25);
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const an = (i / 8) * TAU - Math.PI / 2, rr = i % 2 ? r * 0.3 : i % 4 ? r * 0.52 : r;
    c.lineTo(Math.cos(an) * rr, Math.sin(an) * rr);
  }
  c.closePath();
  c.fillStyle = brass(c, -r, -r, r, r);
  c.fill();
  c.strokeStyle = '#1a130b';
  c.lineWidth = 1.3;
  c.lineJoin = 'round';
  c.stroke();
  c.fillStyle = '#fff6d6';
  c.beginPath(); c.moveTo(0, -3.8); c.lineTo(2.8, 0); c.lineTo(0, 3.8); c.lineTo(-2.8, 0); c.closePath(); c.fill();
  c.restore();
}
function portrait(c, who, x, y, s) {
  c.save();
  c.beginPath(); c.roundRect(x, y, s, s, 8); c.clip();
  c.translate(x, y);
  c.scale(s / 68, s / 68);
  if (who === 'orlov') {
    c.fillStyle = '#3a1c10';
    c.fillRect(0, 0, 68, 68);
    glow(c, 60, 62, 44, '#ffb040', 0.6, 'screen');
    fill(c, [[-6, 72], [2, 50], [20, 44], [48, 44], [66, 50], [74, 72]], '#27364d', true);
    fill(c, [[40, 44], [48, 44], [66, 50], [74, 72], [46, 72]], 'rgba(132,150,184,0.75)', true);
    fill(c, [[14, 30], [34, 26], [51, 30], [53, 46], [43, 62], [32, 67], [21, 60], [13, 44]], '#a9a294', true);
    fill(c, [[18, 30], [34, 27], [49, 30], [50, 45], [41, 60], [32, 64], [23, 58], [16, 44]], '#d6cfc0', true);
    fill(c, [[34, 28], [49, 30], [50, 45], [41, 60], [34, 63]], 'rgba(255,248,226,0.7)', true);
    fill(c, [[18, 15], [48, 15], [50, 33], [34, 40], [18, 33]], '#e2b08a', true);
    fill(c, [[34, 15], [48, 15], [50, 33], [38, 39]], 'rgba(246,208,168,0.7)', true);
    fill(c, [[40, 22], [49, 30], [40, 32]], '#f0c49a');
    dot(c, 38, 23, 1.7, '#2a1a14');
    c.strokeStyle = '#ddd6c6';
    c.lineWidth = 2.6;
    c.beginPath(); c.moveTo(33, 18.5); c.lineTo(43, 19.5); c.stroke();
    fill(c, [[29, 33], [42, 31], [53, 36], [42, 39], [31, 38]], '#f4ecd8', true);
    fill(c, [[13, 16], [15, 4], [52, 3], [55, 16]], '#1b2434', true);
    fill(c, [[30, 14], [63, 15], [59, 20], [34, 19]], '#0f1520', true);
    dot(c, 40, 9, 3.2, '#e6b866');
  } else if (who === 'maren') {
    c.fillStyle = '#12305c';
    c.fillRect(0, 0, 68, 68);
    glow(c, 6, 64, 44, '#ffb040', 0.4, 'screen');
    fill(c, [[-6, 72], [4, 52], [22, 46], [46, 46], [64, 52], [74, 72]], '#c8862a', true);
    fill(c, [[-6, 72], [4, 52], [22, 46], [30, 50], [20, 72]], 'rgba(246,197,106,0.7)', true);
    fill(c, [[20, 44], [34, 40], [48, 44], [46, 54], [34, 58], [22, 54]], '#b8443a', true);
    dot(c, 13, 17, 9, '#4a2a1c');
    fill(c, [[16, 34], [14, 14], [30, 6], [48, 12], [50, 30], [34, 40]], '#4a2a1c', true);
    fill(c, [[22, 18], [46, 16], [48, 34], [38, 42], [26, 38]], '#f0c8a0', true);
    fill(c, [[45, 24], [53, 31], [45, 33]], '#eec09a');
    dot(c, 41, 25, 1.7, '#2a1a14');
    c.strokeStyle = '#4a2a1c';
    c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(36, 20.5); c.lineTo(45, 21); c.stroke();
    c.strokeStyle = '#a85a4a';
    c.beginPath(); c.moveTo(40, 36); c.lineTo(45, 35.5); c.stroke();
    c.strokeStyle = '#e6b866';
    c.lineWidth = 2;
    c.beginPath(); c.moveTo(16, 14); c.lineTo(48, 10); c.stroke();
    dot(c, 45, 10, 3.4, 'rgba(200,240,245,0.85)');
  } else {
    c.fillStyle = '#0e1836';
    c.fillRect(0, 0, 68, 68);
    medallion(c, 34, 34, 1, 0);
  }
  c.restore();
  c.lineJoin = 'round';
  c.strokeStyle = '#1a130b';
  c.lineWidth = 6;
  c.beginPath(); c.roundRect(x, y, s, s, 8); c.stroke();
  c.strokeStyle = brass(c, x, y, x + s, y + s);
  c.lineWidth = 3.5;
  c.stroke();
}
function drawPlate(c, g, t) {
  const p = g.plate;
  if (!p || g.mode === 'title') return 10;
  const note = p.who === 'note';
  c.font = `600 25px ${FONT}`;
  const lines = balance(c, p.text, TEXT_W), h = Math.max(84, 30 + lines.length * 27), y = 10;
  c.save();
  c.globalAlpha = p.linger > 0 && !g.busy ? Math.min(1, p.linger) : 1;
  panel(c, PLATE_X, y, PLATE_W, h);
  portrait(c, p.who, PLATE_X + 10, y + 8, 68);
  if (!note) {
    c.letterSpacing = '3px';
    label(c, SPEAKER[p.who], TEXT_X, y + 21, 13, '#e8b45a', 'left', false, 600);
    c.letterSpacing = '0px';
  }
  c.font = `${note ? 'italic ' : ''}600 25px ${FONT}`;
  c.textAlign = 'left';
  c.fillStyle = note ? '#cfd9ea' : '#fff1d6';
  const shown = p.text.slice(0, Math.floor(p.shown));
  let left = shown.length;
  lines.forEach((line, i) => {
    const part = line.slice(0, Math.max(0, left));
    left -= line.length;
    c.fillText(part, TEXT_X, y + 48 + i * 27);
  });
  if (g.busy && p.shown >= p.text.length && Math.sin(t * 6) > -0.3) {
    c.fillStyle = '#ffc46a';
    c.beginPath(); c.moveTo(PLATE_X + PLATE_W - 34, y + h - 21); c.lineTo(PLATE_X + PLATE_W - 23, y + h - 14); c.lineTo(PLATE_X + PLATE_W - 34, y + h - 7); c.fill();
  }
  c.restore();
  return y + h;
}
function drawChoices(c, g, t, y0) {
  if (!g.choices) return;
  const n = g.choices.length, y = y0 + 8;
  g.choiceY = y;
  panel(c, PLATE_X, y, 560, 12 + n * 36);
  g.choices.forEach((ch, i) => {
    const on = i === g.sel || i === choiceAt(g, g.mouse.x, g.mouse.y), yy = y + 6 + i * 36;
    if (on) { c.fillStyle = 'rgba(255,176,64,0.24)'; c.beginPath(); c.roundRect(PLATE_X + 6, yy, 548, 34, 6); c.fill(); }
    label(c, `${i + 1}.`, PLATE_X + 22, yy + 24, 20, '#e8b45a');
    label(c, ch.label, PLATE_X + 54, yy + 24, 22, on ? '#fff6e0' : '#e6dcc6');
  });
}
function crest(c, room, x, y) {
  const [num, title] = CHAPTER[room];
  panel(c, x, y, 322, 62, 8);
  dot(c, x + 31, y + 31, 20, '#0e1836');
  c.strokeStyle = brass(c, x + 11, y + 11, x + 51, y + 51);
  c.lineWidth = 2;
  c.beginPath(); c.arc(x + 31, y + 31, 20, 0, TAU); c.stroke();
  label(c, num, x + 31, y + 38, num.length > 2 ? 17 : 21, '#fbe39e', 'center', false, 600);
  c.letterSpacing = '2px';
  label(c, title, x + 64, y + 29, 17, '#f6dca0', 'left', false, 600);
  c.letterSpacing = '1.5px';
  label(c, 'THE SALT CLOCK OF VEYRA', x + 64, y + 51, 10.5, '#b9a070', 'left', false, 600);
  c.letterSpacing = '0px';
  c.strokeStyle = 'rgba(201,153,74,0.6)';
  c.lineWidth = 1;
  c.beginPath(); c.moveTo(x + 64, y + 37); c.lineTo(x + 180, y + 37); c.moveTo(x + 196, y + 37); c.lineTo(x + 306, y + 37); c.stroke();
  fill(c, [[x + 188, y + 33], [x + 192, y + 37], [x + 188, y + 41], [x + 184, y + 37]], '#dfa23e');
}
function drawStrip(c, g, t) {
  const s = g.state, y = STRIP_Y;
  c.fillStyle = 'rgba(6,10,24,0.94)';
  c.fillRect(0, y, W, H - y);
  const g2 = c.createLinearGradient(0, y, 0, H);
  g2.addColorStop(0, 'rgba(255,196,110,0.16)');
  g2.addColorStop(0.25, 'rgba(255,196,110,0)');
  c.fillStyle = g2;
  c.fillRect(0, y, W, H - y);
  c.fillStyle = brass(c, 0, y, W, y + 2);
  c.fillRect(0, y, W, 2);
  crest(c, s.room, 16, y + 14);
  for (let i = 0; i < 6; i++) {
    const x = SLOT_X + i * SLOT_STEP, id = s.inv[i], held = id && id === s.held, over = i === g.hoverSlot;
    c.fillStyle = held ? 'rgba(255,176,64,0.3)' : 'rgba(14,20,40,0.96)';
    c.beginPath(); c.roundRect(x, SLOT_Y, SLOT, SLOT, 9); c.fill();
    const well = c.createLinearGradient(0, SLOT_Y, 0, SLOT_Y + SLOT);
    well.addColorStop(0, 'rgba(0,0,0,0.5)');
    well.addColorStop(0.35, 'rgba(0,0,0,0)');
    c.fillStyle = well;
    c.fill();
    c.strokeStyle = held ? '#ffc46a' : over ? '#f6dca0' : 'rgba(201,153,74,0.55)';
    c.lineWidth = held ? 3 : 1.5;
    c.stroke();
    if (id) drawItemIcon(c, id, x + 39, SLOT_Y + 42, 1.05);
    label(c, String(i + 1), x + 8, SLOT_Y + 18, 12, 'rgba(246,220,160,0.7)', 'left', false, 600);
  }
  [['H', 'Hints'], ['M', g.audio.muted ? 'Muted' : 'Sound'], ['?', 'Help']].forEach(([k, v], i) => {
    const x = 950 + i * 104, yy = y + 30;
    c.fillStyle = 'rgba(14,20,40,0.96)';
    c.beginPath(); c.roundRect(x, yy, 94, 30, 15); c.fill();
    c.strokeStyle = brass(c, x, yy, x + 94, yy + 30);
    c.lineWidth = 1.5;
    c.stroke();
    c.fillStyle = brass(c, x + 5, yy + 5, x + 27, yy + 25);
    c.beginPath(); c.roundRect(x + 5, yy + 5, 22, 20, 5); c.fill();
    label(c, k, x + 16, yy + 20, 14, '#1a130b', 'center', false, 700);
    label(c, v, x + 35, yy + 20, 15, '#e6dcc6');
  });
}
function aura(c, cx, cy, rx, ry) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.translate(cx, cy);
  c.scale(1, ry / rx);
  const g = c.createRadialGradient(0, 0, rx * 0.4, 0, 0, rx * 1.06);
  g.addColorStop(0, 'rgba(255,184,96,0)');
  g.addColorStop(0.78, 'rgba(255,184,96,0.2)');
  g.addColorStop(1, 'rgba(255,184,96,0)');
  c.fillStyle = g;
  c.beginPath(); c.arc(0, 0, rx * 1.06, 0, TAU); c.fill();
  c.restore();
}
function ticks(c, [x, y, w, h], t) {
  const m = Math.max(8, Math.min(20, w * 0.16, h * 0.16)), p = 5 + Math.sin(t * 4) * 1.5;
  c.lineCap = c.lineJoin = 'round';
  for (const [cx, cy, sx, sy] of [[x - p, y - p, 1, 1], [x + w + p, y - p, -1, 1], [x - p, y + h + p, 1, -1], [x + w + p, y + h + p, -1, -1]]) {
    const path = () => { c.beginPath(); c.moveTo(cx + sx * m, cy); c.lineTo(cx, cy); c.lineTo(cx, cy + sy * m); };
    c.strokeStyle = 'rgba(26,19,11,0.8)';
    c.lineWidth = 5;
    path();
    c.stroke();
    c.strokeStyle = '#f6cf7a';
    c.lineWidth = 2.4;
    path();
    c.stroke();
  }
}
function drawMarks(c, g, t) {
  const room = ROOMS[g.state.room];
  room.hotspots.forEach((h, i) => {
    const [x, y, w, hh] = h.hit, cx = x + w / 2, cy = y + hh / 2, [fx, fy] = h.focus ?? [cx, cy];
    const on = g.hover === h || g.focus === h;
    if (on) { aura(c, cx, cy, w / 2 + 14, hh / 2 + 14); ticks(c, h.hit, t); }
    if (g.reveal && !on) medallion(c, fx, fy, 0.72 + 0.28 * Math.sin(t * 3 + i), t);
    else if (!on && Math.floor(t / 1.1) % room.hotspots.length === i) sparkle(c, fx, fy, 9, Math.sin(((t % 1.1) / 1.1) * Math.PI));
  });
}
function drawCursor(c, g, t) {
  const { x, y } = g.mouse, s = g.state, verb = g.hoverVerb;
  c.save();
  c.translate(x, y);
  c.lineCap = c.lineJoin = 'round';
  const draw = (fn) => { c.strokeStyle = '#17110c'; c.lineWidth = 7.5; fn(); c.strokeStyle = '#fff1d6'; c.lineWidth = 3.5; fn(); };
  if (s.held) drawItemIcon(c, s.held, 8, -8, 0.62);
  else if (verb === 'inspect' || verb === 'read') draw(() => { c.beginPath(); c.arc(4, -4, 8, 0, TAU); c.moveTo(10, 2); c.lineTo(17, 9); });
  else if (verb === 'take') draw(() => { c.beginPath(); c.moveTo(-4, 6); c.lineTo(-4, -4); c.moveTo(1, 6); c.lineTo(1, -9); c.moveTo(6, 6); c.lineTo(6, -7); c.moveTo(11, 6); c.lineTo(11, -2); c.moveTo(-8, 0); c.lineTo(14, 0); c.lineTo(14, 14); c.lineTo(-4, 14); c.closePath(); });
  else if (verb === 'talk') draw(() => { c.beginPath(); c.roundRect(-12, -18, 26, 17, 5); c.moveTo(-5, -1); c.lineTo(-7, 7); c.lineTo(3, -1); });
  else if (verb === 'turn') draw(() => { c.beginPath(); c.arc(2, 0, 9, -0.5, 4.5); c.moveTo(10, -10); c.lineTo(11, -2); c.lineTo(3, -4); });
  else if (verb === 'go') draw(() => { c.beginPath(); c.moveTo(-9, -8); c.lineTo(-1, 0); c.lineTo(-9, 8); c.moveTo(2, -8); c.lineTo(10, 0); c.lineTo(2, 8); });
  else draw(() => { c.beginPath(); c.moveTo(0, 0); c.lineTo(12, 11); c.lineTo(6, 11); c.lineTo(6, 19); c.lineTo(-3, 19); c.lineTo(-3, 11); c.lineTo(-9, 11); c.closePath(); });
  c.restore();
  if (g.tip) {
    c.font = `600 24px ${FONT}`;
    const w = c.measureText(g.tip).width + 30, tx = Math.max(8, Math.min(x + 24, W - w - 8)), ty = y + 62 > STRIP_Y - 44 ? y - 56 : y + 30;
    panel(c, tx, ty, w, 42, 8);
    label(c, g.tip, tx + 15, ty + 30, 24, '#fff1d6', 'left', false, 600);
  }
}
function drawCard(c, g, t) {
  const k = g.card;
  if (!k || g.mode === 'title' || g.plate) return;
  const a = Math.min(1, k.t * 2, (5 - k.t) * 1.5);
  if (a <= 0) return;
  c.save();
  c.globalAlpha = a;
  panel(c, 24, 122, 430, 86, 8);
  label(c, k.name, 44, 160, 30, '#fff1d6');
  label(c, k.sub, 44, 190, 17, '#d9b77a', 'left', true);
  c.restore();
}
function drawTitle(c, g, t) {
  c.fillStyle = 'rgba(5,9,22,0.5)';
  c.fillRect(0, 0, W, H);
  glow(c, 640, 250, 520, '#ffb040', 0.16, 'screen', 200);
  label(c, FINALE.title, 640, 250, 84, '#fff1d6', 'center');
  c.fillStyle = '#e8b45a';
  c.fillRect(400, 282, 480, 2);
  sparkle(c, 640, 283, 14, 1);
  label(c, 'a point-and-click adventure in four rooms', 640, 330, 27, '#d9b77a', 'center', true);
  if (Math.sin(t * 2.4) > -0.4) label(c, 'Click, or press Enter, to begin', 640, 440, 26, '#fff1d6', 'center');
  label(c, 'Tab: hotspots   ·   1-6: items   ·   Space: next line   ·   M: sound   ·   ?: help', 640, 596, 18, '#b9c4d8', 'center');
  if (g.mouse.in) drawCursor(c, g, t);
}
function drawHelp(c, g) {
  c.fillStyle = 'rgba(5,9,22,0.72)';
  c.fillRect(0, 0, W, H);
  panel(c, 300, 120, 680, 90 + HELP.length * 34);
  label(c, 'How to play', 640, 170, 34, '#fff1d6', 'center');
  HELP.forEach(([k, v], i) => {
    label(c, k, 580, 222 + i * 34, 20, '#e8b45a', 'right', false, 600);
    label(c, v, 600, 222 + i * 34, 20, '#e6dcc6');
  });
}
function drawFinale(c, g, t) {
  c.fillStyle = 'rgba(20,12,24,0.42)';
  c.fillRect(0, 0, W, H);
  glow(c, 640, 300, 560, '#ffc27a', 0.25, 'screen', 220);
  label(c, FINALE.title, 640, 270, 76, '#fff6e0', 'center');
  label(c, FINALE.line, 640, 336, 44, '#ffd08a', 'center', true);
  label(c, FINALE.thanks, 640, 420, 24, '#fff1d6', 'center');
  if (Math.sin(t * 2.4) > -0.4) label(c, 'click to walk the dawn', 640, 470, 19, '#e6dcc6', 'center', true);
}

export function drawUI(c, g, t) {
  if (g.fade > 0) { c.fillStyle = `rgba(4,7,18,${g.fade})`; c.fillRect(0, 0, W, H); }
  if (g.flash > 0) { c.fillStyle = `rgba(60,220,205,${g.flash * 0.7})`; c.fillRect(0, 0, W, H); }
  if (g.mode === 'title') return drawTitle(c, g, t);
  drawMarks(c, g, t);
  drawCard(c, g, t);
  const bottom = drawPlate(c, g, t);
  drawChoices(c, g, t, bottom || 10);
  drawStrip(c, g, t);
  if (g.mode === 'ending') drawFinale(c, g, t);
  if (g.help) drawHelp(c, g);
  if (g.mouse.in) drawCursor(c, g, t);
}
