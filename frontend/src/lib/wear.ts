import type { Entry } from './store';
import { suits, type Season } from './theme.ts';

export type Part = 'day' | 'evening';
export const partNow = (d = new Date()): Part => (d.getHours() >= 18 || d.getHours() < 5 ? 'evening' : 'day');

/** A wear day ends at 05:00 where the phone is, like the evening: 00:30 still belongs to last night. */
export const wearDay = (d = new Date()) => {
  const x = new Date(d.getTime() - 5 * 3600_000);
  return `${x.getFullYear()}-${x.getMonth() + 1}-${x.getDate()}`;
};
/** Worn on the same wear day as `d`. */
export const sameDay = (iso?: string, d = new Date()) => !!iso && wearDay(new Date(iso)) === wearDay(d);
/** Worn on the wear day before `d`'s. */
export const dayBefore = (iso?: string, d = new Date()) => !!iso && wearDay(new Date(iso)) === wearDay(new Date(d.getTime() - 24 * 3600_000));
/** The part of the day it was last worn in; older saves only have the time. */
export const wornPart = (e: Entry): Part | undefined => e.lastWorn ? e.wornPart ?? partNow(new Date(e.lastWorn)) : undefined;

/** Wear it now, keeping what it was before so the wear can be undone for the rest of the wear day, also after a reload. */
export const wearPatch = (e: Entry, part: Part, d = new Date()): Partial<Entry> => ({
  wornCount: (e.wornCount ?? 0) + 1, lastWorn: d.toISOString(), wornPart: part,
  undo: { wornCount: e.wornCount, lastWorn: e.lastWorn, wornPart: e.wornPart },
});
/** Undo is offered while the wear is from this wear day and nothing else changed it. */
export const canUndo = (e?: Entry, d = new Date()) => !!e?.undo && sameDay(e.lastWorn, d);
// All three by name: a first wear has nothing before it, and saving drops empty fields.
export const undoPatch = (e: Entry): Partial<Entry> => ({ wornCount: e.undo?.wornCount, lastWorn: e.undo?.lastWorn, wornPart: e.undo?.wornPart, undo: undefined });

/** When it was worn in this part of `d`'s wear day; the wear before the last one counts too, for a bottle worn by day and again at night. */
export const wornIn = (e: Entry, part: Part, d = new Date()): string | undefined =>
  [e, { ...e, ...undoPatch(e) }].find((x) => sameDay(x.lastWorn, d) && wornPart(x) === part)?.lastWorn;

/**
 * What I own, best to wear first. `best` is the server's order; without it (offline) the ones made for the season come first.
 * Wearing one never changes the order, so nothing moves under the finger.
 */
export function wearOrder(entries: Entry[], best: string[] | undefined, season: Season): string[] {
  const place = (e: Entry) => {
    const server = best?.indexOf(e.id) ?? -1;
    if (server >= 0) return server;
    return (best?.length ?? 0) + (suits(e.snapshot.seasons, season) ? 0 : 2) + (e.snapshot.seasons[0] === season ? 0 : 1);
  };
  return [...entries].sort((a, b) => place(a) - place(b)).map((e) => e.id);
}

/**
 * The one to wear: the first in order, unless it was worn the wear day before and another one made for the season is there.
 * `after` is the one skipped, so the reason can say so.
 */
export function choose(order: string[], entries: Record<string, Entry>, season: Season, d = new Date()): { front: string; after?: string } {
  const first = order[0];
  if (!dayBefore(entries[first].lastWorn, d)) return { front: first };
  const other = order.find((id) => id !== first && suits(entries[id].snapshot.seasons, season));
  return other ? { front: other, after: first } : { front: first };
}
