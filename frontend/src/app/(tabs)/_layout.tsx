import * as Haptics from 'expo-haptics';
import { usePathname } from 'expo-router';
import { TabList, TabSlot, TabTrigger, Tabs, defaultTabsSlotRender, type TabSlotProps, type TabTriggerSlotProps } from 'expo-router/ui';
import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TabIcon, type TabIconName } from '@/components/icons';
import { usePress } from '@/components/ui';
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

/** Icon-only tab: outlined, or in ink with the season's fill when chosen. The name is for screen readers and the mouse tooltip. */
function TabButton({ label, icon, isFocused, onPress, ref, ...props }: Omit<TabTriggerSlotProps, 'ref'> & Pick<ComponentProps<typeof Pressable>, 'ref'> & { label: string; icon: TabIconName }) {
  const { c } = useTheme();
  const press = usePress();
  return (
    <Pressable
      {...props}
      onPress={(e) => {
        if (!isFocused && Platform.OS !== 'web') Haptics.selectionAsync();
        onPress?.(e);
      }}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      accessibilityRole="tab"
      accessibilityLabel={label}
      aria-selected={!!isFocused}
      ref={(node) => {
        // React Native Web drops a `title` prop, so the mouse tooltip is set on the element itself.
        if (Platform.OS === 'web' && node) (node as unknown as HTMLElement).title = label;
        if (typeof ref === 'function') ref(node); else if (ref) ref.current = node;
      }}
      style={styles.tab}>
      <Animated.View style={press.style}>
        <TabIcon name={icon} color={isFocused ? c.ink : c.muted} fill={isFocused ? c.accent : null} />
      </Animated.View>
    </Pressable>
  );
}

/** The one moving part of the bar: a short line that glides to the chosen tab. */
function Glide({ index, width }: { index: number; width: number }) {
  const { c } = useTheme();
  const reduce = useReducedMotion();
  const slot = width / TABS.length;
  const x = useSharedValue(index * slot);
  const placed = useRef(false);
  useEffect(() => {
    if (index < 0 || !width) return;
    // The first placement and resizes jump; only real tab changes glide.
    x.set(reduce || !placed.current ? index * slot : withTiming(index * slot, { duration: 200, easing: EXPO_OUT }));
    placed.current = true;
  }, [index, slot, width, reduce, x]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  if (!width || index < 0) return null;
  return (
    <Animated.View pointerEvents="none" style={[styles.glide, { width: slot }, style]}>
      <View style={[styles.line, { backgroundColor: c.accentText }]} />
    </Animated.View>
  );
}

/** A tab that comes into view fades in from part of the way: never a blank frame, and its scroll position is kept. */
function Scene({ focused, children }: { focused: boolean; children: ReactNode }) {
  const reduce = useReducedMotion();
  const o = useSharedValue(1);
  const seen = useRef(focused);
  // Layout effect: set before paint, so the returning screen never flashes at full strength first.
  useLayoutEffect(() => {
    if (!focused) return;
    if (seen.current && !reduce) { o.set(0.4); o.set(withTiming(1, { duration: 140, easing: EXPO_OUT })); }
    seen.current = true;
  }, [focused, reduce, o]);
  const style = useAnimatedStyle(() => ({ flex: 1, opacity: o.get() }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

export default function TabsLayout() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const [barWidth, setBarWidth] = useState(0);
  const index = TABS.findIndex((tab) => tab.href === pathname);

  const renderFn: TabSlotProps['renderFn'] = (descriptor, options) =>
    defaultTabsSlotRender({ ...descriptor, render: () => <Scene focused={options.isFocused}>{descriptor.render()}</Scene> }, options);

  // Triggers must be direct children of TabList, or expo-router never registers them and the tabs do nothing.
  return (
    // In a browser, Back goes through the tabs you visited; on Android it goes to Today and then out, as apps do there.
    <Tabs options={{ backBehavior: Platform.OS === 'web' ? 'fullHistory' : 'firstRoute' }} style={{ flex: 1, backgroundColor: c.bg }}>
      <TabSlot style={{ flex: 1 }} renderFn={renderFn} />
      <View style={[styles.rule, { backgroundColor: c.line }]} />
      <TabList accessibilityRole="tablist" style={[styles.bar, { paddingBottom: insets.bottom }]} onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}>
        <Glide index={index} width={barWidth} />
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
  // From 900 px wide the five icons stay grouped in the middle instead of spreading over the screen.
  rule: { height: 1 },
  bar: { flexDirection: 'row', width: '100%', maxWidth: 480, alignSelf: 'center' },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', height: 56, borderRadius: 12 },
  // Just under the 26 px icon, centred in the 56 px tab.
  glide: { position: 'absolute', top: 28 + 13 + 4, left: 0, alignItems: 'center' },
  line: { width: 16, height: 2, borderRadius: 1 },
});
