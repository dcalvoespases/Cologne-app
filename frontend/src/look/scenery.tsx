import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { groundTone } from '@/lib/colour';
import type { Season } from '@/lib/theme';
import type { Part } from '@/lib/wear';
import { TREES } from './drawings';
import { Drawing, Tree } from './Drawing';

const MOON = [['#F1E3C0', 'M134.95 1.2A118 118 0 1 1 17.35 179.6A107 107 0 0 0 134.95 1.2z']] as const;

/** The big sun, a flat circle. */
export const Sun = ({ size = 236, style }: { size?: number; style?: StyleProp<ViewStyle> }) =>
  <View aria-hidden pointerEvents="none" style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#F5AE19' }, style]} />;

/** The big moon, a crescent of the same size as the sun. */
export const Moon = ({ size = 236, style }: { size?: number; style?: StyleProp<ViewStyle> }) => <Drawing box="0 0 236 236" shapes={MOON} width={size} height={size} style={style} />;

/** This season's ground: snow in winter, else the colour under its tree; dimmer at night. */
export const hillTone = (season: Season, part: Part) => {
  const day = TREES[season][0][0];
  return part === 'day' ? day : season === 'winter' ? '#8FA9BA' : groundTone(day, 0.5);
};

/** The hill, across the whole width of its parent and at its bottom. */
export function Hill({ season, part = 'day', height = 120, style }: { season: Season; part?: Part; height?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View aria-hidden pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, bottom: 0, height }, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 412 120" preserveAspectRatio="none"><Path d="M0 34C70 8 150 4 230 20s130 18 182 2v98H0z" fill={hillTone(season, part)} /></Svg>
    </View>
  );
}

/** Sun or moon, hill and this season's tree, still, filling its parent (which has the ground colour). Things stand in front of it. */
export function Landscape({ season, part }: { season: Season; part: Part }) {
  return (
    <View aria-hidden pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
      {part === 'day' ? <Sun style={styles.sky} /> : <Moon style={styles.sky} />}
      <Hill season={season} part={part} />
      <Tree season={season} bare width={190} height={256} style={styles.tree} />
    </View>
  );
}

const styles = StyleSheet.create({
  sky: { position: 'absolute', right: -34, top: 88 },
  tree: { position: 'absolute', left: -22, bottom: 52 },
});
