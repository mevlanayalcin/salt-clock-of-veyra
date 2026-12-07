// inventory.js — the seven story items, their illustrated icons, and the item-on-hotspot handlers.
// Every handler is grounded in something the player has read or been told; wrong items get a reply, never a penalty.
import { hasFlag, setFlag, remember, addItem, dropItem } from './state.js';
import { ENDING } from './dialogue.js';
import { glow } from './painter.js';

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
  'winch:sluice': (g, s) => [
    { do: () => { setFlag(s, 'sluiceOpen'); remember(s, 'solved', 'sluice'); g.audio.click(); g.spin = 1.6; } },
    { say: 'maren', text: 'The handle seats on the bolt. One turn, two, and the pin comes out with a crack like a knuckle.' },
    ...(hasFlag(s, 'valveOpen') ? drain(g, s, 'The gate groans up, and this time the whole cistern goes with it. Somewhere below, a hundred years of water lets go.')
      : [{ say: 'maren', text: "The gate groans up a hand's breadth, and the water doesn't move. The cistern is a bottle with its thumb on it. No air in, no water out." }]),
  ],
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
  'winch:crank': (g, s) => [
    { do: () => { setFlag(s, 'shuttersOpen'); remember(s, 'solved', 'shutters'); g.audio.crank(); } },
    { say: 'maren', text: 'The handle seats in the crank like a key in a lock. I haul. The storm shutters go up, and the whole harbor comes into the room.' },
    ...finale(g, s),
  ],
  'prism:cradle': (g, s) => [
    { do: () => { setFlag(s, 'prismIn'); remember(s, 'solved', 'prism'); g.audio.prism(); } },
    ...(!hasFlag(s, 'anchorIn') ? [{ say: 'maren', text: 'The prism sits in the cradle, dark. With no anchor to hold the wheel, there is nothing for the light to do.' }]
      : !hasFlag(s, 'shuttersOpen') ? [{ say: 'maren', text: 'The prism sits in the cradle, dark. No light to catch. The shutters, Maren.' }]
        : [{ say: 'maren', text: 'The Amber Prism drops into the cradle like a word into a sentence.' }, ...finale(g, s)]),
  ],
};
/** Steps for using `item` on hotspot `hs`: the story handler if there is one, else a gentle refusal. */
export function useItemOn(game, item, hs) {
  const fn = HANDLERS[`${item}:${hs.id}`];
  return fn ? fn(game, game.state) : [{ say: 'maren', text: WRONG[item] }];
}

// ------------------------------------------------------------------ illustrated icons
function outline(c, path, w, col) {
  c.lineCap = c.lineJoin = 'round';
  c.strokeStyle = '#17110c';
  c.lineWidth = w + 5;
  path();
  c.stroke();
  c.strokeStyle = col;
  c.lineWidth = w;
  path();
}
/** Draw an item's icon centred on (x, y); `s` scales the 56-pixel icon. */
export function drawItemIcon(c, id, x, y, s = 1) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  if (id === 'winch') {
    const arm = () => { c.beginPath(); c.moveTo(-12, 16); c.lineTo(10, 16); c.lineTo(10, -14); c.lineTo(24, -14); };
    outline(c, arm, 11, '#e6b866');
    c.fillStyle = '#17110c';
    c.beginPath(); c.roundRect(-29, 3, 24, 26, 5); c.fill();
    c.fillStyle = '#d9b25a';
    c.beginPath(); c.roundRect(-26, 6, 18, 20, 4); c.fill();
    c.fillStyle = '#17110c';
    c.fillRect(-21, 11, 8, 10);
    outline(c, () => { c.beginPath(); c.moveTo(16, -14); c.lineTo(26, -14); }, 12, '#6fd0b8');
  } else if (id === 'oil') {
    const body = () => { c.beginPath(); c.moveTo(-5, -22); c.lineTo(5, -22); c.lineTo(5, -9); c.lineTo(15, 6); c.lineTo(11, 22); c.lineTo(-11, 22); c.lineTo(-15, 6); c.lineTo(-5, -9); c.closePath(); };
    c.fillStyle = '#17110c';
    c.beginPath(); c.moveTo(-8, -24); c.lineTo(8, -24); c.lineTo(8, -10); c.lineTo(19, 5); c.lineTo(14, 25); c.lineTo(-14, 25); c.lineTo(-19, 5); c.lineTo(-8, -10); c.closePath(); c.fill();
    body();
    c.fillStyle = '#e8b24a';
    c.fill();
    c.fillStyle = '#fff0c0';
    c.fillRect(-9, 4, 3, 13);
    c.fillStyle = '#5a3b26';
    c.fillRect(-6, -28, 12, 7);
  } else if (id === 'fork') {
    const t = () => { c.beginPath(); c.moveTo(0, -25); c.lineTo(0, -6); c.moveTo(-10, -6); c.lineTo(10, -6); c.moveTo(-10, -6); c.lineTo(-10, 24); c.moveTo(10, -6); c.lineTo(10, 24); };
    outline(c, t, 6.5, '#e6b866');
    c.fillStyle = '#17110c';
    c.beginPath(); c.arc(0, -25, 5, 0, 6.3); c.fill();
  } else if (id === 'key') {
    const k = () => { c.beginPath(); c.arc(-15, 0, 9, 0, 6.3); c.moveTo(-6, 0); c.lineTo(24, 0); c.moveTo(16, 0); c.lineTo(16, 9); c.moveTo(23, 0); c.lineTo(23, 7); };
    outline(c, k, 6.5, '#e6c06a');
  } else if (id === 'clapper') {
    outline(c, () => { c.beginPath(); c.moveTo(0, -17); c.lineTo(0, 8); }, 6, '#b58a44');
    outline(c, () => { c.beginPath(); c.arc(0, -22, 5, 0, 6.3); }, 3, '#d0a04e');
    c.fillStyle = '#17110c';
    c.beginPath(); c.arc(0, 15, 15, 0, 6.3); c.fill();
    c.fillStyle = '#c9994a';
    c.beginPath(); c.arc(0, 15, 12, 0, 6.3); c.fill();
    c.fillStyle = '#fff0c0';
    c.beginPath(); c.arc(-4, 11, 3.5, 0, 6.3); c.fill();
  } else if (id === 'anchor') {
    const a = () => { c.beginPath(); c.moveTo(-24, 16); c.quadraticCurveTo(-22, -12, 0, -15); c.quadraticCurveTo(22, -12, 24, 16); };
    outline(c, a, 8, '#c9994a');
    c.fillStyle = '#17110c';
    c.fillRect(-30, 12, 13, 12);
    c.fillRect(17, 12, 13, 12);
    c.fillStyle = '#e6b866';
    c.fillRect(-27, 15, 7, 6);
    c.fillRect(20, 15, 7, 6);
    c.fillStyle = '#17110c';
    c.beginPath(); c.arc(0, -15, 9, 0, 6.3); c.fill();
    c.fillStyle = '#e6b866';
    c.beginPath(); c.arc(0, -15, 5.5, 0, 6.3); c.fill();
  } else if (id === 'prism') {
    glow(c, 0, 0, 40, '#ffb040', 0.5, 'screen');
    const p = () => { c.beginPath(); c.moveTo(0, -27); c.lineTo(15, -13); c.lineTo(11, 16); c.lineTo(0, 27); c.lineTo(-11, 16); c.lineTo(-15, -13); c.closePath(); };
    c.strokeStyle = '#17110c';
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
