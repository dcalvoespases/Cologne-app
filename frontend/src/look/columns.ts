import { knownSmells, signOf } from './smells.ts';

/** How tall each price stands: the dearest 170, none so low that its price doesn't fit. */
export const columnHeights = (prices: number[]) => { const top = Math.max(...prices, 1); return prices.map((p) => Math.max(40, Math.round((p / top) * 170))); };

/** One smell for each of a few touching blocks: its strongest in a colour no block before it has, else its strongest; null when none is known. */
export function ownSmells(lists: (readonly string[])[]): (string | null)[] {
  const used = new Set<string>();
  return lists.map((list) => {
    const known = knownSmells(list, list.length), word = known.find((w) => !used.has(signOf(w)![0])) ?? known[0] ?? null;
    if (word) used.add(signOf(word)![0]);
    return word;
  });
}
