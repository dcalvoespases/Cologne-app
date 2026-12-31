import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, PanResponder, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton, T } from '@/components/ui';
import { INK, WHITE } from '@/lib/colour';
import { ease } from '@/lib/theme';
import { useMargin } from './press';

const web = Platform.OS === 'web';
type Close = (then?: () => void) => void;
const Closing = createContext<Close>((then) => then?.());
/** Inside a Sheet: closes it the way its own button does, then does `then` (open a page, another sheet). */
export const useCloseSheet = () => useContext(Closing);

/** Everything that moves and closes one sheet, outside React's drawing. `y`: how far down it is. */
function controls(y: SharedValue<number>, height: number, reduce: boolean) {
  let closing = false, step = false, next: (() => void) | undefined, gone = () => {};
  const slide = (to: number, ms: number, curve: readonly number[]) => y.set(withTiming(to, { duration: reduce ? 0 : ms, easing: Easing.bezier(curve[0], curve[1], curve[2], curve[3]) }));
  const finish = () => { gone(); next?.(); };
  const close = (then?: () => void, back = false) => {
    if (closing) return;
    closing = true; next = then;
    slide(height, 200, [0.4, 0, 1, 1]);
    setTimeout(() => {
      // Its own step in the browser's history goes too, and only then may `then` open a page.
      if (back || !step) return finish();
      window.addEventListener('popstate', finish, { once: true });
      window.history.back();
    }, reduce ? 0 : 200);
  };
  const pan = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && g.dy > Math.abs(g.dx),
    onPanResponderMove: (_, g) => y.set(Math.max(0, g.dy)),
    onPanResponderRelease: (_, g) => { if (g.dy > 100 || g.vy > 0.6) close(); else slide(0, 200, ease); },
    onPanResponderTerminate: () => slide(0, 200, ease),
  });
  const open = () => {
    slide(0, 260, ease);
    if (!web) return;
    // One more step in the history with the same page, so the browser's Back closes the sheet and not the page.
    window.history.pushState({ ...window.history.state }, '');
    step = true;
    const back = () => close(undefined, true);
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  };
  return { open, close, pan, whenGone: (f: () => void) => { gone = f; } };
}

/**
 * A sheet over everything, the bottom bar too. Render it to open it; `onClose` says it is gone: then stop rendering it.
 * Closes with its button, the veil, a swipe down on its top, Escape and Back. `footer` stays at the bottom. Text inside sets its own margins, blocks touch the edges.
 */
export function Sheet({ title, onClose, footer, children }: { title: string; onClose: () => void; footer?: ReactNode; children: ReactNode }) {
  const { t } = useTranslation();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const margin = useMargin(), reduce = useReducedMotion();
  const y = useSharedValue(reduce ? 0 : height);
  const [api] = useState(() => controls(y, height, reduce));
  useEffect(() => api.whenGone(onClose), [api, onClose]);
  useEffect(() => api.open(), [api]);

  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  const veil = useAnimatedStyle(() => ({ opacity: 0.6 * Math.max(0, 1 - y.get() / height) }));
  return (
    <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={() => api.close()} aria-label={title}>
      <Closing.Provider value={api.close}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: INK }, veil]} />
        {/* For the finger only: the keyboard and screen readers have the button. */}
        <Pressable aria-hidden tabIndex={-1} style={styles.veil} onPress={() => api.close()} />
        <Animated.View style={[styles.sheet, { maxHeight: height - insets.top - 24 }, sheet]}>
          <View {...api.pan.panHandlers} style={[styles.head, { paddingLeft: margin }, web && ({ touchAction: 'none', userSelect: 'none' } as unknown as ViewStyle)]}>
            <T v="name" accessibilityRole="header" style={styles.title}>{title}</T>
            <IconButton icon="close" label={t('common.close')} onPress={() => api.close()} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" style={styles.scroll} contentContainerStyle={{ paddingBottom: footer ? 16 : 24 + insets.bottom }}>{children}</ScrollView>
          {footer ? <View style={{ paddingHorizontal: margin, paddingTop: 12, paddingBottom: 20 + insets.bottom }}>{footer}</View> : null}
        </Animated.View>
      </Closing.Provider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  veil: { flex: 1 },
  sheet: { width: '100%', maxWidth: 640, alignSelf: 'center', backgroundColor: WHITE, borderTopLeftRadius: 12, borderTopRightRadius: 12, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 12, paddingBottom: 8, paddingRight: 8 },
  title: { flex: 1, minWidth: 0 },
  scroll: { flexGrow: 0, flexShrink: 1 },
});
