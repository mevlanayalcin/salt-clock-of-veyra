// Serve a directory over http://127.0.0.1 for local play: `node tools/serve.mjs game 8080`
import { serve } from './cdp.mjs';

const dir = process.argv[2] ?? 'game';
const port = Number(process.argv[3] ?? 8080);
const { url } = await serve(dir, port);
console.log(`The Salt Clock of Veyra: ${url}`);
