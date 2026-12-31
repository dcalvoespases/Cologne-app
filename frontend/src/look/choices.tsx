import type { ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { Icon } from '@/components/icons';
import { T, usePress } from '@/components/ui';
import { INK, WHITE, strip } from '@/lib/colour';
import { QUIET } from '@/lib/theme';
import { Press, WORDS_FIT } from './press';

/** One of several, or none with `clear` (tapping the chosen one again). Screen readers hear `label` first. */
interface Pick<K> { label: string; value: K | undefined; onChange: (v: K) => void }
interface Clear<K> { label: string; value: K | undefined; onChange: (v: K | undefined) => void; clear: true }
type One<K> = (Pick<K> & { clear?: false }) | Clear<K>;

const choose = <K,>(p: One<K>, v: K) => { if (p.clear) p.onChange(p.value === v ? undefined : v); else p.onChange(v); };
const said = (tabs: boolean | undefined, on: boolean) => (tabs ? { accessibilityRole: 'tab' as const, 'aria-selected': on } : { accessibilityRole: 'radio' as const, 'aria-checked': on });

/** Short answers side by side, 48 high. The chosen one is an ink block. `tabs`: they change what the screen shows (News). */
export function Choice<K extends string | number>({ options, tabs, style, ...p }: One<K> & { options: { value: K; label: string }[]; tabs?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <View accessibilityRole={tabs ? 'tablist' : 'radiogroup'} accessibilityLabel={p.label} style={[styles.choice, style]}>
      {options.map((o) => <Option key={o.value} label={o.label} on={o.value === p.value} tabs={tabs} onPress={() => choose(p, o.value)} />)}
    </View>
  );
}
function Option({ label, on, tabs, onPress }: { label: string; on: boolean; tabs?: boolean; onPress: () => void }) {
  const press = usePress();
  return (
    <Pressable {...said(tabs, on)} accessibilityLabel={label} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} style={styles.round}>
      <Animated.View style={[styles.option, styles.round, { backgroundColor: on ? INK : QUIET }, press.style]}>
        <T bold style={{ color: on ? WHITE : INK }}>{label}</T>
      </Animated.View>
    </Pressable>
  );
}

export interface BlockOption<K> {
  value: K; label: string;
  /** A line under the label, or anything else that shows the difference. */
  detail?: ReactNode;
  /** Placed by itself: position 'absolute', running off right and bottom. */
  picture?: ReactNode;
  /** Its colour while it is not chosen; the quiet grey without it. */
  ground?: string;
}
/** Choices that show what they do: touching blocks of equal width, from edge to edge. The chosen one turns to ink and gets a check. */
export function BlockChoice<K extends string>({ options, height = 110, v = 'caption', ...p }: One<K> & { options: BlockOption<K>[]; height?: number; /** 'label' for two or three wide blocks. */ v?: 'caption' | 'label' }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={p.label} style={styles.blocks}>
      {options.map((o) => {
        const on = o.value === p.value, [ground, text] = on ? [INK, WHITE] : strip(o.ground ?? QUIET);
        return (
          <Press key={o.value} {...said(false, on)} accessibilityLabel={o.label} onPress={() => choose(p, o.value)}
            style={[{ flexGrow: 1, flexShrink: 1, flexBasis: 0, minHeight: height, backgroundColor: ground }, WORDS_FIT]}>
            {o.picture}
            <View style={v === 'caption' ? styles.small : styles.wide}>
              <T v={v} bold style={{ color: text }}>{o.label}</T>
              {typeof o.detail === 'string' ? <T v="second" style={{ color: text }}>{o.detail}</T> : o.detail}
            </View>
            {on ? <View style={v === 'caption' ? styles.check : styles.wideCheck}><Icon name="check" color={text} size={20} /></View> : null}
          </Press>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  choice: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  round: { borderRadius: 12 },
  option: { minHeight: 48, minWidth: 48, paddingHorizontal: 14, paddingVertical: 8, alignItems: 'center', justifyContent: 'center' },
  blocks: { flexDirection: 'row', flexWrap: 'wrap' },
  small: { paddingTop: 10, paddingLeft: Platform.OS === 'web' ? 8 : 6, paddingRight: 2, paddingBottom: 40 },
  wide: { paddingTop: 12, paddingLeft: 20, paddingRight: 12, paddingBottom: 40 },
  check: { position: 'absolute', left: 8, bottom: 8 },
  wideCheck: { position: 'absolute', left: 18, bottom: 12 },
});
