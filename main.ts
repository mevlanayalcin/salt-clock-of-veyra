// Entry point for the make.fun bounty: copy game/ and screenshots/ into the output directory and
// write dossier.json with the vendored makefun-game library. Node 22+, standard library only.
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here: string = fileURLToPath(new URL('.', import.meta.url));
const out: string = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
for (const name of ['game', 'screenshots']) {
  rmSync(join(out, name), { recursive: true, force: true });
  cpSync(join(here, name), join(out, name), { recursive: true });
}
const dossier: Uint8Array = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(out, 'dossier.json'), dossier);
