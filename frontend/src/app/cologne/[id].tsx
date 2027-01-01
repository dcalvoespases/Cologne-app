import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { Suspense, lazy, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, ScrollView, StyleSheet, View, useWindowDimensions, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton, NumberField, Page, T, UndoButton, pageScroll, useLater } from '@/components/ui';
import { api, type Card, type Cologne } from '@/lib/api';
import { WHITE, heroGround, strip } from '@/lib/colour';
import { useStore, type Entry, type Status } from '@/lib/store';
import { QUIET } from '@/lib/theme';
import { useAsync } from '@/lib/useAsync';
import { partNow } from '@/lib/wear';
import { Blotters, ErrorNote, LookButton, Note, Panel, tintOf, useMargin } from '@/look';
import { Stand } from '@/look/Scene';

// Their own files: what is under the panel, and the options with the form to change it, come after the start.
const more = () => import('@/look/CologneMore'), menu = () => import('@/look/CologneMenu');
// Neither here nor on the server any more (no connection, or a newer version since): said, and starting again gets the new one.
const Lost = { default: () => <ErrorNote code="offline" onRetry={Platform.OS === 'web' ? () => window.location.reload() : undefined} /> };
const More = lazy<typeof import('@/look/CologneMore').default>(() => more().catch(() => Lost)), Menu = lazy<typeof import('@/look/CologneMenu').default>(() => menu().catch(() => Lost));

export default function CologneScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { entries, cards } = useStore();
  // Asked again when its search ends or its name changes, so everything under the panel follows.
  const live = cards[id];
  const { data, error, loading, reload } = useAsync(() => api.get(id), [id, live?.lookup?.state, live?.name, live?.brand].join('|'));
  const kept = entries[id];
  // Kept after a removal too: without a connection the page and its Undo must stay.
  const [known, setKnown] = useState<Card | null>(null);
  if (kept && known?.id !== id) setKnown(kept.snapshot);
  // One of mine shows at once with what this device knows about it, and stays so while the server can't be reached.
  const whole = data?.id === id ? data : null;
  const shown = whole ?? (error !== 'not_found' && known?.id === id ? fromCard(kept?.snapshot ?? known) : null);
  useEffect(() => { api.event(id, 'view'); }, [id]);
  useEffect(() => { for (const part of [more, menu]) part().catch(() => undefined); }, []);
  // The page shows straight away; verified notes swap in quietly once the server has them.
  useEffect(() => {
    if (!whole?.enriching) return;
    const timer = setTimeout(reload, 2500);
    return () => clearTimeout(timer);
  }, [whole, reload]);

  // What is under the panel waits a moment for the server's record, so it doesn't move when that comes.
  const late = useLater(1200);

  if (shown) return <Page top={false} enter><Detail key={id} c={shown} whole={!!whole} settled={!!whole || !!error || late} error={error} loading={loading} reload={reload} /></Page>;
  return (
    <Page enter>
      <Back />
      {loading ? <Coming /> : error === 'not_found'
        ? <Note title={t('cologne.notFound')} body={t('cologne.notFoundBody')} picture={<Blotters on={false} size={120} />} action={<LookButton label={t('tabs.browse')} onPress={() => router.replace('/browse')} />} />
        : error ? <ErrorNote code={error} onRetry={reload} /> : null}
    </Page>
  );
}

const Back = ({ color }: { color?: string }) => {
  const { t } = useTranslation();
  return <View style={styles.back}><IconButton icon="back" color={color} label={t('common.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} /></View>;
};

/** Height of the picture: about half the screen, 300 to 480 px. */
const useTall = () => Math.round(Math.min(480, Math.max(300, useWindowDimensions().height * 0.525)));

/** The page's shape while it loads, still, after 200 ms. */
function Coming() {
  const { t } = useTranslation();
  const tall = useTall();
  if (!useLater()) return null;
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={t('common.loading')} style={{ gap: 68 }}>
      <View style={{ height: tall - 56, backgroundColor: QUIET }} />
      <View style={{ height: 96, backgroundColor: QUIET }} />
    </View>
  );
}

/** The page from the short record kept on the device, for when the server can't be reached. */
const fromCard = (card: Card): Cologne => ({
  ...card, perfumer: null, gender: null, top: [], heart: [], base: [], time: null, occasions: [], longevity: null, projection: null, sizes: [],
  reputation: null, description: null, family: null, notesSource: 'curated', source: 'curated', scentoUrl: null, officialUrl: null,
  original: null, clones: [], similar: [], buy: [],
});

/** `whole`: the server's record, not only what the phone keeps. */
function Detail({ c, whole, settled, error, loading, reload }: { c: Cologne; whole: boolean; settled: boolean; error: string | null; loading: boolean; reload: () => void }) {
  const { t } = useTranslation();
  const { entries, cards, setStatus, update, restore, now } = useStore();
  const insets = useSafeAreaInsets(), window = useWindowDimensions();
  const wide = window.width >= 900, height = useTall() + insets.top;
  const margin = useMargin(), entry = entries[c.id];
  // What was just removed, whole, so Undo can put it back exactly as it was.
  const [gone, setGone] = useState<Entry | null>(null);
  const [options, setOptions] = useState(false);

  const toggle = (s: Status) => {
    const next = entry?.status === s ? null : s;
    setGone(!next && entry ? entry : null);
    setStatus(c, next);
    if (next && next !== 'owned') api.event(c.id, 'save');
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  };
  const owned = entry?.status === 'owned', kept = !!entry && !owned, planned = entry?.status === 'wishlist';
  const item = { ...c, ...cards[c.id] };
  const [ground, ink] = strip(heroGround(tintOf(item)));

  return (
    <ScrollView {...pageScroll} style={{ backgroundColor: WHITE }} contentContainerStyle={[{ paddingBottom: 48 + insets.bottom }, wide && styles.sides]}>
      {/* From 900 px the bottle stays at the left while the rest scrolls beside it. */}
      <View style={[{ height, backgroundColor: ground, paddingTop: insets.top + 12 }, wide && ({ width: '45%', height: window.height, ...(Platform.OS === 'web' ? { position: 'sticky', top: 0 } : null) } as ViewStyle)]}>
        <View style={styles.stand}><Stand item={item} box={owned} height={Math.min(height - insets.top - 44, 560)} floor={wide ? 64 : 12} blend /></View>
        <View style={styles.bar}>
          <Back color={ink} />
          {owned ? <IconButton icon="more" color={ink} label={t('common.options')} onPress={() => setOptions(true)} /> : null}
        </View>
      </View>

      <View style={wide ? styles.side : styles.panel}>
        <Panel item={c} part={partNow(now)} level={1}>
          {owned ? null : gone && !entry ? (
            <View style={styles.line} accessibilityLiveRegion="polite">
              <T bold style={styles.grow}>{t(gone.status === 'owned' ? 'cologne.removedOwned' : 'cologne.removedSaved')}</T>
              <UndoButton onPress={() => { restore(gone); setGone(null); }} />
            </View>
          ) : (
            <>
              <View style={styles.line}>
                <LookButton style={styles.grow} label={t('cologne.own')} onPress={() => toggle('owned')} />
                <LookButton kind="outline" style={styles.grow} icon={kept ? 'check' : undefined} label={t(kept ? 'cologne.saved' : 'cologne.save')} a11yLabel={kept ? t('cologne.unsave') : undefined} onPress={() => toggle(kept ? entry.status : 'saved')} />
              </View>
              {kept ? <LookButton kind="quiet" label={t(planned ? 'cologne.unplan' : 'cologne.plan')} onPress={() => toggle(planned ? 'saved' : 'wishlist')} /> : null}
              {planned ? // An emptied box means no price yet, not the catalog's.
                <NumberField label={t('cologne.wishPrice')} value={entry.wishPrice === null ? undefined : entry.wishPrice ?? c.price ?? undefined} onChange={(v) => update(c.id, { wishPrice: v ?? null })} /> : null}
            </>
          )}
        </Panel>
        {error && !whole ? <View style={[styles.line, { paddingHorizontal: margin }]}><T style={styles.grow}>{t('cologne.unavailable')}</T><LookButton kind="outline" label={t('common.retry')} busy={loading} onPress={reload} /></View> : null}
        {settled ? <Suspense fallback={null}><More c={{ ...c, own: item.own }} whole={whole} /></Suspense> : null}
      </View>
      {options ? <Suspense fallback={null}><Menu item={item} onClose={() => setOptions(false)} onRemove={() => toggle('owned')} /></Suspense> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  back: { paddingLeft: 6, alignSelf: 'flex-start' },
  bar: { flexDirection: 'row', justifyContent: 'space-between', paddingRight: 6 },
  stand: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
  sides: { flexDirection: 'row', alignItems: 'flex-start' },
  side: { flex: 1, minWidth: 0 },
  panel: { backgroundColor: WHITE, borderTopLeftRadius: 12, borderTopRightRadius: 12, marginTop: -12, overflow: 'hidden' },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  grow: { flexGrow: 1, flexShrink: 1, flexBasis: 140 },
});
