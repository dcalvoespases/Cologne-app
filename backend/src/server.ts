import { serve } from '@hono/node-server';
import { join, resolve } from 'node:path';
import { Store } from './db.ts';
import { createApp } from './app.ts';
import { prepare } from './identify.ts';
import { createLookup } from './lookup.ts';

const dataDir = resolve(process.env.DATA_DIR ?? join(import.meta.dirname, '..', 'data'));
const webDir = resolve(process.env.WEB_DIR ?? join(import.meta.dirname, '..', '..', 'frontend', 'dist'));
const port = Number(process.env.PORT ?? 8787);

const store = new Store(join(dataDir, 'cologne.db'));
const n = store.seed();
const lookup = createLookup(store);
const app = createApp({ store, dataDir, webDir, lookup });
// Searches that were waiting when the server stopped go on now; later ones when their day comes.
void lookup.tick();
setInterval(lookup.tick, 60_000).unref();

serve({ fetch: app.fetch, port, hostname: process.env.HOST ?? '0.0.0.0' }, (info) => {
  console.log(`Cologne API on http://localhost:${info.port} (${n} curated colognes, ${store.all().length} total)`);
  // In the background, so the app is up at once.
  prepare(store, dataDir)
    .then(() => console.log('Photo recognition ready'))
    .catch((e) => console.error('Photo recognition will try again with the next photo:', e.message));
});
