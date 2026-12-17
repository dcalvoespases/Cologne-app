// Fills verified notes from Scento for curated colognes that don't have them yet.
// Spaced at about one request per second, as their terms ask.
import { join, resolve } from 'node:path';
import { Store } from './db.ts';
import { enrich } from './scento.ts';

const dataDir = resolve(process.env.DATA_DIR ?? join(import.meta.dirname, '..', 'data'));
const store = new Store(join(dataDir, 'cologne.db'));
store.seed();
const todo = store.all().filter((c) => !store.enrichState(c.id)?.enriched_at);
let ok = 0;
for (const [i, c] of todo.entries()) {
  const done = await enrich(store, c).catch(() => false);
  if (done) ok++;
  console.log(`${i + 1}/${todo.length} ${done ? 'verified' : 'not found'}  ${c.brand} ${c.name}`);
}
console.log(`Done: ${ok} of ${todo.length} enriched.`);
