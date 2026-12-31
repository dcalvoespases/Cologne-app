// Client for the free Scento Perfume API (https://www.scento.com/developers/perfume-api).
// Their terms allow tools that read from it, ask for caching and polite rates, and forbid
// copying it wholesale. So: every answer is cached, requests are spaced, and we only fetch
// colognes someone actually looks at or searches for.
import type { Candidate, Cologne, Season, Store } from './db.ts';
import { genderOf, IS, NOT, STRENGTH } from './shops.ts';
import { normalize, slugify } from './text.ts';

const BASE = process.env.SCENTO_API_URL ?? 'https://www.scento.com/api/perfume/v1';
/** Set SCENTO_ENABLED=false to use only our own catalog: then nothing at all is asked outside. */
export const OUTSIDE = process.env.SCENTO_ENABLED !== 'false';
const MAX_BYTES = 2 * 1024 * 1024;
const DAY = 86400;

const MAX_WAITING = 20;

/** Queue requests to one site, so they are never closer together than `gapMs`. */
function queue(gapMs: number) {
  let last = 0, waiting = 0;
  let chain: Promise<unknown> = Promise.resolve();
  return {
    full: () => waiting >= MAX_WAITING,
    add<T>(fn: () => Promise<T>): Promise<T> {
      waiting++;
      const run = chain.finally(() => waiting--).then(async () => {
        const wait = last + gapMs - Date.now();
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
        last = Date.now();
        return fn();
      });
      chain = run.catch(() => undefined);
      return run;
    },
  };
}
const scentoQueue = queue(1100);
const beautyQueue = queue(6500); // their guide allows 10 searches a minute

const getJson = (store: Store, path: string, ttlSec: number) => getUrl(store, `scento:${path}`, BASE + path, ttlSec, scentoQueue);

async function getUrl(store: Store, key: string, url: string, ttlSec: number, line: ReturnType<typeof queue>): Promise<any | null> {
  const cached = store.cacheGet(key, ttlSec);
  if (cached) return cached;
  // A long queue would only answer after the app gave up waiting: answer as if offline instead.
  if (!OUTSIDE || line.full()) return null;
  return line.add(async () => {
    try {
      const res = await fetch(url, {
        headers: { 'user-agent': 'CologneApp/1.0 (personal, non-commercial)', accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok || !res.body) return null;
      const parts: Uint8Array[] = [];
      let size = 0;
      for await (const part of res.body) {
        size += part.length;
        if (size > MAX_BYTES) return null;
        parts.push(part);
      }
      const body = JSON.parse(Buffer.concat(parts).toString('utf8'));
      if (!body || typeof body !== 'object') return null;
      store.cachePut(key, body);
      return body;
    } catch {
      return null; // offline or slow: the app keeps working with curated data
    }
  });
}

/** Only short plain text from outside is ever kept. */
const text = (v: unknown, max = 120) => (typeof v === 'string' ? v.replace(/\p{C}/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max) || null : null);
const texts = (v: unknown) => (Array.isArray(v) ? v.slice(0, 40).flatMap((x) => text(x, 60) ?? []) : []);

export interface RemoteMatch { name: string; house: string; family: string | null }

async function matches(store: Store, q: string, ttlSec: number): Promise<RemoteMatch[] | null> {
  const body = await getJson(store, `/search?q=${encodeURIComponent(q)}&kind=perfume`, ttlSec);
  const list = body?.detail?.matches;
  return body && (Array.isArray(list) ? list : []).slice(0, 50).flatMap((m: any) => {
    const name = text(m?.name), house = text(m?.house);
    return name && house ? [{ name, house, family: text(m.family) }] : [];
  });
}
export const searchRemote = async (store: Store, q: string) => (await matches(store, q, 7 * DAY)) ?? [];

const HOUR = 3600; // a search by name is repeated days later to find what is new, so its answers are not kept long

/** What Scento knows under this name, for lookup.ts. */
export async function scentoNames(store: Store, name: string): Promise<Candidate[] | null> {
  return (await matches(store, name, HOUR))?.map((m) => ({ ref: slugify(`${m.house} ${m.name}`), source: 'scento' as const, name: m.name, brand: m.house })) ?? null;
}

const SHOPS = new Set(['mercadona', 'esclat', 'bonpreu', 'lidl', 'carrefour', 'dia', 'druni', 'primor', 'primark']);

/**
 * What Open Beauty Facts (https://world.openbeautyfacts.org, ODbL) knows under this name, for lookup.ts. Their API guide offers this
 * search to apps: one request for each name, never while typing.
 */
export async function beautyFacts(store: Store, name: string): Promise<Candidate[] | null> {
  const q = new URLSearchParams({ search_terms: name, search_simple: '1', action: 'process', json: '1', page_size: '20', fields: 'product_name,brands,categories_tags' });
  const body = await getUrl(store, `beauty:${q}`, `https://world.openbeautyfacts.org/cgi/search.pl?${q}`, HOUR, beautyQueue);
  if (!body) return null;
  return (Array.isArray(body.products) ? body.products : []).slice(0, 20).flatMap((p: any): Candidate[] => {
    const name = text(p?.product_name), said = normalize(name ?? '');
    const brands = (text(p?.brands) ?? '').split(',').map((b) => b.trim()).filter(Boolean);
    // The brand, not the shop that sells it.
    const maker = brands.find((b) => !SHOPS.has(normalize(b))) ?? brands[0];
    // Deliplus is the name Mercadona puts on its own; people know it as Mercadona.
    const brand = maker && normalize(maker) === 'deliplus' ? 'Mercadona' : maker;
    const perfume = IS.test(said) || texts(p?.categories_tags).some((t) => /perfum|parfum|fragranc|colog|toilette/.test(t));
    if (!name || !brand || !perfume || NOT.test(said)) return [];
    return [{ ref: slugify(`beauty ${brand} ${name}`), source: 'openbeautyfacts', name, brand, concentration: STRENGTH.find(([, re]) => re.test(said))?.[0] ?? null, gender: genderOf(said) }];
  });
}

const sameHouse = (a: string, b: string) => {
  const x = normalize(a), y = normalize(b);
  return x === y || x.includes(y) || y.includes(x);
};

async function detail(store: Store, name: string, house: string) {
  const body = await getJson(store, `/perfumes/${encodeURIComponent(name)}`, 30 * DAY);
  const d = body?.detail;
  if (!d || !sameHouse(text(d.house) ?? '', house) || normalize(text(d.name) ?? '') !== normalize(name)) return null;
  const p = d.pyramid && typeof d.pyramid === 'object' ? { top: texts(d.pyramid.top), heart: texts(d.pyramid.heart), base: texts(d.pyramid.base) } : null;
  return {
    d: {
      name: text(d.name)!, house: text(d.house) ?? house, year: Number.isSafeInteger(d.year) ? d.year as number : null, perfumer: text(d.perfumer), concentration: text(d.concentration), family: text(d.family),
      character: text(d.character, 600), character_words: texts(d.character_words), notes: texts(d.notes), pyramid: p, hours: texts(d.wears?.hours), seasons: texts(d.wears?.seasons),
    },
    url: webUrl(body.scento_page?.url),
  };
}

// Remote data: only pass on secure web links, never javascript: or app schemes.
const webUrl = (u: unknown) => (typeof u === 'string' && /^https:\/\//i.test(u) ? u : null);

const SEASON_MAP: Record<string, Season> = { winter: 'winter', spring: 'spring', summer: 'summer', autumn: 'autumn', fall: 'autumn' };
const ACCORD_MAP: Record<string, string> = { citrusy: 'citrus', spicy: 'warm spicy', woody: 'woody', sweet: 'sweet', fresh: 'fresh', warm: 'amber', floral: 'floral', green: 'green', herbal: 'aromatic', aquatic: 'aquatic', powdery: 'powdery', smoky: 'smoky', fruity: 'fruity', amber: 'amber', musky: 'musky', earthy: 'earthy', leathery: 'leather', gourmand: 'sweet', resinous: 'amber' };

/** Find the catalog cologne on Scento and store its verified notes. Returns true when something was applied. */
export async function enrich(store: Store, c: Cologne): Promise<boolean> {
  const matches = await searchRemote(store, c.name);
  const m = matches.find((x) => sameHouse(x.house, c.brand) && normalize(x.name) === normalize(c.name));
  if (!m) { store.markEnrichTried(c.id); return false; }
  const found = await detail(store, m.name, m.house);
  if (!found) { store.markEnrichTried(c.id); return false; }
  const p = found.d.pyramid;
  store.enrich(c.id, {
    top: p?.top, heart: p?.heart, base: p?.base,
    description: found.d.character,
    family: found.d.family,
    scentoUrl: found.url,
    concentration: found.d.concentration,
  });
  return true;
}

/** Bring a cologne that is not in the catalog yet into it. */
export async function importRemote(store: Store, name: string, house: string): Promise<string | null> {
  const id = slugify(`${house} ${name}`);
  if (store.get(id)) return id;
  const found = await detail(store, name, house);
  if (!found) return null;
  const d = found.d;
  const hours = d.hours;
  const p = d.pyramid ?? { top: [], heart: d.notes, base: [] };
  const accords = [...new Set(d.character_words.map((w) => ACCORD_MAP[w] ?? w))];
  return store.insert({
    id, name: d.name, brand: d.house, year: d.year, perfumer: d.perfumer,
    concentration: d.concentration, gender: null, kind: 'original', cloneOf: null,
    accords, top: p.top, heart: p.heart, base: p.base,
    seasons: d.seasons.map((s) => SEASON_MAP[s]).filter(Boolean),
    time: hours.includes('day') && hours.length > 1 ? 'both' : hours.includes('day') ? 'day' : hours.length ? 'night' : null,
    occasions: [], longevity: null, projection: null, price: null, size: null, sizes: [], reputation: null,
    description: d.character, family: d.family,
    notesSource: d.pyramid ? 'scento' : 'curated', source: 'scento', scentoUrl: found.url, officialUrl: null, imageUrl: null,
  });
}

export interface Article { title: string; summary: string; url: string }

export async function journal(store: Store, q: string): Promise<Article[]> {
  const body = await getJson(store, `/journal?q=${encodeURIComponent(q)}`, DAY / 2);
  return (body?.detail?.articles ?? [])
    .filter((a: any) => webUrl(a.url))
    .map((a: any) => ({ title: a.title, summary: a.summary, url: a.url }));
}
