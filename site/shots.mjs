// Retakes the phone pictures in img/, one per screen and season, with made-up data. Run it after a visible change:
//   cd frontend && npx expo export -p web, then start the backend (npm start) and run: node site/shots.mjs
// Uses Chrome or Edge without a window. CHROME and APP_URL change the defaults.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const APP = process.env.APP_URL ?? 'http://127.0.0.1:8787';
const DAYS = { winter: '2027-01-12T10:00:00', spring: '2027-04-13T10:00:00', summer: '2026-07-14T10:00:00', autumn: '2026-10-13T10:00:00' };
const SCREENS = { home: '/', cologne: '/cologne/creed-aventus', collection: '/collection' };
const OWNED = ['dior-sauvage-edt', 'armani-acqua-di-gio-edt', 'chanel-bleu-de-chanel-edp', 'versace-pour-homme', 'prada-lhomme', 'lattafa-khamrah', 'hermes-terre-dhermes', 'chanel-allure-homme-sport'];

const chrome = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => p && existsSync(p));
if (!chrome) throw new Error('No Chrome or Edge found: set CHROME to its path');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = spawn(chrome, ['--headless=new', '--remote-debugging-port=9333', '--no-first-run', '--hide-scrollbars', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'shots-'))}`, 'about:blank'], { stdio: 'ignore' });
try {
  const cards = await Promise.all(OWNED.map(async (id) => {
    const res = await fetch(`${APP}/api/colognes/${id}`);
    if (!res.ok) throw new Error(`${id}: ${res.status}`);
    return res.json();
  }));
  let tabs;
  for (let i = 0; i < 60 && !tabs; i++) { await sleep(250); tabs = await fetch('http://127.0.0.1:9333/json').then((r) => r.json()).catch(() => null); }
  const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m.result); };
  const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });

  await send('Page.enable');
  await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: ['*/api/collection'] }); // the made-up bottles must not reach the real collection
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 640 / 390, mobile: true });
  let script;
  for (const [season, day] of Object.entries(DAYS)) {
    const entries = Object.fromEntries(cards.map((c, i) => [c.id, { id: c.id, status: 'owned', addedAt: new Date(Date.parse(day) - i * 864e5).toISOString(), snapshot: c, rating: 5 - (i % 3), wornCount: 14 - i, lastWorn: new Date(Date.parse(day) - (i + 3) * 864e5).toISOString() }]));
    const state = JSON.stringify({ entries, settings: { language: 'en', themeMode: 'auto', hemisphere: 'north', spendingCap: null } });
    if (script) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: script });
    // The app believes it is that day, so the season is the real one.
    ({ identifier: script } = await send('Page.addScriptToEvaluateOnNewDocument', { source: `{ const R = Date, off = new R('${day}').getTime() - R.now(); globalThis.Date = class extends R { constructor(...a) { a.length ? super(...a) : super(R.now() + off); } static now() { return R.now() + off; } }; localStorage.setItem('cologne-app/v1', ${JSON.stringify(state)}); }` }));
    for (const [name, path] of Object.entries(SCREENS)) {
      await send('Page.navigate', { url: APP + path });
      await sleep(3500);
      for (let i = 0; i < 40; i++) {
        const { result } = await send('Runtime.evaluate', { expression: '[...document.images].every((i) => i.complete)' });
        if (result.value) break;
        await sleep(250);
      }
      await sleep(500);
      const { data } = await send('Page.captureScreenshot', { format: 'webp', quality: 86 });
      writeFileSync(join(import.meta.dirname, 'img', `${name}-${season}.webp`), Buffer.from(data, 'base64'));
    }
    console.log(season);
  }
} finally {
  browser.kill();
}
process.exit(0);
