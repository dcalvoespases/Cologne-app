import { Image } from 'expo-image';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { FlatBottle } from '@/components/icons';
import { ErrorNotice } from '@/components/states';
import { Button, CologneRow, Notice, Page, Section, T, cologneHref, contentStyle, pageScroll, readable } from '@/components/ui';
import { ApiError, api, type IdentifyResult } from '@/lib/api';
import { useTheme } from '@/lib/store';
import { radius, space } from '@/lib/theme';

type State =
  | { s: 'idle' }
  | { s: 'reading'; uri: string }
  | { s: 'done'; uri: string; res: IdentifyResult }
  | { s: 'error'; uri: string; code: string; photo: string };

export default function Identify() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const tile = Math.round(Math.min(360, Math.max(240, useWindowDimensions().height * 0.42)));
  const [st, setSt] = useState<State>({ s: 'idle' });
  const [denied, setDenied] = useState(false);
  const focused = useRef(true);
  useFocusEffect(useCallback(() => {
    focused.current = true;
    return () => { focused.current = false; };
  }, []));

  const pick = async (camera: boolean) => {
    setDenied(false);
    if (camera && Platform.OS !== 'web') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) { setDenied(true); return; }
    }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.9 };
    try {
      const r = camera ? await ImagePicker.launchCameraAsync({ ...opts, cameraType: ImagePicker.CameraType.back }) : await ImagePicker.launchImageLibraryAsync(opts);
      const a = r.canceled ? undefined : r.assets?.[0];
      if (!a) return;
      // A browser lets any file through; say so instead of failing quietly.
      if ((a.mimeType && !a.mimeType.startsWith('image/')) || !a.width) setSt({ s: 'error', uri: '', photo: '', code: 'not_image' });
      else await identify(a);
    } catch {
      setSt({ s: 'error', uri: '', photo: '', code: 'not_image' });
    }
  };

  /** Sends the photo; `photo` is the one already made smaller, when trying again. */
  const send = async (uri: string, photo: string) => {
    setSt({ s: 'reading', uri });
    try {
      const res = await api.identify(photo);
      setSt({ s: 'done', uri, res });
      // Only while Identify is still in view: a late answer must not pull you away from another screen.
      if (res.confident && focused.current) router.push(cologneHref(res.candidates[0].id) as Href);
    } catch (e) {
      setSt({ s: 'error', uri, photo, code: e instanceof ApiError ? e.code : 'server' });
    }
  };

  const identify = async ({ uri, width, height }: ImagePicker.ImagePickerAsset) => {
    setSt({ s: 'reading', uri });
    try {
      // 1600 px on the long side keeps small lettering readable and the upload quick.
      const ctx = ImageManipulator.manipulate(uri);
      if (Math.max(width, height) > 1600) ctx.resize(width > height ? { width: 1600 } : { height: 1600 });
      const img = await (await ctx.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.85, base64: true });
      await send(uri, img.base64!);
    } catch {
      setSt({ s: 'error', uri, photo: '', code: 'unreadable_image' });
    }
  };

  // Android may close the app while the camera is open; the photo is then waiting for us here.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    ImagePicker.getPendingResultAsync().then((r) => { if (r && 'assets' in r && r.assets?.[0]) identify(r.assets[0]); }).catch(() => undefined);
  }, []);

  const words = st.s === 'done' ? st.res.words.filter((w) => w.length > 2).slice(0, 4).join(' ') : '';
  const searchWords = () => router.push({ pathname: '/search', params: words ? { q: words } : {} });

  return (
    <Page>
      <ScrollView {...pageScroll} contentContainerStyle={[contentStyle, { paddingTop: space.l, paddingBottom: space.xxxl }]}>
        <View style={[readable, { gap: space.l }]}>
        <View style={{ gap: space.xs }}>
          <T v="title" accessibilityRole="header">{t('identify.title')}</T>
          <T tone="muted">{t('identify.body')}</T>
        </View>

        {/* The frame shows how to take the photo; the photo then takes its place, the same size. */}
        <View style={{ height: tile, borderRadius: radius.m, backgroundColor: c.surface, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
          {'uri' in st && st.uri ? (
            <Image source={{ uri: st.uri }} contentFit="cover" accessible={false} accessibilityIgnoresInvertColors style={StyleSheet.absoluteFill} />
          ) : (
            <View style={{ width: tile * 0.62, height: tile * 0.78, alignItems: 'center', justifyContent: 'center' }} aria-hidden>
              {(['tl', 'tr', 'bl', 'br'] as const).map((k) => (
                <View key={k} style={[styles.corner, { borderColor: c.control }, k[0] === 't' ? { top: 0, borderTopWidth: 2 } : { bottom: 0, borderBottomWidth: 2 }, k[1] === 'l' ? { left: 0, borderLeftWidth: 2 } : { right: 0, borderRightWidth: 2 }]} />
              ))}
              <FlatBottle id="frame" accords={[]} height={tile * 0.42} />
            </View>
          )}
        </View>

        {st.s === 'reading' ? (
          <View accessibilityLiveRegion="polite" style={styles.working}>
            <ActivityIndicator color={c.muted} />
            <T bold>{t('identify.reading')}</T>
          </View>
        ) : (
          <View style={{ gap: space.s }}>
            <Button label={t('identify.take')} onPress={() => pick(true)} />
            <Button kind="secondary" label={t('identify.choose')} onPress={() => pick(false)} />
          </View>
        )}
        {denied ? <T bold accessibilityLiveRegion="assertive">{t('identify.cameraDenied')}</T> : null}

        {st.s === 'error' && st.code === 'not_image' ? <Notice title={t('identify.notImageTitle')} body={t('identify.notImageBody')} /> : null}
        {st.s === 'error' && st.code !== 'not_image' ? (st.code === 'unreadable_image' || st.code === 'image_too_large' // sending the same photo again wouldn't help
          ? <Notice title={t('identify.noTextTitle')} body={t('identify.nothingBody')} action={<Button kind="secondary" label={t('identify.searchInstead')} onPress={() => router.push('/search')} />} />
          : <ErrorNotice code={st.code} onRetry={() => send(st.uri, st.photo)} />) : null}

        {st.s === 'done' && st.res.confident ? (
          <Section title={t('identify.found')} style={{ marginTop: space.s }}>
            <View><CologneRow item={st.res.candidates[0]} /></View>
          </Section>
        ) : null}

        {st.s === 'done' && !st.res.confident && st.res.candidates.length > 0 ? (
          <Section title={t('identify.which')} style={{ marginTop: space.s }}>
            <View>{st.res.candidates.map((x) => <CologneRow key={x.id} item={x} />)}</View>
            {words ? <Button kind="secondary" label={t('identify.searchWords', { words })} onPress={searchWords} /> : null}
          </Section>
        ) : null}

        {st.s === 'done' && st.res.candidates.length === 0 ? (
          <Notice
            title={t(st.res.words.length ? 'identify.nothingTitle' : 'identify.noTextTitle')}
            body={t('identify.nothingBody')}
            action={<Button kind="secondary" label={words ? t('identify.searchWords', { words }) : t('identify.searchInstead')} onPress={searchWords} />}
          />
        ) : null}
        </View>
      </ScrollView>
    </Page>
  );
}

const styles = StyleSheet.create({
  corner: { position: 'absolute', width: 28, height: 28, borderRadius: radius.s },
  // Same height as the two buttons it replaces, so nothing below jumps.
  working: { minHeight: 52 * 2 + space.s, alignItems: 'center', justifyContent: 'center', gap: space.s },
});
