import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import { api, type Card, type CollectionItem } from './api';
import { readEntry, readSaved } from './saved';
import { PALETTES, seasonFor, type Season } from './theme';

export type Status = 'owned' | 'saved' | 'wishlist';

export interface Entry {
  id: string;
  status: Status;
  addedAt: string;
  at?: number; // last change; missing in lists saved by older versions
  snapshot: Card; // enough to show the list offline
  rating?: number;
  wornCount?: number;
  lastWorn?: string;
  wornPart?: 'day' | 'evening'; // missing in older saves: then the time of lastWorn says it
  undo?: { wornCount?: number; lastWorn?: string; wornPart?: 'day' | 'evening' }; // how it was before the last wear
  compliments?: number;
  note?: string;
  bottleSize?: number;
  pricePaid?: number;
  purchaseDate?: string;
  wishPrice?: number | null; // null: emptied on purpose, so the catalog price doesn't count
}

export interface Settings {
  language: string | null; // null = follow the phone
  themeMode: 'auto' | Season;
  hemisphere: 'north' | 'south';
  spendingCap: number | null;
  expert: boolean; // show the notes, scores and gaps that enthusiasts look for
}

interface State { entries: Record<string, Entry>; removed: Record<string, number>; settings: Settings }

const KEY = 'cologne-app/v1';
const DEFAULT: State = { entries: {}, removed: {}, settings: { language: 'en', themeMode: 'auto', hemisphere: 'north', spendingCap: null, expert: false } };

const entryAt = (e: Entry) => e.at ?? (Date.parse(e.addedAt) || 0);

/** Only the short form of the cologne travels; the page hands over its whole record. */
const short = ({ id, name, brand, year, kind, cloneOf, accords, seasons, price, size, concentration, picture }: Card): Card =>
  ({ id, name, brand, year, kind, cloneOf, accords, seasons, price, size, concentration, picture });

const toItems = (s: State): CollectionItem[] => [
  ...Object.values(s.entries).map((e) => ({ id: e.id, at: entryAt(e), entry: { ...e, snapshot: short(e.snapshot) } })),
  ...Object.entries(s.removed).map(([id, at]) => ({ id, at, entry: null })),
];

/** Take from the server only what changed later than here. */
function merge(s: State, items: CollectionItem[]): State {
  const entries = { ...s.entries }, removed = { ...s.removed };
  let changed = false;
  for (const { id, at, entry: sent } of items) {
    if (at <= (entries[id] ? entryAt(entries[id]) : removed[id] ?? -1)) continue;
    const entry = sent && readEntry(id, sent);
    if (sent && !entry) continue;
    changed = true;
    delete entries[id];
    delete removed[id];
    if (entry) entries[id] = { ...entry, at };
    else removed[id] = at;
  }
  return changed ? { ...s, entries, removed } : s;
}

interface Ctx extends Omit<State, 'removed'> {
  ready: boolean;
  now: Date; // the clock, moved on when the hour changes and on coming back to the app
  visit: number; // goes up on coming back to the app or online: time to ask again for what failed
  synced: boolean | null; // whether the server has the latest changes; null until the first try ends
  setStatus: (card: Card, status: Status | null) => void;
  update: (id: string, patch: Partial<Entry>) => void;
  restore: (entry: Entry) => void;
  setSettings: (patch: Partial<Settings>) => void;
  ids: (status: Status) => string[];
}

const StoreContext = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(DEFAULT);
  const [ready, setReady] = useState(false);
  const [synced, setSynced] = useState<boolean | null>(null);
  const [edits, setEdits] = useState(0);
  const latest = useRef(state);
  const [now, setNow] = useState(() => new Date());
  const [visit, setVisit] = useState(0);

  // Seasons, wear days and evenings all change on the hour, so that is as often as the screens need to know.
  useEffect(() => {
    const tick = () => setNow((was) => { const d = new Date(); return d.getHours() === was.getHours() && d.toDateString() === was.toDateString() ? was : d; });
    const timer = setInterval(tick, 30_000);
    const back = AppState.addEventListener('change', (s) => { if (s === 'active') tick(); });
    return () => { clearInterval(timer); back.remove(); };
  }, []);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (raw) setState(readSaved(JSON.parse(raw), DEFAULT.settings));
      })
      .catch(() => undefined) // a broken save starts fresh instead of crashing
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    latest.current = state;
    if (ready) AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => undefined);
  }, [state, ready]);

  // Every device sends its whole list and gets the merged one: at start, after a change, and on coming back to the app or online.
  const sync = useCallback(() => {
    api.collection(toItems(latest.current))
      .then(({ items }) => { setState((s) => merge(s, items)); setSynced(true); })
      .catch(() => setSynced(false)); // still kept on this device; the next try sends it
  }, []);
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(sync, edits ? 800 : 0);
    return () => clearTimeout(timer);
  }, [ready, edits, sync]);
  useEffect(() => {
    if (!ready) return;
    const back = () => { sync(); setVisit((n) => n + 1); };
    const active = AppState.addEventListener('change', (s) => { if (s === 'active') back(); });
    if (Platform.OS === 'web') window.addEventListener('online', back);
    return () => {
      active.remove();
      if (Platform.OS === 'web') window.removeEventListener('online', back);
    };
  }, [ready, sync]);

  const setStatus = useCallback((card: Card, status: Status | null) => {
    setState((s) => {
      const entries = { ...s.entries }, removed = { ...s.removed };
      if (!status) {
        delete entries[card.id];
        removed[card.id] = Date.now();
      } else {
        entries[card.id] = { ...entries[card.id], id: card.id, status, snapshot: card, addedAt: entries[card.id]?.addedAt ?? new Date().toISOString(), at: Date.now() };
        delete removed[card.id];
      }
      return { ...s, entries, removed };
    });
    setEdits((n) => n + 1);
  }, []);

  const update = useCallback((id: string, patch: Partial<Entry>) => {
    setState((s) => (s.entries[id] ? { ...s, entries: { ...s.entries, [id]: { ...s.entries[id], ...patch, at: Date.now() } } } : s));
    setEdits((n) => n + 1);
  }, []);

  // Puts back a whole entry that was just removed: wears, rating and note included.
  const restore = useCallback((entry: Entry) => {
    setState((s) => {
      const removed = { ...s.removed };
      delete removed[entry.id];
      return { ...s, entries: { ...s.entries, [entry.id]: { ...entry, at: Date.now() } }, removed };
    });
    setEdits((n) => n + 1);
  }, []);

  const setSettings = useCallback((patch: Partial<Settings>) => setState((s) => ({ ...s, settings: { ...s.settings, ...patch } })), []);

  const value = useMemo<Ctx>(() => ({
    ...state, ready, now, visit, synced, setStatus, update, restore, setSettings,
    ids: (status) => Object.values(state.entries).filter((e) => e.status === status).map((e) => e.id),
  }), [state, ready, now, visit, synced, setStatus, update, restore, setSettings]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): Ctx {
  const c = useContext(StoreContext);
  if (!c) throw new Error('useStore outside StoreProvider');
  return c;
}

/** The season right now, and the palette the app wears (the season's, or the one picked in Settings). */
export function useTheme() {
  const { settings, now } = useStore();
  const season = seasonFor(now, settings.hemisphere);
  const look = settings.themeMode === 'auto' ? season : settings.themeMode;
  return { season, look, c: PALETTES[look] };
}
