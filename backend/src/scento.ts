// Client for the free Scento Perfume API (https://www.scento.com/developers/perfume-api).
// Their terms allow tools that read from it, ask for caching and polite rates, and forbid
// copying it wholesale. So: every answer is cached, requests are spaced, and we only fetch
// colognes someone actually looks at or searches for.
import type { Cologne, Season, Store } from './db.ts';
import { normalize, slugify } from './text.ts';

const BASE = process.env.SCENTO_API_URL ?? 'https://www.scento.com/api/perfume/v1';
const ENABLED = process.env.SCENTO_ENABLED !== 'false';
const MIN_GAP_MS = 1100;
const DAY = 86400;

const MAX_WAITING = 20;

let last = 0;
let waiting = 0;
let chain: Promise<unknown> = Promise.resolve();

/** Queue requests so we never send more than about one per second. */
function throttled<T>(fn: () => Promise<T>): Promise<T> {
  waiting++;
  const run = chain.finally(() => waiting--).then(async () => {
    const wait = last + MIN_GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    return fn();
  });
  chain = run.catch(() => undefined);
  return run;
}

async function getJson(store: Store, path: string, ttlSec: number): Promise<any | null> {
  const key = `scento:${path}`;
  const cached = store.cacheGet(key, ttlSec);
  if (cached) return cached;
  // A long queue would only answer after the app gave up waiting: answer as if offline instead.
  if (!ENABLED || waiting >= MAX_WAITING) return null;
  return throttled(async () => {
    try {
      const res = await fetch(BASE + path, {
        headers: { 'user-agent': 'CologneApp/1.0 (personal, non-commercial)', accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return null;
      const body = await res.json();
      store.cachePut(key, body);
      return body;
    } catch {
      return null; // offline or slow: the app keeps working with curated data
    }
  });
}

export interface RemoteMatch { name: string; house: string; family: string | null }

export async function searchRemote(store: Store, q: string): Promise<RemoteMatch[]> {
  const body = await getJson(store, `/search?q=${encodeURIComponent(q)}&kind=perfume`, 7 * DAY);
  return (body?.detail?.matches ?? []).map((m: any) => ({ name: m.name, house: m.house, family: m.family ?? null }));
}

const sameHouse = (a: string, b: string) => {
  const x = normalize(a), y = normalize(b);
  return x === y || x.includes(y) || y.includes(x);
};

async function detail(store: Store, name: string, house: string) {
  const body = await getJson(store, `/perfumes/${encodeURIComponent(name)}`, 30 * DAY);
  const d = body?.detail;
  if (!d || !sameHouse(d.house ?? '', house) || normalize(d.name ?? '') !== normalize(name)) return null;
  return { d, url: webUrl(body.scento_page?.url) };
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
    description: found.d.character ?? null,
    family: found.d.family ?? null,
    scentoUrl: found.url,
    concentration: found.d.concentration ?? null,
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
  const hours: string[] = d.wears?.hours ?? [];
  const p = d.pyramid ?? { top: [], heart: d.notes ?? [], base: [] };
  const accords = [...new Set((d.character_words ?? []).map((w: string) => ACCORD_MAP[w] ?? w))] as string[];
  return store.insert({
    id, name: d.name, brand: d.house, year: d.year ?? null, perfumer: d.perfumer ?? null,
    concentration: d.concentration ?? null, gender: null, kind: 'original', cloneOf: null,
    accords, top: p.top ?? [], heart: p.heart ?? [], base: p.base ?? [],
    seasons: (d.wears?.seasons ?? []).map((s: string) => SEASON_MAP[s]).filter(Boolean),
    time: hours.includes('day') && hours.length > 1 ? 'both' : hours.includes('day') ? 'day' : hours.length ? 'night' : null,
    occasions: [], longevity: null, projection: null, price: null, size: null, sizes: [], reputation: null,
    description: d.character ?? null, family: d.family ?? null,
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
