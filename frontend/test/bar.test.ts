// The boxes of the bottom bar, run with: node --test test/
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contrast } from '../src/lib/colour.ts';
import { BOXES, TODAY } from '../src/look/barDrawings.ts';

test('every box can be read and has its drawing, in every season', () => {
  const columns = Object.values(BOXES).map((b) => b.at);
  assert.deepEqual(columns, [0, 1, 2, 3, 4]);
  for (const [place, { paper, ink, shapes }] of Object.entries(BOXES)) {
    assert.ok(contrast(ink, paper) >= 4.5, `${place}: name ${contrast(ink, paper)}`);
    for (const drawn of place === 'today' ? Object.values(TODAY) : [shapes]) {
      assert.ok(drawn.length, place);
      for (const [paint, d] of drawn) { assert.match(paint, /^(s[\d.]+)?#\w{6}$/, place); assert.match(d, /^M[^a-zA-Z]*[\d]/, place); assert.doesNotMatch(d, /NaN|undefined/, place); }
    }
  }
  assert.equal(new Set(Object.values(TODAY).map((s) => JSON.stringify(s))).size, 4);
});
