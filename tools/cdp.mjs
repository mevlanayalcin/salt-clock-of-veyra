// Tiny Chrome DevTools Protocol driver for playtesting: Node 22+ standard library only.
// Serves a directory over http://127.0.0.1, launches /usr/bin/google-chrome headless, and exposes
// real input (mouse / keyboard), screenshots, and collectors for console errors, exceptions, requests.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve } from 'node:path';

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png',
};
const KEYS = {
  Tab: 9, Enter: 13, Escape: 27, ' ': 32, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, h: 72, m: 77,
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Static file server rooted at `dir`; resolves to `{ server, url }`. */
export function serve(dir, port = 0) {
  const base = resolve(dir);
  const server = createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = normalize(join(base, p));
    if (!file.startsWith(base)) return void res.writeHead(403).end();
    let body;
    try {
      body = readFileSync(file);
    } catch {
      return void res.writeHead(404).end('not found');
    }
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok({ server, url: `http://127.0.0.1:${server.address().port}/` })));
}

/** Launch headless Chrome and attach to its first page. */
export async function launch({ width = 1280, height = 720, args = [] } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'veyra-chrome-'));
  const proc = spawn('/usr/bin/google-chrome', [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-sandbox', '--disable-gpu',
    '--hide-scrollbars', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--force-device-scale-factor=1',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--no-first-run', '--no-default-browser-check',
    `--window-size=${width},${height}`, ...args, 'about:blank',
  ], { stdio: 'ignore' });
  const portFile = join(dir, 'DevToolsActivePort');
  for (let i = 0; i < 200 && !existsSync(portFile); i++) await sleep(50);
  const port = Number(readFileSync(portFile, 'utf8').split('\n')[0]);
  let target;
  for (let i = 0; i < 100 && !target; i++) {
    target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
    if (!target) await sleep(50);
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, bad) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', bad, { once: true }); });
  let seq = 0;
  const pending = new Map();
  const listeners = new Map();
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id) {
      const p = pending.get(m.id);
      pending.delete(m.id);
      if (m.error) p.reject(new Error(`${p.method}: ${m.error.message}`)); else p.resolve(m.result);
    } else for (const fn of listeners.get(m.method) ?? []) fn(m.params);
  });
  const send = (method, params = {}) => new Promise((ok, bad) => {
    const id = ++seq;
    pending.set(id, { resolve: ok, reject: bad, method });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const on = (method, fn) => { if (!listeners.has(method)) listeners.set(method, []); listeners.get(method).push(fn); };
  const once = (method) => new Promise((ok) => {
    const fn = (p) => { listeners.set(method, listeners.get(method).filter((f) => f !== fn)); ok(p); };
    on(method, fn);
  });

  const page = {
    width, height, console: [], errors: [], exceptions: [], requests: [], send, sleep,
    async goto(url) {
      const loaded = once('Page.loadEventFired');
      await send('Page.navigate', { url });
      await loaded;
    },
    async eval(expression) {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(`eval failed: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
      return r.result.value;
    },
    /** Poll a boolean expression until true; throws with `label` on timeout. */
    async waitFor(expression, { timeout = 30000, label = expression } = {}) {
      const end = Date.now() + timeout;
      while (Date.now() < end) {
        if (await page.eval(`!!(${expression})`)) return;
        await sleep(40);
      }
      throw new Error(`timeout waiting for: ${label}`);
    },
    async move(x, y) { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 }); },
    async click(x, y, { button = 'left', count = 1 } = {}) {
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 });
      for (let i = 1; i <= count; i++) {
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button, buttons: 1, clickCount: i });
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button, buttons: 0, clickCount: i });
      }
    },
    async key(key, { count = 1 } = {}) {
      const vk = KEYS[key] ?? key.toUpperCase().charCodeAt(0);
      const code = key === ' ' ? 'Space' : /^[0-9]$/.test(key) ? `Digit${key}` : key.length === 1 ? `Key${key.toUpperCase()}` : key;
      for (let i = 0; i < count; i++) {
        await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
        await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
        await sleep(20);
      }
    },
    async shot(path, { format = 'jpeg', quality = 90 } = {}) {
      const r = await send('Page.captureScreenshot', { format, quality, clip: { x: 0, y: 0, width, height, scale: 1 } });
      writeFileSync(path, Buffer.from(r.data, 'base64'));
      return path;
    },
    async close() {
      try { await send('Browser.close'); } catch { /* already gone */ }
      await sleep(150);
      proc.kill('SIGKILL');
      rmSync(dir, { recursive: true, force: true });
    },
  };
  on('Runtime.consoleAPICalled', (p) => {
    const text = p.args.map((a) => a.value ?? a.description ?? '').join(' ');
    page.console.push({ type: p.type, text });
    if (p.type === 'error' || p.type === 'warning') page.errors.push(`console.${p.type}: ${text}`);
  });
  on('Runtime.exceptionThrown', (p) => page.exceptions.push(p.exceptionDetails.exception?.description ?? p.exceptionDetails.text));
  on('Log.entryAdded', (p) => { if (p.entry.level === 'error') page.errors.push(`log: ${p.entry.text} ${p.entry.url ?? ''}`); });
  on('Network.requestWillBeSent', (p) => page.requests.push(p.request.url));
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  return page;
}

/** Open the game at `gameDir` in a fresh browser; resolves to `{ page, url, close }`. */
export async function openGame(gameDir, query = '') {
  const { server, url } = await serve(gameDir);
  const page = await launch();
  await page.goto(url + query);
  return { page, url, close: async () => { await page.close(); server.close(); } };
}
