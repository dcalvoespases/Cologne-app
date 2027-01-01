import { useCallback, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Field, T } from '@/components/ui';
import i18n, { money } from '@/i18n';
import type { Facets } from '@/lib/api';
import { INK, WHITE } from '@/lib/colour';
import { QUIET } from '@/lib/theme';
import { ErrorNote } from './Note';
import { Sheet, useCloseSheet } from './Sheet';
import { LookButton } from './buttons';
import { Choice } from './choices';
import { plain, sortKey, type Filters } from './filters';
import { Press, useMargin } from './press';
import { SmellStrip } from './smell';
import { Seasons } from './when';

const OCCASIONS = ['work', 'casual', 'date', 'night_out', 'formal', 'sport'] as const;
const PRICES = [[30, 44], [60, 60], [120, 80], [250, 104]] as const;
const SORTS = ['popular', 'name', 'newest', 'price'] as const;

/** Everything Browse can be narrowed by. What is chosen works at once, behind the sheet. `total`: how many there are now, null when that couldn't be asked. */
export default function BrowseFilters({ f, set, onClear, total, facets, onClose }: {
  f: Filters; set: (patch: Partial<Filters>) => void; onClear?: () => void; total: number | null;
  facets: { data: Facets | null; error: string | null; reload: () => void }; onClose: () => void;
}) {
  const { t } = useTranslation();
  const [picker, setPicker] = useState<'brand' | 'note' | null>(null);
  const back = useCallback(() => setPicker(null), []);
  /** Opens its list, or takes away what was chosen in it. */
  const pick = (k: 'brand' | 'note', any: string) => {
    const on = f[k];
    return <LookButton kind={on ? 'ink' : 'outline'} icon={on ? 'close' : undefined} label={on ?? any} a11yLabel={on && t('browse.removeFilter', { name: on })} onPress={() => (on ? set({ [k]: undefined }) : setPicker(k))} />;
  };
  return (
    <Sheet title={t('browse.filters')} onClose={onClose} footer={<Show total={total} onClear={onClear} />}
      inside={picker ? { title: t(picker === 'brand' ? 'browse.pickBrand' : 'browse.pickNote'), onBack: back,
        content: <Picker kind={picker} facets={facets} onPick={(name) => { set({ [picker]: name }); back(); }} /> } : undefined}>
      <Group title={t('browse.season')} first edge><Seasons on={f.season ? [f.season] : []} onPick={(season) => set({ season })} /></Group>
      <Group title={t('browse.occasion')}>
        <Choice clear label={t('browse.occasion')} value={f.occasion} onChange={(occasion) => set({ occasion })} options={OCCASIONS.map((value) => ({ value, label: t(`occasion.${value}`) }))} />
      </Group>
      <Group title={t('cologne.price')}><Prices value={f.maxPrice} onChange={(maxPrice) => set({ maxPrice })} /></Group>
      <Group title={t('browse.kind')} help={t('browse.kindHelp')}>
        <Choice clear label={t('browse.kind')} value={f.kind} onChange={(kind) => set({ kind })} options={[{ value: 'original', label: t('browse.originals') }, { value: 'clone', label: t('browse.clones') }]} />
      </Group>
      <Group title={t('browse.brandNote')} help={t('browse.noteHelp')}>
        <View style={styles.row}>{pick('brand', t('browse.anyBrand'))}{pick('note', t('browse.anyNote'))}</View>
      </Group>
      <Group title={t('browse.sort')}><Choice label={t('browse.sort')} value={f.sort} onChange={(sort) => set({ sort })} options={SORTS.map((value) => ({ value, label: t(sortKey(value)) }))} /></Group>
    </Sheet>
  );
}

function Group({ title, help, first, edge, children }: { title: string; help?: string; first?: boolean; /** Its blocks touch the sides. */ edge?: boolean; children: ReactNode }) {
  const margin = useMargin();
  return (
    <View style={{ marginTop: first ? 8 : 28 }}>
      <View style={{ paddingHorizontal: margin, paddingBottom: 10, gap: 4 }}>
        <T v="label" accessibilityRole="header">{title}</T>
        {help ? <T v="second" tone="muted">{help}</T> : null}
      </View>
      <View style={!edge && { paddingHorizontal: margin }}>{children}</View>
    </View>
  );
}

/** As tall as what they let you spend. All of a column's height can be tapped. */
function Prices({ value, onChange }: { value?: number; onChange: (v: number | undefined) => void }) {
  const { t } = useTranslation();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('cologne.price')} style={styles.prices}>
      {PRICES.map(([price, minHeight], i) => {
        const on = price === value, text = t('browse.underPrice', { price: money(price) });
        return (
          <Pressable key={price} accessibilityRole="radio" aria-checked={on} accessibilityLabel={text} onPress={() => onChange(on ? undefined : price)} style={styles.price}>
            <View style={[styles.column, { minHeight, backgroundColor: on ? INK : QUIET }]}><T v="label" style={{ color: on ? WHITE : INK }}>{i ? money(price) : text}</T></View>
          </Pressable>
        );
      })}
    </View>
  );
}

function Show({ total, onClear }: { total: number | null; onClear?: () => void }) {
  const { t } = useTranslation();
  const close = useCloseSheet();
  return (
    <View style={styles.row}>
      {onClear ? <LookButton kind="outline" label={t('common.clear')} a11yLabel={t('browse.clearFilters')} onPress={onClear} /> : null}
      <LookButton style={styles.grow} label={total === null ? t('common.close') : t('browse.show', { count: total })} onPress={() => close()} />
    </View>
  );
}

/** All the brands or ingredients, with type-to-find. */
function Picker({ kind, facets, onPick }: { kind: 'brand' | 'note'; facets: { data: Facets | null; error: string | null; reload: () => void }; onPick: (name: string) => void }) {
  const { t } = useTranslation();
  const margin = useMargin();
  const [find, setFind] = useState('');
  const all = kind === 'brand' ? facets.data?.brands : facets.data?.notes;
  if (!all) return facets.error ? <ErrorNote code={facets.error} onRetry={facets.reload} /> : null;
  const number = new Intl.NumberFormat(i18n.language);
  return (
    <>
      <View style={{ paddingHorizontal: margin, paddingTop: 4, paddingBottom: 8 }}>
        <Field value={find} onChangeText={setFind} autoCorrect={false} placeholder={t('browse.find')} accessibilityLabel={t('browse.find')} style={{ minHeight: 52 }} />
      </View>
      <FlatList
        data={all.filter((x) => plain(x.name).includes(plain(find.trim())))}
        keyExtractor={(x) => x.name}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={14}
        ListEmptyComponent={<T accessibilityLiveRegion="polite" style={{ padding: margin }}>{t('browse.noneFound', { text: find.trim() })}</T>}
        renderItem={({ item }) => (
          <Press onPress={() => onPick(item.name)} accessibilityLabel={`${item.name}, ${t('browse.results', { count: item.count })}`} style={[styles.option, { paddingLeft: margin }]}>
            <T bold style={styles.name}>{item.name}</T>
            <T v="second" tone="muted" style={[styles.count, kind === 'brand' && { marginRight: margin }]}>{number.format(item.count)}</T>
            {kind === 'note' ? <View style={styles.sign}><SmellStrip words={[item.name]} vertical style={styles.smell} /></View> : null}
          </Press>
        )}
      />
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  grow: { flexGrow: 1 },
  prices: { flexDirection: 'row', gap: 6 },
  price: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minHeight: 104, justifyContent: 'flex-end' },
  column: { paddingTop: 12, paddingHorizontal: 10, paddingBottom: 8, borderTopLeftRadius: 12, borderTopRightRadius: 12 },
  option: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { flex: 1, minWidth: 0, paddingVertical: 8 },
  count: { fontVariant: ['tabular-nums'] },
  sign: { width: 52, alignSelf: 'stretch' },
  smell: { width: 52, ...(Platform.OS === 'web' ? { height: '100%' } : { flex: 1 }) },
});
