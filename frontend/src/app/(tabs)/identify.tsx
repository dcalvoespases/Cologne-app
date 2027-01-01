import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Suspense, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { cubicBezier, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '@/components/icons';
import { IconButton, T, pageScroll } from '@/components/ui';
import type { IdentifyResult } from '@/lib/api';
import { INK, WHITE } from '@/lib/colour';
import { useTheme } from '@/lib/store';
import { SEASON_TONES, ease } from '@/lib/theme';
import { Bottle, LookButton, Row, lineOf, useBarSpace, useMargin } from '@/look';
import { Furniture, inkOn } from '@/look/Furniture';
import { lazySheet } from '@/look/lazySheet';
import { useIdentify } from '@/look/useIdentify';

const form = () => import('@/look/AddForm');
const AddForm = lazySheet<{ name?: string; photo?: string }>('add.title', form);

const NICHE = require('../../../assets/images/furniture/37-niche.webp');
const SIDES = require('../../../assets/images/furniture/37-sides.webp');
const PLATE = require('../../../assets/images/furniture/41-plate.webp');

export default function Identify() {
  const { t } = useTranslation();
  const { look } = useTheme();
  const insets = useSafeAreaInsets(), reduce = useReducedMotion();
  const window = useWindowDimensions(), bar = useBarSpace(), margin = useMargin();
  // The room above the bottom bar, and what the panel takes of it, as on Today.
  const [room, setRoom] = useState({ width: window.width, height: window.height - 57 });
  const { st, photo, pick, retry, reset } = useIdentify();
  const [adding, setAdding] = useState<{ name?: string; photo?: string } | null>(null);
  // Fetched in the quiet moment before it is needed, so it opens at once and without a connection.
  useEffect(() => { form().catch(() => undefined); }, []);
  const res = st.s === 'done' ? st.res : null;
  const words = res?.words.filter((w) => w.length > 2).slice(0, 4).join(' ') ?? '';

  const take = <LookButton icon="camera" label={t('identify.take')} onPress={() => pick(true)} />;
  const choose = <LookButton kind="outline" label={t('identify.choose')} onPress={() => pick(false)} style={styles.half} />;
  const type = <LookButton kind="outline" label={t('identify.type')} onPress={() => setAdding({})} style={styles.half} />;
  const another = <LookButton kind="outline" label={t('identify.another')} onPress={() => pick(true)} />;
  const search = <LookButton kind="quiet" label={words ? t('identify.searchWords', { words }) : t('identify.searchInstead')} onPress={() => router.push({ pathname: '/search', params: words ? { q: words } : {} })} />;
  const mine = (label: string, kind?: 'outline') => <LookButton kind={kind} label={t(label)} onPress={() => setAdding({ name: res?.proposedName ?? '', photo })} />;

  /** What happened, what it means, and the next step first. */
  const say = (title: string, body: string, next: ReactNode) => (
    <>
      <View style={styles.words}>
        <T v="name" accessibilityRole="header">{t(title)}</T>
        {body ? <T>{t(body)}</T> : null}
      </View>
      {next}
    </>
  );
  const problem = (code: string) => {
    switch (code) {
      case 'camera': return say('identify.cameraDenied', '', <><LookButton label={t('identify.choose')} onPress={() => pick(false)} />{type}</>);
      case 'not_image': return say('identify.notImageTitle', 'identify.notImageBody', <>{take}<View style={styles.pair}>{choose}{type}</View></>);
      case 'image_too_large': return say('identify.tooBigTitle', 'identify.tooBigBody', <>{take}<View style={styles.pair}>{choose}{type}</View></>);
      // Sending the same photo again wouldn't help.
      case 'unreadable_image': return say('identify.noTextTitle', 'identify.nothingBody', <>{mine('identify.addMyself')}{another}{search}</>);
      default: {
        const kind = code === 'offline' || code === 'busy' ? code : 'error';
        return say(`common.${kind}Title`, `common.${kind}Body`, <><LookButton label={t('common.retry')} onPress={retry} />{another}</>);
      }
    }
  };
  const answer = (r: IdentifyResult) => {
    const rows = r.candidates.slice(0, r.confident ? 1 : 3);
    if (!rows.length) return say(r.words.length ? 'identify.nothingTitle' : 'identify.noTextTitle', 'identify.nothingBody', <>{mine('identify.addMyself')}{another}{search}</>);
    return (
      <>
        <T v="name" accessibilityRole="header">{t(r.confident ? 'identify.found' : 'identify.which')}</T>
        <View style={{ gap: 2, marginVertical: 8, marginHorizontal: -margin }}>{rows.map((x) => <Row key={x.id} item={x} line={lineOf({ brand: x.brand, price: null })} />)}</View>
        {r.confident ? mine('identify.addMyself', 'outline') : mine('identify.none')}
        {another}
        {words && !r.confident ? search : null}
      </>
    );
  };

  const wide = room.width >= 700, ink = inkOn(look);
  const width = wide ? Math.round(room.width * 0.55) : room.width;
  // The picture of the shelf is 480 by 560 around its empty place; a narrow phone makes it smaller.
  const u = Math.min(1, width / 412);
  const at = (left: number, top: number, w: number, h: number) => ({ position: 'absolute', left: left * u, top: top * u, width: w * u, height: h * u }) as const;
  // What is known to stand in the place: the one bottle it is sure of.
  const found = res?.confident ? res.candidates[0] : undefined;
  return (
    <ScrollView {...pageScroll} style={{ backgroundColor: WHITE }} contentContainerStyle={{ paddingBottom: bar }} onLayout={(e) => setRoom(e.nativeEvent.layout)}>
      <View style={wide && styles.sides}>
        <View style={{ width }}>
          <View style={[styles.head, { paddingTop: insets.top + 13, paddingHorizontal: margin, backgroundColor: SEASON_TONES[look] }]}>
            <T v="title" accessibilityRole="header" style={{ color: ink }}>{t('identify.title')}</T>
            <T v="second" style={{ color: ink, maxWidth: 320 }}>{t('identify.body')}</T>
          </View>
        <Furniture look={look} picture={NICHE} fit="cover" style={{ flexGrow: 1 }}>
          <View style={{ width: 480 * u, height: 500 * u, alignSelf: 'center', marginHorizontal: (width - 480 * u) / 2 }}>
            <Furniture.Art source={SIDES} style={at(0, 0, 480, 560)} />
            <View style={at(174, 134, 134, 292)}>
              {found ? <View style={styles.found}><Bottle item={found} height={270 * u} /></View>
                : photo ? <Image source={{ uri: `data:image/webp;base64,${photo}` }} contentFit="cover" accessible={false} accessibilityIgnoresInvertColors style={StyleSheet.absoluteFill} />
                  : (
                    <Pressable accessibilityRole="button" accessibilityLabel={t('identify.take')} onPress={() => pick(true)} style={(p) => [styles.hole, p.pressed && { opacity: 0.6 }]}>
                      <Icon name="camera" color={ink} size={44} />
                    </Pressable>
                  )}
              {/* The corners show where it goes, and close in on the photo while it is read. */}
              {res || (st.s === 'error' && photo) ? null : (
                <Animated.View aria-hidden style={[StyleSheet.absoluteFill, { pointerEvents: 'none', transitionProperty: 'transform', transitionDuration: reduce ? 0 : 260, transitionTimingFunction: cubicBezier(...ease), transform: [{ scale: st.s === 'reading' ? 0.9 : 1 }] }]}>
                  {CORNERS.map((corner, i) => <View key={i} style={[styles.corner, corner, { borderColor: ink }]} />)}
                </Animated.View>
              )}
            </View>
            <View style={at(161, 456, 158, 41.4)}>
              <Furniture.Art source={PLATE} style={StyleSheet.absoluteFill} />
              <View style={styles.plate}><T v="label" numberOfLines={1} style={{ color: INK }}>{found?.name ?? t('identify.free')}</T></View>
            </View>
          </View>
          {photo ? <View style={[styles.stop, { top: insets.top + 12 }]}><IconButton icon="close" color={INK} label={t(st.s === 'reading' ? 'common.cancel' : 'common.close')} onPress={reset} /></View> : null}
        </Furniture>
        </View>

        <View accessibilityLiveRegion="polite" style={[styles.panel, wide && styles.side, { padding: margin }]}>
          {st.s === 'idle' ? <>{take}<View style={styles.pair}>{choose}{type}</View></>
            : st.s === 'reading' ? <View style={styles.reading}><T v="name" accessibilityRole="header">{t('identify.reading')}</T></View>
              : st.s === 'error' ? problem(st.code) : answer(st.res)}
        </View>
      </View>
      {adding ? <Suspense fallback={null}><AddForm {...adding} onClose={(id?: string) => { setAdding(null); if (id) reset(); }} /></Suspense> : null}
    </ScrollView>
  );
}

const CORNERS = [
  { left: 4, top: 4, borderLeftWidth: 3, borderTopWidth: 3 }, { right: 4, top: 4, borderRightWidth: 3, borderTopWidth: 3 },
  { left: 4, bottom: 4, borderLeftWidth: 3, borderBottomWidth: 3 }, { right: 4, bottom: 4, borderRightWidth: 3, borderBottomWidth: 3 },
] as const;

const styles = StyleSheet.create({
  sides: { flexDirection: 'row' },
  head: { paddingBottom: 10, gap: 2, zIndex: 1 },
  hole: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  found: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  plate: { position: 'absolute', left: 16, right: 16, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  corner: { position: 'absolute', width: 26, height: 26 },
  stop: { position: 'absolute', right: 12, zIndex: 1, backgroundColor: WHITE, borderRadius: 12 },
  panel: { backgroundColor: WHITE, borderTopLeftRadius: 12, borderTopRightRadius: 12, marginTop: -12, gap: 8 },
  side: { flex: 1, marginTop: 0, borderTopLeftRadius: 0, borderTopRightRadius: 0, alignSelf: 'center' },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  half: { flexGrow: 1, flexBasis: 150 },
  words: { gap: 4, marginBottom: 8 },
  // As high as the buttons it replaces, so the photo doesn't jump.
  reading: { minHeight: 108, justifyContent: 'center' },
});
