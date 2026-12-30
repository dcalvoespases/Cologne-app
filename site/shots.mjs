// Retakes the app pictures in img/ with made-up data: Home by day and by night, My shelf and a cologne page, in each season, and share.jpg.
// Run it after a visible change: cd frontend && npx expo export -p web, then start the backend (npm start) and run: node site/shots.mjs
// Uses Chrome or Edge without a window. CHROME, APP_URL and PORT (its debugging port) change the defaults.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const APP = process.env.APP_URL ?? 'http://127.0.0.1:8787';
const PORT = process.env.PORT ?? '9334';
const DAYS = { winter: '2027-01-12', spring: '2027-04-13', summer: '2026-07-14', autumn: '2026-10-13' };
// name: [path, hour of the day]
const SCREENS = { 'home-day': ['/', 10], 'home-night': ['/', 20], collection: ['/collection', 10], cologne: ['/cologne/creed-aventus', 10] };
const OWNED = ['dior-sauvage-edt', 'lattafa-khamrah', 'armani-acqua-di-gio-edt', 'versace-pour-homme', 'prada-lhomme', 'hermes-terre-dhermes', 'chanel-allure-homme-sport', 'armani-stronger-with-you', 'givenchy-gentleman-edp'];
const SAVED = ['creed-aventus', 'tf-tobacco-vanille'];

const chrome = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => p && existsSync(p));
if (!chrome) throw new Error('No Chrome or Edge found: set CHROME to its path');

// Only the picture itself: Chrome adds a color profile chunk, which is dropped to keep the file plain and small.
const bare = (webp) => {
  for (let i = 12; i < webp.length - 8; i += 8 + webp.readUInt32LE(i + 4) + (webp.readUInt32LE(i + 4) & 1)) {
    if (webp.toString('ascii', i, i + 4) !== 'VP8 ') continue;
    const chunk = webp.subarray(i, i + 8 + webp.readUInt32LE(i + 4) + (webp.readUInt32LE(i + 4) & 1)), head = Buffer.alloc(12);
    head.write('RIFF', 0, 'ascii'); head.writeUInt32LE(4 + chunk.length, 4); head.write('WEBP', 8, 'ascii');
    return Buffer.concat([head, chunk]);
  }
  throw new Error('no picture data in the screenshot');
};
// The same for the JPEG: every APPn block but the first (JFIF) goes.
const plain = (jpg) => {
  const keep = [jpg.subarray(0, 2)];
  let i = 2;
  while (jpg[i] === 0xff && jpg[i + 1] !== 0xda) {
    const end = i + 2 + jpg.readUInt16BE(i + 2);
    if (!(jpg[i + 1] >= 0xe1 && jpg[i + 1] <= 0xef)) keep.push(jpg.subarray(i, end));
    i = end;
  }
  return Buffer.concat([...keep, jpg.subarray(i)]);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const img = (...p) => join(import.meta.dirname, 'img', ...p);
const browser = spawn(chrome, ['--headless=new', `--remote-debugging-port=${PORT}`, '--no-first-run', '--hide-scrollbars', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'shots-'))}`, 'about:blank'], { stdio: 'ignore' });
try {
  const card = async (id) => {
    const res = await fetch(`${APP}/api/colognes/${id}`);
    if (!res.ok) throw new Error(`${id}: ${res.status}`);
    return res.json();
  };
  const owned = await Promise.all(OWNED.map(card)), saved = await Promise.all(SAVED.map(card));
  let tabs;
  for (let i = 0; i < 60 && !tabs; i++) { await sleep(250); tabs = await fetch(`http://127.0.0.1:${PORT}/json`).then((r) => r.json()).catch(() => null); }
  const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m.result); };
  const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const settle = async () => {
    for (let i = 0; i < 40; i++) {
      const { result } = await send('Runtime.evaluate', { expression: '[...document.images].every((i) => i.complete) && document.fonts.status === "loaded"' });
      if (result.value) break;
      await sleep(250);
    }
    await sleep(600);
  };

  await send('Page.enable');
  await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: ['*/api/collection', '*/events'] }); // the made-up bottles must not reach the real collection
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 640 / 390, mobile: true });
  let script;
  for (const [season, date] of Object.entries(DAYS)) {
    for (const [name, [path, hour]] of Object.entries(SCREENS)) {
      const now = Date.parse(`${date}T${String(hour).padStart(2, '0')}:00:00`), day = 864e5;
      const entry = (c, status, i) => ({ id: c.id, status, addedAt: new Date(now - (i + 1) * 9 * day).toISOString(), at: now - i * day, snapshot: c,
        ...(status === 'owned' ? { rating: 5 - (i % 3), wornCount: 14 - i, lastWorn: new Date(now - (i + 3) * day).toISOString() } : {}) });
      const entries = Object.fromEntries([...owned.map((c, i) => entry(c, 'owned', i)), ...saved.map((c, i) => entry(c, 'saved', i))].map((e) => [e.id, e]));
      const state = JSON.stringify({ entries, removed: {}, settings: { language: 'en', themeMode: 'auto', hemisphere: 'north', spendingCap: null, expert: false } });
      if (script) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: script });
      // The app believes it is that day and hour, so the season and Today or Tonight are the real ones.
      ({ identifier: script } = await send('Page.addScriptToEvaluateOnNewDocument', { source: `{ const R = Date, off = ${now} - R.now(); globalThis.Date = class extends R { constructor(...a) { a.length ? super(...a) : super(R.now() + off); } static now() { return R.now() + off; } }; localStorage.setItem('cologne-app/v1', ${JSON.stringify(state)}); }` }));
      await send('Page.navigate', { url: APP + path });
      await sleep(3500);
      await settle();
      const { data } = await send('Page.captureScreenshot', { format: 'webp', quality: 82 });
      writeFileSync(img(`${name}-${season}.webp`), bare(Buffer.from(data, 'base64')));
    }
    console.log(season);
  }

  // The picture shown when the page is shared: the name, one sentence and the winter Home, on the page's own colors.
  const b64 = (f) => readFileSync(f).toString('base64');
  await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'about:blank' });
  await sleep(300);
  const { frameTree } = await send('Page.getFrameTree');
  await send('Page.setDocumentContent', { frameId: frameTree.frame.id, html: `<!doctype html><style>
@font-face { font-family: F; src: url(data:font/woff2;base64,${b64(join(import.meta.dirname, 'fonts', 'familjen-grotesk.woff2'))}) format("woff2"); font-weight: 400 700; }
body { margin: 0; width: 1200px; height: 630px; background: #F3F4F5; color: #15181A; font-family: F; display: grid; grid-template-columns: 1fr 380px; overflow: hidden; }
div { padding: 84px 0 0 84px; } h1 { margin: 0; font-size: 96px; line-height: 1; font-weight: 700; } p { margin: 32px 0 0; font-size: 40px; line-height: 1.2; max-width: 13em; }
img { width: 330px; margin-top: 64px; border-radius: 28px; border: 10px solid #15181A; }
</style><div><h1>Cologne</h1><p>Photograph your bottles. It tells you which one to wear today.</p></div><img src="data:image/webp;base64,${b64(img('home-day-winter.webp'))}">` });
  await sleep(800);
  const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 84 });
  writeFileSync(img('share.jpg'), plain(Buffer.from(data, 'base64')));
} finally {
  browser.kill();
}
process.exit(0);
