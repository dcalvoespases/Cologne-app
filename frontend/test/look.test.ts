/// <reference types="node" />
// The look and the data behind it, run with: node --test test/
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { LiveCard } from '../src/lib/api';
import { buttonTone, contrast, groundTone, heroGround, strip, wallGround } from '../src/lib/colour.ts';
import { applyCards, readCards, readSaved, short } from '../src/lib/saved.ts';
import type { Settings } from '../src/lib/store';
import { FAMILY_NAMES } from '../src/lib/theme.ts';
import { ago } from '../src/look/ago.ts';
import { columnHeights, ownSmells } from '../src/look/columns.ts';
import { SIGNS } from '../src/look/drawings.ts';
import { familySmells, plain, queryOf, sortKey } from '../src/look/filters.ts';
import { dropPortraits, findPortrait, keepPortrait, onPortraits, portraitKey } from '../src/look/portraits.ts';
import { knownSmells, shapeOf, signOf, tintOf } from '../src/look/smells.ts';

const LANGS = ['en', 'es', 'ca'] as const;
const texts = Object.fromEntries(LANGS.map((l) => [l, JSON.parse(readFileSync(new URL(`../src/i18n/locales/${l}.json`, import.meta.url), 'utf8'))]));

test('every smell the app can name has a picture on a ground its name can be read on', () => {
  const words = Object.keys(texts.en.accord);
  assert.equal(Object.keys(SIGNS).length, 41);
  for (const word of words) assert.ok(signOf(word), `no picture for ${word}`);
  for (const [word, [ground, ...shapes]] of Object.entries(SIGNS)) {
    assert.ok(words.includes(word), `no text for ${word}`);
    assert.ok(shapes.length, word);
    assert.ok(contrast(...strip(ground)) >= 4.5, word);
    assert.ok(contrast(wallGround(ground), '#15181A') >= 4.5, `${word} in a wall`);
  }
});

test('a word without a picture is left out, never guessed', () => {
  for (const word of ['petrichor', '', 'constructor', '__proto__']) assert.equal(signOf(word), null, word);
  assert.deepEqual(knownSmells(['Citrus', 'petrichor', 'citrus', 'woody', 'oud', 'amber']), ['citrus', 'woody', 'oud']);
  assert.deepEqual(knownSmells(undefined), []);
});

test('grounds and buttons can always be read and seen', () => {
  for (const hex of ['#000000', '#FFFFFF', '#777777', '#A9714A', '#FF0000', '#00FF00', '#0000FF', '#F1DCA6', '#7F5F9F']) {
    assert.match(groundTone(hex, 0.8), /^#[0-9a-f]{6}$/);
    assert.match(heroGround(hex, true), /^#[0-9a-f]{6}$/);
    assert.ok(contrast(...strip(hex)) >= 4.5, hex);
    const [ground, text] = buttonTone(hex);
    assert.ok(contrast(ground, '#FFFFFF') >= 3 && contrast(ground, text) >= 4.5, hex);
  }
  assert.deepEqual(strip('#A9714A')[1], '#FFFFFF');
});

test('the colour of a bottle: the owner\'s, its picture\'s, its smell\'s, or a warm grey', () => {
  const own = { shape: 'round', color: '#112233', fake: false } as const;
  assert.equal(tintOf({ accords: ['citrus'], own, tint: '#445566' }), '#112233');
  assert.equal(tintOf({ accords: ['citrus'], tint: '#445566' }), '#445566');
  assert.equal(tintOf({ accords: ['petrichor', 'citrus'], tint: null }), SIGNS.citrus[0]);
  assert.equal(tintOf({ accords: [] }), '#8A7A66');
  assert.equal(shapeOf({ id: 'a', own }), 'round');
  assert.equal(shapeOf({ id: 'a' }), shapeOf({ id: 'a' }));
});

const defaults: Settings = { language: 'en', themeMode: 'auto', hemisphere: 'north', spendingCap: null, expert: false };
const old = { id: 'lumbre', name: 'Lumbre', brand: 'Casa Norte', year: null, kind: 'designer', cloneOf: null, accords: ['woody'], seasons: ['winter'], price: 40, size: 100, concentration: null };
const save = (entry: object, more: object = {}) => ({ entries: { lumbre: { id: 'lumbre', status: 'owned', addedAt: '2026-01-02T10:00:00.000Z', at: 5, wornCount: 3, snapshot: old, ...entry } }, removed: {}, settings: {}, ...more });

test('lists saved by older versions still open, and new fields are checked', () => {
  const before = readSaved(save({}), defaults);
  assert.equal(before.entries.lumbre.wornCount, 3);
  assert.equal(before.entries.lumbre.left, undefined);
  assert.deepEqual(before.cards, {});
  const own = { shape: 'tall', color: '#112233', fake: true };
  const now = readSaved(save({ left: 0.4, snapshot: { ...old, brand: '', own, tint: '#445566' } }), defaults).entries.lumbre;
  assert.deepEqual([now.left, now.snapshot.brand, now.snapshot.own, now.snapshot.tint], [0.4, '', own, '#445566']);
  assert.equal(short(now.snapshot).own?.shape, 'tall');
  const bad = readSaved(save({ left: 7, snapshot: { ...old, own: { shape: 'cube', color: 'red' }, tint: 'red' } }, { cards: { x: 3, y: { name: 1 } } }), defaults);
  assert.deepEqual([bad.entries.lumbre.left, bad.entries.lumbre.snapshot.own, bad.entries.lumbre.snapshot.tint, bad.cards], [undefined, undefined, undefined, {}]);
});

test('what the server finds out later reaches the kept copy without counting as a change of the owner\'s', () => {
  const { entries } = readSaved(save({}), defaults);
  const card = { ...old, brand: 'Casa Norte', accords: ['woody', 'amber'], tint: '#445566', smells: ['woody', 'amber'], when: 'day', lookup: null, worn: 3 };
  const cards = readCards({ lumbre: card, other: { ...card, name: 'Otra' } }) as Record<string, LiveCard>;
  const next = applyCards(entries, cards);
  assert.deepEqual(next.lumbre.snapshot.accords, ['woody', 'amber']);
  assert.equal((next.lumbre as { at?: number }).at, 5);
  assert.equal('smells' in next.lumbre.snapshot, false);
  assert.deepEqual(Object.keys(next), ['lumbre']);
  assert.equal(applyCards(next, cards), next); // nothing new: the same list, so nothing is drawn again
});

test('how long ago, counted in wear days', () => {
  const now = new Date(2026, 11, 31, 12);
  const at = (days: number, h = 12) => new Date(2026, 11, 31 - days, h).toISOString();
  assert.equal(ago(at(9), now, 'en'), '9 days ago');
  assert.equal(ago(at(0, 1), now, 'en'), 'yesterday'); // 01:00 is still last night
  assert.equal(ago(at(14), now, 'es'), 'hace 2 semanas');
  assert.equal(ago(at(120), now, 'en'), '4 months ago');
});

test('the three languages have the same texts with the same blanks', () => {
  const flat = (o: object, path = ''): [string, string][] => Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' ? [[path + k, v] as [string, string]] : flat(v, `${path}${k}.`)));
  const blanks = (s: string) => [...s.matchAll(/\{\{\w+\}\}/g)].map((m) => m[0]).sort().join();
  const en = flat(texts.en);
  for (const l of LANGS) {
    const other = new Map(flat(texts[l]));
    assert.deepEqual([...other.keys()].sort(), en.map(([k]) => k).sort(), l);
    for (const [k, v] of en) {
      assert.ok(other.get(k)!.trim(), `${l} ${k} is empty`);
      assert.equal(blanks(other.get(k)!), blanks(v), `${l} ${k}`);
    }
  }
  assert.doesNotMatch(en.map(([, v]) => v).join('\n'), /\bclones?\b/i);
});

test('a bottle keeps only its newest portrait, and none once it is gone', async () => {
  const kept = new Map<string, Response>(), site = 'http://localhost';
  const at = (k: string | { url: string }) => new URL(typeof k === 'string' ? k : k.url, site).href;
  Object.assign(globalThis, { caches: { open: async () => ({
    match: async (k: string) => kept.get(at(k))?.clone(), put: async (k: string, r: Response) => { kept.set(at(k), r); },
    keys: async () => [...kept.keys()].map((url) => ({ url })), delete: async (k: { url: string }) => kept.delete(at(k)),
  }) } });
  const item = { id: 'mine/1', name: 'Lumbre', brand: '', accords: ['woody'], tint: '#445566' }, other = { ...item, id: 'mine/10' };
  let told = 0;
  const stop = onPortraits(() => { told++; });
  assert.equal(await findPortrait(item, 'none'), null);
  await keepPortrait(item, 'none', new Blob(['a']));
  await keepPortrait(item, 'box', new Blob(['b']));
  await keepPortrait(other, 'none', new Blob(['c']));
  const url = await findPortrait(item, 'none');
  assert.match(url!, /^blob:/);
  assert.equal(await findPortrait(item, 'none'), url);
  const found = { ...item, brand: 'Casa Norte' }; // its brand was found: another drawing
  assert.notEqual(portraitKey(found, 'none'), portraitKey(item, 'none'));
  assert.equal(await findPortrait(found, 'none'), null);
  await keepPortrait(found, 'none', new Blob(['d']));
  assert.equal(kept.size, 3);
  await dropPortraits(['mine/10']);
  assert.equal(kept.size, 1);
  assert.equal(told, 4);
  stop();
});

test('price columns: the dearest is the tallest and every price still fits', () => {
  assert.deepEqual(columnHeights([340, 170, 5]), [170, 85, 40]);
  assert.deepEqual(columnHeights([0, 0]), [40, 40]);
});

test('touching blocks take different smells while there are others, and never a guessed one', () => {
  assert.deepEqual(ownSmells([['fruity', 'smoky'], ['fruity', 'smoky'], ['fruity']]), ['fruity', 'smoky', 'fruity']);
  assert.deepEqual(ownSmells([['boozy'], ['rum', 'woody']]), ['boozy', 'woody']); // two words, one colour
  assert.deepEqual(ownSmells([[], ['petrichor']]), [null, null]);
});

test('the smells of a family, and what Browse asks the server', () => {
  assert.deepEqual(familySmells('fruity'), ['fruity', 'coconut']);
  // The most common first; not those of other families, nor those hardly anything smells of.
  assert.deepEqual(familySmells('floral', [{ name: 'iris', count: 20 }, { name: 'citrus', count: 90 }, { name: 'floral', count: 60 }, { name: 'violet', count: 2 }]), ['floral', 'iris']);
  for (const family of FAMILY_NAMES) for (const word of familySmells(family)) assert.ok(signOf(word), word);
  assert.deepEqual(queryOf({ sort: 'price', family: 'fruity', brand: 'Casa Norte' }), { sort: 'price', brand: 'Casa Norte', accord: 'fruity,coconut' });
  assert.equal(queryOf({ sort: 'price', family: 'fruity', smell: 'coconut' }).accord, 'coconut');
  assert.equal(queryOf({ sort: 'price' }).accord, undefined);
  assert.ok(plain('Hermès').includes(plain('HERMES')));
  for (const sort of ['name', 'newest', 'price', 'popular'] as const) for (const l of LANGS) assert.ok(texts[l].browse[sortKey(sort).split('.')[1]], `${sort} in ${l}`);
});
