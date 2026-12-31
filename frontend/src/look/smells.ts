import type { Card } from '../lib/api';
import { isHex } from '../lib/colour.ts';
import { SHAPE_NAMES, SIGNS, type BottleShape } from './drawings.ts';

/** The smells we have a picture for, strongest first. A word from outside the list is left out, never guessed. */
export const knownSmells = (words: readonly string[] | undefined, max = 3): string[] =>
  (words ?? []).map((w) => w.toLowerCase()).filter((w, i, all) => signOf(w) && all.indexOf(w) === i).slice(0, max);

/** The picture and ground of a smell, or null for a word we don't know. */
export const signOf = (word: string) => { const w = word.toLowerCase(); return Object.hasOwn(SIGNS, w) ? SIGNS[w] : null; };

type Tinted = Pick<Card, 'accords' | 'own' | 'tint'>;
/** The bottle's main colour: the owner's choice, else the one of its picture, else its first smell's, else a warm grey. */
export function tintOf(item: Tinted): string {
  const [first] = knownSmells(item.accords, 1);
  return [item.own?.color, item.tint].find(isHex) ?? (first ? SIGNS[first][0] : '#8A7A66');
}

/** The shape the owner chose, else one that is always the same for this cologne. */
export function shapeOf(item: Pick<Card, 'id' | 'own'>): BottleShape {
  if (item.own) return item.own.shape;
  let hash = 0;
  for (const ch of item.id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return SHAPE_NAMES[hash % SHAPE_NAMES.length];
}
