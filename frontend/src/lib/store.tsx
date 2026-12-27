import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Card } from './api';
import { PALETTES, seasonFor, type Season } from './theme';

export type Status = 'owned' | 'saved' | 'wishlist';

export interface Entry {
  id: string;
  status: Status;
  addedAt: string;
  snapshot: Card; // enough to show the list offline
  rating?: number;
  wornCount?: number;
  lastWorn?: string;
  compliments?: number;
  note?: string;
  bottleSize?: number;
  pricePaid?: number;
  purchaseDate?: string;
  wishPrice?: number;
}

export interface Settings {
  language: string | null; // null = follow the phone
  themeMode: 'auto' | Season;
  hemisphere: 'north' | 'south';
  spendingCap: number | null;
  expert: boolean; // show the notes, scores and gaps that enthusiasts look for
}

interface State { entries: Record<string, Entry>; settings: Settings }

const KEY = 'cologne-app/v1';
const DEFAULT: State = { entries: {}, settings: { language: 'en', themeMode: 'auto', hemisphere: 'north', spendingCap: null, expert: false } };

interface Ctx extends State {
  ready: boolean;
  setStatus: (card: Card, status: Status | null) => void;
  update: (id: string, patch: Partial<Entry>) => void;
  setSettings: (patch: Partial<Settings>) => void;
  ids: (status: Status) => string[];
}

const StoreContext = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(DEFAULT);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (!raw) return;
        const saved = JSON.parse(raw) as Partial<State>;
        setState({ entries: saved.entries ?? {}, settings: { ...DEFAULT.settings, ...saved.settings } });
      })
      .catch(() => undefined) // a broken save starts fresh instead of crashing
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (ready) AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => undefined);
  }, [state, ready]);

  const setStatus = useCallback((card: Card, status: Status | null) => {
    setState((s) => {
      const entries = { ...s.entries };
      if (!status) delete entries[card.id];
      else entries[card.id] = { ...entries[card.id], id: card.id, status, snapshot: card, addedAt: entries[card.id]?.addedAt ?? new Date().toISOString() };
      return { ...s, entries };
    });
  }, []);

  const update = useCallback((id: string, patch: Partial<Entry>) => {
    setState((s) => (s.entries[id] ? { ...s, entries: { ...s.entries, [id]: { ...s.entries[id], ...patch } } } : s));
  }, []);

  const setSettings = useCallback((patch: Partial<Settings>) => setState((s) => ({ ...s, settings: { ...s.settings, ...patch } })), []);

  const value = useMemo<Ctx>(() => ({
    ...state, ready, setStatus, update, setSettings,
    ids: (status) => Object.values(state.entries).filter((e) => e.status === status).map((e) => e.id),
  }), [state, ready, setStatus, update, setSettings]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): Ctx {
  const c = useContext(StoreContext);
  if (!c) throw new Error('useStore outside StoreProvider');
  return c;
}

/** The season right now, and the palette the app wears (the season's, or the one picked in Settings). */
export function useTheme() {
  const { settings } = useStore();
  const season = seasonFor(new Date(), settings.hemisphere);
  const look = settings.themeMode === 'auto' ? season : settings.themeMode;
  return { season, look, c: PALETTES[look] };
}
