import { Suspense, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { T, pageScroll, useLater } from '@/components/ui';
import { money } from '@/i18n';
import { api, type Card, type News as Data } from '@/lib/api';
import { WHITE, strip } from '@/lib/colour';
import { useTheme } from '@/lib/store';
import { SEASON_TONES, familyOf, type Family } from '@/lib/theme';
import { useAsync } from '@/lib/useAsync';
import { Blotters, Bottle, ErrorNote, Note, knownSmells, lineOf, signOf, smellName, tintOf, useBarSpace, useMargin } from '@/look';
import { Furniture, inkOn } from '@/look/Furniture';
import { lazySheet } from '@/look/lazySheet';
import type { Opened } from '@/look/Magazine';
import { dayOf, topicOf } from '@/look/news';
import { fontsReady } from '@/shelf3d/fonts.js';

const POCKET = require('../../../assets/images/furniture/41-pocket.webp');
const PLATE = require('../../../assets/images/furniture/41-plate.webp');
const reader = () => import('@/look/Magazine');
const Magazine = lazySheet<{ opened: Opened }>('news.title', reader);

type Tab = 'releases' | 'popular' | 'reading';
type Item = Card & { date?: string };
type Article = Data['articles'][number];
// Each cover's name is printed in the letters of its smell family.
const MAST: Record<Family, string> = { fresh: 'League Gothic', floral: 'Oranienbaum', fruity: 'Abril Fatface', sweet: 'Bodoni Moda', warm: 'League Gothic', woody: 'Courier Prime' };
const TILT = ['-0.7deg', '0.5deg', '0.4deg', '-0.6deg', '-0.3deg', '0.7deg'];
const serif = (family: string) => `"${family}", Georgia, serif`;

/** The news rack of the shop: every new cologne is a magazine with its own cover, and the articles are papers. */
export default function News() {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets(), margin = useMargin(), bar = useBarSpace();
  const { look } = useTheme();
  const [tab, setTab] = useState<Tab>('releases');
  const [opened, setOpened] = useState<Opened | null>(null);
  const [, lettered] = useState(false);
  const { data, error, loading, reload } = useAsync(() => api.news(), 'news');
  const ink = inkOn(look);
  useEffect(() => { fontsReady().then(() => lettered(true)); reader().catch(() => undefined); }, []);

  const list: Item[] = (tab !== 'reading' && data?.[tab]) || [];
  const pairs = Array.from({ length: Math.ceil(list.length / 2) }, (_, i) => list.slice(i * 2, i * 2 + 2));
  /** The plate under a magazine: the day it arrived, or its place among the popular ones. Nothing when the day isn't known. */
  const plate = (item: Item, i: number) => (tab === 'popular' ? t('news.rank', { n: i + 1 }) : dayOf(item.date, i18n.language, 'short')?.full ?? '');

  return (
    <ScrollView {...pageScroll} style={{ backgroundColor: SEASON_TONES[look] }} contentContainerStyle={{ paddingBottom: bar, flexGrow: 1 }}>
      <View style={{ paddingTop: insets.top + 16, paddingHorizontal: margin, paddingBottom: 10, gap: 4 }}>
        <T v="title" accessibilityRole="header" style={{ color: ink }}>{t('news.title')}</T>
        <View accessibilityRole="tablist" style={styles.tabs}>
          {(['releases', 'popular', 'reading'] as const).map((value) => (
            <Pressable key={value} accessibilityRole="tab" aria-selected={tab === value} onPress={() => setTab(value)} style={[styles.tab, tab === value && { borderBottomColor: ink }]}>
              <T v="label" style={{ color: ink }}>{t(`news.${value}`)}</T>
            </Pressable>
          ))}
        </View>
        {data ? <T v="second" style={{ color: ink }}>{t(`news.${tab}Body`)}</T> : null}
      </View>
      {!data ? (error && !loading ? <View style={styles.sheet}><ErrorNote code={error} onRetry={reload} /></View> : <Coming />) : null}
      {pairs.map((pair, row) => (
        <Tier key={`${tab}-${pair[0].id}`} plates={pair.map((item, k) => plate(item, row * 2 + k))}>
          {pair.map((item, k) => <Cover key={item.id} item={item} tilt={TILT[(row * 2 + k) % TILT.length]} plate={plate(item, row * 2 + k)} onPress={() => setOpened({ item })} />)}
        </Tier>
      ))}
      {data && tab === 'reading' ? (
        data.articles.length ? data.articles.map((a, i) => (
          <Tier key={a.url} plates={[]}><Paper article={a} tilt={TILT[i % TILT.length]} onPress={() => setOpened({ article: a })} /></Tier>
        )) : <View style={styles.sheet}><Note title={t('news.noArticles')} body={t('news.noArticlesBody')} picture={<Blotters on={false} size={120} />} /></View>
      ) : null}
      {opened ? <Suspense fallback={null}><Magazine opened={opened} onClose={() => setOpened(null)} /></Suspense> : null}
    </ScrollView>
  );
}

/** One painted pocket of the rack: what stands in it, its front lip, and a brass plate for each. */
function Tier({ plates, children }: { plates: string[]; children: React.ReactNode }) {
  const { look } = useTheme();
  return (
    <View style={styles.tier}>
      <Furniture look={look} picture={POCKET} style={StyleSheet.absoluteFill} />
      <View style={styles.row}>{children}</View>
      <View aria-hidden style={styles.lip}><Furniture look={look} picture={POCKET} style={styles.lipPaint} /></View>
      <View aria-hidden style={styles.plates}>
        {plates.map((text, i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center' }}>
            {text ? <View style={styles.plate}><Furniture.Art source={PLATE} style={StyleSheet.absoluteFill} /><Text numberOfLines={1} style={styles.engraved}>{text}</Text></View> : null}
          </View>
        ))}
      </View>
    </View>
  );
}

function Cover({ item, tilt, plate, onPress }: { item: Item; tilt: string; plate: string; onPress: () => void }) {
  const width = (Math.min(useWindowDimensions().width, 500) - 28) / 2;
  const [ground, ink] = strip(tintOf(item)), family = familyOf(item.accords) ?? 'woody';
  const longest = Math.max(...item.name.split(/\s+/).map((w) => w.length));
  // Three lines must end above the price, so a long name is set smaller.
  const size = Math.min(item.name.length > 14 ? 28 : 42, Math.max(18, (width - 24) / (longest * 0.55)));
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={[item.name, lineOf(item), plate].filter(Boolean).join(', ')} onPress={onPress}
      style={(p) => [styles.cover, { backgroundColor: ground, transform: p.pressed ? [{ translateY: -10 }] : [{ rotate: tilt }] }]}>
      <Text numberOfLines={3} style={{ color: ink, fontFamily: serif(MAST[family]), fontSize: size, lineHeight: size * 1.04 }}>{item.name}</Text>
      <View style={styles.pictured}><Bottle item={item} height={150} /></View>
      <View style={styles.blurb}>
        {item.price != null ? <Text style={[styles.price, { color: ink }]}>{money(item.price)}</Text> : null}
        <T v="caption" bold numberOfLines={2} style={{ color: ink }}>{item.brand}</T>
        {knownSmells(item.accords, 2).map((a) => <T key={a} v="caption" numberOfLines={1} style={{ color: ink }}>{smellName(a)}</T>)}
      </View>
    </Pressable>
  );
}

function Paper({ article, tilt, onPress }: { article: Article; tilt: string; onPress: () => void }) {
  const { look } = useTheme();
  const topic = topicOf(`${article.title} ${article.summary}`);
  const bar = topic ? 'smell' in topic ? signOf(topic.smell)![0] : SEASON_TONES[topic.season] : SEASON_TONES[look];
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={article.title} onPress={onPress}
      style={(p) => [styles.cover, styles.paper, { transform: p.pressed ? [{ translateY: -10 }] : [{ rotate: tilt }] }]}>
      <View style={[styles.bar, { backgroundColor: bar }]} />
      <Text numberOfLines={4} style={styles.headline}>{article.title}</Text>
      {article.summary ? <T v="second" numberOfLines={4} style={styles.engraved}>{article.summary}</T> : null}
      <View aria-hidden style={styles.lines} />
    </Pressable>
  );
}

/** The rack while the news is on its way. */
function Coming() {
  const { t } = useTranslation();
  const late = useLater();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={t('common.loading')}>
      {late ? [0, 1].map((i) => <Tier key={i} plates={[]}>{null}</Tier>) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 22 },
  tab: { minHeight: 48, justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: 'transparent' },
  sheet: { backgroundColor: WHITE },
  tier: { height: 312, overflow: 'hidden' },
  row: { position: 'absolute', left: 10, right: 10, top: 24, height: 262, flexDirection: 'row', gap: 8, maxWidth: 500, alignSelf: 'center' },
  lip: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 57, overflow: 'hidden', pointerEvents: 'none', boxShadow: '0 -8px 18px rgba(0,0,0,0.28)' },
  lipPaint: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 312 },
  plates: { position: 'absolute', left: 10, right: 10, bottom: 10, height: 35, flexDirection: 'row', gap: 8, maxWidth: 500, alignSelf: 'center', pointerEvents: 'none' },
  plate: { width: 134, height: 35, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  engraved: { color: '#2A211C' },
  cover: { flex: 1, minWidth: 0, height: 262, paddingTop: 10, paddingHorizontal: 12, overflow: 'hidden', transformOrigin: 'bottom center', boxShadow: '0 0 9px rgba(0,0,0,0.5)' },
  pictured: { position: 'absolute', right: -18, bottom: 22, pointerEvents: 'none' },
  blurb: { position: 'absolute', left: 12, bottom: 46, width: '50%', gap: 3 },
  price: { fontFamily: serif('League Gothic'), fontSize: 30, lineHeight: 32 },
  paper: { backgroundColor: '#F3EFE6', gap: 8 },
  bar: { height: 8, marginTop: -10, marginHorizontal: -12, marginBottom: 6 },
  headline: { color: '#1B1A19', fontFamily: 'Georgia, serif', fontSize: 25, lineHeight: 29 },
  lines: { position: 'absolute', left: 12, right: 12, bottom: 60, height: 40, backgroundImage: 'repeating-linear-gradient(transparent 0 6px, rgba(27,26,25,.28) 6px 8px)' } as object,
});
