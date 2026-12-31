import { Hono, type Context } from 'hono';
import { cors } from 'hono/cors';
import { compress } from 'hono/compress';
import { bodyLimit } from 'hono/body-limit';
import { secureHeaders } from 'hono/secure-headers';
import { serveStatic } from '@hono/node-server/serve-static';
import { existsSync, readFileSync } from 'node:fs';
import { isIP } from 'node:net';
import { randomUUID } from 'node:crypto';
import { join, relative } from 'node:path';
import { OCCASIONS, SEASONS, SHAPES, byFame, type OwnLook, type CollectionItem, type Cologne, type Season, type Store } from './db.ts';
import { currentSeason, eveningFit, insights, similar } from './recommend.ts';
import { enrich, importRemote, journal, searchRemote } from './scento.ts';
import { identifyPhoto, imageSize, matchPhoto, proposedName } from './identify.ts';
import { createLookup, type LookupRunner } from './lookup.ts';
import { dropOwnPicture, keepOwnPicture, keepTint, picture, standingPicture } from './pictures.ts';
import { smellOf } from './shops.ts';
import { normalize } from './text.ts';
import newReleases from '../catalog/releases.json' with { type: 'json' };
import stores from '../catalog/stores.json' with { type: 'json' };

export interface AppOptions { store: Store; dataDir: string; webDir?: string; lookup?: LookupRunner; identify?: (img: Uint8Array) => ReturnType<typeof identifyPhoto> }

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
  tint: c.own?.color ?? (c.tint || null),
  // Only on colognes added by hand: what the owner chose.
  ...(c.own && { own: c.own }),
});

/** What the owner may say about a cologne added by hand; `base` fills in what is not mentioned. Null when something is not right. */
function ownFields(b: Record<string, any>, base?: { name: string; own: OwnLook }): { name: string; own: OwnLook } | null {
  const name = b.name === undefined ? base?.name : typeof b.name === 'string' ? b.name.replace(/[\p{C}\s]+/gu, ' ').trim() : '';
  const shape = b.shape === undefined ? base?.own.shape : oneOf(b.shape, SHAPES);
  const color = b.color === undefined ? base?.own.color : typeof b.color === 'string' && /^#[0-9a-f]{6}$/i.test(b.color) ? b.color.toLowerCase() : undefined;
  const fake = b.fake === undefined ? base?.own.fake ?? false : b.fake;
  return name && name.length <= 80 && shape && color && typeof fake === 'boolean' ? { name, own: { shape, color, fake } } : null;
}

const buyLinks = (c: Cologne) => {
  if (c.own?.fake) return [];
  const q = encodeURIComponent(`${c.brand} ${c.name}`.trim());
  return stores.map((s) => ({ name: s.name, url: s.url.replace('{q}', q) }));
};

export function createApp({ store, dataDir, webDir, lookup = createLookup(store), identify = (img) => identifyPhoto(img, store, dataDir) }: AppOptions) {
  const app = new Hono();
  const err = (c: Context, status: 400 | 403 | 404 | 409 | 413 | 422 | 429 | 502, code: string) => c.json({ error: code }, status);

  /** Everything the panel of one bottle shows. `entry`: its place in the collection, for how full it is and when it was worn. */
  const panel = (c: Cologne, entry?: Record<string, any> | null) => {
    const like = c.cloneOf ? store.get(c.cloneOf) : null;
    const l = store.lookup(c.id);
    const evening = c.time || c.accords.length ? eveningFit(c) : null;
    return {
      ...card(c),
      smells: c.accords.slice(0, 3),
      when: evening === null ? null : evening < 0.5 ? 'day' : evening > 0.5 ? 'evening' : 'both',
      like: like && { id: like.id, name: like.name, brand: like.brand },
      left: typeof entry?.left === 'number' ? Math.min(1, Math.max(0, entry.left)) : null,
      worn: Number.isSafeInteger(entry?.wornCount) ? entry!.wornCount as number : 0,
      lastWorn: typeof entry?.lastWorn === 'string' ? entry.lastWorn : null,
      lookup: l && {
        state: l.state, nextTry: l.nextAt && new Date(l.nextAt).toISOString(),
        options: l.options.map((o) => ({ ...o, picture: !!store.get(o.ref)?.imageUrl })),
        found: l.found[0] ? { name: l.found[0].name, brand: l.found[0].brand, source: l.found[0].source } : null,
      },
    };
  };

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
    return c.json({ items: store.search(q, [...store.mine(), ...store.all()]).slice(0, 10).map((s) => card(s.cologne)) });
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

  // Colognes added by hand. The answer never waits for the search of the brand and the smell.
  const withPhoto = bodyLimit({ maxSize: 8 * 1024 * 1024, onError: (c) => err(c, 413, 'image_too_large') });
  /** The address of the kept photo, or the error to answer with. */
  const ownPhoto = async (photo: unknown): Promise<{ url: string } | { status: 413 | 422; code: string }> => {
    const bytes = typeof photo === 'string' ? new Uint8Array(Buffer.from(photo.replace(/^data:[^,]*,/, ''), 'base64')) : new Uint8Array();
    const size = imageSize(bytes); // only JPEG, PNG and WebP
    if (!size) return { status: 422, code: 'unreadable_image' };
    if (size.width * size.height > 40_000_000) return { status: 413, code: 'image_too_large' };
    return keepOwnPicture(bytes, dataDir).then((url) => ({ url }), () => ({ status: 422, code: 'unreadable_image' }));
  };

  app.post('/api/colognes', withPhoto, async (c) => {
    const body = await jsonBody(c);
    const mine = ownFields(body);
    if (!mine) return err(c, 400, 'invalid_input');
    const photo = body.photo == null ? { url: null } : await ownPhoto(body.photo);
    if ('code' in photo) return err(c, photo.status, photo.code);
    const id = `mine-${randomUUID()}`, at = Date.now();
    store.addMine(id, mine.name, mine.own, photo.url);
    store.syncCollection([{ id, at, entry: { id, status: 'owned', addedAt: new Date(at).toISOString(), snapshot: card(store.get(id)!) } }]);
    lookup.start(id);
    const col = store.get(id)!;
    return c.json({ card: panel(col), item: { id, at, entry: { id, status: 'owned', addedAt: new Date(at).toISOString(), snapshot: card(col) } } }, 201);
  });

  app.patch('/api/colognes/:id', withPhoto, async (c) => {
    const col = store.get(c.req.param('id'));
    if (!col?.own) return err(c, 404, 'not_found');
    const body = await jsonBody(c);
    if (!ownFields(body, { name: col.name, own: col.own })) return err(c, 400, 'invalid_input');
    const photo = body.photo == null ? { url: null } : await ownPhoto(body.photo);
    if ('code' in photo) return err(c, photo.status, photo.code);
    // Read again: something else may have changed while the photo was being drawn.
    const was = store.get(col.id)!;
    const now = ownFields(body, { name: was.name, own: was.own! })!;
    store.editMine(col.id, now.name, now.own, body.photo === undefined ? was.imageUrl : photo.url);
    if (body.photo !== undefined) await dropOwnPicture(was.imageUrl, dataDir);
    // Another name is another cologne: what was refused for the old one says nothing about it.
    if (normalize(now.name) !== normalize(was.name)) lookup.start(col.id, []);
    else if (now.own.fake !== was.own!.fake) lookup.start(col.id);
    return c.json({ card: panel(store.get(col.id)!) });
  });

  app.post('/api/colognes/:id/lookup', small, async (c) => {
    const id = c.req.param('id');
    if (!store.get(id)?.own) return err(c, 404, 'not_found');
    const body = await jsonBody(c);
    const action = oneOf(body.action, ['accept', 'none', 'wrong', 'again'] as const);
    if (!action || (action === 'accept' && typeof body.ref !== 'string')) return err(c, 400, 'invalid_input');
    if (action === 'accept' && !(await lookup.accept(id, body.ref))) return err(c, 409, 'not_offered');
    if (action === 'none') lookup.none(id);
    if (action === 'wrong') lookup.wrong(id);
    // What was already found is not thrown away to look for the same again.
    if (action === 'again' && store.lookup(id)!.state !== 'found') lookup.start(id);
    return c.json({ card: panel(store.get(id)!) });
  });

  const enrichingNow = new Set<string>();
  app.get('/api/colognes/:id', (c) => {
    const id = c.req.param('id');
    const col = store.get(id);
    if (!col) return err(c, 404, 'not_found');
    const st = store.enrichState(id);
    const weekAgo = Date.now() / 1000 - 7 * 86400;
    // Answer at once; verified notes are fetched in the background and the app asks again shortly.
    const l = store.lookup(id);
    // The first search of one added by hand, not one that waits for a connection or for its next day.
    let enriching = enrichingNow.has(id) || (l?.state === 'searching' && (l.nextAt ?? 0) <= Date.now());
    if (!enriching && st && !st.enriched_at && (st.enrich_tried_at ?? 0) < weekAgo) {
      enriching = true;
      enrichingNow.add(id);
      enrich(store, col).catch(() => false).finally(() => enrichingNow.delete(id));
    }
    const original = col.cloneOf ? store.get(col.cloneOf) : null;
    const twins = new Set(l?.found.map((f) => f.ref));
    return c.json({
      ...col,
      ...panel(col),
      noteSmells: Object.fromEntries([...col.top, ...col.heart, ...col.base].map((n) => [n, smellOf(n)])),
      original: original ? card(original) : null,
      clones: store.clonesOf(col.id).map(card),
      similar: similar(col, store.all().filter((x) => !twins.has(x.id)), 8).map((s) => ({ ...card(s.cologne), score: Math.round(s.score * 100) / 100, shared: s.shared })),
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
    if (!col!.own && col!.tint === null) void keepTint(store, col!.imageUrl!, dataDir);
    return c.body(new Uint8Array(img), 200, { 'content-type': 'image/webp', 'cache-control': col!.own ? 'private, no-cache' : 'public, max-age=86400' });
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
    const merged = store.syncCollection(clean as CollectionItem[]);
    const cards: Record<string, ReturnType<typeof panel>> = {};
    for (const { id, entry } of merged) {
      if (!entry) continue;
      const snapshot = entry.snapshot as Record<string, any>;
      // Added by hand on a server that has lost its data: made again from what the phone remembers, without the photo.
      if (!store.get(id) && /^mine-[0-9a-f-]{36}$/.test(id)) {
        const mine = ownFields({ ...snapshot.own, name: snapshot.name });
        if (mine) { store.addMine(id, mine.name, mine.own, null); lookup.start(id); }
      }
      const col = store.get(id);
      if (!col) continue;
      cards[id] = panel(col, entry);
      // Pictures kept from before tints existed: the shelf may never ask for them again.
      if (!col.own && col.imageUrl && col.tint === null) void keepTint(store, col.imageUrl, dataDir);
      // A brand found later reaches the saved copy too. `at` stays: this is no change of the owner's and must not win over one.
      if (col.own) entry.snapshot = { ...snapshot, ...card(col) };
    }
    return c.json({ items: merged, cards });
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
    const releases = newReleases.flatMap(({ id, date }) => { const c = store.get(id); return c ? [{ ...card(c), date }] : []; }).slice(0, 20);
    const popular = [...all].sort(byFame).slice(0, 20);
    const season = currentSeason();
    const [seasonal, launches] = await Promise.all([journal(store, `${season} fragrances`), journal(store, 'new releases')]);
    const seen = new Set<string>();
    const articles = [...seasonal, ...launches].filter((a) => !seen.has(a.url) && seen.add(a.url)).slice(0, 12);
    return c.json({ releases, popular: popular.map(card), articles });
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
      if (typeof body.text === 'string') return c.json({ text: body.text, ...summarize(matchPhoto(store, { text: body.text.slice(0, 2000), looks: new Map() }), body.text.slice(0, 2000)) });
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
      return c.json({ text: m.text, ...summarize(m, m.text) });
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

function summarize(m: ReturnType<typeof matchPhoto>, text: string) {
  return { words: m.words.slice(0, 30), proposedName: m.confident ? null : proposedName(text), confident: m.confident, candidates: m.candidates.map((x) => ({ ...card(x.cologne), score: x.score })) };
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
