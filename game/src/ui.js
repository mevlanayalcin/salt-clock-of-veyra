// ui.js — everything drawn over the scene: dialogue plate, choices, inventory strip, hotspot glints,
// the contextual verb cursor, room cards and the title, help and ending cards.
import { W, H, FONT, TAU, glow } from './painter.js';
import { ITEMS, drawItemIcon } from './inventory.js';
import { SPEAKER, FINALE } from './dialogue.js';
import { ROOMS } from './world.js';

export const SLOT_X = 329, SLOT_Y = 621, SLOT = 92, SLOT_STEP = 106;
const PLATE_X = 150, PLATE_W = 980, TEXT_W = 900, STRIP_Y = 612;
export const HELP = [
  ['Click', 'walk, inspect, take, talk, go'], ['Right-click', 'look at anything'], ['Double-click', 'hurry'],
  ['Click an item', 'hold it, then click a hotspot to use it'], ['1 - 6', 'hold or put back an item'], ['Esc', 'put back / close'],
  ['Tab', 'step through hotspots (Enter uses)'], ['H', 'show or hide all hotspots'], ['Space / Enter', 'next line'],
  ['Arrows', 'walk'], ['M', 'sound on / off'], ['?', 'this help'],
];

export function slotAt(x, y) {
  if (y < SLOT_Y || y > SLOT_Y + SLOT) return -1;
  const i = Math.floor((x - SLOT_X) / SLOT_STEP);
  return i >= 0 && i < 6 && (x - SLOT_X) % SLOT_STEP <= SLOT ? i : -1;
}
/** Index of the dialogue choice under (x, y), or -1. */
export function choiceAt(g, x, y) {
  const n = g.choices?.length ?? 0;
  for (let i = 0; i < n; i++) if (x >= PLATE_X && x <= PLATE_X + 560 && y >= g.choiceY + i * 36 && y < g.choiceY + i * 36 + 34) return i;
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
function panel(c, x, y, w, h, r = 10) {
  c.fillStyle = 'rgba(9,14,32,0.9)';
  c.beginPath(); c.roundRect(x, y, w, h, r); c.fill();
  const g = c.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, 'rgba(255,200,120,0.12)');
  g.addColorStop(1, 'rgba(255,200,120,0)');
  c.fillStyle = g;
  c.fill();
  c.strokeStyle = '#c9994a';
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

function drawPlate(c, g, t) {
  const p = g.plate;
  if (!p || g.mode === 'title') return 0;
  const note = p.who === 'note';
  c.font = `${note ? 'italic ' : ''}26px ${FONT}`;
  const lines = wrapText(c, p.text, TEXT_W), h = 32 + lines.length * 32, y = 8;
  c.save();
  c.globalAlpha = p.linger > 0 && !g.busy ? Math.min(1, p.linger) : 1;
  panel(c, PLATE_X, y, PLATE_W, h);
  if (!note) {
    c.letterSpacing = '3px';
    label(c, SPEAKER[p.who], PLATE_X + 40, y + 24, 15, '#e8b45a', 'left', false, 600);
    c.letterSpacing = '0px';
  }
  c.font = `${note ? 'italic ' : ''}26px ${FONT}`;
  c.textAlign = 'left';
  c.fillStyle = note ? '#cfd9ea' : '#fff1d6';
  const shown = p.text.slice(0, Math.floor(p.shown));
  let left = shown.length;
  lines.forEach((line, i) => {
    const part = line.slice(0, Math.max(0, left));
    left -= line.length;
    c.fillText(part, PLATE_X + 40, y + 54 + i * 32);
  });
  if (g.busy && p.shown >= p.text.length && Math.sin(t * 6) > -0.3) {
    c.fillStyle = '#ffc46a';
    c.beginPath(); c.moveTo(PLATE_X + PLATE_W - 36, y + h - 24); c.lineTo(PLATE_X + PLATE_W - 24, y + h - 16); c.lineTo(PLATE_X + PLATE_W - 36, y + h - 8); c.fill();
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
function drawStrip(c, g, t) {
  const s = g.state;
  c.fillStyle = 'rgba(6,10,24,0.92)';
  c.fillRect(0, STRIP_Y, W, H - STRIP_Y);
  const gr = c.createLinearGradient(0, STRIP_Y, 0, H);
  gr.addColorStop(0, 'rgba(255,196,110,0.16)');
  gr.addColorStop(0.25, 'rgba(255,196,110,0)');
  c.fillStyle = gr;
  c.fillRect(0, STRIP_Y, W, H - STRIP_Y);
  c.fillStyle = '#c9994a';
  c.fillRect(0, STRIP_Y, W, 2);
  for (let i = 0; i < 6; i++) {
    const x = SLOT_X + i * SLOT_STEP, id = s.inv[i], held = id && id === s.held, over = i === g.hoverSlot;
    c.fillStyle = held ? 'rgba(255,176,64,0.3)' : over ? 'rgba(70,88,130,0.85)' : 'rgba(34,46,78,0.85)';
    c.beginPath(); c.roundRect(x, SLOT_Y, SLOT, SLOT, 9); c.fill();
    c.strokeStyle = held ? '#ffc46a' : 'rgba(201,153,74,0.65)';
    c.lineWidth = held ? 3 : 1.5;
    c.stroke();
    if (id) drawItemIcon(c, id, x + 46, SLOT_Y + 50, 1.32);
    label(c, String(i + 1), x + 8, SLOT_Y + 18, 13, 'rgba(255,220,160,0.6)');
  }
  c.letterSpacing = '2px';
  label(c, 'INVENTORY', 28, STRIP_Y + 34, 14, '#e8b45a', 'left', false, 600);
  c.letterSpacing = '0px';
  const held = s.held ?? (g.hoverSlot >= 0 ? s.inv[g.hoverSlot] : null);
  if (held) {
    label(c, ITEMS[held].name, 28, STRIP_Y + 62, 19, '#fff1d6');
    label(c, s.held ? 'in hand · Esc puts it back' : 'click to hold', 28, STRIP_Y + 86, 15, '#b9c4d8', 'left', true);
  } else label(c, 'empty-handed', 28, STRIP_Y + 62, 17, '#8f9bb3', 'left', true);
  const lines = [['H', 'hotspots'], ['M', g.audio.muted ? 'sound off' : 'sound on'], ['?', 'help']];
  lines.forEach(([k, v], i) => {
    c.fillStyle = 'rgba(201,153,74,0.22)';
    c.beginPath(); c.roundRect(972, STRIP_Y + 16 + i * 27, 24, 22, 5); c.fill();
    label(c, k, 984, SLOT_Y + 33 + i * 27, 15, '#ffd9a0', 'center', false, 600);
    label(c, v, 1006, SLOT_Y + 33 + i * 27, 16, '#c9d2e2');
  });
}
function drawMarks(c, g, t) {
  const room = ROOMS[g.state.room];
  room.hotspots.forEach((h, i) => {
    const [x, y, w, hh] = h.hit, cx = x + w / 2, cy = y + hh / 2, hot = g.hover === h, foc = g.focus === h;
    if (hot || foc || g.reveal) {
      const a = hot || foc ? 1 : 0.6 + 0.25 * Math.sin(t * 3 + i);
      if (hot || foc) glow(c, cx, cy, Math.max(w, hh) * 0.8, '#ffb85a', 0.24, 'screen', hh * 0.8);
      c.save();
      c.beginPath(); c.ellipse(cx, cy, w / 2 + 6, hh / 2 + 6, 0, 0, TAU);
      c.fillStyle = `rgba(255,184,90,${hot || foc ? 0.16 : 0.09})`;
      c.fill();
      c.strokeStyle = `rgba(255,196,110,${a})`;
      c.lineWidth = hot || foc ? 3.5 : 3;
      c.setLineDash(hot || foc ? [18, 6] : [10, 7]);
      c.lineDashOffset = -t * 16;
      c.stroke();
      c.restore();
      sparkle(c, x + w - 2, y + 8, hot || foc ? 14 : 10, a);
      sparkle(c, x + 6, y + hh - 6, hot || foc ? 9 : 6, a * 0.8);
    } else if (Math.floor(t / 1.1) % room.hotspots.length === i) {
      sparkle(c, cx, cy, 9, Math.sin(((t % 1.1) / 1.1) * Math.PI));
    }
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
    c.font = `600 22px ${FONT}`;
    const w = c.measureText(g.tip).width + 28, tx = Math.max(8, Math.min(x + 24, W - w - 8)), ty = y + 58 > STRIP_Y - 40 ? y - 52 : y + 30;
    panel(c, tx, ty, w, 38, 8);
    label(c, g.tip, tx + 14, ty + 27, 22, '#fff1d6', 'left', false, 600);
  }
}
function drawCard(c, g, t) {
  const k = g.card;
  if (!k || g.mode === 'title') return;
  const a = Math.min(1, k.t * 2, (5 - k.t) * 1.5);
  if (a <= 0) return;
  c.save();
  c.globalAlpha = a;
  panel(c, 24, 506, 430, 86, 8);
  label(c, k.name, 44, 544, 30, '#fff1d6');
  label(c, k.sub, 44, 574, 17, '#d9b77a', 'left', true);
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

/** The whole overlay for one frame. */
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
