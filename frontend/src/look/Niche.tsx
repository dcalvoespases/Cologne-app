import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import type { Season } from '@/lib/theme';
import { Bottle } from './Bottle';
import { Furniture } from './Furniture';
import { Press } from './press';
import { cologneHref } from '@/components/ui';

const NICHE = require('../../assets/images/furniture/31-niche.webp');
const LIT = require('../../assets/images/furniture/31-lit.webp');
const LAMP = require('../../assets/images/furniture/s-lamp.webp');
const SEASON = {
  winter: require('../../assets/images/furniture/s-winter.webp'), spring: require('../../assets/images/furniture/s-spring.webp'),
  summer: require('../../assets/images/furniture/s-summer.webp'), autumn: require('../../assets/images/furniture/s-autumn.webp'),
};

/** Today's bottle, out of its box, in a niche of the shelf. Tonight a lamp is on. The drawing is 412 wide; `width` scales it. */
export function Niche({ item, look, night, width, top, head, empty }: {
  item?: Parameters<typeof Bottle>[0]['item']; look: Season; night: boolean; width: number; top: number; head: ReactNode; empty?: ReactNode;
}) {
  const u = Math.min(width, 480) / 412;
  const warm = { backgroundImage: 'radial-gradient(ellipse 62% 74% at 50% 42%, rgba(255,196,110,.22), rgba(60,26,0,.06) 50%, rgba(0,0,0,.34) 100%)' } as ViewStyle;
  return (
    <Furniture look={look} night={night} picture={night ? LIT : NICHE} style={{ paddingTop: top }}>
      <View style={{ width: 412 * u, height: 428 * u, alignSelf: 'center' }}>
        <Furniture.Art source={LAMP} style={{ left: 131 * u, top: 63 * u, width: 150 * u, height: 70 * u }} />
        {item ? (
          <Press href={cologneHref(item.id)} accessibilityLabel={item.name} style={{ position: 'absolute', left: 64 * u, bottom: 50 * u }}>
            <Bottle key={item.id} item={item} on="pair" height={270 * u} />
          </Press>
        ) : <View style={{ position: 'absolute', left: 0, right: 0, bottom: 44 * u, alignItems: 'center' }}>{empty}</View>}
        <Furniture.Art source={SEASON[look]} style={{ right: -4 * u, bottom: 20 * u, width: 150 * u, height: 118 * u }} />
        {night ? <View aria-hidden style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }, warm]} /> : null}
      </View>
      <View style={[styles.head, { top: 0, paddingTop: top }]} pointerEvents="box-none">{head}</View>
    </Furniture>
  );
}

const styles = StyleSheet.create({
  head: { position: 'absolute', left: 0, right: 0 },
});
