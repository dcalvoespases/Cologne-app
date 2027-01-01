import { router, type Href } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '@/components/icons';
import { ShelfView } from '@/components/ShelfView';
import { IconButton, T, cologneHref, linkProps, pageScroll } from '@/components/ui';
import { money } from '@/i18n';
import { api, type Card, type Insights } from '@/lib/api';
import { INK, WHITE, groundTone, strip } from '@/lib/colour';
import { useStore, useTheme, type Entry } from '@/lib/store';
import { NEUTRAL, QUIET, SEASON_TONES, type Season } from '@/lib/theme';
import { useAsync } from '@/lib/useAsync';
import { partNow } from '@/lib/wear';
import { ErrorNote, FlaskArt, LookButton, Note, Panel, Press, Row, SmellBlocks, Tree, Wall, WallComing, knownSmells, lineOf, useBarSpace, useMargin } from '@/look';
import { PriceColumns } from '@/look/PriceColumns';
import { WORDS_FIT } from '@/look/press';
import { YEAR } from '@/look/words';
import { inOrder } from '@/shelf3d/data';

type View_ = 'mine' | 'saved' | 'taste';

export default function Collection() {
  const { t } = useTranslation();
  const { season, look } = useTheme();
  const insets = useSafeAreaInsets(), margin = useMargin(), bar = useBarSpace();
  const { entries, ids, ready, now } = useStore();
  const [view, setView] = useState<View_>('mine');
  const [open, setOpen] = useState<string | null>(null);
  const [tone, setTone] = useState<'light' | 'dark'>(() => (strip(SEASON_TONES[look])[1] === INK ? 'light' : 'dark'));
  const [top, setTop] = useState(insets.top + 64);
  const owned = inOrder(entries), saved = Object.values(entries).filter((e) => e.status !== 'owned').sort((a, b) => b.addedAt.localeCompare(a.addedAt));
  const mine = ids('owned'), kept = [...ids('saved'), ...ids('wishlist')];
  const insights = useAsync(() => api.insights(mine, kept, season), `${mine.join()}|${kept.join()}|${season}`);
  // One removed on its page isn't out any more.
  const out = open && entries[open]?.status === 'owned' ? open : null, item = out && entries[out].snapshot;
  const ink = view === 'mine' && tone === 'dark' ? WHITE : INK;
  useBackStep('bottle', !!out, () => setOpen(null));
  useBackStep('taste', view === 'taste', () => setView('mine'));

  return (
    <View style={{ flex: 1, backgroundColor: WHITE }}>
      {ready ? (
        <ShelfView entries={owned} shown={view === 'mine'} top={top} openId={out} onOpen={setOpen} onTone={setTone}
          panel={item ? <Panel item={item} part={partNow(now)} onClose={() => setOpen(null)}>
            <LookButton kind="quiet" label={t('panel.all')} onPress={() => router.push(cologneHref(item.id) as Href)} />
          </Panel> : null} />
      ) : null}
      {ready && view === 'mine' && !owned.length ? (
        <View pointerEvents="box-none" style={[styles.empty, { paddingTop: top, paddingBottom: bar, paddingHorizontal: margin }]}>
          <T v="title" accessibilityRole="header" style={{ color: ink }}>{t('collection.emptyOwned')}</T>
          <T style={{ color: ink }}>{t('collection.emptyOwnedBody')}</T>
          <LookButton kind="outline" icon="camera" label={t('home.identify')} onPress={() => router.push('/identify')} style={styles.identify} />
        </View>
      ) : null}
      {view !== 'mine' ? (
        <ScrollView key={view} {...pageScroll} contentContainerStyle={{ paddingTop: top, paddingBottom: bar + 24 }}>
          {view === 'saved' ? <Saved list={saved} dupes={insights.data?.dupes ?? []} />
            : insights.data ? <Taste data={insights.data} /> : insights.error ? <ErrorNote code={insights.error} onRetry={insights.reload} /> : <WallComing />}
        </ScrollView>
      ) : null}

      {out ? null : (
        <View onLayout={(e) => setTop(Math.round(e.nativeEvent.layout.height))} pointerEvents="box-none"
          style={[styles.head, { paddingTop: insets.top + 8, paddingLeft: view === 'taste' ? 6 : margin, paddingRight: margin }, view !== 'mine' && { backgroundColor: WHITE }]}>
          {view === 'taste' ? (
            <>
              <IconButton icon="back" label={t('common.back')} onPress={() => setView('mine')} />
              <T v="name" accessibilityRole="header" style={styles.grow}>{t('collection.profile')}</T>
            </>
          ) : (
            <>
              <View accessibilityRole="tablist" accessibilityLabel={t('collection.title')} style={styles.tabs}>
                {([['mine', 'owned', owned], ['saved', 'saved', saved]] as const).map(([v, word, list]) => (
                  <Pressable key={v} accessibilityRole="tab" aria-selected={view === v} onPress={() => setView(v)} style={styles.tab}>
                    <T v="name" style={{ color: ink, opacity: view === v ? 1 : 0.72 }}>{t(`collection.${word}`)} {list.length}</T>
                  </Pressable>
                ))}
              </View>
              {owned.length ? (
                <Pressable accessibilityRole="button" onPress={() => setView('taste')} style={styles.tab}><T v="label" style={{ color: ink }}>{t('collection.profile')}</T></Pressable>
              ) : null}
            </>
          )}
        </View>
      )}
    </View>
  );
}

/** While `on`, the browser's Back turns it off (`off`) instead of leaving the page. */
function useBackStep(name: string, on: boolean, off: () => void) {
  useEffect(() => {
    if (Platform.OS !== 'web' || !on) return;
    const ours = () => window.history.state?.step === name;
    let gone = false;
    // Coming back from a page that was opened meanwhile isn't a Back on this one.
    const back = () => { if (!ours()) { gone = true; off(); } };
    window.history.pushState({ ...window.history.state, step: name }, '');
    window.addEventListener('popstate', back);
    return () => { window.removeEventListener('popstate', back); if (!gone && ours()) window.history.back(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, on]);
}

function Title({ text, children }: { text: string; children?: ReactNode }) {
  return <View style={[styles.title, { paddingHorizontal: useMargin() }]}><T v="section" accessibilityRole="header">{text}</T>{children}</View>;
}

function Saved({ list, dupes }: { list: Entry[]; dupes: Insights['dupes'] }) {
  const { t } = useTranslation();
  const plans = new Map(list.filter((e) => e.status === 'wishlist').map((e) => [e.id, e]));
  if (!list.length) {
    return <Note title={t('collection.emptySaved')} body={t('collection.emptySavedBody')} picture={<FlaskArt shape="slab" height={130} level={0} style={{ marginRight: 24, marginBottom: 14 }} />}
      action={<LookButton label={t('tabs.browse')} onPress={() => router.push('/browse')} />} />;
  }
  // Each saved one that has cheaper versions, next to up to two of them.
  const pairs = list.map((e) => [e.snapshot, ...dupes.filter((d) => d.originalId === e.id).slice(0, 2).map((d) => d.cologne)]).filter((x) => x.length > 1).slice(0, 4);
  const planned = (item: Card) => (plans.has(item.id) ? t('collection.planned') : '');
  return (
    <>
      {plans.size ? <Budget total={[...plans.values()].reduce((s, e) => s + (e.wishPrice === null ? 0 : e.wishPrice ?? e.snapshot.price ?? 0), 0)} /> : null}
      <Wall items={list.map((e) => e.snapshot)} label={(item) => [item.name, lineOf(item), planned(item)].filter(Boolean).join(', ')}
        extra={(item) => (plans.has(item.id) ? <T v="caption" bold style={styles.plan}>{planned(item)}</T> : null)} />
      {pairs.length ? <Title text={t('collection.cheaper')} /> : null}
      {pairs.map((items) => (
        <View key={items[0].id} style={styles.pair}>
          {items.every((x) => x.price != null) ? <PriceColumns items={items} />
            : items.slice(1).map((x) => <Row key={x.id} item={x} line={t('collection.cheaperOf', { name: items[0].name })} />)}
        </View>
      ))}
    </>
  );
}

/** What the planned ones add up to: a block that fills up to the limit from Settings. */
function Budget({ total }: { total: number }) {
  const { t } = useTranslation();
  const margin = useMargin();
  const cap = useStore().settings.spendingCap, over = cap != null && total > cap;
  const [width, setWidth] = useState(0);
  // 0 is a limit too.
  const full = cap == null ? 0 : over ? 1 : cap ? total / cap : 0;
  const amounts = (color: string) => <T v="section" style={{ color }}>{cap == null ? money(total) : t('collection.spendingOf', { total: money(total), cap: money(cap) })}</T>;
  return (
    <>
      <Title text={t('collection.spending')} />
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={[styles.budget, { paddingHorizontal: margin }]}>
        {amounts(INK)}
        {/* The same words in white, seen only where the block is full. */}
        <View aria-hidden style={[styles.full, { width: full * width, backgroundColor: over ? '#A3243F' : INK }]}>
          <View style={[styles.again, { width, paddingHorizontal: margin }]}>{amounts(WHITE)}</View>
        </View>
      </View>
      <T bold={over} style={{ paddingHorizontal: margin, paddingTop: 8, paddingBottom: 20 }}>
        {cap == null ? t('collection.spendingNoCap', { total: money(total) }) : over ? t('collection.spendingOver', { amount: money(total - cap) }) : t('collection.spendingLeft', { amount: money(cap - total) })}
      </T>
    </>
  );
}

function Taste({ data: { profile, gaps } }: { data: Insights }) {
  const { t } = useTranslation();
  const margin = useMargin(), { expert } = useStore().settings, wide = useWindowDimensions().width >= 700;
  const smells = profile.accords.map((a) => a.name);
  return (
    <>
      <Title text={t('collection.goFor')} />
      {knownSmells(smells).length ? <SmellBlocks words={smells} /> : <T style={{ paddingHorizontal: margin }}>{t('collection.noTaste')}</T>}
      {expert && profile.notes.length ? (
        <T style={{ paddingHorizontal: margin, paddingTop: 12 }}>{t('collection.profileNotes', { notes: profile.notes.slice(0, 5).map((n) => n.name.toLowerCase()).join(', ') })}</T>
      ) : null}

      <Title text={t('collection.gaps')} />
      <View style={styles.seasons}>
        {YEAR.map((s, i) => <SeasonBlock key={s} season={s} gap={gaps.seasons.find((g) => g.season === s)} edge={wide ? !i : !(i % 2)} width={wide ? '25%' : '50%'} />)}
      </View>

      {expert ? (
        <>
          <Title text={t('collection.occasions')} />
          {gaps.occasions.map((g) => (
            <View key={g.occasion} style={[styles.occasion, { paddingHorizontal: margin }]}>
              <T bold style={styles.grow}>{t(`occasion.${g.occasion}`)}</T>
              {g.owned.length ? <><Icon name="check" color={INK} size={20} /><T>{t('collection.covered')}</T></>
                : g.suggestion ? <Pressable {...linkProps(cologneHref(g.suggestion.id))} style={styles.link}><T v="label" style={styles.underlined}>{t('collection.try', { name: g.suggestion.name })}</T></Pressable>
                : <T tone="muted">{t('collection.noneYet')}</T>}
            </View>
          ))}
        </>
      ) : null}
    </>
  );
}

/** How many of yours suit a season, on that season's colour. With none, a grey tree and one to try, which the block opens. */
function SeasonBlock({ season, gap, edge, width }: { season: Season; gap?: Insights['gaps']['seasons'][number]; edge: boolean; width: '25%' | '50%' }) {
  const { t } = useTranslation();
  const margin = useMargin(), n = gap?.owned.length ?? 0, hint = n ? null : gap?.suggestion;
  const words = n ? t('collection.yours', { count: n }) : t('collection.noneYet'), hinted = hint ? t('collection.try', { name: hint.name }) : '';
  const style = [styles.season, WORDS_FIT, { width, paddingLeft: edge ? margin : 16, backgroundColor: n ? groundTone(SEASON_TONES[season], 0.85) : QUIET }];
  const inside = (
    <>
      <Tree season={season} on={n > 0} width={70} height={94} style={styles.tree} />
      <T v="label">{t(`season.${season}`)}</T>
      {n ? <T v="count" style={{ marginTop: 6 }}>{n}</T> : <T v="caption">{words}</T>}
      {hinted ? <T v="label" style={[styles.underlined, styles.hint]}>{hinted}</T> : null}
    </>
  );
  const label = [t(`season.${season}`), words, hinted].filter(Boolean).join(', ');
  return hint ? <Press href={cologneHref(hint.id)} accessibilityLabel={label} style={style}>{inside}</Press> : <View accessible accessibilityLabel={label} style={style}>{inside}</View>;
}

const styles = StyleSheet.create({
  head: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 12, paddingBottom: 4 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16 },
  tab: { minHeight: 48, justifyContent: 'center' },
  grow: { flex: 1 },
  empty: { ...StyleSheet.absoluteFill, justifyContent: 'center', gap: 8 },
  identify: { alignSelf: 'flex-start', marginTop: 8 },
  title: { paddingTop: 28, paddingBottom: 12 },
  plan: { alignSelf: 'flex-start', backgroundColor: WHITE, color: INK, paddingHorizontal: 8, paddingVertical: 3, marginBottom: 6 },
  pair: { marginBottom: 24 },
  budget: { minHeight: 96, justifyContent: 'center', backgroundColor: QUIET },
  full: { position: 'absolute', left: 0, top: 0, bottom: 0, overflow: 'hidden' },
  again: { flex: 1, justifyContent: 'center' },
  seasons: { flexDirection: 'row', flexWrap: 'wrap' },
  season: { minHeight: 150, paddingTop: 14, paddingRight: 12, paddingBottom: 12, overflow: 'hidden' },
  tree: { position: 'absolute', right: 4, bottom: -8 },
  hint: { marginTop: 'auto', paddingRight: 72 },
  occasion: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, borderColor: NEUTRAL.line },
  link: { minHeight: 48, justifyContent: 'center', flexShrink: 1 },
  underlined: { textDecorationLine: 'underline' },
});
