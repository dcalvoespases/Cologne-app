import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Suspense, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { cubicBezier, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton, T, pageScroll } from '@/components/ui';
import type { IdentifyResult } from '@/lib/api';
import { INK, WHITE } from '@/lib/colour';
import { ease } from '@/lib/theme';
import { LookButton, Row, lineOf, useBarSpace, useMargin } from '@/look';
import { lazySheet } from '@/look/lazySheet';
import { useIdentify } from '@/look/useIdentify';

const form = () => import('@/look/AddForm');
const AddForm = lazySheet<{ name?: string; photo?: string }>('add.title', form);

export default function Identify() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets(), reduce = useReducedMotion();
  const window = useWindowDimensions(), bar = useBarSpace(), margin = useMargin();
  // The room above the bottom bar, and what the panel takes of it, as on Today.
  const [room, setRoom] = useState({ width: window.width, height: window.height - 57 });
  const [panel, setPanel] = useState(158);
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

  const wide = room.width >= 700, height = room.height - bar;
  const scene = { width: wide ? Math.round(room.width * 0.55) : room.width, minHeight: wide ? Math.max(320, Math.min(640, height)) : Math.max(330, height - panel + 12) };
  return (
    <ScrollView {...pageScroll} style={{ backgroundColor: WHITE }} contentContainerStyle={{ paddingBottom: bar }} onLayout={(e) => setRoom(e.nativeEvent.layout)}>
      <View style={wide && styles.sides}>
        <View style={[styles.scene, scene]}>
          {photo ? (
            <>
              <Image source={{ uri: `data:image/webp;base64,${photo}` }} contentFit="cover" accessible={false} accessibilityIgnoresInvertColors style={StyleSheet.absoluteFill} />
              <View style={[styles.stop, { top: insets.top + 12 }]}><IconButton icon="close" color={INK} label={t(st.s === 'reading' ? 'common.cancel' : 'common.close')} onPress={reset} /></View>
            </>
          ) : (
            <View style={{ paddingTop: insets.top + (scene.minHeight < 440 ? 12 : 32), paddingHorizontal: margin, gap: 4 }}>
              <T v="title" accessibilityRole="header">{t('identify.title')}</T>
              <T style={{ maxWidth: 320 }}>{t('identify.body')}</T>
            </View>
          )}
          {/* The corners show how to take the photo, and close in on it while it is read. */}
          <View aria-hidden style={[styles.frame, photo ? { marginTop: insets.top + 72 } : null]}>
            {photo ? null : <Image source={require('../../../assets/images/blank-box.webp')} contentFit="contain" contentPosition="bottom" style={styles.blank} />}
            {res || (st.s === 'error' && photo) ? null : (
              <Animated.View style={[StyleSheet.absoluteFill, { transitionProperty: 'transform', transitionDuration: reduce ? 0 : 260, transitionTimingFunction: cubicBezier(...ease), transform: [{ scale: st.s === 'reading' ? 0.95 : 1 }] }]}>
                {CORNERS.map((corner, i) => <View key={i} style={[styles.corner, corner]} />)}
              </Animated.View>
            )}
          </View>
        </View>

        <View accessibilityLiveRegion="polite" style={[styles.panel, wide && styles.side, { padding: margin }]} onLayout={(e) => setPanel(Math.round(e.nativeEvent.layout.height))}>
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
  { left: 0, top: 0, borderLeftWidth: 5, borderTopWidth: 5 }, { right: 0, top: 0, borderRightWidth: 5, borderTopWidth: 5 },
  { left: 0, bottom: 0, borderLeftWidth: 5, borderBottomWidth: 5 }, { right: 0, bottom: 0, borderRightWidth: 5, borderBottomWidth: 5 },
] as const;

const styles = StyleSheet.create({
  sides: { flexDirection: 'row' },
  scene: { backgroundColor: '#96B4DB', overflow: 'hidden' },
  frame: { flex: 1, minHeight: 180, marginTop: 16, marginBottom: 36, width: '78%', maxWidth: 420, alignSelf: 'center' },
  blank: { position: 'absolute', left: -36, right: -36, top: 8, bottom: -36 },
  corner: { position: 'absolute', width: 44, height: 44, borderColor: WHITE },
  stop: { position: 'absolute', right: 12, zIndex: 1, backgroundColor: WHITE, borderRadius: 12 },
  panel: { backgroundColor: WHITE, borderTopLeftRadius: 12, borderTopRightRadius: 12, marginTop: -12, gap: 8 },
  side: { flex: 1, marginTop: 0, borderTopLeftRadius: 0, borderTopRightRadius: 0, alignSelf: 'center' },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  half: { flexGrow: 1, flexBasis: 150 },
  words: { gap: 4, marginBottom: 8 },
  // As high as the buttons it replaces, so the photo doesn't jump.
  reading: { minHeight: 108, justifyContent: 'center' },
});
