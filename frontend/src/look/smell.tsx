import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Icon } from '@/components/icons';
import { T } from '@/components/ui';
import { INK, WHITE, strip } from '@/lib/colour';
import { ease, type type } from '@/lib/theme';
import { Blotters, Drawing, Sign } from './Drawing';
import { Press, WORDS_FIT, useMargin, useNarrow } from './press';
import { knownSmells, signOf } from './smells';
import { smellName } from './words';

// In letters, not px, so big text keeps its lines short of the picture and pushes the block taller.
const web = Platform.OS === 'web';
const LABEL = { maxWidth: web ? '8.2em' : 124 } as TextStyle;
const DETAIL = { maxWidth: web ? '8.4em' : 126, marginTop: 2, marginBottom: web ? 'calc(4em - 46px)' : 14 } as TextStyle;

/**
 * One smell as a thing: its colour, its name and a picture that runs off the corner. With `onPress` it is a button; `on` is chosen
 * (ink, a check). `label` and `detail` say something else than the smell's name, for the six families. `grow`: its share of a row.
 */
export function SmellBlock({ word, label = smellName(word), detail, v = 'label', height = 96, sign = { size: 72 }, first, grow = 1, on, onPress, a11yLabel, style }: {
  word: string; label?: string; detail?: string; v?: keyof typeof type; height?: number; sign?: { size: number; right?: number; bottom?: number };
  first?: boolean; grow?: number; on?: boolean; onPress?: () => void; a11yLabel?: string; style?: StyleProp<ViewStyle>;
}) {
  const margin = useMargin(), narrow = useNarrow();
  const [ground, text] = on ? [INK, WHITE] : strip(signOf(word)?.[0] ?? '#8A7A66');
  const { right = -4, bottom = -8 } = sign, size = detail && narrow ? sign.size * 0.85 : sign.size;
  const box = [{ flexGrow: grow, flexShrink: 1, flexBasis: 0, minHeight: height, backgroundColor: ground, overflow: 'hidden' } as ViewStyle, WORDS_FIT, style];
  const inside = (
    <>
      <Sign word={word} size={size} style={{ position: 'absolute', right, bottom }} />
      {/* Its lines are above the picture; a third line makes the block grow instead of covering it. */}
      <View style={{ paddingTop: v === 'label' ? 10 : 14, paddingLeft: first ? margin : 12, paddingRight: 8, paddingBottom: detail ? 0 : Math.min(50, height * 0.5) }}>
        <T v={v} style={[{ color: text }, v === 'label' && LABEL]}>{label}</T>
        {detail ? <T v="second" style={[{ color: text }, DETAIL]}>{detail}</T> : null}
      </View>
      {on ? <View style={styles.check}><Icon name="check" color={text} size={20} /></View> : null}
    </>
  );
  if (!onPress) return <View accessible accessibilityLabel={a11yLabel ?? label} style={box}>{inside}</View>;
  return <Press onPress={onPress} accessibilityLabel={a11yLabel ?? [label, detail].filter(Boolean).join(', ')} aria-pressed={on} style={box}>{inside}</Press>;
}

/** Uncovers its child from the left: 420 ms, `at` 40 ms after the one before. */
function Laid({ at, grow, children }: { at: number; grow: number; children: ReactNode }) {
  const reduce = useReducedMotion();
  const hidden = useSharedValue(reduce ? 0 : 100);
  useEffect(() => { hidden.set(withDelay(at * 40, withTiming(0, { duration: reduce ? 0 : 420, easing: Easing.bezier(...ease) }))); }, [at, reduce, hidden]);
  const cover = useAnimatedStyle(() => ({ transform: [{ translateX: `${-hidden.get()}%` }] }));
  const still = useAnimatedStyle(() => ({ transform: [{ translateX: `${hidden.get()}%` }] }));
  return (
    <View style={[styles.cell, { flexGrow: grow }, WORDS_FIT]}>
      <Animated.View style={[styles.fill, cover]}><Animated.View style={[styles.fill, still]}>{children}</Animated.View></Animated.View>
    </View>
  );
}

/**
 * What it smells of: up to three blocks from edge to edge. Words we have no picture for are left out. With none left, one block in the
 * bottle's colour (`tint`) says it is being looked for (`looking`: 'both' brand and smell, or only the 'smell') or isn't known.
 * Smells that arrive while it is on screen are laid on from the left; `lay` does it from the start.
 */
export function SmellBlocks({ words, tint = '#8A7A66', looking, lay }: { words: string[]; tint?: string; looking?: 'both' | 'smell' | false; lay?: boolean }) {
  const { t } = useTranslation();
  const margin = useMargin(), narrow = useNarrow();
  const known = knownSmells(words), n = known.length;
  const [waited, setWaited] = useState(false);
  if (!n && !waited) setWaited(true);
  if (!n) {
    const [ground, text] = strip(tint);
    return (
      <View accessibilityLiveRegion="polite" style={[styles.waiting, { backgroundColor: ground, paddingLeft: margin }]}>
        <Blotters style={styles.blotters} />
        <T bold style={{ color: text, maxWidth: '62%' }}>{t(looking === 'both' ? 'panel.looking' : looking ? 'panel.lookingSmell' : 'panel.unknown')}</T>
      </View>
    );
  }
  const sign = n === 1 ? { size: 128, right: 16, bottom: -28 } : n === 2 ? { size: 88, bottom: -10 } : { size: narrow ? 62 : 72 };
  const grow = (i: number) => (i || n === 1 ? 1 : 1.18);
  return (
    <View accessibilityLiveRegion="polite" style={styles.row}>
      {known.map((w, i) => {
        const block = <SmellBlock key={w} word={w} v={n === 1 ? 'section' : 'label'} sign={sign} first={!i} grow={grow(i)} />;
        return lay || waited ? <Laid key={w} at={i} grow={grow(i)}>{block}</Laid> : block;
      })}
    </View>
  );
}

/** The same smells small and without words: 40 high under a bottle, or `vertical`, 36 wide at the edge of a row. */
export function SmellStrip({ words, vertical, style }: { words: string[]; vertical?: boolean; style?: StyleProp<ViewStyle> }) {
  const known = knownSmells(words);
  if (!known.length) return null;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={known.map(smellName).join(', ')} style={[vertical ? styles.vertical : styles.strip, style]}>
      {known.map((w) => {
        const [ground, ...shapes] = signOf(w)!;
        return <View key={w} style={{ flex: 1, backgroundColor: ground }}><Drawing box="-4 -4 72 72" shapes={shapes} width="100%" height="100%" style={StyleSheet.absoluteFill} /></View>;
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { flexBasis: 0, flexShrink: 1, overflow: 'hidden' },
  fill: { flexGrow: 1, overflow: 'hidden', flexDirection: 'row' },
  check: { position: 'absolute', left: 10, bottom: 10 },
  waiting: { minHeight: 96, paddingTop: 10, paddingBottom: 14, overflow: 'hidden' },
  blotters: { position: 'absolute', right: 10, bottom: -22 },
  strip: { height: 40, flexDirection: 'row', overflow: 'hidden' },
  vertical: { width: 36, overflow: 'hidden' },
});
