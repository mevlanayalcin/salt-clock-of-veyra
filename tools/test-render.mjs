// Render acceptance test for painter.js: every room/state backdrop must be a textured painting, not a
// flat diagram. Also writes PNGs to /tmp/opencode/veyra-shots for visual inspection.
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launch, serve } from './cdp.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = '/tmp/opencode/veyra-shots';
mkdirSync(out, { recursive: true });
// per case: minimum share of warm and cool pixels, and of brush-texture edges
const CASES = {
  // (edge thresholds halved with the grain overlay: the art direction now asks for paper tooth, not noise)
  quay: { warm: 0.012, cool: 0.15, edges: 0.025 }, 'quay-open': { warm: 0.012, cool: 0.15, edges: 0.025 },
  foundry: { warm: 0.15, cool: 0, edges: 0.012 },
  'cistern-flooded': { warm: 0.002, cool: 0.3, edges: 0.015 }, 'cistern-drained': { warm: 0.002, cool: 0.3, edges: 0.015 },
  'belfry-storm': { warm: 0.012, cool: 0.15, edges: 0.016 }, 'belfry-dawn': { warm: 0.1, cool: 0, edges: 0.016 },
};
let failed = 0;
const ok = (name, cond, detail = '') => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); if (!cond) failed++; };

const { server, url } = await serve(root);
const page = await launch();
try {
  for (const [key, lim] of Object.entries(CASES)) {
    await page.goto(`${url}tools/preview.html?only=${key}`);
    await page.waitFor('window.ready', { timeout: 20000, label: `painter renders ${key}` });
    const s = await page.eval(`(() => {
      const cv = window.rooms[${JSON.stringify(key)}];
      if (!cv || cv.width !== 1280 || cv.height !== 720) return null;
      const d = cv.getContext('2d').getImageData(0, 0, 1280, 720).data;
      const lum = (i) => d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
      const colors = new Set();
      let warm = 0, cool = 0, sum = 0, n = 0, edges = 0;
      for (let y = 0; y < 720; y += 2) for (let x = 0; x < 1280; x += 2) {
        const i = (y * 1280 + x) * 4;
        colors.add((d[i] >> 2) << 12 | (d[i + 1] >> 2) << 6 | (d[i + 2] >> 2));
        const l = lum(i);
        sum += l; n++;
        if (d[i] > d[i + 2] + 35 && d[i] > 110) warm++;
        if (d[i + 2] > d[i] + 25) cool++;
        if (x + 2 < 1280 && Math.abs(l - lum(i + 8)) > 22) edges++;
      }
      let flat = 0, cells = 0;
      for (let cy = 0; cy < 720; cy += 32) for (let cx = 0; cx < 1280; cx += 32) {
        const i0 = (cy * 1280 + cx) * 4;
        let same = true;
        for (let y = cy; y < cy + 32 && same; y += 4) for (let x = cx; x < cx + 32; x += 4) {
          const i = (y * 1280 + x) * 4;
          if (d[i] !== d[i0] || d[i + 1] !== d[i0 + 1] || d[i + 2] !== d[i0 + 2]) { same = false; break; }
        }
        cells++; if (same) flat++;
      }
      return { colors: colors.size, warm: warm / n, cool: cool / n, mean: sum / n, flat: flat / cells, edges: edges / n };
    })()`);
    ok(`${key}: canvas 1280x720 painted`, s !== null);
    if (!s) continue;
    ok(`${key}: rich palette`, s.colors > 2500, `${s.colors} colours`);
    ok(`${key}: no flat cells`, s.flat < 0.03, `${(s.flat * 100).toFixed(1)}% flat`);
    ok(`${key}: brush texture`, s.edges > lim.edges, `${(s.edges * 100).toFixed(1)}% edges`);
    ok(`${key}: warm lantern light`, s.warm > lim.warm, `${(s.warm * 100).toFixed(1)}% warm`);
    ok(`${key}: cool twilight`, s.cool > lim.cool, `${(s.cool * 100).toFixed(1)}% cool`);
    ok(`${key}: readable exposure`, s.mean > 30 && s.mean < 135, `mean luma ${s.mean.toFixed(0)}`);
    await page.shot(`${out}/${key}.png`, { format: 'png' });
  }
  ok('no console errors', page.errors.length === 0, page.errors.join(' | '));
  ok('no exceptions', page.exceptions.length === 0, page.exceptions.join(' | '));
} catch (e) {
  ok('render run completed', false, e.message);
} finally {
  await page.close();
  server.close();
}
console.log(failed ? `\n${failed} FAILED` : '\nall render tests passed');
process.exit(failed ? 1 : 0);
