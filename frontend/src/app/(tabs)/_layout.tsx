import * as Haptics from 'expo-haptics';
import { usePathname } from 'expo-router';
import { TabList, TabSlot, TabTrigger, Tabs, defaultTabsSlotRender, type TabSlotProps, type TabTriggerSlotProps } from 'expo-router/ui';
import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TabIcon, type TabIconName } from '@/components/icons';
import { useTheme } from '@/lib/store';
import { ease } from '@/lib/theme';

const EXPO_OUT = Easing.bezier(...ease);
const TABS: { name: string; href: '/' | '/browse' | '/identify' | '/collection' | '/news'; icon: TabIconName; label: string }[] = [
  { name: 'index', href: '/', icon: 'today', label: 'tabs.home' },
  { name: 'browse', href: '/browse', icon: 'browse', label: 'tabs.browse' },
  { name: 'identify', href: '/identify', icon: 'identify', label: 'tabs.identify' },
  { name: 'collection', href: '/collection', icon: 'collection', label: 'tabs.collection' },
  { name: 'news', href: '/news', icon: 'news', label: 'tabs.news' },
];

/** Icon-only tab: the outline crossfades into its filled, accented version when chosen. */
function TabButton({ label, icon, isFocused, onPress, ...props }: Omit<TabTriggerSlotProps, 'ref'> & Pick<ComponentProps<typeof Pressable>, 'ref'> & { label: string; icon: TabIconName }) {
  const { c } = useTheme();
  const reduce = useReducedMotion();
  const on = useSharedValue(isFocused ? 1 : 0);
  const press = useSharedValue(1);
  useEffect(() => { on.set(withTiming(isFocused ? 1 : 0, { duration: reduce ? 0 : 220, easing: EXPO_OUT })); }, [isFocused, on, reduce]);
  const activeStyle = useAnimatedStyle(() => ({ opacity: on.get() }));
  const idleStyle = useAnimatedStyle(() => ({ opacity: 1 - on.get() }));
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: press.get() }] }));
  return (
    <Pressable
      {...props}
      onPress={(e) => {
        if (!isFocused && Platform.OS !== 'web') Haptics.selectionAsync();
        onPress?.(e);
      }}
      onPressIn={() => { if (!reduce) press.set(withTiming(0.88, { duration: 90 })); }}
      onPressOut={() => { press.set(withTiming(1, { duration: 260, easing: EXPO_OUT })); }}
      accessibilityRole="tab"
      accessibilityLabel={label}
      aria-selected={!!isFocused}
      hitSlop={4}
      style={(s) => [styles.tab, (s as { focused?: boolean }).focused && Platform.OS === 'web' && { outlineColor: c.accentText, outlineWidth: 2, outlineStyle: 'solid', outlineOffset: -4, borderRadius: 12 } as ViewStyle]}>
      <Animated.View style={[styles.icon, pressStyle]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Animated.View style={[StyleSheet.absoluteFill, idleStyle]}><TabIcon name={icon} color={c.muted} fill={null} /></Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, activeStyle]}><TabIcon name={icon} color={c.ink} fill={c.accent} /></Animated.View>
      </Animated.View>
    </Pressable>
  );
}

/** The one moving part of the bar: a short accent line that glides to the chosen tab. */
function Glide({ index, width }: { index: number; width: number }) {
  const { c } = useTheme();
  const reduce = useReducedMotion();
  const slot = width / TABS.length;
  const x = useSharedValue(index * slot);
  const placed = useRef(false);
  useEffect(() => {
    if (index < 0 || !width) return;
    // First placement (and resizes before it) jump; only real tab changes glide.
    x.set(reduce || !placed.current ? index * slot : withTiming(index * slot, { duration: 380, easing: EXPO_OUT }));
    placed.current = true;
  }, [index, slot, width, reduce, x]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  if (!width) return null;
  return (
    <Animated.View pointerEvents="none" style={[styles.glide, { width: slot }, style]}>
      <View style={[styles.line, { backgroundColor: c.accent }]} />
    </Animated.View>
  );
}

/** Each tab screen slides in from the side of the tab you came from, and fades up. */
function Scene({ focused, index, from, children }: { focused: boolean; index: number; from: number; children: ReactNode }) {
  const reduce = useReducedMotion();
  const moving = focused && from >= 0 && from !== index;
  const o = useSharedValue(moving ? 0 : 1);
  const x = useSharedValue(moving && !reduce ? Math.sign(index - from) * 28 : 0);
  // Layout effect: reset before paint so a returning screen never flashes in its final place.
  useLayoutEffect(() => {
    if (!focused || from < 0 || from === index) return;
    o.set(0);
    x.set(reduce ? 0 : Math.sign(index - from) * 28);
    o.set(withTiming(1, { duration: reduce ? 120 : 240, easing: EXPO_OUT }));
    x.set(withTiming(0, { duration: 360, easing: EXPO_OUT }));
  }, [focused, from, index, reduce, o, x]);
  const style = useAnimatedStyle(() => ({ flex: 1, opacity: o.get(), transform: [{ translateX: x.get() }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

export default function TabsLayout() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const [barWidth, setBarWidth] = useState(0);
  const index = TABS.findIndex((tab) => tab.href === pathname);
  // Remember which tab we came from, so the next screen knows which side to enter from.
  const [nav, setNav] = useState({ cur: index, prev: -1 });
  if (index >= 0 && index !== nav.cur) setNav({ cur: index, prev: nav.cur });

  const renderFn: TabSlotProps['renderFn'] = (descriptor, options) =>
    defaultTabsSlotRender(
      { ...descriptor, render: () => <Scene focused={options.isFocused} index={options.index} from={nav.prev}>{descriptor.render()}</Scene> },
      options,
    );

  return (
    <Tabs style={{ flex: 1 }}>
      <TabSlot style={{ flex: 1 }} renderFn={renderFn} />
      <TabList
        accessibilityRole="tablist"
        onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
        style={[styles.bar, { backgroundColor: c.bg, borderTopColor: c.line, paddingBottom: Math.max(insets.bottom, 6) }]}>
        <Glide index={nav.cur} width={barWidth} />
        {TABS.map((tab) => (
          <TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
            <TabButton label={t(tab.label)} icon={tab.icon} />
          </TabTrigger>
        ))}
      </TabList>
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 2 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 56 },
  icon: { width: 26, height: 26 },
  // Sits just under the 26 px icon, which is centred in the 56 px tab below 2 px of padding.
  glide: { position: 'absolute', top: 2 + 28 + 13 + 5, left: 0, alignItems: 'center' },
  line: { width: 14, height: 3, borderRadius: 1.5 },
});
