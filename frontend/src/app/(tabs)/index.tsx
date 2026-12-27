import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { ErrorNotice } from '@/components/states';
import { Button, CologneCard, Loading, Page, Section, T, TextLink, contentStyle } from '@/components/ui';
import { api } from '@/lib/api';
import { useStore, useTheme } from '@/lib/store';
import { familyOf, space } from '@/lib/theme';
import { useAsync } from '@/lib/useAsync';

export default function Home() {
  const { t } = useTranslation();
  const { ids } = useStore();
  const { season } = useTheme();
  const reduce = useReducedMotion();
  const { width } = useWindowDimensions();
  const owned = ids('owned');
  const saved = [...ids('saved'), ...ids('wishlist')];
  const insights = useAsync(() => api.insights(owned, saved, season), `${owned.join()}|${saved.join()}|${season}`);

  // The best five, but no more than two of the same smell while there are others.
  const recs = insights.data?.recommendations ?? [];
  const nth = (i: number) => recs.slice(0, i).filter((r) => familyOf(r.cologne.accords) === familyOf(recs[i].cologne.accords)).length;
  const picks = [...recs.filter((_, i) => nth(i) < 2), ...recs.filter((_, i) => nth(i) >= 2)].slice(0, 5);

  const lines = [t('home.headline'), t(`season.this.${season}`)];
  // As big as the longest line allows; long languages wrap instead of shrinking away.
  const size = Math.max(46, Math.min(84, (Math.min(width, 640) - 2 * space.xl) / (0.5 * Math.max(...lines.map((l) => l.length)))));
  const headline = { fontSize: size, lineHeight: size * 0.98 };

  return (
    <Page>
      <ScrollView contentContainerStyle={[contentStyle, { paddingBottom: space.xxxl }]}>
        <View style={{ alignSelf: 'flex-end', marginTop: space.s }}>
          <TextLink label={t('common.settings')} href={'/settings' as Href} />
        </View>

        <Animated.View entering={reduce ? undefined : FadeInDown.duration(700)} style={{ marginTop: space.xl, gap: space.l }}>
          <View accessible accessibilityRole="header" accessibilityLabel={lines.join(' ')}>
            <T v="display" style={headline}>{lines[0]}</T>
            <T v="display" tone="accent" style={headline}>{lines[1]}</T>
          </View>
          <T style={{ fontSize: 18, lineHeight: 26 }}>{t(`season.blurb.${season}`)}</T>
        </Animated.View>

        <View style={{ gap: space.s, marginTop: space.xl }}>
          <Button label={t('home.identify')} onPress={() => router.push('/identify')} />
          <Button kind="quiet" label={t('home.search')} onPress={() => router.push('/search')} />
        </View>

        <Section title={t('home.picks')} style={{ marginTop: space.xxl }}>
          {insights.loading && !insights.data ? <Loading /> : null}
          {insights.error && !insights.data ? <ErrorNotice code={insights.error} onRetry={insights.reload} /> : null}
          {picks.map(({ cologne, reason }) => (
            <CologneCard key={cologne.id} item={cologne} detail={reason.type === 'similar' && reason.toName ? t('home.like', { name: reason.toName }) : undefined} />
          ))}
        </Section>
      </ScrollView>
    </Page>
  );
}
