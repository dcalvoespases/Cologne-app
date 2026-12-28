import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { Button, Chip, NumberField, Page, Section, T, contentStyle } from '@/components/ui';
import { LANGUAGES } from '@/i18n';
import { API } from '@/lib/api';
import { useStore } from '@/lib/store';
import { SEASONS, space } from '@/lib/theme';

export default function Settings() {
  const { t } = useTranslation();
  const { settings, setSettings, synced } = useStore();
  return (
    <Page enter>
      <ScrollView contentContainerStyle={[contentStyle, { paddingBottom: space.xxxl }]}>
        <View style={{ alignSelf: 'flex-start', marginTop: space.s, marginLeft: -space.s }}>
          <Button kind="quiet" label={`← ${t('common.back')}`} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        </View>
        <T v="title" accessibilityRole="header" style={{ marginTop: space.l }}>{t('settings.title')}</T>

        <Section title={t('settings.language')}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
            <Chip label={t('settings.followPhone')} on={settings.language === null} onPress={() => setSettings({ language: null })} />
            {LANGUAGES.map((l) => <Chip key={l.code} label={l.name} on={settings.language === l.code} onPress={() => setSettings({ language: l.code })} />)}
          </View>
        </Section>

        <Section title={t('settings.detail')}>
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <Chip label={t('view.simple')} on={!settings.expert} onPress={() => setSettings({ expert: false })} />
            <Chip label={t('view.expert')} on={settings.expert} onPress={() => setSettings({ expert: true })} />
          </View>
          <T v="small" tone="muted">{t('settings.detailBody')}</T>
        </Section>

        <Section title={t('settings.color')}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
            <Chip label={t('settings.auto')} on={settings.themeMode === 'auto'} onPress={() => setSettings({ themeMode: 'auto' })} />
            {SEASONS.map((s) => <Chip key={s} label={t(`season.${s}`)} on={settings.themeMode === s} onPress={() => setSettings({ themeMode: s })} />)}
          </View>
        </Section>

        <Section title={t('settings.hemisphere')}>
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <Chip label={t('settings.north')} on={settings.hemisphere === 'north'} onPress={() => setSettings({ hemisphere: 'north' })} />
            <Chip label={t('settings.south')} on={settings.hemisphere === 'south'} onPress={() => setSettings({ hemisphere: 'south' })} />
          </View>
        </Section>

        <Section title={t('settings.cap')}>
          <NumberField label={t('settings.capHint')} value={settings.spendingCap ?? undefined} onChange={(v) => setSettings({ spendingCap: v ?? null })} />
        </Section>

        <Section title={t('settings.collection')}>
          <T tone="muted">{t(synced === false ? 'settings.collectionPending' : 'settings.collectionBody')}</T>
        </Section>

        <Section title={t('settings.data')}>
          <T tone="muted">{t('settings.dataBody')}</T>
        </Section>

        <Section title={t('settings.server')}>
          <T v="small" tone="muted" selectable>{API || (typeof window !== 'undefined' ? window.location.origin : '')}</T>
          <T v="small" tone="muted">{t('settings.version', { v: Constants.expoConfig?.version ?? '1.0.0' })}</T>
        </Section>
      </ScrollView>
    </Page>
  );
}
