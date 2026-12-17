import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { Button, CologneRow, Notice, Page, Section, Segmented, Stat, T, TextLink, contentStyle } from '@/components/ui';
import { money } from '@/i18n';
import { api } from '@/lib/api';
import { useStore, useTheme, type Status } from '@/lib/store';
import { SEASONS, radius, space } from '@/lib/theme';
import { useAsync } from '@/lib/useAsync';

export default function Collection() {
  const { t } = useTranslation();
  const { c, season } = useTheme();
  const { entries, ids, setStatus, settings } = useStore();
  const [tab, setTab] = useState<Status>('owned');
  const owned = ids('owned');
  const saved = [...ids('saved'), ...ids('wishlist')];
  const key = owned.join() + '|' + saved.join();
  const insights = useAsync(() => api.insights(owned, saved, season), `${key}|${season}`);

  const list = Object.values(entries).filter((e) => e.status === tab).sort((a, b) => b.addedAt.localeCompare(a.addedAt));
  const wishTotal = Object.values(entries).filter((e) => e.status === 'wishlist').reduce((s, e) => s + (e.wishPrice ?? e.snapshot.price ?? 0), 0);
  const cap = settings.spendingCap;
  const profile = insights.data?.profile;
  const empty = { owned: ['emptyOwned', 'emptyOwnedBody'], saved: ['emptySaved', 'emptySavedBody'], wishlist: ['emptyWish', 'emptyWishBody'] }[tab];

  return (
    <Page>
      <ScrollView contentContainerStyle={[contentStyle, { paddingTop: space.l, paddingBottom: space.xxxl }]}>
        <T v="title" accessibilityRole="header">{t('collection.title')}</T>

        <View style={{ flexDirection: 'row', gap: space.m, marginTop: space.xl }}>
          <Stat value={String(owned.length)} label={t('collection.owned')} />
          <Stat value={String(ids('saved').length)} label={t('collection.saved')} />
          <Stat value={String(ids('wishlist').length)} label={t('collection.wishlist')} />
        </View>

        <Section title={t('collection.profile')}>
          {profile?.accords.length ? (
            <>
              <T v="heading" style={{ fontSize: 22, lineHeight: 30 }}>
                {t('collection.profileBody', { accords: profile.accords.slice(0, 3).map((a) => a.name).join(', ') })}
              </T>
              {profile.notes.length ? <T tone="muted">{t('collection.profileNotes', { notes: profile.notes.slice(0, 5).map((n) => n.name.toLowerCase()).join(', ') })}</T> : null}
            </>
          ) : <T tone="muted">{t('collection.profileEmpty')}</T>}
        </Section>

        {owned.length && insights.data ? (
          <Section title={t('collection.gaps')}>
            <View style={{ flexDirection: 'row', gap: space.m }}>
              {SEASONS.map((s) => {
                const g = insights.data!.gaps.seasons.find((x) => x.season === s)!;
                return <Stat key={s} value={String(g.owned.length)} label={t(`season.${s}`)} faded={!g.owned.length} />;
              })}
            </View>
            <T v="small" tone="muted" style={{ marginTop: space.m }}>{t('collection.occasions')}</T>
            <View style={{ gap: space.xs }}>
              {insights.data.gaps.occasions.map((g) => (
                <View key={g.occasion} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.l, minHeight: 44 }}>
                  <T tone={g.owned.length ? 'ink' : 'muted'}>{t(`occasion.${g.occasion}`)}</T>
                  {g.owned.length ? <T v="small" tone="muted">{t('collection.covered')}</T>
                    : g.suggestion ? <TextLink label={g.suggestion.name} href={`/cologne/${g.suggestion.id}`} /> : null}
                </View>
              ))}
            </View>
          </Section>
        ) : null}

        <View style={{ marginTop: space.xxxl }}>
          <Segmented<Status>
            value={tab}
            onChange={setTab}
            options={[
              { key: 'owned', label: t('collection.owned') },
              { key: 'saved', label: t('collection.saved') },
              { key: 'wishlist', label: t('collection.wishlist') },
            ]}
          />
        </View>

        {tab === 'wishlist' && list.length ? (
          <View style={{ marginTop: space.xl, gap: space.s }}>
            <T v="small" tone="muted">{t('collection.spending')}</T>
            {cap ? (
              <>
                <T v="heading">{t('collection.spendingOf', { total: money(wishTotal), cap: money(cap) })}</T>
                <View style={{ height: 6, backgroundColor: c.line, borderRadius: radius.s, overflow: 'hidden' }} accessibilityElementsHidden>
                  <View style={{ width: `${Math.min(100, (wishTotal / cap) * 100)}%`, height: '100%', backgroundColor: wishTotal > cap ? c.ink : c.accent }} />
                </View>
                <T v="small" tone={wishTotal > cap ? 'accent' : 'muted'}>
                  {wishTotal > cap ? t('collection.spendingOver', { amount: money(wishTotal - cap) }) : t('collection.spendingLeft', { amount: money(cap - wishTotal) })}
                </T>
              </>
            ) : <T tone="muted">{t('collection.spendingNoCap', { total: money(wishTotal) })}</T>}
          </View>
        ) : null}

        <View style={{ marginTop: space.l }}>
          {list.length === 0 ? <Notice title={t(`collection.${empty[0]}`)} body={t(`collection.${empty[1]}`)} /> : null}
          {list.map((e) => (
            <View key={e.id}>
              <CologneRow
                item={e.snapshot}
                detail={e.status === 'owned' && e.wornCount ? t('collection.worn', { count: e.wornCount }) : undefined}
              />
              {e.status !== 'owned' ? (
                <View style={{ flexDirection: 'row', gap: space.l, marginLeft: 44, marginTop: -space.s }}>
                  <TextLink label={t('collection.moveOwned')} onPress={() => setStatus(e.snapshot, 'owned')} />
                  <TextLink label={t('collection.remove')} onPress={() => setStatus(e.snapshot, null)} />
                </View>
              ) : null}
            </View>
          ))}
        </View>
        {list.length === 0 && tab !== 'owned' ? <Button kind="secondary" label={t('tabs.browse')} onPress={() => router.push('/browse')} style={{ alignSelf: 'flex-start' }} /> : null}
      </ScrollView>
    </Page>
  );
}
