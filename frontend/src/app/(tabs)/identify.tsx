import { Image } from 'expo-image';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, ScrollView, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { ErrorNotice } from '@/components/states';
import { Button, CologneRow, Notice, Page, Section, T, contentStyle } from '@/components/ui';
import { ApiError, api, type IdentifyResult } from '@/lib/api';
import { radius, space } from '@/lib/theme';

type State =
  | { s: 'idle' }
  | { s: 'reading'; uri: string }
  | { s: 'done'; uri: string; res: IdentifyResult }
  | { s: 'error'; uri?: string; code: string };

export default function Identify() {
  const { t } = useTranslation();
  const [st, setSt] = useState<State>({ s: 'idle' });
  const [denied, setDenied] = useState(false);

  const pick = async (camera: boolean) => {
    setDenied(false);
    if (camera && Platform.OS !== 'web') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) { setDenied(true); return; }
    }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.9 };
    const r = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (!r.canceled && r.assets?.[0]) await identify(r.assets[0]);
  };

  const identify = async ({ uri, width, height }: ImagePicker.ImagePickerAsset) => {
    setSt({ s: 'reading', uri });
    try {
      // 1600 px on the long side keeps small lettering readable and the upload quick.
      const ctx = ImageManipulator.manipulate(uri);
      if (Math.max(width, height) > 1600) ctx.resize(width > height ? { width: 1600 } : { height: 1600 });
      const img = await (await ctx.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.85, base64: true });
      const res = await api.identify(img.base64!);
      setSt({ s: 'done', uri, res });
      if (res.confident) router.push(`/cologne/${res.candidates[0].id}`);
    } catch (e) {
      setSt({ s: 'error', uri, code: e instanceof ApiError ? e.code : 'server' });
    }
  };

  // Android may close the app while the camera is open; the photo is then waiting for us here.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    ImagePicker.getPendingResultAsync().then((r) => { if (r && 'assets' in r && r.assets?.[0]) identify(r.assets[0]); }).catch(() => undefined);
  }, []);

  const words = st.s === 'done' ? st.res.words.filter((w) => w.length > 2).slice(0, 4).join(' ') : '';

  return (
    <Page>
      <ScrollView contentContainerStyle={[contentStyle, { paddingTop: space.l, paddingBottom: space.xxxl, gap: space.l }]}>
        <T v="title" accessibilityRole="header">{t('identify.title')}</T>
        <T tone="muted">{t('identify.body')}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m, marginTop: space.s }}>
          <Button label={t('identify.take')} onPress={() => pick(true)} busy={st.s === 'reading'} style={{ flexGrow: 1, minWidth: 150 }} />
          <Button kind="secondary" label={t('identify.choose')} onPress={() => pick(false)} disabled={st.s === 'reading'} style={{ flexGrow: 1, minWidth: 150 }} />
        </View>
        <T v="small" tone="muted">{t('identify.tips')}</T>
        {denied ? <T v="small" tone="accent" accessibilityLiveRegion="assertive">{t('identify.cameraDenied')}</T> : null}

        {'uri' in st && st.uri ? (
          <Image source={{ uri: st.uri }} contentFit="cover" accessibilityIgnoresInvertColors style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: radius.m, marginTop: space.m }} />
        ) : null}

        {st.s === 'reading' ? <Reading label={t('identify.reading')} /> : null}
        {st.s === 'error' ? (st.code === 'unreadable_image'
          ? <Notice title={t('identify.noTextTitle')} body={t('identify.nothingBody')} action={<Button kind="secondary" label={t('identify.searchInstead')} onPress={() => router.push('/search')} />} />
          : <ErrorNotice code={st.code} />) : null}

        {st.s === 'done' && st.res.confident ? (
          <Section title={t('identify.found')} style={{ marginTop: space.xl }}>
            <CologneRow item={st.res.candidates[0]} />
          </Section>
        ) : null}

        {st.s === 'done' && !st.res.confident && st.res.candidates.length > 0 ? (
          <Section title={t('identify.which')} style={{ marginTop: space.xl }}>
            <View>{st.res.candidates.map((c) => <CologneRow key={c.id} item={c} />)}</View>
            {words ? <Button kind="secondary" label={t('identify.searchWords', { words })} onPress={() => router.push({ pathname: '/search', params: { q: words } })} /> : null}
          </Section>
        ) : null}

        {st.s === 'done' && st.res.candidates.length === 0 ? (
          <Notice
            title={t(st.res.words.length ? 'identify.nothingTitle' : 'identify.noTextTitle')}
            body={t('identify.nothingBody')}
            action={<Button kind="secondary" label={words ? t('identify.searchWords', { words }) : t('identify.searchInstead')} onPress={() => router.push({ pathname: '/search', params: { q: words } })} />}
          />
        ) : null}
      </ScrollView>
    </Page>
  );
}

/** A soft pulse while the server reads the label; still text when motion is reduced. */
function Reading({ label }: { label: string }) {
  const reduce = useReducedMotion();
  const o = useSharedValue(1);
  useEffect(() => { if (!reduce) o.set(withRepeat(withTiming(0.35, { duration: 700 }), -1, true)); }, [reduce, o]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <Animated.View style={style} accessibilityLiveRegion="polite">
      <T v="heading" tone="muted">{label}</T>
    </Animated.View>
  );
}
