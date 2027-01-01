import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { T } from '@/components/ui';
import { WHITE } from '@/lib/colour';
import { useStore, useTheme } from '@/lib/store';
import { partNow } from '@/lib/wear';
import { Landscape, LookButton, useMargin } from '@/look';
import { sceneTones } from '@/look/Scene';

/** An address the app doesn't know: the season outside, without a bottle, and a way back. */
export default function NotFound() {
  const { t } = useTranslation();
  const { look } = useTheme();
  const part = partNow(useStore().now), margin = useMargin();
  return (
    <ScrollView style={{ backgroundColor: WHITE }} contentContainerStyle={{ flexGrow: 1 }}>
      <View style={{ flexGrow: 1, minHeight: 360, backgroundColor: sceneTones(null, look, part).ground }}><Landscape season={look} part={part} /></View>
      <View style={{ marginTop: -12, padding: margin, paddingBottom: 32, gap: 8, backgroundColor: WHITE, borderTopLeftRadius: 12, borderTopRightRadius: 12 }}>
        <T v="title" accessibilityRole="header">{t('notFound.title')}</T>
        <T style={{ marginBottom: 12 }}>{t('notFound.body')}</T>
        <LookButton label={t('notFound.home')} onPress={() => router.replace('/')} />
      </View>
    </ScrollView>
  );
}
