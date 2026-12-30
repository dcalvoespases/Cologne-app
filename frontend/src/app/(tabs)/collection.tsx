import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlatBottle } from '@/components/icons';
import { Button, CologneRow, CologneTile, cologneHref, linkProps, Notice, Section, Segmented, T, TextLink, contentStyle, pageScroll, usePress, useWidth } from '@/components/ui';
import { money, smellsLike } from '@/i18n';
import { api, pictureUrl, standingUrl, type Card } from '@/lib/api';
import { useStore, useTheme, type Entry } from '@/lib/store';
import { SEASONS, radius, space } from '@/lib/theme';
import { useAsync } from '@/lib/useAsync';

const wide = contentStyle;

export default function Collection() {
  const { t } = useTranslation();
  const { c, season } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, onLayout } = useWidth();
  const { entries, ids, settings } = useStore();
  const [tab, setTab] = useState<'owned' | 'saved'>('owned');
  const owned = ids('owned');
  const saved = [...ids('saved'), ...ids('wishlist')];
  const { data } = useAsync(() => api.insights(owned, saved, season), `${owned.join()}|${saved.join()}|${season}`);

  const list = Object.values(entries).filter((e) => (e.status === 'owned') === (tab === 'owned')).sort((a, b) => b.addedAt.localeCompare(a.addedAt));
  const planned = list.filter((e) => e.status === 'wishlist');
  // The season now first, so the gap named is the one that matters today.
  // "Nothing is made for winter" only when the seasons of every bottle are known.
  const gap = data && owned.every((id) => entries[id].snapshot.seasons.length) && [season, ...SEASONS].map((s) => data.gaps.seasons.find((g) => g.season === s)!).find((g) => !g.owned.length && g.suggestion);
  const worn = (e: Entry) => (e.wornCount ? t('cologne.woreCount', { count: e.wornCount }) : undefined);

  return (
    <ScrollView {...pageScroll} style={{ backgroundColor: c.bg }} contentContainerStyle={{ paddingTop: insets.top + space.l, paddingBottom: space.xxxl }}>
      <View style={[wide, { gap: space.s, marginBottom: space.l }]} onLayout={onLayout}>
        <T v="title" accessibilityRole="header">{t('collection.title')}</T>
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { key: 'owned', label: `${t('collection.owned')} ${owned.length}` },
            { key: 'saved', label: `${t('collection.saved')} ${saved.length}` },
          ]}
        />
      </View>

      {list.length === 0 ? (
        <View style={wide}>
          <Notice
            title={t(tab === 'owned' ? 'collection.emptyOwned' : 'collection.emptySaved')}
            body={t(tab === 'owned' ? 'collection.emptyOwnedBody' : 'collection.emptySavedBody')}
            action={tab === 'owned' ? <Button label={t('home.identify')} onPress={() => router.push('/identify')} /> : <Button kind="secondary" label={t('tabs.browse')} onPress={() => router.push('/browse')} />}
          />
        </View>
      ) : tab === 'owned' ? (
        // Content width minus the page margins, so the rows line up with the title.
        <Shelf items={list} width={width - 2 * space.l} detail={worn} />
      ) : (
        <View style={[wide, { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.m, rowGap: space.xl }]}>
          {width ? list.map((e) => <CologneTile key={e.id} item={e.snapshot} width={tileWidth(width - 2 * space.l)} detail={e.status === 'wishlist' ? t('collection.planned') : e.snapshot.brand} />) : null}
        </View>
      )}

      <View style={wide}>
        {tab === 'saved' && planned.length ? <Budget total={planned.reduce((s, e) => s + (e.wishPrice === null ? 0 : e.wishPrice ?? e.snapshot.price ?? 0), 0)} /> : null}
        {tab === 'saved' && data?.dupes.length ? (
          <Section title={t('collection.cheaper')}>
            <View>
              {data.dupes.slice(0, 4).map((d) => <CologneRow key={d.cologne.id} item={d.cologne} detail={t('collection.cheaperOf', { name: d.originalName })} />)}
            </View>
          </Section>
        ) : null}

        {tab === 'owned' && list.length && data && (data.profile.accords.length || (settings.expert ? data.profile.notes.length : gap)) ? (
          <Section title={t('collection.profile')}>
            {/* Without smell data there is nothing to say about taste. */}
            {data.profile.accords.length ? <T>{smellsLike(data.profile.accords.map((a) => a.name), 3, 'collection.profileBody')}</T> : null}
            {settings.expert && data.profile.notes.length ? (
              <T tone="muted">{t('collection.profileNotes', { notes: data.profile.notes.slice(0, 5).map((n) => n.name.toLowerCase()).join(', ') })}</T>
            ) : null}
            {!settings.expert && gap && gap.suggestion ? (
              <View>
                <T>{t('collection.gap', { season: t(`season.the.${gap.season}`) })}</T>
                <TextLink label={t('collection.try', { name: gap.suggestion.name })} href={cologneHref(gap.suggestion.id)} />
              </View>
            ) : null}
          </Section>
        ) : null}

        {tab === 'owned' && list.length && data && settings.expert ? (
          <Section title={t('collection.gaps')}>
            <View style={{ flexDirection: 'row', gap: space.s }}>
              {SEASONS.map((s) => {
                const n = data.gaps.seasons.find((x) => x.season === s)!.owned.length;
                return (
                  <View key={s} style={{ flex: 1 }} accessible accessibilityLabel={`${t(`season.${s}`)}: ${n}`}>
                    <T v="title" tone={n ? 'ink' : 'muted'} style={{ fontVariant: ['tabular-nums'] }}>{n}</T>
                    <T v="small" tone="muted" numberOfLines={1}>{t(`season.${s}`)}</T>
                  </View>
                );
              })}
            </View>
            <View>
              {data.gaps.occasions.map((g) => (
                <View key={g.occasion} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.l, minHeight: 44 }}>
                  <T tone={g.owned.length ? 'ink' : 'muted'}>{t(`occasion.${g.occasion}`)}</T>
                  {g.owned.length ? <T v="small" tone="muted">{t('collection.covered')}</T>
                    : g.suggestion ? <TextLink label={g.suggestion.name} href={cologneHref(g.suggestion.id)} /> : null}
                </View>
              ))}
            </View>
          </Section>
        ) : null}
      </View>
    </ScrollView>
  );
}

/** Two columns on a phone, as many 160 px ones as fit on wider screens, up to six. */
const tileWidth = (w: number) => {
  const n = w < 568 ? 2 : Math.max(2, Math.min(6, Math.floor((w + space.m) / (160 + space.m))));
  return Math.floor((w - (n - 1) * space.m) / n);
};

/** The bottles I own standing in rows on one thin line, names under it. White, edge to edge on a phone. */
function Shelf({ items, width, detail }: { items: Entry[]; width: number; detail: (e: Entry) => string | undefined }) {
  const { c } = useTheme();
  // Three across on a 390 px phone, two on the smallest, up to six on a big screen.
  // With one or two bottles, two big places instead of a mostly empty row.
  const columns = items.length <= 2 ? 2 : Math.max(2, Math.min(6, Math.floor(width / 112)));
  const slot = Math.min(width / columns, 240);
  const rows = Array.from({ length: Math.ceil(items.length / columns) }, (_, i) => items.slice(i * columns, (i + 1) * columns));
  return (
    <View style={{ backgroundColor: c.surface, paddingVertical: space.xl }}>
      <View style={[wide, { gap: space.xl }]}>
        {width > 0 ? rows.map((row, i) => (
          <View key={i} style={{ flexDirection: 'row' }}>
            {row.map((e) => <Place key={e.id} item={e.snapshot} width={slot} detail={detail(e)} />)}
            {/* The line runs on under the empty places of the last row. */}
            {width - slot * row.length > 1 ? <View style={{ width: width - slot * row.length, height: Math.round(slot * 1.25), borderBottomWidth: 1, borderColor: c.control }} /> : null}
          </View>
        )) : null}
      </View>
    </View>
  );
}

/** One bottle and its name: one touch target. */
function Place({ item, width, detail }: { item: Card; width: number; detail?: string }) {
  const { c } = useTheme();
  const press = usePress();
  const h = Math.round(width * 1.25);
  return (
      <Pressable {...linkProps(cologneHref(item.id))} accessibilityLabel={[item.name, item.brand, detail].filter(Boolean).join(', ')} onPressIn={press.onPressIn} onPressOut={press.onPressOut}
        style={(s) => [{ width, borderRadius: radius.s }]}>
        {/* Bottles and names start at the left of their place, so the first one lines up with the title. */}
        <View style={{ height: h, borderBottomWidth: 1, borderColor: c.control, justifyContent: 'flex-end', alignItems: 'flex-start' }}>
          <Animated.View style={[{ width: width - space.l, height: h - space.s, justifyContent: 'flex-end', alignItems: 'flex-start' }, press.style]}>
            <Standing item={item} width={width - space.l} height={h - space.s} />
          </Animated.View>
        </View>
        <View style={{ paddingTop: space.s, paddingRight: space.l }}>
          <T v="small" bold numberOfLines={2}>{item.name}</T>
          {detail ? <T v="small" tone="muted" numberOfLines={1}>{detail}</T> : null}
        </View>
      </Pressable>
  );
}

/**
 * The bottle cut to its base, standing on the line. A photo that keeps its background is shown as it is, square, its bottom on the line.
 * Only without any photo, a flat drawn bottle.
 */
function Standing({ item, width, height }: { item: Card; width: number; height: number }) {
  const { visit } = useStore();
  const [{ step, asked }, setTry] = useState<{ step: 'stand' | 'photo' | 'none'; asked: number }>({ step: item.picture === false ? 'none' : 'stand', asked: visit });
  // Asked for again on coming back to the app or online.
  if (step === 'none' && item.picture !== false && asked !== visit) setTry({ step: 'stand', asked: visit });
  if (step === 'stand') {
    return <Image source={{ uri: standingUrl(item.id) }} onError={() => setTry({ step: 'photo', asked: visit })} contentFit="contain" contentPosition="bottom left" accessible={false} style={{ width, height }} />;
  }
  if (step === 'photo') {
    const side = Math.min(width, height);
    return <Image source={{ uri: pictureUrl(item.id) }} onError={() => setTry({ step: 'none', asked: visit })} contentFit="contain" accessible={false} style={{ width: side, height: side, borderRadius: radius.s }} />;
  }
  return <FlatBottle id={item.id} accords={item.accords} height={height * 0.8} />;
}

/** What the planned bottles add up to, against the limit from Settings. */
function Budget({ total }: { total: number }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const cap = useStore().settings.spendingCap;
  return (
    <Section title={t('collection.spending')}>
      {/* 0 is a limit too. */}
      {cap != null ? (
        <>
          <T>{t('collection.spendingOf', { total: money(total), cap: money(cap) })}</T>
          <View style={{ height: 6, backgroundColor: c.line, borderRadius: 3, overflow: 'hidden' }} accessibilityElementsHidden>
            <View style={{ width: `${cap > 0 ? Math.min(100, (total / cap) * 100) : total > 0 ? 100 : 0}%`, height: '100%', backgroundColor: total > cap ? c.ink : c.accentText }} />
          </View>
          <T v="small" tone={total > cap ? 'ink' : 'muted'} bold={total > cap}>
            {total > cap ? t('collection.spendingOver', { amount: money(total - cap) }) : t('collection.spendingLeft', { amount: money(cap - total) })}
          </T>
        </>
      ) : <T tone="muted">{t('collection.spendingNoCap', { total: money(total) })}</T>}
    </Section>
  );
}
