// UI smoke test: title, help, mute, item release, window resizing (letterbox), and rapid clicking
// during dialogue must all leave the game responsive and error-free.
import { fileURLToPath } from 'node:url';
import { openGame } from './cdp.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
let failed = 0;
const ok = (name, cond, detail = '') => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); if (!cond) failed++; };
const { page, close } = await openGame(`${root}game`);
const ev = (x) => page.eval(x);
try {
  await page.waitFor('window.veyra && veyra.t > 0.2');
  ok('title screen is up', (await ev('veyra.mode')) === 'title');
  await page.key('?');
  ok('help is ignored on the title screen', !(await ev('veyra.help')));
  await page.key('Enter');
  await page.sleep(150);
  for (let i = 0; i < 12; i++) { await page.key(' '); await page.sleep(25); }
  ok('Enter starts the story', (await ev('veyra.mode')) === 'play' && !(await ev('veyra.busy')));
  await page.key('?');
  ok('? opens help', await ev('veyra.help'));
  await page.click(640, 360);
  ok('a click closes help', !(await ev('veyra.help')));
  await page.key('m');
  ok('M mutes', await ev('veyra.audio.muted'));
  await page.key('m');
  ok('M unmutes', !(await ev('veyra.audio.muted')));

  // hold an item, then release it with Escape
  await page.click(1086 + 70, 520);
  await page.waitFor('veyra.state.inv.includes("winch")', { timeout: 20000, label: 'winch taken' });
  for (let i = 0; i < 12; i++) { await page.key(' '); await page.sleep(25); }
  await page.key('1');
  ok('number key holds the item', (await ev('veyra.state.held')) === 'winch');
  await page.key('Escape');
  ok('Escape puts it back', (await ev('veyra.state.held')) === null);

  // resizing: the canvas letterboxes and mouse coordinates still map to the right hotspot
  for (const [w, h] of [[1920, 1080], [800, 600], [1280, 720]]) {
    await page.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    await page.sleep(250);
    const r = await ev('(() => { const b = document.getElementById("stage").getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; })()');
    const k = r[2] / 1280;
    await page.move(r[0] + 445 * k, r[1] + 235 * k);
    await page.sleep(80);
    ok(`${w}x${h}: canvas letterboxed`, Math.abs(r[2] / r[3] - 16 / 9) < 0.01 && r[2] <= w + 1 && r[3] <= h + 1, `${r[2].toFixed(0)}x${r[3].toFixed(0)}`);
    ok(`${w}x${h}: cursor finds the clock`, (await ev('veyra.hover && veyra.hover.id')) === 'clock' && (await ev('veyra.tip')) === 'Inspect: The Salt Clock');
  }

  // hammer the mouse during a line of dialogue and during a walk: nothing may break
  await page.click(445, 235);
  for (let i = 0; i < 40; i++) { await page.click(200 + ((i * 137) % 900), 300 + ((i * 71) % 280), { button: i % 3 ? 'left' : 'right' }); await page.key(['Tab', ' ', '1', 'h', 'ArrowLeft', 'Escape'][i % 6]); }
  await page.sleep(300);
  for (let i = 0; i < 30 && (await ev('veyra.busy || veyra.maren.moving')); i++) { await page.key(' '); await page.sleep(60); }
  ok('rapid input leaves the game idle and in the quay', (await ev('veyra.state.room')) === 'quay' && !(await ev('veyra.busy')) && !(await ev('veyra.maren.moving')));
  ok('no console errors', page.errors.length === 0, page.errors.join(' | '));
  ok('no uncaught exceptions', page.exceptions.length === 0, page.exceptions.join(' | '));
} catch (e) {
  ok('ui run completed', false, e.message);
} finally {
  await close();
}
console.log(failed ? `\n${failed} FAILED` : '\nall ui tests passed');
process.exit(failed ? 1 : 0);
