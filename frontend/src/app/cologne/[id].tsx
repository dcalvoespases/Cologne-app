import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import Animated, { useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { Drydown } from '@/components/drydown';
import { ErrorNotice } from '@/components/states';
import { Button, CologneRow, Loading, Notice, NumberField, Page, Picture, Section, Stat, Swatch, T, TextLink, contentStyle } from '@/components/ui';
import { money, shortDate } from '@/i18n';
import { api, type Cologne } from '@/lib/api';
import { useStore, useTheme, type Status } from '@/lib/store';
import { radius, space, type } from '@/lib/theme';
import { useAsync } from '@/lib/useAsync';

export default function CologneScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { data, error, loading, reload } = useAsync(() => api.get(id), `${id}`);
  useEffect(() => { api.event(id, 'view'); }, [id]);
  // The page shows straight away; verified notes swap in quietly once the server has them.
  useEffect(() => {
    if (!data?.enriching) return;
    const timer = setTimeout(reload, 2500);
    return () => clearTimeout(timer);
  }, [data, reload]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <Page enter>
      <View style={[contentStyle, { paddingTop: space.s }]}>
        <View style={{ alignSelf: 'flex-start' }}><Button kind="quiet" label={`← ${t('common.back')}`} onPress={back} /></View>
      </View>
      {loading && !data ? <Loading /> : null}
      {error === 'not_found' ? <View style={contentStyle}><Notice title={t('cologne.notFound')} /></View> : null}
      {error && error !== 'not_found' && !data ? <View style={contentStyle}><ErrorNotice code={error} onRetry={reload} /></View> : null}
      {data ? <Detail c={data} /> : null}
    </Page>
  );
}

function Detail({ c: col }: { c: Cologne }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const { entries, setStatus, update } = useStore();
  const entry = entries[col.id];
  const scrollY = useSharedValue(0);
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const onScroll = useAnimatedScrollHandler((e) => { scrollY.value = e.contentOffset.y; });
  const [drydownY, setDrydownY] = useState(0);
  const buyY = useRef(0);

  const toggle = (s: Status) => {
    const next = entry?.status === s ? null : s;
    setStatus(col, next);
    if (next && next !== 'owned') api.event(col.id, 'save');
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  };

  const meta = [col.concentration, col.year, col.perfumer ? t('cologne.perfumer', { name: col.perfumer }) : null].filter(Boolean).join(' · ');
  const [best, ...rest] = col.seasons;
  const saving = col.original?.price && col.price ? col.original.price - col.price : 0;
  const hasNotes = col.top.length + col.heart.length + col.base.length > 0;

  return (
    <Animated.ScrollView ref={scrollRef} onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={[contentStyle, { paddingBottom: space.xxxl * 2 }]}>
      <View style={styles.head}>
        <Picture item={col} size={120} />
        <View style={{ flex: 1, minWidth: 180, gap: space.s }}>
          <T v="small" tone="muted">{col.brand}</T>
          <T v="title" accessibilityRole="header">{col.name}</T>
          {meta ? <T v="small" tone="muted">{meta}</T> : null}
          {col.officialUrl ? <TextLink label={`${t('cologne.official')} ↗`} onPress={() => WebBrowser.openBrowserAsync(col.officialUrl!)} /> : null}
        </View>
      </View>

      {col.accords.length ? (
        <View style={{ marginTop: space.xl, gap: space.s }}>
          <Swatch accords={col.accords} />
          <T v="small" tone="muted">{col.accords.join(', ')}</T>
        </View>
      ) : null}

      {col.original ? (
        <View style={[styles.cloneBox, { backgroundColor: c.accentSoft }]}>
          <TextLink label={t('cologne.cloneOf', { name: col.original.name, brand: col.original.brand })} href={`/cologne/${col.original.id}`} />
          {saving > 0 ? <T v="small">{t('cologne.saves', { price: money(saving) })}</T> : null}
          <T v="small" tone="muted">{t('cologne.cloneNote')}</T>
        </View>
      ) : null}

      {col.kind === 'clone' && !col.original ? <T v="small" tone="muted" style={{ marginTop: space.xl }}>{t('cologne.cloneUnknown', { brand: col.brand })}</T> : null}

      <View style={styles.actions}>
        <Toggle on={entry?.status === 'owned'} label={t(entry?.status === 'owned' ? 'cologne.owned' : 'cologne.own')} onPress={() => toggle('owned')} />
        <Toggle on={entry?.status === 'saved'} label={t(entry?.status === 'saved' ? 'cologne.saved' : 'cologne.save')} onPress={() => toggle('saved')} />
        <Toggle on={entry?.status === 'wishlist'} label={t(entry?.status === 'wishlist' ? 'cologne.wished' : 'cologne.wish')} onPress={() => toggle('wishlist')} />
        <Button kind="quiet" label={t('cologne.buy')} onPress={() => scrollRef.current?.scrollTo({ y: buyY.current, animated: true })} />
      </View>

      {entry?.status === 'owned' ? <MyBottle id={col.id} /> : null}
      {entry?.status === 'wishlist' ? (
        <View style={{ marginTop: space.xl }}>
          <NumberField label={t('cologne.wishPrice')} value={entry.wishPrice ?? col.price ?? undefined} onChange={(v) => update(col.id, { wishPrice: v })} />
        </View>
      ) : null}

      {hasNotes ? (
        <View onLayout={(e) => setDrydownY(e.nativeEvent.layout.y)}>
          <Section title={t('cologne.drydown')}>
            <Drydown scrollY={scrollY} originY={drydownY} top={col.top} heart={col.heart} base={col.base} />
            <T v="small" tone="muted" style={{ marginTop: space.l }}>{t({ scento: 'cologne.notesVerified', brand: 'cologne.notesBrand', curated: 'cologne.notesCurated' }[col.notesSource])}</T>
          </Section>
        </View>
      ) : null}

      {col.seasons.length || col.time || col.occasions.length ? (
        <Section title={t('cologne.wear')}>
          {best ? <T v="heading">{t('cologne.bestIn', { when: t(`season.in.${best}`) })}</T> : null}
          {rest.length ? <T tone="muted">{t('cologne.alsoIn', { seasons: rest.map((s) => t(`season.in.${s}`)).join(', ') })}</T> : null}
          {col.time ? <T tone="muted">{t(`time.${col.time}`)}</T> : null}
          {col.occasions.length ? <T tone="muted">{col.occasions.map((o) => t(`occasion.${o}`)).join(', ')}</T> : null}
        </Section>
      ) : null}

      {col.longevity || col.projection ? (
        <Section title={t('cologne.performance')}>
          <View style={{ flexDirection: 'row', gap: space.xl }}>
            {col.longevity ? <Stat value={`${col.longevity}/5`} label={t('cologne.longevity')} /> : null}
            {col.projection ? <Stat value={`${col.projection}/5`} label={t('cologne.projection')} /> : null}
          </View>
        </Section>
      ) : null}

      <View onLayout={(e) => { buyY.current = e.nativeEvent.layout.y; }}>
        <Section title={t('cologne.price')}>
          {col.price ? <Stat value={money(col.price)} label={col.size ? t('cologne.approx', { size: col.size }) : t('cologne.approxAny')} /> : null}
          {col.sizes.length ? <T v="small" tone="muted">{t('cologne.sizes', { sizes: col.sizes.join(' · ') })}</T> : null}
          <View>
            {col.buy.map((b) => (
              <Pressable key={b.name} accessibilityRole="link" accessibilityLabel={`${t('cologne.buy')}: ${b.name}`}
                onPress={() => WebBrowser.openBrowserAsync(b.url)} style={({ pressed }) => [styles.link, pressed && { opacity: 0.6 }]}>
                <T>{b.name}</T><T tone="accent">↗</T>
              </Pressable>
            ))}
          </View>
        </Section>
      </View>

      {col.reputation || col.description ? (
        <Section title={t('cologne.opinion')}>
          {col.reputation ? <View style={{ gap: space.xs }}><T>{col.reputation}</T><T v="small" tone="muted">{t('cologne.curatedOpinion')}</T></View> : null}
          {col.description ? <View style={{ gap: space.xs, marginTop: space.m }}><T>{col.description}</T><T v="small" tone="muted">{t('cologne.fromScento')}</T></View> : null}
        </Section>
      ) : null}

      {col.clones.length ? (
        <Section title={t('cologne.clones')}>
          <T v="small" tone="muted">{t('cologne.clonesBody')}</T>
          <View>
            {col.clones.map((x) => (
              <CologneRow key={x.id} item={x} detail={col.price && x.price ? t('cologne.cheaperBy', { price: money(col.price - x.price) }) : undefined} />
            ))}
          </View>
        </Section>
      ) : null}

      {col.similar.length ? (
        <Section title={t('cologne.similar')}>
          <View>
            {col.similar.map((x) => (
              <CologneRow key={x.id} item={x} detail={x.shared.length ? t('cologne.shares', { notes: x.shared.join(', ').toLowerCase() }) : undefined} />
            ))}
          </View>
        </Section>
      ) : null}

      {col.scentoUrl ? <View style={{ marginTop: space.xxl }}><TextLink label={t('cologne.openScento')} onPress={() => WebBrowser.openBrowserAsync(col.scentoUrl!)} /></View> : null}
    </Animated.ScrollView>
  );
}

/** Toggle with a short settle when it turns on: the one state change people repeat often enough to feel. */
function Toggle({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  const { c } = useTheme();
  const reduce = useReducedMotion();
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Animated.View style={style}>
      <Pressable
        accessibilityRole="switch"
        accessibilityState={{ checked: on }}
        accessibilityLabel={label}
        onPress={() => {
          if (!reduce && !on) scale.set(withSequence(withTiming(1.06, { duration: 110 }), withTiming(1, { duration: 160 })));
          onPress();
        }}
        style={[styles.toggle, { backgroundColor: on ? c.ink : 'transparent', borderColor: on ? c.ink : c.line }]}>
        <T v="small" style={{ color: on ? c.bg : c.ink, fontSize: 14 }} numberOfLines={1}>{label}</T>
      </Pressable>
    </Animated.View>
  );
}

function MyBottle({ id }: { id: string }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const { entries, update } = useStore();
  const e = entries[id];
  const today = new Date().toISOString().slice(0, 10);
  const woreToday = e.lastWorn?.slice(0, 10) === today;
  return (
    <Section title={t('cologne.mine')}>
      <View style={{ gap: space.s }}>
        <T v="small" tone="muted">{t('cologne.rating')}</T>
        <View style={{ flexDirection: 'row', gap: space.s }}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable key={n} accessibilityRole="button" accessibilityLabel={t('cologne.rate', { n })} accessibilityState={{ selected: e.rating === n }}
              onPress={() => update(id, { rating: e.rating === n ? undefined : n })}
              style={[styles.rate, { borderColor: (e.rating ?? 0) >= n ? c.accent : c.line, backgroundColor: (e.rating ?? 0) >= n ? c.accentSoft : 'transparent' }]}>
              <T v="heading" tone={(e.rating ?? 0) >= n ? 'accent' : 'muted'}>{n}</T>
            </Pressable>
          ))}
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: space.m, flexWrap: 'wrap' }}>
        <Button kind="secondary" label={t('cologne.wore')} disabled={woreToday}
          onPress={() => update(id, { wornCount: (e.wornCount ?? 0) + 1, lastWorn: new Date().toISOString() })} />
        <Button kind="secondary" label={t('cologne.compliment')} onPress={() => update(id, { compliments: (e.compliments ?? 0) + 1 })} />
      </View>
      <T v="small" tone="muted" accessibilityLiveRegion="polite">
        {[t('cologne.woreCount', { count: e.wornCount ?? 0 }), e.lastWorn ? t('cologne.lastWorn', { date: shortDate(e.lastWorn) }) : null, t('cologne.compliments', { count: e.compliments ?? 0 })].filter(Boolean).join(' · ')}
      </T>
      <View style={{ flexDirection: 'row', gap: space.m }}>
        <View style={{ flex: 1 }}><NumberField label={t('cologne.bottleSize')} value={e.bottleSize} onChange={(v) => update(id, { bottleSize: v })} /></View>
        <View style={{ flex: 1 }}><NumberField label={t('cologne.pricePaid')} value={e.pricePaid} onChange={(v) => update(id, { pricePaid: v })} /></View>
      </View>
      <View style={{ gap: space.xs }}>
        <T v="small" tone="muted">{t('cologne.note')}</T>
        <TextInput
          multiline
          value={e.note ?? ''}
          onChangeText={(note) => update(id, { note })}
          placeholder={t('cologne.notePlaceholder')}
          placeholderTextColor={c.muted}
          accessibilityLabel={t('cologne.note')}
          maxLength={2000}
          style={[type.body, styles.input, { minHeight: 96, color: c.ink, borderColor: c.line, backgroundColor: c.surface, textAlignVertical: 'top' }]}
        />
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.l, marginTop: space.l },
  cloneBox: { marginTop: space.xl, padding: space.l, borderRadius: radius.m, gap: space.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s, marginTop: space.xl, alignItems: 'center' },
  toggle: { minHeight: 44, paddingHorizontal: space.l, borderRadius: radius.s, borderWidth: 1, justifyContent: 'center' },
  link: { minHeight: 48, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rate: { width: 48, height: 48, borderRadius: radius.s, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 48, borderWidth: 1, borderRadius: radius.s, paddingHorizontal: space.m, paddingVertical: space.s },
});
