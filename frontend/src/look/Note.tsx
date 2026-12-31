import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { T } from '@/components/ui';
import { useTheme } from '@/lib/store';
import { QUIET } from '@/lib/theme';
import { Tree } from './Drawing';
import { LookButton } from './buttons';
import { useMargin } from './press';

/** Nothing here, or something went wrong: what happened, what to do (`action`: one button) and one big picture, a Sign, Tree or Blotters of about 120. */
export function Note({ title, body, action, picture }: { title: string; body?: string; action?: ReactNode; picture?: ReactNode }) {
  const margin = useMargin();
  return (
    <View accessibilityLiveRegion="polite" style={[styles.note, { paddingLeft: margin }]}>
      <View style={[styles.words, { paddingRight: margin }]}>
        <T v="name" accessibilityRole="header">{title}</T>
        {body ? <T>{body}</T> : null}
        {action ? <View style={styles.action}>{action}</View> : null}
      </View>
      {picture ? <View style={styles.picture}>{picture}</View> : null}
    </View>
  );
}

/** The server can't be reached, is busy or failed (`code` of an ApiError). */
export function ErrorNote({ code, onRetry }: { code: string; onRetry?: () => void }) {
  const { t } = useTranslation();
  const { look } = useTheme();
  const kind = code === 'offline' || code === 'busy' ? code : 'error';
  return (
    <Note title={t(`common.${kind}Title`)} body={t(`common.${kind}Body`)} picture={<Tree season={look} on={false} width={104} height={140} />}
      action={onRetry ? <LookButton label={t('common.retry')} onPress={onRetry} /> : undefined} />
  );
}

const styles = StyleSheet.create({
  note: { backgroundColor: QUIET, paddingTop: 24, overflow: 'hidden' },
  words: { gap: 8, maxWidth: 480, paddingBottom: 12 },
  action: { marginTop: 8, alignSelf: 'flex-start' },
  // In its own row: at any letter size it never covers the words.
  picture: { alignItems: 'flex-end', marginRight: 12, marginBottom: -14 },
});
