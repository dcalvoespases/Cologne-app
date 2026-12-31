import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { Icon, type IconName } from '@/components/icons';
import { usePress } from '@/components/ui';
import { INK, WHITE, buttonTone } from '@/lib/colour';
import { NEUTRAL, QUIET, fonts, type } from '@/lib/theme';

interface Common { label: string; onPress: () => void; icon?: IconName; disabled?: boolean; busy?: boolean; a11yLabel?: string; style?: StyleProp<ViewStyle> }

/**
 * ink: the one main action of a screen that is about no bottle. outline: the others. quiet: only words.
 * Busy: give it the text of what it is doing ("Adding"); it stays as wide as its place.
 */
export function LookButton({ kind = 'ink', ...p }: Common & { kind?: 'ink' | 'outline' | 'quiet' }) {
  return <Base {...p} quiet={kind === 'quiet'} ground={kind === 'ink' ? INK : kind === 'outline' ? WHITE : 'transparent'} text={kind === 'ink' ? WHITE : INK} border={kind === 'outline' ? NEUTRAL.control : undefined} />;
}

/** The main action about a bottle, in the bottle's own colour (`tintOf(item)`), or in ink when that is too light to see. */
export function CologneButton({ tint, ...p }: Common & { tint: string }) {
  const [ground, text] = buttonTone(tint);
  return <Base {...p} ground={ground} text={text} />;
}

function Base({ label, onPress, icon, disabled, busy, a11yLabel, style, ground, text, border, quiet }: Common & { ground: string; text: string; border?: string; quiet?: boolean }) {
  const press = usePress();
  const ink = disabled ? NEUTRAL.muted : text;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={a11yLabel ?? label} aria-disabled={!!disabled} aria-busy={!!busy} disabled={disabled || busy}
      onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} style={[styles.round, style]}>
      <Animated.View style={[styles.button, styles.round, quiet && styles.quiet, { backgroundColor: disabled && !quiet ? QUIET : ground }, border && !disabled ? { borderWidth: 1, borderColor: border } : null, press.style]}>
        {icon ? <Icon name={icon} color={ink} /> : null}
        <Text style={[quiet ? type.label : { ...type.body, fontFamily: fonts.bold, lineHeight: 20 }, { color: ink, textAlign: 'center', flexShrink: 1 }]}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  round: { borderRadius: 12 },
  button: { minHeight: 50, paddingHorizontal: 16, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  quiet: { minHeight: 48, paddingHorizontal: 0, justifyContent: 'flex-start' },
});
