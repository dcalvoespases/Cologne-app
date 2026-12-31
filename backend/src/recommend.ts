import { OCCASIONS, SEASONS, perCologne, type Cologne, type Season, type Store } from './db.ts';
import { normalize } from './text.ts';

type Features = Map<string, number>;

/** Accords weigh most; base notes more than top notes because they are what stays on skin. */
export const features = perCologne((c): Features => {
  const f: Features = new Map();
  const put = (k: string, w: number) => f.set(k, Math.max(f.get(k) ?? 0, w));
  for (const a of c.accords) put(`a:${normalize(a)}`, 2);
  for (const n of c.top) put(`n:${normalize(n)}`, 1);
  for (const n of c.heart) put(`n:${normalize(n)}`, 1.2);
  for (const n of c.base) put(`n:${normalize(n)}`, 1.5);
  if (c.gender === 'masculine' || c.gender === 'feminine') f.set(`g:${c.gender}`, 1.5);
  return f;
});

/** Weighted Jaccard, 0..1. */
export function similarity(a: Features, b: Features): number {
  let min = 0, max = 0;
  for (const [k, x] of a) {
    const y = b.get(k) ?? 0;
    min += Math.min(x, y);
    max += Math.max(x, y);
  }
  for (const [k, y] of b) if (!a.has(k)) max += y;
  return max ? min / max : 0;
}

/** Agreeing on a few accords is easy; agreeing on listed notes says more. */
const solid = (c: Cologne) => (c.top.length || c.heart.length || c.base.length ? 1 : 0.7);

export function sharedNotes(a: Cologne, b: Cologne, n = 4): string[] {
  const bn = new Set([...b.top, ...b.heart, ...b.base].map(normalize));
  const out = [...a.base, ...a.heart, ...a.top].filter((x) => bn.has(normalize(x)));
  return [...new Set(out)].slice(0, n);
}

export function similar(target: Cologne, pool: Cologne[], n = 8) {
  const tf = features(target);
  return pool
    .filter((c) => c.id !== target.id)
    .map((c) => ({ cologne: c, score: similarity(tf, features(c)) * solid(c) }))
    .filter((s) => s.score > 0.08)
    .sort((a, b) => b.score - a.score)
    .slice(0, n)
    .map((s) => ({ ...s, shared: sharedNotes(target, s.cologne) }));
}

export function currentSeason(d = new Date(), hemisphere: 'north' | 'south' = 'north'): Season {
  const m = d.getMonth(); // 0 = January
  const north: Season = m === 11 || m <= 1 ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'autumn';
  if (hemisphere === 'north') return north;
  return ({ winter: 'summer', summer: 'winter', spring: 'autumn', autumn: 'spring' } as const)[north];
}

/** 1 when the season is the cologne's best, fading for the later ones, 0 when not listed. */
export function seasonFit(c: Cologne, s: Season): number {
  return [1, 0.75, 0.45, 0.25][c.seasons.indexOf(s)] ?? 0;
}

// For colognes without a listed time of day: what people wear in daylight and after dark.
const DAYLIGHT = new Set(['citrus', 'fresh', 'aquatic', 'green', 'aromatic', 'floral', 'fruity', 'lavender', 'salty', 'fresh spicy']);
const AFTER_DARK = new Set(['amber', 'vanilla', 'sweet', 'warm spicy', 'oud', 'leather', 'tobacco', 'boozy', 'smoky', 'incense', 'coffee']);

/** 0 = daylight, 1 = after dark. */
export function eveningFit(c: Cologne): number {
  if (c.time) return { day: 0, both: 0.5, night: 1 }[c.time];
  const main = c.accords.slice(0, 3).map((a) => a.toLowerCase());
  return 0.5 + (main.filter((a) => AFTER_DARK.has(a)).length - main.filter((a) => DAYLIGHT.has(a)).length) / 6;
}

/** Made for a season: one of its first two. Gaps, the pick to wear and the app all use this one rule, so they never disagree. */
export const suits = (c: Pick<Cologne, 'seasons'>, s: Season) => c.seasons.slice(0, 2).includes(s);

/** Head start for colognes people have an opinion on, over the thousands we only know the notes of. */
const KNOWN = 0.12;

export interface InsightsInput { owned: string[]; saved: string[]; season?: Season }

export function insights(store: Store, input: InsightsInput) {
  const season = input.season ?? currentSeason();
  const all = store.all();
  const owned = input.owned.map((id) => store.get(id)).filter((c): c is Cologne => !!c);
  const saved = input.saved.map((id) => store.get(id)).filter((c): c is Cologne => !!c);
  // One added by hand that turned out to be in the catalog is not recommended as something new.
  const mine = new Set([...input.owned, ...input.saved].flatMap((id) => [id, ...(store.lookup(id)?.found.map((f) => f.ref) ?? [])]));

  // Taste: everything I own (full weight) and saved (a bit less).
  const taste: Features = new Map();
  for (const [list, w] of [[owned, 1], [saved, 0.7]] as const) {
    for (const c of list) for (const [k, v] of features(c)) taste.set(k, (taste.get(k) ?? 0) + v * w);
  }
  const hasTaste = taste.size > 0;
  const cheapestClone = (id: string) => store.clonesOf(id)[0]?.id ?? null;

  const closestMine = (c: Cologne) => {
    const cf = features(c);
    let best: { c: Cologne; s: number } | null = null;
    for (const m of [...owned, ...saved]) {
      const s = similarity(cf, features(m));
      if (!best || s > best.s) best = { c: m, s };
    }
    return best;
  };

  const score = (c: Cologne, s: Season) => {
    const fit = seasonFit(c, s);
    if (!fit) return 0;
    const tasteScore = hasTaste ? similarity(taste, features(c)) * solid(c) : 0.3;
    return 0.65 * tasteScore + 0.35 * fit + (c.reputation ? KNOWN : 0);
  };

  const reasonFor = (c: Cologne) => {
    const near = hasTaste ? closestMine(c) : null;
    return near && near.s > 0.1
      ? { type: 'similar' as const, toId: near.c.id, toName: near.c.name, shared: sharedNotes(c, near.c, 3), season }
      : { type: 'season' as const, season };
  };

  const recommendations = all
    .filter((c) => !mine.has(c.id) && c.kind === 'original')
    .map((c) => ({ c, s: score(c, season) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, 20)
    .map(({ c, s }) => ({ cologne: c, score: Math.round(s * 100) / 100, reason: reasonFor(c), cheaperClone: cheapestClone(c.id) }));

  const bestFor = (pred: (c: Cologne) => boolean, s: Season) =>
    all.filter((c) => !mine.has(c.id) && c.kind === 'original' && pred(c))
      .reduce<{ c: Cologne; s: number } | null>((best, c) => { const x = score(c, s); return best && best.s >= x ? best : { c, s: x }; }, null)?.c ?? null;

  const seasons = SEASONS.map((s) => {
    const have = owned.filter((c) => suits(c, s));
    const pick = have.length ? null : bestFor((c) => suits(c, s), s);
    return { season: s, owned: have.map((c) => c.id), suggestion: pick ? { id: pick.id, name: pick.name, brand: pick.brand, cheaperClone: cheapestClone(pick.id) } : null };
  });
  const occasions = OCCASIONS.map((o) => {
    const have = owned.filter((c) => c.occasions.includes(o));
    const pick = have.length ? null : bestFor((c) => c.occasions.includes(o), season);
    return { occasion: o, owned: have.map((c) => c.id), suggestion: pick ? { id: pick.id, name: pick.name, brand: pick.brand, cheaperClone: cheapestClone(pick.id) } : null };
  });

  const top = (prefix: string, n: number) =>
    [...taste].filter(([k]) => k.startsWith(prefix)).sort((a, b) => b[1] - a[1]).slice(0, n);
  const label = new Map(all.flatMap((c) => [...c.accords, ...c.top, ...c.heart, ...c.base].map((x) => [normalize(x), x] as const)));
  const profile = {
    accords: top('a:', 6).map(([k, w]) => ({ name: label.get(k.slice(2)) ?? k.slice(2), weight: Math.round(w * 10) / 10 })),
    notes: top('n:', 8).map(([k, w]) => ({ name: label.get(k.slice(2)) ?? k.slice(2), weight: Math.round(w * 10) / 10 })),
  };

  // Cheaper clones of things I saved but don't own.
  const dupes = saved
    .filter((c) => c.kind === 'original')
    .flatMap((c) => store.clonesOf(c.id).slice(0, 2).map((d) => ({ cologne: d, originalId: c.id, originalName: c.name })));

  // What I own, the best one to wear first: those made for the season before the rest, then by season and hour together.
  const wearFor = (fit: (c: Cologne) => number) =>
    owned.map((c) => ({ id: c.id, made: suits(c, season), s: (0.3 + seasonFit(c, season)) * (0.3 + fit(c)) }))
      .sort((a, b) => +b.made - +a.made || b.s - a.s).map((x) => x.id);
  const wear = { day: wearFor((c) => 1 - eveningFit(c)), evening: wearFor(eveningFit) };

  return { season, wear, recommendations, gaps: { seasons, occasions }, profile, dupes };
}
