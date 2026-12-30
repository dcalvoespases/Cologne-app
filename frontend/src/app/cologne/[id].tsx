import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { ErrorNotice } from '@/components/states';
import { Block, Button, CologneRow, Field, IconButton, LinkRow, Notice, NumberField, Page, Picture, Section, Segmented, T, TextLink, contentStyle, useLater } from '@/components/ui';
import { money, shortDate, smells } from '@/i18n';
import { api, type Cologne } from '@/lib/api';
import { useStore, useTheme, type Status } from '@/lib/store';
import { fonts, radius, space } from '@/lib/theme';
import { useAsync } from '@/lib/useAsync';
import { sameDay } from '@/lib/wear';

/** The bottle's tile: 42 % of the screen's height, between 240 and 360 px. */
const useTile = () => Math.round(Math.min(360, Math.max(240, useWindowDimensions().height * 0.42)));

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

  return (
    <Page enter>
      <View style={[contentStyle, { paddingTop: space.xs }]}>
        <View style={{ marginLeft: -10 }}>
          <IconButton icon="back" label={t('common.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        </View>
      </View>
      {loading && !data ? <Placeholder /> : null}
      {error === 'not_found' ? (
        <View style={contentStyle}>
          <Notice title={t('cologne.notFound')} body={t('cologne.notFoundBody')} action={<Button kind="secondary" label={t('tabs.browse')} onPress={() => router.replace('/browse')} />} />
        </View>
      ) : null}
      {error && error !== 'not_found' && !data ? <View style={contentStyle}><ErrorNotice code={error} onRetry={reload} /></View> : null}
      {data ? <Detail c={data} /> : null}
    </Page>
  );
}

/** The page's shape while it loads: tile and three lines, still, after 200 ms. */
function Placeholder() {
  const tile = useTile();
  const late = useLater();
  if (!late) return null;
  return (
    <View style={[contentStyle, { gap: space.s, marginTop: space.s }]}>
      <Block w="100%" h={tile} r={radius.m} />
      <View style={{ height: space.l }} />
      <Block w="30%" h={16} />
      <Block w="70%" h={30} />
      <Block w="85%" h={16} />
    </View>
  );
}

function Detail({ c: col }: { c: Cologne }) {
  const { t } = useTranslation();
  const { entries, setStatus, update, settings, setSettings } = useStore();
  const tile = useTile();
  const entry = entries[col.id];

  const toggle = (s: Status) => {
    const next = entry?.status === s ? null : s;
    setStatus(col, next);
    if (next && next !== 'owned') api.event(col.id, 'save');
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  };

  const { expert } = settings;
  const saving = col.original?.price && col.price ? col.original.price - col.price : 0;
  const hasNotes = col.top.length + col.heart.length + col.base.length > 0;
  const owned = entry?.status === 'owned';
  const kept = entry?.status === 'saved' || entry?.status === 'wishlist';
  const open = (url: string) => WebBrowser.openBrowserAsync(url);
  const score = (n: number) => (expert ? ` (${n}/5)` : '');
  const shops = [...(col.officialUrl ? [{ name: t('cologne.official'), url: col.officialUrl }] : []), ...col.buy];
  const notes = [
    { label: t('cologne.top'), time: t('cologne.topTime'), list: col.top },
    { label: t('cologne.heart'), time: t('cologne.heartTime'), list: col.heart },
    { label: t('cologne.base'), time: t('cologne.baseTime'), list: col.base },
  ].filter((n) => n.list.length);

  return (
    <ScrollView contentContainerStyle={[contentStyle, { paddingTop: space.xs, paddingBottom: space.xxxl * 2 }]}>
      <Picture item={col} height={tile} />

      <View style={{ marginTop: space.l, gap: space.xs }}>
        <T tone="muted">{col.brand}</T>
        <T v="title" accessibilityRole="header">{col.name}</T>
        {col.accords.length ? <T>{t('cologne.smells', { smells: smells(col.accords, 4) })}</T> : null}
      </View>

      <View style={styles.actions}>
        <Button style={{ flexGrow: 1 }} kind={owned ? 'chosen' : 'primary'} label={t(owned ? 'cologne.owned' : 'cologne.own')}
          a11yLabel={owned ? t('cologne.unown') : undefined} onPress={() => toggle('owned')} />
        <Button kind={kept ? 'chosen' : 'secondary'} label={t(kept ? 'cologne.saved' : 'cologne.save')}
          a11yLabel={kept ? t('cologne.unsave') : undefined} onPress={() => toggle(kept ? entry.status : 'saved')} />
      </View>
      {kept ? (
        <View style={{ marginTop: space.s, gap: space.s }}>
          <TextLink label={t(entry.status === 'wishlist' ? 'cologne.unplan' : 'cologne.plan')} onPress={() => toggle(entry.status === 'wishlist' ? 'saved' : 'wishlist')} />
          {entry.status === 'wishlist' ? <NumberField label={t('cologne.wishPrice')} value={entry.wishPrice ?? col.price ?? undefined} onChange={(v) => update(col.id, { wishPrice: v })} /> : null}
        </View>
      ) : null}

      {owned ? <MyBottle id={col.id} expert={expert} /> : null}

      {col.original ? (
        <Section title={t('cologne.original')}>
          <T tone="muted">{[saving > 0 ? t('cologne.saves', { price: money(saving) }) : null, t('cologne.cloneNote')].filter(Boolean).join('. ')}.</T>
          <View><CologneRow item={col.original} /></View>
        </Section>
      ) : null}

      <View style={{ marginTop: space.xxl, gap: space.m }}>
        <Segmented
          value={expert ? 'expert' : 'simple'}
          onChange={(v) => setSettings({ expert: v === 'expert' })}
          options={[{ key: 'simple', label: t('view.simple') }, { key: 'expert', label: t('view.expert') }]}
        />
        <View style={{ gap: space.m }}>
          {col.seasons.length ? <Fact label={t('cologne.wear')} value={col.seasons.slice(0, expert ? 4 : 2).map((s) => t(`season.${s}`)).join(', ')} /> : null}
          {col.time || col.occasions.length ? (
            <Fact label={t('cologne.goodFor')} value={[...(col.time ? [t(`time.${col.time}`)] : []), ...(expert || !col.time ? col.occasions.map((o) => t(`occasion.${o}`)) : [])].join(', ')} />
          ) : null}
          {col.longevity ? <Fact label={t('cologne.longevity')} value={t(`cologne.lasts.${col.longevity}`) + score(col.longevity)} /> : null}
          {col.projection ? <Fact label={t('cologne.projection')} value={t(`cologne.reach.${col.projection}`) + score(col.projection)} /> : null}
          {col.price ? <Fact label={t('cologne.price')} value={col.size ? t('cologne.approx', { price: money(col.price), size: col.size }) : t('cologne.approxAny', { price: money(col.price) })} /> : null}
          {expert ? (
            <>
              {col.sizes.length ? <Fact label={t('cologne.sizes')} value={`${col.sizes.join(', ')} ml`} /> : null}
              {col.concentration ? <Fact label={t('cologne.concentration')} value={t(`concentration.${col.concentration}`, { defaultValue: col.concentration })} /> : null}
              {col.accords.length ? <Fact label={t('cologne.accords')} value={col.accords.join(', ')} /> : null}
              {col.perfumer ? <Fact label={t('cologne.perfumer')} value={col.perfumer} /> : null}
              {col.year ? <Fact label={t('cologne.year')} value={String(col.year)} /> : null}
            </>
          ) : null}
        </View>
      </View>

      {expert && hasNotes ? (
        <Section title={t('cologne.drydown')}>
          <T tone="muted">{t('cologne.drydownHelp')}</T>
          {notes.map((n) => (
            <View key={n.label} accessible accessibilityLabel={`${n.label}, ${n.time}: ${n.list.join(', ')}`}>
              <T bold>{n.label}</T>
              <T v="small" tone="muted">{n.time}</T>
              <T style={{ marginTop: space.xs }}>{n.list.join(', ')}</T>
            </View>
          ))}
          <T v="small" tone="muted">{t({ scento: 'cologne.notesVerified', brand: 'cologne.notesBrand', curated: 'cologne.notesCurated' }[col.notesSource])}</T>
        </Section>
      ) : null}

      {col.reputation || (expert && (col.description || (col.kind === 'clone' && !col.original))) ? (
        <Section title={t('cologne.opinion')}>
          {col.reputation ? <T>{col.reputation}</T> : null}
          {expert && col.description ? <View style={{ gap: space.xs }}><T>{col.description}</T><T v="small" tone="muted">{t('cologne.fromScento')}</T></View> : null}
          {expert && col.kind === 'clone' && !col.original ? <T tone="muted">{t('cologne.cloneUnknown', { brand: col.brand })}</T> : null}
        </Section>
      ) : null}

      {col.clones.length ? (
        <Section title={t('cologne.clones')}>
          <T tone="muted">{t('cologne.clonesBody')}</T>
          <View>
            {col.clones.slice(0, expert ? undefined : 3).map((x) => (
              <CologneRow key={x.id} item={x} detail={col.price && x.price && x.price < col.price ? t('cologne.cheaperBy', { brand: x.brand, price: money(col.price - x.price) }) : undefined} />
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

      {shops.length ? (
        <Section title={t('cologne.buy')}>
          <View>{shops.map((b) => <LinkRow key={b.url} external label={b.name} onPress={() => open(b.url)} />)}</View>
        </Section>
      ) : null}

      {expert && col.scentoUrl ? <View style={{ marginTop: space.xl }}><LinkRow external label={t('cologne.openScento')} onPress={() => open(col.scentoUrl!)} /></View> : null}
    </ScrollView>
  );
}

/** What it is in a narrow column on the left, the answer beside it. */
function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={{ flexDirection: 'row', gap: space.m }}>
      <T tone="muted" style={{ width: 120 }}>{label}</T>
      <T style={{ flex: 1 }}>{value}</T>
    </View>
  );
}

function MyBottle({ id, expert }: { id: string; expert: boolean }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const { entries, update } = useStore();
  const e = entries[id];
  const woreToday = sameDay(e.lastWorn);
  return (
    <Section title={t('cologne.mine')}>
      {woreToday
        ? <Button kind="chosen" label={t('cologne.woreToday')} />
        : <Button kind="secondary" label={t('cologne.wore')} onPress={() => update(id, { wornCount: (e.wornCount ?? 0) + 1, lastWorn: new Date().toISOString() })} />}
      <View accessibilityLiveRegion="polite">
        <T v="small" tone="muted">{t('cologne.woreCount', { count: e.wornCount ?? 0 })}</T>
        {e.lastWorn ? <T v="small" tone="muted">{t('cologne.lastWorn', { date: shortDate(e.lastWorn) })}</T> : null}
        {expert || e.compliments ? <T v="small" tone="muted">{t('cologne.compliments', { count: e.compliments ?? 0 })}</T> : null}
      </View>
      <View style={{ gap: space.s, marginTop: space.s }}>
        <T bold>{t('cologne.rating')}</T>
        <View style={{ flexDirection: 'row', gap: space.s }}>
          {[1, 2, 3, 4, 5].map((n) => {
            const on = (e.rating ?? 0) >= n;
            return (
              <Pressable key={n} accessibilityRole="button" accessibilityLabel={t('cologne.rate', { n })} accessibilityState={{ selected: e.rating === n }} aria-pressed={e.rating === n}
                onPress={() => update(id, { rating: e.rating === n ? undefined : n })}
                style={(s) => [styles.rate, { backgroundColor: on ? c.button : c.surface }, s.pressed && { opacity: 0.8 }]}>
                <T bold style={{ color: on ? c.buttonInk : c.ink, fontFamily: fonts.bold }}>{n}</T>
              </Pressable>
            );
          })}
        </View>
      </View>
      {expert ? <Button kind="secondary" label={t('cologne.compliment')} onPress={() => update(id, { compliments: (e.compliments ?? 0) + 1 })} /> : null}
      {expert ? <View style={{ flexDirection: 'row', gap: space.m }}>
        <View style={{ flex: 1 }}><NumberField label={t('cologne.bottleSize')} value={e.bottleSize} onChange={(v) => update(id, { bottleSize: v })} /></View>
        <View style={{ flex: 1 }}><NumberField label={t('cologne.pricePaid')} value={e.pricePaid} onChange={(v) => update(id, { pricePaid: v })} /></View>
      </View> : null}
      {expert || e.note ? <View style={{ gap: space.xs }}>
        <T v="small" tone="muted">{t('cologne.note')}</T>
        <Field
          multiline
          value={e.note ?? ''}
          onChangeText={(note) => update(id, { note })}
          placeholder={t('cologne.notePlaceholder')}
          accessibilityLabel={t('cologne.note')}
          maxLength={2000}
          style={{ minHeight: 96, textAlignVertical: 'top' }}
        />
      </View> : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s, marginTop: space.xl },
  rate: { width: 48, height: 48, borderRadius: radius.s, alignItems: 'center', justifyContent: 'center' },
});
