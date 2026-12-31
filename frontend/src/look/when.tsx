import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { T } from '@/components/ui';
import { SEASONS, type Season } from '@/lib/theme';
import { BlockChoice } from './choices';
import { Came, Orb, Tree } from './Drawing';
import { useNarrow } from './press';
import { YEAR, seasonsText } from './words';

/**
 * When to wear it: the same tree through the year, in colour where it suits. With `onPick` the seasons are four blocks to choose from,
 * and `on` is the chosen one (tapping it again gives undefined). None suiting: not known yet, all grey. `came`: just found out, so they take colour.
 */
export function Seasons({ on, onPick, label, came }: { on: Season[]; onPick?: (s: Season | undefined) => void; label?: string; came?: boolean }) {
  const { t } = useTranslation();
  const narrow = useNarrow();
  if (onPick) {
    return (
      <BlockChoice label={label ?? t('browse.season')} value={on[0]} onChange={onPick} clear height={110}
        options={SEASONS.map((s) => ({ value: s, label: t(`season.${s}`), picture: <Tree season={s} width={62} height={84} style={styles.big} /> }))} />
    );
  }
  const text = on.length ? seasonsText(on) : '';
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={text ? t('panel.goodFor', { when: text }) : t('panel.later')}>
      <View style={styles.row}>
        {YEAR.map((s) => { const suits = on.includes(s); return <Came key={s} now={came && suits}><Tree season={s} on={suits} width={narrow ? 30 : 34} /></Came>; })}
      </View>
      <T v="caption" style={styles.text}>{text}</T>
    </View>
  );
}

/** By day, in the evening, or both; null: not known yet, both grey. */
export function DayNight({ when, came }: { when: 'day' | 'evening' | 'both' | null; came?: boolean }) {
  const { t } = useTranslation();
  const narrow = useNarrow();
  const text = when ? t(`panel.when.${when}`) : '';
  return (
    <View {...(text ? { accessible: true, accessibilityRole: 'image' as const, accessibilityLabel: text } : { 'aria-hidden': true })}>
      <View style={styles.row}>
        {(['day', 'evening'] as const).map((p) => { const suits = when === p || when === 'both'; return <Came key={p} now={came && suits}><Orb part={p} on={suits} width={narrow ? 26 : 30} /></Came>; })}
      </View>
      <T v="caption" style={styles.text}>{text}</T>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 2 },
  text: { marginTop: 4, maxWidth: 144 },
  big: { position: 'absolute', right: 0, bottom: -8 },
});
