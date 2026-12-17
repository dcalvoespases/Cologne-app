import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { ErrorNotice } from '@/components/states';
import { Button, CologneRow, Loading, Notice, Page, Section, T, contentStyle } from '@/components/ui';
import { ApiError, api, type Card } from '@/lib/api';
import { useTheme } from '@/lib/store';
import { radius, space, type } from '@/lib/theme';

type Remote = { name: string; house: string; family: string | null };

export default function Search() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const params = useLocalSearchParams<{ q?: string }>();
  const [q, setQ] = useState(params.q ?? '');
  const [localRes, setLocal] = useState<{ q: string; items: Card[] } | null>(null);
  const [remoteRes, setRemote] = useState<{ q: string; items: Remote[] } | null>(null);
  const [errorRes, setError] = useState<{ q: string; code: string } | null>(null);
  const term = q.trim();
  // Only show answers for what is in the box now.
  const local = localRes?.q === term && term ? localRes.items : null;
  const remote = remoteRes?.q === term && term ? remoteRes.items : [];
  const error = errorRes?.q === term && term ? errorRes.code : null;
  const [adding, setAdding] = useState<string | null>(null);
  const [addError, setAddError] = useState(false);

  useEffect(() => {
    if (!term) return;
    let live = true;
    const a = setTimeout(() => {
      api.search(term).then((r) => live && setLocal({ q: term, items: r.items }))
        .catch((e) => live && setError({ q: term, code: e instanceof ApiError ? e.code : 'server' }));
    }, 150);
    // The outside lookup is slower and rate limited, so wait until typing pauses.
    const b = setTimeout(() => {
      if (term.length >= 3) api.searchRemote(term).then((r) => live && setRemote({ q: term, items: r.items })).catch(() => undefined);
    }, 600);
    return () => { live = false; clearTimeout(a); clearTimeout(b); };
  }, [term]);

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

  return (
    <Page enter>
      <View style={[contentStyle, styles.top]}>
        <TextInput
          autoFocus
          value={q}
          onChangeText={setQ}
          placeholder={t('search.placeholder')}
          placeholderTextColor={c.muted}
          accessibilityLabel={t('search.label')}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          style={[type.body, styles.input, { color: c.ink, borderColor: c.line, backgroundColor: c.surface }]}
        />
        <Button kind="quiet" label={t('common.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[contentStyle, { paddingBottom: space.xxxl }]}>
        {!term ? <T v="small" tone="muted" style={{ marginTop: space.m }}>{t('search.hint')}</T> : null}
        {error ? <ErrorNotice code={error} /> : null}
        {term && local === null && !error ? <Loading /> : null}
        {local?.length ? (
          <Section title={t('search.inCatalog')} style={{ marginTop: space.xl }}>
            <View>{local.map((item) => <CologneRow key={item.id} item={item} />)}</View>
          </Section>
        ) : null}
        {local && !local.length && !remote.length ? <Notice title={t('search.nothing')} body={t('search.nothingBody')} /> : null}
        {remote.length ? (
          <Section title={t('search.elsewhere')}>
            <T v="small" tone="muted">{t('search.elsewhereBody')}</T>
            {addError ? <T v="small" tone="accent" accessibilityLiveRegion="assertive">{t('search.addFailed')}</T> : null}
            <View>
              {remote.map((m) => (
                <Pressable
                  key={m.house + m.name}
                  accessibilityRole="button"
                  accessibilityLabel={`${m.name}, ${m.house}`}
                  disabled={!!adding}
                  onPress={() => add(m)}
                  style={({ pressed }) => [styles.remote, pressed && { opacity: 0.6 }]}>
                  <View style={{ flex: 1 }}>
                    <T style={{ fontFamily: type.small.fontFamily }}>{m.name}</T>
                    <T v="small" tone="muted">{m.house}{m.family ? ` · ${m.family}` : ''}</T>
                  </View>
                  <T v="small" tone="accent">{adding === m.name ? t('search.adding') : '+'}</T>
                </Pressable>
              ))}
            </View>
          </Section>
        ) : null}
      </ScrollView>
    </Page>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: space.s, paddingTop: space.m, paddingBottom: space.s },
  input: { flex: 1, minHeight: 48, borderWidth: 1, borderRadius: radius.s, paddingHorizontal: space.l },
  remote: { flexDirection: 'row', alignItems: 'center', minHeight: 56, gap: space.l, paddingVertical: space.s },
});
