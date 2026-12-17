import { useTranslation } from 'react-i18next';
import { Button, Notice } from './ui';

export function ErrorNotice({ code, onRetry }: { code: string; onRetry?: () => void }) {
  const { t } = useTranslation();
  const offline = code === 'offline';
  return (
    <Notice
      title={t(offline ? 'common.offlineTitle' : 'common.errorTitle')}
      body={t(offline ? 'common.offlineBody' : 'common.errorBody')}
      action={onRetry ? <Button kind="secondary" label={t('common.retry')} onPress={onRetry} /> : undefined}
    />
  );
}
