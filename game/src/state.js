// state.js — story flags, the NPC memory ledger, and puzzle progression.

/** A fresh story: every flag false, nothing seen, nothing remembered. */
export function createState() {
  return {
    room: 'quay',
    flags: {},
    inv: [],
    held: null,
    seen: {},
    mirrors: [0, 0, 1],
    wheelAng: 0,
    crankAng: 0,
    shutter: 0,
    vault: 0,
    bellT: 0,
    clockMin: 250,
    ledger: { inspected: [], took: [], solved: [], asked: {}, talks: 0 },
  };
}
export function setFlag(st, key, value = true) { st.flags[key] = value; }
export function hasFlag(st, key) { return !!st.flags[key]; }

/** Warden Orlov's memory: 'inspected', 'took' or 'solved', by hotspot or item id. */
export function remember(st, kind, id) {
  const list = st.ledger[kind];
  if (!list.includes(id)) list.push(id);
}
export function recalls(st, kind, id) { return st.ledger[kind].includes(id); }

export function addItem(st, id) {
  if (!st.inv.includes(id)) st.inv.push(id);
  st.held = null;
}
export function dropItem(st, id) {
  st.inv = st.inv.filter((x) => x !== id);
  if (st.held === id) st.held = null;
}
/** Pick up or put back an item; returns the id now held, or null. */
export function toggleHold(st, id) {
  st.held = st.held === id || !st.inv.includes(id) ? null : id;
  return st.held;
}

/** The puzzle chain in order. Each step is done when its flag (or a later one) is set. */
export const STEPS = [
  { id: 'handle', flag: 'tookHandle', until: 'sluiceOpen' },
  { id: 'sluice', flag: 'sluiceOpen', until: 'sluiceOpen' },
  { id: 'oil', flag: 'tookOil', until: 'valveOpen' },
  { id: 'valve', flag: 'valveOpen', until: 'valveOpen' },
  { id: 'drained', flag: 'drained', until: 'drained' },
  { id: 'key', flag: 'tookKey', until: 'chestOpen' },
  { id: 'fork', flag: 'tookFork', until: 'bellRung' },
  { id: 'chest', flag: 'chestOpen', until: 'chestOpen' },
  { id: 'clapper', flag: 'clapperIn', until: 'clapperIn' },
  { id: 'bell', flag: 'bellRung', until: 'bellRung' },
  { id: 'vault', flag: 'vaultOpen', until: 'vaultOpen' },
  { id: 'prism', flag: 'tookPrism', until: 'tookPrism' },
  { id: 'anchor', flag: 'anchorIn', until: 'anchorIn' },
  { id: 'shutters', flag: 'shuttersOpen', until: 'shuttersOpen' },
  { id: 'prismIn', flag: 'prismIn', until: 'prismIn' },
];
/** Index of the first unfinished step, or -1 when the Salt Clock runs again. */
export function progress(st) {
  return STEPS.findIndex((s) => !hasFlag(st, s.flag) && !hasFlag(st, s.until));
}
