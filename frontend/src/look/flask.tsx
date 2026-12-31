import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { T } from '@/components/ui';
import { INK } from '@/lib/colour';
import { ease } from '@/lib/theme';
import { SHAPES, type BottleShape } from './drawings';
import { Sign } from './Drawing';
import { useNarrow } from './press';
import { signOf } from './smells';
import { percent } from './words';

/**
 * A drawn bottle in one of the five shapes, its base on the bottom edge and as wide as 40/62 of its height.
 * Filled up to `level` (0 to 1) with `fill`, or full of the picture of a smell (`word`). `line`: white on an ink block.
 */
export function FlaskArt({ shape, height, fill = '#EEF0F1', level = 1, word, line = INK, style }: {
  shape: BottleShape; height: number; fill?: string; level?: number; word?: string | null; line?: string; style?: StyleProp<ViewStyle>;
}) {
  const reduce = useReducedMotion();
  const [w, h, r, cw, ch] = SHAPES[shape], k = height / 62, sign = word ? signOf(word) : null;
  const stroke = sign ? 1.4 : 2, x = (40 - w) / 2, y = 60 - h, size = w * 1.24;
  const down = (h - 3) * (1 - level) * k;
  const drop = useSharedValue(down);
  useEffect(() => { drop.set(reduce ? down : withTiming(down, { duration: 300, easing: Easing.bezier(...ease) })); }, [down, reduce, drop]);
  const liquid = useAnimatedStyle(() => ({ transform: [{ translateY: drop.get() }] }));
  return (
    <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={[{ width: 40 * k, height }, style]}>
      <View style={{ position: 'absolute', left: 17 * k, top: (y - 4) * k, width: 6 * k, height: 4 * k, backgroundColor: line }} />
      <View style={{ position: 'absolute', left: (20 - cw / 2) * k, top: (y - ch - 3) * k, width: cw * k, height: ch * k, borderRadius: 1.5 * k, backgroundColor: line }} />
      <View style={{ position: 'absolute', left: (x - stroke / 2) * k, top: (y - stroke / 2) * k, width: (w + stroke) * k, height: (h + stroke) * k, borderRadius: (r + stroke / 2) * k, borderWidth: stroke * k, borderColor: line, backgroundColor: sign ? sign[0] : '#EEF0F1', overflow: 'hidden' }}>
        {sign && word
          ? <Sign word={word} size={size * k} style={{ position: 'absolute', left: (22 - w * 0.62 - x - stroke / 2) * k, top: (65 - size - y - stroke / 2) * k }} />
          : <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: (3 - stroke / 2) * k, height: h * k, backgroundColor: fill }, liquid]} />}
      </View>
    </View>
  );
}

/** A cologne without a picture: a drawn bottle full of its first smell, or of its own colour while no smell is known. */
export function SmellFlask({ shape, word, tint, height, style }: { shape: BottleShape; word?: string | null; tint?: string; height: number; style?: StyleProp<ViewStyle> }) {
  return <FlaskArt shape={shape} word={word} fill={tint} height={height} style={style} />;
}

/** How much is left: the flask, "80%" and "of 100 ml". Nothing while the owner hasn't said it (`left` missing). */
export function Flask({ left, ml, tint, shape }: { left?: number | null; ml?: number | null; tint: string; shape: BottleShape }) {
  const { t } = useTranslation();
  const narrow = useNarrow();
  if (left == null) return null;
  const full = left >= 0.95, amount = percent(Math.round(left * 10) / 10);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={[full ? t('panel.full') : t('panel.leftSay', { left: amount }), ml && t('panel.ml', { ml })].filter(Boolean).join(', ')} style={styles.flask}>
      <FlaskArt shape={shape} fill={tint} level={left} height={narrow ? 50 : 62} />
      <View style={{ minWidth: 58, flexShrink: 1 }}>
        <T v="section">{full ? t('panel.full') : amount}</T>
        <T v="caption">{full ? ml && t('panel.ml', { ml }) : ml ? t('panel.of', { ml }) : t('panel.left')}</T>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ flask: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 } });
