import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ErrorNotice } from '@/components/states';
import { FamilyIcon } from '@/components/icons';
import { Button, Chip, CologneRow, Loading, Notice, Page, T, contentStyle, useHalf, usePress } from '@/components/ui';
import { money } from '@/i18n';
import { ApiError, api, type Card, type Facets } from '@/lib/api';
import { useTheme } from '@/lib/store';
import { FAMILIES, FAMILY_NAMES, SEASONS, radius, space, fonts, type, type Family, type Season } from '@/lib/theme';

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
      .catch((e) => live && setRes((prev) => ({ ...prev, for: want, error: e instanceof ApiError ? e.code : 'server' })));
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

  const header = (
    <View style={{ paddingTop: space.l, gap: space.l }}>
      <T v="title" accessibilityRole="header">{t('browse.title')}</T>
      <View style={{ flexDirection: 'row', gap: space.s }}>
        <Pressable
          accessibilityRole="search"
          accessibilityLabel={t('search.label')}
          onPress={() => router.push('/search')}
          style={[styles.fakeInput, { flex: 1, borderColor: c.line, backgroundColor: c.surface }]}>
          <T tone="muted" numberOfLines={1}>{t('browse.searchPlaceholder')}</T>
        </Pressable>
        <Button kind="secondary" label={t('browse.filters')} onPress={() => setOpen(true)} />
      </View>

      {f.family ? (
        <FamilyTile name={f.family} chosen onPress={() => set({ family: undefined })} />
      ) : chosen.length === 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}>
          {FAMILY_NAMES.map((n) => <FamilyTile key={n} name={n} onPress={() => set({ family: n })} />)}
        </View>
      ) : null}

      {chosen.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          {chosen.map(([k, label]) => <Chip key={k} label={`${label} ×`} a11yLabel={t('browse.removeFilter', { name: label })} on onPress={() => set({ [k]: undefined })} />)}
        </View>
      ) : null}

      <T v={active ? 'small' : 'heading'} tone={active ? 'muted' : 'ink'} accessibilityLiveRegion="polite" style={{ marginTop: active ? 0 : space.l }}>
        {active ? t('browse.results', { count: total }) : sortLabel(f.sort)}
      </T>
    </View>
  );

  return (
    <Page>
      <FlatList
        data={items}
        keyExtractor={(i) => i.id}
        renderItem={({ item }) => <CologneRow item={item} />}
        ListHeaderComponent={header}
        ListFooterComponent={loading ? <Loading /> : error ? <ErrorNotice code={error} onRetry={() => setNonce((n) => n + 1)} /> : undefined}
        ListEmptyComponent={!loading && !error ? <Notice title={t('browse.noResults')} body={t('browse.noResultsBody')} /> : undefined}
        onEndReached={() => hasMore && !loading && setPage((p) => p + 1)}
        onEndReachedThreshold={0.4}
        contentContainerStyle={[contentStyle, { paddingBottom: space.xxxl }]}
      />
      <Modal visible={open} animationType="slide" transparent onRequestClose={() => (picker ? setPicker(null) : close())}>
        <Pressable accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flex: 1 }} onPress={close} />
        <View style={[styles.sheet, { backgroundColor: c.bg, borderColor: c.line, paddingBottom: Math.max(insets.bottom, space.xl) }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <T v="heading" accessibilityRole="header">{t(picker === 'brand' ? 'browse.pickBrand' : picker === 'note' ? 'browse.pickNote' : 'browse.filters')}</T>
            <Button kind="quiet" label={t(picker ? 'common.back' : 'common.close')} onPress={() => (picker ? setPicker(null) : close())} />
          </View>
          {picker ? (
            <>
              <TextInput
                value={find}
                onChangeText={setFind}
                autoCorrect={false}
                placeholder={t('browse.find')}
                placeholderTextColor={c.muted}
                accessibilityLabel={t('browse.find')}
                style={[type.body, styles.fakeInput, { color: c.ink, borderColor: c.line, backgroundColor: c.surface }]}
              />
              <FlatList
                data={options}
                keyboardShouldPersistTaps="handled"
                keyExtractor={(x) => x.name}
                renderItem={({ item }) => (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => { set({ [picker]: item.name }); setPicker(null); }}
                    style={({ pressed }) => [styles.option, pressed && { opacity: 0.6 }]}>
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
              <Button label={t('browse.show', { count: total })} onPress={close} />
            </>
          )}
        </View>
      </Modal>
    </Page>
  );
}

function Group({ title, help, children }: { title: string; help?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: space.s }}>
      <T style={{ fontFamily: fonts.bold }}>{title}</T>
      {help ? <T v="small" tone="muted">{help}</T> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{children}</View>
    </View>
  );
}

/** One of the six smells. Chosen, it becomes the heading of the list and a tap goes back to all six. */
function FamilyTile({ name, chosen, onPress }: { name: Family; chosen?: boolean; onPress: () => void }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const press = usePress(0.97);
  const half = useHalf();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t(`family.${name}`)}, ${t(`family.like.${name}`)}`}
      accessibilityHint={chosen ? t('browse.allSmells') : undefined}
      accessibilityState={{ selected: !!chosen }}
      aria-pressed={!!chosen}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={chosen ? null : { width: half }}>
      <Animated.View style={[styles.tileBody, { backgroundColor: FAMILIES[name].color }, press.style]}>
        <View style={{ alignSelf: 'flex-end' }}><FamilyIcon name={name} /></View>
        <View style={{ gap: 2 }}>
          <T v="heading" style={half < 150 ? { fontSize: 21, lineHeight: 25 } : { fontSize: 26, lineHeight: 30 }}>{t(`family.${name}`)}</T>
          <T v="small">{t(`family.like.${name}`)}</T>
          {chosen ? <T v="small" style={{ fontFamily: fonts.bold, color: c.ink, marginTop: space.s }}>← {t('browse.allSmells')}</T> : null}
        </View>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fakeInput: { minHeight: 48, borderWidth: 1, borderRadius: radius.s, paddingHorizontal: space.l, justifyContent: 'center' },
  tileBody: { flex: 1, minHeight: 168, padding: space.l, borderRadius: radius.m, justifyContent: 'space-between', gap: space.m },
  sheet: { maxHeight: '85%', borderTopLeftRadius: radius.m, borderTopRightRadius: radius.m, padding: space.xl, borderTopWidth: 1, gap: space.m, width: '100%', maxWidth: 640, alignSelf: 'center' },
  option: { minHeight: 48, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
