import type { StyleProp, ViewStyle } from 'react-native';
import { View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import Svg, { G, Path } from 'react-native-svg';
import type { Season } from '@/lib/theme';
import { BLOTTERS, SKY, TREES, type Shape } from './drawings';
import { signOf } from './smells';

const hidden = { 'aria-hidden': true, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants', pointerEvents: 'none' } as const;

/** What doesn't suit is grey: '#E2E5E7' for shapes, '#CDD2D5' for lines. */
const grey = (paint: string) => (paint[0] === '#' ? '#E2E5E7' : paint.replace(/#\w+$/, '#CDD2D5'));

function Mark({ shape: [paint, d], on = true, cap = 'round' }: { shape: Shape; on?: boolean; cap?: 'round' | 'butt' }) {
  const [, kind, wide, ink] = /^([sd])([\d.]+)(#\w+)$/.exec(on ? paint : grey(paint)) ?? [];
  return kind
    ? <Path d={d} fill="none" stroke={ink} strokeWidth={Number(wide)} strokeLinecap={cap} strokeLinejoin="round" strokeDasharray={kind === 'd' ? '4 3.5' : undefined} />
    : <Path d={d} fill={on ? paint : grey(paint)} />;
}

/** Any of the pictures in drawings.ts, always hidden from screen readers. `box` is its field ("0 0 40 54"); not `on` is grey. */
export function Drawing({ box, shapes, width, height, on = true, cap, style }: {
  box: string; shapes: readonly Shape[]; width: number | '100%'; height: number | '100%'; on?: boolean; cap?: 'butt'; style?: StyleProp<ViewStyle>;
}) {
  return (
    <View {...hidden} style={style}>
      <Svg width={width} height={height} viewBox={box}>{shapes.map((s, i) => <Mark key={i} shape={s} on={on} cap={cap} />)}</Svg>
    </View>
  );
}

const PAD = 8; // some drawings run a little over their field
/** The picture of a smell, on nothing. Null for a word we don't know. The sea runs on to the left, so place it at the right. */
export function Sign({ word, size = 72, style }: { word: string; size?: number; style?: StyleProp<ViewStyle> }) {
  const sign = signOf(word);
  if (!sign) return null;
  const [, ...shapes] = sign, more = word.toLowerCase() === 'aquatic' ? [0, 64, 128, 192, 256] : [0];
  const left = more[more.length - 1], k = size / 64;
  return (
    <View {...hidden} style={[{ width: size, height: size }, style]}>
      <Svg width={(64 + left + 2 * PAD) * k} height={(64 + 2 * PAD) * k} viewBox={`${-PAD - left} ${-PAD} ${64 + left + 2 * PAD} ${64 + 2 * PAD}`}
        style={{ position: 'absolute', right: -PAD * k, top: -PAD * k }}>
        {more.map((x) => <G key={x} transform={`translate(${-x} 0)`}>{shapes.map((s, i) => <Mark key={i} shape={s} />)}</G>)}
      </Svg>
    </View>
  );
}

/** This season's tree; `bare` leaves out its little hill, for a landscape that has its own. */
export function Tree({ season, width = 34, height = 46, on, bare, style }: { season: Season; width?: number; height?: number; on?: boolean; bare?: boolean; style?: StyleProp<ViewStyle> }) {
  return <Drawing box="0 0 40 54" shapes={bare ? TREES[season].slice(1) : TREES[season]} width={width} height={height} on={on} style={style} />;
}

/** The small sun or moon. */
export function Orb({ part, width = 30, height = 46, on }: { part: 'day' | 'evening'; width?: number; height?: number; on?: boolean }) {
  return <Drawing box="0 0 34 54" shapes={SKY[part]} width={width} height={height} on={on} />;
}

/** The paper strips of a perfume shop: a smell nobody knows yet. */
export function Blotters({ size = 110, on, style }: { size?: number; on?: boolean; style?: StyleProp<ViewStyle> }) {
  // A little wider than its field: the right strip leans over the edge.
  return <Drawing box="0 0 70 64" shapes={BLOTTERS} width={size * 70 / 64} height={size} on={on} cap="butt" style={style} />;
}

/** Trees, sun and moon take colour when they have just been found out. */
export function Came({ now, children }: { now?: boolean; children: React.ReactNode }) {
  const reduce = useReducedMotion();
  return now && !reduce ? <Animated.View entering={FadeIn.duration(420).withInitialValues({ opacity: 0.4 })}>{children}</Animated.View> : children;
}
