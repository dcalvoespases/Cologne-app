import { Image } from 'expo-image';
import { Link, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { pictureUrl, type Card } from '@/lib/api';
import { money } from '@/i18n';
import { useTheme } from '@/lib/store';
import { accordColor, ease, radius, space, type } from '@/lib/theme';

type Tone = 'ink' | 'muted' | 'accent';

export function T({ v = 'body', tone = 'ink', style, ...p }: TextProps & { v?: keyof typeof type; tone?: Tone }) {
  const { c } = useTheme();
  return <Text {...p} style={[type[v], { color: c[tone] }, v === 'display' || v === 'title' || v === 'heading' ? styles.balance : styles.wrap, style]} />;
}

/**
 * Page frame: background, safe area, readable width.
 * `enter`: screens opened on top fade up on the web, where the native slide doesn't exist.
 */
export function Page({ children, top = true, enter, style }: { children: ReactNode; top?: boolean; enter?: boolean; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const entering = enter && Platform.OS === 'web' && !reduce ? FadeInDown.duration(360).easing(EXPO_OUT).withInitialValues({ transform: [{ translateY: 14 }] }) : undefined;
  return <Animated.View entering={entering} style={[{ flex: 1, backgroundColor: c.bg, paddingTop: top ? insets.top : 0 }, style]}>{children}</Animated.View>;
}

const EXPO_OUT = Easing.bezier(...ease);
// Hover lift eases on the web instead of snapping.
const webEase = Platform.OS === 'web' ? ({ transitionProperty: 'transform', transitionDuration: '220ms', transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)' } as ViewStyle) : null;

/** Press feedback that eases down and back instead of snapping. */
export function usePress(to = 0.97) {
  const reduce = useReducedMotion();
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return {
    style,
    onPressIn: () => { if (!reduce) scale.set(withTiming(to, { duration: 90 })); },
    onPressOut: () => { scale.set(withTiming(1, { duration: 280, easing: EXPO_OUT })); },
  };
}

export const contentStyle: ViewStyle = { paddingHorizontal: space.xl, width: '100%', maxWidth: 640, alignSelf: 'center' };

export function Button({ label, onPress, kind = 'primary', disabled, busy, style, accessibilityHint }: {
  label: string; onPress?: () => void; kind?: 'primary' | 'secondary' | 'quiet'; disabled?: boolean; busy?: boolean;
  style?: StyleProp<ViewStyle>; accessibilityHint?: string;
}) {
  const { c } = useTheme();
  const bg = kind === 'primary' ? c.accent : 'transparent';
  const fg = kind === 'primary' ? c.accentInk : kind === 'secondary' ? c.ink : c.accent;
  const press = usePress();
  return (
    <Pressable
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled, busy: !!busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={(s) => {
        const { pressed, hovered, focused } = s as typeof s & { hovered?: boolean; focused?: boolean };
        return [
          { borderRadius: radius.s, opacity: disabled ? 0.45 : 1 },
          webEase,
          hovered && !disabled && !pressed && { transform: [{ translateY: -1 }] },
          focused && Platform.OS === 'web' && { outlineColor: c.accent, outlineWidth: 2, outlineOffset: 3, outlineStyle: 'solid' } as ViewStyle,
          style,
        ];
      }}>
      <Animated.View style={[styles.button, { backgroundColor: bg, borderColor: kind === 'secondary' ? c.line : 'transparent' }, kind === 'quiet' && styles.quiet, press.style]}>
        {busy ? <ActivityIndicator color={fg} /> : <Text numberOfLines={1} style={[type.small, { color: fg, fontSize: 15 }]}>{label}</Text>}
      </Animated.View>
    </Pressable>
  );
}

/** A filter control. Pills are only for things you can tap. */
export function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const { c } = useTheme();
  const press = usePress(0.94);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      hitSlop={6}
      style={(s) => [{ borderRadius: 18 },
        (s as { focused?: boolean }).focused && Platform.OS === 'web' && { outlineColor: c.accent, outlineWidth: 2, outlineOffset: 2, outlineStyle: 'solid' } as ViewStyle]}>
      <Animated.View style={[styles.chip, { backgroundColor: on ? c.ink : c.surface, borderColor: on ? c.ink : c.line }, press.style]}>
        <Text numberOfLines={1} style={[type.small, { color: on ? c.bg : c.ink }]}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

/** Text tabs with an underline on the active one. */
export function Segmented<K extends string>({ options, value, onChange }: { options: { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  const { c } = useTheme();
  return (
    <View accessibilityRole="tablist" style={styles.segmented}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable key={o.key} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(o.key)} hitSlop={8} style={styles.segment}>
            <Text style={[type.body, { fontFamily: type.small.fontFamily, color: on ? c.ink : c.muted }]}>{o.label}</Text>
            <View style={{ height: 2, marginTop: 6, backgroundColor: on ? c.accent : 'transparent' }} />
          </Pressable>
        );
      })}
    </View>
  );
}

/** The cologne's accords as flat bands of color. */
export function Swatch({ accords, size = 44, horizontal, style }: { accords: string[]; size?: number; horizontal?: boolean; style?: StyleProp<ViewStyle> }) {
  const list = accords.length ? accords.slice(0, 4) : ['unknown'];
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ flexDirection: horizontal ? 'row' : 'column', width: horizontal ? '100%' : size * 0.62, height: horizontal ? 10 : size, borderRadius: radius.s, overflow: 'hidden' }, style]}>
      {list.map((a, i) => <View key={a + i} style={{ flex: list.length - i + 1, backgroundColor: accordColor(a) }} />)}
    </View>
  );
}

/** What the bottle looks like; its accord colors when there is no picture or no connection. */
export function Picture({ item, size = 56 }: { item: Pick<Card, 'id' | 'accords'>; size?: number }) {
  const [missing, setMissing] = useState(false);
  return (
    <View style={{ width: size, height: size, borderRadius: radius.s, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
      {missing
        ? <Swatch accords={item.accords} size={size * 0.8} />
        : <Image source={{ uri: pictureUrl(item.id) }} onError={() => setMissing(true)} contentFit="cover" accessible={false} alt="" accessibilityIgnoresInvertColors style={{ width: size, height: size }} />}
    </View>
  );
}

export function CologneRow({ item, detail, right }: { item: Card; detail?: ReactNode; right?: ReactNode }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const press = usePress(0.985);
  return (
    <Link href={`/cologne/${item.id}` as Href} asChild>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${item.name}, ${item.brand}${item.kind === 'clone' ? `, ${t('cologne.clone')}` : ''}`}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        style={{ borderRadius: radius.s }}>
        <Animated.View style={[styles.row, press.style]}>
          <Picture item={item} />
          <View style={{ flex: 1, gap: 2 }}>
            <T v="body" style={{ fontFamily: type.small.fontFamily }} numberOfLines={2}>{item.name}</T>
            <T v="small" tone="muted" numberOfLines={1}>
              {item.brand}
              {item.kind === 'clone' ? <Text style={{ color: c.accent }}>{`  ${t('cologne.clone')}`}</Text> : null}
            </T>
            {detail ? <T v="small" tone="muted" numberOfLines={2}>{detail}</T> : null}
          </View>
          {right ?? (item.price != null ? <T v="small" tone="muted" style={styles.tabular}>{money(item.price)}</T> : null)}
        </Animated.View>
      </Pressable>
    </Link>
  );
}

export function Section({ title, action, children, style }: { title: string; action?: ReactNode; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ marginTop: space.xxxl, gap: space.m }, style]}>
      <View style={styles.sectionHead}>
        <T v="heading" accessibilityRole="header">{title}</T>
        {action}
      </View>
      {children}
    </View>
  );
}

export function TextLink({ label, href, onPress }: { label: string; href?: Href; onPress?: () => void }) {
  const inner = (
    <Pressable accessibilityRole="link" onPress={onPress} hitSlop={10} style={styles.textLink}>
      <T v="small" tone="accent">{label}</T>
    </Pressable>
  );
  return href ? <Link href={href} asChild>{inner}</Link> : inner;
}

export function Loading() {
  const { c } = useTheme();
  return <View style={{ padding: space.xxl, alignItems: 'center' }}><ActivityIndicator color={c.muted} /></View>;
}

/** Empty, offline and error states all say what happened and what to do. */
export function Notice({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <View accessibilityRole="summary" style={{ paddingVertical: space.xxl, gap: space.s }}>
      <T v="heading">{title}</T>
      {body ? <T tone="muted">{body}</T> : null}
      {action ? <View style={{ marginTop: space.s, alignSelf: 'flex-start' }}>{action}</View> : null}
    </View>
  );
}

/** Big number, small label. */
export function Stat({ value, label, faded }: { value: string; label: string; faded?: boolean }) {
  return (
    <View style={{ flex: 1, gap: 2 }} accessible accessibilityLabel={`${label}: ${value}`}>
      <T v="number" tone={faded ? 'muted' : 'ink'}>{value}</T>
      <T v="small" tone="muted" numberOfLines={1}>{label}</T>
    </View>
  );
}

/** Numeric input that keeps what you type and reports a clean number. */
export function NumberField({ label, value, onChange }: { label: string; value?: number; onChange: (v: number | undefined) => void }) {
  const { c } = useTheme();
  const [text, setText] = useState(value != null ? String(value) : '');
  return (
    <View style={{ gap: space.xs }}>
      <T v="small" tone="muted">{label}</T>
      <TextInput
        value={text}
        inputMode="decimal"
        accessibilityLabel={label}
        onChangeText={(s) => {
          const clean = s.replace(/[^0-9.,]/g, '').slice(0, 8);
          setText(clean);
          const n = Number.parseFloat(clean.replace(',', '.'));
          onChange(Number.isFinite(n) && n >= 0 ? n : undefined);
        }}
        style={[type.body, styles.input, { color: c.ink, borderColor: c.line, backgroundColor: c.surface, fontVariant: ['tabular-nums'] }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 48, borderWidth: 1, borderRadius: radius.s, paddingHorizontal: space.m, paddingVertical: space.s },
  wrap: Platform.OS === 'web' ? ({ textWrap: 'pretty' } as TextStyle) : {},
  balance: Platform.OS === 'web' ? ({ textWrap: 'balance' } as TextStyle) : {},
  button: { minHeight: 48, paddingHorizontal: space.xl, borderRadius: radius.s, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  quiet: { paddingHorizontal: space.s, minHeight: 44 },
  chip: { minHeight: 36, paddingHorizontal: space.m, borderRadius: 18, borderWidth: 1, justifyContent: 'center' },
  segmented: { flexDirection: 'row', gap: space.xl },
  segment: { minHeight: 44, justifyContent: 'flex-end' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.l, paddingVertical: space.m, minHeight: 64, borderRadius: radius.s },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.l },
  textLink: { minHeight: 44, justifyContent: 'center' },
  tabular: { fontVariant: ['tabular-nums'] },
});
