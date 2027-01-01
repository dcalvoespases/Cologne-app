import { StyleSheet, View } from 'react-native';
import { T, cologneHref } from '@/components/ui';
import { money } from '@/i18n';
import type { Card } from '@/lib/api';
import { groundTone, strip } from '@/lib/colour';
import { Bottle } from './Bottle';
import { columnHeights, ownSmells } from './columns';
import { Press, useMargin } from './press';
import { signOf, tintOf } from './smells';

/** Up to three colognes standing on columns as tall as their price. `here`: the one whose page this is, which opens nothing. Give only colognes with a price. */
export function PriceColumns({ items, here }: { items: Card[]; here?: string }) {
  const margin = useMargin();
  const heights = columnHeights(items.map((x) => x.price!)), smells = ownSmells(items.map((x) => x.accords));
  const ground = groundTone(tintOf(items[0]), 0.9);
  return (
    <View style={styles.row}>
      {items.map((item, i) => {
        const [color, ink] = strip(smells[i] ? signOf(smells[i])![0] : tintOf(item)), price = money(item.price!), paddingLeft = i ? 12 : margin;
        const inside = (
          <>
            <View style={[styles.stage, { backgroundColor: ground }]}>
              <Bottle item={item} height={108} blend />
              <View style={[styles.column, { minHeight: heights[i], backgroundColor: color, paddingLeft }]}><T v="section" style={{ color: ink }}>{price}</T></View>
            </View>
            <T v="label" style={[styles.name, { paddingLeft }]}>{item.name}</T>
          </>
        );
        const label = `${item.name}, ${price}`;
        return item.id === here ? <View key={item.id} accessible accessibilityLabel={label} style={styles.one}>{inside}</View>
          : <Press key={item.id} href={cologneHref(item.id)} accessibilityLabel={label} style={styles.one}>{inside}</Press>;
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  one: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  stage: { minHeight: 300, alignItems: 'center', justifyContent: 'flex-end' },
  column: { width: '100%', paddingTop: 8, paddingRight: 4 },
  name: { paddingTop: 8, paddingRight: 8 },
});
