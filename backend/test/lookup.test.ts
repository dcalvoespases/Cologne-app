import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.SCENTO_ENABLED = 'false'; // tests never call the network
const { Store } = await import('../src/db.ts');
const { createLookup } = await import('../src/lookup.ts');
const { createApp } = await import('../src/app.ts');
const { proposedName } = await import('../src/identify.ts');
const { insights } = await import('../src/recommend.ts');
const { createCanvas, loadImage } = await import('@napi-rs/canvas');
type Source = import('../src/lookup.ts').Source;
type Candidate = import('../src/db.ts').Candidate;

const DAY = 86_400_000, HOUR = 3_600_000;
const look = { shape: 'tall', color: '#aabbcc', fake: false } as const;
const web = (name: string, brand: string, more: Partial<Candidate> = {}): Candidate => ({ ref: `beauty-${brand}-${name}`, source: 'openbeautyfacts', name, brand, ...more });
const dir = mkdtempSync(join(tmpdir(), 'cologne-lookup-'));
test.after(() => rmSync(dir, { recursive: true, force: true }));

/** A small invented catalog and a web that answers what the test says. */
function setup(answer: Source = async () => [], sources: Source[] = [answer]) {
  const store = new Store(':memory:');
  const row = (id: string, name: string, brand: string, more = {}) => ({ id, name, brand, accords: ['woody', 'amber', 'citrus', 'musky'], seasons: ['winter' as const], ...more });
  store.seed([
    row('nord-leather', 'Vibrant Leather', 'Nord', { concentration: 'EDP' }),
    row('nord-egoista', 'Egoïsta Night', 'Nord', { time: 'night', top: ['Rose'], price: 90 }),
    row('alba-legend', 'Legend', 'Alba'), row('nord-legend', 'Legend', 'Nord'),
    row('nord-blue-edt', 'Blue Hour', 'Nord', { concentration: 'EDT' }),
    row('nord-blue-edp', 'Blue Hour Eau de Parfum', 'Nord', { concentration: 'EDP', accords: ['vanilla', 'oud'] }),
    row('nord-x', 'X', 'Nord'), row('alba-numbers', '9.60 Sport', 'Alba', { cloneOf: 'nord-legend', kind: 'clone' }),
    row('alba-vanilla-women', 'Vanilla Pour Femme', 'Alba'), row('alba-oud', 'Oud & Oud', 'Alba'), row('nord-oud', 'Leather Oud', 'Nord'),
  ]);
  const clock = { t: Date.parse('2026-06-01T10:00:00Z') };
  const asked: string[] = [];
  const spied = sources.map((s): Source => (st, name) => { asked.push(name); return s(st, name); });
  const lookup = createLookup(store, { sources: spied, now: () => clock.t });
  const app = createApp({ store, dataDir: dir, lookup });
  const send = async (method: string, path: string, body: unknown) => {
    const r = await app.request(path, { method, body: JSON.stringify(body), headers: { 'content-type': 'application/json' } });
    return { status: r.status, body: await r.json() as any };
  };
  const add = async (name: string, more = {}) => (await send('POST', '/api/colognes', { name, ...look, ...more })).body.card;
  const now = async (id: string) => { await lookup.tick(); return (await (await app.request(`/api/colognes/${id}`)).json()) as any; };
  const act = async (id: string, action: string, ref?: string) => (await send('POST', `/api/colognes/${id}/lookup`, { action, ref }));
  return { store, clock, asked, lookup, app, send, add, now, act };
}

test('lookup: the same name in the catalog fills everything in at once, whatever the accents, the case, the brand or the size', async () => {
  const s = setup();
  for (const name of ['egoista night', 'EGOÏSTA  NIGHT', 'Nord Egoista Night', 'Egoista Night by', 'Egoïsta Night 100 ml', 'Egoista Night pour homme', 'EgoistaNight']) {
    const c = await s.add(name);
    if (name.endsWith('by')) { assert.equal(c.brand, '', 'an extra word is not the same name'); continue; }
    assert.deepEqual([c.brand, c.lookup.state, c.smells, c.when, c.name], ['Nord', 'found', ['woody', 'amber', 'citrus'], 'evening', name.replace(/\s+/g, ' ')], name);
  }
  const n = await s.add('960 sport');
  assert.equal(n.brand, 'Alba');
  assert.deepEqual(n.like, { id: 'nord-legend', name: 'Legend', brand: 'Nord' });
  assert.deepEqual(s.asked, ['Egoista Night by'], 'the web is not asked for what the catalog knows');
});

test('lookup: a longer or shorter name, a typing error, several brands and very short names are only asked about', async () => {
  const s = setup();
  for (const [name, refs] of [
    ['Oud Vibrant Leather', ['nord-leather']], ['Vibrnat Leather', ['nord-leather']], ['Legend', ['alba-legend', 'nord-legend']],
    ['X', ['nord-x']], ['Vanilla', ['alba-vanilla-women']],
  ] as const) {
    const { id } = await s.add(name);
    const c = await s.now(id);
    assert.equal(c.brand, '', name);
    assert.equal(c.lookup.state, name === 'Vanilla' ? 'notfound' : 'asking', name);
    assert.deepEqual(c.lookup.options.map((o: Candidate) => o.ref).sort(), name === 'Vanilla' ? [] : [...refs], name);
  }
  assert.equal((await s.add('Nord X')).brand, 'Nord', 'next to its brand a short name is believed');
  assert.equal((await s.add('Legend Alba')).brand, 'Alba', 'and the brand settles a shared one');
  assert.equal((await s.now((await s.add('عطر')).id)).lookup.state, 'notfound');
});

test('lookup: several versions of one house give the brand, and ask which one smells like it', async () => {
  const s = setup();
  const c = await s.add('Blue Hour');
  assert.deepEqual([c.brand, c.lookup.state, c.smells, c.concentration], ['Nord', 'asking', [], null]);
  assert.equal(c.lookup.options.length, 2);
  const edp = await s.add('Blue Hour EDP');
  assert.deepEqual([edp.lookup.state, edp.smells], ['found', ['vanilla', 'oud']]);
  const other = await s.add('Blue Hour Extrait');
  assert.deepEqual([other.brand, other.smells, other.lookup.state], ['Nord', [], 'asking'], 'a strength it does not have is another smell');
  const picked = (await s.act(c.id, 'accept', 'nord-blue-edt')).body.card;
  assert.deepEqual([picked.lookup.state, picked.concentration, picked.name], ['found', 'EDT', 'Blue Hour']);
  const kept = (await s.act(other.id, 'none')).body.card;
  assert.deepEqual([kept.brand, kept.lookup.state, kept.lookup.options], ['Nord', 'found', []], 'none of these versions, but still that house');
  assert.equal((await s.act(c.id, 'accept', 'nord-x')).status, 409, 'only what was offered');
});

test('lookup: the web fills in later, one brand only, and only the name goes out', async () => {
  const s = setup(async (_, name) => (name === 'Rebelde Uno' ? [web('Eau de parfum hombre Rebeldé Uno', 'Deliplus', { concentration: 'EDP', gender: 'masculine' }), web('Rebelde Uno', 'Mercadona')]
    : name === 'Dos Casas' ? [web('Dos Casas', 'Alba'), web('Dos Casas', 'Nord')] : []));
  const c = await s.add('Rebelde Uno EDP 100ml', { color: '#112233' });
  assert.equal(c.lookup.state, 'searching');
  const done = await s.now(c.id);
  assert.deepEqual([done.brand, done.concentration, done.lookup.state, done.enriching, done.name, done.own], ['Deliplus', 'EDP', 'found', false, 'Rebelde Uno EDP 100ml', { ...look, color: '#112233' }]);
  assert.deepEqual(s.asked, ['Rebelde Uno'], 'no size, shape, color or anything else');
  assert.equal((await s.now((await s.add('Rebelde Uno')).id)).brand, 'Deliplus');
  assert.equal((await s.now((await s.add('Dos Casas')).id)).lookup.state, 'asking');
});

test('lookup: tries again after a day, a week and a month, then stops; being offline is no try; a restart forgets nothing', async () => {
  const file = join(dir, 'restart.db');
  let store = new Store(file);
  let t = 1_000_000_000_000, asked = 0;
  let answer: Candidate[] | null = null;
  const source: Source = async () => { asked++; return answer; };
  const id = 'mine-00000000-0000-4000-8000-000000000001';
  store.addMine(id, 'Inventada', look, null);
  store.syncCollection([{ id, at: 1, entry: { id, snapshot: {} } }]);
  let lookup = createLookup(store, { sources: [source], now: () => t });
  lookup.start(id);
  await lookup.tick();
  assert.deepEqual([asked, store.lookup(id)!.state, store.lookup(id)!.tries, store.lookup(id)!.nextAt], [1, 'searching', 0, t + HOUR]);
  store.db.close();
  store = new Store(file); // the server starts again
  store.seed([]);
  lookup = createLookup(store, { sources: [source], now: () => t });
  await lookup.tick();
  assert.equal(asked, 1, 'not before its time');
  answer = [];
  t += HOUR;
  await lookup.tick();
  for (const [i, wait] of [DAY, 7 * DAY, 30 * DAY].entries()) {
    assert.deepEqual([asked, store.lookup(id)!.state, store.lookup(id)!.nextAt], [i + 2, 'notfound', t + wait]);
    t += wait - 1;
    await lookup.tick();
    assert.equal(asked, i + 2);
    t += 1;
    await lookup.tick();
  }
  assert.deepEqual([asked, store.lookup(id)!.nextAt], [5, null]);
  t += 365 * DAY;
  await lookup.tick();
  assert.equal(asked, 5, 'it stopped');
  // By hand it starts over, and this time it is there.
  answer = [web('Inventada', 'Nord')];
  lookup.start(id);
  await lookup.tick();
  assert.deepEqual([store.get(id)!.brand, store.lookup(id)!.state], ['Nord', 'found']);
  store.db.close();
});

test('lookup: one at a time, not for what was removed, and an answer for an old name is thrown away', async () => {
  let now = 0, most = 0, open: () => void = () => undefined;
  const gate = new Promise<void>((r) => { open = r; });
  const s = setup(async (_, name) => { most = Math.max(most, ++now); await gate; now--; return [web(name, 'Alba')]; });
  const [a, b, c] = [await s.add('Primera Cosa'), await s.add('Segunda Cosa'), await s.add('Tercera Cosa')];
  s.store.syncCollection([{ id: c.id, at: Date.now() + 1000, entry: null }]);
  await s.send('PATCH', `/api/colognes/${a.id}`, { name: 'Vibrant Leather' });
  open();
  assert.equal((await s.now(b.id)).brand, 'Alba');
  const renamed = await s.now(a.id);
  assert.deepEqual([renamed.name, renamed.brand, renamed.lookup.found.name], ['Vibrant Leather', 'Nord', 'Vibrant Leather']);
  assert.equal(most, 1);
  assert.ok(!s.asked.includes('Tercera Cosa'));
});

test('lookup: "not right" undoes a find for good, and the owner\'s own words are never touched', async () => {
  const s = setup();
  const c = await s.add('Egoista Night', { fake: false });
  assert.equal(c.brand, 'Nord');
  await s.act(c.id, 'wrong');
  const after = await s.now(c.id);
  assert.deepEqual([after.brand, after.smells, after.seasons, after.top, after.price, after.time, after.cloneOf], ['', [], [], [], null, null, null]);
  assert.deepEqual([after.name, after.own, after.lookup.state, after.lookup.options], ['Egoista Night', look, 'notfound', []]);
  await s.act(c.id, 'again');
  assert.equal((await s.now(c.id)).brand, '', 'a refused match never comes back');
  const l = await s.add('Legend');
  await s.act(l.id, 'none');
  assert.deepEqual((await s.now(l.id)).lookup.options, []);
  // A new name starts from nothing; only another way of typing it doesn't.
  await s.send('PATCH', `/api/colognes/${c.id}`, { name: 'Vibrant Leather', color: '#000000', shape: 'round' });
  const renamed = (await s.send('PATCH', `/api/colognes/${c.id}`, { name: 'vibrant leather' })).body.card;
  assert.deepEqual([renamed.brand, renamed.name, renamed.own], ['Nord', 'vibrant leather', { shape: 'round', color: '#000000', fake: false }]);
});

test('lookup: a fake only gets the brand, from the catalog, and never goes to the web', async () => {
  const s = setup(async (_, name) => [web(name, 'Alba')]);
  const c = await s.add('Egoista Night', { fake: true });
  assert.deepEqual([c.brand, c.smells, c.seasons, c.when, c.price, c.lookup.state], ['Nord', [], [], null, null, 'found']);
  const blue = await s.add('Blue Hour', { fake: true });
  assert.deepEqual([blue.brand, blue.lookup.state], ['Nord', 'found'], 'which version it copies does not matter');
  const unknown = await s.now((await s.add('Nada Conocido', { fake: true })).id);
  assert.deepEqual([unknown.brand, unknown.lookup.state, unknown.lookup.nextTry, unknown.buy], ['', 'notfound', null, []]);
  const legend = await s.add('Legend', { fake: true });
  const picked = (await s.act(legend.id, 'accept', 'alba-legend')).body.card;
  assert.deepEqual([picked.brand, picked.smells], ['Alba', []]);
  assert.deepEqual(s.asked, []);
  const real = (await s.send('PATCH', `/api/colognes/${c.id}`, { fake: false })).body.card;
  assert.equal(real.smells.length, 3);
});

test('mine: lives in the collection like any other, and a find reaches the saved copy without winning over a wear', async () => {
  let known = false;
  const s = setup(async (_, name) => (known ? [web(name, 'Alba')] : []));
  const r = (await s.send('POST', '/api/colognes', { name: 'Cosa Nueva', ...look })).body;
  const id = r.card.id;
  assert.equal(r.item.entry.status, 'owned');
  assert.deepEqual([r.card.tint, r.item.entry.snapshot.tint], ['#aabbcc', '#aabbcc'], 'its own colour');
  await s.lookup.tick();
  const sync = async (items: unknown[] = []) => (await s.send('POST', '/api/collection', { items })).body;
  // The phone logs a wear before the brand is found, with its old copy of the card.
  const at = r.item.at + 5;
  const worn = { ...r.item.entry, wornCount: 2, lastWorn: '2026-06-01T09:00:00Z', left: 0.4 };
  s.clock.t = Date.now();
  await sync([{ id, at, entry: worn }]);
  known = true;
  s.clock.t += 2 * DAY;
  await s.lookup.tick();
  const { items, cards } = await sync();
  assert.deepEqual([items[0].at <= at, items[0].entry.wornCount, items[0].entry.snapshot.brand, items[0].entry.snapshot.own.color], [true, 2, 'Alba', '#aabbcc']);
  assert.deepEqual([cards[id].brand, cards[id].left, cards[id].worn, cards[id].lastWorn, cards[id].lookup.state], ['Alba', 0.4, 2, '2026-06-01T09:00:00Z', 'found']);
  // Not part of the catalog: no brand list, no list, no suggestion; but it is found by searching, and insights knows it is owned.
  assert.ok(!s.store.all().some((c) => c.id === id) && !s.store.facets().brands.some((b) => b.name === ''));
  const search = async () => ((await (await s.app.request('/api/search?q=cosa+nueva')).json()) as any).items.map((c: any) => c.id);
  assert.deepEqual(await search(), [id]);
  assert.deepEqual(insights(s.store, { owned: [id], saved: [] }).wear.day, [id]);
  const twin = await s.add('Egoista Night');
  assert.ok(!insights(s.store, { owned: [twin.id], saved: [], season: 'winter' }).recommendations.some((x) => x.cologne.id === 'nord-egoista'));
  // Removed and put back.
  await new Promise((ok) => setTimeout(ok, 15));
  await sync([{ id, at: Date.now(), entry: null }]);
  assert.deepEqual(await search(), []);
  await new Promise((ok) => setTimeout(ok, 5));
  const back = await sync([{ id, at: Date.now(), entry: worn }]);
  assert.equal(back.cards[id].brand, 'Alba');
  // A server that lost everything gets it again from the phone.
  const empty = setup();
  const again = (await empty.send('POST', '/api/collection', { items: [{ id, at: 5, entry: back.items.find((i: any) => i.id === id).entry }] })).body;
  assert.deepEqual([again.cards[id].name, again.cards[id].own], ['Cosa Nueva', look]);
  assert.equal((await empty.send('POST', '/api/collection', { items: [{ id: `${id}0`, at: 5, entry: { ...worn, id: `${id}0` } }] })).body.cards[`${id}0`], undefined);
});

test('mine: what is not right is refused, and the photo is kept small and without what was hidden in it', async () => {
  const s = setup();
  for (const bad of [{}, { name: '' }, { name: ' \u0000 ' }, { name: 'x'.repeat(81) }, { name: 5 }, { shape: 'star' }, { color: 'red' }, { color: '#12345' }, { fake: 'yes' }]) {
    const body = Object.keys(bad).length ? { name: 'Bien', ...look, ...bad } : {};
    assert.equal((await s.send('POST', '/api/colognes', body)).status, 400, JSON.stringify(bad));
  }
  const canvas = createCanvas(300, 200);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#336699';
  ctx.fillRect(0, 0, 150, 200);
  const plain = canvas.toBuffer('image/jpeg');
  // A comment and a location block, as phones write them, right after the start of the file.
  const secret = Buffer.from('Exif\0\0SECRET-PLACE-41.38');
  const photo = Buffer.concat([plain.subarray(0, 2), Buffer.from([0xff, 0xe1, 0, secret.length + 2]), secret, plain.subarray(2)]);
  const { body } = await s.send('POST', '/api/colognes', { name: 'Con Foto', ...look, photo: `data:image/jpeg;base64,${photo.toString('base64')}` });
  assert.equal(body.card.picture, true);
  const files = () => (existsSync(join(dir, 'pictures')) ? readdirSync(join(dir, 'pictures')) : []);
  assert.equal(files().length, 1);
  assert.ok(!readFileSync(join(dir, 'pictures', files()[0])).includes('SECRET'));
  const img = await s.app.request(`/api/colognes/${body.card.id}/image`);
  assert.equal(img.headers.get('cache-control'), 'private, no-cache');
  assert.equal((await loadImage(Buffer.from(await img.arrayBuffer()))).width, 480);
  const first = files()[0];
  await s.send('PATCH', `/api/colognes/${body.card.id}`, { photo: photo.toString('base64') });
  assert.ok(files().length === 1 && files()[0] !== first, 'the old photo is gone');
  assert.equal((await s.send('PATCH', `/api/colognes/${body.card.id}`, { photo: null })).body.card.picture, false);
  assert.equal(files().length, 0);
  const png = Buffer.alloc(33);
  png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  png.writeUInt32BE(10000, 16);
  png.writeUInt32BE(8000, 20);
  const before = s.store.mine().length;
  assert.equal((await s.send('POST', '/api/colognes', { name: 'A', ...look, photo: png.toString('base64') })).status, 413);
  png.writeUInt32BE(10, 16);
  png.writeUInt32BE(10, 20);
  assert.equal((await s.send('POST', '/api/colognes', { name: 'A', ...look, photo: png.toString('base64') })).status, 422, 'broken');
  assert.equal((await s.send('POST', '/api/colognes', { name: 'A', ...look, photo: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString('base64') })).status, 422);
  assert.equal((await s.send('POST', '/api/colognes', { name: 'A', ...look, photo: 'x'.repeat(9e6) })).status, 413);
  assert.equal(s.store.mine().length, before, 'nothing half saved');
  assert.equal((await s.send('PATCH', '/api/colognes/nord-x', { name: 'Hack' })).status, 404, 'the catalog is not the owner\'s to edit');
  assert.equal((await s.act('nord-x', 'wrong')).status, 404);
  assert.equal((await s.act(body.card.id, 'hack')).status, 400);
});

test('mine: a database from before gets the new table and keeps its data', () => {
  const file = join(dir, 'old.db');
  const old = new Store(file);
  old.seed();
  old.db.exec('DROP TABLE mine'); // as every database was until now
  old.syncCollection([{ id: 'creed-aventus', at: 7, entry: { id: 'creed-aventus', status: 'owned', wornCount: 3 } }]);
  old.event('creed-aventus', 'view');
  const before = old.db.prepare('SELECT count(*) AS n FROM colognes').get();
  old.db.close();
  const s = new Store(file);
  s.seed();
  assert.deepEqual(s.db.prepare('SELECT count(*) AS n FROM colognes').get(), before);
  assert.deepEqual(s.syncCollection([]), [{ id: 'creed-aventus', at: 7, entry: { id: 'creed-aventus', status: 'owned', wornCount: 3 } }]);
  assert.equal(s.get('creed-aventus')!.views, 1);
  const id = 'mine-00000000-0000-4000-8000-000000000002';
  s.addMine(id, 'Mía', look, null);
  s.seed(); // the next start
  assert.deepEqual([s.get(id)!.name, s.get(id)!.own], ['Mía', look]);
  s.db.close();
});

test('identify: the words on an unknown bottle become a name to start from', () => {
  assert.equal(proposedName('COMO TÚ\nREBEL\nEAU DE PARFUM\n100 ml e 3.4 fl.oz\nvaporisateur natural spray\nREBEL'), 'Como Tú Rebel');
  assert.equal(proposedName('9.60\nSport Water'), '9.60 Sport Water');
  assert.equal(proposedName('100 ml'), null);
  assert.equal(proposedName('| - 7'), null);
});

test('outside answers: only short plain text of real perfumes gets in, whatever they send', async () => {
  const { stdout } = await import('node:child_process').then(({ execFileSync }) => ({ stdout: execFileSync(process.execPath, ['--input-type=module', '-e', `
    process.env.SCENTO_ENABLED = 'true';
    const { Store } = await import(${JSON.stringify(new URL('../src/db.ts', import.meta.url).href)});
    const { beautyFacts, scentoNames } = await import(${JSON.stringify(new URL('../src/scento.ts', import.meta.url).href)});
    const calls = [];
    let body;
    globalThis.fetch = async (u, o) => { calls.push([new URL(u).host, new URL(u).searchParams.get('search_terms') ?? new URL(u).searchParams.get('q'), JSON.stringify(o.headers)]); return new Response(body); };
    const s = new Store(':memory:');
    body = JSON.stringify({ products: [{ product_name: 'Eau de parfum hombre Prueba\\u0000', brands: 'Mercadona, Deliplus' }, { product_name: 'Prueba gel de ducha', brands: 'Alba' }, { product_name: { x: 1 }, brands: 'B' }, null, { product_name: 'Colonia ' + 'x'.repeat(500), brands: 'Alba' }] });
    const good = await beautyFacts(s, 'Prueba & uno');
    body = JSON.stringify({ detail: { matches: 'no' } });
    const odd = await scentoNames(s, 'uno');
    body = '{"a":"' + 'x'.repeat(3e6) + '"}';
    const big = await scentoNames(s, 'dos');
    body = '<html>';
    const html = await scentoNames(s, 'tres');
    console.log(JSON.stringify({ good, odd, big, html, calls }));
  `]).toString() }));
  const r = JSON.parse(stdout);
  assert.equal(r.good.length, 2);
  assert.deepEqual({ ...r.good[0], ref: '' }, { ref: '', source: 'openbeautyfacts', name: 'Eau de parfum hombre Prueba', brand: 'Mercadona', concentration: 'EDP', gender: 'masculine' });
  assert.ok(r.good[1].name.length <= 120);
  assert.deepEqual([r.odd, r.big, r.html], [[], null, null]);
  assert.deepEqual(r.calls[0], ['world.openbeautyfacts.org', 'Prueba & uno', JSON.stringify({ 'user-agent': 'CologneApp/1.0 (personal, non-commercial)', accept: 'application/json' })]);
});
