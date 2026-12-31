import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import { trimmedUrl, type Card } from '@/lib/api';
import { useStore } from '@/lib/store';
import { SmellFlask } from './flask';
import { findPortrait, onPortraits, portraitKey, type PortraitOn } from './portraits';
import { knownSmells, shapeOf, tintOf } from './smells';

const web = Platform.OS === 'web';
/** Photos that couldn't be fetched, and in which visit: asked for again on coming back to the app or online. */
const missing = new Set<string>();

/**
 * The bottle of a cologne, standing on the bottom edge: its 3D portrait, else its photo cut out, else a drawn one full of its first smell.
 * `on` 'box' asks for the portrait on its box. `blend`: on a light ground, a photo that kept its white background melts into it.
 */
export function Bottle({ item, height, on = 'none', blend, style }: {
  item: Pick<Card, 'id' | 'name' | 'brand' | 'accords' | 'picture' | 'own' | 'tint'>; height: number; on?: PortraitOn; blend?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const { visit } = useStore();
  const [portrait, setPortrait] = useState<{ key: string; url: string | null }>({ key: '', url: null });
  const [lost, setLost] = useState('');
  const [square, setSquare] = useState(false);
  const wanted = portraitKey(item, on), photo = `${item.id} ${visit}`;
  useEffect(() => {
    if (!web) return;
    let live = true;
    const look = () => { findPortrait(item, on).then((url) => { if (live) setPortrait({ key: wanted, url }); }, () => undefined); };
    look();
    const stop = onPortraits(look);
    return () => { live = false; stop(); };
    // `wanted` changes with everything the drawing depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted]);

  const url = portrait.key === wanted ? portrait.url : null;
  const box: ViewStyle = { height, width: height, alignItems: 'center', justifyContent: 'flex-end' };
  if (!url && (item.picture === false || lost === photo || missing.has(photo))) {
    return <View style={[box, style]}><SmellFlask shape={shapeOf(item)} word={knownSmells(item.accords, 1)[0]} tint={tintOf(item)} height={height} /></View>;
  }
  return (
    <View style={[box, style, !url && square && blend ? { mixBlendMode: 'multiply' } : null]}>
      <Image source={{ uri: url ?? trimmedUrl(item.id) }} contentFit="contain" contentPosition="bottom" accessible={false} accessibilityIgnoresInvertColors
        // A photo that kept its background comes back square.
        onLoad={(e) => setSquare(e.source.width === e.source.height)} onError={() => { missing.add(photo); setLost(photo); }}
        style={{ width: height, height }} />
    </View>
  );
}
