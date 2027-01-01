import { createContext, useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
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
  // `steps`: how many it added to the browser's history. `up`: from the page inside it back to its own.
  let closing = false, steps = 0, ours = false, up: (() => void) | undefined, next: (() => void) | undefined, gone = () => {};
  // One more step in the history with the same page, so the browser's Back stays in the app's page.
  const step = () => { window.history.pushState({ ...window.history.state }, ''); steps++; };
  const slide = (to: number, ms: number, curve: readonly number[]) => y.set(withTiming(to, { duration: reduce ? 0 : ms, easing: Easing.bezier(curve[0], curve[1], curve[2], curve[3]) }));
  const finish = () => { gone(); next?.(); };
  const close = (then?: () => void, back = false) => {
    if (closing) return;
    closing = true; next = then;
    slide(height, 200, [0.4, 0, 1, 1]);
    setTimeout(() => {
      // Its own steps in the browser's history go too, and only then may `then` open a page.
      if (back || !steps) return finish();
      window.addEventListener('popstate', finish, { once: true });
      window.history.go(-steps);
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
    step();
    const back = () => {
      if (ours || closing) { ours = false; return; }
      steps--;
      if (up) up(); else close(undefined, true);
    };
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  };
  /** A page inside it opens (`back` leaves it) or has gone: the browser's Back then leaves only that page. */
  const inside = (back?: () => void) => {
    const was = !!up;
    up = back;
    if (!web || was === !!back) return;
    if (back) step(); else if (steps > 1) { steps--; ours = true; window.history.back(); }
  };
  return { open, close, pan, inside, whenGone: (f: () => void) => { gone = f; } };
}

/**
 * A sheet over everything, the bottom bar too. Render it to open it; `onClose` says it is gone: then stop rendering it.
 * Closes with its button, the veil, a swipe down on its top, Escape and Back. `footer` stays at the bottom. Text inside sets its own margins, blocks touch the edges.
 * `inside`: a page in its place while it is given, as tall as the screen and with its own scrolling (a long list). Its arrow, Escape and Back call `onBack`.
 */
export function Sheet({ title, onClose, footer, inside, children }: {
  title: string; onClose: () => void; footer?: ReactNode; inside?: { title: string; onBack: () => void; content: ReactNode }; children: ReactNode;
}) {
  const { t } = useTranslation();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const margin = useMargin(), reduce = useReducedMotion();
  const y = useSharedValue(reduce ? 0 : height);
  const [api] = useState(() => controls(y, height, reduce));
  useEffect(() => api.whenGone(onClose), [api, onClose]);
  useEffect(() => api.open(), [api]);
  const onBack = inside?.onBack, deep = !!inside, name = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => api.inside(onBack), [api, onBack]);
  // The keyboard and screen readers go in with it, and come back to what opened it.
  useEffect(() => {
    if (!web || !deep) return;
    const from = document.activeElement as HTMLElement | null;
    name.current?.focus();
    return () => from?.focus({ preventScroll: true });
  }, [deep]);

  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  const veil = useAnimatedStyle(() => ({ opacity: 0.6 * Math.max(0, 1 - y.get() / height) }));
  return (
    <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={() => (onBack ? onBack() : api.close())} aria-label={inside?.title ?? title}>
      <Closing.Provider value={api.close}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: INK }, veil]} />
        {/* For the finger only: the keyboard and screen readers have the button. */}
        <Pressable aria-hidden tabIndex={-1} style={styles.veil} onPress={() => api.close()} />
        <Animated.View style={[styles.sheet, { [inside ? 'height' : 'maxHeight']: height - insets.top - 24 }, sheet]}>
          <View {...api.pan.panHandlers} style={[styles.head, { paddingLeft: inside ? 6 : margin }, web && ({ touchAction: 'none', userSelect: 'none' } as unknown as ViewStyle)]}>
            {inside ? <IconButton icon="back" label={t('common.back')} onPress={inside.onBack} /> : null}
            <View ref={name} tabIndex={-1} style={styles.title}><T v="name" accessibilityRole="header">{inside?.title ?? title}</T></View>
            <IconButton icon="close" label={t('common.close')} onPress={() => api.close()} />
          </View>
          {inside ? <View style={{ flex: 1 }}>{inside.content}</View> : null}
          {/* Kept under the page inside, so it comes back where it was. */}
          <ScrollView keyboardShouldPersistTaps="handled" style={[styles.scroll, inside && styles.away]} contentContainerStyle={{ paddingBottom: footer ? 16 : 24 + insets.bottom }}>{children}</ScrollView>
          {footer && !inside ? <View style={{ paddingHorizontal: margin, paddingTop: 12, paddingBottom: 20 + insets.bottom }}>{footer}</View> : null}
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
  away: { display: 'none' },
});
