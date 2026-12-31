import Constants from 'expo-constants';
import { Platform } from 'react-native';
import type { Entry } from './store';
import type { Season } from './theme';
import type { BottleShape } from '@/look/drawings';

/** Where the API lives: an explicit env var, the same origin on web, or the dev machine when running in Expo Go. */
function apiBase(): string {
  const env = process.env.EXPO_PUBLIC_API_URL;
  if (env) return env.replace(/\/$/, '');
  // On web the backend serves the app itself; in development the Expo server runs on its own port.
  if (Platform.OS === 'web') return __DEV__ && typeof location !== 'undefined' ? `${location.protocol}//${location.hostname}:8787` : '';
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return host ? `http://${host}:8787` : 'http://localhost:8787';
}
export const API = apiBase();

export interface Card {
  id: string; name: string; brand: string; year: number | null; kind: 'original' | 'clone'; cloneOf: string | null;
  accords: string[]; seasons: Season[]; price: number | null; size: number | null; concentration: string | null;
  /** Whether the server has a picture of the bottle; missing in lists saved by older versions. */
  picture?: boolean;
  /** Main colour of the bottle in its picture, "#rrggbb"; null or missing until the server knows it. */
  tint?: string | null;
  /** Only on colognes added by hand: what the owner chose. */
  own?: OwnLook;
}
export interface OwnLook { shape: BottleShape; color: string; fake: boolean }
/** One the server found for a cologne added by hand and isn't sure about. */
export interface Option { ref: string; source: string; name: string; brand: string; concentration: string | null; gender: string | null; picture: boolean }
export interface Lookup {
  state: 'searching' | 'found' | 'asking' | 'notfound';
  /** When the server looks again by itself; null when it won't. */
  nextTry: string | null;
  options: Option[];
  found: { name: string; brand: string; source: string } | null;
}
/** What the panel of one bottle shows; the server works it out, so it can get better without a change here. */
export interface LiveCard extends Card {
  smells: string[]; when: 'day' | 'evening' | 'both' | null; like: { id: string; name: string; brand: string } | null;
  left: number | null; worn: number; lastWorn: string | null;
  /** Only on colognes added by hand. */
  lookup: Lookup | null;
}
/** Answers of older servers don't have the panel's fields. */
export interface Cologne extends Card, Partial<Omit<LiveCard, keyof Card>> {
  /** The smell word of each note we know one for. */
  noteSmells?: Record<string, string | null>;
  perfumer: string | null; gender: string | null; top: string[]; heart: string[]; base: string[];
  time: 'day' | 'night' | 'both' | null; occasions: string[]; longevity: number | null; projection: number | null;
  sizes: number[]; reputation: string | null; description: string | null; family: string | null;
  /** Verified notes are still being fetched; ask again shortly. */
  enriching?: boolean;
  notesSource: 'curated' | 'brand' | 'scento'; source: 'curated' | 'scento' | 'mine'; scentoUrl: string | null; officialUrl: string | null;
  original: Card | null; clones: Card[]; similar: (Card & { score: number; shared: string[] })[];
  buy: { name: string; url: string }[];
}
export interface Page { items: Card[]; page: number; total: number; hasMore: boolean }
export interface Reason { type: 'similar' | 'season'; toId?: string; toName?: string; shared?: string[]; season: Season }
export interface Suggestion { id: string; name: string; brand: string; cheaperClone: string | null }
export interface Insights {
  season: Season;
  /** What I own, the best one to wear first; missing from older servers. */
  wear?: { day: string[]; evening: string[] };
  recommendations: { cologne: Card; score: number; reason: Reason; cheaperClone: string | null }[];
  gaps: {
    seasons: { season: Season; owned: string[]; suggestion: Suggestion | null }[];
    occasions: { occasion: string; owned: string[]; suggestion: Suggestion | null }[];
  };
  profile: { accords: { name: string; weight: number }[]; notes: { name: string; weight: number }[] };
  dupes: { cologne: Card; originalId: string; originalName: string }[];
}
export interface Facets { brands: { name: string; count: number }[]; accords: { name: string; count: number }[]; notes: { name: string; count: number }[]; total: number }
export interface IdentifyResult { text: string; words: string[]; confident: boolean; /** A name read in the photo, to start the add form with. */ proposedName?: string | null; candidates: (Card & { score: number })[] }
/** One cologne of the collection as it travels to the server; a null entry means it was removed. */
export interface CollectionItem { id: string; at: number; entry: Entry | null }
/** A cologne added by hand. `photo` is base64 or a data address; null takes it away. */
export interface OwnFields { name: string; shape: BottleShape; color: string; fake: boolean; photo?: string | null }
export type Answer = { action: 'accept'; ref: string } | { action: 'none' | 'wrong' | 'again' };
export interface News { releases: (Card & { date?: string })[]; popular: Card[]; articles: { title: string; summary: string; url: string }[] }

export class ApiError extends Error {
  constructor(public code: string) { super(code); }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(API + path, { ...init, headers: { 'content-type': 'application/json', ...init?.headers } });
  } catch {
    throw new ApiError('offline');
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(body.error ?? 'server');
  return body as T;
}

const qs = (o: Record<string, string | number | undefined>) =>
  Object.entries(o).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&');

/** Photos changed in this visit: a new address, or the browser would keep showing the old one. */
const changed = new Map<string, number>();
export const photoChanged = (id: string) => void changed.set(id, Date.now());
const picture = (id: string, form = '') => {
  const query = [form, changed.has(id) && `v=${changed.get(id)}`].filter(Boolean).join('&');
  return `${API}/api/colognes/${encodeURIComponent(id)}/image${query && `?${query}`}`;
};
/** Small square picture of a cologne; 404 when there is none. */
export const pictureUrl = (id: string) => picture(id);
/** Cut right to the bottle, to stand on a line; 404 when the photo keeps its background. */
export const standingUrl = (id: string) => picture(id, 'stand');
/** Cut right to the bottle when it can be, otherwise the square picture: for big tiles, so bottles come out about the same height. */
export const trimmedUrl = (id: string) => picture(id, 'trim');

export const api = {
  list: (f: Record<string, string | number | undefined>) => call<Page>(`/api/colognes?${qs(f)}`),
  get: (id: string) => call<Cologne>(`/api/colognes/${encodeURIComponent(id)}`),
  search: (q: string) => call<{ items: Card[] }>(`/api/search?${qs({ q })}`),
  searchRemote: (q: string) => call<{ items: { name: string; house: string; family: string | null }[] }>(`/api/search/remote?${qs({ q })}`),
  importRemote: (name: string, house: string) => call<{ id: string }>('/api/colognes/import', { method: 'POST', body: JSON.stringify({ name, house }) }),
  event: (id: string, type: 'view' | 'save') =>
    call(`/api/colognes/${encodeURIComponent(id)}/events`, { method: 'POST', body: JSON.stringify({ type }) }).catch(() => undefined),
  facets: () => call<Facets>('/api/facets'),
  insights: (owned: string[], saved: string[], season?: Season) =>
    call<Insights>('/api/insights', { method: 'POST', body: JSON.stringify({ owned, saved, season }) }),
  collection: (items: CollectionItem[]) => call<{ items: CollectionItem[]; /** Missing from older servers. */ cards?: Record<string, LiveCard> }>('/api/collection', { method: 'POST', body: JSON.stringify({ items }) }),
  // Screens call these three through the store (add, change, answer), which keeps the phone's copy up to date.
  add: (own: OwnFields) => call<{ card: LiveCard; item: CollectionItem }>('/api/colognes', { method: 'POST', body: JSON.stringify(own) }),
  change: (id: string, patch: Partial<OwnFields>) => call<{ card: LiveCard }>(`/api/colognes/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  answer: (id: string, answer: Answer) => call<{ card: LiveCard }>(`/api/colognes/${encodeURIComponent(id)}/lookup`, { method: 'POST', body: JSON.stringify(answer) }),
  news: () => call<News>('/api/news'),
  identify: (imageBase64: string) => call<IdentifyResult>('/api/identify', { method: 'POST', body: JSON.stringify({ image: imageBase64 }) }),
};
