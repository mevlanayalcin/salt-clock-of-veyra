// Silhouette acceptance test: Maren and Warden Orlov must read clearly against every room, at full
// size and at contact-sheet thumbnail size. Contrast is measured between the actor's pixels and the
// ring of backdrop pixels just outside the silhouette.
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launch, serve } from './cdp.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = '/tmp/opencode/veyra-shots';
mkdirSync(out, { recursive: true });
const ROOMS = ['quay', 'foundry', 'cistern', 'belfry'];
let failed = 0;
const ok = (name, cond, detail = '') => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); if (!cond) failed++; };

const measure = `(name) => {
  const m = window.masks[name], a = window.actors[name];
  const run = (W, H) => {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d', { willReadFrequently: true });
    c.drawImage(window.bg, 0, 0, W, H);
    const comp = c.getImageData(0, 0, W, H).data;
    c.clearRect(0, 0, W, H); c.drawImage(window.clean, 0, 0, W, H);
    const back = c.getImageData(0, 0, W, H).data;
    c.clearRect(0, 0, W, H); c.drawImage(m, 0, 0, W, H);
    const al = c.getImageData(0, 0, W, H).data;
    const k = W / 1280;
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, n = 0, cr = 0, cg = 0, cb = 0, cl = 0, br = 0, bg2 = 0, bb = 0, bl = 0, bn = 0;
    const lum = (d, i) => d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (al[i + 3] > 90) { n++; cr += comp[i]; cg += comp[i + 1]; cb += comp[i + 2]; cl += lum(comp, i); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    }
    const pad = Math.round(26 * k);
    for (let y = Math.max(0, y0 - pad); y <= Math.min(H - 1, y1 + pad); y++) for (let x = Math.max(0, x0 - pad); x <= Math.min(W - 1, x1 + pad); x++) {
      const i = (y * W + x) * 4;
      if (al[i + 3] <= 20) { bn++; br += back[i]; bg2 += back[i + 1]; bb += back[i + 2]; bl += lum(back, i); }
    }
    if (!n || !bn) return null;
    const c1 = [cr / n, cg / n, cb / n], b1 = [br / bn, bg2 / bn, bb / bn];
    const dist = Math.hypot(c1[0] - b1[0], c1[1] - b1[1], c1[2] - b1[2]);
    const hi = Math.max(cl / n, bl / bn), lo = Math.min(cl / n, bl / bn);
    return { h: (y1 - y0 + 1) / k, w: (x1 - x0 + 1) / k, dist, ratio: (hi + 12) / (lo + 12), actor: c1.map(Math.round), back: b1.map(Math.round) };
  };
  return { full: run(1280, 720), thumb: run(320, 180), pose: a.pose, t: a.t };
}`;

const { server, url } = await serve(root);
const page = await launch();
try {
  for (const room of ROOMS) {
    for (const pose of ['0', '1']) {
      await page.goto(`${url}tools/preview-actors.html?room=${room}&pose=${pose}`);
      await page.waitFor('window.ready', { timeout: 20000, label: `actors render in ${room}` });
      // Orlov keeps to his brazier on the quay; Maren walks every room
      for (const name of room === 'quay' ? ['maren', 'orlov'] : ['maren']) {
        const m = await page.eval(`(${measure})(${JSON.stringify(name)})`);
        const tag = `${name} in ${room}${pose === '1' ? ' (posed)' : ''}`;
        ok(`${tag}: silhouette exists`, m.full && m.full.h > (name === 'maren' ? 150 : 170), m.full ? `${m.full.h.toFixed(0)}x${m.full.w.toFixed(0)}px` : 'none');
        if (!m.full) continue;
        ok(`${tag}: reads at full size`, m.full.ratio >= 1.6 || m.full.dist >= 55, `ratio ${m.full.ratio.toFixed(2)}, colour distance ${m.full.dist.toFixed(0)}, actor rgb(${m.full.actor}), backdrop rgb(${m.full.back})`);
        ok(`${tag}: reads at thumbnail size`, m.thumb.ratio >= 1.3 || m.thumb.dist >= 34, `ratio ${m.thumb.ratio.toFixed(2)}, colour distance ${m.thumb.dist.toFixed(0)}`);
      }
      await page.shot(`${out}/actors-${room}${pose === '1' ? '-posed' : ''}.png`, { format: 'png' });
    }
  }
  ok('no console errors', page.errors.length === 0, page.errors.join(' | '));
  ok('no exceptions', page.exceptions.length === 0, page.exceptions.join(' | '));
} catch (e) {
  ok('actor run completed', false, e.message);
} finally {
  await page.close();
  server.close();
}
console.log(failed ? `\n${failed} FAILED` : '\nall actor tests passed');
process.exit(failed ? 1 : 0);
