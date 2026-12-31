// What was saved on the device or came from the server may be older, newer or damaged: whatever can't be shown is left out,
// so one bad piece never stops the app from opening.
import { SHAPES } from '../look/drawings.ts';
import type { Card, LiveCard, OwnLook } from './api';
import { isHex } from './colour.ts';
import type { Entry, Settings } from './store';
import { SEASONS, type Season } from './theme.ts';

const isObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const strings = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string') : []);
const isoDate = (x: unknown) => (typeof x === 'string' && !Number.isNaN(Date.parse(x)) ? x : undefined);

const readOwn = (x: unknown): OwnLook | undefined =>
  isObject(x) && Object.hasOwn(SHAPES, String(x.shape)) && isHex(x.color) ? { shape: x.shape, color: x.color, fake: x.fake === true } as OwnLook : undefined;

/** A cologne in short, whatever else came with it. The brand is '' while nobody knows it. */
function readCard(id: string, x: unknown): Card | null {
  if (!isObject(x) || typeof x.name !== 'string') return null;
  const { own, tint, ...rest } = x;
  const mine = readOwn(own);
  return {
    ...rest, id, brand: typeof x.brand === 'string' ? x.brand : '', accords: strings(x.accords), seasons: strings(x.seasons).filter((v) => SEASONS.includes(v as Season)),
    ...(isHex(tint) && { tint }), ...(mine && { own: mine }),
  } as unknown as Card;
}

/** What the server adds to each bottle for its panel. */
export const readCards = (x: unknown): Record<string, LiveCard> => Object.fromEntries(Object.entries(isObject(x) ? x : {}).flatMap(([id, c]) => {
  const card = readCard(id, c) as LiveCard | null;
  if (!card) return [];
  const l: unknown = card.lookup;
  return [[id, { ...card, smells: strings(card.smells), lookup: isObject(l) && typeof l.state === 'string' ? { ...l, options: Array.isArray(l.options) ? l.options : [] } as unknown as LiveCard['lookup'] : null }]];
}));

/** Only the short form of a cologne is kept and travels; the page hands over its whole record. What isn't known is left out. */
export const short = ({ id, name, brand, year, kind, cloneOf, accords, seasons, price, size, concentration, picture, tint, own }: Card): Card =>
  Object.fromEntries(Object.entries({ id, name, brand, year, kind, cloneOf, accords, seasons, price, size, concentration, picture, tint, own }).filter(([, v]) => v !== undefined)) as unknown as Card;

/**
 * What the server found out since, put into the kept copies. Their `at` stays: this is no change of the owner's and must not win over one.
 * The same object comes back when nothing is new.
 */
export function applyCards(entries: Record<string, Entry>, cards: Record<string, LiveCard>): Record<string, Entry> {
  const fresh = Object.values(entries).flatMap((e) => {
    if (!Object.hasOwn(cards, e.id)) return [];
    const snapshot = { ...e.snapshot, ...short(cards[e.id]) };
    return JSON.stringify(snapshot) === JSON.stringify(e.snapshot) ? [] : [[e.id, { ...e, snapshot }] as const];
  });
  return fresh.length ? { ...entries, ...Object.fromEntries(fresh) } : entries;
}

export function readEntry(id: string, x: unknown): Entry | null {
  const snapshot = isObject(x) && readCard(id, x.snapshot);
  if (!isObject(x) || !snapshot) return null;
  return {
    ...x, id, addedAt: isoDate(x.addedAt) ?? new Date(0).toISOString(), lastWorn: isoDate(x.lastWorn),
    undo: isObject(x.undo) ? { ...x.undo, lastWorn: isoDate(x.undo.lastWorn) } : undefined,
    left: typeof x.left === 'number' && x.left >= 0 && x.left <= 1 ? x.left : undefined,
    snapshot,
  } as unknown as Entry;
}

export function readSaved(x: unknown, defaults: Settings): { entries: Record<string, Entry>; removed: Record<string, number>; cards: Record<string, LiveCard>; settings: Settings } {
  const o = isObject(x) ? x : {};
  const settings = { ...defaults, ...(isObject(o.settings) ? o.settings : null) } as Settings;
  if (settings.themeMode !== 'auto' && !SEASONS.includes(settings.themeMode)) settings.themeMode = 'auto';
  if (typeof settings.spendingCap !== 'number') settings.spendingCap = null;
  return {
    entries: Object.fromEntries(Object.entries(isObject(o.entries) ? o.entries : {}).flatMap(([id, e]) => { const ok = readEntry(id, e); return ok ? [[id, ok]] : []; })),
    removed: Object.fromEntries(Object.entries(isObject(o.removed) ? o.removed : {}).filter((r): r is [string, number] => typeof r[1] === 'number')),
    cards: readCards(o.cards), // missing in lists saved by older versions
    settings,
  };
}
