import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { ErrorNotice } from '@/components/states';
import { CologneRow, LinkRow, Notice, Page, RowsLoading, Segmented, T, contentStyle } from '@/components/ui';
import { api } from '@/lib/api';
import { space } from '@/lib/theme';
import { useAsync } from '@/lib/useAsync';

type Tab = 'releases' | 'popular' | 'reading';

export default function News() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('releases');
  const { data, error, loading, reload } = useAsync(() => api.news(), 'news');
  const list = tab === 'reading' ? null : data?.[tab];

  return (
    <Page>
      <ScrollView contentContainerStyle={[contentStyle, { paddingTop: space.l, paddingBottom: space.xxxl, gap: space.l }]}>
        <View style={{ gap: space.s }}>
          <T v="title" accessibilityRole="header">{t('news.title')}</T>
          <Segmented<Tab>
            value={tab}
            onChange={setTab}
            options={[
              { key: 'releases', label: t('news.releases') },
              { key: 'popular', label: t('news.popular') },
              { key: 'reading', label: t('news.reading') },
            ]}
          />
        </View>
        {loading && !data ? <RowsLoading n={6} /> : null}
        {error && !data ? <ErrorNotice code={error} onRetry={reload} /> : null}
        {tab === 'popular' && data ? <T tone="muted">{t('news.popularBody')}</T> : null}
        {list ? <View>{list.map((c) => <CologneRow key={c.id} item={c} detail={tab === 'releases' && c.year ? `${c.brand}, ${c.year}` : undefined} />)}</View> : null}
        {data && tab === 'reading' ? (
          data.articles.length ? (
            <View style={{ gap: space.s }}>
              <T tone="muted">{t('news.readingBody')}</T>
              <View>{data.articles.map((a) => <LinkRow key={a.url} external label={a.title} detail={a.summary} onPress={() => WebBrowser.openBrowserAsync(a.url)} />)}</View>
            </View>
          ) : <Notice title={t('news.noArticles')} body={t('news.noArticlesBody')} />
        ) : null}
      </ScrollView>
    </Page>
  );
}
