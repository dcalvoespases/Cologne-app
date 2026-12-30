/// <reference types="node" />
// Pure logic of the app, run with: node --test test/
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseMoney } from '../src/lib/money.ts';
import { choose, dayBefore, partNow, sameDay, wearDay } from '../src/lib/wear.ts';
import type { Entry } from '../src/lib/store';

test('money fields read amounts the way people write them', () => {
  for (const [text, n] of [['1.500', 1500], ['1,500', 1500], ['1500', 1500], ['12,5', 12.5], ['12.50', 12.5], ['0', 0], ['1.500.000', 1500000], ['1,500.75', 1500.75], ['1.500,75', 1500.75], ['0,500', 0.5], ['€ 45', 45]] as const) {
    assert.equal(parseMoney(text), n, text);
  }
  assert.equal(parseMoney(''), undefined);
  assert.equal(parseMoney(','), undefined);
});

test('a wear day and the evening end at 05:00', () => {
  const at = (h: number, m = 0, day = 10) => new Date(2026, 11, day, h, m);
  assert.equal(wearDay(at(0, 30, 11)), wearDay(at(23, 58, 10)));
  assert.notEqual(wearDay(at(5, 0, 11)), wearDay(at(23, 58, 10)));
  assert.ok(sameDay(at(23, 58).toISOString(), at(0, 3, 11)));
  assert.ok(dayBefore(at(20).toISOString(), at(9, 0, 11)));
  assert.equal(partNow(at(0, 30)), 'evening');
  assert.equal(partNow(at(5)), 'day');
  assert.equal(partNow(at(18)), 'evening');
});

test('yesterday\'s bottle is not suggested again while another one suits the season', () => {
  const now = new Date(2026, 11, 11, 9);
  const e = (id: string, seasons: string[], lastWorn?: Date) => ({ id, status: 'owned', addedAt: '', snapshot: { id, name: id, seasons }, lastWorn: lastWorn?.toISOString() }) as unknown as Entry;
  const yesterday = new Date(2026, 11, 10, 10);
  const entries = { a: e('a', ['winter'], yesterday), b: e('b', ['summer']), c: e('c', ['winter', 'autumn']) };
  assert.deepEqual(choose(['a', 'b', 'c'], entries, 'winter', now), { front: 'c', after: 'a' });
  // Nothing else suits winter: repeat it.
  assert.deepEqual(choose(['a', 'b'], entries, 'winter', now), { front: 'a' });
  // Not worn yesterday: the first one.
  assert.deepEqual(choose(['c', 'a'], entries, 'winter', now), { front: 'c' });
});
