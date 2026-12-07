// world.js — the four rooms: walkable floors, interactive hotspots, story actions and per-frame scenery.
import {
  QUAY, CISTERN, W, H, TAU, makeRng, paintRoom, glow, drawGate, drawSluiceWheel, drawFlames, drawClockHands, drawBell,
  drawChestLid, drawFlask, drawRackFork, drawMirror, drawVault, drawShutter, drawGreatWheel, drawGreatLens, drawCrank,
} from './painter.js';
import { hasFlag, setFlag, remember, addItem } from './state.js';
import { lookText, INTRO, REVISIT, DRAINED, TOPICS, orlovGreeting, orlovReply } from './dialogue.js';
import { ITEMS, useItemOn } from './inventory.js';

const FACING = ['midnight', 'dawn', 'noon', 'dusk'];
const GLYPH = ['Gull', 'Anchor', 'Moon'];
const SOLUTION = [1, 2, 3];
const VERB = { inspect: 'Inspect', read: 'Read', turn: 'Turn', go: 'Go' };

// ---- story actions
/** Inspecting: Orlov's ledger notes it, and the next observation is shown. */
function look(g, s, hs) {
  remember(s, 'inspected', hs.id);
  const text = lookText(s, hs.id);
  s.seen[hs.id] = (s.seen[hs.id] ?? 0) + 1;
  return [{ say: 'maren', text }];
}
/** A hotspot that hands over an item the first time, then is only good to look at. */
function take(item, flag, line, when = () => true) {
  return (g, s, hs) => (hasFlag(s, flag) || !when(s) ? look(g, s, hs) : [
    { do: () => { setFlag(s, flag); remember(s, 'took', item); addItem(s, item); g.audio.pickup(); } },
    { say: 'maren', text: line },
    { do: () => look(g, s, hs) }, // looked at once the item is in hand, so the text matches the picture
  ]);
}
function turn(i) {
  return (g, s) => {
    if (!hasFlag(s, 'drained')) return [{ say: 'maren', text: 'Three pale shapes stand in the water to their chins. I cannot turn them under there.' }];
    const now = (s.mirrors[i] + 1) % 4;
    return [
      { do: () => { s.mirrors[i] = now; g.audio.click(); } },
      { say: 'maren', text: `The ${GLYPH[i].toLowerCase()} mirror turns to face the ${FACING[now]}.` },
      {
        do: () => {
          let k = 0;
          while (k < 3 && s.mirrors[k] === SOLUTION[k]) k++;
          if (k === 3) return [
            { do: () => { setFlag(s, 'vaultOpen'); remember(s, 'solved', 'vault'); g.audio.prism(); } },
            { say: 'note', text: "Light leaps from the tide-eye, off the gull, off the anchor, off the moon, and strikes the vault's lens. The lock drinks it. The door opens like an eye." },
          ];
          // when the light first travels on to a second crystal, Maren compares it to what she did in the foundry
          if (k < 2 || s.seen['@lit']) return [];
          s.seen['@lit'] = 1;
          return [{ say: 'maren', text: hasFlag(s, 'bellRung') ? 'The crystal catches the light and throws it on, the way the fork threw its note through the bell.' : 'The crystal catches the light and throws it on.' }];
        },
      },
    ];
  };
}
/** Warden Orlov's conversation: a memory-aware greeting, then a menu of topics that keeps returning. */
function talk(g, s) {
  const greeting = orlovGreeting(s);
  const menu = () => ({
    choice: () => TOPICS.map((t) => {
      const lines = orlovReply(s, t.id).map((text) => ({ say: 'orlov', text }));
      return t.id === 'bye' ? { label: t.label, steps: [...lines, { do: () => { g.orlov.pose = 'idle'; } }], end: true } : { label: t.label, steps: lines };
    }),
  });
  return [
    { do: () => { g.orlov.pose = 'talk'; s.ledger.talks++; } },
    ...greeting.map((text) => ({ say: 'orlov', text })),
    menu(),
  ];
}

// ---- rooms
// hit: [x, y, w, h]   stand: where Maren walks to   verb: how the cursor names the action
export const ROOMS = {
  quay: {
    name: 'Tide-Gate Quay', sub: 'the hour before the King Tide',
    walk: [[196, 470], [984, 470], [996, 604], [196, 604]], yTop: 470, yBot: 604, wind: 1, lightX: 972,
    spawns: { start: [540, 566, 1], foundry: [228, 488, -1], cistern: [228, 564, -1], belfry: [646, 486, -1] },
    hotspots: [
      { id: 'orlov', name: 'Warden Orlov', hit: [846, 300, 78, 214], stand: [520, 568], talk: true },
      { id: 'door', name: 'Salt Clock Tower Door', hit: [586, 356, 58, 96], stand: [566, 484], verb: (s) => (hasFlag(s, 'lockOpen') ? 'go' : 'inspect'), exit: { to: 'belfry' } },
      { id: 'sluice', name: 'Brass Sluice Wheel', hit: [690, 396, 68, 92], stand: [668, 498] },
      { id: 'lamp', name: 'Quay Lantern', hit: [762, 276, 32, 46], stand: [756, 500] },
      { id: 'brazier', name: 'Coal Brazier', hit: [930, 400, 84, 112], stand: [952, 598] },
      { id: 'clock', name: 'The Salt Clock', hit: [332, 110, 226, 250], stand: [470, 480], focus: [445, 248] },
      { id: 'notice', name: 'Harbor Noticeboard', hit: [1086, 300, 140, 166], stand: [978, 482], verb: 'read' },
      { id: 'skiff', name: 'Moored Skiff', hit: [1030, 496, 250, 116], stand: [984, 588], focus: [1076, 520], verb: (s) => (hasFlag(s, 'tookHandle') ? 'inspect' : 'take'), item: 'winch', act: take('winch', 'tookHandle', 'I lift the winch handle off its hook. Square socket, green grip. It weighs more than it looks.') },
      { id: 'arch', name: 'Bell-Foundry Archway', hit: [30, 262, 112, 208], stand: [216, 486], verb: 'go', exit: { to: 'foundry' } },
      { id: 'steps', name: 'Steps to the Sunken Cistern', hit: [8, 498, 182, 112], stand: [218, 562], verb: 'go', exit: { to: 'cistern' } },
    ],
  },
  foundry: {
    name: 'Bell-Foundry Workshop', sub: "Master Anselm's bench, as he left it",
    walk: [[70, 508], [1226, 508], [1250, 604], [70, 604]], yTop: 508, yBot: 604, wind: 0.35, lightX: 1130,
    spawns: { quay: [130, 546, 1] },
    hotspots: [
      { id: 'bell', name: 'Bronze Tide-Bell', hit: [536, 150, 208, 210], stand: [598, 544] },
      { id: 'bench', name: "Clockmaker's Workbench", hit: [96, 380, 370, 130], stand: [300, 528], verb: (s) => (hasFlag(s, 'tookOil') ? 'inspect' : 'take'), item: 'oil', act: take('oil', 'tookOil', "I take the lamp-oil flask. Tamsin's label says DO NOT DRINK. I wasn't going to.") },
      { id: 'chest', name: 'Sea-Chest', hit: [764, 470, 176, 110], stand: [850, 594] },
      { id: 'rack', name: 'Resonance Rack', hit: [146, 186, 186, 196], stand: [240, 528], verb: (s) => (hasFlag(s, 'tookFork') ? 'inspect' : 'take'), item: 'fork', act: take('fork', 'tookFork', "I take the tuning fork. It's stamped TIDE-BELL, and it hums when my thumb leaves it.") },
      { id: 'chalk', name: "Apprentice's Chalk Notes", hit: [788, 192, 172, 168], stand: [872, 528], verb: 'read', focus: [946, 212] },
      { id: 'forge', name: 'Forge', hit: [1008, 150, 272, 340], stand: [1040, 584] },
      { id: 'fdoor', name: 'Way Out to the Quay', hit: [8, 268, 90, 220], stand: [124, 544], verb: 'go', exit: { to: 'quay' } },
    ],
  },
  cistern: {
    name: 'Sunken Cistern & Prism Vault', sub: 'under the quay, where the tide keeps its own counsel',
    walk: [[40, 540], [1240, 540], [1262, 604], [40, 604]], yTop: 540, yBot: 604, wind: 0.6, lightX: 58,
    spawns: { quay: [156, 584, 1] },
    hotspots: [
      { id: 'mural', name: 'Carved Story Mural', hit: [360, 196, 520, 138], stand: [620, 556], verb: 'read', focus: [620, 204] },
      { id: 'valve', name: 'Corroded Tide Valve', hit: [112, 292, 76, 76], stand: [150, 556] },
      { id: 'mirror0', name: 'Gull Mirror', hit: [322, 380, 76, 112], stand: [280, 564], verb: 'turn', act: turn(0), focus: [360, 378] },
      { id: 'mirror1', name: 'Anchor Mirror', hit: [602, 354, 76, 112], stand: [576, 562], verb: 'turn', act: turn(1), focus: [640, 352] },
      { id: 'mirror2', name: 'Moon Mirror', hit: [882, 380, 76, 112], stand: [856, 562], verb: 'turn', act: turn(2), focus: [920, 378] },
      { id: 'vault', name: 'Prism Vault', hit: [945, 230, 140, 140], stand: [960, 560], focus: [1015, 232], verb: (s) => (hasFlag(s, 'vaultOpen') && !hasFlag(s, 'tookPrism') ? 'take' : 'inspect'), item: 'prism', act: take('prism', 'tookPrism', 'I lift the Amber Prism. It is warm, and it weighs exactly what a small sun should.', (s) => hasFlag(s, 'vaultOpen')) },
      { id: 'satchel', name: "Drowned Surveyor's Satchel", hit: [1096, 556, 70, 52], stand: [1058, 594], verb: (s) => (hasFlag(s, 'drained') && !hasFlag(s, 'tookKey') ? 'take' : 'inspect'), item: 'key', act: take('key', 'tookKey', 'I take the key. It has been in the dark a long time.', (s) => hasFlag(s, 'drained')) },
      { id: 'cstairs', name: 'Steps to the Quay', hit: [0, 440, 122, 110], stand: [152, 584], verb: 'go', exit: { to: 'quay' } },
    ],
  },
  belfry: {
    name: 'Lantern Belfry', sub: 'the top of the Salt Clock',
    walk: [[90, 524], [1190, 524], [1220, 604], [90, 604]], yTop: 524, yBot: 604, wind: 0.9, lightX: 150,
    spawns: { quay: [150, 588, 1] },
    hotspots: [
      { id: 'cradle', name: 'Prism Cradle', hit: [614, 282, 52, 50], stand: [640, 576] },
      { id: 'escapement', name: 'Salt Clock Escapement', hit: [520, 250, 240, 270], stand: [516, 570] },
      { id: 'crank', name: 'Storm-Shutter Crank', hit: [1068, 392, 60, 76], stand: [1040, 570] },
      { id: 'glantern', name: 'The Great Lantern', hit: [92, 240, 116, 130], stand: [236, 570], focus: [150, 244] },
      { id: 'view', name: 'Veyra Harbor', hit: [210, 112, 270, 326], stand: [330, 544] },
      { id: 'bstairs', name: 'Stair to the Quay', hit: [0, 520, 120, 100], stand: [146, 592], verb: 'go', exit: { to: 'quay' } },
    ],
  },
};

export function hotspotAt(room, x, y) {
  return room.hotspots.find((h) => x >= h.hit[0] && x <= h.hit[0] + h.hit[2] && y >= h.hit[1] && y <= h.hit[1] + h.hit[3]) ?? null;
}
const verbOf = (hs, s) => (typeof hs.verb === 'function' ? hs.verb(s) : hs.verb ?? 'inspect');
/** The cursor's icon for a hotspot: 'walk' | 'inspect' | 'read' | 'take' | 'turn' | 'go' | 'talk'. */
export function verbKey(st, hs) { return hs ? (hs.talk ? 'talk' : verbOf(hs, st)) : 'walk'; }
/** The words the cursor shows for what a click here would do. */
export function verbFor(st, hs) {
  if (!hs) return st.held ? `Use ${ITEMS[st.held].name}` : 'Walk';
  if (hs.talk) return `Speak with ${hs.name}`;
  const verb = verbOf(hs, st);
  if (verb === 'go') return `Go: ${hs.name}`; // leaving a room never needs an empty hand
  if (st.held) return `Use ${ITEMS[st.held].name} on ${hs.name}`;
  if (verb === 'take') return `Take ${ITEMS[hs.item].name} from ${hs.name}`;
  return `${VERB[verb]}: ${hs.name}`;
}
/** Steps for a primary click on `hs`, optionally with an item in hand. */
export function interact(g, hs, item) {
  const s = g.state;
  if (hs.talk) return talk(g, s);
  if (hs.exit && verbOf(hs, s) === 'go') return [{ do: () => g.travel(hs.exit.to) }];
  if (item) return useItemOn(g, item, hs);
  return hs.act ? hs.act(g, s, hs) : look(g, s, hs);
}
/** Steps for looking at `hs`, whatever its primary action is (right-click, or the Inspect verb). */
export function inspect(g, hs) {
  return look(g, g.state, hs);
}
/** Move Maren into `to`, coming from room `from`; returns the lines to say on arrival. */
export function enterRoom(g, to, from) {
  const s = g.state, room = ROOMS[to], [x, y, face] = room.spawns[from] ?? room.spawns.start ?? room.spawns[Object.keys(room.spawns)[0]];
  s.room = to;
  g.maren.x = g.maren.tx = x;
  g.maren.y = g.maren.ty = y;
  g.maren.face = face;
  g.maren.moving = false;
  g.card = { name: room.name, sub: room.sub, t: 0 };
  const visits = (s.seen['@' + to] = (s.seen['@' + to] ?? 0) + 1);
  if (visits === 1) {
    return INTRO[to].map((text) => ({ say: 'note', text }));
  }
  if (to === 'cistern' && hasFlag(s, 'drained') && !s.seen['@drained']) {
    s.seen['@drained'] = 1;
    return [{ say: 'note', text: DRAINED }];
  }
  return visits === 2 || visits === 4 ? [{ say: 'note', text: REVISIT[to] }] : [];
}

// ---- scenery in motion
let mistSprite;
function mist(c, t, y0, n, a) {
  if (!mistSprite) {
    mistSprite = document.createElement('canvas');
    mistSprite.width = 640;
    mistSprite.height = 160;
    const m = mistSprite.getContext('2d'), r = makeRng(5);
    for (let i = 0; i < 26; i++) {
      const x = 60 + r() * 520, y = 50 + r() * 60, rad = 40 + r() * 70, gr = m.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, 'rgba(200,225,235,0.22)');
      gr.addColorStop(1, 'rgba(200,225,235,0)');
      m.fillStyle = gr;
      m.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  }
  c.save();
  c.globalAlpha = a;
  for (let i = 0; i < n; i++) {
    const x = ((t * (7 + i * 4) + i * 470) % (W + 640)) - 640;
    c.drawImage(mistSprite, x, y0 + i * 46 + Math.sin(t * 0.3 + i) * 8);
  }
  c.restore();
}
/** Dust motes (or spores) drifting through a light at (cx, cy) with radius rx, ry. */
function motes(c, t, cx, cy, rx, ry, col, n = 18) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const h = (k) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
    const x = cx + (h(1) * 2 - 1) * rx + Math.sin(t * 0.5 + i) * 12, y = cy + ((h(2) - t * 0.03 * (0.5 + h(3))) % 1 + 1) % 1 * ry;
    c.globalAlpha = 0.25 + 0.5 * Math.sin(t * 1.3 + i) ** 2;
    c.fillRect(x, y, 1.4 + h(4) * 1.6, 1.4 + h(4) * 1.6);
  }
  c.restore();
}
const flicker = (t, k = 1) => 0.86 + 0.14 * Math.sin(t * 9 * k) * Math.sin(t * 5.3 * k);
function gulls(c, t, n, col) {
  c.strokeStyle = col;
  c.lineWidth = 2;
  c.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = ((t * (16 + i * 7) + i * 420) % (W + 200)) - 100, y = 150 + i * 34 + Math.sin(t * 0.6 + i * 2) * 14, f = Math.sin(t * 4 + i) * 5;
    c.beginPath(); c.moveTo(x - 11, y - f); c.quadraticCurveTo(x - 5, y - 5, x, y); c.quadraticCurveTo(x + 5, y - 5, x + 11, y - f); c.stroke();
  }
}
function beam(c, s, t) {
  const pts = [CISTERN.eye, ...CISTERN.mirrors, CISTERN.vault];
  let k = 0;
  while (k < 3 && s.mirrors[k] === SOLUTION[k]) k++;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.lineCap = 'round';
  for (let i = 0; i <= k; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[i + 1], dim = i ? 1 : 0.5;
    c.strokeStyle = `rgba(140,255,236,${0.16 * dim})`;
    c.lineWidth = 16;
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
    c.strokeStyle = `rgba(220,255,250,${(0.5 + 0.2 * Math.sin(t * 6 + i)) * dim})`;
    c.lineWidth = 3.5;
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
  }
  c.restore();
  if (k === 3) glow(c, CISTERN.vault[0], CISTERN.vault[1], 90, '#b8fff2', 0.5, 'screen');
}

const BACK = {
  quay(c, g, s, t) {
    drawGate(c, hasFlag(s, 'sluiceOpen') && !hasFlag(s, 'dawn') ? 30 : 0);
    drawClockHands(c, QUAY.clock[0], QUAY.clock[1], QUAY.clock[2], Math.floor(s.clockMin / 60), s.clockMin % 60);
    drawSluiceWheel(c, s.wheelAng, !hasFlag(s, 'sluiceOpen'));
    if (!hasFlag(s, 'tookHandle')) {
      c.lineCap = 'round';
      c.strokeStyle = '#d0a04e';
      c.lineWidth = 5;
      c.beginPath(); c.moveTo(1094, 516); c.lineTo(1106, 498); c.lineTo(1118, 498); c.stroke();
      c.strokeStyle = '#4f9f8a';
      c.lineWidth = 7;
      c.beginPath(); c.moveTo(1114, 498); c.lineTo(1122, 498); c.stroke();
    }
    drawFlames(c, 972, 424, t, 1.1, 5);
    if (t % 3.2 < 0.5) glow(c, 1240, 292, 50, '#fff0b0', 0.6, 'screen');
    if (hasFlag(s, 'dawn')) {
      // the morning after: first light over the harbor, the same quay in a warmer key
      c.fillStyle = 'rgba(255,186,128,0.2)';
      c.fillRect(0, 0, W, H);
      glow(c, 760, 356, 520, '#ffd27a', 0.55, 'screen', 170);
    }
  },
  foundry(c, g, s, t) {
    drawBell(c, s.bellT > 0 ? Math.sin(t * 5.2) * 0.17 * Math.min(1, s.bellT / 2) : 0, hasFlag(s, 'clapperIn'));
    drawChestLid(c, hasFlag(s, 'chestOpen'));
    if (!hasFlag(s, 'tookOil')) drawFlask(c);
    if (!hasFlag(s, 'tookFork')) drawRackFork(c);
    drawFlames(c, 1130, 476, t, 1.7, 6);
  },
  cistern(c, g, s, t) {
    const [vx, vy] = CISTERN.valve;
    c.save();
    c.translate(vx, vy);
    c.rotate(hasFlag(s, 'valveOpen') ? 1.1 : 0);
    c.strokeStyle = hasFlag(s, 'valveOpen') ? '#c9994a' : '#5f8f80';
    c.lineWidth = 6;
    c.beginPath(); c.arc(0, 0, 28, 0, TAU); c.stroke();
    c.lineWidth = 4;
    for (let i = 0; i < 4; i++) { const a = (i * TAU) / 4; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * 27, Math.sin(a) * 27); c.stroke(); }
    c.restore();
    const lit = s.mirrors.map((v, i) => v === SOLUTION[i]);
    if (hasFlag(s, 'drained')) {
      CISTERN.mirrors.forEach((_, i) => drawMirror(c, i, s.mirrors[i], lit[i]));
      glow(c, CISTERN.eye[0], CISTERN.eye[1], 60 + Math.sin(t * 2) * 8, '#d8fff6', 0.7, 'screen', 22);
      beam(c, s, t);
    } else {
      c.save();
      c.beginPath(); c.rect(0, 0, W, 452); c.clip();
      CISTERN.mirrors.forEach((_, i) => drawMirror(c, i, s.mirrors[i], false));
      c.restore();
      c.save();
      c.globalAlpha = 0.35;
      c.beginPath(); c.rect(0, 452, W, H); c.clip();
      CISTERN.mirrors.forEach((_, i) => drawMirror(c, i, s.mirrors[i], false));
      c.restore();
    }
    drawVault(c, s.vault, t, !hasFlag(s, 'tookPrism'));
  },
  belfry(c, g, s, t) {
    drawShutter(c, -1, s.shutter);
    drawShutter(c, 1, s.shutter);
    drawGreatLens(c, t, s.shutter > 0.5);
    drawGreatWheel(c, hasFlag(s, 'running') ? t * 0.8 : 0, hasFlag(s, 'anchorIn'), hasFlag(s, 'prismIn'), t, hasFlag(s, 'running'), hasFlag(s, 'shuttersOpen'));
    drawCrank(c, s.crankAng, hasFlag(s, 'shuttersOpen'));
  },
};
const FRONT = {
  quay(c, g, s, t) {
    const f = flicker(t);
    glow(c, 972, 424, 150 * f, '#ff8a2a', 0.3, 'screen');
    glow(c, 778, 300, 60, '#ffd98a', 0.4 * f, 'screen');
    glow(c, 615, 356, 46, '#ffd98a', 0.35 * flicker(t, 1.3), 'screen');
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 12; i++) {
      const age = ((t * 0.35 + i / 12) % 1 + 1) % 1;
      c.fillStyle = `rgba(255,170,70,${(1 - age) * 0.8})`;
      c.fillRect(972 + Math.sin(t * 2 + i * 1.7) * 16 * (1 + age), 420 - age * 110, 2, 2);
    }
    c.fillStyle = 'rgba(216,243,234,0.22)';
    for (let i = 0; i < 14; i++) c.fillRect(700 + Math.sin(t * 0.7 + i * 1.7) * 44, 372 + i * 6, 30 + 20 * Math.sin(t + i), 1.5);
    c.restore();
    mist(c, t, 330, 3, 0.55);
    motes(c, t, 778, 330, 110, 190, '#ffe6b0');
    motes(c, t, 972, 440, 120, 150, '#ffd9a0', 12);
    gulls(c, t, 2, 'rgba(214,232,236,0.5)');
  },
  foundry(c, g, s, t) {
    const f = flicker(t);
    glow(c, 1130, 440, 260 * f, '#ff7a22', 0.22, 'screen');
    glow(c, 300, 418, 70, '#ffd98a', 0.35 * flicker(t, 1.2), 'screen');
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 10; i++) {
      const age = ((t * 0.4 + i / 10) % 1 + 1) % 1;
      c.fillStyle = `rgba(255,190,90,${(1 - age) * 0.9})`;
      c.fillRect(1130 + Math.sin(t * 3 + i * 2.3) * 50 * age, 470 - age * 150, 2, 2);
    }
    c.restore();
    motes(c, t, 1000, 300, 220, 300, '#ffd9a0', 22);
    motes(c, t, 300, 380, 120, 140, '#ffe6b0', 10);
  },
  cistern(c, g, s, t) {
    if (!hasFlag(s, 'drained')) {
      const m = g.maren;
      c.fillStyle = 'rgba(27,111,126,0.62)';
      c.fillRect(m.x - 70, m.y - 56 * m.scale, 140, 70);
      c.fillStyle = 'rgba(216,255,246,0.5)';
      c.fillRect(m.x - 46, m.y - 56 * m.scale + Math.sin(t * 3) * 1.5, 92, 1.5);
      mist(c, t, 430, 2, 0.5);
    } else {
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.fillStyle = 'rgba(180,255,240,0.16)';
      for (let i = 0; i < 16; i++) c.fillRect(350 + Math.sin(t * 0.8 + i * 2.1) * 280, 470 + (i % 4) * 14 + Math.sin(t + i) * 3, 40 + 30 * Math.sin(t * 1.1 + i), 1.5);
      c.restore();
    }
    motes(c, t, 640, 430, 420, 220, '#a8fff0', 26);
  },
  belfry(c, g, s, t) {
    if (hasFlag(s, 'dawn')) {
      gulls(c, t, 4, 'rgba(255,240,210,0.8)');
      motes(c, t, 640, 320, 420, 260, '#ffe6b0', 22);
    } else {
      const flash = Math.max(0, Math.sin(t * 0.9) ** 40, Math.sin(t * 1.37 + 2) ** 60);
      c.save();
      c.beginPath(); c.rect(196, 100, 888, 346); c.clip();
      if (flash > 0.02) { c.fillStyle = `rgba(150,185,255,${flash * 0.24})`; c.fillRect(196, 100, 888, 346); }
      c.strokeStyle = 'rgba(190,214,236,0.3)';
      c.lineWidth = 1.2;
      c.beginPath();
      for (let i = 0; i < 70; i++) {
        const x = 196 + ((i * 97 + t * 260) % 900), y = 100 + ((i * 53 + t * 900) % 346);
        c.moveTo(x, y);
        c.lineTo(x - 5, y + 18);
      }
      c.stroke();
      c.restore();
      motes(c, t, 150, 300, 120, 200, '#ffe6b0', 12);
    }
  },
};
/** Draw the current room: `front` false for the backdrop and what stands behind the figures, true for what is in front. */
export function drawRoom(c, g, t, front) {
  const s = g.state;
  if (front) {
    FRONT[s.room](c, g, s, t);
    const m = g.maren;
    glow(c, m.x - m.face * 6, m.y - 86 * m.scale, 110 * m.scale, '#ffb85a', 0.34 * flicker(t, 0.7), 'screen');
  } else {
    c.drawImage(paintRoom(s.room, s), 0, 0);
    BACK[s.room](c, g, s, t);
  }
}
