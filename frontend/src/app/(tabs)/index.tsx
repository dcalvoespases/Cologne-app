import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { ErrorNotice } from '@/components/states';
import { Button, CologneRow, Loading, Page, Section, Stat, T, TextLink, contentStyle } from '@/components/ui';
import { longDate } from '@/i18n';
import { api, type Reason } from '@/lib/api';
import { useStore, useTheme } from '@/lib/store';
import { SEASONS, space } from '@/lib/theme';
import { useAsync } from '@/lib/useAsync';

export default function Home() {
  const { t, i18n } = useTranslation();
  const { ids } = useStore();
  const { season } = useTheme();
  const reduce = useReducedMotion();
  const owned = ids('owned');
  const saved = [...ids('saved'), ...ids('wishlist')];
  const key = owned.join() + '|' + saved.join();
  const insights = useAsync(() => api.insights(owned, saved, season), `${key}|${season}`);
  const news = useAsync(() => api.news(), 'news');

  const reason = (r: Reason) => {
    if (r.type === 'similar' && r.toName) {
      return r.shared?.length ? t('home.reasonSimilar', { name: r.toName, notes: r.shared.join(', ').toLowerCase() }) : t('home.reasonSimilarNoNotes', { name: r.toName });
    }
    return t('home.reasonSeason', { season: t(`season.${r.season}`).toLowerCase() });
  };

  const gaps = insights.data?.gaps.seasons;
  const currentGap = gaps?.find((g) => g.season === season && g.suggestion);

  return (
    <Page>
      <ScrollView contentContainerStyle={[contentStyle, { paddingBottom: space.xxxl }]}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: space.s }}>
          <T v="small" tone="muted" style={{ textTransform: 'none' }}>{longDate(new Date(), i18n.language)}</T>
          <TextLink label={t('common.settings')} href={'/settings' as Href} />
        </View>

        <Animated.View entering={reduce ? undefined : FadeInDown.duration(700)} style={{ marginTop: space.xxl, gap: space.m }}>
          <T v="display" tone="accent" accessibilityRole="header">{t(`season.${season}`)}</T>
          <T tone="muted" style={{ maxWidth: 420 }}>{t(`season.blurb.${season}`)}</T>
        </Animated.View>

        <View style={{ flexDirection: 'row', gap: space.m, marginTop: space.xxl }}>
          <Button label={t('home.identify')} onPress={() => router.push('/identify')} style={{ flex: 1 }} />
          <Button kind="secondary" label={t('home.search')} onPress={() => router.push('/search')} style={{ flex: 1 }} />
        </View>

        <Section title={t('home.wardrobe')}>
          {owned.length === 0 ? (
            <T tone="muted">{t('home.wardrobeEmpty')}</T>
          ) : gaps ? (
            <Animated.View entering={reduce ? undefined : FadeIn.duration(400)} style={{ flexDirection: 'row', gap: space.m }}>
              {SEASONS.map((s) => {
                const g = gaps.find((x) => x.season === s)!;
                return <Stat key={s} value={String(g.owned.length)} label={g.owned.length ? t(`season.${s}`) : `${t(`season.${s}`)} · ${t('home.missing')}`} faded={!g.owned.length} />;
              })}
            </Animated.View>
          ) : null}
          {owned.length > 0 && currentGap?.suggestion ? (
            <TextLink
              label={t('home.fill', { season: t(`season.${season}`).toLowerCase(), name: currentGap.suggestion.name })}
              href={`/cologne/${currentGap.suggestion.id}` as Href}
            />
          ) : null}
        </Section>

        <Section title={t('home.forSeason', { season: t(`season.${season}`).toLowerCase() })}>
          {insights.loading && !insights.data ? <Loading /> : null}
          {insights.error && !insights.data ? <ErrorNotice code={insights.error} onRetry={insights.reload} /> : null}
          <View>
            {insights.data?.recommendations.slice(0, 6).map((r) => (
              <CologneRow
                key={r.cologne.id}
                item={r.cologne}
                detail={reason(r.reason) + (r.cheaperClone ? ` · ${t('home.cloneFrom')}` : '')}
              />
            ))}
          </View>
        </Section>

        {insights.data?.dupes.length ? (
          <Section title={t('home.cheaper')}>
            <View>
              {insights.data.dupes.slice(0, 4).map((d) => (
                <CologneRow key={d.cologne.id} item={d.cologne} detail={t('home.cheaperOf', { name: d.originalName })} />
              ))}
            </View>
          </Section>
        ) : null}

        {news.data?.trending.length ? (
          <Section title={t('home.trending')} action={<TextLink label={t('common.seeAll')} href="/news" />}>
            <View>{news.data.trending.slice(0, 4).map((c) => <CologneRow key={c.id} item={c} />)}</View>
          </Section>
        ) : null}
      </ScrollView>
    </Page>
  );
}
