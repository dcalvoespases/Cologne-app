import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Shelf, Wall, partNow } from '@/components/shelf';
import { Button, CologneCard, CologneRow, Notice, Page, Section, Segmented, Stat, T, TextLink, contentStyle } from '@/components/ui';
import { money, smells } from '@/i18n';
import { api } from '@/lib/api';
import { useStore, useTheme } from '@/lib/store';
import { SEASONS, radius, space } from '@/lib/theme';
import { useAsync } from '@/lib/useAsync';
import { wearOrder } from '@/lib/wear';

export default function Collection() {
  const { t } = useTranslation();
  const { season } = useTheme();
  const insets = useSafeAreaInsets();
  const width = Math.min(useWindowDimensions().width, 960) - 2 * space.m;
  const { entries, ids, settings } = useStore();
  const [tab, setTab] = useState<'owned' | 'saved'>('owned');
  const owned = ids('owned');
  const saved = [...ids('saved'), ...ids('wishlist')];
  const { data } = useAsync(() => api.insights(owned, saved, season), `${owned.join()}|${saved.join()}|${season}`);

  const list = Object.values(entries).filter((e) => (e.status === 'owned') === (tab === 'owned')).sort((a, b) => b.addedAt.localeCompare(a.addedAt));
  const planned = list.filter((e) => e.status === 'wishlist');
  const part = partNow();
  const shown = tab === 'owned' ? list : [];
  const columns = Math.max(3, Math.min(6, Math.floor(width / 150)));
  const rows = Array.from({ length: Math.max(1, Math.ceil(shown.length / columns)) }, (_, i) => shown.slice(i * columns, (i + 1) * columns));
  const lit = wearOrder(shown, data?.wear?.[part], season)[0];
  const label = (id: string) => (entries[id]?.wornCount ? t('cologne.woreCount', { count: entries[id].wornCount }) : undefined);
  const gap = data?.gaps.seasons.find((g) => !g.owned.length && g.suggestion);

  return (
    <Page top={false}>
      <ScrollView contentContainerStyle={{ paddingBottom: space.xxxl }}>
        <Wall part={part} style={{ paddingTop: insets.top + space.l }}>
          <View style={[contentStyle, { marginBottom: tab === 'owned' ? 0 : space.l }]}>
            <T v="title" accessibilityRole="header">{t('collection.title')}</T>
            <View style={{ marginTop: space.m }}>
          <Segmented
            ink
            value={tab}
            onChange={setTab}
            options={[
              { key: 'owned', label: `${t('collection.owned')} ${owned.length}` },
              { key: 'saved', label: `${t('collection.saved')} ${saved.length}` },
            ]}
          />
            </View>
          </View>
          {tab === 'owned' ? rows.map((row, i) => (
            <Shelf key={i} items={row.map((e) => e.snapshot)} columns={columns} width={width} part={part} lit={lit} ghosts={i === rows.length - 1 && row.length < columns} labels={list.length > 0} detail={label} onPress={(id) => router.push(`/cologne/${id}`)} />
          )) : null}
        </Wall>
        <View style={contentStyle}>

        {list.length === 0 ? (
          <Notice
            title={t(tab === 'owned' ? 'collection.emptyOwned' : 'collection.emptySaved')}
            body={t(tab === 'owned' ? 'collection.emptyOwnedBody' : 'collection.emptySavedBody')}
            action={tab === 'owned' ? <Button label={t('home.identify')} onPress={() => router.push('/identify')} /> : <Button kind="secondary" label={t('tabs.browse')} onPress={() => router.push('/browse')} />}
          />
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m, marginTop: tab === 'saved' && list.length ? space.xl : 0 }}>
          {tab === 'saved' && list.map((e) => (
            <CologneCard
              key={e.id}
              tile
              item={e.snapshot}
              detail={e.status === 'wishlist' ? t('collection.planned') : undefined}
            />
          ))}
        </View>

        {tab === 'saved' && planned.length ? <Budget total={planned.reduce((s, e) => s + (e.wishPrice ?? e.snapshot.price ?? 0), 0)} /> : null}
        {tab === 'saved' && data?.dupes.length ? (
          <Section title={t('collection.cheaper')}>
            <View>
              {data.dupes.slice(0, 4).map((d) => <CologneRow key={d.cologne.id} item={d.cologne} detail={t('collection.cheaperOf', { name: d.originalName })} />)}
            </View>
          </Section>
        ) : null}

        {tab === 'owned' && list.length && data ? (
          <Section title={t('collection.profile')}>
            <T>{t('collection.profileBody', { smells: smells(data.profile.accords.map((a) => a.name)) })}</T>
            {settings.expert && data.profile.notes.length ? (
              <T tone="muted">{t('collection.profileNotes', { notes: data.profile.notes.slice(0, 5).map((n) => n.name.toLowerCase()).join(', ') })}</T>
            ) : null}
            {!settings.expert && gap?.suggestion ? (
              <View>
                <T>{t('collection.gap', { when: t(`season.in.${gap.season}`) })}</T>
                <TextLink label={t('collection.try', { name: gap.suggestion.name })} href={`/cologne/${gap.suggestion.id}`} />
              </View>
            ) : null}
          </Section>
        ) : null}

        {tab === 'owned' && list.length && data && settings.expert ? (
          <Section title={t('collection.gaps')}>
            <View style={{ flexDirection: 'row', gap: space.m }}>
              {SEASONS.map((s) => {
                const n = data.gaps.seasons.find((x) => x.season === s)!.owned.length;
                return <Stat key={s} value={String(n)} label={t(`season.${s}`)} faded={!n} />;
              })}
            </View>
            <View style={{ gap: space.xs, marginTop: space.m }}>
              {data.gaps.occasions.map((g) => (
                <View key={g.occasion} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.l, minHeight: 44 }}>
                  <T tone={g.owned.length ? 'ink' : 'muted'}>{t(`occasion.${g.occasion}`)}</T>
                  {g.owned.length ? <T v="small" tone="muted">{t('collection.covered')}</T>
                    : g.suggestion ? <TextLink label={g.suggestion.name} href={`/cologne/${g.suggestion.id}`} /> : null}
                </View>
              ))}
            </View>
          </Section>
        ) : null}
        </View>
      </ScrollView>
    </Page>
  );
}

/** What the planned bottles add up to, against the limit from Settings. */
function Budget({ total }: { total: number }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const cap = useStore().settings.spendingCap;
  return (
    <Section title={t('collection.spending')}>
      {cap ? (
        <>
          <T>{t('collection.spendingOf', { total: money(total), cap: money(cap) })}</T>
          <View style={{ height: 6, backgroundColor: c.line, borderRadius: radius.s, overflow: 'hidden' }} accessibilityElementsHidden>
            <View style={{ width: `${Math.min(100, (total / cap) * 100)}%`, height: '100%', backgroundColor: total > cap ? c.ink : c.accent }} />
          </View>
          <T v="small" tone={total > cap ? 'accent' : 'muted'}>
            {total > cap ? t('collection.spendingOver', { amount: money(total - cap) }) : t('collection.spendingLeft', { amount: money(cap - total) })}
          </T>
        </>
      ) : <T tone="muted">{t('collection.spendingNoCap', { total: money(total) })}</T>}
    </Section>
  );
}
