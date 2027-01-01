import { TabList, TabSlot, TabTrigger, Tabs, defaultTabsSlotRender, type TabSlotProps } from 'expo-router/ui';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/lib/store';
import { ease } from '@/lib/theme';
import { BarSpace } from '@/look';
import { BoxTab, Ledge, useBarHeight } from '@/look/Bar';
import type { Place } from '@/look/barDrawings';

const EXPO_OUT = Easing.bezier(...ease);
const TABS: { name: string; href: '/' | '/browse' | '/identify' | '/collection' | '/news'; place: Place; label: string }[] = [
  { name: 'index', href: '/', place: 'today', label: 'tabs.home' },
  { name: 'browse', href: '/browse', place: 'browse', label: 'tabs.browse' },
  { name: 'identify', href: '/identify', place: 'identify', label: 'tabs.identify' },
  { name: 'collection', href: '/collection', place: 'collection', label: 'tabs.collection' },
  { name: 'news', href: '/news', place: 'news', label: 'tabs.news' },
];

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
  const bar = useBarHeight();

  const renderFn: TabSlotProps['renderFn'] = (descriptor, options) =>
    defaultTabsSlotRender({ ...descriptor, render: () => <Scene focused={options.isFocused}>{descriptor.render()}</Scene> }, options);

  // Triggers must be direct children of TabList, or expo-router never registers them and the tabs do nothing.
  return (
    // In a browser, Back goes through the tabs you visited; on Android it goes to Today and then out, as apps do there.
    <Tabs options={{ backBehavior: Platform.OS === 'web' ? 'fullHistory' : 'firstRoute' }} style={{ flex: 1, overflow: 'hidden', backgroundColor: c.bg }}>
      {/* The pages run on under the bar; each leaves its height free at the end. */}
      <BarSpace.Provider value={bar}><TabSlot style={{ flex: 1 }} renderFn={renderFn} /></BarSpace.Provider>
      <Ledge />
      <TabList accessibilityRole="tablist" style={[styles.bar, { bottom: insets.bottom }]}>
        {TABS.map((tab) => (
          <TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
            <BoxTab place={tab.place} label={t(tab.label)} />
          </TabTrigger>
        ))}
      </TabList>
    </Tabs>
  );
}

const styles = StyleSheet.create({
  // From 480 px wide the five boxes stay grouped in the middle; the ledge goes on.
  bar: { position: 'absolute', left: 0, right: 0, marginHorizontal: 'auto', maxWidth: 480, flexDirection: 'row' },
});
