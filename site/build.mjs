// Builds the website into site/dist: `node site/build.mjs`, nothing to install. GitHub runs it after every push to main (.github/workflows/pages.yml).
// What the app itself knows (numbers, shops, season colors, latest changes) is read from the app, so the page can't fall behind.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const here = import.meta.dirname, root = join(here, '..'), out = join(here, 'dist');
const read = (...p) => readFileSync(join(root, ...p), 'utf8');
const catalog = (name) => JSON.parse(read('backend', 'catalog', `${name}.json`));
const day = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const html = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const market = catalog('market');
const all = [...catalog('colognes'), ...catalog('houses'), ...market];
const houses = (list) => new Set(list.map((c) => c.brand)).size;
const count = (n) => n.toLocaleString('en-US');

const theme = read('frontend', 'src', 'lib', 'theme.ts');
const hex = (body) => Object.fromEntries([...body.matchAll(/(\w+): '(#\w+)'/g)].map((m) => [m[1], m[2]]));
const neutral = hex(theme.match(/^const NEUTRAL = \{(.*)\};$/m)?.[1] ?? '');
if (!neutral.bg || !neutral.ink || !neutral.muted || !neutral.surface || !neutral.line || !neutral.control) throw new Error('theme.ts: the neutral colors were not found');
const colors = [...theme.matchAll(/^ {2}(winter|spring|summer|autumn): \{ \.\.\.NEUTRAL, (.*) \},$/gm)].map(([, season, body]) => {
  const c = hex(body);
  if (!c.accent || !c.button || !c.buttonInk || !c.accentText || !c.accentSoft) throw new Error(`theme.ts: colors missing for ${season}`);
  return `[data-season=${season}] { --accent: ${c.accent}; --button: ${c.button}; --button-ink: ${c.buttonInk}; --deep: ${c.accentText}; --soft: ${c.accentSoft}; }`;
});
if (colors.length !== 4) throw new Error('theme.ts: the four season palettes were not found');

// "feat/new season colors" -> "New season colors"
const news = execFileSync('git', ['log', '--grep=^feat/', '-n', '5', '--format=%cI %s'], { cwd: root, encoding: 'utf8' }).trim().split('\n').filter(Boolean)
  .map((l) => { const [when, ...rest] = l.split(' '); const text = rest.join(' ').replace(/^feat\//, ''); return `      <li><time datetime="${when.slice(0, 10)}">${day(when)}</time><span>${html(text[0].toUpperCase() + text.slice(1))}</span></li>`; });

// The flat bottle the app draws when a cologne has no photo, in the color of each smell, with its own shapes and colors.
const icons = read('frontend', 'src', 'components', 'icons.tsx');
const shapes = [...(icons.match(/const BOTTLES = \[(.*)\] as const;/)?.[1] ?? '').matchAll(/\[(\d+), (\d+), (\d+)\]/g)].map((m) => m.slice(1).map(Number));
const ink = icons.match(/const INK = '(#\w+)'/)?.[1];
if (shapes.length !== 4 || !ink) throw new Error('icons.tsx: the four bottle shapes of FlatBottle were not found');
const words = JSON.parse(read('frontend', 'src', 'i18n', 'locales', 'en.json')).family;
const smells = ['fresh', 'floral', 'fruity', 'sweet', 'warm', 'woody'].map((name, i) => {
  const color = theme.match(new RegExp(`^ {2}${name}: \\{ color: '(#\\w+)'`, 'm'))?.[1];
  if (!color || !words[name]) throw new Error(`theme.ts or en.json: nothing for ${name}`);
  const [w, h, r] = shapes[i % 4], H = h + 11;
  return `    <li><svg viewBox="0 0 ${w} ${H}" aria-hidden="true"><rect y="11" width="${w}" height="${h}" rx="${r}" fill="${color}"/><rect x="${w / 2 - 3}" y="7" width="6" height="4" fill="${ink}"/><rect x="${w / 2 - 6}" width="12" height="7" rx="1.5" fill="${ink}"/></svg><p><b>${words[name]}</b><span>${html(words.like[name])}</span></p></li>`;
}).join('\n');

const css = `${readFileSync(join(here, 'style.css'), 'utf8')}\n:root { ${Object.entries(neutral).map(([k, v]) => `--${k}: ${v};`).join(' ')} }\n${colors.join('\n')}\n`;
const js = readFileSync(join(here, 'main.js'), 'utf8');
const v = (s) => createHash('sha256').update(s).digest('hex').slice(0, 8);

const fill = {
  colognes: count(all.length),
  houses: count(houses(all)),
  shops: count(houses(market)),
  pictures: count(all.filter((c) => c.imageUrl).length),
  clones: count(all.filter((c) => c.kind === 'clone').length),
  stores: catalog('stores').map((s) => html(s.name)).join(', ').replace(/, ([^,]*)$/, ' and $1'),
  news: news.join('\n'),
  smells,
  updated: day(new Date().toISOString()),
  // Same months as seasonFor() and the same evening as partNow() in the app.
  head: `<meta name="theme-color" content="${neutral.bg}">
<script>{ const d = new Date(), h = d.getHours(); document.documentElement.dataset.season = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'][d.getMonth()]; document.documentElement.dataset.part = h >= 18 || h < 5 ? 'night' : 'day'; }</script>
<noscript><style>:root { ${colors[0].match(/\{(.*)\}/)[1]} } .js, .menu-btn { display: none !important; }</style></noscript>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Cpath fill='%230288D1' d='M0 0h32v32H0z'/%3E%3Cpath fill='%230A1620' d='M12 3h8v6h-2v3h-4V9h-2z'/%3E%3Crect x='7' y='11' width='18' height='18' rx='3.5' fill='%23fff'/%3E%3Cpath fill='%23E65100' d='M9 13h14v4H9z'/%3E%3Cpath fill='%23FFB300' d='M9 17h14v3H9z'/%3E%3Cpath fill='%232ECC71' d='M9 20h14v3H9z'/%3E%3Cpath fill='%230288D1' d='M9 23h14v4H9z'/%3E%3C/svg%3E">
<link rel="preload" href="fonts/familjen-grotesk.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="style.css?v=${v(css)}">
<script src="main.js?v=${v(js)}" defer></script>`,
  legalbar: `<header class="bar">
  <a class="home" href="./" translate="no">Cologne</a>
  <nav aria-label="Main"><a href="privacy.html">Privacy policy</a><a href="terms.html">Terms of service</a><a href="https://github.com/dcalvoespases/Cologne-app">Source code</a></nav>
  <button class="menu-btn" type="button" aria-haspopup="dialog">Menu</button>
</header>
<dialog id="menu" aria-label="Menu"><button type="button">Close</button><a href="./">Cologne</a><a href="privacy.html">Privacy policy</a><a href="terms.html">Terms of service</a><a href="https://github.com/dcalvoespases/Cologne-app">Source code</a></dialog>`,
  legalfoot: '<footer class="foot"><a class="link" href="./">Back to Cologne</a><a class="link" href="privacy.html">Privacy policy</a><a class="link" href="terms.html">Terms of service</a></footer>',
};

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const dir of ['fonts', 'img']) cpSync(join(here, dir), join(out, dir), { recursive: true });
writeFileSync(join(out, 'style.css'), css);
writeFileSync(join(out, 'main.js'), js);
for (const page of ['index.html', 'privacy.html', 'terms.html']) {
  const text = readFileSync(join(here, page), 'utf8').replace(/\{\{(\w+)\}\}/g, (_, k) => {
    if (!fill[k]) throw new Error(`${page}: nothing to put in {{${k}}}`);
    return fill[k];
  });
  writeFileSync(join(out, page), text.replace('</title>', `</title>\n<link rel="canonical" href="https://dcalvoespases.github.io/Cologne-app/${page === 'index.html' ? '' : page}">`));
}
console.log(`site/dist: ${fill.colognes} colognes, ${fill.houses} houses, ${news.length} changes`);
