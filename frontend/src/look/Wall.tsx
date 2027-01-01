import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, useWindowDimensions, type DimensionValue } from 'react-native';
import { T, cologneHref, useLater } from '@/components/ui';
import type { Card } from '@/lib/api';
import { INK, WHITE, wallGround } from '@/lib/colour';
import { QUIET } from '@/lib/theme';
import { Bottle } from './Bottle';
import { Press, useMargin } from './press';
import { SmellStrip } from './smell';
import { knownSmells, tintOf } from './smells';
import { lineOf } from './words';

/** 2 columns, 3 from 700 px, 4 from 1000. */
export const useWallColumns = () => { const { width } = useWindowDimensions(); return width >= 1000 ? 4 : width >= 700 ? 3 : 2; };

interface Cell { item: Card; line?: string; /** Above the name: a day, a rank, "Plan to buy". */ extra?: ReactNode; label?: string; onPress?: () => void }

/**
 * A cologne in a wall: it stands on what it smells of, on its own calm colour. Opens its page, or `onPress`.
 * `edge`: it touches the left side of the screen. `width` as part of the wall.
 */
export function WallCell({ item, line = lineOf(item), extra, label, onPress, edge, width = '50%' }: Cell & { edge?: boolean; width?: DimensionValue }) {
  const margin = useMargin();
  return (
    <Press {...(onPress ? { onPress } : { href: cologneHref(item.id) })} accessibilityLabel={label ?? [item.name, line].filter(Boolean).join(', ')}
      style={{ width, minHeight: 250, backgroundColor: wallGround(tintOf(item)) }}>
      <View style={[styles.words, { paddingLeft: edge ? margin : 16 }]}>
        {extra}
        <T bold style={styles.name}>{item.name}</T>
        {line ? <T v="caption" style={styles.line}>{line}</T> : null}
      </View>
      <View style={styles.stand}><Bottle item={item} height={130} blend /></View>
      {/* Without a known smell the bottle stands on the floor of its cell. */}
      {knownSmells(item.accords).length ? <SmellStrip words={item.accords} /> : null}
    </Press>
  );
}

/** Blocks that touch, from edge to edge. The last one is wide when it would be alone in a row of two. */
export function Wall({ items, line, extra, label, onPress }: { items: Card[]; line?: (item: Card) => string; extra?: (item: Card, i: number) => ReactNode; /** What a screen reader says, when `extra` tells something. */ label?: (item: Card, i: number) => string; onPress?: (item: Card) => void }) {
  const columns = useWallColumns();
  return (
    <View style={styles.wall}>
      {items.map((item, i) => (
        <WallCell key={item.id} item={item} line={line?.(item)} extra={extra?.(item, i)} label={label?.(item, i)} onPress={onPress && (() => onPress(item))} edge={i % columns === 0}
          width={columns === 2 && items.length % 2 && i === items.length - 1 ? '100%' : `${100 / columns}%`} />
      ))}
    </View>
  );
}

/** Cells that are on their way, in their final size; grey only if they take more than 200 ms. */
export function WallComing({ rows = 2 }: { rows?: number }) {
  const { t } = useTranslation();
  const columns = useWallColumns(), late = useLater();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={t('common.loading')} style={styles.wall}>
      {Array.from({ length: columns * rows }, (_, i) => <View key={i} style={[styles.coming, { width: `${100 / columns}%` }, late && { backgroundColor: QUIET }]} />)}
    </View>
  );
}

/** A cologne in a list: its bottle on its colour, name and line, and its smells at the edge. `right`: before the smells (a price, a button's text). */
export function Row({ item, line = lineOf(item), right, label, onPress }: Omit<Cell, 'extra'> & { right?: ReactNode }) {
  return (
    <Press {...(onPress ? { onPress } : { href: cologneHref(item.id) })} accessibilityLabel={label ?? [item.name, line].filter(Boolean).join(', ')} style={styles.row}>
      <View style={[styles.block, { backgroundColor: wallGround(tintOf(item)) }]}><Bottle item={item} height={72} blend /></View>
      <View style={styles.middle}>
        <T bold style={styles.name}>{item.name}</T>
        {line ? <T v="second" tone="muted">{line}</T> : null}
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
      <SmellStrip words={item.accords} vertical />
    </Press>
  );
}

const styles = StyleSheet.create({
  wall: { flexDirection: 'row', flexWrap: 'wrap' },
  words: { paddingTop: 14, paddingRight: 12, paddingBottom: 8 },
  name: { color: INK, lineHeight: 20 },
  line: { color: INK, marginTop: 2 },
  stand: { flexGrow: 1, alignItems: 'center', justifyContent: 'flex-end' },
  coming: { height: 250, borderWidth: 1, borderColor: WHITE },
  row: { flexDirection: 'row', minHeight: 84 },
  block: { width: 92, alignItems: 'center', justifyContent: 'flex-end' },
  middle: { flex: 1, minWidth: 0, justifyContent: 'center', paddingVertical: 10, paddingHorizontal: 16 },
  right: { justifyContent: 'center', paddingRight: 12 },
});
