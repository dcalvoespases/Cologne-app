import { router, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlatBottle } from '@/components/icons';
import { ErrorNotice } from '@/components/states';
import { Block, Button, CologneRow, CologneTile, IconButton, Picture, RowsLoading, Section, T, TextLink, contentStyle, useWidth } from '@/components/ui';
import { smells } from '@/i18n';
import { api } from '@/lib/api';
import { useStore, useTheme } from '@/lib/store';
import { familyOf, radius, space, suits, type } from '@/lib/theme';
import { useAsync } from '@/lib/useAsync';
import { partNow, sameDay, wearOrder, type Part } from '@/lib/wear';

export default function Home() {
  const { t } = useTranslation();
  const { ids, entries, update, ready } = useStore();
  const { c, season } = useTheme();
  const insets = useSafeAreaInsets();
  const { height: screen } = useWindowDimensions();
  // Measured on the full-width band, so the layout follows the room really there.
  const band = useWidth();
  const owned = ids('owned');
  const saved = [...ids('saved'), ...ids('wishlist')];
  const insights = useAsync(() => api.insights(owned, saved, season), `${owned.join()}|${saved.join()}|${season}`);

  // Today or tonight follows the clock, also on coming back to the app, until you choose.
  const [part, setPart] = useState<Part>(partNow);
  const chose = useRef(false);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active' && !chose.current) setPart(partNow()); });
    return () => sub.remove();
  }, []);

  // The pick is decided once: when the server answers, fails, or after 1.2 s. Later answers never swap it.
  const [waited, setWaited] = useState(false);
  useEffect(() => { const timer = setTimeout(() => setWaited(true), 1200); return () => clearTimeout(timer); }, []);
  const [decided, setDecided] = useState<Record<string, { order: string[]; front: string }>>({});
  const key = `${part}|${[...owned].sort().join()}`;
  if (ready && owned.length && (insights.data || insights.error || waited) && !decided[key]) {
    const order = wearOrder(owned.map((id) => entries[id]), insights.data?.wear?.[part], season);
    // A bottle already worn today stays in front by day; that is a fact, not a recommendation.
    const worn = part === 'day' ? order.find((id) => sameDay(entries[id].lastWorn)) : undefined;
    setDecided((d) => ({ ...d, [key]: { order, front: worn ?? order[0] } }));
  }
  const pick = decided[key];
  const front = pick && entries[pick.front];
  const others = pick ? pick.order.filter((id) => id !== pick.front).slice(0, 3) : [];
  const [undo, setUndo] = useState<{ id: string; wornCount?: number; lastWorn?: string } | null>(null);

  const why = () => {
    if (!front) return '';
    const smell = smells(front.snapshot.accords, 3);
    const plain = smell ? t('cologne.smells', { smells: smell }) : '';
    // "Best" only when it is the pick among two or more, and only for a season it is made for.
    if (front.id !== pick.order[0] || owned.length < 2) return plain;
    return suits(front.snapshot.seasons, season)
      ? t(`home.why.${part}`, { when: t(`season.this.${season}`) })
      : t(`home.closest.${part}`, { season: t(`season.the.${season}`) });
  };

  // From 700 px of room the bottle goes to the left of its name, so a phone on its side still shows both.
  const wide = band.width - 2 * space.l >= 700;
  // The column's width inside its margins.
  const width = Math.max(0, Math.min(band.width, wide ? 960 : 640) - 2 * space.l);
  const tile = Math.round(Math.min(360, Math.max(240, screen * 0.42)));
  const tileW = wide ? Math.min(360, width * 0.45) : width;
  const tiles = Math.min(200, (width - 2 * space.m) / 3);

  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ paddingBottom: space.xxxl }}>
      <View style={{ backgroundColor: c.accentSoft, paddingTop: insets.top }} onLayout={band.onLayout}>
        <View style={[contentStyle, { maxWidth: wide ? 960 : 640, paddingBottom: space.xl }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 64 }}>
            {front ? (
              <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: space.l }}>
                {(['day', 'evening'] as const).map((p) => (
                  <Pressable key={p} accessibilityRole="tab" aria-selected={part === p} onPress={() => { chose.current = true; setPart(p); }}
                    style={(s) => [{ minHeight: 44, justifyContent: 'center', borderRadius: radius.s }]}>
                    <Text accessibilityRole="header" style={[type.title, { color: part === p ? c.ink : c.muted }]}>{t(`home.${p}`)}</Text>
                  </Pressable>
                ))}
              </View>
            ) : <T v="title" accessibilityRole="header">{t('home.day')}</T>}
            <IconButton icon="gear" label={t('common.settings')} onPress={() => router.push('/settings' as Href)} />
          </View>

          <View style={wide ? { flexDirection: 'row', gap: space.xl, alignItems: 'center' } : { gap: space.l }}>
            <View style={{ width: tileW }}>
              {front ? (
                <Pressable accessibilityRole="link" accessibilityLabel={front.snapshot.name} onPress={() => router.push(`/cologne/${front.id}` as Href)} style={(s) => [{ borderRadius: radius.m }]}>
                  <Picture item={front.snapshot} height={tile} />
                </Pressable>
              ) : (
                <View style={{ height: tile, borderRadius: radius.m, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
                  {ready && !owned.length ? <FlatBottle id="empty" accords={[]} height={tile * 0.6} /> : null}
                </View>
              )}
            </View>

            <View style={{ flex: wide ? 1 : undefined, gap: space.l }}>
              {front ? (
                <>
                  <View accessibilityLiveRegion="polite" style={{ gap: space.xs }}>
                    <T tone="muted">{front.snapshot.brand}</T>
                    <T v="title" numberOfLines={2}>{front.snapshot.name}</T>
                    <T>{why()}</T>
                  </View>
                  {sameDay(front.lastWorn) ? (
                    // Undo sits beside the state, so nothing below moves.
                    <View style={{ flexDirection: 'row', gap: space.s }}>
                      <Button kind="chosen" label={t(`home.wearing.${part}`)} style={{ flex: 1, backgroundColor: c.surface, borderColor: c.surface }} />
                      {undo?.id === front.id ? (
                        <Button kind="secondary" label={t('common.undo')} onPress={() => { update(undo.id, { wornCount: undo.wornCount, lastWorn: undo.lastWorn }); setUndo(null); }} />
                      ) : null}
                    </View>
                  ) : (
                    <Button
                      label={t(`home.wear.${part}`)}
                      onPress={() => {
                        setUndo({ id: front.id, wornCount: front.wornCount, lastWorn: front.lastWorn });
                        update(front.id, { wornCount: (front.wornCount ?? 0) + 1, lastWorn: new Date().toISOString() });
                      }}
                    />
                  )}
                </>
              ) : ready && !owned.length ? (
                <>
                  <View style={{ gap: space.xs }}>
                    <T v="heading" accessibilityRole="header">{t('home.empty')}</T>
                    <T>{t('home.emptyBody')}</T>
                  </View>
                  <View style={{ gap: space.xs }}>
                    <Button label={t('home.identify')} onPress={() => router.push('/identify')} />
                    <Button kind="quiet" label={t('home.search')} onPress={() => router.push('/search')} />
                  </View>
                </>
              ) : (
                <View style={{ gap: space.s }}>
                  <Block w="30%" h={16} />
                  <Block w="70%" h={30} />
                  <Block w="85%" h={16} />
                  <View style={{ marginTop: space.s }}><Block w="100%" h={52} r={radius.m} /></View>
                </View>
              )}
            </View>
          </View>
        </View>
      </View>

      <View style={[contentStyle, { maxWidth: wide ? 960 : 640 }]}>
        {front && others.length ? (
          <Section title={t('home.more')} action={owned.length > others.length + 1 ? <TextLink label={t('home.all', { count: owned.length })} href="/collection" /> : undefined}>
            <View style={{ flexDirection: 'row', gap: space.m }}>
              {width ? others.map((id) => <CologneTile key={id} item={entries[id].snapshot} width={tiles} />) : null}
            </View>
          </Section>
        ) : null}

        <Section title={t('home.picks')}>
          <T tone="muted" style={{ marginTop: -space.xs }}>{t(`season.blurb.${season}`)}</T>
          {insights.loading && !insights.data ? <RowsLoading /> : null}
          {insights.error && !insights.data ? <ErrorNotice code={insights.error} onRetry={insights.reload} /> : null}
          <View>
            {picks(insights.data?.recommendations ?? []).map(({ cologne, reason }) => (
              <CologneRow key={cologne.id} item={cologne} detail={reason.type === 'similar' && reason.toName ? t('home.like', { name: reason.toName }) : undefined} />
            ))}
          </View>
        </Section>
      </View>
    </ScrollView>
  );
}

/** The best five, but no more than two of the same smell while there are others. */
function picks<R extends { cologne: { accords: string[] } }>(recs: R[]) {
  const nth = (i: number) => recs.slice(0, i).filter((r) => familyOf(r.cologne.accords) === familyOf(recs[i].cologne.accords)).length;
  return [...recs.filter((_, i) => nth(i) < 2), ...recs.filter((_, i) => nth(i) >= 2)].slice(0, 5);
}
