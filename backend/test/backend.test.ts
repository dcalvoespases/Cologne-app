import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SCENTO_ENABLED = 'false'; // tests never call the network
const { Store } = await import('../src/db.ts');
const { matchScore, normalize, tokens } = await import('../src/text.ts');
const { currentSeason, insights, similar } = await import('../src/recommend.ts');
const { matchText } = await import('../src/identify.ts');
const { createApp } = await import('../src/app.ts');

const store = new Store(':memory:');
store.seed();
const app = createApp({ store, dataDir: '.', ocr: async () => 'ARMAF\nCLUB DE NUIT\nINTENSE MAN\n105ml' });

test('text: accents, case and typos', () => {
  assert.equal(normalize('Égoïste Platinum!'), 'egoiste platinum');
  assert.equal(matchScore(tokens('sauvge'), tokens('Sauvage Dior')), 0.7);
  assert.equal(matchScore(tokens('sau'), tokens('Sauvage')), 0.9);
  assert.equal(matchScore(tokens('xyz'), tokens('Sauvage')), 0);
});

test('catalog: seeded and every clone points at an existing original', () => {
  const all = store.all();
  assert.ok(all.length >= 90);
  for (const c of all.filter((x) => x.kind === 'clone')) assert.ok(store.get(c.cloneOf!), `${c.id} -> ${c.cloneOf}`);
});

test('search: typos and missing accents find the right cologne', () => {
  assert.equal(store.search('sauvge')[0].cologne.brand, 'Dior');
  assert.equal(store.search('egoiste')[0].cologne.id, 'chanel-egoiste-platinum');
  assert.equal(store.search('bleu chanel')[0].cologne.id, 'chanel-bleu-de-chanel-edp');
  assert.equal(store.search('').length, 0);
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

test('identify: bottle text matches the right cologne', () => {
  const a = matchText(store, 'DIOR\nSAUVAGE\nEAU DE TOILETTE');
  assert.ok(a.confident);
  assert.equal(a.candidates[0].cologne.id, 'dior-sauvage-edt');
  const b = matchText(store, 'SAUVAGE');
  assert.equal(b.confident, false);
  assert.equal(b.candidates[0].cologne.name, 'Sauvage');
  assert.equal(matchText(store, '!!!').candidates.length, 0);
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
