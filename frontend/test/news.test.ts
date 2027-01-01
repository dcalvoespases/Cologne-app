/// <reference types="node" />
// The day of an arrival, what an article is about and the colour of a photo, run with: node --test test/
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayOf, topicOf } from '../src/look/news.ts';
import { mainColor } from '../src/look/photoColor.ts';

test('the day of an arrival, never invented', () => {
  assert.deepEqual(dayOf('2026-12-01', 'en'), { day: '1', month: 'Dec', full: 'December 1' });
  assert.equal(dayOf('2026-12-15', 'es', 'long')?.month, 'diciembre');
  for (const bad of [undefined, '', '2026', '2026-12', '2026-13-40', 'soon']) assert.equal(dayOf(bad, 'en'), null, String(bad));
});

test('an article shows the first smell it names, else its season, else nothing', () => {
  assert.deepEqual(topicOf('Light florals for spring, citrus for summer'), { smell: 'floral' });
  assert.deepEqual(topicOf('Warm spicy nights with amber'), { smell: 'warm spicy' });
  assert.deepEqual(topicOf('What to wear this Fall'), { season: 'autumn' });
  assert.equal(topicOf('Rumors about a refreshing brand'), null);
});

test('the colour of a photo is the bottle\'s, not the white around it', () => {
  const white = [255, 255, 255, 255], blue = [20, 60, 160, 255];
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(mainColor([...white, ...white, ...white, ...blue]).slice(i, i + 2), 16));
  assert.ok(b > 150 && r < 40 && g < 80);
  assert.equal(mainColor([]), '#000000');
});
