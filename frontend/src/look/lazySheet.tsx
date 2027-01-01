import { lazy, type ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';
import { ErrorNote } from './Note';
import { Sheet } from './Sheet';

/**
 * A sheet in its own file, fetched after the start. When it is neither here nor on the server any more (no connection, or a newer
 * version since) it says so under `title` (a text key), and starting again gets the new one. Show it inside a Suspense.
 */
export function lazySheet<P>(title: string, load: () => Promise<{ default: ComponentType<P & { onClose: () => void }> }>) {
  function Lost({ onClose }: { onClose: () => void }) {
    const { t } = useTranslation();
    return <Sheet title={t(title)} onClose={onClose}><ErrorNote code="offline" onRetry={Platform.OS === 'web' ? () => window.location.reload() : undefined} /></Sheet>;
  }
  return lazy<ComponentType<P & { onClose: () => void }>>(() => load().catch(() => ({ default: Lost })));
}
