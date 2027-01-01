import { router, useIsFocused } from 'expo-router';
import { useEffect, useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { SlideInDown, SlideOutDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { INK, WHITE, strip } from '@/lib/colour';
import { useTheme, type Entry } from '@/lib/store';
import { SEASON_TONES } from '@/lib/theme';
import { LookButton, dropPortraits, findPortrait, keepPortrait, smellName, useBarSpace, useMargin } from '@/look';
import type { PortraitOn } from '@/look/portraits';
import type { Mode } from '@/shelf3d';
import { findBottles, shelfBottle } from '@/shelf3d/data';
import { BottleWall, type ShelfViewProps } from './BottleWall';
import { Icon, type IconName } from './icons';
import { shelfKeeper, type ShelfState } from './shelfKeeper';
import { Field, IconButton, T, useLater, usePress } from './ui';

const MODE = 'cologne-app/shelf';
const modeKept = (): Mode => { try { return localStorage.getItem(MODE) === 'row' ? 'row' : 'shelf'; } catch { return 'shelf'; } };
const heightOf = (set: (h: number) => void) => (e: LayoutChangeEvent) => set(Math.round(e.nativeEvent.layout.height));
const element = (v: ComponentRef<typeof View> | null) => v as unknown as HTMLElement | null;

/** The next picture to draw for the other screens; those of bottles that went away are forgotten first. */
async function missing(entries: Entry[]): Promise<[string, PortraitOn] | undefined> {
  if (typeof caches === 'undefined') return;
  await dropPortraits(entries.map((e) => e.id));
  for (const e of entries) for (const on of ['box', 'none', 'pair'] as const) if (!(await findPortrait(e.snapshot, on))) return [e.id, on];
}

/** The owner's bottles in 3D: their boxes on the shelf, or the bottles in a row. A tap takes one out, with its facts under it. */
export function ShelfView({ entries, shown, top, openId, onOpen, panel, onTone }: ShelfViewProps) {
  const { t } = useTranslation();
  const { look } = useTheme();
  const reduced = useReducedMotion(), bar = useBarSpace(), margin = useMargin(), safe = useSafeAreaInsets(), focused = useIsFocused(), late = useLater(400);
  const [state, setState] = useState<ShelfState>('wait');
  const [mode, setMode] = useState(modeKept);
  const [search, setSearch] = useState<string | null>(null);
  const [dock, setDock] = useState(48), [finder, setFinder] = useState(0);
  const [keeper] = useState(() => shelfKeeper(setState));
  const place = useRef<ComponentRef<typeof View>>(null), facts = useRef<ComponentRef<typeof View>>(null);
  const empty = !entries.length, text = search?.trim() ?? '', found = text && !empty ? findBottles(entries, text, smellName) : null;
  const failed = state === 'failed', ground = SEASON_TONES[look], ink = strip(ground)[1];

  useEffect(() => keeper.start(element(place.current)!), [keeper]);
  // After every drawing: the keeper finds out by itself what is new.
  useEffect(() => {
    keeper.want({
      bottles: entries.map((e) => shelfBottle(e, smellName, t('panel.fake'))), season: look, mode, reduced, found, openId, onTone, onOpen, label: t('shelf.list'),
      insets: { top: search === null ? top : Math.max(top, finder), bottom: bar + dock + 20 },
      missing: () => missing(entries),
      keep: async (id, on, picture) => { const e = entries.find((x) => x.id === id); if (e) await keepPortrait(e.snapshot, on, picture); },
    });
  });
  const looked = focused && shown;
  useEffect(() => { keeper.look(looked); }, [keeper, looked]);
  useEffect(() => { if (failed) onTone('light'); }, [failed, onTone]);

  // The facts: how much they cover. The keyboard goes in with them, comes back after, and Escape puts the bottle back.
  useLayoutEffect(() => { if (openId) keeper.covers(element(facts.current)?.offsetHeight ?? 0); }, [keeper, openId]);
  useEffect(() => {
    if (!openId || !looked) return;
    const from = document.activeElement as HTMLElement | null, key = (e: KeyboardEvent) => { if (e.key === 'Escape') onOpen(null); };
    element(facts.current)?.focus({ preventScroll: true });
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('keydown', key); from?.focus({ preventScroll: true }); };
  }, [openId, looked, onOpen]);

  const choose = (m: Mode) => { setMode(m); try { localStorage.setItem(MODE, m); } catch { /* only this time, then */ } };

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: ground, overflow: 'hidden' }, !shown && styles.away]}>
      {/* three.js draws in here; React leaves it alone. */}
      <View ref={place} style={[StyleSheet.absoluteFill, failed && styles.away]} />
      {failed ? (
        <BottleWall entries={entries} top={top}>
          <View accessibilityLiveRegion="polite" style={[styles.failed, { paddingHorizontal: margin }]}>
            <T bold style={styles.grow}>{t('shelf.no3d')}</T>
            <LookButton kind="outline" label={t('common.retry')} onPress={() => keeper.retry()} />
          </View>
        </BottleWall>
      ) : null}
      {state === 'wait' && late && !empty ? <View pointerEvents="none" style={styles.middle}><T bold accessibilityLiveRegion="polite" style={{ color: ink, textAlign: 'center' }}>{t('shelf.wait')}</T></View> : null}

      {!empty && !failed && !openId ? (
        <View pointerEvents="box-none" onLayout={heightOf(setDock)} style={[styles.dock, { bottom: bar + 10, paddingHorizontal: margin }]}>
          <Square icon="search" label={t('shelf.find')} onPress={() => setSearch('')} />
          <Switch value={mode} onChange={choose} label={t('shelf.mode')} options={[['shelf', t('shelf.shelf')], ['row', t('shelf.row')]]} />
          <Square icon="add" label={t('home.identify')} onPress={() => router.push('/identify')} />
        </View>
      ) : null}

      {search !== null && !openId && !failed ? (
        <View onLayout={heightOf(setFinder)} style={[styles.finder, { paddingTop: safe.top + 4, paddingLeft: margin }]}>
          <View style={styles.field}>
            <Field autoFocus value={search} onChangeText={setSearch} placeholder={t('shelf.findHint')} accessibilityLabel={t('shelf.find')} style={styles.grow} />
            <IconButton icon="close" label={t('common.close')} onPress={() => setSearch(null)} />
          </View>
          <View accessibilityLiveRegion="polite" style={styles.count}>
            {found ? <T bold>{found.length ? t('shelf.found', { count: found.length }) : t('shelf.none', { text })}</T> : null}
            {found && !found.length ? <T v="second">{t('shelf.noneBody')}</T> : null}
          </View>
        </View>
      ) : null}

      {openId && !failed ? (
        <Animated.View key={openId} entering={reduced ? undefined : SlideInDown.duration(260)} exiting={reduced ? undefined : SlideOutDown.duration(200)} style={styles.sheet}>
          <View ref={facts} role="region" aria-label={entries.find((e) => e.id === openId)?.snapshot.name} tabIndex={-1} onLayout={(e) => keeper.covers(Math.round(e.nativeEvent.layout.height))} style={styles.facts}>
            <ScrollView style={styles.scroll} contentContainerStyle={{ paddingBottom: bar }}>{panel}</ScrollView>
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

function Square({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const press = usePress();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} style={styles.round}>
      <Animated.View style={[styles.square, styles.round, press.style]}><Icon name={icon} color={INK} /></Animated.View>
    </Pressable>
  );
}

/** Two words on white; an ink block slides under the chosen one. */
function Switch({ value, onChange, label, options }: { value: Mode; onChange: (m: Mode) => void; label: string; options: [Mode, string][] }) {
  const [at, setAt] = useState<Partial<Record<Mode, { x: number; width: number }>>>({});
  const reduced = useReducedMotion(), on = at[value];
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[styles.switch, styles.round]}>
      {on ? <Animated.View aria-hidden style={[styles.chosen, { left: on.x + 4, width: on.width - 8, transitionProperty: ['left', 'width'], transitionDuration: reduced ? 0 : 220, transitionTimingFunction: 'ease-out' }]} /> : null}
      {options.map(([m, word]) => (
        <Pressable key={m} accessibilityRole="radio" aria-checked={m === value} onPress={() => onChange(m)} style={[styles.option, styles.round]}
          onLayout={({ nativeEvent: { layout: { x, width } } }) => setAt((a) => ({ ...a, [m]: { x, width } }))}>
          <T bold style={{ color: m === value ? WHITE : INK, lineHeight: 20 }}>{word}</T>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  away: { display: 'none' },
  grow: { flexGrow: 1, flexShrink: 1, flexBasis: 160 },
  round: { borderRadius: 14 },
  failed: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, paddingVertical: 12 },
  middle: { position: 'absolute', left: 32, right: 32, top: '45%' },
  dock: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
  square: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: WHITE },
  switch: { flexDirection: 'row', backgroundColor: WHITE },
  option: { minHeight: 48, minWidth: 68, paddingHorizontal: 15, alignItems: 'center', justifyContent: 'center' },
  chosen: { position: 'absolute', top: 4, bottom: 4, borderRadius: 10, backgroundColor: INK },
  finder: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: WHITE, paddingBottom: 8 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingRight: 4 },
  count: { minHeight: 24, paddingTop: 4, paddingRight: 16 },
  sheet: { position: 'absolute', bottom: 0, left: 0, right: 0, maxHeight: '70%', maxWidth: 640, width: '100%', marginHorizontal: 'auto' },
  facts: { flexShrink: 1, backgroundColor: WHITE, borderTopLeftRadius: 12, borderTopRightRadius: 12, overflow: 'hidden', outlineWidth: 0 },
  scroll: { flexGrow: 0, flexShrink: 1 },
});
