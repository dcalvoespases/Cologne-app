import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '@/components/icons';
import { T, cologneHref, pageScroll, useLater } from '@/components/ui';
import { api, type Card, type News as Data } from '@/lib/api';
import { WHITE, strip, wallGround } from '@/lib/colour';
import { QUIET, SEASON_TONES } from '@/lib/theme';
import { useAsync } from '@/lib/useAsync';
import { Blotters, Bottle, Choice, ErrorNote, Note, Press, Sign, SmellStrip, Tree, Wall, lineOf, signOf, tintOf, useBarSpace, useMargin } from '@/look';
import { dayOf, topicOf } from '@/look/news';

type Tab = 'releases' | 'popular' | 'reading';
type Item = Card & { date?: string };

export default function News() {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets(), margin = useMargin(), bar = useBarSpace();
  const [tab, setTab] = useState<Tab>('releases');
  const { data, error, loading, reload } = useAsync(() => api.news(), 'news');
  const list: Item[] = (tab !== 'reading' && data?.[tab]) || [];

  /** The day it arrived, or its place among the popular ones; null when the day isn't known. */
  const mark = (item: Item, i: number, month?: 'long') => (tab === 'popular' ? { day: String(i + 1), month: '', full: '' } : dayOf(item.date, i18n.language, month));
  const label = (item: Item, i: number) => {
    const day = mark(item, i);
    return [item.name, lineOf(item), day && (tab === 'popular' ? t('news.rank', { n: day.day }) : t('news.arrived', { date: day.full }))].filter(Boolean).join(', ');
  };

  return (
    <ScrollView {...pageScroll} style={{ backgroundColor: WHITE }} contentContainerStyle={{ paddingBottom: bar }}>
      <View style={{ paddingTop: insets.top + 32, paddingHorizontal: margin, paddingBottom: 16, gap: 12 }}>
        <T v="title" accessibilityRole="header">{t('news.title')}</T>
        <Choice tabs label={t('news.title')} value={tab} onChange={setTab} options={(['releases', 'popular', 'reading'] as const).map((value) => ({ value, label: t(`news.${value}`) }))} />
        {data ? <T v="second" tone="muted">{t(`news.${tab}Body`)}</T> : null}
      </View>
      {!data ? (error && !loading ? <ErrorNote code={error} onRetry={reload} /> : <Coming />) : null}
      {list.length ? (
        <>
          <First item={list[0]} mark={mark(list[0], 0, 'long')} label={label(list[0], 0)} />
          <Wall items={list.slice(1)} label={(item, i) => label(item, i + 1)} extra={(item, i) => {
            const day = mark(item, i + 1);
            return day ? <View style={styles.day}><T v="count">{day.day}</T>{day.month ? <T bold>{day.month}</T> : null}</View> : null;
          }} />
        </>
      ) : null}
      {data && tab === 'reading' ? (
        data.articles.length ? data.articles.map((a) => <Article key={a.url} a={a} />)
          : <Note title={t('news.noArticles')} body={t('news.noArticlesBody')} picture={<Blotters on={false} size={120} />} />
      ) : null}
    </ScrollView>
  );
}

/** The newest, or the best known: its day as big as its bottle. */
function First({ item, mark, label }: { item: Item; mark: ReturnType<typeof dayOf>; label: string }) {
  const margin = useMargin(), { width } = useWindowDimensions();
  const line = lineOf(item), high = Math.min(260, width * 0.62);
  return (
    <Press href={cologneHref(item.id)} accessibilityLabel={label} style={{ backgroundColor: wallGround(tintOf(item)) }}>
      <View style={[styles.first, { paddingLeft: margin }]}>
        <View style={{ position: 'absolute', bottom: 0, right: Math.max(-6, width * 0.25 - 110) }}><Bottle item={item} height={high} blend /></View>
        <View style={{ width: '46%', maxWidth: 260, flexGrow: 1 }}>
          {mark ? <><T v="day" style={styles.number}>{mark.day}</T>{mark.month ? <T v="section">{mark.month}</T> : null}</> : null}
          <View style={{ flexGrow: 1, minHeight: 20 }} />
          <T v={item.name.length > 26 ? 'longName' : 'name'}>{item.name}</T>
          {line ? <T v="second" style={{ marginTop: 2 }}>{line}</T> : null}
        </View>
      </View>
      <SmellStrip words={item.accords} />
    </Press>
  );
}

/** An article: the first smell it names, else its season, else plain grey. */
function Article({ a }: { a: Data['articles'][number] }) {
  const margin = useMargin(), topic = topicOf(`${a.title} ${a.summary}`);
  const [ground, text] = strip(!topic ? QUIET : 'smell' in topic ? signOf(topic.smell)![0] : SEASON_TONES[topic.season]);
  return (
    <Press href={a.url} external accessibilityLabel={[a.title, a.summary].filter(Boolean).join(', ')} style={[styles.article, { backgroundColor: ground, paddingLeft: margin }]}>
      {topic ? 'smell' in topic ? <Sign word={topic.smell} size={96} style={styles.sign} /> : <Tree season={topic.season} width={74} height={100} style={styles.tree} /> : null}
      <View style={styles.out}><Icon name="external" color={text} size={20} /></View>
      <T v="section" numberOfLines={3} style={{ color: text }}>{a.title}</T>
      {a.summary ? <T v="second" numberOfLines={3} style={{ color: text }}>{a.summary}</T> : null}
    </Press>
  );
}

/** The blocks that are on their way, in their final sizes. */
function Coming() {
  const { t } = useTranslation();
  const late = useLater(), ground = late ? QUIET : WHITE;
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={t('common.loading')}>
      <View style={{ height: 330, backgroundColor: ground }} />
      <View style={{ flexDirection: 'row', gap: 2, marginTop: 2 }}><View style={[styles.coming, { backgroundColor: ground }]} /><View style={[styles.coming, { backgroundColor: ground }]} /></View>
    </View>
  );
}

const styles = StyleSheet.create({
  day: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 6, marginBottom: 4 },
  first: { minHeight: 290, paddingTop: 24, paddingBottom: 16 },
  number: { marginLeft: -6, marginBottom: 6 },
  article: { minHeight: 132, paddingTop: 16, paddingBottom: 16, paddingRight: 112, gap: 4 },
  sign: { position: 'absolute', right: -4, bottom: -12 },
  tree: { position: 'absolute', right: 8, bottom: -6 },
  out: { position: 'absolute', right: 16, top: 16 },
  coming: { flex: 1, height: 250 },
});
