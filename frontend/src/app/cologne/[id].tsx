import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import Animated, { Easing, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { Drydown } from '@/components/drydown';
import { ErrorNotice } from '@/components/states';
import { Button, CologneRow, Loading, Notice, NumberField, Page, Picture, Section, Segmented, T, TextLink, contentStyle } from '@/components/ui';
import { money, shortDate, smells } from '@/i18n';
import { api, type Cologne } from '@/lib/api';
import { useStore, useTheme, type Status } from '@/lib/store';
import { FAMILIES, ease, familyOf, fonts, radius, space, type } from '@/lib/theme';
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
        <View style={{ alignSelf: 'flex-start', marginLeft: -space.s }}><Button kind="quiet" label={`← ${t('common.back')}`} onPress={back} /></View>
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
  const { entries, setStatus, update, settings, setSettings } = useStore();
  const entry = entries[col.id];
  const scrollY = useSharedValue(0);
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const onScroll = useAnimatedScrollHandler((e) => { scrollY.value = e.contentOffset.y; });
  const [drydownY, setDrydownY] = useState(0);

  const toggle = (s: Status) => {
    const next = entry?.status === s ? null : s;
    setStatus(col, next);
    if (next && next !== 'owned') api.event(col.id, 'save');
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  };

  const family = familyOf(col.accords);
  const { expert } = settings;
  const saving = col.original?.price && col.price ? col.original.price - col.price : 0;
  const hasNotes = col.top.length + col.heart.length + col.base.length > 0;
  const kept = entry?.status === 'saved' || entry?.status === 'wishlist';
  const open = (url: string) => WebBrowser.openBrowserAsync(url);
  const score = (n: number) => (expert ? ` · ${n}/5` : '');
  const shops = [...(col.officialUrl ? [{ name: t('cologne.official'), url: col.officialUrl }] : []), ...col.buy];

  return (
    <Animated.ScrollView ref={scrollRef} onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={[contentStyle, { paddingBottom: space.xxxl * 2 }]}>
      <View style={[styles.hero, { backgroundColor: family ? FAMILIES[family].color : c.accentSoft }]}>
        <Picture item={col} size={236} onColor />
        <Plank on={entry?.status === 'owned'} />
      </View>

      <View style={{ marginTop: space.xl, gap: space.xs }}>
        <T tone="muted">{col.brand}</T>
        <T v="title" accessibilityRole="header">{col.name}</T>
        {col.accords.length ? <T style={{ fontSize: 18, lineHeight: 26, marginTop: space.s }}>{t('cologne.smells', { smells: smells(col.accords, 4) })}</T> : null}
      </View>

      <View style={styles.actions}>
        <Toggle on={entry?.status === 'owned'} label={t(entry?.status === 'owned' ? 'cologne.owned' : 'cologne.own')} onPress={() => toggle('owned')} />
        <Toggle on={kept} label={t(kept ? 'cologne.saved' : 'cologne.save')} onPress={() => toggle(kept ? entry.status : 'saved')} />
      </View>
      {kept ? (
        <View style={{ marginTop: space.s, gap: space.m }}>
          <TextLink label={t(entry.status === 'wishlist' ? 'cologne.unplan' : 'cologne.plan')} onPress={() => toggle(entry.status === 'wishlist' ? 'saved' : 'wishlist')} />
          {entry.status === 'wishlist' ? <NumberField label={t('cologne.wishPrice')} value={entry.wishPrice ?? col.price ?? undefined} onChange={(v) => update(col.id, { wishPrice: v })} /> : null}
        </View>
      ) : null}

      {entry?.status === 'owned' ? <MyBottle id={col.id} expert={expert} /> : null}

      {col.original ? (
        <View style={[styles.cloneBox, { backgroundColor: c.accentSoft }]}>
          <TextLink label={t('cologne.cloneOf', { name: col.original.name, brand: col.original.brand })} href={`/cologne/${col.original.id}`} />
          <T v="small">{[saving > 0 ? t('cologne.saves', { price: money(saving) }) : null, t('cologne.cloneNote')].filter(Boolean).join('. ')}</T>
        </View>
      ) : null}

      <View style={{ marginTop: space.xxl }}>
        <Segmented
          value={expert ? 'expert' : 'simple'}
          onChange={(v) => setSettings({ expert: v === 'expert' })}
          options={[{ key: 'simple', label: t('view.simple') }, { key: 'expert', label: t('view.expert') }]}
        />
        <View style={{ marginTop: space.m }}>
          {col.seasons.length ? <Fact label={t('cologne.wear')} value={col.seasons.slice(0, expert ? 4 : 2).map((s) => t(`season.${s}`)).join(', ')} /> : null}
          {col.time || col.occasions.length ? (
            <Fact label={t('cologne.goodFor')} value={[...(col.time ? [t(`time.${col.time}`)] : []), ...(expert || !col.time ? col.occasions.map((o) => t(`occasion.${o}`)) : [])].join(', ')} />
          ) : null}
          {col.longevity ? <Fact label={t('cologne.longevity')} value={t(`cologne.lasts.${col.longevity}`) + score(col.longevity)} /> : null}
          {col.projection ? <Fact label={t('cologne.projection')} value={t(`cologne.reach.${col.projection}`) + score(col.projection)} /> : null}
          {col.price ? <Fact label={t('cologne.price')} value={col.size ? t('cologne.approx', { price: money(col.price), size: col.size }) : t('cologne.approxAny', { price: money(col.price) })} /> : null}
          {expert ? (
            <>
              {col.sizes.length ? <Fact label={t('cologne.sizes')} value={`${col.sizes.join(' · ')} ml`} /> : null}
              {col.concentration ? <Fact label={t('cologne.concentration')} value={t(`concentration.${col.concentration}`, { defaultValue: col.concentration })} /> : null}
              {col.accords.length ? <Fact label={t('cologne.accords')} value={col.accords.join(', ')} /> : null}
              {col.perfumer ? <Fact label={t('cologne.perfumer')} value={col.perfumer} /> : null}
              {col.year ? <Fact label={t('cologne.year')} value={String(col.year)} /> : null}
            </>
          ) : null}
        </View>
      </View>

      {expert && hasNotes ? (
        <View onLayout={(e) => setDrydownY(e.nativeEvent.layout.y)}>
          <Section title={t('cologne.drydown')}>
            <T v="small" tone="muted">{t('cologne.drydownHelp')}</T>
            <Drydown scrollY={scrollY} originY={drydownY} top={col.top} heart={col.heart} base={col.base} />
            <T v="small" tone="muted" style={{ marginTop: space.l }}>{t({ scento: 'cologne.notesVerified', brand: 'cologne.notesBrand', curated: 'cologne.notesCurated' }[col.notesSource])}</T>
          </Section>
        </View>
      ) : null}

      {col.reputation || (expert && (col.description || (col.kind === 'clone' && !col.original))) ? (
        <Section title={t('cologne.opinion')}>
          {col.reputation ? <T>{col.reputation}</T> : null}
          {expert && col.description ? <View style={{ gap: space.xs }}><T>{col.description}</T><T v="small" tone="muted">{t('cologne.fromScento')}</T></View> : null}
          {expert && col.kind === 'clone' && !col.original ? <T tone="muted">{t('cologne.cloneUnknown', { brand: col.brand })}</T> : null}
        </Section>
      ) : null}

      <Section title={t('cologne.buy')}>
        <View>
          {shops.map((b) => (
            <Pressable key={b.url} accessibilityRole="link" accessibilityLabel={`${t('cologne.buy')}: ${b.name}`}
              onPress={() => open(b.url)} style={({ pressed }) => [styles.link, pressed && { opacity: 0.6 }]}>
              <T>{b.name}</T><T tone="accent">↗</T>
            </Pressable>
          ))}
        </View>
      </Section>

      {col.clones.length ? (
        <Section title={t('cologne.clones')}>
          <T v="small" tone="muted">{t('cologne.clonesBody')}</T>
          <View>
            {col.clones.slice(0, expert ? undefined : 3).map((x) => (
              <CologneRow key={x.id} item={x} detail={col.price && x.price && x.price < col.price ? t('cologne.cheaperBy', { price: money(col.price - x.price) }) : undefined} />
            ))}
          </View>
        </Section>
      ) : null}

      {col.similar.length ? (
        <Section title={t('cologne.similar')}>
          <View>
            {col.similar.slice(0, expert ? undefined : 3).map((x) => (
              <CologneRow key={x.id} item={x} detail={expert && x.shared.length ? t('cologne.shares', { notes: x.shared.join(', ').toLowerCase() }) : undefined} />
            ))}
          </View>
        </Section>
      ) : null}

      {expert && col.scentoUrl ? <View style={{ marginTop: space.xxl }}><TextLink label={t('cologne.openScento')} onPress={() => open(col.scentoUrl!)} /></View> : null}
    </Animated.ScrollView>
  );
}

/** One plain fact per line: what it is on the left, the answer on the right. */
function Fact({ label, value }: { label: string; value: string }) {
  const { c } = useTheme();
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={[styles.fact, { borderColor: c.line }]}>
      <T tone="muted">{label}</T>
      <T style={{ flex: 1, textAlign: 'right', fontFamily: fonts.bold }}>{value}</T>
    </View>
  );
}

/** Toggle with a short settle when it turns on: the one state change people repeat often enough to feel. */
function Toggle({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  const { c } = useTheme();
  const reduce = useReducedMotion();
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Animated.View style={[{ flex: 1 }, style]}>
      <Pressable
        accessibilityRole="switch"
        aria-checked={on}
        accessibilityLabel={label}
        onPress={() => {
          if (!reduce && !on) scale.set(withSequence(withTiming(1.06, { duration: 110 }), withTiming(1, { duration: 160 })));
          onPress();
        }}
        style={[styles.toggle, { backgroundColor: on ? c.ink : 'transparent', borderColor: on ? c.ink : c.line }]}>
        <T style={{ color: on ? c.bg : c.ink, fontFamily: fonts.bold }} numberOfLines={1}>{label}</T>
      </Pressable>
    </Animated.View>
  );
}

/** Owning a cologne slides a shelf under its bottle. */
function Plank({ on }: { on: boolean }) {
  const reduce = useReducedMotion();
  const x = useSharedValue(on ? 0 : -1);
  useEffect(() => { x.set(withTiming(on ? 0 : -1, { duration: reduce ? 0 : on ? 420 : 240, easing: Easing.bezier(...ease) })); }, [on, x, reduce]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: `${x.get() * 101}%` }] }));
  return (
    <Animated.View pointerEvents="none" style={[styles.plank, style]}>
      <View style={{ height: 14, backgroundColor: 'rgba(255,255,255,0.45)' }} />
      <View style={{ height: 12, backgroundColor: 'rgba(255,255,255,0.75)' }} />
    </Animated.View>
  );
}

function MyBottle({ id, expert }: { id: string; expert: boolean }) {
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
            <Pressable key={n} accessibilityRole="button" accessibilityLabel={t('cologne.rate', { n })} accessibilityState={{ selected: e.rating === n }} aria-pressed={e.rating === n}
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
        {expert ? <Button kind="secondary" label={t('cologne.compliment')} onPress={() => update(id, { compliments: (e.compliments ?? 0) + 1 })} /> : null}
      </View>
      <T v="small" tone="muted" accessibilityLiveRegion="polite">
        {[t('cologne.woreCount', { count: e.wornCount ?? 0 }), e.lastWorn ? t('cologne.lastWorn', { date: shortDate(e.lastWorn) }) : null, expert || e.compliments ? t('cologne.compliments', { count: e.compliments ?? 0 }) : null].filter(Boolean).join(' · ')}
      </T>
      {expert ? <View style={{ flexDirection: 'row', gap: space.m }}>
        <View style={{ flex: 1 }}><NumberField label={t('cologne.bottleSize')} value={e.bottleSize} onChange={(v) => update(id, { bottleSize: v })} /></View>
        <View style={{ flex: 1 }}><NumberField label={t('cologne.pricePaid')} value={e.pricePaid} onChange={(v) => update(id, { pricePaid: v })} /></View>
      </View> : null}
      {expert || e.note ? <View style={{ gap: space.xs }}>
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
      </View> : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', paddingVertical: space.xl, borderRadius: radius.m, marginTop: space.s, overflow: 'hidden' },
  plank: { position: 'absolute', left: 0, right: 0, bottom: space.xl - 14, zIndex: -1 },
  fact: { flexDirection: 'row', gap: space.l, justifyContent: 'space-between', paddingVertical: space.m, borderBottomWidth: 1 },
  cloneBox: { marginTop: space.xl, padding: space.l, borderRadius: radius.m, gap: space.xs },
  actions: { flexDirection: 'row', gap: space.s, marginTop: space.xl },
  toggle: { minHeight: 52, alignItems: 'center', paddingHorizontal: space.l, borderRadius: radius.s, borderWidth: 1, justifyContent: 'center' },
  link: { minHeight: 48, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rate: { width: 48, height: 48, borderRadius: radius.s, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 48, borderWidth: 1, borderRadius: radius.s, paddingHorizontal: space.m, paddingVertical: space.s },
});
