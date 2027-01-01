import { Suspense, memo, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { Icon } from '@/components/icons';
import { IconButton, Page, T, linkProps, pageScroll } from '@/components/ui';
import { money } from '@/i18n';
import { WHITE } from '@/lib/colour';
import { FAMILIES, FAMILY_NAMES, NEUTRAL } from '@/lib/theme';
import { Blotters, ErrorNote, LookButton, Note, SmellBlock, WallCell, WallComing, useBarSpace, useMargin, useWallColumns } from '@/look';
import { familySmells, sortKey } from '@/look/filters';
import { lazySheet } from '@/look/lazySheet';
import { useBrowse } from '@/look/useBrowse';

const filters = () => import('@/look/BrowseFilters');
const BrowseFilters = lazySheet('browse.filters', filters);
const Cell = memo(WallCell);

export default function Browse() {
  const { t } = useTranslation();
  const margin = useMargin(), columns = useWallColumns(), bar = useBarSpace();
  const [open, setOpen] = useState(false);
  const { f, set, clear, items, total, loading, stale, hasMore, error, retry, more, facets } = useBrowse();
  useEffect(() => { filters().catch(() => undefined); }, []);
  // What is chosen in the sheet, each one a tap away from being removed.
  const chosen = ([
    ['season', f.season && t(`season.${f.season}`)],
    ['occasion', f.occasion && t(`occasion.${f.occasion}`)],
    ['maxPrice', f.maxPrice && t('browse.underPrice', { price: money(f.maxPrice) })],
    ['kind', f.kind && t(f.kind === 'clone' ? 'browse.clones' : 'browse.originals')],
    ['brand', f.brand],
    ['note', f.note],
  ] as const).filter((x): x is [typeof x[0], string] => !!x[1]);
  const count = (f.family ? 1 : 0) + (f.smell ? 1 : 0) + chosen.length;

  const header = (
    <View>
      <View style={[styles.top, { paddingLeft: margin }]}>
        <Pressable {...linkProps('/search')} accessibilityLabel={t('search.label')} style={(s) => [styles.search, s.pressed && { backgroundColor: NEUTRAL.line }]}>
          <Icon name="search" color={NEUTRAL.ink} size={20} />
          <T tone="muted" style={{ flex: 1 }}>{t('browse.searchPlaceholder')}</T>
        </Pressable>
        <IconButton icon="filters" label={count ? t('browse.filtersOn', { count }) : t('browse.filters')} badge={count} onPress={() => setOpen(true)} />
      </View>

      {chosen.length ? (
        <View style={[styles.chosen, { paddingHorizontal: margin }]}>
          {chosen.map(([k, label]) => <LookButton key={k} icon="close" label={label} a11yLabel={t('browse.removeFilter', { name: label })} onPress={() => set({ [k]: undefined })} />)}
        </View>
      ) : null}

      {f.family || !chosen.length ? (
        <>
          <T v="title" accessibilityRole="header" style={{ paddingHorizontal: margin, paddingTop: 16, paddingBottom: 12 }}>{t('browse.smells')}</T>
          <View style={styles.blocks}>
            {FAMILY_NAMES.map((n, i) => {
              const on = f.family === n, two = columns === 2, name = t(`family.${n}`);
              if (f.family && !on) return null;
              // The wide one of each pair changes sides from row to row.
              const wide = two && (i % 4 === 0 || i % 4 === 3);
              return (
                <SmellBlock key={n} word={FAMILIES[n].sign} label={name} detail={on ? undefined : t(`family.like.${n}`)} a11yLabel={on ? `${name}, ${t('browse.allSmells')}` : undefined} v="section" on={on} first={on || i % (two ? 2 : 3) === 0}
                  height={on ? 96 : 138} sign={{ size: on ? 88 : 112, right: -10, bottom: on ? -14 : -22 }} grow={wide ? 1.18 : 1}
                  style={{ flexBasis: on ? '100%' : two ? (wide ? '53%' : '45%') : '32%' }} onPress={() => set({ family: on ? undefined : n, smell: undefined })} />
              );
            })}
            {f.family ? familySmells(f.family, facets.data?.accords).map((w, i) => (
              <SmellBlock key={w} word={w} on={f.smell === w} first={i % columns === 0} height={72} sign={{ size: 56 }}
                style={{ flexBasis: `${100 / columns - 2}%` }} onPress={() => set({ smell: f.smell === w ? undefined : w })} />
            )) : null}
          </View>
        </>
      ) : null}

      {/* An error or an empty answer says so itself. */}
      {items.length || loading ? (
        <T v="section" accessibilityRole="header" accessibilityLiveRegion="polite" style={{ paddingHorizontal: margin, paddingTop: chosen.length && !f.family ? 16 : 28, paddingBottom: 12 }}>
          {count ? t('browse.results', { count: total }) : t(sortKey(f.sort))}
        </T>
      ) : <View style={styles.gap} />}
    </View>
  );

  return (
    <Page>
      <FlatList {...pageScroll}
        data={items}
        keyExtractor={(i) => i.id}
        // A new key, because FlatList can't change its columns in place.
        key={columns}
        numColumns={columns}
        columnWrapperStyle={stale && styles.stale}
        renderItem={({ item, index }) => <Cell item={item} edge={index % columns === 0} width={columns === 2 && !hasMore && index % 2 === 0 && index === items.length - 1 ? '100%' : `${100 / columns}%`} />}
        ListHeaderComponent={header}
        ListFooterComponent={loading && !stale ? <WallComing rows={items.length ? 1 : 2} /> : error ? <ErrorNote code={error} onRetry={retry} /> : undefined}
        ListEmptyComponent={!loading && !error ? <Note title={t('browse.noResults')} body={t('browse.noResultsBody')} picture={<Blotters on={false} size={120} />} action={<LookButton label={t('browse.clearFilters')} onPress={clear} />} /> : undefined}
        onEndReached={more}
        onEndReachedThreshold={1}
        // A few rows at a time, so drawing them never holds up the finger.
        maxToRenderPerBatch={2}
        windowSize={11}
        style={{ backgroundColor: WHITE }}
        contentContainerStyle={{ paddingBottom: bar }}
      />
      {open ? <Suspense fallback={null}><BrowseFilters f={f} set={set} onClear={count ? clear : undefined} total={error && !items.length ? null : total} facets={facets} onClose={() => setOpen(false)} /></Suspense> : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 16, paddingRight: 8 },
  search: { flex: 1, minHeight: 52, borderWidth: 1, borderColor: NEUTRAL.control, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 12 },
  chosen: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingTop: 12 },
  blocks: { flexDirection: 'row', flexWrap: 'wrap' },
  gap: { height: 28 },
  stale: { opacity: 0.5 },
});
