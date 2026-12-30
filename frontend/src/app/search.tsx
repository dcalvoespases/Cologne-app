import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Icon } from '@/components/icons';
import { ErrorNotice } from '@/components/states';
import { CologneRow, Field, IconButton, Notice, Page, RowsLoading, Section, T, contentStyle, pageScroll, readable, rowPress } from '@/components/ui';
import { ApiError, api, type Card } from '@/lib/api';
import { useTheme } from '@/lib/store';
import { radius, space } from '@/lib/theme';

type Remote = { name: string; house: string; family: string | null };

export default function Search() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const params = useLocalSearchParams<{ q?: string }>();
  const [q, setQ] = useState(params.q ?? '');
  // The last answers stay on screen until newer ones arrive, so the list never blanks while typing.
  const [local, setLocal] = useState<{ q: string; items: Card[] } | null>(null);
  const [remote, setRemote] = useState<{ q: string; items: Remote[] } | null>(null);
  const [error, setError] = useState<{ q: string; code: string } | null>(null);
  const term = q.trim();
  const [adding, setAdding] = useState<string | null>(null);
  const [addError, setAddError] = useState(false);

  const [nonce, setNonce] = useState(0);
  const box = useRef<ComponentRef<typeof TextInput>>(null);
  // autoFocus alone loses the race with the page opening on the web, so the box is focused once the page is in view.
  useFocusEffect(useCallback(() => { const timer = setTimeout(() => box.current?.focus(), 50); return () => clearTimeout(timer); }, []));

  useEffect(() => {
    if (!term) return;
    let live = true;
    const a = setTimeout(() => {
      api.search(term).then((r) => { if (live) { setLocal({ q: term, items: r.items }); setError(null); } })
        // A failed search must not leave the old rows looking like its answer.
        .catch((e) => { if (live) { setLocal(null); setError({ q: term, code: e instanceof ApiError ? e.code : 'server' }); } });
    }, 150);
    // The outside lookup is slower and rate limited, so wait until typing pauses; under 3 letters it isn't asked.
    const b = setTimeout(() => {
      if (term.length < 3) { setRemote({ q: term, items: [] }); return; }
      api.searchRemote(term).then((r) => live && setRemote({ q: term, items: r.items })).catch(() => live && setRemote({ q: term, items: [] }));
    }, 600);
    return () => { live = false; clearTimeout(a); clearTimeout(b); };
  }, [term, nonce]);

  const add = async (m: Remote) => {
    setAdding(m.name); setAddError(false);
    try {
      const { id } = await api.importRemote(m.name, m.house);
      router.replace(`/cologne/${id}`);
    } catch {
      setAddError(true);
    } finally {
      setAdding(null);
    }
  };

  const shown = term ? local?.items ?? [] : [];
  const others = term ? remote?.items ?? [] : [];
  // "No matches" only once both sources have answered for what is in the box now.
  const nothing = !!term && local?.q === term && remote?.q === term && !shown.length && !others.length;

  return (
    <Page enter>
      <View style={contentStyle}>
      <View style={[readable, styles.top]}>
        <View style={{ marginLeft: -10 }}>
          <IconButton icon="back" label={t('common.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        </View>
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
            style={{ paddingLeft: 40, paddingRight: 44 }}
          />
          <View pointerEvents="none" style={styles.lens}><Icon name="search" color={c.muted} size={20} /></View>
          {q ? <View style={styles.clear}><IconButton icon="close" label={t('common.clear')} onPress={() => { setQ(''); box.current?.focus(); }} color={c.muted} /></View> : null}
        </View>
      </View>
      </View>
      <ScrollView {...pageScroll} keyboardShouldPersistTaps="handled" contentContainerStyle={[contentStyle, { paddingTop: space.l, paddingBottom: space.xxxl }]}>
        <View style={readable}>
        {!term ? <T tone="muted">{t('search.hint')}</T> : null}
        {error?.q === term && term ? <ErrorNotice code={error.code} onRetry={() => { setError(null); setNonce((n) => n + 1); }} /> : null}
        {term && !local && !error ? <RowsLoading /> : null}
        {shown.length ? (
          <View accessibilityLabel={t('search.inCatalog')}>{shown.map((item) => <CologneRow key={item.id} item={item} />)}</View>
        ) : null}
        {nothing ? <Notice title={t('search.nothing')} body={t('search.nothingBody')} /> : null}
        {others.length ? (
          <Section title={t('search.elsewhere')} style={shown.length ? undefined : { marginTop: 0 }}>
            <T tone="muted">{t('search.elsewhereBody')}</T>
            {addError ? <T v="small" bold accessibilityLiveRegion="assertive">{t('search.addFailed')}</T> : null}
            <View>
              {others.map((m) => (
                <Pressable
                  key={m.house + m.name}
                  accessibilityRole="button"
                  accessibilityLabel={t('search.addOne', { name: m.name, brand: m.house })}
                  disabled={!!adding}
                  onPress={() => add(m)}
                  style={(s) => [styles.remote, rowPress(c, s.pressed)]}>
                  <View style={[styles.empty, { borderColor: c.line }]} />
                  <View style={{ flex: 1 }}>
                    <T bold numberOfLines={2}>{m.name}</T>
                    <T v="small" tone="muted" numberOfLines={1}>{m.house}</T>
                  </View>
                  <T v="small" tone="accent" bold>{adding === m.name ? t('search.adding') : t('search.add')}</T>
                </Pressable>
              ))}
            </View>
          </Section>
        ) : null}
        </View>
      </ScrollView>
    </Page>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingTop: space.s },
  lens: { position: 'absolute', left: space.m, top: 0, bottom: 0, justifyContent: 'center' },
  clear: { position: 'absolute', right: 2, top: 0, bottom: 0, justifyContent: 'center' },
  // Same height as a catalog row; an empty frame where its picture would be.
  remote: { flexDirection: 'row', alignItems: 'center', minHeight: 72, gap: space.m, paddingVertical: space.s, paddingHorizontal: space.s, marginHorizontal: -space.s, borderRadius: radius.m },
  empty: { width: 56, height: 56, borderRadius: radius.s, borderWidth: 1 },
});
