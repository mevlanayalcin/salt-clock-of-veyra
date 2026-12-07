// Full-playthrough acceptance test: plays The Salt Clock of Veyra to the ending in headless Chrome,
// once with the mouse and once with the keyboard alone, checking story state and Orlov's memory at every step.
import { fileURLToPath } from 'node:url';
import { openGame } from './cdp.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const TOPICS = ['clock', 'gate', 'bell', 'cistern', 'harbor', 'hint', 'bye'];
let failed = 0;
const ok = (name, cond, detail = '') => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); if (!cond) failed++; };

function driver(page, mode) {
  const ev = (x) => page.eval(x);
  const has = (flag) => ev(`!!veyra.state.flags[${JSON.stringify(flag)}]`);
  const inv = (id) => ev(`veyra.state.inv.includes(${JSON.stringify(id)})`);
  const lines = [];
  const idle = () => page.waitFor('!veyra.maren.moving && veyra.fade === 0', { timeout: 40000 });
  const skip = async () => {
    let last = '';
    for (let i = 0; i < 800 && (await ev('veyra.busy && !veyra.choices')); i++) {
      const text = await ev('veyra.plate ? veyra.plate.text : ""');
      if (text && text !== last) { lines.push(text); last = text; }
      await page.key(' ');
      await page.sleep(25);
    }
  };
  let last = 'start';
  // wait for the walk and any fade, read every line as it appears, repeat until the game is idle
  const settle = async () => {
    for (let i = 0; i < 40; i++) {
      await idle();
      await skip();
      if (await ev('!veyra.busy || !!veyra.choices')) return;
    }
  };
  const act = async (id, { item = null, look = false } = {}) => {
    last = `${id}${item ? ':' + item : ''}${look ? ' (look)' : ''}`;
    if (item) {
      const i = await ev(`veyra.state.inv.indexOf(${JSON.stringify(item)})`);
      if (i < 0) throw new Error(`not carrying ${item}`);
      if (mode === 'mouse') { const u = await ev('veyra.ui'); await page.click(u.SLOT_X + i * u.SLOT_STEP + u.SLOT / 2, u.SLOT_Y + u.SLOT / 2); }
      else await page.key(String(i + 1));
      await page.sleep(40);
    }
    if (mode === 'mouse') {
      const [x, y] = await ev(`(() => { const h = veyra.rooms[veyra.state.room].hotspots.find((h) => h.id === ${JSON.stringify(id)}); return [h.hit[0] + h.hit[2] / 2, h.hit[1] + h.hit[3] / 2]; })()`);
      await page.click(x, y, { button: look ? 'right' : 'left' });
    } else {
      for (let i = 0; i < 24 && (await ev('veyra.focus && veyra.focus.id')) !== id; i++) await page.key('Tab');
      if ((await ev('veyra.focus && veyra.focus.id')) !== id) throw new Error(`cannot focus ${id}`);
      await page.key('Enter');
    }
    await page.sleep(80);
    await settle();
  };
  const talk = async (topic) => {
    const i = TOPICS.indexOf(topic);
    if (mode === 'mouse') await page.click(430, (await ev('veyra.choiceY')) + i * 36 + 17);
    else await page.key(String(i + 1));
    await page.sleep(60);
    await settle();
  };
  const said = (s) => lines.some((t) => t.includes(s));

  return {
    lines, has, inv, said, act, talk, idle, skip,
    get last() { return last; },
    async play() {
      if (mode === 'mouse') await page.click(640, 420); else await page.key('Enter');
      await page.sleep(100);
      await settle();
      ok('title screen starts the story', (await ev('veyra.mode')) === 'play' && (await ev('veyra.state.room')) === 'quay');
      // ---- Tide-Gate Quay
      await act('clock');
      ok('inspecting the clock is remembered', await ev(`veyra.state.ledger.inspected.includes('clock') && veyra.state.seen.clock === 1`));
      await act('orlov');
      ok('Orlov greets Maren for the first time', said('tick from a tock'));
      await talk('gate');
      ok('Orlov points to the skiff winch', said("skiff's winch"));
      await talk('hint');
      ok('Orlov hints at the pinned wheel', said('sluice wheel'));
      await talk('bye');
      await idle();
      await act('skiff');
      ok('winch handle taken from the skiff', (await inv('winch')) && (await ev(`veyra.state.ledger.took.includes('winch')`)));
      await act('orlov');
      await talk('gate');
      ok('Orlov remembers the handle on her belt', said('handle on your belt'));
      await talk('bye');
      await idle();
      await act('sluice', { item: 'winch' });
      ok('sluice wheel unbolted, cistern still flooded', (await has('sluiceOpen')) && !(await has('drained')) && (await inv('winch')));
      ok('the bottle clue is given', said('bottle with its thumb'));
      await act('door');
      ok('tower door is tide-locked', (await ev('veyra.state.room')) === 'quay' && said('not listening'));
      await act('arch');
      ok('archway leads to the Bell-Foundry', (await ev('veyra.state.room')) === 'foundry');
      // ---- Bell-Foundry
      await act('chalk');
      ok('chalk notes read', (await ev('veyra.state.seen.chalk')) === 1);
      await act('bench');
      ok('lamp oil taken from the workbench', await inv('oil'));
      await act('rack');
      ok('tuning fork taken from the rack', await inv('fork'));
      await act('chest');
      ok('sea-chest is locked', !(await has('chestOpen')));
      await act('bell', { item: 'fork' });
      ok('fork alone only makes the bell sigh', !(await has('bellRung')) && said('only sighs'));
      await act('fdoor');
      await act('steps');
      ok('steps lead down to the flooded cistern', (await ev('veyra.state.room')) === 'cistern' && !(await has('drained')));
      // ---- Sunken Cistern
      await act('satchel');
      ok('satchel is out of reach under water', !(await has('tookKey')));
      await act('mirror0');
      ok('mirrors cannot turn under water', (await ev('veyra.state.mirrors[0]')) === 0);
      await act('valve', { item: 'oil' });
      ok('oiling the valve drains the cistern', (await has('drained')) && !(await inv('oil')));
      await act('mural');
      ok('mural read', (await ev('veyra.state.seen.mural')) === 1);
      await act('satchel');
      ok("surveyor's key taken", await inv('key'));
      await act('cstairs');
      await act('arch');
      await act('chest', { item: 'key' });
      ok('chest yields the clapper and the anchor', (await inv('clapper')) && (await inv('anchor')) && !(await inv('key')));
      await act('bell', { item: 'clapper' });
      ok('clapper fitted to the bell', await has('clapperIn'));
      await act('bell', { item: 'fork' });
      ok('true note rings and releases the tide-lock', (await has('bellRung')) && (await has('lockOpen')) && !(await inv('fork')));
      await act('fdoor');
      await act('door');
      ok('tower door now opens on the belfry', (await ev('veyra.state.room')) === 'belfry');
      // ---- back down for the prism
      await act('bstairs');
      await act('steps');
      for (const [i, n] of [[0, 1], [1, 2], [2, 2]]) for (let k = 0; k < n; k++) await act(`mirror${i}`);
      ok('mirrors set by the mural open the vault', (await has('vaultOpen')) && (await ev('veyra.state.mirrors.join()')) === '1,2,3');
      await act('vault');
      ok('amber prism taken', await inv('prism'));
      await act('cstairs');
      await act('door');
      await act('escapement', { item: 'anchor' });
      ok('anchor fitted, clock still dark', (await has('anchorIn')) && !(await has('ended')));
      await act('crank', { item: 'winch' });
      ok('shutters cranked open, clock still dark', (await has('shuttersOpen')) && !(await has('ended')));
      await act('cradle', { item: 'prism' });
      ok('seating the prism restarts the Salt Clock', (await has('ended')) && (await has('dawn')) && (await ev('veyra.mode')) === 'ending');
      await page.key('Enter');
      await page.sleep(300);
      const t0 = await ev('veyra.state.clockMin');
      await page.sleep(500);
      ok('the clock hands move again', (await ev('veyra.state.clockMin')) > t0);
    },
  };
}

for (const mode of ['mouse', 'keys']) {
  const { page, url, close } = await openGame(`${root}game`);
  let d;
  try {
    await page.waitFor('window.veyra && veyra.t > 0.2', { timeout: 20000, label: 'game boots' });
    d = driver(page, mode);
    await d.play();
    ok(`${mode}: no console errors`, page.errors.length === 0, page.errors.join(' | '));
    ok(`${mode}: no uncaught exceptions`, page.exceptions.length === 0, page.exceptions.join(' | '));
    const foreign = page.requests.filter((u) => !u.startsWith(url) && !u.startsWith('data:') && !u.startsWith('blob:'));
    ok(`${mode}: zero network requests beyond the game's own files`, foreign.length === 0 && page.requests.length <= 12, `${page.requests.length} local requests, ${foreign.length} foreign`);
  } catch (e) {
    const st = await page.eval('({room: veyra.state.room, busy: veyra.busy, moving: veyra.maren.moving, fade: veyra.fade, step: veyra.step && Object.keys(veyra.step), wait: veyra.wait, choices: !!veyra.choices, mode: veyra.mode})').catch(() => ({}));
    ok(`${mode}: playthrough completed`, false, `${e.message} @ ${d.last} ${JSON.stringify(st)}`);
    ok(`${mode}: errors so far`, page.errors.length === 0, page.errors.concat(page.exceptions).join(' | '));
  } finally {
    await close();
  }
}
console.log(failed ? `\n${failed} FAILED` : '\nall playthrough tests passed');
process.exit(failed ? 1 : 0);
