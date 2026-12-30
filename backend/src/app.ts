import { Hono, type Context } from 'hono';
import { cors } from 'hono/cors';
import { compress } from 'hono/compress';
import { bodyLimit } from 'hono/body-limit';
import { secureHeaders } from 'hono/secure-headers';
import { serveStatic } from '@hono/node-server/serve-static';
import { existsSync, readFileSync } from 'node:fs';
import { isIP } from 'node:net';
import { join, relative } from 'node:path';
import { OCCASIONS, SEASONS, byFame, type CollectionItem, type Cologne, type Season, type Store } from './db.ts';
import { currentSeason, insights, similar } from './recommend.ts';
import { enrich, importRemote, journal, searchRemote } from './scento.ts';
import { identifyPhoto, imageSize, matchPhoto } from './identify.ts';
import { picture, standingPicture } from './pictures.ts';
import { normalize } from './text.ts';
import stores from '../catalog/stores.json' with { type: 'json' };

export interface AppOptions { store: Store; dataDir: string; webDir?: string; identify?: (img: Uint8Array) => ReturnType<typeof identifyPhoto> }

const int = (v: string | undefined, def: number, min: number, max: number) => {
  const n = Number.parseInt(v ?? '', 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};
const str = (v: unknown, max = 120) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
const oneOf = <T extends string>(v: unknown, list: readonly T[]) => (list.includes(v as T) ? (v as T) : undefined);
const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 300) as string[] : []);

/** Short form used in lists, so pages stay small. */
const card = (c: Cologne) => ({
  id: c.id, name: c.name, brand: c.brand, year: c.year, kind: c.kind, cloneOf: c.cloneOf,
  accords: c.accords.slice(0, 4), seasons: c.seasons, price: c.price, size: c.size, concentration: c.concentration, picture: !!c.imageUrl,
});

const buyLinks = (c: Cologne) => {
  const q = encodeURIComponent(`${c.brand} ${c.name}`);
  return stores.map((s) => ({ name: s.name, url: s.url.replace('{q}', q) }));
};

export function createApp({ store, dataDir, webDir, identify = (img) => identifyPhoto(img, store, dataDir) }: AppOptions) {
  const app = new Hono();
  const err = (c: Context, status: 400 | 403 | 404 | 413 | 422 | 429 | 502, code: string) => c.json({ error: code }, status);

  // No HSTS and no cross-origin resource rule: the app is also used over plain http at home, and in development
  // the page on port 8081 shows pictures from this server. Styles are inline because react-native-web writes them so.
  app.use('*', secureHeaders({
    strictTransportSecurity: false, crossOriginResourcePolicy: false, crossOriginOpenerPolicy: false, xFrameOptions: 'DENY',
    contentSecurityPolicy: {
      defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", 'data:', 'blob:'],
      fontSrc: ["'self'", 'data:'], connectSrc: ["'self'"], workerSrc: ["'self'"], manifestSrc: ["'self'"],
      objectSrc: ["'none'"], baseUri: ["'self'"], formAction: ["'self'"], frameAncestors: ["'none'"],
    },
  }));

  // A website can point its own name at this computer (DNS rebinding) and would then pass as the app itself.
  // So only names that can only be ours are answered: this computer, an address, the home network, Tailscale, or ALLOWED_HOSTS.
  const extraHosts = (process.env.ALLOWED_HOSTS ?? '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);
  const ownHost = (name: string) => {
    const h = name.toLowerCase().replace(/^\[(.*)\]$/, '$1');
    return isIP(h) > 0 || !h.includes('.') || /\.(ts\.net|local|localhost)$/.test(h) || extraHosts.includes(h);
  };
  app.use('*', async (c, next) => (ownHost(new URL(c.req.url).hostname) ? next() : err(c, 403, 'forbidden')));

  // Only the app itself may call the API from a browser: same computer name, any port (in development it runs on 8081).
  // Other websites are turned away, because the server holds a personal collection.
  const ownOrigin = (origin: string, c: Context) => URL.canParse(origin) && new URL(origin).hostname === new URL(c.req.url).hostname;
  app.use('/api/*', cors({ origin: (o, c) => (ownOrigin(o, c) ? o : null) }));
  app.use('/api/*', async (c, next) => {
    const origin = c.req.header('origin');
    // The browser's own marker comes first: a proxy in front may change the name this server sees.
    if (origin && c.req.header('sec-fetch-site') !== 'same-origin' && !ownOrigin(origin, c)) return err(c, 403, 'forbidden');
    await next();
  });
  app.use('*', compress());

  app.get('/api/health', (c) => c.json({ ok: true, colognes: store.all().length }));

  app.get('/api/colognes', (c) => {
    const q = c.req.query();
    const res = store.list({
      q: str(q.q), brand: str(q.brand), note: str(q.note), accord: str(q.accord, 400),
      season: oneOf(q.season, SEASONS), occasion: oneOf(q.occasion, OCCASIONS),
      kind: oneOf(q.kind, ['original', 'clone'] as const),
      maxPrice: q.maxPrice ? int(q.maxPrice, 0, 1, 100000) : undefined,
      sort: oneOf(q.sort, ['name', 'newest', 'price', 'popular'] as const),
    }, int(q.page, 1, 1, 10000), int(q.limit, 20, 1, 50));
    return c.json({ ...res, items: res.items.map(card) });
  });

  app.get('/api/search', (c) => {
    const q = str(c.req.query('q'));
    if (!q) return c.json({ items: [] });
    return c.json({ items: store.search(q).slice(0, 10).map((s) => card(s.cologne)) });
  });

  // Colognes on Scento that are not in our catalog yet.
  app.get('/api/search/remote', async (c) => {
    const q = str(c.req.query('q'), 80);
    if (!q || q.length < 3) return c.json({ items: [] });
    const known = new Set(store.all().map((x) => normalize(`${x.brand} ${x.name}`)));
    const items = (await searchRemote(store, q)).filter((m) => !known.has(normalize(`${m.house} ${m.name}`))).slice(0, 8);
    return c.json({ items });
  });

  // Small requests: lists of ids, so a collection of several hundred colognes fits many times over.
  const small = bodyLimit({ maxSize: 1024 * 1024, onError: (c) => err(c, 413, 'too_large') });

  app.post('/api/colognes/import', small, async (c) => {
    const body = await jsonBody(c);
    const name = str(body.name), house = str(body.house);
    if (!name || !house) return err(c, 400, 'invalid_input');
    const id = await importRemote(store, name, house);
    return id ? c.json({ id }) : err(c, 502, 'import_failed');
  });

  const enrichingNow = new Set<string>();
  app.get('/api/colognes/:id', (c) => {
    const id = c.req.param('id');
    const col = store.get(id);
    if (!col) return err(c, 404, 'not_found');
    const st = store.enrichState(id);
    const weekAgo = Date.now() / 1000 - 7 * 86400;
    // Answer at once; verified notes are fetched in the background and the app asks again shortly.
    let enriching = enrichingNow.has(id);
    if (!enriching && st && !st.enriched_at && (st.enrich_tried_at ?? 0) < weekAgo) {
      enriching = true;
      enrichingNow.add(id);
      enrich(store, col).catch(() => false).finally(() => enrichingNow.delete(id));
    }
    const original = col.cloneOf ? store.get(col.cloneOf) : null;
    return c.json({
      ...col,
      picture: !!col.imageUrl,
      original: original ? card(original) : null,
      clones: store.clonesOf(col.id).map(card),
      similar: similar(col, store.all(), 8).map((s) => ({ ...card(s.cologne), score: Math.round(s.score * 100) / 100, shared: s.shared })),
      buy: buyLinks(col),
      enriching,
    });
  });

  app.get('/api/colognes/:id/image', async (c) => {
    const col = store.get(c.req.param('id'));
    // ?stand: cut right to the bottle, or nothing. ?trim: cut right to the bottle when it can be, else the square picture, so big tiles never ask twice.
    const q = c.req.query();
    const img = col && ('stand' in q ? await standingPicture(col, dataDir) : 'trim' in q ? (await standingPicture(col, dataDir)) ?? (await picture(col, dataDir)) : await picture(col, dataDir));
    if (!img) return err(c, 404, 'not_found');
    return c.body(new Uint8Array(img), 200, { 'content-type': 'image/webp', 'cache-control': 'public, max-age=86400' });
  });

  app.post('/api/colognes/:id/events', small, async (c) => {
    const body = await jsonBody(c);
    const type = oneOf(body.type, ['view', 'save'] as const);
    if (!type) return err(c, 400, 'invalid_input');
    return store.event(c.req.param('id'), type) ? c.json({ ok: true }) : err(c, 404, 'not_found');
  });

  app.post('/api/collection', bodyLimit({ maxSize: 8 * 1024 * 1024, onError: (c) => err(c, 413, 'too_large') }), async (c) => {
    const { items } = await jsonBody(c);
    if (!Array.isArray(items)) return err(c, 400, 'invalid_input');
    const clean = items.map(collectionItem);
    // All or nothing, so a device never believes something was kept when it wasn't.
    if (clean.includes(null)) return err(c, 400, 'invalid_input');
    c.header('cache-control', 'no-store');
    return c.json({ items: store.syncCollection(clean as CollectionItem[]) });
  });

  app.get('/api/facets', (c) => c.json(store.facets()));

  app.post('/api/insights', small, async (c) => {
    const body = await jsonBody(c);
    const season = oneOf(body.season, SEASONS) as Season | undefined;
    const res = insights(store, { owned: ids(body.owned), saved: ids(body.saved), season });
    return c.json({
      ...res,
      recommendations: res.recommendations.map((r) => ({ ...r, cologne: card(r.cologne) })),
      dupes: res.dupes.map((d) => ({ ...d, cologne: card(d.cologne) })),
    });
  });

  app.get('/api/news', async (c) => {
    const all = store.all();
    // Within the same year, the ones with a photo first, so the list doesn't open on a row of drawn bottles.
    const releases = [...all].sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || Number(!!b.imageUrl) - Number(!!a.imageUrl)).slice(0, 20);
    const popular = [...all].sort(byFame).slice(0, 20);
    const season = currentSeason();
    const [seasonal, launches] = await Promise.all([journal(store, `${season} fragrances`), journal(store, 'new releases')]);
    const seen = new Set<string>();
    const articles = [...seasonal, ...launches].filter((a) => !seen.has(a.url) && seen.add(a.url)).slice(0, 12);
    return c.json({ releases: releases.map(card), popular: popular.map(card), articles });
  });

  // Reading a photo takes most of the computer for a few seconds: one at a time, and a few more may wait their turn.
  let turn: Promise<unknown> = Promise.resolve();
  let waiting = 0;
  app.post('/api/identify', bodyLimit({ maxSize: 8 * 1024 * 1024, onError: (c) => err(c, 413, 'image_too_large') }), async (c) => {
    let bytes: Uint8Array | null = null;
    const type = c.req.header('content-type') ?? '';
    if (type.startsWith('multipart/form-data')) {
      const form = await c.req.parseBody();
      const f = form.image;
      if (f instanceof File) bytes = new Uint8Array(await f.arrayBuffer());
    } else if (type.startsWith('image/')) {
      bytes = new Uint8Array(await c.req.arrayBuffer());
    } else if (type.startsWith('application/json')) {
      const body = await jsonBody(c);
      if (typeof body.text === 'string') return c.json({ text: body.text, ...summarize(matchPhoto(store, { text: body.text.slice(0, 2000), looks: new Map() })) });
      if (typeof body.image === 'string') bytes = new Uint8Array(Buffer.from(body.image.replace(/^data:[^,]*,/, ''), 'base64'));
    }
    if (!bytes?.length) return err(c, 400, 'no_image');
    // Phones send photos already made small; a huge one would take all the memory once decoded.
    const size = imageSize(bytes);
    if (size && size.width * size.height > 40_000_000) return err(c, 413, 'image_too_large');
    if (waiting >= 4) return err(c, 429, 'busy');
    waiting++;
    const mine = turn.then(() => identify(bytes));
    turn = mine.catch(() => undefined);
    try {
      const m = await mine;
      return c.json({ text: m.text, ...summarize(m) });
    } catch {
      return err(c, 422, 'unreadable_image');
    } finally {
      waiting--;
    }
  });

  app.all('/api/*', (c) => err(c, 404, 'not_found'));

  if (webDir && existsSync(join(webDir, 'index.html'))) {
    const root = relative(process.cwd(), webDir);
    // Hashed bundles never change; index.html must always be fresh so new builds show up.
    app.use('/_expo/*', async (c, next) => { await next(); c.header('cache-control', 'public, max-age=31536000, immutable'); });
    app.use('/assets/*', async (c, next) => { await next(); c.header('cache-control', 'public, max-age=31536000, immutable'); });
    app.use('*', serveStatic({ root }));
    const index = readFileSync(join(webDir, 'index.html'), 'utf8');
    app.get('*', (c) => { c.header('cache-control', 'no-cache'); return c.html(index); });
  }

  return app;
}

function summarize(m: ReturnType<typeof matchPhoto>) {
  return { words: m.words.slice(0, 30), confident: m.confident, candidates: m.candidates.map((x) => ({ ...card(x.cologne), score: x.score })) };
}

function collectionItem(x: any): CollectionItem | null {
  if (!x || typeof x.id !== 'string' || !x.id || x.id.length > 200 || !Number.isSafeInteger(x.at) || x.at < 0) return null;
  const e = x.entry;
  const ok = e === null || (e?.id === x.id && ['owned', 'saved', 'wishlist'].includes(e.status) && typeof e.addedAt === 'string'
    && typeof e.snapshot?.name === 'string' && typeof e.snapshot.brand === 'string' && Array.isArray(e.snapshot.accords) && JSON.stringify(e).length < 50_000);
  // A device whose clock runs ahead must not win over every later change.
  return ok ? { id: x.id, at: Math.min(x.at, Date.now()), entry: e } : null;
}

async function jsonBody(c: Context): Promise<Record<string, any>> {
  const b = await c.req.json().catch(() => null);
  return b && typeof b === 'object' && !Array.isArray(b) ? b : {};
}
