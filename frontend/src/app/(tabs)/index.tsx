import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton, T, cologneHref, linkProps, pageScroll, useLater } from '@/components/ui';
import { api } from '@/lib/api';
import { QUIET, familyOf, suits } from '@/lib/theme';
import { INK, WHITE, wallGround } from '@/lib/colour';
import { useStore, useTheme } from '@/lib/store';
import { useAsync } from '@/lib/useAsync';
import { choose, partNow, wearDay, wearOrder, wornIn, type Part } from '@/lib/wear';
import { Bottle, Drawing, ErrorNote, FlaskArt, LookButton, Panel, Press, Wall, lineOf, tintOf, useBarSpace, useMargin, useWallColumns } from '@/look';
import { WORDS_FIT } from '@/look/press';
import { Scene, sceneTones } from '@/look/Scene';

export default function Home() {
  const { t } = useTranslation();
  const { ids, entries, ready, now } = useStore();
  const { season } = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions(), bar = useBarSpace(), margin = useMargin();
  // The room above the bottom bar, and what the panel takes of it: the scene gets the rest. The first guesses are the usual sizes.
  const [room, setRoom] = useState({ width: window.width, height: window.height - 57 });
  const [panel, setPanel] = useState(326);
  const owned = ids('owned');
  const saved = [...ids('saved'), ...ids('wishlist')];
  const insights = useAsync(() => api.insights(owned, saved, season), `${owned.join()}|${saved.join()}|${season}`);

  const day = wearDay(now);
  // Today or Tonight follows the clock; a choice lasts for the rest of that wear day only.
  const [chose, setChose] = useState<{ day: string; part: Part } | null>(null);
  const part = chose?.day === day ? chose.part : partNow(now);

  // The pick is decided once per wear day, season, part and set of bottles: from the server's answer for that same set,
  // its error, or after 1.2 s. Later answers never swap it.
  const asked = `${day}|${season}|${[...owned].sort().join()}`, key = `${asked}|${part}`;
  const [waited, setWaited] = useState('');
  useEffect(() => { const timer = setTimeout(() => setWaited(asked), 1200); return () => clearTimeout(timer); }, [asked]);
  const [decided, setDecided] = useState<Record<string, { order: string[]; front: string; after?: string }>>({});
  const answered = !insights.loading && (insights.data || insights.error);
  if (ready && owned.length && (answered || waited === asked) && !decided[key]) {
    const order = wearOrder(owned.map((id) => entries[id]), insights.loading ? undefined : insights.data?.wear?.[part], season);
    setDecided((d) => ({ ...d, [key]: { order, ...choose(order, entries, season, now) } }));
  }
  const pick = decided[key];
  // What was worn in this part of this wear day, the latest if more than one, is shown as a fact, not as a recommendation.
  const wornNow = (id: string) => wornIn(entries[id], part, now) ?? '';
  const worn = pick && owned.filter(wornNow).sort((a, b) => wornNow(b).localeCompare(wornNow(a)))[0];
  const frontId = worn ?? pick?.front;
  const front = frontId ? entries[frontId] : undefined;
  const others = pick ? pick.order.filter((id) => id !== frontId).slice(0, 3) : [];

  /** Why this one. Nothing to say when it isn't the pick, or is the only one: its smells are right below. */
  const why = () => {
    if (!front || front.id !== pick.front || owned.length < 2) return '';
    const after = pick.after && entries[pick.after];
    if (after) return t('home.again', { name: after.snapshot.name, season: t(`season.the.${season}`) });
    if (front.id !== pick.order[0]) return '';
    if (suits(front.snapshot.seasons, season)) return t(`home.why.${part}`, { when: t(`season.this.${season}`) });
    // "None is made for winter" only when every bottle's seasons are known.
    return owned.every((id) => entries[id].snapshot.seasons.length) ? t(`home.closest.${part}`, { season: t(`season.the.${season}`) }) : '';
  };

  const empty = ready && !owned.length;
  // From 700 px of room the bottle goes to the left of its panel, so a phone on its side still shows both.
  const wide = room.width >= 700, height = room.height - bar;
  const scene = { width: wide ? Math.round(room.width * 0.55) : room.width, height: wide ? Math.max(320, Math.min(640, height)) : Math.max(300, height - panel + 12) };
  const { ink, soft } = sceneTones(front ? tintOf(front.snapshot) : null, season, part);
  const more = insights.data?.recommendations ?? [];
  const like = Object.fromEntries(more.flatMap(({ cologne, reason }) => (reason.type === 'similar' && reason.toName ? [[cologne.id, reason.toName]] : [])));

  return (
    <ScrollView {...pageScroll} style={{ backgroundColor: WHITE }} contentContainerStyle={{ paddingBottom: bar }} onLayout={(e) => setRoom(e.nativeEvent.layout)}>
      <View style={wide && styles.sides}>
        {/* Big letters may need more than its height: then it grows, so the panel never covers them. */}
        <View style={{ width: scene.width, minHeight: scene.height }}>
          <Scene item={front?.snapshot} season={season} part={part} {...scene}>{empty ? <Unknown height={scene.height * 0.7} /> : null}</Scene>
          <View pointerEvents="box-none" style={{ paddingTop: insets.top + (scene.height < 440 ? 12 : 32), paddingLeft: margin, paddingBottom: 20 }}>
            <View style={styles.top}>
              {empty ? <T v="title" accessibilityRole="header" style={{ color: ink }}>{t(`home.${part}`)}</T> : (
                <View accessibilityRole="tablist" style={styles.parts}>
                  {(['day', 'evening'] as const).map((p) => (
                    <Pressable key={p} accessibilityRole="tab" aria-selected={part === p} onPress={() => setChose({ day, part: p })} style={styles.part}>
                      <T v="title" style={{ color: part === p ? ink : soft }}>{t(`home.${p}`)}</T>
                    </Pressable>
                  ))}
                </View>
              )}
              <IconButton icon="gear" label={t('common.settings')} color={ink} onPress={() => router.push('/settings' as Href)} />
            </View>
            <T accessibilityLiveRegion="polite" style={[styles.why, { color: ink }]}>{why()}</T>
          </View>
        </View>

        <View style={[styles.panel, wide && styles.side]} onLayout={(e) => setPanel(Math.round(e.nativeEvent.layout.height))}>
          {front ? <Panel key={front.id} item={front.snapshot} part={part} level={1} /> : empty ? (
            <View style={{ padding: margin, gap: 8 }}>
              <T v="name" accessibilityRole="header">{t('home.empty')}</T>
              <T style={{ marginBottom: 8 }}>{t('home.emptyBody')}</T>
              <LookButton icon="camera" label={t('home.identify')} onPress={() => router.push('/identify')} />
              <LookButton kind="outline" label={t('home.search')} onPress={() => router.push('/search')} />
            </View>
          ) : <Coming />}
        </View>
      </View>

      {others.length ? (
        <>
          <Title text={t(`home.also.${part}`)}>
            {owned.length > others.length + 1 ? (
              <Pressable {...linkProps('/collection')} hitSlop={{ left: 12, right: 12 }} style={styles.all}><T v="label">{t('home.all', { count: owned.length })}</T></Pressable>
            ) : null}
          </Title>
          <View style={styles.row}>
            {others.map((id, i) => {
              const { snapshot } = entries[id];
              return (
                <Press key={id} href={cologneHref(id)} accessibilityLabel={snapshot.name} style={[styles.other, WORDS_FIT, { backgroundColor: wallGround(tintOf(snapshot)), paddingLeft: i ? 12 : margin }]}>
                  <T bold style={styles.otherName}>{snapshot.name}</T>
                  <View style={[styles.otherBottle, { left: i ? 0 : 8 }]}><Bottle item={snapshot} height={Math.min(142, room.width / others.length)} blend /></View>
                </Press>
              );
            })}
          </View>
        </>
      ) : null}

      <Title text={t(`season.blurb.${season}`).replace(/\.$/, '')} />
      {more.length ? <Wall items={picks(more)} line={(item) => (like[item.id] ? t('home.like', { name: like[item.id] }) : lineOf(item))} />
        : insights.error && !insights.loading ? <ErrorNote code={insights.error} onRetry={insights.reload} /> : <WallComing />}
    </ScrollView>
  );
}

function Title({ text, children }: { text: string; children?: React.ReactNode }) {
  return <View style={[styles.title, { paddingHorizontal: useMargin() }]}><T v="section" accessibilityRole="header" style={styles.titleText}>{text}</T>{children}</View>;
}

/** A bottle nobody has photographed yet, on its open box. */
function Unknown({ height }: { height: number }) {
  return (
    <View aria-hidden style={{ alignItems: 'center', marginRight: 52 }}>
      <FlaskArt shape="square" height={height * 0.62} fill={WHITE} style={{ zIndex: 1 }} />
      <T style={[styles.mark, { top: height * 0.29, fontSize: height * 0.22, lineHeight: height * 0.3 }]}>?</T>
      <Drawing box="0 0 120 80" width={height * 0.6} height={height * 0.4} style={{ marginTop: -height * 0.035 }}
        shapes={[['#C9A54E', 'M2 8L30 0H118L90 8z'], ['#E3C36B', 'M2 8H90V20H2z'], ['#B8923E', 'M90 8L118 0V12L90 20z'], ['#F7F2E6', 'M0 20H90V80H0z'], ['#B4A896', 'M90 20L120 11V80H90z']]} />
    </View>
  );
}

/** The panel's shape in grey while the pick is being decided. */
function Coming() {
  const { t } = useTranslation();
  const late = useLater(), margin = useMargin();
  const block = (width: number, height: number) => <View style={{ width, height, borderRadius: 8, backgroundColor: QUIET }} />;
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={t('common.loading')} style={{ height: 326 }}>
      {late ? (
        <>
          <View style={{ height: 68, justifyContent: 'center', gap: 8, paddingHorizontal: margin }}>{block(180, 20)}{block(120, 12)}</View>
          <View style={{ height: 96, backgroundColor: QUIET }} />
          <View style={{ padding: margin, gap: 24 }}>{block(220, 58)}{block(320, 50)}</View>
        </>
      ) : null}
    </View>
  );
}

function WallComing() {
  const columns = useWallColumns(), late = useLater();
  return <View style={styles.wall}>{Array.from({ length: columns * 2 }, (_, i) => <View key={i} style={{ width: `${100 / columns}%`, height: 250, borderWidth: 1, borderColor: WHITE, backgroundColor: late ? QUIET : WHITE }} />)}</View>;
}

/** The best five, but no more than two of the same smell while there are others. */
function picks<C extends { accords: string[] }>(recs: { cologne: C }[]): C[] {
  const all = recs.map((r) => r.cologne);
  const nth = (i: number) => all.slice(0, i).filter((c) => familyOf(c.accords) === familyOf(all[i].accords)).length;
  return [...all.filter((_, i) => nth(i) < 2), ...all.filter((_, i) => nth(i) >= 2)].slice(0, 5);
}

const styles = StyleSheet.create({
  sides: { flexDirection: 'row' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: 8, minHeight: 48 },
  parts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, flexShrink: 1 },
  part: { minHeight: 48, justifyContent: 'center' },
  why: { maxWidth: 260 },
  panel: { backgroundColor: WHITE, borderTopLeftRadius: 12, borderTopRightRadius: 12, marginTop: -12, overflow: 'hidden' },
  side: { flex: 1, marginTop: 0, borderTopLeftRadius: 0, borderTopRightRadius: 0, alignSelf: 'center' },
  title: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 16, rowGap: 15, paddingTop: 28, paddingBottom: 12 },
  titleText: { flexShrink: 1 },
  all: { minHeight: 48, marginVertical: -15, justifyContent: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap' },
  other: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minHeight: 240, paddingTop: 12, paddingRight: 8, paddingBottom: 160 },
  otherName: { color: INK, lineHeight: 20 },
  otherBottle: { position: 'absolute', right: 0, bottom: 12, alignItems: 'center' },
  mark: { position: 'absolute', zIndex: 2, color: INK, fontFamily: 'FamiljenGrotesk_700Bold' },
  wall: { flexDirection: 'row', flexWrap: 'wrap' },
});
