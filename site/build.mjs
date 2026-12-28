// Builds the website into site/dist: `npm ci --prefix site`, once, and `node site/build.mjs`. GitHub runs it after every push to main (.github/workflows/pages.yml).
// What the app itself knows (numbers, shops, season colors, latest changes) is read from the app, so the page can't fall behind.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const here = import.meta.dirname, root = join(here, '..'), out = join(here, 'dist');
const read = (...p) => readFileSync(join(root, ...p), 'utf8');
const catalog = (name) => JSON.parse(read('backend', 'catalog', `${name}.json`));
const gsap = (name) => { try { return readFileSync(join(here, 'node_modules', 'gsap', 'dist', name)); } catch { throw new Error('gsap is missing: run `npm ci --prefix site` first'); } };
const day = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const html = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const market = catalog('market');
const all = [...catalog('colognes'), ...catalog('houses'), ...market];
const houses = (list) => new Set(list.map((c) => c.brand)).size;
const count = (n) => n.toLocaleString('en-US');

const colors = [...read('frontend', 'src', 'lib', 'theme.ts').matchAll(/^ {2}(winter|spring|summer|autumn): \{(.*)\},$/gm)].map(([, season, body]) => {
  const c = Object.fromEntries([...body.matchAll(/(\w+): '(#\w+)'/g)].map((m) => [m[1], m[2]]));
  if (!c.accent || !c.bg || !c.ink || !c.accentText || !c.accentSoft || !c.wall) throw new Error(`theme.ts: colors missing for ${season}`);
  return `[data-season=${season}] { --field: ${c.accent}; --paper: ${c.bg}; --ink: ${c.ink}; --deep: ${c.accentText}; --soft: ${c.accentSoft}; --wall: ${c.wall}; }`;
});
if (colors.length !== 4) throw new Error('theme.ts: the four season palettes were not found');

// "feat/new season colors" -> "New season colors"
const news = execFileSync('git', ['log', '--grep=^feat/', '-n', '6', '--format=%cI %s'], { cwd: root, encoding: 'utf8' }).trim().split('\n').filter(Boolean)
  .map((l) => { const [when, ...rest] = l.split(' '); const text = rest.join(' ').replace(/^feat\//, ''); return `      <li><time datetime="${when.slice(0, 10)}">${day(when)}</time><span>${html(text[0].toUpperCase() + text.slice(1))}</span></li>`; });

// The six kinds of smell as the bottles the app draws, with its own shapes and colors.
const theme = read('frontend', 'src', 'lib', 'theme.ts');
const shapes = [...read('frontend', 'src', 'components', 'shelf.tsx').matchAll(/\{ glass: '([^']+)', neck: \[([\d, ]+)\], cap: \[([\d, ]+)\], fill: (\d+) \}/g)]
  .map(([, glass, neck, cap, fill]) => ({ glass, neck: neck.split(', '), cap: cap.split(', '), fill: +fill }));
if (shapes.length !== 4) throw new Error('shelf.tsx: the four bottle shapes were not found');
const rect = ([x, y, w, h], rest) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" ${rest}/>`;
const smells = [['fresh', 'Citrus, sea and herbs', 3], ['floral', 'Rose, iris and violet', 1], ['fruity', 'Apple, berries and coconut', 0], ['woody', 'Cedar, moss and leather', 2], ['sweet', 'Vanilla, honey and coffee', 0], ['warm', 'Amber, spice and tobacco', 2]].map(([name, like, n]) => {
  const color = theme.match(new RegExp(`^ {2}${name}: \\{ color: '(#\\w+)'`, 'm'))?.[1];
  if (!color) throw new Error(`theme.ts: no color for ${name}`);
  const { glass, neck, cap, fill } = shapes[n];
  return `    <li><svg viewBox="0 0 100 136" aria-hidden="true"><path class="cast" d="${glass}"/>${rect(neck, 'fill="#c9ced2"')}${rect(cap, 'rx="2.5" fill="url(#cap)"')}<path d="${glass}" fill="#fff" fill-opacity=".62"/><clipPath id="g-${name}"><path d="${glass}"/></clipPath><g clip-path="url(#g-${name})">${rect([0, fill, 100, 128 - fill], `fill="${color}"`)}${rect([0, fill, 100, 3], 'fill="#fff" fill-opacity=".45"')}${rect([0, 0, 100, 136], 'fill="url(#round)"')}${rect([0, 128, 100, 8], 'fill="#fff" fill-opacity=".5"')}</g><path d="${glass}" fill="none" stroke="#000" stroke-opacity=".22"/></svg><p><b>${name[0].toUpperCase()}${name.slice(1)}</b><span>${like}</span></p></li>`;
}).join('\n');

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
  smells,
  updated: day(new Date().toISOString()),
  // Same months as seasonFor() in the app.
  head: `<meta name="theme-color" content="#0288D1">
<script>document.documentElement.dataset.season = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'][new Date().getMonth()];</script>
<noscript><style>:root { ${colors[0].match(/\{(.*)\}/)[1]} } .trio, .pick, .menu-btn, .tag { display: none !important; }</style></noscript>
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
mkdirSync(out, { recursive: true });
for (const dir of ['fonts', 'img']) cpSync(join(here, dir), join(out, dir), { recursive: true });
writeFileSync(join(out, 'style.css'), css);
writeFileSync(join(out, 'main.js'), js);
// The scroll scene runs on gsap, served from here like everything else: the page loads nothing from other sites.
for (const name of ['gsap.min.js', 'ScrollTrigger.min.js']) writeFileSync(join(out, name), gsap(name));
for (const page of ['index.html', 'privacy.html', 'terms.html']) {
  const text = readFileSync(join(here, page), 'utf8').replace(/\{\{(\w+)\}\}/g, (_, k) => {
    if (!fill[k]) throw new Error(`${page}: nothing to put in {{${k}}}`);
    return fill[k];
  });
  writeFileSync(join(out, page), text.replace('</title>', `</title>\n<link rel="canonical" href="https://dcalvoespases.github.io/Cologne-app/${page === 'index.html' ? '' : page}">`));
}
console.log(`site/dist: ${fill.colognes} colognes, ${fill.houses} houses, ${news.length} changes`);
