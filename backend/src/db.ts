import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { matchScore, normalize, tokens } from './text.ts';

export type Season = 'winter' | 'spring' | 'summer' | 'autumn';
export const SEASONS: Season[] = ['winter', 'spring', 'summer', 'autumn'];
export const OCCASIONS = ['work', 'casual', 'date', 'night_out', 'formal', 'sport'] as const;

export const SHAPES = ['slab', 'square', 'tall', 'round', 'small'] as const;
/** What the owner chose for a cologne added by hand. */
export interface OwnLook { shape: (typeof SHAPES)[number]; color: string; fake: boolean }

export interface Cologne {
  id: string;
  name: string;
  brand: string;
  year: number | null;
  perfumer: string | null;
  concentration: string | null;
  gender: string | null;
  kind: 'original' | 'clone';
  cloneOf: string | null;
  accords: string[];
  top: string[];
  heart: string[];
  base: string[];
  seasons: Season[];
  time: 'day' | 'night' | 'both' | null;
  occasions: string[];
  longevity: number | null;
  projection: number | null;
  price: number | null;
  size: number | null;
  sizes: number[];
  reputation: string | null;
  description: string | null;
  family: string | null;
  /** Who listed the notes: us, the brand's own shop, or Scento. */
  notesSource: 'curated' | 'brand' | 'scento';
  /** 'mine': added by hand by the owner; brand is '' until the lookup finds it. */
  source: 'curated' | 'scento' | 'mine';
  /** Only on colognes added by hand. */
  own?: OwnLook;
  scentoUrl: string | null;
  officialUrl: string | null;
  imageUrl: string | null;
  /** Main colour of the bottle in the picture: null = not looked at yet, '' = none can be told. */
  tint: string | null;
  views: number;
  saves: number;
}

const here = dirname(fileURLToPath(import.meta.url));
export const CATALOG_FILE = join(here, '..', 'catalog', 'colognes.json');
/** Well-known houses without an open shop: names, years and accords from open sources. */
export const HOUSES_FILE = join(here, '..', 'catalog', 'houses.json');
/** Everything found in the brands' own shops, written by shops.ts. */
export const MARKET_FILE = join(here, '..', 'catalog', 'market.json');

/** The newest perfumes in those shops and the day each first appeared there, also written by shops.ts. */
export const RELEASES_FILE = join(here, '..', 'catalog', 'releases.json');

/** How many remote answers the cache keeps. */
export const REMOTE_ROWS = 3000;

const JSON_COLS = ['accords', 'top', 'heart', 'base', 'seasons', 'occasions', 'sizes'] as const;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS colognes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  brand TEXT NOT NULL,
  year INTEGER,
  perfumer TEXT,
  concentration TEXT,
  gender TEXT,
  kind TEXT NOT NULL DEFAULT 'original',
  clone_of TEXT,
  accords TEXT NOT NULL DEFAULT '[]',
  top TEXT NOT NULL DEFAULT '[]',
  heart TEXT NOT NULL DEFAULT '[]',
  base TEXT NOT NULL DEFAULT '[]',
  seasons TEXT NOT NULL DEFAULT '[]',
  time TEXT,
  occasions TEXT NOT NULL DEFAULT '[]',
  longevity INTEGER,
  projection INTEGER,
  price REAL,
  size INTEGER,
  sizes TEXT NOT NULL DEFAULT '[]',
  reputation TEXT,
  description TEXT,
  family TEXT,
  notes_source TEXT NOT NULL DEFAULT 'curated',
  source TEXT NOT NULL DEFAULT 'curated',
  scento_url TEXT,
  official_url TEXT,
  image_url TEXT,
  enriched_at INTEGER,
  enrich_tried_at INTEGER,
  views INTEGER NOT NULL DEFAULT 0,
  saves INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_colognes_brand ON colognes(brand);
CREATE INDEX IF NOT EXISTS idx_colognes_clone_of ON colognes(clone_of);
CREATE INDEX IF NOT EXISTS idx_colognes_year ON colognes(year);
CREATE TABLE IF NOT EXISTS cologne_notes (
  cologne_id TEXT NOT NULL REFERENCES colognes(id) ON DELETE CASCADE,
  note TEXT NOT NULL,
  tier TEXT NOT NULL,
  PRIMARY KEY (cologne_id, note, tier)
);
CREATE INDEX IF NOT EXISTS idx_notes_note ON cologne_notes(note COLLATE NOCASE);
CREATE TABLE IF NOT EXISTS collection (
  id TEXT PRIMARY KEY,
  at INTEGER NOT NULL,
  entry TEXT
);
CREATE TABLE IF NOT EXISTS mine (
  cologne_id TEXT PRIMARY KEY REFERENCES colognes(id) ON DELETE CASCADE,
  shape TEXT NOT NULL,
  color TEXT NOT NULL,
  fake INTEGER NOT NULL DEFAULT 0,
  state TEXT NOT NULL DEFAULT 'searching',
  tries INTEGER NOT NULL DEFAULT 0,
  next_at INTEGER,
  options TEXT NOT NULL DEFAULT '[]',
  refused TEXT NOT NULL DEFAULT '[]',
  found TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS tints (
  image_url TEXT PRIMARY KEY,
  tint TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS remote_cache (
  key TEXT PRIMARY KEY,
  body TEXT NOT NULL,
  fetched_at INTEGER NOT NULL
);
`;

const SELECT = 'SELECT c.*, m.shape, m.color, m.fake, t.tint FROM colognes c LEFT JOIN mine m ON m.cologne_id = c.id LEFT JOIN tints t ON t.image_url = c.image_url';

/** What a lookup may fill in on a cologne added by hand. The name, the shape, the color, the fake mark and the photo are the owner's and are not here. */
export const FACTS = ['brand', 'year', 'perfumer', 'concentration', 'gender', 'kind', 'cloneOf', 'accords', 'top', 'heart', 'base', 'seasons', 'time', 'occasions',
  'longevity', 'projection', 'price', 'size', 'sizes', 'reputation', 'description', 'family', 'notesSource', 'scentoUrl', 'officialUrl'] as const satisfies (keyof Cologne)[];

export type LookupState = 'searching' | 'found' | 'asking' | 'notfound';
/** A cologne some source knows. `ref`: its id in our catalog, or the source's own mark. */
export interface Candidate { ref: string; source: 'catalog' | 'scento' | 'openbeautyfacts'; name: string; brand: string; concentration?: string | null; gender?: string | null }
export interface Lookup { state: LookupState; tries: number; nextAt: number | null; options: Candidate[]; refused: string[]; found: Candidate[] }

type Row = Record<string, unknown>;

/** One cologne of the personal collection, as the app stores it. */
export interface CollectionItem { id: string; at: number; entry: Record<string, unknown> | null }

const STRENGTH = new Set(['eau', 'de', 'parfum', 'toilette', 'extrait', 'edp', 'edt']);
/** The words of a cologne, split once: search and photo matching go over all of them each time. */
export const wordsOf = perCologne((c) => ({
  name: tokens(c.name), core: Math.max(1, tokens(c.name).filter((w) => !STRENGTH.has(w)).length), brand: tokens(c.brand), all: tokens(`${c.name} ${c.brand}`),
  notes: [...new Set(tokens([...c.accords, ...c.top, ...c.heart, ...c.base].join(' ')))],
}));

/** Work something out once per cologne; a changed cologne is a new object, so it is worked out again. */
export function perCologne<T>(make: (c: Cologne) => T): (c: Cologne) => T {
  const done = new WeakMap<Cologne, T>();
  return (c) => {
    let v = done.get(c);
    if (v === undefined) done.set(c, (v = make(c)));
    return v;
  };
}

function fromRow(r: Row): Cologne {
  const j = (k: string) => JSON.parse((r[k] as string) ?? '[]');
  return {
    id: r.id as string,
    name: r.name as string,
    brand: r.brand as string,
    year: (r.year as number) ?? null,
    perfumer: (r.perfumer as string) ?? null,
    concentration: (r.concentration as string) ?? null,
    gender: (r.gender as string) ?? null,
    kind: r.kind as Cologne['kind'],
    cloneOf: (r.clone_of as string) ?? null,
    accords: j('accords'),
    top: j('top'),
    heart: j('heart'),
    base: j('base'),
    seasons: j('seasons'),
    time: (r.time as Cologne['time']) ?? null,
    occasions: j('occasions'),
    longevity: (r.longevity as number) ?? null,
    projection: (r.projection as number) ?? null,
    price: (r.price as number) ?? null,
    size: (r.size as number) ?? null,
    sizes: j('sizes'),
    reputation: (r.reputation as string) ?? null,
    description: (r.description as string) ?? null,
    family: (r.family as string) ?? null,
    notesSource: r.notes_source as Cologne['notesSource'],
    source: r.source as Cologne['source'],
    scentoUrl: (r.scento_url as string) ?? null,
    officialUrl: (r.official_url as string) ?? null,
    imageUrl: (r.image_url as string) ?? null,
    tint: (r.tint as string) ?? null,
    ...(r.source === 'mine' && { own: { shape: r.shape, color: r.color, fake: !!r.fake } as OwnLook }),
    views: r.views as number,
    saves: r.saves as number,
  };
}

// The hand-picked catalog lists the well-known colognes; that list, not what one person taps, is what "popular" means here.
let fameRank: Map<string, number> | null = null;
const fame = (c: Cologne) => (fameRank ??= new Map((JSON.parse(readFileSync(CATALOG_FILE, 'utf8')) as { id: string }[]).map((x, i) => [x.id, i]))).get(c.id) ?? Infinity;
/** Best known first: the hand-picked list in its own order, then colognes people have an opinion on, then the newest. */
export const byFame = (a: Cologne, b: Cologne) => fame(a) - fame(b) || +!!b.reputation - +!!a.reputation || (b.year ?? 0) - (a.year ?? 0);

export interface ListFilters {
  q?: string;
  brand?: string;
  note?: string;
  /** One or more, separated by commas: the main accord must be one of them. */
  accord?: string;
  season?: Season;
  occasion?: string;
  kind?: 'original' | 'clone';
  maxPrice?: number;
  sort?: 'name' | 'newest' | 'price' | 'popular';
}

export class Store {
  db: DatabaseSync;
  private cache: Map<string, Cologne> | null = null;

  constructor(file: string) {
    if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    this.db.exec(SCHEMA);
    // Databases made before pictures existed get the new columns.
    const cols = (this.db.prepare('PRAGMA table_info(colognes)').all() as Row[]).map((r) => r.name);
    for (const col of ['official_url', 'image_url']) if (!cols.includes(col)) this.db.exec(`ALTER TABLE colognes ADD COLUMN ${col} TEXT`);
  }

  /** Upsert the catalog files. Keeps enrichment, counters and verified notes. */
  seed(records: Partial<Cologne>[] = [CATALOG_FILE, HOUSES_FILE, MARKET_FILE].flatMap((f) => JSON.parse(readFileSync(f, 'utf8')))): number {
    const stmt = this.db.prepare(`
      INSERT INTO colognes (id, name, brand, year, perfumer, concentration, gender, kind, clone_of,
        accords, top, heart, base, seasons, time, occasions, longevity, projection, price, size, sizes, reputation,
        official_url, image_url, notes_source, scento_url)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET
        name=excluded.name, brand=excluded.brand, year=excluded.year, perfumer=excluded.perfumer,
        concentration=excluded.concentration, gender=excluded.gender, kind=excluded.kind, clone_of=excluded.clone_of,
        accords=excluded.accords, seasons=excluded.seasons, time=excluded.time, occasions=excluded.occasions,
        longevity=excluded.longevity, projection=excluded.projection, price=excluded.price, size=excluded.size,
        sizes=excluded.sizes, reputation=excluded.reputation,
        official_url=excluded.official_url, image_url=excluded.image_url,
        top=CASE WHEN colognes.notes_source='scento' THEN colognes.top ELSE excluded.top END,
        heart=CASE WHEN colognes.notes_source='scento' THEN colognes.heart ELSE excluded.heart END,
        base=CASE WHEN colognes.notes_source='scento' THEN colognes.base ELSE excluded.base END,
        notes_source=CASE WHEN colognes.notes_source='scento' THEN 'scento' ELSE excluded.notes_source END,
        scento_url=COALESCE(colognes.scento_url, excluded.scento_url)`);
    this.db.exec('BEGIN');
    try {
      for (const c of records) {
        stmt.run(
          c.id!, c.name!, c.brand!, c.year ?? null, c.perfumer ?? null, c.concentration ?? null, c.gender ?? null,
          c.kind ?? 'original', c.cloneOf ?? null,
          ...JSON_COLS.map((k) => JSON.stringify(c[k] ?? [])).slice(0, 5),
          c.time ?? null, JSON.stringify(c.occasions ?? []), c.longevity ?? null, c.projection ?? null,
          c.price ?? null, c.size ?? null, JSON.stringify(c.sizes ?? []), c.reputation ?? null,
          c.officialUrl ?? null, c.imageUrl ?? null, c.notesSource ?? 'curated', c.scentoUrl ?? null,
        );
        this.syncNotes(c.id!);
      }
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
    this.cache = null;
    return records.length;
  }

  private syncNotes(id: string) {
    const c = this.db.prepare('SELECT top, heart, base FROM colognes WHERE id = ?').get(id) as Row | undefined;
    if (!c) return;
    this.db.prepare('DELETE FROM cologne_notes WHERE cologne_id = ?').run(id);
    const ins = this.db.prepare('INSERT OR IGNORE INTO cologne_notes (cologne_id, note, tier) VALUES (?,?,?)');
    for (const tier of ['top', 'heart', 'base'] as const) {
      for (const n of JSON.parse(c[tier] as string) as string[]) ins.run(id, n, tier);
    }
  }

  private byId() {
    // shortcut: full scan in memory is fine up to ~20k colognes; past that move search to FTS5 and precompute similarity.
    this.cache ??= new Map((this.db.prepare(SELECT).all() as Row[]).map((r) => [r.id as string, fromRow(r)]));
    return this.cache;
  }

  /** Whole catalog in memory, for fuzzy search and similarity. Colognes added by hand are not part of it. */
  all(): Cologne[] {
    return [...this.byId().values()].filter((c) => c.source !== 'mine');
  }

  /** The colognes added by hand that are still in the collection. */
  mine(): Cologne[] {
    return (this.db.prepare('SELECT cologne_id AS id FROM mine JOIN collection x ON x.id = cologne_id WHERE x.entry IS NOT NULL').all() as Row[]).map((r) => this.get(r.id as string)!);
  }

  addMine(id: string, name: string, own: OwnLook, imageUrl: string | null) {
    this.db.exec('BEGIN');
    try {
      this.db.prepare(`INSERT INTO colognes (id, name, brand, source, image_url, enriched_at) VALUES (?, ?, '', 'mine', ?, unixepoch())`).run(id, name, imageUrl);
      this.db.prepare('INSERT INTO mine (cologne_id, shape, color, fake) VALUES (?, ?, ?, ?)').run(id, own.shape, own.color, +own.fake);
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
    this.refresh(id);
  }

  /** The owner changes what is theirs. */
  editMine(id: string, name: string, own: OwnLook, imageUrl: string | null) {
    this.db.prepare('UPDATE colognes SET name = ?, image_url = ? WHERE id = ?').run(name, imageUrl, id);
    this.db.prepare('UPDATE mine SET shape = ?, color = ?, fake = ? WHERE cologne_id = ?').run(own.shape, own.color, +own.fake, id);
    this.refresh(id);
  }

  lookup(id: string): Lookup | null {
    const r = this.db.prepare('SELECT * FROM mine WHERE cologne_id = ?').get(id) as Row | undefined;
    const j = (k: string) => JSON.parse(r![k] as string);
    return r ? { state: r.state as LookupState, tries: r.tries as number, nextAt: r.next_at as number | null, options: j('options'), refused: j('refused'), found: j('found') } : null;
  }

  /** Write how the search stands and, when given, what is known: facts replace all earlier ones, so `{}` undoes a find. */
  setLookup(id: string, l: Lookup, facts?: Partial<Cologne>) {
    this.db.exec('BEGIN');
    try {
      this.db.prepare('UPDATE mine SET state = ?, tries = ?, next_at = ?, options = ?, refused = ?, found = ? WHERE cologne_id = ?')
        .run(l.state, l.tries, l.nextAt, JSON.stringify(l.options), JSON.stringify(l.refused), JSON.stringify(l.found), id);
      if (facts) {
        const blank: Partial<Cologne> = { brand: '', kind: 'original', notesSource: 'curated' };
        const column = (k: string) => k.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`);
        this.db.prepare(`UPDATE colognes SET ${FACTS.map((k) => `${column(k)} = ?`).join(', ')} WHERE id = ? AND source = 'mine'`).run(...FACTS.map((k) => {
          const v = facts[k] ?? blank[k] ?? ((JSON_COLS as readonly string[]).includes(k) ? [] : null);
          return Array.isArray(v) ? JSON.stringify(v) : v;
        }), id);
        this.syncNotes(id);
      }
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
    this.refresh(id);
  }

  /** The cologne that has waited longest for its next search. One taken out of the collection is no longer looked up. */
  dueLookup(now: number): string | null {
    return (this.db.prepare('SELECT cologne_id AS id FROM mine JOIN collection x ON x.id = cologne_id WHERE x.entry IS NOT NULL AND next_at <= ? ORDER BY next_at LIMIT 1').get(now) as Row | undefined)?.id as string ?? null;
  }

  /** Reread one cologne after it changed, instead of all of them. */
  private refresh(id: string) {
    this.cache?.set(id, fromRow(this.db.prepare(`${SELECT} WHERE c.id = ?`).get(id) as Row));
  }

  hasTint(imageUrl: string): boolean {
    return !!this.db.prepare('SELECT 1 FROM tints WHERE image_url = ?').get(imageUrl);
  }

  /** Kept by picture, not by cologne: another picture has no tint yet, and colognes that share one share its tint. */
  setTint(imageUrl: string, tint: string) {
    this.db.prepare('INSERT OR REPLACE INTO tints (image_url, tint) VALUES (?, ?)').run(imageUrl, tint);
    for (const c of this.cache?.values() ?? []) if (c.imageUrl === imageUrl) c.tint = tint;
  }

  get(id: string): Cologne | null {
    return this.byId().get(id) ?? null;
  }

  list(f: ListFilters, page: number, limit: number) {
    const accords = f.accord ? new Set(f.accord.split(',').map(normalize)) : null;
    let items = this.all().filter((c) =>
      (!f.brand || normalize(c.brand) === normalize(f.brand)) &&
      (!f.kind || c.kind === f.kind) &&
      (!f.season || c.seasons.slice(0, 2).includes(f.season)) &&
      (!f.occasion || c.occasions.includes(f.occasion)) &&
      (!f.maxPrice || (c.price != null && c.price <= f.maxPrice)) &&
      (!accords || (c.accords.length > 0 && accords.has(normalize(c.accords[0])))) &&
      (!f.note || [...c.top, ...c.heart, ...c.base].some((n) => normalize(n) === normalize(f.note!))),
    );
    if (f.q) {
      const scored = this.search(f.q, items);
      items = scored.map((s) => s.cologne);
    } else {
      const by: Record<string, (a: Cologne, b: Cologne) => number> = {
        name: (a, b) => a.name.localeCompare(b.name),
        newest: (a, b) => (b.year ?? 0) - (a.year ?? 0),
        price: (a, b) => (a.price ?? 1e9) - (b.price ?? 1e9),
        popular: byFame,
      };
      items = [...items].sort(by[f.sort ?? 'name'] ?? by.name);
    }
    const start = (page - 1) * limit;
    return { items: items.slice(start, start + limit), page, total: items.length, hasMore: start + limit < items.length };
  }

  /** Fuzzy search over name, brand and notes. Tolerates typos and missing accents. */
  search(q: string, pool: Cologne[] = this.all()) {
    const qt = tokens(q);
    if (!qt.length) return [];
    const out: { cologne: Cologne; score: number }[] = [];
    for (const c of pool) {
      const w = wordsOf(c);
      const nameScore = matchScore(qt, w.all);
      // Among equal matches the shorter name wins: "Aventus" before "Aventus for Her".
      const score = Math.max(nameScore, matchScore(qt, w.notes) * 0.6) + (c.kind === 'original' ? 0.01 : 0) + 0.05 / w.core;
      if (score >= 0.6) out.push({ cologne: c, score });
    }
    return out.sort((a, b) => b.score - a.score);
  }

  clonesOf(id: string) {
    // The well-known ones, which come with an opinion, before the long tail; then the cheapest.
    return this.all().filter((c) => c.cloneOf === id)
      .sort((a, b) => Number(!!b.reputation) - Number(!!a.reputation) || (a.price ?? 1e9) - (b.price ?? 1e9));
  }

  facets() {
    const count = (vals: string[]) => {
      const m = new Map<string, number>();
      for (const v of vals) m.set(v, (m.get(v) ?? 0) + 1);
      return [...m].sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, count: n }));
    };
    const all = this.all();
    return {
      brands: count(all.map((c) => c.brand)).sort((a, b) => a.name.localeCompare(b.name)),
      accords: count(all.flatMap((c) => c.accords)).slice(0, 40),
      notes: count(all.flatMap((c) => [...c.top, ...c.heart, ...c.base])).slice(0, 60),
      total: all.length,
    };
  }

  /** Take in what a device has and give back everything. For each cologne the latest change wins; a null entry means it was removed. */
  syncCollection(items: CollectionItem[]): CollectionItem[] {
    const put = this.db.prepare('INSERT INTO collection (id, at, entry) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET at = excluded.at, entry = excluded.entry WHERE excluded.at > collection.at');
    this.db.exec('BEGIN');
    try {
      for (const i of items) put.run(i.id, i.at, i.entry && JSON.stringify(i.entry));
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
    return (this.db.prepare('SELECT id, at, entry FROM collection').all() as { id: string; at: number; entry: string | null }[])
      .map((r) => ({ id: r.id, at: r.at, entry: r.entry && JSON.parse(r.entry) }));
  }

  event(id: string, type: 'view' | 'save') {
    const col = type === 'view' ? 'views' : 'saves';
    const r = this.db.prepare(`UPDATE colognes SET ${col} = ${col} + 1 WHERE id = ?`).run(id);
    const c = this.cache?.get(id);
    if (c) c[col]++;
    return r.changes > 0;
  }

  /** Apply verified data from an outside source (Scento). */
  enrich(id: string, e: { top?: string[]; heart?: string[]; base?: string[]; description?: string | null; family?: string | null; scentoUrl?: string | null; concentration?: string | null }) {
    const hasNotes = !!(e.top?.length || e.heart?.length || e.base?.length);
    this.db.prepare(`UPDATE colognes SET
      top = CASE WHEN ? THEN ? ELSE top END,
      heart = CASE WHEN ? THEN ? ELSE heart END,
      base = CASE WHEN ? THEN ? ELSE base END,
      notes_source = CASE WHEN ? THEN 'scento' ELSE notes_source END,
      description = COALESCE(?, description), family = COALESCE(?, family), scento_url = COALESCE(?, scento_url),
      concentration = COALESCE(concentration, ?),
      enriched_at = unixepoch(), enrich_tried_at = unixepoch()
      WHERE id = ?`).run(
      hasNotes ? 1 : 0, JSON.stringify(e.top ?? []), hasNotes ? 1 : 0, JSON.stringify(e.heart ?? []),
      hasNotes ? 1 : 0, JSON.stringify(e.base ?? []), hasNotes ? 1 : 0,
      e.description ?? null, e.family ?? null, e.scentoUrl ?? null, e.concentration ?? null, id,
    );
    if (hasNotes) this.syncNotes(id);
    this.refresh(id);
  }

  markEnrichTried(id: string) {
    this.db.prepare('UPDATE colognes SET enrich_tried_at = unixepoch() WHERE id = ?').run(id);
  }

  enrichState(id: string) {
    return this.db.prepare('SELECT enriched_at, enrich_tried_at FROM colognes WHERE id = ?').get(id) as
      { enriched_at: number | null; enrich_tried_at: number | null } | undefined;
  }

  /** Add a cologne found outside the catalog. Returns its id. */
  insert(c: Omit<Cologne, 'tint' | 'views' | 'saves'>) {
    this.seed([c]);
    this.db.prepare('UPDATE colognes SET source = ?, notes_source = ?, description = ?, family = ?, scento_url = ?, enriched_at = unixepoch() WHERE id = ?')
      .run(c.source, c.notesSource, c.description, c.family, c.scentoUrl, c.id);
    this.cache = null;
    return c.id;
  }

  cacheGet(key: string, maxAgeSec: number): unknown | null {
    const r = this.db.prepare('SELECT body, fetched_at FROM remote_cache WHERE key = ?').get(key) as { body: string; fetched_at: number } | undefined;
    if (!r || Date.now() / 1000 - r.fetched_at > maxAgeSec) return null;
    return JSON.parse(r.body);
  }

  cachePut(key: string, body: unknown) {
    this.db.prepare('INSERT INTO remote_cache (key, body, fetched_at) VALUES (?, ?, unixepoch()) ON CONFLICT(key) DO UPDATE SET body=excluded.body, fetched_at=excluded.fetched_at')
      .run(key, JSON.stringify(body));
    // Remote answers are only a cache: keep the newest few thousand. Picture fingerprints take hours to make again and stay.
    if (key.startsWith('scento:')) {
      this.db.prepare(`DELETE FROM remote_cache WHERE key IN (SELECT key FROM remote_cache WHERE key LIKE 'scento:%' ORDER BY fetched_at DESC, rowid DESC LIMIT -1 OFFSET ?)`).run(REMOTE_ROWS);
    }
  }
}
