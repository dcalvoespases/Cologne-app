import { createContext, useContext, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View, useWindowDimensions, type DimensionValue, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { linkProps } from '@/components/ui';
import { INK, WHITE } from '@/lib/colour';

const web = Platform.OS === 'web';

/** Never narrower than its longest word, so blocks in a row go to the next line instead of cutting it. */
export const WORDS_FIT: ViewStyle = web ? { minWidth: 'min-content' as DimensionValue } : {};

/** Up to 380 px of screen: smaller pictures and a 16 px margin. */
export const useNarrow = () => useWindowDimensions().width <= 380;
/** The side margin of text. */
export const useMargin = () => (useNarrow() ? 16 : 20);

/** How many px of the screen's bottom the bar covers. 0 while the bar takes its own place under the screens. The bar's owner gives the value. */
export const BarSpace = createContext(0);
export const useBarSpace = () => useContext(BarSpace);

/**
 * A full-width or touching block you can press. It doesn't shrink, because that would open gaps: an 8 % ink veil instead,
 * and a ring inside its edges for the keyboard. `href` opens a page (`external`: a website), otherwise `onPress`.
 */
export function Press({ href, external, onPress, children, style, ...p }: Omit<PressableProps, 'children' | 'style' | 'onPress'> & {
  href?: string; external?: boolean; onPress?: () => void; children: ReactNode; style?: StyleProp<ViewStyle>;
}) {
  const [ring, setRing] = useState(false);
  return (
    <Pressable {...(href ? linkProps(href, external) : { accessibilityRole: 'button' as const, onPress })} {...p}
      onFocus={(e) => setRing(!web || !!(e.target as unknown as Element).matches?.(':focus-visible'))} onBlur={() => setRing(false)}
      style={[styles.block, style]}>
      {({ pressed }) => (
        <>
          {children}
          {pressed ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.veil]} /> : null}
          {ring ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.outer]}><View style={styles.inner} /></View> : null}
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  block: { overflow: 'hidden' },
  veil: { backgroundColor: INK, opacity: 0.08 },
  outer: { borderWidth: 3, borderColor: INK, zIndex: 3 },
  inner: { flex: 1, borderWidth: 2, borderColor: WHITE },
});
