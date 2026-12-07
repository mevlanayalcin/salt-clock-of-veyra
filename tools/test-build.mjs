// Build acceptance test: `node main.ts` must copy game/ + screenshots/ and write a dossier,
// and two runs into different directories must be byte-identical.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const VENDOR_SHA = 'dc67187521b24025ff952f8c231485a6eb92d6d71d29edd2a08154ffb4376129';
let failed = 0;
const ok = (name, cond, detail = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
  if (!cond) failed++;
};
const walk = (dir, base = dir, out = []) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, base, out);
    else out.push(relative(base, p));
  }
  return out.sort();
};
const run = (out) => spawnSync(process.execPath, ['main.ts'], { cwd: root, env: { ...process.env, MAKEFUN_OUTPUT_DIR: out }, encoding: 'utf8' });

const a = '/tmp/opencode/veyra-test-a';
const b = '/tmp/opencode/veyra-test-b';
const r1 = run(a);
ok('main.ts exits 0', r1.status === 0, r1.stderr.trim().split('\n').slice(-1)[0] ?? '');
if (r1.status !== 0) process.exit(1);
const doc = JSON.parse(readFileSync(join(a, 'dossier.json'), 'utf8'));
ok('dossier schema', doc.schema === 'makefun/dossier/v1');
ok('dossier holds 4 screenshots', doc.images?.length === 4, doc.images?.map((i) => i.name).join(', '));
ok('first image is the cover', doc.images?.[0]?.name === '01-quay-cover.jpg');
ok('text has Game block', doc.text.startsWith('## Game'));
ok('text is not cut', !doc.text.includes('[Cut at'));
ok('text within cap', Buffer.byteLength(doc.text) <= 163840, `${Buffer.byteLength(doc.text)} bytes`);
ok('index.html listed first', /### game\/index\.html/.test(doc.text));
for (const m of ['src/main.js', 'src/state.js', 'src/world.js', 'src/dialogue.js', 'src/inventory.js', 'src/character.js', 'src/painter.js', 'src/ui.js', 'src/audio.js']) {
  ok(`dossier lists ${m}`, doc.text.includes(`### game/${m}`));
}
const shots = readdirSync(join(a, 'screenshots'));
for (const s of shots) {
  const n = statSync(join(a, 'screenshots', s)).size;
  ok(`${s} under 240 KiB`, n < 240 * 1024, `${n} bytes`);
  ok(`${s} is JPEG`, readFileSync(join(a, 'screenshots', s)).subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])));
}
const r2 = run(b);
ok('second run exits 0', r2.status === 0);
const fa = walk(a);
const fb = walk(b);
ok('same file list', JSON.stringify(fa) === JSON.stringify(fb), `${fa.length} files`);
const diff = fa.filter((f) => !readFileSync(join(a, f)).equals(readFileSync(join(b, f))));
ok('byte-identical output', diff.length === 0, diff.join(', '));
const sha = createHash('sha256').update(readFileSync(join(root, 'vendor/makefun-game.ts'))).digest('hex');
ok('vendor/makefun-game.ts unchanged', sha === VENDOR_SHA);
ok('no stray files in game/', existsSync(join(a, 'game/index.html')) && walk(join(a, 'game')).every((f) => /\.(html|css|js)$/.test(f)));
console.log(failed ? `\n${failed} FAILED` : '\nall build tests passed');
process.exit(failed ? 1 : 0);
