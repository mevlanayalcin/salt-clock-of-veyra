// main.js — bootstrap: the fixed-step loop, input, the cutscene sequencer, room travel and the title.
import { W, H } from './painter.js';
import { createActor, walkTo, updateActor, drawActor } from './character.js';
import { createState, hasFlag, toggleHold } from './state.js';
import { ROOMS, hotspotAt, verbFor, verbKey, interact, inspect, enterRoom, drawRoom } from './world.js';
import { createAudio } from './audio.js';
import { drawUI, slotAt, choiceAt, SLOT_X, SLOT_Y, SLOT, SLOT_STEP } from './ui.js';

const cv = document.getElementById('stage');
const c = cv.getContext('2d');
const STEP = 1 / 60;
const game = {
  state: createState(), rooms: ROOMS, ui: { SLOT_X, SLOT_Y, SLOT, SLOT_STEP }, maren: createActor('maren', 540, 566), orlov: createActor('orlov', 884, 508),
  mode: 'title', t: 0, mouse: { x: 640, y: 420, in: true }, hover: null, hoverVerb: 'walk', hoverSlot: -1, focus: null, tip: '',
  reveal: false, help: false, seq: [], step: null, busy: false, lock: false, plate: null, choices: null, menu: null, sel: 0, choiceY: 0,
  fade: 0, fadeTo: 0, after: null, flash: 0, card: null, spin: 0, audio: createAudio(),
};

// ---- sequencer
// A sequence is a list of steps: { say: who, text } waits for a click; { do: fn } runs at once (and may
// return further steps); { choice: fn } opens a menu of { label, steps, end }.
function run(steps, lock = false) {
  game.seq = steps.slice();
  game.lock = lock;
  game.busy = true;
  next();
}
function next() {
  if (game.after) return; // a room change is fading in; its own sequence takes over when it lands
  const s = game.seq.shift();
  if (!s) {
    game.busy = false;
    game.lock = false;
    game.step = null;
    game.state.held = null; // whatever was in hand goes back to the belt when the action is done
    game.maren.pose = 'idle';
    game.maren.inHand = null;
    if (game.plate) game.plate.linger = 7;
    return;
  }
  if (Array.isArray(s)) { game.seq.unshift(...s); return next(); }
  game.step = s;
  if (s.say) {
    game.plate = { who: s.say, text: s.text, shown: 0, linger: 0 };
    game.audio.murmur(s.say);
  } else if (s.do) {
    const more = s.do(); // a step may return more steps to run next
    if (Array.isArray(more)) game.seq.unshift(...more);
    next();
  } else if (s.choice) {
    game.menu = s;
    game.choices = s.choice();
    game.sel = 0;
  }
}
function advance() {
  const p = game.plate;
  if (p && p.shown < p.text.length) p.shown = p.text.length;
  else if (game.step?.say && !game.choices) { game.plate = null; next(); }
}
function pick(i) {
  const ch = game.choices?.[i];
  if (!ch) return;
  game.choices = null;
  game.sel = 0;
  game.audio.ui();
  run(ch.end ? ch.steps : [...ch.steps, game.menu], game.lock);
}

// ---- story plumbing used by world.js / inventory.js
game.travel = (to) => {
  const from = game.state.room;
  game.seq = [];
  game.step = null;
  game.busy = game.lock = true; // nothing may be clicked or typed until the new room has faded in
  game.fadeTo = 1;
  game.after = () => {
    game.hover = game.focus = null;
    game.audio.scene(hasFlag(game.state, 'dawn') ? 'dawn' : to);
    run(enterRoom(game, to, from));
  };
};
game.wipe = () => { game.flash = 1; };
game.finale = () => { game.mode = 'ending'; game.audio.scene('dawn'); };
function start() {
  game.mode = 'play';
  game.audio.unlock();
  game.audio.scene('quay');
  run(enterRoom(game, 'quay', 'start'));
}

// ---- acting on the world
function useHotspot(hs, item, hurry, look = false) {
  const m = game.maren, room = ROOMS[game.state.room];
  m.onArrive = () => {
    const cx = hs.hit[0] + hs.hit[2] / 2, cy = hs.hit[1] + hs.hit[3] / 2;
    if (Math.abs(cx - m.x) > 4) m.face = cx < m.x ? -1 : 1;
    m.aim = Math.max(0.5, Math.min(2.9, Math.atan2(Math.abs(cx - m.x), cy - (m.y - 138 * m.scale)))); // 0 hangs down, PI/2 points ahead, PI reaches up
    m.pose = hs.pose ?? 'idle';
    m.poseT = item ? 2.6 : 0.9;
    m.inHand = item;
    run(look ? inspect(game, hs) : interact(game, hs, item));
  };
  walkTo(m, hs.stand[0], hs.stand[1], hurry, room);
}
function onClick(x, y, button, hurry) {
  game.audio.unlock();
  if (game.mode === 'title') return start();
  if (game.mode === 'ending') { game.mode = 'play'; return; }
  if (game.help) { game.help = false; return; }
  if (game.lock) return;
  if (game.choices) { const i = choiceAt(game, x, y); if (i >= 0) pick(i); return; }
  if (game.busy) return advance();
  const s = game.state, room = ROOMS[s.room], m = game.maren;
  game.plate = null;
  game.focus = null;
  const slot = slotAt(x, y);
  if (slot >= 0) {
    if (s.inv[slot]) { toggleHold(s, s.inv[slot]); game.audio.ui(); }
    return;
  }
  const hs = hotspotAt(room, x, y);
  if (hs && button === 'right') return useHotspot(hs, null, hurry, true);
  if (hs) return useHotspot(hs, s.held, hurry);
  m.onArrive = null;
  walkTo(m, x, y, hurry, room);
}
function onKey(e) {
  const k = e.key, s = game.state, room = ROOMS[s.room], m = game.maren;
  if (['Tab', ' ', 'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F1'].includes(k)) e.preventDefault();
  if (k === 'm' || k === 'M') { game.audio.mute(!game.audio.muted); return; }
  if (game.mode === 'title') { if (k === 'Enter' || k === ' ') start(); return; }
  if (k === '?' || k === 'F1') { game.help = !game.help; return; }
  if (game.help) { if (k === 'Escape' || k === 'Enter' || k === ' ') game.help = false; return; }
  if (game.lock) return;
  if (k === 'Tab') {
    const hs = room.hotspots, i = hs.indexOf(game.focus);
    game.reveal = true;
    game.focus = hs[(i + (e.shiftKey ? -1 : 1) + hs.length) % hs.length];
    return;
  }
  if (k === 'h' || k === 'H') { game.reveal = !game.reveal; if (!game.reveal) game.focus = null; return; }
  if (k === 'Escape') { s.held = null; game.focus = null; return; }
  if (game.mode === 'ending') { game.mode = 'play'; return; }
  if (game.choices) {
    const n = game.choices.length;
    if (k >= '1' && k <= '9') pick(+k - 1);
    else if (k === 'ArrowDown') game.sel = (game.sel + 1) % n;
    else if (k === 'ArrowUp') game.sel = (game.sel + n - 1) % n;
    else if (k === 'Enter' || k === ' ') pick(game.sel);
    return;
  }
  if (k === ' ' || k === 'Enter') {
    if (game.busy) advance();
    else if (game.focus) useHotspot(game.focus, s.held, false);
    return;
  }
  if (k >= '1' && k <= '6' && s.inv[+k - 1]) { toggleHold(s, s.inv[+k - 1]); game.audio.ui(); return; }
  const [dx, dy] = { ArrowLeft: [-120, 0], ArrowRight: [120, 0], ArrowUp: [0, -44], ArrowDown: [0, 44] }[k] ?? [];
  if (dx !== undefined && !game.busy) { m.onArrive = null; walkTo(m, m.x + dx, m.y + dy, false, room); }
}

// ---- update and render
function update(dt) {
  const s = game.state, room = ROOMS[s.room], m = game.maren, o = game.orlov;
  game.t += dt;
  updateActor(m, dt, room);
  if (s.room === 'quay') {
    updateActor(o, dt, room);
    if (Math.abs(m.x - o.x) > 30) o.face = m.x < o.x ? -1 : 1;
  }
  if (m.step) { m.step = false; game.audio.step(); }
  if (m.inHand && !s.inv.includes(m.inHand)) m.inHand = null; // used up: an open hand, not a second copy
  if (game.spin > 0) { game.spin -= dt; s.wheelAng += dt * 2.4; }
  if (hasFlag(s, 'shuttersOpen') && s.shutter < 1) { s.shutter = Math.min(1, s.shutter + dt * 0.7); s.crankAng += dt * 5; }
  if (hasFlag(s, 'vaultOpen') && s.vault < 1) s.vault = Math.min(1, s.vault + dt * 0.8);
  if (s.bellT > 0) s.bellT -= dt;
  if (hasFlag(s, 'running')) s.clockMin += dt * 2;
  const p = game.plate;
  if (p && p.shown < p.text.length) p.shown = Math.min(p.text.length, p.shown + dt * 70);
  if (p && !game.busy && p.linger > 0) { p.linger -= dt; if (p.linger <= 0) game.plate = null; }
  if (game.flash > 0) game.flash = Math.max(0, game.flash - dt * 1.2);
  if (game.card) { game.card.t += dt; if (game.card.t > 5) game.card = null; }
  if (game.fade < game.fadeTo) {
    game.fade = Math.min(1, game.fade + dt * 3.5);
    if (game.fade >= 1) { game.fadeTo = 0; const f = game.after; game.after = null; if (f) f(); }
  } else if (game.fade > game.fadeTo) game.fade = Math.max(game.fadeTo, game.fade - dt * 3.5);
  game.hoverSlot = slotAt(game.mouse.x, game.mouse.y);
  game.hover = game.mode === 'play' && game.hoverSlot < 0 ? hotspotAt(room, game.mouse.x, game.mouse.y) ?? game.focus : null;
  if (game.choices) { const i = choiceAt(game, game.mouse.x, game.mouse.y); if (i >= 0) game.sel = i; }
  game.hoverVerb = s.held && !game.hover?.talk ? 'use' : verbKey(s, game.hover);
  game.tip = game.mode === 'play' && game.hover && !game.help ? verbFor(s, game.hover) : '';
  game.audio.update(dt);
}
function render() {
  const s = game.state, t = game.t;
  drawRoom(c, game, t, false);
  const who = s.room === 'quay' ? [game.maren, game.orlov] : [game.maren];
  who.sort((a, b) => a.y - b.y).forEach((a) => drawActor(c, a, t, ROOMS[s.room].lightX, ROOMS[s.room].rim));
  drawRoom(c, game, t, true);
  drawUI(c, game, t);
}
let last = performance.now(), acc = 0;
function frame(now) {
  acc = Math.min(0.1, acc + (now - last) / 1000);
  last = now;
  while (acc >= STEP) { update(STEP); acc -= STEP; }
  render();
  requestAnimationFrame(frame);
}

// ---- input
const at = (e) => {
  const r = cv.getBoundingClientRect();
  return [((e.clientX - r.left) * W) / r.width, ((e.clientY - r.top) * H) / r.height];
};
cv.addEventListener('mousemove', (e) => { [game.mouse.x, game.mouse.y] = at(e); game.mouse.in = true; });
cv.addEventListener('mouseleave', () => { game.mouse.in = false; });
cv.addEventListener('mousedown', (e) => { [game.mouse.x, game.mouse.y] = at(e); onClick(game.mouse.x, game.mouse.y, e.button === 2 ? 'right' : 'left', e.detail >= 2); });
cv.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('keydown', onKey);

window.veyra = game;
requestAnimationFrame(frame);
