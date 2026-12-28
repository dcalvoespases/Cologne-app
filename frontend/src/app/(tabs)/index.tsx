import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Shelf, Wall, partNow, type Part } from '@/components/shelf';
import { ErrorNotice } from '@/components/states';
import { Button, CologneCard, Loading, Page, Section, Segmented, T, TextLink, contentStyle } from '@/components/ui';
import { smells } from '@/i18n';
import { api } from '@/lib/api';
import { useStore, useTheme } from '@/lib/store';
import { familyOf, fonts, radius, space } from '@/lib/theme';
import { useAsync } from '@/lib/useAsync';
import { sameDay, wearOrder } from '@/lib/wear';

export default function Home() {
  const { t } = useTranslation();
  const { ids, entries, update, ready } = useStore();
  const { c, season } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: screen } = useWindowDimensions();
  const width = Math.min(screen, 640) - 2 * space.l;
  const [part, setPart] = useState<Part>(partNow);
  const [touched, setTouched] = useState<string | null>(null);
  const owned = ids('owned');
  const saved = [...ids('saved'), ...ids('wishlist')];
  const insights = useAsync(() => api.insights(owned, saved, season), `${owned.join()}|${saved.join()}|${season}`);

  // The best five, but no more than two of the same smell while there are others.
  const recs = insights.data?.recommendations ?? [];
  const nth = (i: number) => recs.slice(0, i).filter((r) => familyOf(r.cologne.accords) === familyOf(recs[i].cologne.accords)).length;
  const picks = [...recs.filter((_, i) => nth(i) < 2), ...recs.filter((_, i) => nth(i) >= 2)].slice(0, 5);

  // The same bottles by day and in the evening, so only the light has to move.
  const mine = owned.map((id) => entries[id]);
  const order = (p: Part) => wearOrder(mine, insights.data?.wear?.[p], season);
  const columns = width >= 540 ? 5 : 3;
  const best = [...new Set(order('day').flatMap((id, i) => [id, order('evening')[i]]))].slice(0, columns);
  const lit = order(part)[0];
  const front = entries[touched && best.includes(touched) ? touched : lit];
  const woreToday = !!front && sameDay(front.lastWorn);

  const lines = [t('home.headline'), t(`season.this.${season}`)];
  // As big as the longest line allows; long languages wrap instead of shrinking away.
  const size = Math.max(40, Math.min(76, (Math.min(screen, 640) - 2 * space.xl) / (0.52 * Math.max(...lines.map((l) => l.length)))));
  const headline = { fontSize: size, lineHeight: size * 0.98 };
  const smell = front ? smells(front.snapshot.accords, 3) : '';

  return (
    <Page top={false}>
      <ScrollView contentContainerStyle={{ paddingBottom: space.xxxl }}>
        <Wall part={part} style={{ paddingTop: insets.top }}>
          <View style={contentStyle}>
            <View style={{ alignSelf: 'flex-end', marginTop: space.s }}>
              <TextLink ink label={t('common.settings')} href={'/settings' as Href} />
            </View>
            <View accessible accessibilityRole="header" accessibilityLabel={lines.join(' ')} style={{ marginBottom: space.l }}>
              <T v="display" style={headline}>{lines[0]}</T>
              <T v="display" style={headline}>{lines[1]}</T>
            </View>
          </View>
          {ready ? (
            <Shelf
              items={best.map((id) => entries[id].snapshot)}
              columns={columns}
              width={width}
              part={part}
              lit={lit}
              chosen={front?.id}
              ghosts={!best.length}
              onPress={setTouched}
            />
          ) : <View style={{ height: 180 }} />}
        </Wall>

        <View style={contentStyle}>
          {front ? (
            <View style={{ marginTop: space.l, gap: space.l }}>
              <Segmented
                value={part}
                onChange={(p) => { setPart(p); setTouched(null); }}
                options={[{ key: 'day', label: t('shelf.day') }, { key: 'evening', label: t('shelf.evening') }]}
              />
              <View accessibilityLiveRegion="polite" style={{ gap: space.xs }}>
                <T v="title" style={{ fontSize: 32, lineHeight: 35 }}>{front.snapshot.name}</T>
                <T style={{ fontSize: 18, lineHeight: 26 }}>
                  {[front.snapshot.brand, front.id === lit ? t(`shelf.why.${part}`, { when: t(`season.this.${season}`) }) : smell ? t('cologne.smells', { smells: smell }) : null].filter(Boolean).join('. ')}
                </T>
              </View>
              <View style={{ flexDirection: 'row', gap: space.s }}>
                {woreToday ? (
                  <View accessibilityLiveRegion="polite" style={{ flexGrow: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', borderRadius: radius.s, backgroundColor: c.accentSoft }}>
                    <T style={{ fontFamily: fonts.bold }}>{t('shelf.wearing')}</T>
                  </View>
                ) : (
                  <Button
                    label={t(`shelf.wear.${part}`)}
                    style={{ flexGrow: 1 }}
                    onPress={() => { setTouched(front.id); update(front.id, { wornCount: (front.wornCount ?? 0) + 1, lastWorn: new Date().toISOString() }); }}
                  />
                )}
                <Button kind="secondary" label={t('shelf.open')} accessibilityHint={front.snapshot.name} onPress={() => router.push(`/cologne/${front.id}` as Href)} />
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xl }}>
                {owned.length > best.length ? <TextLink label={t('shelf.all', { count: owned.length })} href="/collection" /> : null}
                <TextLink label={t('home.identify')} href="/identify" />
              </View>
            </View>
          ) : ready ? (
            <View style={{ marginTop: space.xl, gap: space.l }}>
              <View style={{ gap: space.xs }}>
                <T v="heading" accessibilityRole="header">{t('shelf.empty')}</T>
                <T style={{ fontSize: 18, lineHeight: 26 }}>{t('shelf.emptyBody')}</T>
              </View>
              <View style={{ gap: space.s }}>
                <Button label={t('home.identify')} onPress={() => router.push('/identify')} />
                <Button kind="quiet" label={t('home.search')} onPress={() => router.push('/search')} />
              </View>
            </View>
          ) : null}

          <Section title={t('home.picks')}>
            <T style={{ marginTop: -space.s }}>{t(`season.blurb.${season}`)}</T>
            {insights.loading && !insights.data ? <Loading /> : null}
            {insights.error && !insights.data ? <ErrorNotice code={insights.error} onRetry={insights.reload} /> : null}
            {picks.map(({ cologne, reason }) => (
              <CologneCard key={cologne.id} item={cologne} detail={reason.type === 'similar' && reason.toName ? t('home.like', { name: reason.toName }) : undefined} />
            ))}
          </Section>
        </View>
      </ScrollView>
    </Page>
  );
}
