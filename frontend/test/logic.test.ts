/// <reference types="node" />
// Pure logic of the app, run with: node --test test/
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseMoney } from '../src/lib/money.ts';
import { readSaved } from '../src/lib/saved.ts';
import { canUndo, choose, dayBefore, partNow, sameDay, undoPatch, wearDay, wearPatch, wornIn } from '../src/lib/wear.ts';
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

test('undoing a wear works after saving, also the very first one', () => {
  const now = new Date(2026, 11, 11, 9);
  const saved = (e: Entry) => JSON.parse(JSON.stringify(e)) as Entry;
  const fresh = { id: 'a', status: 'owned', addedAt: '', snapshot: { seasons: [] } } as unknown as Entry;
  const first = saved({ ...fresh, ...wearPatch(fresh, 'day', now) });
  assert.ok(canUndo(first, now));
  const back = { ...first, ...undoPatch(first) };
  assert.deepEqual([back.wornCount, back.lastWorn, back.wornPart, back.undo], [undefined, undefined, undefined, undefined]);
});

test('a bottle worn by day and again at night counts as worn in both', () => {
  const at = (h: number) => new Date(2026, 11, 11, h);
  const fresh = { id: 'a', status: 'owned', addedAt: '', snapshot: { seasons: [] } } as unknown as Entry;
  const day = { ...fresh, ...wearPatch(fresh, 'day', at(9)) };
  const both = { ...day, ...wearPatch(day, 'evening', at(20)) };
  assert.equal(wornIn(both, 'day', at(21)), at(9).toISOString());
  assert.equal(wornIn(both, 'evening', at(21)), at(20).toISOString());
  assert.equal(wornIn(day, 'evening', at(21)), undefined);
  assert.equal(wornIn(both, 'day', new Date(2026, 11, 12, 9)), undefined);
});

test('a damaged or newer save opens with whatever can be shown', () => {
  const defaults = { language: 'en', themeMode: 'auto', hemisphere: 'north', spendingCap: null, expert: false } as const;
  const good = { id: 'a', status: 'owned', addedAt: '2026-01-01T00:00:00.000Z', wornCount: 3, note: 'hi', snapshot: { id: 'a', name: 'A', brand: 'B', accords: ['woody'], seasons: ['winter', 'monsoon'] } };
  const s = readSaved({ entries: { a: good, b: null, c: { status: 'owned' }, d: { ...good, lastWorn: 'x', snapshot: { name: 'D' } } }, removed: { z: 5, y: 'x' }, settings: { themeMode: 'midnight', expert: true } }, defaults);
  assert.deepEqual(Object.keys(s.entries), ['a', 'd']);
  assert.deepEqual([s.entries.a.wornCount, s.entries.a.note, s.entries.a.snapshot.seasons], [3, 'hi', ['winter']]);
  assert.deepEqual([s.entries.d.lastWorn, s.entries.d.snapshot.accords, s.entries.d.snapshot.brand], [undefined, [], '']);
  assert.deepEqual(s.removed, { z: 5 });
  assert.deepEqual([s.settings.themeMode, s.settings.expert, s.settings.hemisphere], ['auto', true, 'north']);
  assert.deepEqual(readSaved(null, defaults), { entries: {}, removed: {}, cards: {}, settings: defaults });
});
