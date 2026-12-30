import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanName, newest, originalOf, perfumes, pyramid, type Product } from '../src/shops.ts';
import { normalize } from '../src/text.ts';

const product = (p: Partial<Product>): Product => ({ title: 'X', handle: 'x', images: [{ src: 'https://cdn.example.com/x.png' }], variants: [{ title: '100 ml', price: '100.00' }], ...p });

test('shops: names lose the brand, the size and the strength', () => {
  assert.equal(cleanName('Made Up House - Night Garden Eau de Parfum 100ml', 'Made Up House'), 'Night Garden');
  assert.equal(cleanName('NIGHT GARDEN (Extrait de Parfum) 3.4 oz', 'Made Up House'), 'Night Garden');
  assert.equal(cleanName('Night Garden for Men', 'Made Up House'), 'Night Garden for Men');
});

test('shops: notes only count when listed as top, heart and base', () => {
  const p = pyramid(normalize('Top notes: Bergamot, Pink Pepper. Heart notes: Rose. Base notes: Vetiver, White Musk.'));
  assert.deepEqual(p, { top: ['Bergamot', 'Pink Pepper'], heart: ['Rose'], base: ['Vetiver', 'Musk'] });
  assert.deepEqual(pyramid(normalize('A rose on top of the world, based on musk.')).top, []);
});

test('shops: sizes of one perfume become one cologne, and the rest of the shop stays out', () => {
  const list = perfumes({ host: 'shop.example.com', brand: 'Made Up House' }, [
    product({ title: 'Night Garden Eau de Parfum 50ml', handle: 'ng-50', variants: [{ title: '50 ml', price: '60.00' }], body_html: '<p>Oud and vanilla for him</p>' }),
    product({ title: 'Night Garden Eau de Parfum 100ml', handle: 'ng-100' }),
    product({ title: 'Night Garden Scented Candle' }),
    product({ title: 'Eau de Parfum Discovery Set' }),
    product({ title: 'Day Garden Eau de Parfum 2ml', variants: [{ title: '2 ml', price: '4.00' }] }),
  ], 0.5);
  assert.equal(list.length, 1);
  const [c] = list;
  assert.deepEqual([c.id, c.name, c.price, c.concentration, c.gender], ['made-up-house-night-garden', 'Night Garden', 30, 'EDP', 'masculine']);
  assert.deepEqual(c.sizes, [50, 100]);
  assert.equal(c.officialUrl, 'https://shop.example.com/products/ng-50');
  assert.ok(c.accords!.includes('oud') && c.seasons!.includes('winter'));
});

test('shops: "inspired by" finds the original only when house and name are both there', () => {
  const pool = [{ id: 'a', name: 'Aventus', brand: 'Creed' }, { id: 'b', name: 'Y', brand: 'Yves Saint Laurent' }];
  assert.equal(originalOf('Aventus by Creed', pool), 'a');
  assert.equal(originalOf('a sunny day', pool), null);
});

test('shops: a new size or a relisting is not a new perfume, and a shop being filled is not a launch', () => {
  const [c] = perfumes({ host: 'shop.example.com', brand: 'Made Up House' }, [
    product({ title: 'Night Garden Eau de Parfum 200ml', created_at: '2026-12-01T10:00:00+01:00' }),
    product({ title: 'Night Garden Candle', created_at: '2019-03-04T10:00:00+01:00' }),
  ], 1);
  assert.equal(c.created, '2019-03-04');
  const e = (id: string, brand: string, created: string, more = {}) => ({ id, name: id, brand, created, kind: 'original' as const, ...more });
  assert.deepEqual(newest([
    e('old', 'A', '2026-01-01'), e('new', 'A', '2026-12-01'), e('third', 'A', '2025-01-01'), e('copy', 'B', '2026-12-02', { kind: 'clone' }), e('hers', 'B', '2026-12-02', { gender: 'feminine' }),
    ...['1', '2', '3', '4'].map((n) => e(n, 'C', '2026-12-03')),
  ]), [{ id: 'new', date: '2026-12-01' }, { id: 'old', date: '2026-01-01' }]);
});
