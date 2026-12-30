import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ErrorNotice } from '@/components/states';
import { FamilyIcon, Icon } from '@/components/icons';
import { Button, Chip, CologneRow, Field, IconButton, Notice, Page, RowsLoading, T, contentStyle, pageScroll, linkProps, rowPress } from '@/components/ui';
import { money } from '@/i18n';
import { ApiError, api, type Card, type Facets } from '@/lib/api';
import { useTheme } from '@/lib/store';
import { FAMILIES, FAMILY_NAMES, SEASONS, radius, space, type Family, type Season } from '@/lib/theme';

const OCCASIONS = ['work', 'casual', 'date', 'night_out', 'formal', 'sport'] as const;
const PRICES = [30, 60, 120, 250];
const SORTS = ['name', 'newest', 'price', 'popular'] as const;

interface Filters { family?: Family; kind?: 'original' | 'clone'; season?: Season; occasion?: string; maxPrice?: number; brand?: string; note?: string; sort: (typeof SORTS)[number] }
const EMPTY: Filters = { sort: 'popular' };

/** "Hermès" is found by typing "hermes". */
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export default function Browse() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const wide = useWindowDimensions().width >= 900;
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<Filters>(EMPTY);
  const [page, setPage] = useState(1);
  const [nonce, setNonce] = useState(0);
  const [res, setRes] = useState<{ for: string; items: Card[]; total: number; hasMore: boolean; error: string | null }>({ for: '', items: [], total: 0, hasMore: false, error: null });
  const [facets, setFacets] = useState<Facets | null>(null);
  const [picker, setPicker] = useState<'brand' | 'note' | null>(null);
  const [find, setFind] = useState('');
  const pick = (p: typeof picker) => { setFind(''); setPicker(p); };
  const close = () => { setOpen(false); setPicker(null); };
  const options = (picker === 'brand' ? facets?.brands : facets?.notes)?.filter((x) => plain(x.name).includes(plain(find)));
  const want = `${JSON.stringify(f)}|${page}|${nonce}`;
  const loading = res.for !== want;

  useEffect(() => {
    let live = true;
    const { family, ...rest } = f;
    api.list({ ...rest, accord: family && FAMILIES[family].accords.join(), page, limit: 20 })
      .then((r) => live && setRes((prev) => ({ for: want, items: page === 1 ? r.items : [...prev.items, ...r.items], total: r.total, hasMore: r.hasMore, error: null })))
      // A failed new filter must not leave the old rows looking like its answer.
      .catch((e) => live && setRes((prev) => ({ ...prev, ...(page === 1 ? { items: [], total: 0, hasMore: false } : null), for: want, error: e instanceof ApiError ? e.code : 'server' })));
    return () => { live = false; };
    // `want` covers filters, page and retries.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [want]);
  useEffect(() => { api.facets().then(setFacets).catch(() => undefined); }, []);
  const { items, total, hasMore, error } = res;

  const set = (patch: Partial<Filters>) => { setF((prev) => ({ ...prev, ...patch })); setPage(1); };
  const toggle = <K extends keyof Filters>(k: K, v: Filters[K]) => set({ [k]: f[k] === v ? undefined : v } as Partial<Filters>);
  const sortLabel = (s: Filters['sort']) => t(`browse.sort${s[0].toUpperCase()}${s.slice(1)}`);
  // What is chosen in the sheet, each one a tap away from being removed.
  const chosen = ([
    ['kind', f.kind && t(f.kind === 'clone' ? 'browse.clones' : 'browse.originals')],
    ['season', f.season && t(`season.${f.season}`)],
    ['occasion', f.occasion && t(`occasion.${f.occasion}`)],
    ['maxPrice', f.maxPrice && t('browse.underPrice', { price: money(f.maxPrice) })],
    ['brand', f.brand],
    ['note', f.note],
  ] as const).filter((x): x is [typeof x[0], string] => !!x[1]);
  const active = !!f.family || chosen.length > 0;
  const filters = (f.family ? 1 : 0) + chosen.length;
  const title = t(picker === 'brand' ? 'browse.pickBrand' : picker === 'note' ? 'browse.pickNote' : 'browse.filters');

  const header = (
    <View style={{ paddingTop: space.l, paddingBottom: space.xs, gap: space.l }}>
      <T v="title" accessibilityRole="header">{t('browse.title')}</T>
      <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}>
        <Pressable
          {...linkProps('/search')}
          accessibilityLabel={t('search.label')}
          style={(s) => [styles.fakeInput, { borderColor: c.control, backgroundColor: s.pressed ? c.line : c.surface }]}>
          <Icon name="search" color={c.muted} size={20} />
          <T tone="muted" numberOfLines={1} style={{ flex: 1 }}>{t('browse.searchPlaceholder')}</T>
        </Pressable>
        <IconButton icon="filters" label={filters ? t('browse.filtersOn', { count: filters }) : t('browse.filters')} badge={filters} onPress={() => setOpen(true)} />
      </View>

      {active ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          {f.family ? <Chip remove on label={t(`family.${f.family}`)} a11yLabel={t('browse.removeFilter', { name: t(`family.${f.family}`) })} onPress={() => set({ family: undefined })} /> : null}
          {chosen.map(([k, label]) => <Chip key={k} remove on label={label} a11yLabel={t('browse.removeFilter', { name: label })} onPress={() => set({ [k]: undefined })} />)}
        </View>
      ) : (
        <View style={{ gap: space.m, marginTop: space.s }}>
          <T v="heading" accessibilityRole="header">{t('browse.smells')}</T>
          {/* No overflow clipping, so the keyboard focus ring of a row is never cut. */}
          <View style={[{ backgroundColor: c.surface, borderRadius: radius.m }, wide && { flexDirection: 'row', flexWrap: 'wrap' }]}>
            {FAMILY_NAMES.map((n) => (
              <Pressable key={n} accessibilityRole="button" accessibilityLabel={`${t(`family.${n}`)}, ${t(`family.like.${n}`)}`} onPress={() => set({ family: n })}
                style={(s) => [styles.family, wide && { width: '33.333%' }, rowPress(c, s.pressed)]}>
                <FamilyIcon name={n} size={36} />
                <View style={{ flex: 1 }}>
                  <T bold>{t(`family.${n}`)}</T>
                  <T v="small" tone="muted" numberOfLines={1}>{t(`family.like.${n}`)}</T>
                </View>
                <Icon name="chevron" color={c.muted} size={20} />
              </Pressable>
            ))}
          </View>
        </View>
      )}

      <T v={active ? 'small' : 'heading'} tone={active ? 'muted' : 'ink'} accessibilityLiveRegion="polite" accessibilityRole={active ? undefined : 'header'} style={{ marginTop: active ? 0 : space.l }}>
        {active ? (error && !items.length ? '' : t('browse.results', { count: total })) : sortLabel(f.sort)}
      </T>
    </View>
  );

  // While a new filter loads, the old rows stay where they are, dimmed.
  const stale = loading && page === 1 && items.length > 0;
  return (
    <Page>
      <FlatList {...pageScroll}
        data={items}
        keyExtractor={(i) => i.id}
        // From 900 px results come in two columns; a new key, because FlatList can't change its columns in place.
        key={wide ? 'two' : 'one'}
        numColumns={wide ? 2 : 1}
        columnWrapperStyle={wide ? { gap: space.xl } : undefined}
        renderItem={({ item }) => <View style={[wide && { flex: 1 / 2 }, stale && { opacity: 0.5 }]}><CologneRow item={item} /></View>}
        ListHeaderComponent={header}
        ListFooterComponent={loading && !stale ? <RowsLoading n={items.length ? 2 : 5} /> : error ? <ErrorNotice code={error} onRetry={() => setNonce((n) => n + 1)} /> : undefined}
        ListEmptyComponent={!loading && !error ? <Notice title={t('browse.noResults')} body={t('browse.noResultsBody')} /> : undefined}
        // Not after an error: the next page would leave the failed one out for good.
        onEndReached={() => hasMore && !loading && !error && setPage((p) => p + 1)}
        onEndReachedThreshold={0.4}
        contentContainerStyle={[contentStyle, { paddingBottom: space.xxxl }]}
      />
      {/* React Native Web makes this the dialog; the label gives it a name. */}
      <Modal {...({ 'aria-label': title } as object)} visible={open} animationType={reduce ? 'none' : 'fade'} transparent onRequestClose={() => (picker ? setPicker(null) : close())}>
        <View style={styles.dim}>
        <Pressable accessibilityElementsHidden importantForAccessibility="no-hide-descendants" focusable={false} style={{ flex: 1 }} onPress={close} />
        {/* While picking a brand or note the sheet keeps its full height, so it doesn't shrink as you type. */}
        <View style={[styles.sheet, picker && { height: '85%' }, { backgroundColor: c.bg, paddingBottom: Math.max(insets.bottom, space.l) }]}>
          {picker ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
              <View style={{ marginLeft: -10 }}><IconButton icon="back" label={t('common.back')} onPress={() => setPicker(null)} /></View>
              <T v="heading" accessibilityRole="header">{title}</T>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <T v="heading" accessibilityRole="header">{title}</T>
              <View style={{ marginRight: -10 }}><IconButton icon="close" label={t('common.close')} onPress={close} /></View>
            </View>
          )}
          {picker ? (
            <>
              <Field value={find} onChangeText={setFind} autoCorrect={false} placeholder={t('browse.find')} accessibilityLabel={t('browse.find')} />
              <FlatList
                data={options}
                style={{ flex: 1 }}
                ListEmptyComponent={facets ? <T tone="muted" style={{ paddingVertical: space.m }}>{t('search.nothing')}</T> : undefined}
                keyboardShouldPersistTaps="handled"
                keyExtractor={(x) => x.name}
                renderItem={({ item }) => (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => { set({ [picker]: item.name }); setPicker(null); }}
                    style={(s) => [styles.option, rowPress(c, s.pressed)]}>
                    <T>{item.name}</T>
                    <T v="small" tone="muted" style={{ fontVariant: ['tabular-nums'] }}>{item.count}</T>
                  </Pressable>
                )}
              />
            </>
          ) : (
            <>
              <ScrollView contentContainerStyle={{ gap: space.l, paddingBottom: space.s }}>
                <Group title={t('browse.season')}>{SEASONS.map((s) => <Chip key={s} label={t(`season.${s}`)} on={f.season === s} onPress={() => toggle('season', s)} />)}</Group>
                <Group title={t('browse.occasion')}>{OCCASIONS.map((o) => <Chip key={o} label={t(`occasion.${o}`)} on={f.occasion === o} onPress={() => toggle('occasion', o)} />)}</Group>
                <Group title={t('cologne.price')}>{PRICES.map((p) => <Chip key={p} label={t('browse.underPrice', { price: money(p) })} on={f.maxPrice === p} onPress={() => toggle('maxPrice', p)} />)}</Group>
                <Group title={t('browse.kind')} help={t('browse.kindHelp')}>
                  <Chip label={t('browse.originals')} on={f.kind === 'original'} onPress={() => toggle('kind', 'original')} />
                  <Chip label={t('browse.clones')} on={f.kind === 'clone'} onPress={() => toggle('kind', 'clone')} />
                </Group>
                <Group title={t('browse.brandNote')} help={t('browse.noteHelp')}>
                  <Chip label={f.brand ?? t('browse.anyBrand')} on={!!f.brand} onPress={() => (f.brand ? set({ brand: undefined }) : pick('brand'))} />
                  <Chip label={f.note ?? t('browse.anyNote')} on={!!f.note} onPress={() => (f.note ? set({ note: undefined }) : pick('note'))} />
                </Group>
                <Group title={t('browse.sort')}>{SORTS.map((s) => <Chip key={s} label={sortLabel(s)} on={f.sort === s} onPress={() => set({ sort: s })} />)}</Group>
              </ScrollView>
              <Button label={error && !items.length ? t('common.close') : t('browse.show', { count: total })} onPress={close} />
            </>
          )}
        </View>
        </View>
      </Modal>
    </Page>
  );
}

function Group({ title, help, children }: { title: string; help?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: space.s }}>
      <T bold>{title}</T>
      {help ? <T v="small" tone="muted">{help}</T> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  fakeInput: { flex: 1, minHeight: 48, borderWidth: 1, borderRadius: radius.m, paddingHorizontal: space.m, flexDirection: 'row', alignItems: 'center', gap: space.s },
  family: { minHeight: 56, borderRadius: radius.m, flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: space.m, paddingVertical: space.s },
  // The only see-through color in the app: the dimming behind the filter sheet.
  dim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { maxHeight: '85%', borderTopLeftRadius: radius.m, borderTopRightRadius: radius.m, padding: space.l, gap: space.m, width: '100%', maxWidth: 640, alignSelf: 'center' },
  option: { minHeight: 48, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: space.s, marginHorizontal: -space.s, borderRadius: radius.s },
});
