import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { ErrorNotice } from '@/components/states';
import { CologneRow, LinkRow, Notice, Page, RowsLoading, Segmented, T, contentStyle, pageScroll, readable } from '@/components/ui';
import { shortDate } from '@/i18n';
import { api, type Card } from '@/lib/api';
import { space } from '@/lib/theme';
import { useAsync } from '@/lib/useAsync';

type Tab = 'releases' | 'popular' | 'reading';

export default function News() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('releases');
  const { data, error, loading, reload } = useAsync(() => api.news(), 'news');
  const list: (Card & { date?: string })[] | null | undefined = tab === 'reading' ? null : data?.[tab];

  return (
    <Page>
      <ScrollView {...pageScroll} contentContainerStyle={[contentStyle, { paddingTop: space.l, paddingBottom: space.xxxl }]}>
        <View style={[readable, { gap: space.l }]}>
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
        {list ? (
          <View style={{ gap: space.s }}>
            <T tone="muted">{t(`news.${tab === 'releases' ? 'releasesBody' : 'popularBody'}`)}</T>
            <View>{list.map((c) => <CologneRow key={c.id} item={c} detail={c.date ? `${c.brand}, ${shortDate(c.date)}` : undefined} />)}</View>
          </View>
        ) : null}
        {data && tab === 'reading' ? (
          data.articles.length ? (
            <View style={{ gap: space.s }}>
              <T tone="muted">{t('news.readingBody')}</T>
              <View>{data.articles.map((a) => <LinkRow key={a.url} external label={a.title} detail={a.summary} href={a.url} />)}</View>
            </View>
          ) : <Notice title={t('news.noArticles')} body={t('news.noArticlesBody')} />
        ) : null}
        </View>
      </ScrollView>
    </Page>
  );
}
