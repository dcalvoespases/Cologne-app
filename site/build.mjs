// Builds the website into site/dist: `node site/build.mjs`. GitHub runs it after every push to main (.github/workflows/pages.yml).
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

const colors = [...read('frontend', 'src', 'lib', 'theme.ts').matchAll(/^ {2}(winter|spring|summer|autumn): \{(.*)\},$/gm)].map(([, season, body]) => {
  const c = Object.fromEntries([...body.matchAll(/(\w+): '(#\w+)'/g)].map((m) => [m[1], m[2]]));
  if (!c.accent || !c.bg || !c.ink || !c.accentText || !c.accentSoft) throw new Error(`theme.ts: colors missing for ${season}`);
  return `[data-season=${season}] { --field: ${c.accent}; --paper: ${c.bg}; --ink: ${c.ink}; --deep: ${c.accentText}; --soft: ${c.accentSoft}; }`;
});
if (colors.length !== 4) throw new Error('theme.ts: the four season palettes were not found');

// "feat/new season colors" -> "New season colors"
const news = execFileSync('git', ['log', '--grep=^feat/', '-n', '6', '--format=%cI %s'], { cwd: root, encoding: 'utf8' }).trim().split('\n').filter(Boolean)
  .map((l) => { const [when, ...rest] = l.split(' '); const text = rest.join(' ').replace(/^feat\//, ''); return `      <li><time datetime="${when.slice(0, 10)}">${day(when)}</time><span>${html(text[0].toUpperCase() + text.slice(1))}</span></li>`; });

const css = `${readFileSync(join(here, 'style.css'), 'utf8')}\n${colors.join('\n')}\n`;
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
  updated: day(new Date().toISOString()),
  // Same months as seasonFor() in the app.
  head: `<meta name="theme-color" content="#0288D1">
<script>document.documentElement.dataset.season = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'][new Date().getMonth()];</script>
<noscript><style>:root { ${colors[0].match(/\{(.*)\}/)[1]} } .trio, .pick, .menu-btn { display: none !important; }</style></noscript>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Cpath fill='%230288D1' d='M0 0h32v32H0z'/%3E%3Cpath fill='%230A1620' d='M12 3h8v6h-2v3h-4V9h-2z'/%3E%3Crect x='7' y='11' width='18' height='18' rx='3.5' fill='%23fff'/%3E%3Cpath fill='%23E65100' d='M9 13h14v4H9z'/%3E%3Cpath fill='%23FFB300' d='M9 17h14v3H9z'/%3E%3Cpath fill='%232ECC71' d='M9 20h14v3H9z'/%3E%3Cpath fill='%230288D1' d='M9 23h14v4H9z'/%3E%3C/svg%3E">
<link rel="preload" href="fonts/familjen-grotesk.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="style.css?v=${v(css)}">
<script src="main.js?v=${v(js)}" defer></script>`,
  legalbar: `<header class="bar">
  <a class="chip home" href="./" translate="no">Cologne</a>
  <nav class="chip" aria-label="Main"><a href="privacy.html">Privacy policy</a><a href="terms.html">Terms of service</a></nav>
  <a class="chip side" href="https://github.com/dcalvoespases/Cologne-app">Source code</a>
  <button class="chip menu-btn" type="button" aria-haspopup="dialog">Menu</button>
</header>
<dialog id="menu" aria-label="Menu"><button type="button">Close</button><a href="./">Cologne</a><a href="privacy.html">Privacy policy</a><a href="terms.html">Terms of service</a><a href="https://github.com/dcalvoespases/Cologne-app">Source code</a></dialog>`,
  legalfoot: '<footer class="foot"><a class="link" href="./">Back to Cologne</a><a class="link" href="privacy.html">Privacy policy</a><a class="link" href="terms.html">Terms of service</a></footer>',
};

rmSync(out, { recursive: true, force: true });
mkdirSync(out);
for (const dir of ['fonts', 'img']) cpSync(join(here, dir), join(out, dir), { recursive: true });
writeFileSync(join(out, 'style.css'), css);
writeFileSync(join(out, 'main.js'), js);
for (const page of ['index.html', 'privacy.html', 'terms.html']) {
  const text = readFileSync(join(here, page), 'utf8').replace(/\{\{(\w+)\}\}/g, (_, k) => {
    if (!fill[k]) throw new Error(`${page}: nothing to put in {{${k}}}`);
    return fill[k];
  });
  writeFileSync(join(out, page), text);
}
console.log(`site/dist: ${fill.colognes} colognes, ${fill.houses} houses, ${news.length} changes`);
