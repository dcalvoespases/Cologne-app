import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeIn, cubicBezier, useReducedMotion } from 'react-native-reanimated';
import { cologneHref, linkProps, usePress } from '@/components/ui';
import type { Card } from '@/lib/api';
import { groundTone, strip } from '@/lib/colour';
import { SEASON_TONES, ease, type Season } from '@/lib/theme';
import type { Part } from '@/lib/wear';
import { Bottle } from './Bottle';
import { Tree } from './Drawing';
import { findPortrait, onPortraits, portraitKey } from './portraits';
import { Hill, Moon, Sun } from './scenery';
import { tintOf } from './smells';

type Item = Pick<Card, 'id' | 'name' | 'brand' | 'accords' | 'picture' | 'own' | 'tint'>;

/** `k` of the way from one colour to the other. */
const mix = (from: string, to: string, k: number) =>
  `#${[1, 3, 5].map((i) => Math.round(parseInt(from.slice(i, i + 2), 16) * (1 - k) + parseInt(to.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`;

/**
 * Behind one big bottle outside: its ground, the text that reads on it, and a softer text for what is not chosen (3:1 or more, for big letters).
 * By day always light, whatever the bottle; the night takes half of its strength away.
 */
export function sceneTones(tint: string | null, season: Season, part: Part): { ground: string; ink: string; soft: string } {
  const own = tint ?? SEASON_TONES[season];
  const [ground, ink] = strip(part === 'day' ? groundTone(own, 0.76) : mix(groundTone(own, 0.3), '#2C2D30', 0.5));
  return { ground, ink, soft: mix(ground, ink, 0.66) };
}

/** Whether the shelf has drawn it standing on its box; undefined until that is known, a moment. */
function useOnBox(item: Item, box: boolean) {
  const key = portraitKey(item, 'box');
  const [found, setFound] = useState({ key: '', yes: false });
  useEffect(() => {
    if (!box) return;
    let live = true;
    const look = () => { findPortrait(item, 'box').catch(() => null).then((url) => { if (live) setFound({ key, yes: !!url }); }); };
    look();
    const stop = onPortraits(look);
    return () => { live = false; stop(); };
    // `key` changes with everything the drawing depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, box]);
  return box ? (found.key === key ? found.yes : undefined) : false;
}

/** The one huge bottle: on its box, which the bottom edge cuts (`box`: it is the owner's), else standing `floor` px above that edge. */
export function Stand({ item, height, box = false, floor = 0, blend, style }: { item: Item; height: number; box?: boolean; floor?: number; blend?: boolean; style?: StyleProp<ViewStyle> }) {
  const onBox = useOnBox(item, box);
  return (
    <View style={[{ width: height, height, alignItems: 'center', justifyContent: 'flex-end' }, style]}>
      {onBox === undefined ? null : onBox ? <Bottle item={item} on="box" height={height} /> : <Bottle item={item} height={Math.round(Math.min(height - floor, height * 0.8))} blend={blend} style={{ marginBottom: floor }} />}
    </View>
  );
}

/**
 * The day outside: sun or moon, this season's tree and hill, and the bottle in front. Changing `part` lets the sun go down behind the hill
 * and the moon come up. The bottle opens its page. Without an `item` the ground is the season's and `children` stand there instead.
 */
export function Scene({ item, season, part, width, height, children }: { item?: Item; season: Season; part: Part; width: number; height: number; children?: ReactNode }) {
  const reduce = useReducedMotion(), night = part === 'evening', press = usePress();
  const [first] = useState(item?.id);
  const move = (property: 'transform' | 'opacity' | 'backgroundColor') =>
    ({ transitionProperty: property, transitionDuration: reduce ? 0 : 360, transitionTimingFunction: cubicBezier(...ease) }) as const;
  const { ground } = sceneTones(item ? tintOf(item) : null, season, part);
  // Low scenes (short screens, a phone on its side) get a smaller sky, so the words stay clear.
  const k = Math.min(1, Math.max(0.7, height / 516)), size = 236 * k;
  const sky: ViewStyle = { position: 'absolute', right: -34 * k, top: 88 * k };
  const stand = Math.round(Math.min(height * 0.764, height - 104, 460));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { overflow: 'hidden', backgroundColor: ground }, move('backgroundColor')]}>
      <Animated.View aria-hidden style={[sky, move('transform'), { transform: [{ translateY: night ? height : 0 }] }]}><Sun size={size} /></Animated.View>
      <Animated.View aria-hidden style={[sky, move('transform'), { transform: [{ translateY: night ? 0 : height }] }]}><Moon size={size} /></Animated.View>
      <Hill season={season} />
      <Animated.View aria-hidden style={[StyleSheet.absoluteFill, move('opacity'), { opacity: night ? 1 : 0 }]}><Hill season={season} part="evening" /></Animated.View>
      <Tree season={season} bare width={190 * k} height={256 * k} style={styles.tree} />
      <View style={[styles.stand, { right: 12 - stand * 0.114 + Math.max(0, width - 480) * 0.3 }]}>
        {item ? (
          <Animated.View key={item.id} entering={reduce || item.id === first ? undefined : FadeIn.duration(360)}>
            <Pressable {...linkProps(cologneHref(item.id))} accessibilityLabel={item.name} onPressIn={press.onPressIn} onPressOut={press.onPressOut}>
              <Animated.View style={press.style}><Stand item={item} height={stand} box floor={36} blend={!night} /></Animated.View>
            </Pressable>
          </Animated.View>
        ) : children}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  tree: { position: 'absolute', left: -22, bottom: 52 },
  stand: { position: 'absolute', bottom: 0 },
});
