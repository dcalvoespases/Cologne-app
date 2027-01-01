import Constants from 'expo-constants';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { IconButton, NumberField, Page, T, pageScroll } from '@/components/ui';
import { LANGUAGES } from '@/i18n';
import { API } from '@/lib/api';
import { useStore } from '@/lib/store';
import { SEASONS, SEASON_TONES } from '@/lib/theme';
import { BlockChoice, Choice, Drawing, SIGNS, Sign, Tree, useMargin, type Shape } from '@/look';

const SEA = 'M2 40a38 38 0 1 0 76 0a38 38 0 1 0-76 0z';
const GLOBE: Record<'north' | 'south', Shape[]> = {
  north: [['#3E9FB4', SEA], ['#7FA843', 'M10 26c8-14 22-22 34-22 2 6-6 8-6 14s10 4 8 12-14 4-18 10-14-4-18-14zM54 14c8 4 14 10 18 18-6 2-14 0-18-6s-2-8 0-12z']],
  south: [['#3E9FB4', SEA], ['#7FA843', 'M24 44c8-4 18 0 20 8s-8 10-8 18c-6-2-8-10-10-14s-4-8-2-12zM54 54c4-4 12-4 14 0-2 6-8 10-12 10s-4-6-2-10z']],
};

/** `flush`: blocks that touch the screen's edges. */
function Group({ title, help, flush, children }: { title: string; help?: string; flush?: boolean; children: ReactNode }) {
  const margin = useMargin();
  return (
    <View style={{ gap: 12 }}>
      <T v="section" accessibilityRole="header" style={{ paddingHorizontal: margin }}>{title}</T>
      <View style={!flush && { paddingHorizontal: margin }}>{children}</View>
      {help ? <T v="second" tone="muted" style={[styles.text, { paddingHorizontal: margin }]}>{help}</T> : null}
    </View>
  );
}

/** Every choice shows what it does. */
export default function Settings() {
  const { t } = useTranslation();
  const { settings, setSettings, synced } = useStore();
  const margin = useMargin();
  return (
    <Page enter>
      <ScrollView {...pageScroll} contentContainerStyle={styles.page}>
        <View style={styles.head}>
          <IconButton icon="back" label={t('common.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
          <T v="title" accessibilityRole="header" style={{ flexShrink: 1 }}>{t('settings.title')}</T>
        </View>

        <Group title={t('settings.language')}>
          <Choice label={t('settings.language')} value={settings.language ?? 'phone'} onChange={(v) => setSettings({ language: v === 'phone' ? null : v })}
            options={[{ value: 'phone', label: t('settings.followPhone') }, ...LANGUAGES.map((l) => ({ value: l.code as string, label: l.name }))]} />
        </Group>

        <Group title={t('settings.color')} flush>
          <BlockChoice label={t('settings.color')} value={settings.themeMode} onChange={(themeMode) => setSettings({ themeMode })} height={118}
            options={[{ value: 'auto' as const, label: t('settings.auto') }, ...SEASONS.map((s) => ({ value: s, label: t(`season.${s}`), ground: SEASON_TONES[s], picture: <Tree season={s} width={58} height={78} style={styles.tree} /> }))]} />
        </Group>

        <Group title={t('settings.detail')} help={t('settings.detailBody')} flush>
          <BlockChoice label={t('settings.detail')} v="label" value={settings.expert ? 'expert' : 'simple'} onChange={(v) => setSettings({ expert: v === 'expert' })} height={130}
            options={[
              { value: 'simple', label: t('view.simple'), detail: t('settings.simpleExample'), picture: <Sign word="fruity" size={96} style={styles.sign} /> },
              { value: 'expert', label: t('view.expert'), detail: t('settings.expertExample'), ground: SIGNS.fruity[0] },
            ]} />
        </Group>

        <Group title={t('settings.hemisphere')} flush>
          <BlockChoice label={t('settings.hemisphere')} v="label" value={settings.hemisphere} onChange={(hemisphere) => setSettings({ hemisphere })} height={104}
            options={(['north', 'south'] as const).map((value) => ({ value, label: t(`settings.${value}`), ground: '#BCD3DC', picture: <Drawing box="0 0 80 80" shapes={GLOBE[value]} width={112} height={112} style={[styles.globe, value === 'north' ? { top: 26 } : { bottom: 26 }]} /> }))} />
        </Group>

        <Group title={t('settings.cap')}>
          <NumberField label={t('settings.capHint')} name={`${t('settings.cap')}. ${t('settings.capHint')}`} value={settings.spendingCap ?? undefined} onChange={(v) => setSettings({ spendingCap: v ?? null })} />
        </Group>

        <Group title={t('settings.about')}>
          <View style={{ gap: 12 }}>
            {[t(synced === false ? 'settings.collectionPending' : 'settings.collectionBody'), t('settings.namesBody'), t('settings.dataBody'),
              t('settings.server', { address: API || (typeof window !== 'undefined' ? window.location.origin : '') }), t('settings.version', { v: Constants.expoConfig?.version ?? '1.0.0' })]
              .map((text, i) => <T key={i} v="second" tone="muted" selectable style={styles.text}>{text}</T>)}
          </View>
        </Group>
        <View style={{ height: margin }} />
      </ScrollView>
    </Page>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 960, alignSelf: 'center', gap: 32, paddingTop: 24 },
  head: { flexDirection: 'row', alignItems: 'center', paddingLeft: 6, paddingRight: 20, marginBottom: -12 },
  text: { maxWidth: 640 },
  tree: { position: 'absolute', right: 2, bottom: -7 },
  sign: { position: 'absolute', right: -4, bottom: -14 },
  globe: { position: 'absolute', right: 8 },
});
