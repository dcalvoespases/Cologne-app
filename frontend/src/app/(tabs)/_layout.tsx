import { TabList, TabSlot, TabTrigger, Tabs, type TabTriggerSlotProps } from 'expo-router/ui';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/lib/store';
import { type } from '@/lib/theme';

/** Text-only tab bar: the words are the navigation. */
function TabButton({ label, isFocused, ...props }: Omit<TabTriggerSlotProps, 'ref'> & Pick<ComponentProps<typeof Pressable>, 'ref'> & { label: string }) {
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  // Five labels must fit on a 320 px phone without cutting a word.
  const fontSize = width < 360 ? 12 : 14;
  return (
    <Pressable
      {...props}
      accessibilityRole="tab"
      accessibilityState={{ selected: !!isFocused }}
      style={(s) => [styles.tab, (s as { focused?: boolean }).focused && Platform.OS === 'web' && { outlineColor: c.accent, outlineWidth: 2, outlineStyle: 'solid', outlineOffset: -2 } as ViewStyle]}>
      <Text numberOfLines={1} style={[type.small, { fontSize, color: isFocused ? c.ink : c.muted }]}>{label}</Text>
      <View style={[styles.mark, { backgroundColor: isFocused ? c.accent : 'transparent' }]} />
    </Pressable>
  );
}

export default function TabsLayout() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const tabs = [
    { name: 'index', href: '/' as const, label: t('tabs.home') },
    { name: 'browse', href: '/browse' as const, label: t('tabs.browse') },
    { name: 'identify', href: '/identify' as const, label: t('tabs.identify') },
    { name: 'collection', href: '/collection' as const, label: t('tabs.collection') },
    { name: 'news', href: '/news' as const, label: t('tabs.news') },
  ];
  return (
    <Tabs style={{ flex: 1 }}>
      <TabSlot style={{ flex: 1 }} />
      <TabList style={[styles.bar, { backgroundColor: c.bg, borderTopColor: c.line, paddingBottom: Math.max(insets.bottom, 6) }]}>
        {tabs.map((tab) => (
          <TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
            <TabButton label={tab.label} />
          </TabTrigger>
        ))}
      </TabList>
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 4, justifyContent: 'space-around' },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 52, paddingHorizontal: 0 },
  mark: { width: 16, height: 2, marginTop: 6, borderRadius: 1 },
});
