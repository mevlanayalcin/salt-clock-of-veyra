// inventory.js — the seven story items, their illustrated icons, and the item-on-hotspot handlers.
// Every handler is grounded in something the player has read or been told; wrong items get a reply, never a penalty.
import { hasFlag, setFlag, remember, addItem, dropItem } from './state.js';
import { ENDING } from './dialogue.js';
import { glow, TAU } from './painter.js';

export const ITEMS = {
  winch: { name: 'Brass Winch Handle', desc: 'A square-socketed crank, green at the grip. It fits exactly one thing on this quay. That I know of.' },
  oil: { name: 'Lamp Oil', desc: "A flask of whale-oil, stoppered with wax. The label says DO NOT DRINK, which is how I know it's Tamsin's." },
  fork: { name: 'Brass Tuning Fork', desc: 'Stamped TIDE-BELL. It hums when my thumb leaves it.' },
  key: { name: "Surveyor's Chest Key", desc: "Dredged from a dead man's satchel. Still cold." },
  clapper: { name: 'Bronze Clapper', desc: "The Tide-Bell's missing tongue. Heavier than it looks, and it looks heavy." },
  anchor: { name: 'Escapement Anchor', desc: 'A bronze pallet fork, polished bright where it used to tick.' },
  prism: { name: 'Amber Prism', desc: 'The heart of the Salt Clock. It holds the light the way a cup holds water.' },
};
export const WRONG = {
  winch: 'No square socket here. I would have noticed.',
  oil: 'Oiling that would be a waste of a good lamp.',
  fork: 'It hums, but nothing here hums back.',
  key: "This lock wants a different key, and I don't have it.",
  clapper: 'It would only dent something.',
  anchor: "It's machined to one wheel in all Veyra, and this isn't it.",
  prism: 'The prism wants a cradle, not that.',
};

/** Steps that follow once both the gate wheel and the air-valve are open: the cistern drains. */
function drain(g, s, first) {
  return [
    { say: 'maren', text: first },
    { do: () => { setFlag(s, 'drained'); remember(s, 'solved', 'cistern'); g.audio.drain(); g.wipe(); } },
  ];
}
/** The ending, decided when the step runs: it needs the anchor, the prism and the open shutters all in place. */
function finale(g, s) {
  return [{
    do: () => (hasFlag(s, 'ended') || !(hasFlag(s, 'anchorIn') && hasFlag(s, 'prismIn') && hasFlag(s, 'shuttersOpen')) ? [] : [
      { do: () => { setFlag(s, 'ended'); setFlag(s, 'running'); g.audio.dawn(); } },
      ...ENDING.slice(0, -1).map((text, i) => ({ say: i === 4 ? 'orlov' : i === 5 ? 'maren' : 'note', text })),
      { do: () => { setFlag(s, 'dawn'); dropItem(s, 'prism'); g.audio.scene('dawn'); } },
      { say: 'note', text: ENDING[ENDING.length - 1] },
      { do: () => g.finale() },
    ]),
  }];
}
const HANDLERS = {
  'winch:sluice': (g, s) => (hasFlag(s, 'sluiceOpen') ? [{ say: 'maren', text: 'The pin is out and the gate is up. The handle has done all it can here.' }] : [
    { do: () => { setFlag(s, 'sluiceOpen'); remember(s, 'solved', 'sluice'); g.audio.click(); g.spin = 1.6; } },
    { say: 'maren', text: 'The handle seats on the bolt. One turn, two, and the pin comes out with a crack like a knuckle.' },
    ...(hasFlag(s, 'valveOpen') ? drain(g, s, 'The gate groans up, and this time the whole cistern goes with it. Somewhere below, a hundred years of water lets go.')
      : [{ say: 'maren', text: "The gate groans up a hand's breadth, and the water doesn't move. The cistern is a bottle with its thumb on it. No air in, no water out." }]),
  ]),
  'oil:valve': (g, s) => [
    { do: () => { setFlag(s, 'valveOpen'); remember(s, 'solved', 'valve'); dropItem(s, 'oil'); g.audio.click(); } },
    { say: 'maren', text: 'Oil, then patience. The green crust gives. The valve turns.' },
    ...(hasFlag(s, 'sluiceOpen') ? drain(g, s, 'Air hisses in, and the water goes out with a roar. The tide-pool is left glowing on the stones.')
      : [{ say: 'maren', text: 'Air hisses into the cistern. The water wants to move, but the gate above is still shut.' }]),
  ],
  'key:chest': (g, s) => [
    { do: () => { setFlag(s, 'chestOpen'); remember(s, 'solved', 'chest'); dropItem(s, 'key'); addItem(s, 'clapper'); addItem(s, 'anchor'); g.audio.click(); g.audio.chime(); } },
    { say: 'maren', text: "The surveyor's key turns like it has been turning every night. The chest opens on camphor and bronze." },
    { say: 'maren', text: "Inside: the Tide-Bell's clapper, and the escapement anchor, wrapped in oilcloth. Anselm kept the heart of everything under one lock." },
  ],
  'clapper:bell': (g, s) => [
    { do: () => { setFlag(s, 'clapperIn'); remember(s, 'solved', 'clapper'); dropItem(s, 'clapper'); g.audio.clank(); } },
    { say: 'maren', text: 'I hang the clapper in the bell. It swings once and waits. Now it has a voice, if it can find the note.' },
  ],
  'fork:bell': (g, s) => (hasFlag(s, 'clapperIn') ? [
    { do: () => { setFlag(s, 'bellRung'); setFlag(s, 'lockOpen'); remember(s, 'solved', 'bell'); s.bellT = 9; g.audio.bell(); } },
    { say: 'maren', text: "I set the fork to the lip. The hum finds the bell's true note, the crack seems to close its mouth, and the bell rings: one deep note that walks out over the harbor." },
    { say: 'note', text: 'Far up the tower, an old lock lets go.' },
    { do: () => dropItem(s, 'fork') },
  ] : [{ say: 'maren', text: 'The fork hums against the lip and the bell shivers, but with no clapper it only sighs.' }]),
  'anchor:escapement': (g, s) => [
    { do: () => { setFlag(s, 'anchorIn'); remember(s, 'solved', 'anchor'); dropItem(s, 'anchor'); g.audio.click(); g.audio.chime(); } },
    { say: 'maren', text: 'The anchor drops into its pivot with a click I feel in my wrists. The wheel leans on it, held.' },
    ...finale(g, s),
  ],
  'winch:crank': (g, s) => (hasFlag(s, 'shuttersOpen') ? [{ say: 'maren', text: 'The shutters are up. The crank turns easy now.' }] : [
    { do: () => { setFlag(s, 'shuttersOpen'); remember(s, 'solved', 'shutters'); g.audio.crank(); } },
    { say: 'maren', text: 'The handle seats in the crank like a key in a lock. I haul. The storm shutters go up, and the whole harbor comes into the room.' },
    ...finale(g, s),
  ]),
  'prism:cradle': (g, s) => (hasFlag(s, 'prismIn') ? [{ say: 'maren', text: 'The prism is in the cradle. It wants the light.' }] : [
    { do: () => { setFlag(s, 'prismIn'); remember(s, 'solved', 'prism'); g.audio.prism(); } },
    ...(!hasFlag(s, 'anchorIn') ? [{ say: 'maren', text: 'The prism sits in the cradle, dark. With no anchor to hold the wheel, there is nothing for the light to do.' }]
      : !hasFlag(s, 'shuttersOpen') ? [{ say: 'maren', text: 'The prism sits in the cradle, dark. No light to catch. The shutters, Maren.' }]
        : [{ say: 'maren', text: 'The Amber Prism drops into the cradle like a word into a sentence.' }, ...finale(g, s)]),
  ]),
};
/** Steps for using `item` on hotspot `hs`: the story handler if there is one, else a gentle refusal. */
export function useItemOn(game, item, hs) {
  const fn = HANDLERS[`${item}:${hs.id}`];
  return fn ? fn(game, game.state) : [{ say: 'maren', text: WRONG[item] }];
}

// ---- illustrated icons
// Metal is painted as burnished brass: a gold gradient body, a thin dark edge for contrast against the
// dark inventory slots, an ivory gleam along the upper side, and a soft warm halo behind.
const brass = (c, x0, y0, x1, y1) => {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, '#fbe39e');
  g.addColorStop(0.5, '#dfa23e');
  g.addColorStop(1, '#8c591a');
  return g;
};
/** A brass bar drawn along a path. */
function bar(c, path, w, gleam = 0.18) {
  c.lineCap = c.lineJoin = 'round';
  c.strokeStyle = '#1a130b';
  c.lineWidth = w + 3.5;
  path();
  c.stroke();
  c.strokeStyle = brass(c, -22, -26, 22, 26);
  c.lineWidth = w;
  path();
  c.stroke();
  c.save();
  c.translate(-w * gleam, -w * gleam);
  c.strokeStyle = 'rgba(255,246,214,0.9)';
  c.lineWidth = Math.max(1.3, w * 0.22);
  path();
  c.stroke();
  c.restore();
}
/** A filled brass plate with a thin dark edge. */
function plate(c, path, x0, y0, x1, y1) {
  c.fillStyle = brass(c, x0, y0, x1, y1);
  path();
  c.fill();
  c.strokeStyle = '#1a130b';
  c.lineWidth = 2;
  c.lineJoin = 'round';
  path();
  c.stroke();
}
function ring(c, x, y, r, w) {
  c.lineCap = 'round';
  c.strokeStyle = '#1a130b';
  c.lineWidth = w + 3.5;
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
  c.strokeStyle = brass(c, x - r, y - r, x + r, y + r);
  c.lineWidth = w;
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
  c.strokeStyle = 'rgba(255,246,214,0.9)';
  c.lineWidth = 1.4;
  c.beginPath(); c.arc(x, y, r + w * 0.18, -2.7, -1.3); c.stroke();
}
function boss(c, x, y, r) {
  const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, 1, x, y, r);
  g.addColorStop(0, '#fff6d6');
  g.addColorStop(0.35, '#fbe39e');
  g.addColorStop(0.7, '#dfa23e');
  g.addColorStop(1, '#8c591a');
  c.fillStyle = g;
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  c.strokeStyle = '#1a130b';
  c.lineWidth = 2;
  c.stroke();
}
/** Draw an item's icon centred on (x, y); `s` scales the 60-pixel icon. */
export function drawItemIcon(c, id, x, y, s = 1) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  if (id === 'winch') {
    glow(c, 0, 2, 36, '#ffb040', 0.32, 'screen');
    bar(c, () => { c.beginPath(); c.moveTo(-10, 17); c.lineTo(11, 17); c.lineTo(11, -13); c.lineTo(24, -13); }, 10);
    plate(c, () => { c.beginPath(); c.roundRect(-29, 4, 24, 26, 5); }, -29, 4, -5, 30);
    c.fillStyle = '#1a130b';
    c.fillRect(-21, 12, 8, 10);
    c.fillStyle = 'rgba(255,246,214,0.9)';
    c.fillRect(-26, 7, 13, 2.4);
    c.lineCap = 'round';
    c.strokeStyle = '#1a130b';
    c.lineWidth = 15;
    c.beginPath(); c.moveTo(17, -13); c.lineTo(26, -13); c.stroke();
    c.strokeStyle = '#7fe0c4';
    c.lineWidth = 11.5;
    c.beginPath(); c.moveTo(17, -13); c.lineTo(26, -13); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.75)';
    c.lineWidth = 2.5;
    c.beginPath(); c.moveTo(17, -16.5); c.lineTo(25, -16.5); c.stroke();
  } else if (id === 'oil') {
    glow(c, 0, 4, 32, '#ffb040', 0.26, 'screen');
    c.fillStyle = '#1a130b';
    c.beginPath(); c.moveTo(-8, -24); c.lineTo(8, -24); c.lineTo(8, -10); c.lineTo(19, 5); c.lineTo(14, 25); c.lineTo(-14, 25); c.lineTo(-19, 5); c.lineTo(-8, -10); c.closePath(); c.fill();
    const g = c.createLinearGradient(-14, -20, 14, 22);
    g.addColorStop(0, '#ffe9a8');
    g.addColorStop(0.5, '#f0b648');
    g.addColorStop(1, '#c47a1e');
    c.fillStyle = g;
    c.beginPath(); c.moveTo(-5, -22); c.lineTo(5, -22); c.lineTo(5, -9); c.lineTo(15, 6); c.lineTo(11, 22); c.lineTo(-11, 22); c.lineTo(-15, 6); c.lineTo(-5, -9); c.closePath(); c.fill();
    c.fillStyle = '#fff6d6';
    c.fillRect(-9, 4, 3, 13);
    c.fillStyle = '#7a5234';
    c.fillRect(-6, -28, 12, 7);
  } else if (id === 'fork') {
    glow(c, 0, 2, 36, '#ffb040', 0.32, 'screen');
    bar(c, () => { c.beginPath(); c.moveTo(0, -22); c.lineTo(0, -5); c.moveTo(-11, -5); c.lineTo(11, -5); c.moveTo(-11, -5); c.lineTo(-11, 25); c.moveTo(11, -5); c.lineTo(11, 25); }, 6.5);
    ring(c, 0, -25, 4, 3.5);
  } else if (id === 'key') {
    glow(c, 0, 0, 36, '#ffb040', 0.32, 'screen');
    bar(c, () => { c.beginPath(); c.moveTo(-5, 0); c.lineTo(25, 0); c.moveTo(17, 0); c.lineTo(17, 10); c.moveTo(24, 0); c.lineTo(24, 8); }, 6);
    ring(c, -16, 0, 9.5, 5.5);
  } else if (id === 'clapper') {
    glow(c, 0, 6, 36, '#ffb040', 0.32, 'screen');
    bar(c, () => { c.beginPath(); c.moveTo(0, -17); c.lineTo(0, 5); }, 6, 0.2);
    ring(c, 0, -23, 4.5, 3.5);
    boss(c, 0, 15, 14);
  } else if (id === 'anchor') {
    glow(c, 0, 2, 36, '#ffb040', 0.32, 'screen');
    bar(c, () => { c.beginPath(); c.moveTo(-24, 17); c.quadraticCurveTo(-22, -12, 0, -15); c.quadraticCurveTo(22, -12, 24, 17); }, 8);
    plate(c, () => { c.beginPath(); c.roundRect(-31, 13, 14, 13, 3); c.roundRect(17, 13, 14, 13, 3); }, -31, 12, 31, 27);
    boss(c, 0, -15, 8.5);
    c.fillStyle = '#1a130b';
    c.beginPath(); c.arc(0, -15, 2.6, 0, TAU); c.fill();
  } else if (id === 'prism') {
    glow(c, 0, 0, 42, '#ffb040', 0.5, 'screen');
    const p = () => { c.beginPath(); c.moveTo(0, -27); c.lineTo(15, -13); c.lineTo(11, 16); c.lineTo(0, 27); c.lineTo(-11, 16); c.lineTo(-15, -13); c.closePath(); };
    c.strokeStyle = '#1a130b';
    c.lineWidth = 5;
    c.lineJoin = 'round';
    p();
    c.stroke();
    c.fillStyle = '#ffb648';
    p();
    c.fill();
    c.fillStyle = '#fff3c8';
    c.beginPath(); c.moveTo(-10, -12); c.lineTo(-2, -22); c.lineTo(-2, 12); c.lineTo(-8, 10); c.closePath(); c.fill();
    c.fillStyle = '#d9822a';
    c.beginPath(); c.moveTo(2, -22); c.lineTo(11, -12); c.lineTo(8, 14); c.lineTo(2, 20); c.closePath(); c.fill();
  }
  c.restore();
}
