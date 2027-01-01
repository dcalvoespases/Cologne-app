import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View, useWindowDimensions, type ViewStyle } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { IconButton, T } from '@/components/ui';
import { INK, strip } from '@/lib/colour';
import { useTheme } from '@/lib/store';
import { FAMILIES, type Family } from '@/lib/theme';
import { fontsReady } from '@/shelf3d/fonts.js';
import { inkOn, paintFor } from './Furniture';
import { Sign } from './Drawing';
import { signOf } from './smells';

const PILE_PICTURE = require('../../assets/images/furniture/36-pile.webp');
// From the bottom of the pile up: the smell, and its box's middle and width in cm. Each box is 7.4 high, the picture 37 by 52.
const PILE: [Family, number, number][] = [['woody', 0.2, 34], ['warm', -1, 31.6], ['sweet', 1.1, 32.6], ['fruity', -0.7, 30], ['floral', 0.9, 30.8], ['fresh', -0.4, 27.6]];
const EYE = 62, DEPTH = 90 / 105.3, HIGH = 7.4;
// Each box is printed in its own letters: family, size in the 412-wide drawing, capitals, weight.
const FACE: Record<Family, [string, number, boolean, '400' | '500' | '700']> = {
  fresh: ['League Gothic', 60, true, '400'], floral: ['Oranienbaum', 47, false, '400'], fruity: ['Abril Fatface', 42, false, '400'],
  sweet: ['Bodoni Moda', 42, false, '500'], warm: ['League Gothic', 60, true, '400'], woody: ['Courier Prime', 41, false, '700'],
};
const OPENING = 420; // milliseconds the lid takes
const paint = (f: Family) => strip(signOf(FAMILIES[f].sign)?.[0] ?? '#8A7A66');
const letters = (f: Family, label: string, u: number) => {
  const [fontFamily, size, capitals, fontWeight] = FACE[f], fontSize = size * u * (label.length > 8 ? 0.8 : 1);
  return { fontFamily: `"${fontFamily}", Georgia, serif`, fontSize, lineHeight: fontSize * 1.12, fontWeight, textTransform: capitals ? 'uppercase' : 'none' } as const;
};
/** The drawing's scale: the screen's width against the 412 it is drawn for. */
function useScale() {
  const [, ready] = useState(false);
  useEffect(() => { fontsReady().then(() => ready(true)); }, []);
  return Math.min(useWindowDimensions().width, 480) / 412;
}

/** Six big printed boxes in a pile, one for each smell. The one you tap opens its lid, and you look inside it. */
export function Pile({ onPick }: { onPick: (family: Family) => void }) {
  const { t } = useTranslation();
  const { look } = useTheme();
  const reduce = useReducedMotion(), u = useScale(), cm = (x: number) => x * (412 / 37) * u;
  const [opening, setOpening] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const open = (i: number) => {
    if (opening !== null) return;
    if (reduce) return onPick(PILE[i][0]);
    setOpening(i);
    timer.current = setTimeout(() => { setOpening(null); onPick(PILE[i][0]); }, OPENING);
  };
  const box = (i: number) => {
    const [, x, w] = PILE[i];
    return { position: 'absolute', left: cm(x - w / 2 + 18.5), width: cm(w), top: cm(48.6 - i * HIGH - HIGH), height: cm(HIGH) } as const;
  };
  return (
    <View style={{ width: cm(37), height: cm(52), alignSelf: 'center', isolation: 'isolate' }}>
      <Svg aria-hidden width="100%" height="100%" viewBox="-18.5 -48.6 37 52" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
        {PILE.map(([f, x, w], i) => {
          const a = x - w / 2, b = x + w / 2, y = i * HIGH, top = y + HIGH, back = EYE - (EYE - top) * DEPTH;
          return <Path key={f} fill={paint(f)[0]} d={`M${a} ${-y}V${-top}L${a * DEPTH} ${-back}H${b * DEPTH}L${b} ${-top}V${-y}z`} />;
        })}
      </Svg>
      <View aria-hidden style={[StyleSheet.absoluteFill, { mixBlendMode: 'multiply', pointerEvents: 'none' }]}>
        <Image source={PILE_PICTURE} contentFit="fill" priority="high" style={StyleSheet.absoluteFill} />
      </View>
      {PILE.map(([f], i) => {
        const ink = paint(f)[1], name = t(`family.${f}`);
        return (
          <Pressable key={f} accessibilityRole="button" accessibilityLabel={`${name}. ${t(`family.like.${f}`)}`} onPress={() => open(i)} style={(p) => [box(i), styles.face, p.pressed && { opacity: 0.7 }]}>
            <View style={styles.words}>
              <Text numberOfLines={1} style={[letters(f, name, u), { color: ink }]}>{name}</Text>
              <T v="caption" bold numberOfLines={1} style={{ color: ink }}>{t(`family.like.${f}`)}</T>
            </View>
            <Sign word={FAMILIES[f].sign} size={cm(6.4)} style={styles.sign} />
          </Pressable>
        );
      }).reverse()}
      {opening === null ? null : <Opening at={box(opening)} color={paint(PILE[opening][0])[0]} lift={cm(HIGH)} inside={paintFor(look, true)} />}
    </View>
  );
}

/** The lid going up and back, and the dark inside it leaves. */
function Opening({ at, color, lift, inside }: { at: ViewStyle; color: string; lift: number; inside: string }) {
  const grow = { animationDuration: `${OPENING}ms`, animationFillMode: 'forwards', animationTimingFunction: 'ease-out' } as const;
  return (
    <View aria-hidden style={[at, { pointerEvents: 'none' }]}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: inside }, { ...grow, animationName: { from: { opacity: 0 }, to: { opacity: 1 } } }]} />
      <Animated.View style={[StyleSheet.absoluteFill, styles.lid, { backgroundColor: color }, { ...grow, animationName: { from: { transform: [{ translateY: 0 }, { scale: 1 }, { rotate: '0deg' }] }, to: { transform: [{ translateY: -lift * 1.15 }, { scale: 1.06 }, { rotate: '-4deg' }] } } }]} />
    </View>
  );
}

/** The box once open: its lid stands above what is inside. */
export function OpenBox({ family, onClose }: { family: Family; onClose: () => void }) {
  const { t } = useTranslation();
  const reduce = useReducedMotion(), u = useScale();
  const [ground, ink] = paint(family), name = t(`family.${family}`);
  return (
    <Animated.View style={[styles.open, { backgroundColor: ground }, reduce ? null : { animationDuration: '260ms', animationName: { from: { opacity: 0, transform: [{ translateY: 40 }, { scale: 0.92 }] }, to: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] } } }]}>
      <View aria-hidden style={styles.big}><Sign word={FAMILIES[family].sign} size={150 * u} /></View>
      <View style={{ flex: 1, gap: 4 }}>
        <Text accessibilityRole="header" style={[letters(family, name, u * 1.16), { color: ink }]}>{name}</Text>
        <T v="second" bold style={{ color: ink, maxWidth: '65%' }}>{t(`family.like.${family}`)}</T>
      </View>
      <IconButton icon="close" label={t('browse.allSmells')} color={INK} onPress={onClose} />
    </Animated.View>
  );
}

/** The wall of the shop around the pile, and the ink that reads on it. */
export function useWall() {
  const { look } = useTheme();
  return { wall: paintFor(look), ink: inkOn(look) };
}

const styles = StyleSheet.create({
  face: { overflow: 'hidden', flexDirection: 'row', alignItems: 'center', paddingLeft: 18 },
  words: { flexShrink: 1, paddingBottom: 4 },
  sign: { position: 'absolute', right: 6, top: -4 },
  lid: { borderRadius: 3, boxShadow: '0 10px 18px rgba(0,0,0,0.4)' },
  open: { flexDirection: 'row', alignItems: 'flex-start', minHeight: 132, paddingVertical: 14, paddingLeft: 20, paddingRight: 8, overflow: 'hidden', boxShadow: '0 8px 16px rgba(0,0,0,0.25)' },
  big: { position: 'absolute', right: 56, top: -8 },
});
