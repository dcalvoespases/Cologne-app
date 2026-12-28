import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { ClipPath, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { T, usePress } from '@/components/ui';
import { standingUrl, type Card } from '@/lib/api';
import { useTheme } from '@/lib/store';
import { FAMILIES, ease, familyOf, fonts, radius, space } from '@/lib/theme';

export type Part = 'day' | 'evening';
export const partNow = (d = new Date()): Part => (d.getHours() >= 18 || d.getHours() < 5 ? 'evening' : 'day');

const OUT = Easing.bezier(...ease);
const TOP = 18; // the top face of the plank, where the bottles stand
const SUN = '#FFFFFF';
const LAMP = '#FFD08A';

/** 0 by day, 1 in the evening: the light changes side and color, and the shadows swing over. */
function useHour(part: Part) {
  const reduce = useReducedMotion();
  const hour = useSharedValue(part === 'evening' ? 1 : 0);
  useEffect(() => { hour.set(withTiming(part === 'evening' ? 1 : 0, { duration: reduce ? 0 : 700, easing: OUT })); }, [part, hour, reduce]);
  return hour;
}

/** The painted wall. The evening is the same paint in less light. */
export function Wall({ part, children, style }: { part: Part; children: React.ReactNode; style?: ViewStyle }) {
  const { c } = useTheme();
  const hour = useHour(part);
  const dusk = useAnimatedStyle(() => ({ opacity: hour.get() * 0.34 }));
  return (
    <View style={[{ backgroundColor: c.wall }, style]}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: c.accentText }, dusk]} />
      {children}
    </View>
  );
}

/** Light through a window with four panes: it glides to the bottle that suits the hour. */
function WindowLight({ x, w, h, hour }: { x: number; w: number; h: number; hour: SharedValue<number> }) {
  const reduce = useReducedMotion();
  // It enters from the side of the window, so the first thing that moves is the answer.
  const at = useSharedValue(reduce ? x : x - w * 1.2);
  const on = useSharedValue(0);
  useEffect(() => {
    at.set(withTiming(x, { duration: reduce ? 0 : 800, easing: OUT }));
    on.set(withTiming(1, { duration: 500, easing: OUT }));
  }, [x, at, on, reduce]);
  const day = useAnimatedStyle(() => ({ opacity: on.get() * (1 - hour.get()), transform: [{ translateX: at.get() }] }));
  const night = useAnimatedStyle(() => ({ opacity: on.get() * hour.get(), transform: [{ translateX: at.get() }, { scaleX: -1 }] }));
  // Panes in a 100 x 100 box, leaning like light that comes in low from the side; the last piece lies on the plank.
  const lean = (px: number, py: number) => `${px * 0.8 + (100 - py) * 0.2} ${py}`;
  const pane = (a: number, b: number, t: number, u: number) => `M${lean(a, t)}L${lean(b, t)}L${lean(b, u)}L${lean(a, u)}Z`;
  const panes = pane(0, 47, 0, 47) + pane(53, 100, 0, 47) + pane(0, 47, 53, 100) + pane(53, 100, 53, 100);
  const light = (color: string, o: number) => (
    <Svg width={w} height={h + TOP} viewBox={`0 0 100 ${100 + (TOP / h) * 100}`} preserveAspectRatio="none">
      <Path d={panes} fill={color} fillOpacity={o} />
      <Path d={`M0 100L37.6 100L31 ${100 + (TOP / h) * 100}L-8 ${100 + (TOP / h) * 100}ZM42.4 100L80 100L75 ${100 + (TOP / h) * 100}L36 ${100 + (TOP / h) * 100}Z`} fill={color} fillOpacity={o} />
    </Svg>
  );
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
      <Animated.View style={[{ position: 'absolute', bottom: 0, left: -w / 2 }, day]}>{light(SUN, 0.62)}</Animated.View>
      <Animated.View style={[{ position: 'absolute', bottom: 0, left: -w / 2 }, night]}>{light(LAMP, 0.92)}</Animated.View>
    </View>
  );
}

/** A bottle on the plank: its picture, the shadow it throws on the wall and the color its glass leaves on the shelf. */
function Bottle({ item, w, h, hour, forward }: { item: Card; w: number; h: number; hour: SharedValue<number>; forward?: boolean }) {
  const { c } = useTheme();
  const reduce = useReducedMotion();
  const [failed, setFailed] = useState(false);
  const missing = failed || item.picture === false;
  const family = familyOf(item.accords);
  const glow = family ? FAMILIES[family].color : c.accent;
  const step = useSharedValue(forward ? 1 : 0);
  useEffect(() => { step.set(withTiming(forward ? 1 : 0, { duration: reduce ? 0 : 420, easing: OUT })); }, [forward, step, reduce]);
  const body = useAnimatedStyle(() => ({ transform: [{ translateY: step.get() * 7 }, { scale: 1 + step.get() * 0.14 }] }));
  const shade = useAnimatedStyle(() => {
    const side = 1 - 2 * hour.get(); // the shadow falls away from the light
    return { transform: [{ translateX: side * w * (0.17 + step.get() * 0.05) }, { skewX: `${-side * 7}deg` }, { scaleY: 0.94 }] };
  });
  const spill = useAnimatedStyle(() => ({ transform: [{ translateX: (1 - 2 * hour.get()) * w * 0.3 }] }));
  const base = { width: w, height: h, transformOrigin: 'bottom' } as ViewStyle;
  const picture = (shadow: boolean) => missing
    ? <GlassBottle id={item.id} color={glow} w={w} h={h} shadow={shadow ? c.ink : undefined} />
    : <Image source={{ uri: standingUrl(item.id) }} onError={() => setFailed(true)} tintColor={shadow ? c.ink : undefined} contentFit="contain" contentPosition="bottom" transition={shadow ? 0 : 200} accessible={false} accessibilityLabel="" accessibilityIgnoresInvertColors style={{ width: w, height: h }} />;
  return (
    <View style={{ width: w, height: h }}>
      <Animated.View style={[styles.bottle, base, { opacity: 0.17 }, shade]}>{picture(true)}</Animated.View>
      <Animated.View style={[styles.spill, { left: 0, width: w }, spill]}>
        <Svg width={w} height={TOP} viewBox="0 0 100 20" preserveAspectRatio="none">
          <Defs><RadialGradient id={`glow-${item.id}`} cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor={glow} stopOpacity={0.95} /><Stop offset="1" stopColor={glow} stopOpacity={0} /></RadialGradient></Defs>
          <Ellipse cx={50} cy={10} rx={50} ry={10} fill={`url(#glow-${item.id})`} />
        </Svg>
      </Animated.View>
      <Animated.View style={[styles.bottle, base, body]}>{picture(false)}</Animated.View>
    </View>
  );
}

/**
 * One shelf. The first `columns` places are filled from the left; empty ones keep the outline of a bottle when `ghosts`.
 * `lit` is the bottle the light falls on. With `labels`, names hang on the front edge like in a shop.
 */
export function Shelf({ items, columns, width, part, lit, chosen, ghosts, labels, detail, onPress, bottle = 1.45 }: {
  items: Card[]; columns: number; width: number; part: Part; lit?: string; chosen?: string; ghosts?: boolean; labels?: boolean;
  detail?: (id: string) => string | undefined; onPress?: (id: string) => void; bottle?: number;
}) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const hour = useHour(part);
  const slot = width / columns;
  const w = slot * 0.74, h = Math.round(w * bottle);
  const index = items.findIndex((i) => i.id === lit);
  const start = ghosts ? 0 : ((columns - items.length) * slot) / 2;
  const side = start + index * slot + slot / 2;
  const scene = h * 1.2;
  return (
    <View>
      <View style={{ alignItems: 'center' }}>
        <View pointerEvents="none" style={[styles.top, { height: TOP }]} />
        <View style={{ width, height: scene + TOP }}>
          {index >= 0 ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { left: -400, right: -400 }]}><WindowLight x={side + 400} w={w * 1.75} h={scene * 0.97} hour={hour} /></View> : null}
          <View style={{ flexDirection: 'row', position: 'absolute', left: start, bottom: 6 }}>
            {items.map((item) => (
              <Stand key={item.id} label={[item.name, item.brand, labels ? detail?.(item.id) : null, item.id === lit ? t(`shelf.lit.${part}`) : null].filter(Boolean).join(', ')} selected={onPress && !labels ? item.id === chosen : undefined} width={slot} link={labels} onPress={onPress && (() => onPress(item.id))}>
                <Bottle item={item} w={w} h={h} hour={hour} forward={item.id === chosen} />
              </Stand>
            ))}
            {ghosts ? Array.from({ length: items.length ? Math.min(2, columns - items.length) : columns }, (_, i) => (
              <View key={i} style={{ width: slot, alignItems: 'center', justifyContent: 'flex-end' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <Ghost n={i} w={w} h={h} color={c.ink} />
              </View>
            )) : null}
          </View>
        </View>
      </View>
      {/* The front edge of the plank and the shade under it. */}
      <View style={[styles.front, { minHeight: labels ? 56 : 20 }]}>
        {labels ? (
          <View style={{ flexDirection: 'row', width, paddingLeft: start }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
            {items.map((item) => (
              <View key={item.id} style={{ width: slot, paddingHorizontal: space.xs }}>
                <T v="small" numberOfLines={2} style={{ fontFamily: fonts.bold, textAlign: 'center', lineHeight: 17 }}>{item.name}</T>
                {detail?.(item.id) ? <T v="small" numberOfLines={1} style={{ textAlign: 'center', lineHeight: 17 }}>{detail(item.id)}</T> : null}
              </View>
            ))}
          </View>
        ) : null}
      </View>
      <View style={{ height: 10, backgroundColor: c.ink, opacity: 0.1 }} />
    </View>
  );
}

function Stand({ children, label, width, onPress, selected, link }: { children: React.ReactNode; label: string; width: number; onPress?: () => void; selected?: boolean; link?: boolean }) {
  const { c } = useTheme();
  const press = usePress(0.97);
  // Only for the keyboard: a tapped bottle already steps forward.
  const [ring, setRing] = useState(false);
  return (
    <Pressable
      accessibilityRole={link ? 'link' : 'button'}
      accessibilityLabel={label}
      accessibilityState={selected === undefined ? undefined : { selected }}
      aria-pressed={selected}
      onPress={onPress}
      onFocus={(e) => setRing(Platform.OS === 'web' && (e.target as unknown as Element).matches(':focus-visible'))}
      onBlur={() => setRing(false)}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={[{ width, alignItems: 'center', borderRadius: radius.s },
        ring && { outlineColor: c.ink, outlineWidth: 2, outlineOffset: 2, outlineStyle: 'solid' } as ViewStyle]}>
      <Animated.View style={press.style}>{children}</Animated.View>
    </Pressable>
  );
}

// Glass, neck and cap of four bottles, standing on y = 136 in a box of 100 x 140; `fill` is where the liquid starts.
const SHAPES = [
  { glass: 'M26 42H74Q80 42 80 48V130Q80 136 74 136H26Q20 136 20 130V48Q20 42 26 42Z', neck: [41, 31, 18, 11], cap: [34, 8, 32, 24], fill: 56 },
  { glass: 'M50 54C76 54 91 72 91 95C91 118 77 136 62 136H38C23 136 9 118 9 95C9 72 24 54 50 54Z', neck: [42, 43, 16, 13], cap: [36, 20, 28, 24], fill: 72 },
  { glass: 'M14 64H86Q92 64 92 70V130Q92 136 86 136H14Q8 136 8 130V70Q8 64 14 64Z', neck: [39, 54, 22, 10], cap: [31, 32, 38, 23], fill: 77 },
  { glass: 'M36 28H64Q72 28 72 38V130Q72 136 66 136H34Q28 136 28 130V38Q28 28 36 28Z', neck: [42, 19, 16, 9], cap: [37, 0, 26, 20], fill: 44 },
] as const;

/** For colognes without a picture that can stand: a glass bottle with the liquid in the color of its smell. It always gets the same shape. */
function GlassBottle({ id, color, w, h, shadow }: { id: string; color: string; w: number; h: number; shadow?: string }) {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const { glass, neck, cap, fill } = SHAPES[hash % SHAPES.length];
  const box = ([x, y, width, height]: readonly number[]) => ({ x, y, width, height });
  if (shadow) return <Svg width={w} height={h} viewBox="0 0 100 136" preserveAspectRatio="xMidYMax meet"><Path d={glass} fill={shadow} /><Rect {...box(neck)} fill={shadow} /><Rect {...box(cap)} fill={shadow} /></Svg>;
  return (
    <Svg width={w} height={h} viewBox="0 0 100 136" preserveAspectRatio="xMidYMax meet">
      <Defs>
        <ClipPath id={`glass-${id}`}><Path d={glass} /></ClipPath>
        <LinearGradient id={`round-${id}`} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#000" stopOpacity={0.3} /><Stop offset="0.16" stopColor="#fff" stopOpacity={0.35} /><Stop offset="0.34" stopColor="#fff" stopOpacity={0} /><Stop offset="0.8" stopColor="#000" stopOpacity={0.04} /><Stop offset="1" stopColor="#000" stopOpacity={0.32} />
        </LinearGradient>
        <LinearGradient id={`cap-${id}`} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#15181B" /><Stop offset="0.22" stopColor="#5A636B" /><Stop offset="0.42" stopColor="#23282D" /><Stop offset="1" stopColor="#0D0F11" />
        </LinearGradient>
      </Defs>
      <Rect {...box(neck)} fill="#C9CED2" />
      <Rect {...box(neck)} fill={`url(#round-${id})`} />
      <Rect {...box(cap)} rx={2.5} fill={`url(#cap-${id})`} />
      <Path d={glass} fill="#FFFFFF" fillOpacity={0.62} />
      <G clipPath={`url(#glass-${id})`}>
        <Rect x={0} y={fill} width={100} height={128 - fill} fill={color} />
        <Rect x={0} y={fill} width={100} height={3} fill="#FFFFFF" fillOpacity={0.45} />
        <Rect x={0} y={0} width={100} height={136} fill={`url(#round-${id})`} />
        <Rect x={0} y={128} width={100} height={8} fill="#FFFFFF" fillOpacity={0.5} />
      </G>
      <Path d={glass} fill="none" stroke="#000" strokeOpacity={0.22} strokeWidth={1} />
    </Svg>
  );
}

/** A place waiting for a bottle: only its outline. */
function Ghost({ n, w, h, color }: { n: number; w: number; h: number; color: string }) {
  const { glass, neck, cap } = SHAPES[n % SHAPES.length];
  const rect = ([x, y, a, b]: readonly number[]) => `M${x} ${y}h${a}v${b}h-${a}z`;
  return <Svg width={w} height={h} viewBox="-2 -4 104 141" preserveAspectRatio="xMidYMax meet"><Path d={glass + rect(neck) + rect(cap)} fill="#FFFFFF" fillOpacity={0.3} stroke={color} strokeOpacity={0.55} strokeWidth={2} strokeDasharray="5 5" strokeLinejoin="round" /></Svg>;
}

const styles = StyleSheet.create({
  bottle: { position: 'absolute', left: 0, bottom: 0 },
  spill: { position: 'absolute', bottom: -5, height: TOP },
  top: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(255,255,255,0.42)' },
  front: { backgroundColor: 'rgba(255,255,255,0.7)', alignItems: 'center', paddingVertical: space.s, justifyContent: 'center' },
});
