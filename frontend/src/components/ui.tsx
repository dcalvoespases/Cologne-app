import { Image } from 'expo-image';
import { router, type Href } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Platform, type GestureResponderEvent, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle, useWindowDimensions } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlatBottle, Icon, type IconName } from '@/components/icons';
import { pictureUrl, trimmedUrl, type Card } from '@/lib/api';
import { parseMoney } from '@/lib/money';
import { money } from '@/i18n';
import { useStore, useTheme } from '@/lib/store';
import { ease, fonts, radius, space, type, type Palette } from '@/lib/theme';

type Tone = 'ink' | 'muted' | 'accent';
const EXPO_OUT = Easing.bezier(...ease);
const web = Platform.OS === 'web';

export function T({ v = 'body', tone = 'ink', bold, style, ...p }: TextProps & { v?: keyof typeof type; tone?: Tone; bold?: boolean }) {
  const { c } = useTheme();
  // One H1 per screen (its title); section titles are H2.
  return <Text aria-level={p.accessibilityRole === 'header' ? (v === 'title' ? 1 : 2) : undefined} {...p} style={[type[v], bold && { fontFamily: fonts.bold }, { color: tone === 'accent' ? c.accentText : c[tone] }, ['body', 'second', 'caption', 'small'].includes(v) ? styles.wrap : styles.balance, style]} />;
}

// Keyboard focus rings come from one CSS rule in public/index.html, shown only for :focus-visible.

/** Fades a screen in from part of the way, so there is never a blank frame. Not on native, where the system slides pages. */
export const fadeIn = FadeIn.duration(140).withInitialValues({ opacity: 0.4 });

/** Page frame: background and safe area. `enter`: pages opened on top fade in on the web. */
export function Page({ children, top = true, enter }: { children: ReactNode; top?: boolean; enter?: boolean }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  return <Animated.View entering={enter && web && !reduce ? fadeIn : undefined} style={{ flex: 1, backgroundColor: c.bg, paddingTop: top ? insets.top : 0 }}>{children}</Animated.View>;
}

/** Press feedback: a small give in 100 ms, back in 160 ms. None with reduced motion. */
export function usePress() {
  const reduce = useReducedMotion();
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return {
    style,
    onPressIn: () => { if (!reduce) scale.set(withTiming(0.97, { duration: 100, easing: EXPO_OUT })); },
    onPressOut: () => { scale.set(withTiming(1, { duration: reduce ? 0 : 160, easing: EXPO_OUT })); },
  };
}

/** Rows darken while pressed: on at once, off in 160 ms. */
export const rowPress = (c: Palette, pressed: boolean): ViewStyle =>
  pressed ? { backgroundColor: c.line } : ({ backgroundColor: 'transparent', ...(web ? { transitionProperty: 'background-color', transitionDuration: '160ms' } : null) } as ViewStyle);

/** One 960 px column on every screen, so the left edge and the title never move between tabs. */
export const contentStyle: ViewStyle = { paddingHorizontal: space.l, width: '100%', maxWidth: 960, alignSelf: 'center' };
/** On each screen's scrolling area: keeps room for a desktop scrollbar even when there is nothing to scroll, so the column never shifts between tabs. */
export const pageScroll = (web ? { dataSet: { page: 'scroll' } } : {}) as object;
/** Text-heavy screens keep a comfortable reading width inside that column, on the same left edge. */
export const readable: ViewStyle = { width: '100%', maxWidth: 608 };

/** Measures the width really available, not the window's, so a scrollbar or a side column never breaks a grid. */
export function useWidth() {
  // The window's until it is measured, so the first frame already has its final shape.
  const [width, setWidth] = useState(Math.min(useWindowDimensions().width, 960));
  return { width, onLayout: (e: { nativeEvent: { layout: { width: number } } }) => setWidth(Math.floor(e.nativeEvent.layout.width)) };
}

/** True after `ms`, so quick answers never flash a placeholder. */
export function useLater(ms = 200) {
  const [late, setLate] = useState(false);
  useEffect(() => { const t = setTimeout(() => setLate(true), ms); return () => clearTimeout(t); }, [ms]);
  return late;
}

/**
 * primary: the one main action. secondary: outlined. quiet: a text action.
 * chosen: a state you are in (owned, worn today); a check and the season's soft color.
 */
export function Button({ label, onPress, kind = 'primary', disabled, busy, style, accessibilityHint, a11yLabel }: {
  label: string; onPress?: () => void; kind?: 'primary' | 'secondary' | 'quiet' | 'chosen'; disabled?: boolean; busy?: boolean;
  style?: StyleProp<ViewStyle>; accessibilityHint?: string; a11yLabel?: string;
}) {
  const { c } = useTheme();
  const look = {
    primary: { backgroundColor: c.button, borderColor: c.button },
    secondary: { backgroundColor: c.surface, borderColor: c.control },
    quiet: { backgroundColor: 'transparent', borderColor: 'transparent' },
    chosen: { backgroundColor: c.accentSoft, borderColor: c.accentSoft },
  }[kind];
  const fg = kind === 'primary' ? c.buttonInk : kind === 'quiet' ? c.accentText : c.ink;
  const press = usePress();
  const content = busy ? <ActivityIndicator color={fg} /> : (
    <>
      {kind === 'chosen' ? <Icon name="check" color={c.ink} size={20} /> : null}
      <Text numberOfLines={1} style={[type.body, { fontFamily: fonts.bold, color: fg }]}>{label}</Text>
    </>
  );
  // A state with nothing to do is said, not offered as a button.
  if (!onPress) return <View accessibilityLiveRegion="polite" style={[styles.button, look, style]}>{content}</View>;
  return (
    <Pressable
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel ?? label}
      accessibilityHint={accessibilityHint}
      aria-disabled={!!disabled}
      aria-busy={!!busy}
      disabled={disabled || busy}
      onPress={onPress}
      style={(s) => [{ borderRadius: radius.m }, style]}>
      <Animated.View style={[styles.button, look, kind === 'quiet' && styles.quiet, disabled && { opacity: 0.45 }, press.style]}>{content}</Animated.View>
    </Pressable>
  );
}

/** Undo appears where the finger just was, so for 500 ms it ignores taps: a quick double tap must not undo what it did. */
export function UndoButton({ onPress, style }: { onPress: () => void; style?: StyleProp<ViewStyle> }) {
  const { t } = useTranslation();
  const [shown] = useState(() => Date.now());
  return <Button kind="secondary" label={t('common.undo')} style={style} onPress={() => { if (Date.now() - shown >= 500) onPress(); }} />;
}

/** A 48 x 48 button with only an icon; `label` is what screen readers say. */
export function IconButton({ icon, label, onPress, color, badge }: { icon: IconName; label: string; onPress: () => void; color?: string; badge?: number }) {
  const { c } = useTheme();
  const press = usePress();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut}
      style={(s) => [styles.iconButton]}>
      <Animated.View style={press.style}><Icon name={icon} color={color ?? c.ink} /></Animated.View>
      {badge ? <View style={[styles.badge, { backgroundColor: c.ink }]}><Text style={[type.small, { color: c.surface, fontFamily: fonts.bold, lineHeight: 16 }]}>{badge}</Text></View> : null}
    </Pressable>
  );
}

/** A filter or setting. `remove`: a chosen filter that a tap takes away. */
export function Chip({ label, on, onPress, a11yLabel, remove }: { label: string; on: boolean; onPress: () => void; a11yLabel?: string; remove?: boolean }) {
  const { c } = useTheme();
  const press = usePress();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11yLabel ?? label}
      accessibilityState={remove ? undefined : { selected: on }}
      aria-pressed={remove ? undefined : on}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      hitSlop={4}
      style={(s) => [{ borderRadius: 20 }]}>
      <Animated.View style={[styles.chip, { backgroundColor: on ? c.ink : c.surface, borderColor: on ? c.ink : c.control }, remove && { paddingRight: space.s }, press.style]}>
        <Text numberOfLines={1} style={[type.small, { color: on ? c.surface : c.ink }]}>{label}</Text>
        {remove ? <Icon name="close" color={on ? c.surface : c.ink} size={18} /> : null}
      </Animated.View>
    </Pressable>
  );
}

/** Text tabs with a line under the chosen one. */
export function Segmented<K extends string>({ options, value, onChange }: { options: { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  const { c } = useTheme();
  return (
    <View accessibilityRole="tablist" style={styles.segmented}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable key={o.key} accessibilityRole="tab" aria-selected={on} onPress={() => onChange(o.key)} hitSlop={4}
            style={(s) => [styles.segment, s.pressed && !on && { opacity: 0.7 }]}>
            <Text style={[type.body, { fontFamily: fonts.bold, color: on ? c.ink : c.muted }]}>{o.label}</Text>
            <View style={{ height: 2, marginTop: 6, backgroundColor: on ? c.accentText : 'transparent' }} />
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * The bottle's own photo on a white tile, the same way everywhere. Without a photo, a flat bottle in the color of its smell.
 * The tile has its final size before the photo arrives, so nothing below it moves.
 */
export function Picture({ item, size = 56, height, trim }: { item: Pick<Card, 'id' | 'accords' | 'picture'>; size?: number; height?: number; trim?: boolean }) {
  const { c } = useTheme();
  const { visit } = useStore();
  const key = `${item.id} ${visit}`;
  const [lost, setLost] = useState('');
  const failed = lost === key || missing.has(key);
  const [square, setSquare] = useState(false);
  const h = height ?? size;
  const box: ViewStyle = height ? { width: '100%', height } : { width: size, height: size };
  return (
    <View style={[box, { borderRadius: h > 64 ? radius.m : radius.s, backgroundColor: c.surface, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }]}>
      {failed || item.picture === false
        ? <FlatBottle id={item.id} accords={item.accords} height={h * 0.6} />
        : <Image source={{ uri: trim ? trimmedUrl(item.id) : pictureUrl(item.id) }} onError={() => { missing.add(key); setLost(key); }} contentFit="contain" accessible={false} accessibilityIgnoresInvertColors
          // A photo with its own background comes back square and fills the tile; a bottle cut to its edges gets some air.
          onLoad={(e) => trim && setSquare(e.source.width === e.source.height)}
          style={trim && !square ? { width: '84%', height: '84%' } : StyleSheet.absoluteFill} />}
    </View>
  );
}
/** Pictures that couldn't be fetched and in which visit: drawn until you come back to the app or online, then asked for again. */
const missing = new Set<string>();

/**
 * What makes a Pressable a real link. On the web it is an <a href>, so Enter, middle-click and "open in new tab" work;
 * a plain click opens the page inside the app, without reloading. `external` opens a website in a new tab, or in the in-app browser on a phone.
 */
export function linkProps(to: string, external?: boolean) {
  return {
    accessibilityRole: 'link' as const,
    ...(web ? { href: to, ...(external ? { hrefAttrs: { target: '_blank', rel: 'noopener noreferrer' } } : null) } : null),
    onPress: (e?: GestureResponderEvent) => {
      if (web) {
        const m = e as unknown as MouseEvent | undefined;
        // Modifier keys and other buttons are the browser's: new tab, new window, download.
        if (external || (m && (m.metaKey || m.ctrlKey || m.shiftKey || m.altKey || (m.button ?? 0) !== 0))) return;
        m?.preventDefault?.();
      }
      if (external) WebBrowser.openBrowserAsync(to);
      else router.push(to as Href);
    },
  };
}
export const cologneHref = (id: string) => `/cologne/${encodeURIComponent(id)}`;

/** A cologne in a list: small tile, name, one muted line, the price at the right. */
export function CologneRow({ item, detail, right }: { item: Card; detail?: string; right?: ReactNode }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const line = detail ?? (item.kind === 'clone' ? t('cologne.cloneBy', { brand: item.brand }) : item.brand);
  return (
      <Pressable {...linkProps(cologneHref(item.id))} accessibilityLabel={`${item.name}, ${line}`} style={(s) => [styles.row, rowPress(c, s.pressed)]}>
        <Picture item={item} />
        <View style={{ flex: 1 }}>
          <T bold numberOfLines={2}>{item.name}</T>
          <T v="small" tone="muted" numberOfLines={2}>{line}</T>
        </View>
        {right ?? (item.price != null ? <T v="small" tone="muted" style={styles.tabular}>{money(item.price)}</T> : null)}
      </Pressable>
  );
}

/** A cologne in a grid: square white tile, name and one line under it, all one touch target. */
export function CologneTile({ item, detail, width }: { item: Card; detail?: string; width: number }) {
  const press = usePress();
  return (
      <Pressable {...linkProps(cologneHref(item.id))} accessibilityLabel={[item.name, detail].filter(Boolean).join(', ')} onPressIn={press.onPressIn} onPressOut={press.onPressOut}
        style={(s) => [{ width, borderRadius: radius.m }]}>
        <Animated.View style={[{ gap: space.s }, press.style]}>
          <Picture item={item} size={width} />
          <View>
            <T bold numberOfLines={2}>{item.name}</T>
            {detail ? <T v="small" tone="muted" numberOfLines={1}>{detail}</T> : null}
          </View>
        </Animated.View>
      </Pressable>
  );
}

export function Section({ title, action, children, style }: { title: string; action?: ReactNode; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ marginTop: space.xxl, gap: space.m }, style]}>
      <View style={styles.sectionHead}>
        <T v="heading" accessibilityRole="header" style={{ flexShrink: 1 }}>{title}</T>
        {/* Its 44 px touch area must not make the title row taller. */}
        {action ? <View style={{ marginVertical: -10 }}>{action}</View> : null}
      </View>
      {children}
    </View>
  );
}

/** Quiet text that opens a page (`href`) or does something (`onPress`, then it is a button). */
export function TextLink({ label, href: to, onPress }: { label: string; href?: string; onPress?: () => void }) {
  const inner = (
    <Pressable {...(to ? linkProps(to) : { accessibilityRole: 'button' as const, onPress })} hitSlop={4} style={(s) => [styles.textLink, s.pressed && { opacity: 0.7 }]}>
      <T v="small" tone="accent" bold>{label}</T>
    </Pressable>
  );
  return inner;
}

/** A row that opens something: a page in the app or, with `external`, a website. */
export function LinkRow({ label, detail, href: to, external }: { label: string; detail?: string; href: string; external?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable {...linkProps(to, external)} accessibilityLabel={[label, detail].filter(Boolean).join(', ')} style={(s) => [styles.linkRow, rowPress(c, s.pressed)]}>
      <View style={{ flex: 1 }}>
        <T bold numberOfLines={2}>{label}</T>
        {detail ? <T v="small" tone="muted" numberOfLines={2}>{detail}</T> : null}
      </View>
      <Icon name={external ? 'external' : 'chevron'} color={c.muted} size={20} />
    </Pressable>
  );
}

/** Still blocks with the final size of what is coming. */
export function Block({ w, h, r = radius.s }: { w: ViewStyle['width']; h: number; r?: number }) {
  const { c } = useTheme();
  return <View style={{ width: w, height: h, borderRadius: r, backgroundColor: c.line }} />;
}

/** Rows that are on their way; shown only if the answer takes more than 200 ms. */
export function RowsLoading({ n = 5 }: { n?: number }) {
  const { t } = useTranslation();
  const late = useLater();
  if (!late) return <View style={{ minHeight: 72 * n }} />;
  return (
    <View accessibilityLabel={t('common.loading')} accessibilityRole="progressbar" style={{ minHeight: 72 * n }}>
      {Array.from({ length: n }, (_, i) => (
        <View key={i} style={styles.row}>
          <Block w={56} h={56} />
          <View style={{ flex: 1, gap: space.s }}><Block w="60%" h={14} /><Block w="35%" h={12} /></View>
        </View>
      ))}
    </View>
  );
}

/** Empty, offline and error states all say what happened and what to do. */
export function Notice({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <View accessibilityRole="summary" accessibilityLiveRegion="polite" style={{ paddingVertical: space.xl, gap: space.s }}>
      <T v="heading">{title}</T>
      {body ? <T tone="muted">{body}</T> : null}
      {action ? <View style={{ marginTop: space.s, alignSelf: 'flex-start' }}>{action}</View> : null}
    </View>
  );
}

/** A text box: white, with a border that can be seen, 16 px text so phones don't zoom. */
export function Field({ style, ...p }: TextInputProps & { ref?: Ref<ComponentRef<typeof TextInput>> }) {
  const { c } = useTheme();
  return <TextInput placeholderTextColor={c.muted} {...p} style={[type.body, styles.input, { color: c.ink, borderColor: c.control, backgroundColor: c.surface }, style]} />;
}

/** Numeric input that keeps what you type and reports a clean number. */
/** `name` is what a screen reader says, when the text above the field isn't enough on its own. */
export function NumberField({ label, name = label, value, onChange }: { label: string; name?: string; value?: number; onChange: (v: number | undefined) => void }) {
  const [text, setText] = useState(value != null ? String(value) : '');
  return (
    <View style={{ gap: space.xs }}>
      <T v="small" tone="muted">{label}</T>
      <Field
        value={text}
        inputMode="decimal"
        accessibilityLabel={name}
        onChangeText={(s) => {
          const clean = s.replace(/[^0-9.,]/g, '').slice(0, 12);
          setText(clean);
          onChange(parseMoney(clean));
        }}
        style={styles.tabular}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 48, borderWidth: 1, borderRadius: radius.m, paddingHorizontal: space.m, paddingVertical: space.s },
  wrap: web ? ({ textWrap: 'pretty' } as TextStyle) : {},
  balance: web ? ({ textWrap: 'balance' } as TextStyle) : {},
  button: { minHeight: 52, paddingHorizontal: space.l, borderRadius: radius.m, alignItems: 'center', justifyContent: 'center', borderWidth: 1, flexDirection: 'row', gap: space.s },
  quiet: { paddingHorizontal: space.s, minHeight: 44 },
  iconButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: radius.m },
  badge: { position: 'absolute', top: 0, right: -4, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  chip: { minHeight: 44, paddingHorizontal: space.m, borderRadius: 20, borderWidth: 1, alignItems: 'center', flexDirection: 'row', gap: space.xs },
  segmented: { flexDirection: 'row', gap: space.xl },
  segment: { minHeight: 44, justifyContent: 'flex-end', borderRadius: radius.s },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.s, paddingHorizontal: space.s, marginHorizontal: -space.s, minHeight: 72, borderRadius: radius.m },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.s, paddingHorizontal: space.s, marginHorizontal: -space.s, minHeight: 56, borderRadius: radius.m },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.l },
  textLink: { minHeight: 44, justifyContent: 'center', borderRadius: radius.s },
  tabular: { fontVariant: ['tabular-nums'] },
});
