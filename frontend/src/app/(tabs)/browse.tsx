import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { ErrorNotice } from '@/components/states';
import { Button, Chip, CologneRow, Loading, Notice, Page, T, TextLink, contentStyle } from '@/components/ui';
import { money } from '@/i18n';
import { ApiError, api, type Card, type Facets } from '@/lib/api';
import { useTheme } from '@/lib/store';
import { SEASONS, radius, space, type, type Season } from '@/lib/theme';

const OCCASIONS = ['work', 'casual', 'date', 'night_out', 'formal', 'sport'] as const;
const PRICES = [30, 60, 120, 250];
const SORTS = ['name', 'newest', 'price', 'popular'] as const;

interface Filters { kind?: 'original' | 'clone'; season?: Season; occasion?: string; maxPrice?: number; brand?: string; note?: string; sort: (typeof SORTS)[number] }
const EMPTY: Filters = { sort: 'popular' };

/** "Hermès" is found by typing "hermes". */
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export default function Browse() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const [f, setF] = useState<Filters>(EMPTY);
  const [page, setPage] = useState(1);
  const [nonce, setNonce] = useState(0);
  const [res, setRes] = useState<{ for: string; items: Card[]; total: number; hasMore: boolean; error: string | null }>({ for: '', items: [], total: 0, hasMore: false, error: null });
  const [facets, setFacets] = useState<Facets | null>(null);
  const [picker, setPicker] = useState<'brand' | 'note' | null>(null);
  const [find, setFind] = useState('');
  const pick = (p: typeof picker) => { setFind(''); setPicker(p); };
  const options = (picker === 'brand' ? facets?.brands : facets?.notes)?.filter((x) => plain(x.name).includes(plain(find)));
  const want = `${JSON.stringify(f)}|${page}|${nonce}`;
  const loading = res.for !== want;

  useEffect(() => {
    let live = true;
    api.list({ ...f, page, limit: 20 })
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
  const active = Object.entries(f).some(([k, v]) => k !== 'sort' && v !== undefined);

  const header = (
    <View style={{ paddingTop: space.l, gap: space.l }}>
      <T v="title" accessibilityRole="header">{t('browse.title')}</T>
      <Pressable
        accessibilityRole="search"
        accessibilityLabel={t('search.label')}
        onPress={() => router.push('/search')}
        style={[styles.fakeInput, { borderColor: c.line, backgroundColor: c.surface }]}>
        <T tone="muted">{t('browse.searchPlaceholder')}</T>
      </Pressable>

      <Row>
        <Chip label={t('browse.all')} on={!f.kind} onPress={() => set({ kind: undefined })} />
        <Chip label={t('browse.originals')} on={f.kind === 'original'} onPress={() => toggle('kind', 'original')} />
        <Chip label={t('browse.clones')} on={f.kind === 'clone'} onPress={() => toggle('kind', 'clone')} />
      </Row>
      <Row>{SEASONS.map((s) => <Chip key={s} label={t(`season.${s}`)} on={f.season === s} onPress={() => toggle('season', s)} />)}</Row>
      <Row>{OCCASIONS.map((o) => <Chip key={o} label={t(`occasion.${o}`)} on={f.occasion === o} onPress={() => toggle('occasion', o)} />)}</Row>
      <Row>
        {PRICES.map((p) => <Chip key={p} label={t('browse.underPrice', { price: money(p) })} on={f.maxPrice === p} onPress={() => toggle('maxPrice', p)} />)}
        <Chip label={f.brand ?? t('browse.brand')} on={!!f.brand} onPress={() => (f.brand ? set({ brand: undefined }) : pick('brand'))} />
        <Chip label={f.note ?? t('browse.note')} on={!!f.note} onPress={() => (f.note ? set({ note: undefined }) : pick('note'))} />
      </Row>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <T v="small" tone="muted" accessibilityLiveRegion="polite">{t('browse.results', { count: total })}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.l }}>
          {active ? <TextLink label={t('common.clear')} onPress={() => { setF({ sort: f.sort }); setPage(1); }} /> : null}
          <TextLink
            label={`${t('browse.sort')}: ${t(`browse.sort${f.sort[0].toUpperCase()}${f.sort.slice(1)}`)}`}
            onPress={() => set({ sort: SORTS[(SORTS.indexOf(f.sort) + 1) % SORTS.length] })}
          />
        </View>
      </View>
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
      <Modal visible={!!picker} animationType="slide" transparent onRequestClose={() => setPicker(null)}>
        <View style={[styles.sheet, { backgroundColor: c.bg, borderColor: c.line }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <T v="heading" accessibilityRole="header">{t(picker === 'brand' ? 'browse.pickBrand' : 'browse.pickNote')}</T>
            <Button kind="quiet" label={t('common.close')} onPress={() => setPicker(null)} />
          </View>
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
                onPress={() => { set({ [picker!]: item.name }); setPicker(null); }}
                style={({ pressed }) => [styles.option, pressed && { opacity: 0.6 }]}>
                <T>{item.name}</T>
                <T v="small" tone="muted" style={{ fontVariant: ['tabular-nums'] }}>{item.count}</T>
              </Pressable>
            )}
          />
        </View>
      </Modal>
    </Page>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.s }} style={{ marginHorizontal: -2 }}>{children}</ScrollView>;
}

const styles = StyleSheet.create({
  fakeInput: { minHeight: 48, borderWidth: 1, borderRadius: radius.s, paddingHorizontal: space.l, justifyContent: 'center' },
  sheet: { marginTop: 'auto', maxHeight: '75%', borderTopLeftRadius: radius.m, borderTopRightRadius: radius.m, padding: space.xl, borderTopWidth: 1, gap: space.m, width: '100%', maxWidth: 640, alignSelf: 'center' },
  option: { minHeight: 48, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
