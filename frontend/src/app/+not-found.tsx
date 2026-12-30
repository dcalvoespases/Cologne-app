import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Button, Notice, Page, contentStyle } from '@/components/ui';
import { space } from '@/lib/theme';

/** An address the app doesn't know: say so in the app's own words, with a way back. */
export default function NotFound() {
  const { t } = useTranslation();
  return (
    <Page>
      <View style={[contentStyle, { paddingTop: space.l }]}>
        <Notice title={t('notFound.title')} body={t('notFound.body')} action={<Button label={t('notFound.home')} onPress={() => router.replace('/')} />} />
      </View>
    </Page>
  );
}
