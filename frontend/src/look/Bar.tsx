import { Asset } from 'expo-asset';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import type { TabTriggerSlotProps } from 'expo-router/ui';
import { useState, type ComponentProps } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cubicBezier, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/lib/store';
import { BOXES, TODAY, type Place } from './barDrawings';
import { Drawing } from './Drawing';

const web = Platform.OS === 'web';
// One picture with five columns, 3 px for each px of the bar: the open boxes, their lids, their bottles.
const PICTURE = require('../../assets/images/bar.webp');
const SHEET = { width: 460, height: 172 }, COLUMN = 92;
const LEDGE = {
  winter: require('../../assets/images/ledge-winter.webp'), spring: require('../../assets/images/ledge-spring.webp'),
  summer: require('../../assets/images/ledge-summer.webp'), autumn: require('../../assets/images/ledge-autumn.webp'),
};
const FOOT = { winter: '#263F35', spring: '#8C9C7B', summer: '#C69E46', autumn: '#6C2425' };
// Asked for while the letters are still loading, so the boxes are there in the first frame.
if (web && typeof window !== 'undefined') Image.prefetch(Asset.fromModule(PICTURE).uri);

const HEIGHT = 92;
/** The five boxes need 310 px: with less (very big letters) the whole bar shrinks instead of overlapping. */
const useScale = () => Math.min(1, useWindowDimensions().width / 310);
/** How much of the screen's bottom the bar covers. */
export const useBarHeight = () => HEIGHT * useScale() + useSafeAreaInsets().bottom;

function Piece({ place, y, width, height }: { place: number; y: number; width: number; height: number }) {
  return (
    <View style={{ width, height, overflow: 'hidden' }}>
      <Image source={PICTURE} contentFit="fill" priority="high" style={[SHEET, { position: 'absolute', left: -place * COLUMN, top: -y }]} />
    </View>
  );
}

/** The painted ledge, over the whole width and under the phone's own bar. */
export function Ledge() {
  const { look } = useTheme();
  return (
    <View aria-hidden style={[styles.ledge, { height: useBarHeight() - 14, backgroundColor: FOOT[look] }]}>
      <Image source={LEDGE[look]} contentFit="fill" style={{ width: '100%', height: 128 }} />
    </View>
  );
}

/** One place of the app: a little box. The chosen one is open and its bottle is up. */
export function BoxTab({ place, label, isFocused, onPress, href: _, ...props }: Omit<TabTriggerSlotProps, 'ref'> & Pick<ComponentProps<typeof Pressable>, 'ref'> & { place: Place; label: string }) {
  const { season } = useTheme();
  const reduce = useReducedMotion(), scale = useScale();
  const [ring, setRing] = useState(false);
  const { at, paper, ink, tilt, shapes } = BOXES[place];
  const move = (property: 'transform' | ('transform' | 'opacity')[], duration: number, curve: [number, number, number, number]) =>
    ({ transitionProperty: property, transitionDuration: reduce ? 0 : duration, transitionTimingFunction: cubicBezier(...curve) }) as const;
  return (
    <Pressable
      {...props}
      {...({ dataSet: { ring: 'own' } } as object)}
      onPress={(e) => {
        if (!isFocused && !web) Haptics.selectionAsync();
        // With the keyboard the browser's own event arrives, without the question the router asks.
        const asked = e as unknown as { isDefaultPrevented?: () => boolean; defaultPrevented: boolean };
        asked.isDefaultPrevented ??= () => asked.defaultPrevented;
        onPress?.(e);
      }}
      onFocus={(e) => setRing(!web || !!(e.target as unknown as Element).matches?.(':focus-visible'))}
      onBlur={() => setRing(false)}
      accessibilityRole="tab"
      accessibilityLabel={label}
      aria-selected={!!isFocused}
      style={{ flex: 1, height: HEIGHT * scale, alignItems: 'center' }}>
      {({ pressed }) => (
        <View aria-hidden style={[styles.box, { transform: [{ scale }] }]}>
          {/* The plain paper shows until the picture is there. */}
          <View style={[styles.paper, { backgroundColor: paper }]} />
          <View style={styles.open}><Piece place={at} y={0} width={90} height={74} /></View>
          <View style={styles.window}>
            <Animated.View style={[isFocused ? move('transform', 260, [0.2, 0.85, 0.25, 1]) : move('transform', 200, [0.4, 0, 0.6, 1]), { transform: [{ translateY: isFocused ? 0 : 33 }] }]}>
              <Piece place={at} y={122} width={48} height={50} />
            </Animated.View>
          </View>
          <Animated.View style={[styles.lid, move(['transform', 'opacity'], 200, [0.2, 0.8, 0.3, 1]), { opacity: isFocused ? 0 : 1, transform: [{ translateY: isFocused ? -14 : pressed ? -3 : 0 }] }]}>
            <Piece place={at} y={76} width={64} height={44} />
          </Animated.View>
          <Drawing box="0 0 56 27" shapes={place === 'today' ? TODAY[season] : shapes} width={56} height={27} style={[styles.drawing, tilt ? { transform: [{ rotate: tilt }] } : null] as StyleProp<ViewStyle>} />
          <Text numberOfLines={1} style={[styles.name, { color: ink }]}>{label}</Text>
          {ring ? <View style={styles.outer}><View style={styles.inner} /></View> : null}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  ledge: { position: 'absolute', left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  box: { width: 90, height: HEIGHT, transformOrigin: 'top' },
  paper: { position: 'absolute', left: 16, top: 34, width: 58, height: 43 },
  open: { position: 'absolute', left: 0, top: 16 },
  // Ends at the front edge of the box, so the bottle comes out of it.
  window: { position: 'absolute', left: 21, top: -6, width: 48, height: 34.7, overflow: 'hidden' },
  lid: { position: 'absolute', left: 13, top: -6 },
  drawing: { position: 'absolute', left: 17, top: 34 },
  name: { position: 'absolute', left: 0, right: 0, top: 60, textAlign: 'center', fontFamily: 'SofiaNarrow', fontSize: 15, lineHeight: 16, letterSpacing: 0.2 },
  outer: { position: 'absolute', left: 13, right: 13, top: 4, bottom: 10, borderWidth: 2, borderColor: '#15181A', borderRadius: 4 },
  inner: { flex: 1, borderWidth: 2, borderColor: '#FFFFFF', borderRadius: 2 },
});
