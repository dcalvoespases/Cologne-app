// What was saved on the device or came from the server may be older, newer or damaged: whatever can't be shown is left out,
// so one bad piece never stops the app from opening.
import type { Entry, Settings } from './store';
import { SEASONS, type Season } from './theme.ts';

const isObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const strings = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string') : []);
const isoDate = (x: unknown) => (typeof x === 'string' && !Number.isNaN(Date.parse(x)) ? x : undefined);

export function readEntry(id: string, x: unknown): Entry | null {
  if (!isObject(x) || !isObject(x.snapshot) || typeof x.snapshot.name !== 'string') return null;
  const s = x.snapshot;
  return {
    ...x, id, addedAt: isoDate(x.addedAt) ?? new Date(0).toISOString(), lastWorn: isoDate(x.lastWorn),
    undo: isObject(x.undo) ? { ...x.undo, lastWorn: isoDate(x.undo.lastWorn) } : undefined,
    snapshot: { ...s, id, brand: typeof s.brand === 'string' ? s.brand : '', accords: strings(s.accords), seasons: strings(s.seasons).filter((v) => SEASONS.includes(v as Season)) },
  } as unknown as Entry;
}

export function readSaved(x: unknown, defaults: Settings): { entries: Record<string, Entry>; removed: Record<string, number>; settings: Settings } {
  const o = isObject(x) ? x : {};
  const settings = { ...defaults, ...(isObject(o.settings) ? o.settings : null) } as Settings;
  if (settings.themeMode !== 'auto' && !SEASONS.includes(settings.themeMode)) settings.themeMode = 'auto';
  if (typeof settings.spendingCap !== 'number') settings.spendingCap = null;
  return {
    entries: Object.fromEntries(Object.entries(isObject(o.entries) ? o.entries : {}).flatMap(([id, e]) => { const ok = readEntry(id, e); return ok ? [[id, ok]] : []; })),
    removed: Object.fromEntries(Object.entries(isObject(o.removed) ? o.removed : {}).filter((r): r is [string, number] => typeof r[1] === 'number')),
    settings,
  };
}
