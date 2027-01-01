import { Image, type ImageSource, type ImageStyle } from 'expo-image';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { INK, WHITE } from '@/lib/colour';
import type { Season } from '@/lib/theme';

// The painted furniture: one grey picture multiplied over the season's paint, so a single picture serves all four seasons.
// The paint is a step lighter than SEASON_TONES, because the grey darkens it back to that.
const PAINT: Record<Season, string> = { winter: '#2E5145', spring: '#BACFA3', summer: '#FFD25E', autumn: '#8F3031' };
const DUSK: Record<Season, string> = { winter: '#183036', spring: '#485843', summer: '#8B5A20', autumn: '#46181B' };
export const paintFor = (look: Season, night?: boolean) => (night ? DUSK : PAINT)[look];
/** Ink that reads on that paint. */
export const inkOn = (look: Season, night?: boolean) => (!night && (look === 'spring' || look === 'summer') ? INK : WHITE);

function Painted({ look, night, picture, fit = 'fill', style, children }: {
  look: Season; night?: boolean; picture: ImageSource | number; fit?: 'fill' | 'cover'; style?: StyleProp<ViewStyle>; children?: ReactNode;
}) {
  return (
    <View style={[{ backgroundColor: paintFor(look, night), overflow: 'hidden', isolation: 'isolate' }, style]}>
      <View aria-hidden style={[StyleSheet.absoluteFill, { mixBlendMode: 'multiply', pointerEvents: 'none' }]}>
        <Image source={picture} contentFit={fit} contentPosition="bottom" priority="high" style={StyleSheet.absoluteFill} />
      </View>
      {children}
    </View>
  );
}

/** A coloured picture standing in or on the furniture. Only for the eye. */
function Art({ source, style }: { source: ImageSource | number; style: StyleProp<ImageStyle>; label?: string }) {
  return <Image source={source} contentFit="contain" contentPosition="bottom" accessible={false} style={[{ position: 'absolute', pointerEvents: 'none' }, style]} />;
}

export const Furniture = Object.assign(Painted, { Art });
