// What the 3D shelf needs to know about each bottle, worked out from the owner's list.
import type { Entry } from '@/lib/store';
import type { BottleShape } from '../look/drawings.ts';
import { knownSmells, shapeOf, tintOf } from '../look/smells.ts';

export interface ShelfBottle {
  id: string; name: string;
  /** '' until somebody finds it. Never a shop. */
  brand: string;
  /** Missing while the owner hasn't said it: then no number is printed. */
  ml?: number;
  /** 0 to 1; 0.8 while the owner hasn't said it. */
  left: number;
  color: string; draw: [BottleShape, string];
  /** One of the bottles modelled by hand in bottles.js. */
  like?: string;
  /** The owner chose its shape and color, so both stay as chosen. */
  plain: boolean;
  /** Under its name in the row, and in the list for screen readers: its first smell, or that it is a copy. */
  line: string;
  /** Printed on a sticker on its box: that it is a copy. */
  note: string | null;
}

// Brand, then the whole name without its strength: other versions of these have other bottles.
const LIKE: [brand: RegExp, name: RegExp, like: string][] = [
  [/dior/, /^sauvage$/, 'sauvage'], [/dior/, /^(dior )?homme( intense)?$/, 'homme'], [/armani/, /^acqua di gio$/, 'gio'], [/lattafa/, /^khamrah$/, 'khamrah'],
  [/versace/, /^eros$/, 'eros'], [/rabanne/, /^(1|one) million$/, 'million'], [/rabanne/, /^invictus$/, 'invictus'], [/tom ford/, /^tobacco vanille$/, 'tobacco'],
  [/armaf/, /^club de nuit intense( man)?$/, 'cdni'], [/creed/, /^aventus$/, 'aventus'], [/hermes/, /^terre d.?hermes$/, 'terre'], [/afnan/, /^9 ?pm$/, 'ninepm'],
  [/le labo/, /^santal 33$/, 'santal'], [/chanel/, /^bleu( de chanel)?$/, 'bleu'], [/equivalenza/, /^(766 )?saphir marin$/, 'saphir'],
];
const plainly = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** Which of the bottles modelled by hand this is, if any. */
export function likeness(brand: string, name: string): string | undefined {
  const b = plainly(brand), n = plainly(name).replace(/ (edt|edp|eau de (toilette|parfum))$/, '');
  return LIKE.find(([x, y]) => x.test(b) && y.test(n))?.[2];
}

/** The owner's bottles in the order they came, the newest last. Wearing one never moves anything. */
export const inOrder = (entries: Record<string, Entry>) =>
  Object.values(entries).filter((e) => e.status === 'owned').sort((a, b) => a.addedAt.localeCompare(b.addedAt) || a.id.localeCompare(b.id));

/** `smell`: a smell in everyday words. `copy`: how a copy is called. */
export function shelfBottle({ snapshot: s, bottleSize, left }: Entry, smell: (word: string) => string, copy: string): ShelfBottle {
  const color = tintOf(s), [first] = knownSmells(s.accords, 1), fake = !!s.own?.fake;
  return {
    id: s.id, name: s.name, brand: s.brand, ...(bottleSize && { ml: bottleSize }), left: left ?? 0.8, color, draw: [shapeOf(s), color],
    like: s.own ? undefined : likeness(s.brand, s.name), plain: !!s.own, line: fake ? copy : first ? smell(first) : '', note: fake ? copy : null,
  };
}

/** The bottles whose name, brand or smell has every word of `text`, whatever its capitals and accents. */
export function findBottles(entries: Entry[], text: string, smell: (word: string) => string): string[] {
  const words = plainly(text).split(/\s+/).filter(Boolean);
  return entries.filter(({ snapshot: s }) => {
    const all = plainly([s.name, s.brand, ...knownSmells(s.accords).map(smell)].join(' '));
    return words.every((w) => all.includes(w));
  }).map((e) => e.id);
}
