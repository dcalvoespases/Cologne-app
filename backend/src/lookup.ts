// Finds the brand and the smell of a cologne the owner added by name: first in our catalog, then in free outside sources, later again.
// Only the name goes out. Nothing here ever writes the owner's name, shape, color, photo or fake mark.
import { byFame, FACTS, perCologne, type Candidate, type Cologne, type Lookup, type Store } from './db.ts';
import { beautyFacts, importRemote, OUTSIDE, scentoNames } from './scento.ts';
import { STRENGTH } from './shops.ts';
import { editDistance, normalize } from './text.ts';

/** Asks one source for a name. Null when it could not be reached, which is not the same as knowing nothing. */
export type Source = (store: Store, name: string) => Promise<Candidate[] | null>;
/** Another source is added here, and nowhere else. */
export const SOURCES: Source[] = OUTSIDE ? [beautyFacts, scentoNames] : [];

const HOUR = 3_600_000, DAY = 24 * HOUR;
const RETRY = [DAY, 7 * DAY, 30 * DAY];

const SIZE = /\b\d+([.,]\d+)?\s*(ml|fl\.?\s*oz|oz)\b/gi;
const KIND = /\b(eau (de )?(parfum|perfume|toilette|cologne)|extrait( de parfum)?|agua de (perfume|colonia)|edp|edt|edc)\b/g;
const FOR_MEN = /\b(for (men|him)|pour homme|para hombre|per uomo|hombre)\b/g;
const words = (s: string) => s.split(' ').filter(Boolean);

/** A name without size, strength and "for men", as plain words. */
const core = (name: string) => normalize(normalize(name.replace(SIZE, ' ')).replace(KIND, ' ').replace(FOR_MEN, ' '));
const without = (text: string, brand: string) => (brand ? normalize(` ${text} `.replace(` ${brand} `, '  ')) : text);

/** The ways one name can be written and still be the same name; compared without spaces, so "9.60" is "960". */
function forms(name: string, brand: string): Set<string> {
  const b = normalize(brand), all = normalize(name.replace(SIZE, ' ')), plain = normalize(all.replace(KIND, ' '));
  const glued = [all, plain, core(name)].flatMap((s) => [s, without(s, b)]).map((s) => s.replaceAll(' ', ''));
  return new Set(glued.filter((s) => s && s !== b.replaceAll(' ', ''))); // the brand alone is nobody's name
}
const catalogForms = perCologne((c) => forms(c.name, c.brand));
const catalogCore = perCologne((c) => without(core(c.name), normalize(c.brand)));

/** Mercadona sells its perfumes as Deliplus: one house. */
const house = (brand: string) => normalize(brand).replaceAll(' ', '').replace(/^mercadona$/, 'deliplus');
const strengthOf = (s: string | null | undefined) => (s && STRENGTH.find(([, re]) => re.test(normalize(s)))?.[0]) || null;

/** Almost the same name: a typing error (0), or one word too many or too few (1). Good enough to ask about, never to fill in. */
function closeness(a: string, b: string): number | null {
  const x = a.replaceAll(' ', ''), y = b.replaceAll(' ', '');
  if (Math.min(x.length, y.length) < 5) return null;
  const typos = Math.floor(Math.min(x.length, y.length) / 5);
  if (editDistance(x, y, typos) <= typos) return 0;
  const [few, many] = [words(a), words(b)].sort((p, q) => p.length - q.length);
  return many.some((_, i) => many.toSpliced(i, 1).join(' ') === few.join(' ')) ? 1 : null;
}

interface Known extends Candidate { facts: Partial<Cologne>; forms: Set<string>; core: string }
const fromCatalog = (c: Cologne): Known => ({ ref: c.id, source: 'catalog', name: c.name, brand: c.brand, concentration: c.concentration, facts: factsOf(c), forms: catalogForms(c), core: catalogCore(c) });
const fromOutside = (c: Candidate): Known => ({ ...c, facts: { brand: c.brand, concentration: c.concentration, gender: c.gender }, forms: forms(c.name, c.brand), core: without(core(c.name), normalize(c.brand)) });
const plainCandidate = ({ ref, source, name, brand, concentration = null, gender = null }: Candidate): Candidate => ({ ref, source, name, brand, concentration, gender });
const factsOf = (c: Cologne): Partial<Cologne> => Object.fromEntries(FACTS.map((k) => [k, c[k]]));

export interface Decision { facts: Partial<Cologne> | null; found: Candidate[]; options: Candidate[]; exact: boolean }

/**
 * Fill in alone only when the words are the same and every match is of one brand. Fields where the matches differ stay empty,
 * and when they smell different the owner is asked which one it is. Anything less sure is only offered, three at most.
 */
export function decide(name: string, known: Known[]): Decision {
  const mine = perBrand((brand) => forms(name, brand));
  const same = known.filter((k) => { const f = mine(k.brand); return [...k.forms].some((x) => f.has(x)); });
  const offer = (list: Known[]) => list.slice(0, 3).map(plainCandidate);
  if (!same.length) {
    const mineCore = perBrand((brand) => without(core(name), normalize(brand)));
    const near = known.flatMap((k) => { const d = closeness(mineCore(k.brand), k.core); return d === null ? [] : [{ k, d }]; });
    return { facts: null, found: [], options: offer(near.sort((a, b) => a.d - b.d).map((x) => x.k)), exact: false };
  }
  const brand = same[0].brand;
  // "Y" or "1" says too little on its own; next to its brand it is believed.
  const tooShort = core(name).replaceAll(' ', '').length < 3 && !` ${normalize(name)} `.includes(` ${normalize(brand)} `);
  if (tooShort || new Set(same.map((k) => house(k.brand))).size > 1) return { facts: null, found: [], options: offer(same), exact: true };

  // The strength on the bottle tells its versions apart; a version of another strength is a different smell.
  const strength = strengthOf(name);
  const ofStrength = (s: string | null) => same.filter((k) => (strengthOf(k.concentration) ?? k.concentration ?? null) === s);
  const right = !strength ? same : ofStrength(strength).length ? ofStrength(strength) : ofStrength(null);
  // Our catalog and Scento know the smell, Open Beauty Facts only the label.
  const best = right.filter((k) => k.source !== 'openbeautyfacts');
  const fits = best.length ? best : right;
  if (!fits.length) return { facts: { brand }, found: offer(same), options: offer(same), exact: true };
  const facts: Partial<Cologne> = Object.fromEntries(FACTS.filter((k) => new Set(fits.map((f) => JSON.stringify(f.facts[k] ?? null))).size === 1).map((k) => [k, fits[0].facts[k]]));
  facts.brand = brand;
  // The owner didn't say which strength: one taken from the other's name would be a guess.
  if (!strength && best.some((k) => strengthOf(k.name))) delete facts.concentration;
  const smells = new Set(fits.map((k) => JSON.stringify([k.facts.accords, k.facts.top, k.facts.heart, k.facts.base])));
  return { facts, found: fits.map(plainCandidate), options: smells.size > 1 ? offer(fits) : [], exact: true };
}

function perBrand<T>(make: (brand: string) => T) {
  const done = new Map<string, T>();
  return (brand: string) => { if (!done.has(brand)) done.set(brand, make(brand)); return done.get(brand)!; };
}

export type LookupRunner = ReturnType<typeof createLookup>;

export function createLookup(store: Store, { sources = SOURCES, now = Date.now }: { sources?: Source[]; now?: () => number } = {}) {
  let running: Promise<void> | null = null;
  const inCatalog = () => store.all().sort(byFame).map(fromCatalog);
  const allowed = (known: Known[], refused: string[]) => known.filter((k) => !refused.includes(k.ref));

  function settle(id: string, l: Lookup, d: Decision, waiting: { tries: number; nextAt: number | null; state: Lookup['state'] }) {
    const fake = store.get(id)!.own!.fake;
    // The house of a fake is all that is known for sure about it: which version it copies doesn't matter, and it smells of nobody knows what.
    if (d.facts) {
      const options = fake ? [] : d.options;
      store.setLookup(id, { ...l, state: options.length ? 'asking' : 'found', nextAt: null, options, found: d.found }, fake ? { brand: d.facts.brand } : d.facts);
    } else {
      const options = fake ? d.options.filter((o, i, all) => all.findIndex((x) => house(x.brand) === house(o.brand)) === i) : d.options;
      store.setLookup(id, { ...l, ...waiting, options, found: [] }, {});
    }
  }

  /** Look again from the beginning: the catalog at once, the web in the background. */
  function start(id: string, refused = store.lookup(id)?.refused ?? []) {
    const c = store.get(id);
    if (!c?.own) return;
    const l: Lookup = { state: 'searching', tries: 0, nextAt: null, options: [], refused, found: [] };
    const d = decide(c.name, allowed(inCatalog(), refused));
    // A fake is never searched outside, and neither is a name several houses share: more sources can't settle it.
    const done = c.own.fake || d.exact || !sources.length || !normalize(c.name);
    settle(id, l, d, done ? { tries: 0, nextAt: null, state: d.options.length ? 'asking' : 'notfound' } : { tries: 0, nextAt: now(), state: 'searching' });
    if (!done) void tick();
  }

  async function searchWeb(id: string) {
    const c = store.get(id)!;
    const before = JSON.stringify([c.name, c.own, store.lookup(id)]);
    // The owner may rename it, answer or remove it while a source is thinking: then this answer is for nobody.
    const changed = () => { const n = store.get(id); return !n || JSON.stringify([n.name, n.own, store.lookup(id)]) !== before; };
    const l = store.lookup(id)!;
    const name = c.name.replace(SIZE, ' ').replace(new RegExp(KIND, 'gi'), ' ').replace(/\s+/g, ' ').trim() || c.name;
    const answers: Candidate[][] = [];
    for (const source of sources) {
      const a = await source(store, name).catch(() => null);
      if (a) answers.push(a);
    }
    if (changed()) return;
    const known = (list: Candidate[]) => allowed([...list.map(fromOutside), ...inCatalog()], l.refused);
    let d = decide(c.name, known(answers.flat()));
    const remote = d.facts && d.found.find((f) => f.source === 'scento');
    if (remote) {
      // Its smell is on Scento: bring it into the catalog, as when one is opened from the search, and decide with the whole record.
      const got = await importRemote(store, remote.name, remote.brand);
      if (changed()) return;
      const whole = got && decide(c.name, allowed(inCatalog(), l.refused));
      if (whole && whole.facts) d = whole;
    }
    const offline = !answers.length;
    settle(id, l, d, offline
      ? { tries: l.tries, nextAt: now() + HOUR, state: 'searching' }
      : { tries: l.tries + 1, nextAt: d.exact || l.tries >= RETRY.length ? null : now() + RETRY[l.tries], state: d.options.length ? 'asking' : 'notfound' });
  }

  /** Do every search that is due, one at a time. */
  function tick(): Promise<void> {
    running ??= (async () => {
      for (let id = store.dueLookup(now()); id; id = store.dueLookup(now())) {
        try {
          await searchWeb(id);
        } catch (e) {
          console.error('lookup:', e instanceof Error ? e.message : e);
          const l = store.lookup(id);
          if (l) store.setLookup(id, { ...l, nextAt: now() + HOUR });
        }
      }
    })().catch((e) => console.error('lookup:', e instanceof Error ? e.message : e)).finally(() => { running = null; });
    return running;
  }

  /** "Yes, it is this one". False when it was not one of those offered. */
  async function accept(id: string, ref: string): Promise<boolean> {
    const c = store.get(id), l = store.lookup(id);
    const pick = l?.options.find((o) => o.ref === ref);
    if (!c?.own || !l || !pick) return false;
    let facts: Partial<Cologne> = { brand: pick.brand, concentration: pick.concentration, gender: pick.gender };
    if (!c.own.fake) {
      const whole = store.get(pick.source === 'scento' ? (await importRemote(store, pick.name, pick.brand)) ?? '' : ref);
      if (whole) facts = factsOf(whole);
      if (store.get(id)?.name !== c.name || JSON.stringify(store.lookup(id)?.options) !== JSON.stringify(l.options)) return false;
    }
    store.setLookup(id, { ...l, state: 'found', nextAt: null, options: [], found: [pick] }, c.own.fake ? { brand: pick.brand } : facts);
    return true;
  }

  /** "None of these": they are never offered again. A brand already found stays. */
  function none(id: string) {
    const l = store.lookup(id);
    if (!l) return;
    const refused = [...new Set([...l.refused, ...l.options.map((o) => o.ref)])];
    if (l.found.length) store.setLookup(id, { ...l, state: 'found', nextAt: null, options: [], refused });
    else start(id, refused);
  }

  /** "Not right": empty what was filled in, never use that match again, and look further. */
  function wrong(id: string) {
    const l = store.lookup(id);
    if (l) start(id, [...new Set([...l.refused, ...l.options.map((o) => o.ref), ...l.found.map((f) => f.ref)])]);
  }

  return { start, tick, accept, none, wrong };
}
