import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, useReducedMotion, type SharedValue } from 'react-native-reanimated';
import { useTheme } from '@/lib/store';
import { space, type } from '@/lib/theme';
import { T } from './ui';

/**
 * The signature moment: as you scroll through the pyramid, the notes evaporate in the
 * order they do on skin. The opening lifts away first, the heart softens, the base stays.
 */
export function Drydown({ scrollY, originY, top, heart, base }: { scrollY: SharedValue<number>; originY: number; top: string[]; heart: string[]; base: string[] }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const reduce = useReducedMotion();
  const { height: vh } = useWindowDimensions();
  const [box, setBox] = useState({ y: 0, h: 1 });

  // originY = where the parent section starts inside the scroll content.
  const progress = (y: number) => {
    'worklet';
    const y0 = originY + box.y;
    // Starts at 0 on arrival, so nothing has evaporated before you scroll.
    const start = Math.max(0, y0 - vh * 0.5);
    const end = Math.max(start + 260, y0 + box.h - vh * 0.3);
    return interpolate(y, [start, end], [0, 1], Extrapolation.CLAMP);
  };

  const tiers = [
    { id: 'top', notes: top, label: t('cologne.top'), time: t('cologne.topTime'), from: 0.2, to: 0.55, floor: 0.16, lift: -22 },
    { id: 'heart', notes: heart, label: t('cologne.heart'), time: t('cologne.heartTime'), from: 0.55, to: 0.9, floor: 0.4, lift: -12 },
    { id: 'base', notes: base, label: t('cologne.base'), time: t('cologne.baseTime'), from: 2, to: 3, floor: 1, lift: 0 },
  ].filter((x) => x.notes.length);

  const rail = useAnimatedStyle(() => ({
    transform: [{ translateY: reduce ? 0 : -(1 - progress(scrollY.value)) * box.h }],
  }));

  return (
    <View onLayout={(e) => setBox({ y: e.nativeEvent.layout.y, h: Math.max(1, e.nativeEvent.layout.height) })} style={styles.wrap}>
      <View style={[styles.rail, { backgroundColor: c.line }]}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.accent }, rail]} />
      </View>
      <View style={{ flex: 1, gap: space.xxl }}>
        {tiers.map((tier) => <Tier key={tier.id} {...tier} progress={progress} scrollY={scrollY} reduce={!!reduce} />)}
      </View>
    </View>
  );
}

function Tier({ notes, label, time, from, to, floor, lift, progress, scrollY, reduce }: {
  notes: string[]; label: string; time: string; from: number; to: number; floor: number; lift: number;
  progress: (y: number) => number; scrollY: SharedValue<number>; reduce: boolean;
}) {
  const style = useAnimatedStyle(() => {
    if (reduce) return { opacity: 1, transform: [{ translateY: 0 }] };
    const e = interpolate(progress(scrollY.value), [from, to], [0, 1], Extrapolation.CLAMP);
    return { opacity: 1 - e * (1 - floor), transform: [{ translateY: e * lift }] };
  });
  return (
    <Animated.View style={style} accessible accessibilityLabel={`${label}, ${time}: ${notes.join(', ')}`}>
      <T v="small" tone="muted">{label} · {time}</T>
      <T style={[type.heading, { fontSize: 24, lineHeight: 32, marginTop: space.xs }]}>{notes.join('\u00A0· ')}</T>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', gap: space.l, marginTop: space.s },
  rail: { width: 2, overflow: 'hidden', borderRadius: 1 },
});
