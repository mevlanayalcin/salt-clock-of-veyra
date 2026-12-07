// Plays the game with real mouse and keyboard input in headless Chrome and captures the four screenshots
// at the moments that show each room's puzzle. Output: screenshots/01..04 (JPEG, 1280x720).
import { mkdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openGame } from './cdp.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = `${root}screenshots`;
mkdirSync(out, { recursive: true });
const QUALITY = Number(process.env.SHOT_QUALITY ?? 84);
const { page, close } = await openGame(`${root}game`);
const ev = (x) => page.eval(x);
const idle = () => page.waitFor('!veyra.maren.moving && veyra.fade === 0', { timeout: 40000 });
const skip = async () => { for (let i = 0; i < 800 && (await ev('veyra.busy && !veyra.choices')); i++) { await page.key(' '); await page.sleep(25); } };
const settle = async () => { for (let i = 0; i < 40; i++) { await idle(); await skip(); if (await ev('!veyra.busy || !!veyra.choices')) return; } };
const centre = (id) => ev(`(() => { const h = veyra.rooms[veyra.state.room].hotspots.find((h) => h.id === ${JSON.stringify(id)}); return [h.hit[0] + h.hit[2] / 2, h.hit[1] + h.hit[3] / 2]; })()`);
const hold = async (item) => { const i = await ev(`veyra.state.inv.indexOf(${JSON.stringify(item)})`), u = await ev('veyra.ui'); if (i < 0) throw new Error(`not carrying ${item}`); await page.click(u.SLOT_X + i * u.SLOT_STEP + u.SLOT / 2, u.SLOT_Y + u.SLOT / 2); await page.sleep(40); };
const act = async (id, { item = null, at = null } = {}) => {
  if (item) await hold(item);
  const [x, y] = at ?? (await centre(id));
  await page.click(x, y);
  await page.sleep(80);
  await settle();
};
/** Pick a dialogue choice by its position in the menu. */
const choose = async (i) => { await settle(); await page.click(430, (await ev('veyra.choiceY')) + i * 36 + 17); await page.sleep(60); await settle(); };
const snap = async (name) => {
  await page.sleep(400);
  await page.shot(`${out}/${name}`, { format: 'jpeg', quality: QUALITY });
  const n = statSync(`${out}/${name}`).size;
  console.log(`${name}  ${n} bytes  ${n < 240 * 1024 ? 'OK' : 'TOO BIG'}`);
  if (n >= 240 * 1024) process.exitCode = 1;
};
/** Wait until a line that starts with `text` is fully typed on the plate. */
const line = (text) => page.waitFor(`veyra.plate && veyra.plate.text.startsWith(${JSON.stringify(text)}) && veyra.plate.shown >= veyra.plate.text.length`, { timeout: 30000, label: text });

try {
  await page.waitFor('window.veyra && veyra.t > 0.2');
  await page.click(640, 420);
  await page.sleep(100);
  await settle();

  // 01 — cover: three gleaming items in the strip, Orlov's memory-aware line on the plate, compass-star
  // glints on every hotspot, the cursor on the Salt Clock, Maren clear of the wheel and of Orlov
  await act('orlov');
  await choose(6);
  await act('skiff');
  await act('arch');
  await act('bench');
  await act('rack');
  await act('fdoor');
  await page.waitFor('!veyra.card', { timeout: 15000, label: 'room card fades' });
  await page.click(885, 407);
  await line("You've got the skiff's handle");
  await page.move(885, 420);
  await snap('01-quay-cover.jpg');
  await page.key(' ');
  await choose(6);
  await act('sluice', { item: 'winch' });

  // 02 — foundry: the fork on the bell, with the clapper fitted and three items in the strip
  await act('steps');
  await act('valve', { item: 'oil' });
  await act('satchel');
  await act('cstairs');
  await act('arch');
  await act('chest', { item: 'key' });
  await act('bell', { item: 'clapper' });
  await hold('fork');
  await page.click(720, 330);
  await line('I set the fork');
  await snap('02-foundry-puzzle.jpg');
  await settle();

  // 03 — cistern: the light travels on to the Anchor mirror, and Maren remembers the bell
  await act('fdoor');
  await act('steps');
  await act('mirror0');
  await act('mirror1');
  await page.click(640, 410);
  await line('The anchor mirror turns');
  await page.key(' ', { count: 2 });
  await line('The crystal catches');
  await page.move(650, 400);
  await snap('03-cistern-memory.jpg');
  await settle();
  await act('mirror2');
  await act('mirror2');
  await act('vault');

  // 04 — belfry: the prism goes into the cradle and the Salt Clock restarts
  await act('cstairs');
  await act('door');
  await act('escapement', { item: 'anchor' });
  await act('crank', { item: 'winch' });
  await hold('prism');
  await page.click(660, 310);
  await line('The Amber Prism drops');
  await page.key(' ', { count: 2 });
  await line('The prism catches');
  await snap('04-belfry-finale.jpg');
  await settle();
  console.log('ending reached:', await ev(`veyra.mode === 'ending' && !!veyra.state.flags.ended`));
  console.log('console errors:', page.errors.length, 'exceptions:', page.exceptions.length, 'requests:', page.requests.length);
  if (page.errors.length || page.exceptions.length) { console.log(page.errors, page.exceptions); process.exitCode = 1; }
} catch (e) {
  console.log('FAILED:', e.message, await ev('({room: veyra.state.room, busy: veyra.busy, inv: veyra.state.inv, mirrors: veyra.state.mirrors, seen: veyra.state.seen, plate: veyra.plate && veyra.plate.text, flags: veyra.state.flags})').catch(() => null));
  console.log(page.errors, page.exceptions);
  process.exitCode = 1;
} finally {
  await close();
}
