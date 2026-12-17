import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';
import { ErrorNotice } from '@/components/states';
import { CologneRow, Loading, Notice, Page, Segmented, T, contentStyle } from '@/components/ui';
import { api } from '@/lib/api';
import { space, type } from '@/lib/theme';
import { useAsync } from '@/lib/useAsync';

type Tab = 'releases' | 'trending' | 'reading';

export default function News() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('releases');
  const { data, error, loading, reload } = useAsync(() => api.news(), 'news');

  return (
    <Page>
      <ScrollView contentContainerStyle={[contentStyle, { paddingTop: space.l, paddingBottom: space.xxxl, gap: space.l }]}>
        <T v="title" accessibilityRole="header">{t('news.title')}</T>
        <Segmented<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { key: 'releases', label: t('news.releases') },
            { key: 'trending', label: t('news.trending') },
            { key: 'reading', label: t('news.reading') },
          ]}
        />
        {loading && !data ? <Loading /> : null}
        {error && !data ? <ErrorNotice code={error} onRetry={reload} /> : null}
        {data && tab === 'releases' ? <View>{data.releases.map((c) => <CologneRow key={c.id} item={c} detail={c.year ? String(c.year) : undefined} />)}</View> : null}
        {data && tab === 'trending' ? (
          <View style={{ gap: space.s }}>
            <T v="small" tone="muted">{t('news.trendingBody')}</T>
            <View>{data.trending.map((c) => <CologneRow key={c.id} item={c} />)}</View>
          </View>
        ) : null}
        {data && tab === 'reading' ? (
          data.articles.length ? (
            <View style={{ gap: space.xl }}>
              <T v="small" tone="muted">{t('news.readingBody')}</T>
              {data.articles.map((a) => (
                <Pressable key={a.url} accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(a.url)} style={({ pressed }) => [{ gap: space.xs, minHeight: 44 }, pressed && { opacity: 0.6 }]}>
                  <T style={{ fontFamily: type.small.fontFamily }}>{a.title}</T>
                  <T v="small" tone="muted" numberOfLines={3}>{a.summary}</T>
                </Pressable>
              ))}
            </View>
          ) : <Notice title={t('news.noArticles')} body={t('news.noArticlesBody')} />
        ) : null}
      </ScrollView>
    </Page>
  );
}
