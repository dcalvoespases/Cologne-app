import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlatBottle } from '@/components/icons';
import { ErrorNotice } from '@/components/states';
import { Block, Button, CologneRow, CologneTile, IconButton, Picture, RowsLoading, Section, T, TextLink, UndoButton, cologneHref, contentStyle, pageScroll, linkProps, usePress, useWidth } from '@/components/ui';
import { smellsLike } from '@/i18n';
import { api } from '@/lib/api';
import { useStore, useTheme } from '@/lib/store';
import { familyOf, radius, space, suits, type } from '@/lib/theme';
import { useAsync } from '@/lib/useAsync';
import { canUndo, choose, partNow, sameDay, undoPatch, wearDay, wearOrder, wearPatch, wornPart, type Part } from '@/lib/wear';

export default function Home() {
  const { t } = useTranslation();
  const { ids, entries, update, ready } = useStore();
  const { c, season } = useTheme();
  const insets = useSafeAreaInsets();
  const { height: screen } = useWindowDimensions();
  // Measured on the full-width band, so the layout follows the room really there.
  const band = useWidth();
  const press = usePress();
  const owned = ids('owned');
  const saved = [...ids('saved'), ...ids('wishlist')];
  const insights = useAsync(() => api.insights(owned, saved, season), `${owned.join()}|${saved.join()}|${season}`);

  // The clock, read again on coming back to the app, so the date, the season and the part of the day are never stale.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') setNow(new Date()); });
    return () => sub.remove();
  }, []);
  const day = wearDay(now);
  // Today or Tonight follows the clock; a choice lasts for the rest of that wear day only.
  const [chose, setChose] = useState<{ day: string; part: Part } | null>(null);
  const part = chose?.day === day ? chose.part : partNow(now);

  // The pick is decided once per wear day, season, part and set of bottles: from the server's answer for that same set,
  // its error, or after 1.2 s. Later answers never swap it.
  const key = `${day}|${season}|${part}|${[...owned].sort().join()}`;
  const [waited, setWaited] = useState('');
  useEffect(() => { const timer = setTimeout(() => setWaited(key), 1200); return () => clearTimeout(timer); }, [key]);
  const [decided, setDecided] = useState<Record<string, { order: string[]; front: string; after?: string }>>({});
  const answered = !insights.loading && (insights.data || insights.error);
  if (ready && owned.length && (answered || waited === key) && !decided[key]) {
    const order = wearOrder(owned.map((id) => entries[id]), insights.loading ? undefined : insights.data?.wear?.[part], season);
    setDecided((d) => ({ ...d, [key]: { order, ...choose(order, entries, season, now) } }));
  }
  const pick = decided[key];
  // What was worn in this part of this wear day is shown as a fact, not as a recommendation.
  const worn = pick && owned.find((id) => sameDay(entries[id].lastWorn, now) && wornPart(entries[id]) === part);
  const frontId = worn ?? pick?.front;
  const front = frontId ? entries[frontId] : undefined;
  const others = pick ? pick.order.filter((id) => id !== frontId).slice(0, 3) : [];

  const why = () => {
    if (!front) return '';
    const plain = smellsLike(front.snapshot.accords, 3);
    // "Best" only when it is the pick among two or more, and only for a season it is made for.
    if (front.id !== pick.front || owned.length < 2) return plain;
    const after = pick.after && entries[pick.after];
    if (after) return t('home.again', { name: after.snapshot.name, season: t(`season.the.${season}`) });
    if (front.id !== pick.order[0]) return plain;
    if (suits(front.snapshot.seasons, season)) return t(`home.why.${part}`, { when: t(`season.this.${season}`) });
    // "None is made for winter" only when every bottle's seasons are known.
    return owned.every((id) => entries[id].snapshot.seasons.length) ? t(`home.closest.${part}`, { season: t(`season.the.${season}`) }) : plain;
  };

  // From 700 px of room the bottle goes to the left of its name, so a phone on its side still shows both.
  const wide = band.width - 2 * space.l >= 700;
  // The column's width inside its margins.
  const width = Math.max(0, Math.min(band.width, 960) - 2 * space.l);
  const tile = Math.round(Math.min(360, Math.max(240, screen * 0.42)));
  const tileW = wide ? Math.min(360, width * 0.45) : width;
  const tiles = Math.min(200, (width - 2 * space.m) / 3);

  return (
    <ScrollView {...pageScroll} style={{ backgroundColor: c.bg }} contentContainerStyle={{ paddingBottom: space.xxxl }}>
      <View style={{ backgroundColor: c.accentSoft, paddingTop: insets.top }} onLayout={band.onLayout}>
        <View style={[contentStyle, { paddingBottom: space.xl }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 64 }}>
            {front ? (
              <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: space.l }}>
                {(['day', 'evening'] as const).map((p) => (
                  <Pressable key={p} accessibilityRole="tab" aria-selected={part === p} onPress={() => setChose({ day, part: p })}
                    style={(s) => [{ minHeight: 44, justifyContent: 'center', borderRadius: radius.s }, s.pressed && part !== p && { opacity: 0.7 }]}>
                    <Text style={[type.title, { color: part === p ? c.ink : c.muted }]}>{t(`home.${p}`)}</Text>
                  </Pressable>
                ))}
              </View>
            ) : <T v="title" accessibilityRole="header">{t('home.day')}</T>}
            <IconButton icon="gear" label={t('common.settings')} onPress={() => router.push('/settings' as Href)} />
          </View>

          <View style={wide ? { flexDirection: 'row', gap: space.xl, alignItems: 'center' } : { gap: space.l }}>
            <View style={{ width: tileW }}>
              {front ? (
                <Pressable {...linkProps(cologneHref(front.id))} accessibilityLabel={front.snapshot.name} onPressIn={press.onPressIn} onPressOut={press.onPressOut} style={{ borderRadius: radius.m }}>
                  <Animated.View style={press.style}><Picture item={front.snapshot} height={tile} trim /></Animated.View>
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
                    <T v="title" accessibilityRole="header" numberOfLines={2}>{front.snapshot.name}</T>
                    <T>{why()}</T>
                  </View>
                  {front.id === worn ? (
                    // Undo sits beside the state, so nothing below moves.
                    <View style={{ flexDirection: 'row', gap: space.s }}>
                      <Button kind="chosen" label={t(`home.wearing.${part}`)} style={{ flex: 1, backgroundColor: c.surface, borderColor: c.surface }} />
                      {canUndo(front, now) ? <UndoButton onPress={() => update(front.id, undoPatch(front))} /> : null}
                    </View>
                  ) : (
                    <Button label={t(`home.wear.${part}`)} onPress={() => update(front.id, wearPatch(front, part))} />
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
                // The same heights as brand, name, reason and button, so nothing jumps when the pick arrives.
                <>
                  <View style={{ gap: space.xs }}>
                    <View style={{ height: 24, justifyContent: 'center' }}><Block w="30%" h={16} /></View>
                    <View style={{ height: 36, justifyContent: 'center' }}><Block w="70%" h={30} /></View>
                    <View style={{ height: 48, gap: space.s, justifyContent: 'center' }}><Block w="85%" h={16} /><Block w="50%" h={16} /></View>
                  </View>
                  <Block w="100%" h={52} r={radius.m} />
                </>
              )}
            </View>
          </View>
        </View>
      </View>

      <View style={contentStyle}>
        {front && others.length ? (
          <Section title={t('home.more')} action={owned.length > others.length + 1 ? <TextLink label={t('home.all', { count: owned.length })} href="/collection" /> : undefined}>
            <View style={{ flexDirection: 'row', gap: space.m }}>
              {width ? others.map((id) => <CologneTile key={id} item={entries[id].snapshot} width={tiles} />) : null}
            </View>
          </Section>
        ) : ready && !pick && owned.length >= 2 ? (
          // Its room is kept while the pick is decided, so the picks below don't jump down.
          <Section title={t('home.more')}>
            <View style={{ flexDirection: 'row', gap: space.m }}>
              {width ? owned.slice(0, Math.min(3, owned.length - 1)).map((id) => (
                <View key={id} style={{ width: tiles, gap: space.s }}><Block w={tiles} h={tiles} r={radius.m} /><View style={{ height: 24 }} /></View>
              )) : null}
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
