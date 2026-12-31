import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Icon } from '@/components/icons';
import { IconButton, Picture, T, UndoButton } from '@/components/ui';
import { money } from '@/i18n';
import type { Card, Cologne, LiveCard } from '@/lib/api';
import { INK, contrast } from '@/lib/colour';
import { useStore, type Entry } from '@/lib/store';
import { canUndo, undoPatch, wearPatch, wornIn, wornPart, type Part } from '@/lib/wear';
import { ago } from './ago';
import { CologneButton } from './buttons';
import { Flask } from './flask';
import { WORDS_FIT, useMargin } from './press';
import { SmellBlocks } from './smell';
import { signOf, knownSmells, shapeOf, tintOf } from './smells';
import { DayNight, Seasons } from './when';
import { capital } from './words';

/**
 * Everything about one bottle at a glance: name, smells, when to wear it, how much is left (or its price, when it isn't yours),
 * and how often it was worn with the button to wear it and to undo that. It finds the owner's entry and the server's latest facts by itself.
 * `level` 1 where the name is the title of the screen. `children` come last (more buttons).
 */
export function Panel({ item, entry: given, part, onClose, level = 2, children }: {
  item: Card | Cologne | LiveCard; entry?: Entry; part: Part; onClose?: () => void; level?: 1 | 2; children?: ReactNode;
}) {
  const { t } = useTranslation();
  const { entries, cards } = useStore();
  const margin = useMargin();
  const kept = given ?? entries[item.id], entry = kept?.status === 'owned' ? kept : undefined;
  // The search may have found something after `item` was read.
  const live: Partial<Cologne> = { ...item, ...cards[item.id] };
  const { name = item.name, brand, accords = [], seasons = [], own, like, lookup, price, size } = live;
  const facts = { id: item.id, accords, own, tint: live.tint };
  const words = live.smells?.length ? live.smells : accords;
  const [first] = knownSmells(words, 1), tint = tintOf(facts), fake = !!own?.fake;
  const when = live.when ?? (live.time === 'night' ? 'evening' : live.time) ?? null;
  const searching = lookup?.state === 'searching';
  // A pale liquid can't be told from the empty glass: it takes the colour of its first smell.
  const liquid = contrast(tint, '#EEF0F1') < 1.55 ? (first ? signOf(first)![0] : '#C9A15B') : tint;
  const amount = entry
    ? <Flask left={entry.left} ml={entry.bottleSize} tint={liquid} shape={shapeOf(facts)} />
    : price != null ? <View style={styles.price}><T v="section">{money(price)}</T>{size ? <T v="caption">{t('panel.for', { ml: size })}</T> : null}</View> : null;
  const line = [brand, !fake && like && t('panel.like', { name: like.name })].filter(Boolean).join('. ');

  return (
    <View>
      <View style={[styles.who, { paddingLeft: margin, paddingRight: onClose ? 4 : margin }]}>
        {own && live.picture ? <View accessible accessibilityRole="image" accessibilityLabel={t('panel.photo')} style={styles.photo}><Picture item={{ id: item.id, accords, picture: true }} size={48} /></View> : null}
        <View style={styles.names}>
          <T v={name.length > 26 ? 'longName' : 'name'} accessibilityRole="header" aria-level={level}>{name}</T>
          {line ? <T v="second" tone="muted">{line}</T> : null}
        </View>
        {onClose ? <IconButton icon="close" label={t('common.close')} onPress={onClose} /> : null}
      </View>
      {fake ? (
        <View style={[styles.fake, { paddingHorizontal: margin }]}>
          <View style={styles.words}>
            <T v="section" style={{ color: '#8F1D1D' }}>{t('panel.fake')}</T>
            <T v="caption">{t('panel.fakeNote')}</T>
          </View>
          {amount}
        </View>
      ) : (
        <>
          <SmellBlocks words={words} tint={tint} looking={searching && (brand ? 'smell' : 'both')} />
          <View style={[styles.facts, { paddingHorizontal: margin }]}>
            {/* While nothing is known they are all grey; that is said once, by the trees. */}
            <View style={styles.when}>
              <Seasons on={seasons.slice(0, 2)} />
              <DayNight when={when} />
            </View>
            {amount}
          </View>
        </>
      )}
      {entry ? <Wearing entry={entry} part={part} tint={fake ? '#FFFFFF' : tint} /> : <View style={{ height: 16 }} />}
      {children ? <View style={[styles.more, { paddingHorizontal: margin }]}>{children}</View> : null}
    </View>
  );
}

/** How often and when last, and the button in the bottle's own colour. Undo takes the same place, so nothing moves. */
function Wearing({ entry, part, tint }: { entry: Entry; part: Part; tint: string }) {
  const { t, i18n } = useTranslation();
  const { now, update } = useStore();
  const margin = useMargin();
  const worn = entry.wornCount ?? 0, on = wornIn(entry, part, now);
  const times = worn ? t('panel.worn', { count: worn }) : t('panel.never');
  return (
    <View style={[styles.wearing, { paddingHorizontal: margin }]}>
      <View accessibilityLiveRegion="polite" style={styles.words}>
        {on ? (
          <>
            <View style={styles.today}><Icon name="check" color={INK} size={18} /><T bold style={styles.count}>{t(`home.wearing.${part}`)}</T></View>
            <T v="caption" tone="muted">{times}</T>
          </>
        ) : (
          <>
            <T bold style={styles.count}>{times}</T>
            {worn && entry.lastWorn ? <T v="caption" tone="muted">{capital(ago(entry.lastWorn, now, i18n.language))}</T> : null}
          </>
        )}
      </View>
      {!on ? <CologneButton tint={tint} label={t(`home.wear.${part}`)} onPress={() => update(entry.id, wearPatch(entry, part))} style={styles.button} />
        : canUndo(entry, now) && wornPart(entry) === part ? <UndoButton onPress={() => update(entry.id, undoPatch(entry))} style={styles.button} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  who: { minHeight: 68, paddingTop: 10, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 12 },
  names: { flex: 1, minWidth: 0 },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 0, ...WORDS_FIT },
  photo: { width: 48, height: 48 },
  fake: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 16, paddingVertical: 14, backgroundColor: '#F6F1E6' },
  facts: { paddingTop: 14, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  when: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 8, flexShrink: 1 },
  price: { alignItems: 'flex-end', marginLeft: 'auto' },
  wearing: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, paddingTop: 12, paddingBottom: 16, minHeight: 78 },
  today: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  count: { lineHeight: 20 },
  button: { minWidth: 176 },
  more: { paddingBottom: 12, gap: 8 },
});
