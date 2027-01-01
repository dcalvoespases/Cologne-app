/// <reference types="node" />
// What the 3D shelf is told about each bottle, run with: node --test test/
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Entry } from '../src/lib/store';
import { findBottles, inOrder, likeness, shelfBottle } from '../src/shelf3d/data.ts';

const entry = (id: string, snapshot: object = {}, more: object = {}) => ({
  id, status: 'owned', addedAt: '2026-05-01T10:00:00.000Z', ...more,
  snapshot: { id, name: 'Brisa', brand: 'Casa Norte', accords: ['woody'], seasons: [], ...snapshot },
}) as unknown as Entry;
const bottle = (e: Entry) => shelfBottle(e, (w) => `<${w}>`, 'Copy');

test('a bottle added by hand keeps the shape and colour the owner chose, whatever its name', () => {
  const own = { shape: 'round', color: '#3F7A5A', fake: false };
  const b = bottle(entry('a', { name: 'Eros', brand: 'Versace', tint: '#112233', own }));
  assert.deepEqual([b.draw, b.color, b.plain, b.like, b.note], [['round', '#3F7A5A'], '#3F7A5A', true, undefined, null]);
  const copy = bottle(entry('a', { own: { ...own, fake: true } }));
  assert.deepEqual([copy.line, copy.note], ['Copy', 'Copy']);
});

test('what is not known is not invented', () => {
  const b = bottle(entry('a', { brand: '', accords: ['petrichor'] }));
  assert.deepEqual([b.brand, 'ml' in b, b.left, b.line, b.color], ['', false, 0.8, '', '#8A7A66']);
  const known = bottle(entry('a', { tint: '#112233' }, { bottleSize: 50, left: 0 }));
  assert.deepEqual([known.ml, known.left, known.line, known.color, known.plain], [50, 0, '<woody>', '#112233', false]);
  assert.deepEqual(known.draw, bottle(entry('a', { tint: '#112233', name: 'Other' })).draw);
});

test('only the very bottle that was modelled gets its likeness', () => {
  assert.equal(likeness('Giorgio Armani', 'Acqua di Giò'), 'gio');
  assert.equal(likeness('Chanel', 'Bleu de Chanel Eau de Parfum'), 'bleu');
  assert.equal(likeness('Hermès', "Terre d'Hermès"), 'terre');
  for (const [brand, name] of [['Giorgio Armani', 'Acqua di Giò Profondo'], ['Versace', 'Eros Flame'], ['Creed', 'Neroli Sauvage'], ['Libertine', 'Eros Fig'], ['', 'Eros']]) assert.equal(likeness(brand, name), undefined, name);
});

test('the newest bottle is the last one, and wearing one moves nothing', () => {
  const list = { b: entry('b', {}, { addedAt: '2026-06-01T10:00:00.000Z' }), a: entry('a', {}, { lastWorn: '2026-07-01T10:00:00.000Z', wornCount: 9 }), c: entry('c', {}, { status: 'saved' }) };
  assert.deepEqual(inOrder(list).map((e) => e.id), ['a', 'b']);
});

test('finding by name, brand or smell, with or without accents', () => {
  const list = [entry('a', { name: 'Océano' }), entry('b', { brand: 'Taller Sur', accords: ['citrus'] })];
  assert.deepEqual(findBottles(list, 'oceano', (w) => w), ['a']);
  assert.deepEqual(findBottles(list, 'SUR  citr', (w) => w), ['b']);
  assert.deepEqual(findBottles(list, 'sur wood', (w) => w), []);
  assert.deepEqual(findBottles(list, ' ', (w) => w), ['a', 'b']);
});
