import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { T, cologneHref } from '@/components/ui';
import type { Card, News } from '@/lib/api';
import { strip } from '@/lib/colour';
import { partNow } from '@/lib/wear';
import { useStore } from '@/lib/store';
import { Bottle } from './Bottle';
import { LookButton } from './buttons';
import { Panel } from './Panel';
import { useMargin } from './press';
import { Sheet, useCloseSheet } from './Sheet';
import { tintOf } from './smells';

export type Opened = { item: Card } | { article: News['articles'][number] };

/** A magazine of the rack, or a paper, once opened: its cover turns like a page and the inside is there to read. */
export default function Magazine({ opened, onClose }: { opened: Opened; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Sheet title={'item' in opened ? opened.item.name : t('news.reading')} onClose={onClose}>
      {'item' in opened ? <Inside item={opened.item} /> : <Paper article={opened.article} />}
    </Sheet>
  );
}

/** The cover still lying over the inside for a moment, turning away on its left edge. */
function Turning({ color }: { color: string }) {
  const [gone, setGone] = useState(false);
  // Gone once it has turned, so it takes nothing from the page under it.
  useEffect(() => { const t = setTimeout(() => setGone(true), 900); return () => clearTimeout(t); }, []);
  if (useReducedMotion() || gone) return null;
  return (
    <Animated.View aria-hidden style={[StyleSheet.absoluteFill, styles.turning, { backgroundColor: color, animationDuration: '650ms', animationDelay: '220ms', animationFillMode: 'forwards', animationTimingFunction: 'ease-in', animationName: {
      from: { transform: [{ perspective: 1200 }, { rotateY: '0deg' }], opacity: 1 }, '80%': { opacity: 1 }, to: { transform: [{ perspective: 1200 }, { rotateY: '-100deg' }], opacity: 0 },
    } }]} />
  );
}

function Inside({ item }: { item: Card }) {
  const { t } = useTranslation();
  const { now } = useStore();
  const close = useCloseSheet(), margin = useMargin();
  const [ground] = strip(tintOf(item));
  return (
    <View>
      <View style={[styles.stage, { backgroundColor: ground }]}><Bottle item={item} height={200} /></View>
      <Panel item={item} part={partNow(now)} />
      <View style={{ paddingHorizontal: margin, paddingVertical: 12 }}>
        <LookButton kind="outline" label={t('news.openPage')} onPress={() => close(() => router.push(cologneHref(item.id) as Href))} />
      </View>
      <Turning color={ground} />
    </View>
  );
}

function Paper({ article }: { article: News['articles'][number] }) {
  const { t } = useTranslation();
  const margin = useMargin();
  return (
    <View style={[styles.paper, { paddingHorizontal: margin }]}>
      <T v="title" accessibilityRole="header" style={styles.ink}>{article.title}</T>
      {article.summary ? <T style={styles.ink}>{article.summary}</T> : null}
      <LookButton label={t('news.readAll')} onPress={() => { Linking.openURL(article.url); }} />
      <Turning color="#E4DFD2" />
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { height: 232, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 12 },
  turning: { pointerEvents: 'none', transformOrigin: 'left center', boxShadow: '6px 0 18px rgba(0,0,0,0.35)' },
  paper: { minHeight: 320, paddingTop: 16, paddingBottom: 24, gap: 16, backgroundColor: '#F7F4EC' },
  ink: { color: '#1B1A19' },
});
