import { useTranslation } from 'react-i18next';
import { Button, Notice } from './ui';

export function ErrorNotice({ code, onRetry }: { code: string; onRetry?: () => void }) {
  const { t } = useTranslation();
  const kind = code === 'offline' ? 'offline' : code === 'busy' ? 'busy' : 'error';
  return (
    <Notice
      title={t(`common.${kind}Title`)}
      body={t(`common.${kind}Body`)}
      action={onRetry ? <Button kind="secondary" label={t('common.retry')} onPress={onRetry} /> : undefined}
    />
  );
}
