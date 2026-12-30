import Constants from 'expo-constants';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { Chip, IconButton, NumberField, Page, T, contentStyle, pageScroll, readable } from '@/components/ui';
import { LANGUAGES } from '@/i18n';
import { API } from '@/lib/api';
import { useStore } from '@/lib/store';
import { SEASONS, space } from '@/lib/theme';

function Group({ title, help, children }: { title: string; help?: string; children: ReactNode }) {
  return (
    <View style={{ gap: space.s }}>
      <T bold accessibilityRole="header">{title}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{children}</View>
      {help ? <T v="small" tone="muted">{help}</T> : null}
    </View>
  );
}

export default function Settings() {
  const { t } = useTranslation();
  const { settings, setSettings, synced } = useStore();
  return (
    <Page enter>
      <ScrollView {...pageScroll} contentContainerStyle={[contentStyle, { paddingTop: space.xs, paddingBottom: space.xxxl }]}>
        <View style={[readable, { gap: space.xl }]}>
        <View style={{ gap: space.s }}>
          <View style={{ marginLeft: -10 }}>
            <IconButton icon="back" label={t('common.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
          </View>
          <T v="title" accessibilityRole="header">{t('settings.title')}</T>
        </View>

        <Group title={t('settings.language')}>
          <Chip label={t('settings.followPhone')} on={settings.language === null} onPress={() => setSettings({ language: null })} />
          {LANGUAGES.map((l) => <Chip key={l.code} label={l.name} on={settings.language === l.code} onPress={() => setSettings({ language: l.code })} />)}
        </Group>

        <Group title={t('settings.detail')} help={t('settings.detailBody')}>
          <Chip label={t('view.simple')} on={!settings.expert} onPress={() => setSettings({ expert: false })} />
          <Chip label={t('view.expert')} on={settings.expert} onPress={() => setSettings({ expert: true })} />
        </Group>

        <Group title={t('settings.color')}>
          <Chip label={t('settings.auto')} on={settings.themeMode === 'auto'} onPress={() => setSettings({ themeMode: 'auto' })} />
          {SEASONS.map((s) => <Chip key={s} label={t(`season.${s}`)} on={settings.themeMode === s} onPress={() => setSettings({ themeMode: s })} />)}
        </Group>

        <Group title={t('settings.hemisphere')}>
          <Chip label={t('settings.north')} on={settings.hemisphere === 'north'} onPress={() => setSettings({ hemisphere: 'north' })} />
          <Chip label={t('settings.south')} on={settings.hemisphere === 'south'} onPress={() => setSettings({ hemisphere: 'south' })} />
        </Group>

        <View style={{ gap: space.s }}>
          <T bold accessibilityRole="header">{t('settings.cap')}</T>
          <NumberField label={t('settings.capHint')} name={`${t('settings.cap')}. ${t('settings.capHint')}`} value={settings.spendingCap ?? undefined} onChange={(v) => setSettings({ spendingCap: v ?? null })} />
        </View>

        <View style={{ gap: space.s, marginTop: space.s }}>
          <T v="small" tone="muted">{t(synced === false ? 'settings.collectionPending' : 'settings.collectionBody')}</T>
          <T v="small" tone="muted">{t('settings.dataBody')}</T>
          <T v="small" tone="muted" selectable>{t('settings.server', { address: API || (typeof window !== 'undefined' ? window.location.origin : '') })}</T>
          <T v="small" tone="muted">{t('settings.version', { v: Constants.expoConfig?.version ?? '1.0.0' })}</T>
        </View>
        </View>
      </ScrollView>
    </Page>
  );
}
