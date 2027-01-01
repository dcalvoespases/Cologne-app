import { FAMILIES, type Family, type Season } from '../lib/theme.ts';

/** What is chosen in Browse. `smell`: one of the family's own smells, to narrow it. */
export interface Filters {
  family?: Family; smell?: string; kind?: 'original' | 'clone'; season?: Season; occasion?: string; maxPrice?: number; brand?: string; note?: string;
  sort: 'name' | 'newest' | 'price' | 'popular';
}

/** The same for the server, which takes one smell or a list. */
export const queryOf = ({ family, smell, ...rest }: Filters) => ({ ...rest, accord: smell ?? (family && FAMILIES[family].accords.join()) });

/** A family's own smells, the most common first. Those hardly any cologne has are left out: they would lead to an empty wall. */
export function familySmells(family: Family, counts?: { name: string; count: number }[]): string[] {
  const all: readonly string[] = FAMILIES[family].accords;
  return counts ? counts.filter((x) => x.count >= 10 && all.includes(x.name)).sort((a, b) => b.count - a.count).map((x) => x.name) : [...all];
}

/** "Hermès" is found by typing "hermes". */
export const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** The text of an order. */
export const sortKey = (s: Filters['sort']) => `browse.sort${s[0].toUpperCase()}${s.slice(1)}`;
