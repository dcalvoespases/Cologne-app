// Pictures of the 3D bottles, drawn once by the shelf and kept by the browser, so other screens show them without any 3D.
import type { Card } from '@/lib/api';
import { shapeOf, tintOf } from './smells.ts';

type Item = Pick<Card, 'id' | 'name' | 'brand' | 'accords' | 'own' | 'tint'>;
/** The bottle alone, standing on its box, or beside its closed box. */
export type PortraitOn = 'none' | 'box' | 'pair';

const CACHE = 'portraits';
const VERSION = 2; // up by one when the 3D bottles change, so all of them are drawn again
const folder = (id: string) => `/portraits/${encodeURIComponent(id)}/`;
/** The address it is kept under. It changes with anything that changes the drawing. */
export const portraitKey = (item: Item, on: PortraitOn) =>
  `${folder(item.id)}${on}?${new URLSearchParams({ v: String(VERSION), name: item.name, brand: item.brand, shape: shapeOf(item), color: tintOf(item) })}`;

// Only on https or localhost; without it every screen shows the photo.
const open = async () => (typeof caches === 'undefined' ? null : caches.open(CACHE));
const urls = new Map<string, string>();
const watchers = new Set<() => void>();

/** Its picture as an address for an image, or null when it hasn't been drawn. */
export async function findPortrait(item: Item, on: PortraitOn): Promise<string | null> {
  const key = portraitKey(item, on);
  const known = urls.get(key);
  if (known) return known;
  const hit = await (await open().catch(() => null))?.match(key);
  if (!hit) return null;
  const blob = await hit.blob();
  // Two screens may have asked at once: one address for both.
  const url = urls.get(key) ?? URL.createObjectURL(blob);
  urls.set(key, url);
  return url;
}

/** Keeps a new drawing instead of the older one of the same bottle; screens that show it change by themselves. */
export async function keepPortrait(item: Item, on: PortraitOn, picture: Blob) {
  const cache = await open();
  if (!cache) return;
  const key = portraitKey(item, on);
  for (const old of await cache.keys()) if (new URL(old.url).pathname === folder(item.id) + on) await cache.delete(old);
  await cache.put(key, new Response(picture));
  urls.delete(key);
  watchers.forEach((tell) => tell());
}

/** Forgets the drawings of every bottle that isn't in `ids`. */
export async function dropPortraits(ids: string[]) {
  const cache = await open();
  if (!cache) return;
  const keep = ids.map(folder);
  for (const old of await cache.keys()) if (!keep.some((f) => new URL(old.url).pathname.startsWith(f))) await cache.delete(old);
}

export function onPortraits(tell: () => void) {
  watchers.add(tell);
  return () => { watchers.delete(tell); };
}
