import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Suspense, useCallback, useMemo, useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Field, IconButton, Page, T, pageScroll, useLater } from '@/components/ui';
import { NEUTRAL, QUIET } from '@/lib/theme';
import { Blotters, ErrorNote, LookButton, Note, Press, Row, useMargin } from '@/look';
import { lazySheet } from '@/look/lazySheet';
import { useSearch } from '@/look/useSearch';

const AddForm = lazySheet<{ name?: string }>('add.title', () => import('@/look/AddForm'));

export default function Search() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets(), margin = useMargin();
  const params = useLocalSearchParams<{ q?: string }>();
  const { q, setQ, term, items, others, waiting, nothing, error, retry, add, adding, addError } = useSearch(params.q);
  const [byHand, setByHand] = useState(false);
  const box = useRef<ComponentRef<typeof TextInput>>(null);
  // autoFocus alone loses the race with the page opening on the web, so the box is focused once the page is in view.
  useFocusEffect(useCallback(() => { const timer = setTimeout(() => box.current?.focus(), 50); return () => clearTimeout(timer); }, []));

  // Drawn again only for a new answer, not for every letter typed.
  const rows = useMemo(() => items.map((item) => <Row key={item.id} item={item} />), [items]);

  return (
    <Page enter>
      <View style={[styles.column, styles.top, { paddingRight: margin }]}>
        <IconButton icon="back" label={t('common.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <Field
            ref={box}
            autoFocus
            value={q}
            onChangeText={setQ}
            placeholder={t('search.placeholder')}
            accessibilityLabel={t('search.label')}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
            style={{ minHeight: 52, paddingLeft: 16, paddingRight: 48 }}
          />
          {q ? <View style={styles.clear}><IconButton icon="close" label={t('common.clear')} onPress={() => { setQ(''); box.current?.focus(); }} /></View> : null}
        </View>
      </View>
      <ScrollView {...pageScroll} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.column, { paddingBottom: 48 + insets.bottom }]}>
        {!term ? <T tone="muted" style={{ paddingHorizontal: margin }}>{t('search.hint')}</T> : null}
        {error ? <ErrorNote code={error} onRetry={retry} /> : null}
        {waiting ? <RowsComing /> : null}
        {items.length ? <View accessibilityLabel={t('search.inCatalog')}>{rows}</View> : null}
        {nothing ? <Note title={t('search.nothing')} body={t('search.nothingBody')} picture={<Blotters on={false} size={120} />} action={<LookButton label={t('identify.addMyself')} onPress={() => setByHand(true)} />} /> : null}
        {others.length ? (
          <>
            <View style={{ paddingHorizontal: margin, paddingTop: items.length ? 28 : 8, paddingBottom: 12, gap: 4 }}>
              <T v="section" accessibilityRole="header">{t('search.elsewhere')}</T>
              <T v="second" tone="muted">{t('search.elsewhereBody')}</T>
              {addError ? <T bold accessibilityLiveRegion="assertive">{t('search.addFailed')}</T> : null}
            </View>
            <View style={{ gap: 2 }}>
              {others.map((m) => (
                <Press key={m.house + m.name} accessibilityLabel={t('search.addOne', { name: m.name, brand: m.house })} disabled={!!adding} onPress={() => add(m)} style={[styles.other, { paddingHorizontal: margin }]}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T bold style={{ lineHeight: 20 }}>{m.name}</T>
                    <T v="second" tone="muted">{m.house}</T>
                  </View>
                  <T v="label">{t(adding === m ? 'search.adding' : 'search.add')}</T>
                </Press>
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>
      {byHand ? <Suspense fallback={null}><AddForm name={term} onClose={(id?: string) => { setByHand(false); if (id) setQ(''); }} /></Suspense> : null}
    </Page>
  );
}

/** Rows that are on their way; shown only if the answer takes more than 200 ms. */
function RowsComing() {
  const { t } = useTranslation();
  if (!useLater()) return null;
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={t('common.loading')} style={{ gap: 2 }}>
      {Array.from({ length: 5 }, (_, i) => <View key={i} style={styles.coming}><View style={styles.block} /><View style={styles.edge} /></View>)}
    </View>
  );
}

const styles = StyleSheet.create({
  // On a wide screen a row would put the smells too far from their name.
  column: { width: '100%', maxWidth: 720, alignSelf: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', paddingTop: 16, paddingBottom: 14, paddingLeft: 6, gap: 2 },
  clear: { position: 'absolute', right: 2, top: 0, bottom: 0, justifyContent: 'center' },
  other: { flexDirection: 'row', alignItems: 'center', minHeight: 72, gap: 12, paddingVertical: 10, backgroundColor: QUIET },
  coming: { height: 82, flexDirection: 'row', justifyContent: 'space-between' },
  block: { width: 92, backgroundColor: QUIET },
  edge: { width: 36, backgroundColor: NEUTRAL.line },
});
