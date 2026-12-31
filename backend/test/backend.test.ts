import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.SCENTO_ENABLED = 'false'; // tests never call the network
const { CATALOG_FILE, HOUSES_FILE, MARKET_FILE, Store } = await import('../src/db.ts');
const { editDistance, matchScore, normalize, tokens } = await import('../src/text.ts');
const { currentSeason, insights, similar } = await import('../src/recommend.ts');
const { matchPhoto } = await import('../src/identify.ts');
const { createApp } = await import('../src/app.ts');
const { keepTint, squarePicture, standing, tintOf } = await import('../src/pictures.ts');
const { createCanvas, loadImage } = await import('@napi-rs/canvas');

const store = new Store(':memory:');
store.seed();
const read = (text: string, looks: Record<string, number> = {}) => matchPhoto(store, { text, looks: new Map(Object.entries(looks)) });
const label = 'ARMAF\nCLUB DE NUIT\nINTENSE MAN\n105ml';
const app = createApp({ store, dataDir: '.', identify: async () => ({ text: label, ...read(label) }) });

test('text: accents, case and typos', () => {
  assert.equal(normalize('Égoïste Platinum!'), 'egoiste platinum');
  assert.equal(matchScore(tokens('sauvge'), tokens('Sauvage Dior')), 0.7);
  assert.equal(matchScore(tokens('sau'), tokens('Sauvage')), 0.9);
  assert.equal(matchScore(tokens('xyz'), tokens('Sauvage')), 0);
});

test('catalog: seeded and clones that name their original point at an existing one', () => {
  const all = store.all();
  assert.ok(all.length >= 14000);
  const files = [CATALOG_FILE, HOUSES_FILE, MARKET_FILE].flatMap((x) => JSON.parse(readFileSync(x, 'utf8')) as { id: string }[]);
  assert.equal(all.length, files.length, 'two entries share an id');
  for (const c of all.filter((x) => x.cloneOf)) assert.ok(store.get(c.cloneOf!), `${c.id} -> ${c.cloneOf}`);
});

test('search: typos and missing accents find the right cologne', () => {
  assert.equal(store.search('sauvge')[0].cologne.brand, 'Dior');
  assert.equal(store.search('egoiste')[0].cologne.id, 'chanel-egoiste');
  assert.equal(store.search('sauvage')[0].cologne.name, 'Sauvage');
  assert.equal(store.search('bleu chanel')[0].cologne.id, 'chanel-bleu-de-chanel-edp');
  assert.equal(store.search('').length, 0);
  // Two neighbouring letters swapped are one typo, not two.
  assert.equal(editDistance('suavage', 'sauvage'), 1);
  assert.equal(editDistance('avnetus', 'aventus'), 1);
  assert.equal(editDistance('abc', 'cab'), 2);
  assert.equal(store.search('avnetus')[0].cologne.id, 'creed-aventus');
  assert.ok(store.search('suavage').slice(0, 3).some((x) => x.cologne.id === 'dior-sauvage-edt'));
  assert.ok(store.search('sauvgae').slice(0, 3).some((x) => x.cologne.brand === 'Dior'));
});

test('list: filters combine and results come in pages', () => {
  const clones = store.list({ kind: 'clone' }, 1, 50);
  assert.ok(clones.total > 10 && clones.items.every((c) => c.kind === 'clone'));
  const winter = store.list({ season: 'winter', occasion: 'date' }, 1, 5);
  assert.equal(winter.items.length, 5);
  assert.ok(winter.hasMore);
  assert.ok(winter.items.every((c) => c.seasons.slice(0, 2).includes('winter') && c.occasions.includes('date')));
  const cheap = store.list({ maxPrice: 30, sort: 'price' }, 1, 50);
  assert.ok(cheap.items.every((c) => c.price! <= 30));
  const vanilla = store.list({ note: 'vanilla' }, 1, 50);
  assert.ok(vanilla.total > 5);
});

test('similar: Aventus clones rank near Aventus, with shared notes', () => {
  const res = similar(store.get('creed-aventus')!, store.all(), 5);
  const ids = res.map((r) => r.cologne.id);
  assert.ok(ids.includes('afnan-supremacy-silver'), ids.join(','));
  assert.ok(res[0].shared.length > 0);
});

test('seasons from the date', () => {
  assert.equal(currentSeason(new Date(2026, 11, 17)), 'winter');
  assert.equal(currentSeason(new Date(2026, 6, 1)), 'summer');
  assert.equal(currentSeason(new Date(2026, 6, 1), 'south'), 'winter');
});

test('insights: recommendations skip what I have, gaps and dupes make sense', () => {
  const r = insights(store, { owned: ['dior-sauvage-edt'], saved: ['creed-aventus'], season: 'winter' });
  assert.equal(r.season, 'winter');
  assert.ok(r.recommendations.length > 0);
  assert.ok(r.recommendations.every((x) => !['dior-sauvage-edt', 'creed-aventus'].includes(x.cologne.id)));
  assert.ok(r.recommendations.every((x) => x.cologne.seasons.includes('winter')));
  const winterGap = r.gaps.seasons.find((g) => g.season === 'winter')!;
  assert.equal(winterGap.owned.length, 0);
  assert.ok(winterGap.suggestion);
  assert.ok(r.gaps.seasons.find((g) => g.season === 'summer')!.owned.includes('dior-sauvage-edt'));
  assert.ok(r.dupes.some((d) => d.cologne.id === 'armaf-cdni-man'));
  assert.ok(r.profile.accords.length > 0);
  // Empty collection still gets seasonal picks.
  assert.ok(insights(store, { owned: [], saved: [], season: 'summer' }).recommendations.length > 0);
});

test('insights: the owned one that suits the season and the hour comes first', () => {
  const [light, dark] = ['dior-sauvage-edt', store.all().find((c) => c.time === 'night' && c.seasons[0] === 'winter')!.id];
  const winter = insights(store, { owned: [light, dark], saved: [], season: 'winter' }).wear;
  assert.equal(winter.evening[0], dark);
  assert.equal(insights(store, { owned: [dark, light], saved: [], season: 'summer' }).wear.day[0], light);
  assert.deepEqual([...winter.day].sort(), [light, dark].sort());
  assert.deepEqual(insights(store, { owned: [], saved: [], season: 'winter' }).wear, { day: [], evening: [] });
});

test('insights: the pick to wear follows the same season rule as the gaps', () => {
  const owned = ['dior-sauvage-edp', 'chanel-allure-homme-sport'];
  assert.ok(store.get(owned[0])!.seasons.indexOf('winter') >= 2, 'it lists winter, but late');
  const r = insights(store, { owned, saved: [], season: 'winter' });
  assert.deepEqual(r.gaps.seasons.find((g) => g.season === 'winter')!.owned, []);
  // When one of them is made for the season it goes first, at any hour, so "none of yours is made for winter" is never said wrongly.
  const mixed = insights(store, { owned: ['creed-aventus', 'tf-tobacco-vanille'], saved: [], season: 'winter' }).wear;
  assert.equal(mixed.day[0], 'tf-tobacco-vanille');
  assert.equal(mixed.evening[0], 'tf-tobacco-vanille');
});

test('identify: words on the bottle find the right cologne', () => {
  const a = read('DIOR\nSAUVAGE\nEAU DE TOILETTE');
  assert.ok(a.confident);
  assert.equal(a.candidates[0].cologne.id, 'dior-sauvage-edt');
  const b = read('SAUVAGE');
  assert.equal(b.confident, false);
  assert.equal(b.candidates[0].cologne.name, 'Sauvage');
  assert.equal(read('!!!').candidates.length, 0);
  // Letters read together or slightly wrong, as happens with real photos.
  assert.equal(read('BLEUDECHANEL').candidates[0].cologne.id, 'chanel-bleu-de-chanel-edp');
  assert.equal(read('TrerNuit').candidates[0].cologne.id, 'armaf-tres-nuit');
  assert.ok(read('MONT LEGEND BLANC').confident);
  assert.equal(read('ANUTDELHOMME').candidates[0].cologne.id, 'ysl-la-nuit-de-lhomme');
});

test('identify: looks help when the label says little, and a guess is never called certain', () => {
  const bare = read('rabanne', { 'paco-rabanne-invictus': 0.95, 'paco-rabanne-1-million': 0.2 });
  assert.equal(bare.candidates[0].cologne.id, 'paco-rabanne-invictus');
  assert.ok(bare.confident);
  assert.equal(read('VERSACE', { 'versace-pour-homme': 0.6 }).confident, false);
  assert.equal(read('UNHEARDOF GIVENCHY EAU DE PARFUM', { 'givenchy-gentleman-edp': 0.7 }).confident, false);
  assert.equal(read("L'INTERDIT GIVENCHY EAU DE PARFUM", { 'givenchy-gentleman-edp': 0.7 }).candidates[0].cologne.id, 'givenchy-l-interdit');
  // The longer name on the label wins over the shorter one's picture; without the extra word it doesn't.
  const pura = read('ACQUA DI PARMA COLONIA PURA', { 'acqua-di-parma-colonia': 0.9 });
  assert.equal(pura.candidates[0].cologne.id, 'acqua-di-parma-colonia-pura');
  assert.equal(pura.confident, true);
  assert.equal(read('ACQUA DI PARMA COLONIA', { 'acqua-di-parma-colonia': 0.9 }).candidates[0].cologne.id, 'acqua-di-parma-colonia');
  assert.equal(read('DOLCE&GABBANA the one', { 'dg-the-one-edp': 0.9 }).candidates[0].cologne.id, 'dg-the-one-edp');
  assert.equal(read('d L 1 D 0 1 N s Q 1').confident, false); // stray letters are not "D.S."
  assert.equal(read('LEGEND EAU DE TOILETTE', { 'beardo-legend': 0.7 }).confident, false); // more than one house has a Legend
  assert.equal(read('MONTBLANC LEGEND', { 'montblanc-legend': 0.7 }).confident, true);
  assert.ok(read('VERSACE').candidates.length > 1); // brand only: offer that brand's colognes
});

test('pictures: every link is https, and the empty background is trimmed away', async () => {
  for (const c of store.all()) for (const u of [c.officialUrl, c.imageUrl]) if (u) assert.match(u, /^https:\/\//, c.id);
  assert.ok(store.all().filter((c) => c.imageUrl).length >= 90);
  const canvas = createCanvas(400, 200);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 400, 200);
  ctx.fillStyle = '#000';
  ctx.fillRect(300, 80, 20, 40);
  const out = createCanvas(480, 480).getContext('2d');
  out.drawImage(await loadImage(await squarePicture(canvas.toBuffer('image/png'))), 0, 0);
  assert.ok(out.getImageData(240, 60, 1, 1).data[0] < 40, 'the small bottle now fills the height');
  assert.ok(out.getImageData(240, 60, 1, 1).data[3] > 215);
  assert.ok(out.getImageData(20, 240, 1, 1).data[3] < 10, 'and the white around it is see-through');
  const cut = await loadImage((await standing(await squarePicture(canvas.toBuffer('image/png'))))!);
  assert.ok(cut.width < 240 && Math.abs(cut.height - 442) < 8, 'on the shelf nothing is left around the bottle');
  const photo = createCanvas(200, 200);
  photo.getContext('2d').fillRect(0, 0, 200, 200);
  assert.equal(await standing(await squarePicture(photo.toBuffer('image/png'))), null, 'a photo with its background does not stand on the shelf');
  ctx.fillStyle = '#fff';
  ctx.fillRect(302, 82, 16, 36);
  const glass = createCanvas(480, 480).getContext('2d');
  glass.drawImage(await loadImage(await squarePicture(canvas.toBuffer('image/png'))), 0, 0);
  assert.ok(glass.getImageData(240, 240, 1, 1).data[3] > 150, 'a white bottle does not vanish with the background');
  assert.equal((await app.request('/api/colognes/chanel-egoiste-platinum/image')).status, 404);
});

/** A made-up bottle, with a cap and a white label, on a studio background. */
function bottle(glass: string, { cap = '#222', bg = '#fff', table = '' } = {}) {
  const canvas = createCanvas(400, 600), ctx = canvas.getContext('2d');
  const box = (color: string, ...r: [number, number, number, number]) => { ctx.fillStyle = color; ctx.fillRect(...r); };
  box(bg, 0, 0, 400, 600);
  if (table) box(table, 0, 400, 400, 200);
  box(cap, 150, 60, 100, 100);
  box('#8a8a8a', 98, 158, 204, 384); // the edge of the glass
  box(glass, 100, 160, 200, 380);
  box('#fff', 130, 280, 140, 120);
  box('#111', 160, 320, 80, 14);
  return squarePicture(canvas.toBuffer('image/png'));
}

test('tint: the colour of the bottle, not of its background, label or cap', async () => {
  const near = async (pic: Promise<Buffer>, want: string) => {
    const got = await tintOf(await pic);
    assert.match(got ?? '', /^#[0-9a-f]{6}$/);
    const rgb = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
    assert.ok(rgb(got!).every((v, i) => Math.abs(v - rgb(want)[i]) < 22), `${got} is not near ${want}`);
  };
  await near(bottle('#b01020'), '#b01020');
  await near(bottle('#b01020', { bg: '#1c4a7a' }), '#b01020');
  await near(bottle('#141416', { cap: '#d4af37' }), '#141416');
  await near(bottle('#f0d9a8'), '#f0d9a8'); // clear glass shows the pale perfume in it
  await near(bottle('#eceeef'), '#eceeef'); // empty clear glass
  await near(bottle('#ffffff'), '#fbfbfb');
  await near(bottle('#b01020', { bg: '#1c4a7a', table: '#c8a040' }), '#b01020'); // a photo with things around it
  assert.equal(await tintOf(await createCanvas(480, 480).encode('webp')), null, 'nothing in the picture');
});

test('tint: made in the background from the kept picture, stored by picture, and a missing one is just null', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'cologne-tint-')), file = join(dir, 'old.db');
  const url = 'https://pictures.example/red.jpg';
  const rows = [{ id: 'red', name: 'Red', brand: 'Nord', imageUrl: url, top: ['Bergamot', 'Pink Pepper'], heart: ['Moon Dust', 'Tea Rose'], base: ['Virginia Cedar'] },
    { id: 'gone', name: 'Gone', brand: 'Nord', imageUrl: 'https://pictures.example/gone.jpg' }, { id: 'none', name: 'None', brand: 'Nord' }];
  const old = new Store(file);
  old.seed(rows);
  old.db.exec('DROP TABLE tints'); // a database from before tints
  old.db.close();
  const kept = join(dir, 'pictures', `${createHash('sha256').update(`2|${url}`).digest('hex').slice(0, 24)}.webp`);
  mkdirSync(join(dir, 'pictures'));
  writeFileSync(kept, await bottle('#b01020'));
  let s = new Store(file);
  const api = createApp({ store: s, dataDir: dir });
  const get = async (path: string) => (await (await api.request(path)).json()) as any;
  const tints = async () => Object.fromEntries((await get('/api/colognes')).items.map((c: any) => [c.id, c.tint]));
  assert.deepEqual(await tints(), { gone: null, none: null, red: null }, 'a list never waits and never starts anything');
  assert.equal((await api.request('/api/colognes/red/image')).status, 200);
  assert.equal((await api.request('/api/colognes/gone/image')).status, 404);
  await keepTint(s, 'https://pictures.example/gone.jpg', dir); // waits for the ones before it
  const now = await tints();
  assert.match(now.red, /^#[a-c][0-9a-f]{5}$/);
  assert.deepEqual([now.gone, now.none], [null, null]);
  const page = await get('/api/colognes/red');
  assert.equal(page.tint, now.red);
  assert.deepEqual(page.noteSmells, { Bergamot: 'citrus', 'Pink Pepper': 'fresh spicy', 'Moon Dust': null, 'Tea Rose': null, 'Virginia Cedar': 'woody' });
  assert.deepEqual((await get('/api/colognes/none')).noteSmells, {});
  s.db.close();
  s = new Store(file);
  s.seed(rows);
  assert.equal(s.get('red')!.tint, now.red, 'kept over a restart');
  s.seed([{ ...rows[0], imageUrl: 'https://pictures.example/new.jpg' }]);
  assert.equal(s.get('red')!.tint, null, 'another picture, another tint');
  s.db.close();

  // An owned cologne gets its tint with the next sync, from the picture already kept.
  const t = new Store(':memory:');
  t.seed(rows);
  const phone = createApp({ store: t, dataDir: dir });
  const entry = { id: 'red', status: 'owned', addedAt: '2026-01-01T00:00:00Z', left: 0.35, snapshot: { id: 'red', name: 'Red', brand: 'Nord', accords: [] } };
  const sync = async (items: unknown[]) => (await (await phone.request('/api/collection', { method: 'POST', body: JSON.stringify({ items }) })).json()) as any;
  assert.equal((await sync([{ id: 'red', at: 1, entry }])).cards.red.tint, null);
  await keepTint(t, 'https://pictures.example/gone.jpg', dir);
  const again = await sync([]);
  assert.deepEqual([again.cards.red.tint, again.cards.red.left, again.items[0].entry.left], [now.red, 0.35, 0.35]);
  t.db.close();
  rmSync(dir, { recursive: true, force: true });
});

test('a database from before pictures existed is upgraded and keeps its data', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'cologne-')), 'old.db');
  const old = new Store(file);
  old.seed();
  old.event('dior-sauvage-edt', 'view');
  old.db.exec('ALTER TABLE colognes DROP COLUMN image_url; ALTER TABLE colognes DROP COLUMN official_url;');
  old.db.close();
  const s = new Store(file);
  s.seed();
  assert.equal(s.get('dior-sauvage-edt')!.views, 1);
  assert.ok(s.get('dior-sauvage-edt')!.imageUrl);
  s.db.close();
});

test('seed keeps verified notes and counters', () => {
  const s = new Store(':memory:');
  s.seed();
  s.enrich('dior-sauvage-edt', { top: ['Verified Top'], heart: [], base: [], description: 'x' });
  s.event('dior-sauvage-edt', 'view');
  s.seed();
  const c = s.get('dior-sauvage-edt')!;
  assert.deepEqual(c.top, ['Verified Top']);
  assert.equal(c.notesSource, 'scento');
  assert.equal(c.views, 1);
});

test('opening or saving a cologne never moves it in the suggestions or the search', () => {
  const s = new Store(':memory:');
  s.seed();
  const order = () => [insights(s, { owned: [], saved: [], season: 'winter' }).recommendations.map((r) => r.cologne.id), s.search('sauvage').map((r) => r.cologne.id)];
  const before = order();
  // The further down, the more often opened.
  for (const list of before) list.slice(0, 40).forEach((id, n) => { for (let i = 0; i < n; i++) { s.event(id, 'view'); s.event(id, 'save'); } });
  assert.deepEqual(order(), before);
  s.db.close();
});

test('api: health, list, detail, insights, events', async () => {
  assert.equal((await (await app.request('/api/health')).json()).ok, true);
  const list = await (await app.request('/api/colognes?kind=clone&limit=3&page=2')).json();
  assert.equal(list.items.length, 3);
  assert.equal(list.page, 2);
  const bad = await (await app.request('/api/colognes?limit=9999&season=monsoon')).json();
  assert.equal(bad.items.length, 50);
  assert.equal((await app.request('/api/colognes/nope')).status, 404);
  const started = Date.now();
  const d = await (await app.request('/api/colognes/creed-aventus')).json();
  // The page must not wait for the online notes: it answers at once and says they're on the way.
  assert.ok(Date.now() - started < 1000);
  assert.equal(typeof d.enriching, 'boolean');
  assert.ok(d.clones.length >= 3);
  assert.ok(d.similar.length > 0);
  assert.ok(d.buy[0].url.includes('Creed'));
  const clone = await (await app.request('/api/colognes/armaf-cdni-man')).json();
  assert.equal(clone.original.id, 'creed-aventus');
  const ins = await (await app.request('/api/insights', { method: 'POST', body: JSON.stringify({ owned: ['dior-sauvage-edt', 42], saved: 'x' }), headers: { 'content-type': 'application/json' } })).json();
  assert.ok(ins.recommendations.length > 0);
  assert.equal((await app.request('/api/colognes/creed-aventus/events', { method: 'POST', body: '{"type":"hack"}' })).status, 400);
  assert.equal((await app.request('/api/colognes/creed-aventus/events', { method: 'POST', body: '{"type":"save"}' })).status, 200);
  const news = await (await app.request('/api/news')).json();
  const catalog = JSON.parse(readFileSync(CATALOG_FILE, 'utf8'));
  assert.equal(news.popular[0].id, catalog[0].id, 'popular follows the hand-picked catalog, not taps');
  assert.equal(news.trending, undefined);
  const r = news.releases as { date: string; picture: boolean }[];
  assert.equal(r.length, 20);
  assert.ok(r.every((x, i) => x.picture && (i === 0 || r[i - 1].date >= x.date)), 'newest first, all with a photo');
  const s = await (await app.request('/api/search?q=aventus')).json();
  assert.equal(s.items[0].id, 'creed-aventus');
  assert.equal((await app.request('/api/nothing')).status, 404);
});

test('api: identify from an image upload and from text', async () => {
  const form = new FormData();
  form.append('image', new File([new Uint8Array([1, 2, 3])], 'bottle.jpg', { type: 'image/jpeg' }));
  const r = await (await app.request('/api/identify', { method: 'POST', body: form })).json();
  assert.equal(r.confident, true);
  assert.equal(r.candidates[0].id, 'armaf-cdni-man');
  const t = await (await app.request('/api/identify', { method: 'POST', body: '{"text":"Bleu de Chanel Paris"}', headers: { 'content-type': 'application/json' } })).json();
  assert.equal(t.candidates[0].id, 'chanel-bleu-de-chanel-edp');
  const b64 = await (await app.request('/api/identify', { method: 'POST', body: JSON.stringify({ image: 'data:image/jpeg;base64,AQID' }), headers: { 'content-type': 'application/json' } })).json();
  assert.equal(b64.candidates[0].id, 'armaf-cdni-man');
  assert.equal((await app.request('/api/identify', { method: 'POST' })).status, 400);
});

test('a smell family lists colognes whose main accord belongs to it', () => {
  const { items, total } = store.list({ accord: 'vanilla,sweet' }, 1, 50);
  assert.ok(total > 20 && total < store.all().length);
  for (const c of items) assert.ok(['vanilla', 'sweet'].includes(c.accords[0]), c.id);
});

test('collection: the latest change wins on every device, removals included, and other websites are turned away', async () => {
  const send = async (items: unknown, headers = {}) => {
    const r = await app.request('/api/collection', { method: 'POST', body: JSON.stringify({ items }), headers });
    return { status: r.status, items: ((await r.json()) as any).items };
  };
  const entry = (rating: number) => ({ id: 'a', status: 'owned', addedAt: '2026-01-01T00:00:00Z', rating, snapshot: { id: 'a', name: 'A', brand: 'B', accords: [] } });
  assert.equal((await send([{ id: 'a', at: 10, entry: entry(3) }])).items[0].entry.rating, 3);
  assert.equal((await send([{ id: 'a', at: 5, entry: entry(1) }])).items[0].entry.rating, 3, 'an older change must not win');
  assert.equal((await send([])).items.length, 1, 'a new or emptied device gets everything back');
  assert.deepEqual((await send([{ id: 'a', at: 20, entry: null }])).items, [{ id: 'a', at: 20, entry: null }]);
  assert.equal((await send([{ id: 'a', at: 15, entry: entry(4) }])).items[0].entry, null, 'removed stays removed');
  assert.ok((await send([{ id: 'a', at: Date.now() + 1e9, entry: entry(5) }])).items[0].at <= Date.now(), 'a fast clock is capped');
  assert.equal((await send([{ id: 'b', at: 1, entry: { ...entry(1), id: 'b' } }, { id: 'c', at: 1, entry: { id: 'c' } }])).status, 400);
  assert.equal((await send([])).items.length, 1, 'nothing is kept from a refused request');
  assert.equal((await send('x')).status, 400);
  assert.equal((await send([], { origin: 'https://evil.example' })).status, 403);
  assert.equal((await send([], { origin: 'http://localhost:8081' })).status, 200);
  assert.equal((await send([], { origin: 'https://cologne.example.ts.net', 'sec-fetch-site': 'same-origin' })).status, 200, 'behind a proxy');
});

test('a website that points its own name at this computer is turned away, for reading too', async () => {
  const at = (host: string, origin?: string) => app.request(`http://${host}/api/health`, { headers: origin ? { origin } : {} });
  assert.equal((await at('evil.example:8791', 'http://evil.example:8791')).status, 403);
  assert.equal((await at('evil.example')).status, 403);
  assert.equal((await app.request('http://evil.example/')).status, 403);
  for (const host of ['localhost:8787', '127.0.0.1:8787', '[::1]:8787', '192.168.1.50:8787', 'mypc:8787', 'mypc.local', 'cologne.example.ts.net', 'app.localhost']) {
    assert.equal((await at(host)).status, 200, host);
  }
  process.env.ALLOWED_HOSTS = 'cologne.example.com, other.example';
  const listed = createApp({ store, dataDir: '.' });
  delete process.env.ALLOWED_HOSTS;
  assert.equal((await listed.request('http://cologne.example.com/api/health')).status, 200);
  assert.equal((await listed.request('http://evil.example/api/health')).status, 403);
});

test('every answer carries the security headers, and pictures may still be shown by the development page', async () => {
  for (const path of ['/api/health', '/api/nothing', '/api/colognes/creed-aventus']) {
    const h = (await app.request(path)).headers;
    assert.equal(h.get('x-content-type-options'), 'nosniff', path);
    assert.equal(h.get('x-frame-options'), 'DENY');
    assert.equal(h.get('referrer-policy'), 'no-referrer');
    assert.match(h.get('content-security-policy') ?? '', /default-src 'self'.*frame-ancestors 'none'/);
    assert.equal(h.get('strict-transport-security'), null, 'the app is also used over plain http at home');
    assert.equal(h.get('cross-origin-resource-policy'), null);
  }
});

test('limits: big bodies, huge images and photos arriving together', async () => {
  const big = JSON.stringify({ owned: Array(60_000).fill('dior-sauvage-edt'), name: 'x', house: 'y', type: 'view' });
  for (const path of ['/api/insights', '/api/colognes/import', '/api/colognes/creed-aventus/events']) {
    assert.equal((await app.request(path, { method: 'POST', body: big, headers: { 'content-type': 'application/json' } })).status, 413, path);
  }
  const many = JSON.stringify({ owned: Array.from({ length: 600 }, (_, i) => `some-house-cologne-${i}`), saved: [] });
  assert.equal((await app.request('/api/insights', { method: 'POST', body: many, headers: { 'content-type': 'application/json' } })).status, 200);

  const { imageSize } = await import('../src/identify.ts');
  const png = new Uint8Array(33);
  png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(png.buffer).setUint32(16, 10000);
  new DataView(png.buffer).setUint32(20, 8000);
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 17, 8, 0x1f, 0x40, 0x27, 0x10, 3, 0, 0, 0]);
  const webp = new Uint8Array(30);
  webp.set([...'RIFF'].map((x) => x.charCodeAt(0)), 0);
  webp.set([...'WEBPVP8X'].map((x) => x.charCodeAt(0)), 8);
  webp.set([0x0f, 0x27, 0, 0x3f, 0x1f, 0], 24);
  assert.deepEqual(imageSize(png), { width: 10000, height: 8000 });
  assert.deepEqual(imageSize(jpeg), { width: 10000, height: 8000 });
  assert.deepEqual(imageSize(webp), { width: 10000, height: 8000 });
  assert.equal(imageSize(new Uint8Array([1, 2, 3])), null);
  const small = await createCanvas(30, 20).encode('jpeg');
  assert.deepEqual(imageSize(small), { width: 30, height: 20 });
  assert.deepEqual(imageSize(createCanvas(30, 20).toBuffer('image/png')), { width: 30, height: 20 });
  assert.deepEqual(imageSize(await createCanvas(30, 20).encode('webp')), { width: 30, height: 20 });
  for (const img of [png, jpeg, webp]) {
    const r = await app.request('/api/identify', { method: 'POST', body: img, headers: { 'content-type': 'image/jpeg' } });
    assert.equal(r.status, 413);
    assert.equal((await r.json()).error, 'image_too_large');
  }

  let now = 0, most = 0;
  const slow = createApp({ store, dataDir: '.', identify: async () => {
    most = Math.max(most, ++now);
    await new Promise((r) => setTimeout(r, 30));
    now--;
    return { text: label, ...read(label) };
  } });
  const send = () => slow.request('/api/identify', { method: 'POST', body: new Uint8Array([1, 2, 3]), headers: { 'content-type': 'image/jpeg' } });
  const codes = (await Promise.all(Array.from({ length: 6 }, send))).map((r) => r.status);
  assert.equal(most, 1, 'one photo at a time');
  assert.deepEqual(codes.filter((x) => x === 200).length, 4, 'a few wait their turn');
  assert.ok(codes.every((x) => x === 200 || x === 429), codes.join());
  assert.equal((await send()).status, 200, 'and the next one is read again');
});

test('the remote cache keeps the newest answers and never drops picture fingerprints', async () => {
  const { REMOTE_ROWS } = await import('../src/db.ts');
  const s = new Store(':memory:');
  s.cachePut('looks:https://example.com/a.jpg', 'kept');
  for (let i = 0; i < REMOTE_ROWS + 50; i++) s.cachePut(`scento:/search?q=${i}`, { i });
  const rows = (s.db.prepare(`SELECT count(*) AS n FROM remote_cache WHERE key LIKE 'scento:%'`).get() as { n: number }).n;
  assert.equal(rows, REMOTE_ROWS);
  assert.equal(s.cacheGet('looks:https://example.com/a.jpg', 9e9), 'kept');
  assert.deepEqual(s.cacheGet(`scento:/search?q=${REMOTE_ROWS + 49}`, 9e9), { i: REMOTE_ROWS + 49 });
  assert.equal(s.cacheGet('scento:/search?q=0', 9e9), null);
});
