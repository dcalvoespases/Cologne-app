import { Image } from 'expo-image';
import { router } from 'expo-router';
import { createElement, useEffect, useRef, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View, type TextInput } from 'react-native';
import { Icon } from '@/components/icons';
import { Field, T } from '@/components/ui';
import { INK, WHITE, strip, wallGround } from '@/lib/colour';
import { useStore } from '@/lib/store';
import { QUIET } from '@/lib/theme';
import { partNow } from '@/lib/wear';
import { Bottle } from './Bottle';
import { Panel } from './Panel';
import { Sheet, useCloseSheet } from './Sheet';
import { LookButton } from './buttons';
import { BlockChoice } from './choices';
import { SHAPE_NAMES } from './drawings';
import { FlaskArt } from './flask';
import { COLORS } from './ownLook';
import { Press, useMargin } from './press';
import { tintOf } from './smells';
import { useAdd } from './useAdd';

/**
 * Adds a cologne by hand: its photo, name, shape and colour, and whether it is a fake. Its brand and smell are the server's work.
 * `name`: read in `photo` (base64) or typed before. `onClose` gets the new id when one was added.
 */
export default function AddForm({ name = '', photo = null, onClose }: { name?: string; photo?: string | null; onClose: (id?: string) => void }) {
  const { t } = useTranslation();
  const margin = useMargin(), field = useRef<ComponentRef<typeof TextInput>>(null);
  const { form, busy, problem, id, pick, save, set, rename, removePhoto } = useAdd({ name, photo, onMissing: () => field.current?.focus() });

  const swatches = [...(form.seen ? [['add.colorFromPhoto', form.seen]] : []), ...Object.entries(COLORS).map(([k, color]) => [`add.colors.${k}`, color])];
  const shown = form.name.trim();
  // One sheet for both, or the browser's Back would need one step more.
  return (
    <Sheet title={t(id ? 'add.arrived' : 'add.title')} onClose={() => onClose(id)} footer={id ? undefined :
      <View style={{ gap: 8 }}>
        <T bold accessibilityLiveRegion="assertive" style={!problem && { display: 'none' }}>{problem ? t(problem) : ''}</T>
        <LookButton label={t(busy ? 'add.saving' : 'add.save')} busy={busy} onPress={save} />
      </View>
    }>
      {id ? <Arrived id={id} /> : <View style={{ gap: 20 }}>
        <View style={{ gap: 12 }}>
          <View style={[styles.stage, { backgroundColor: wallGround(form.color) }]}>
            {form.photo ? <Image source={{ uri: `data:image/webp;base64,${form.photo}` }} contentFit="cover" accessibilityLabel={t('add.photo')} style={styles.photo} /> : null}
            <View accessible accessibilityRole="image" accessibilityLabel={shown ? t('add.preview', { name: shown }) : t('add.previewUnnamed')} style={styles.stand}>
              <FlaskArt shape={form.shape} fill={form.color} height={180} />
            </View>
          </View>
          <View style={[styles.row, { paddingHorizontal: margin }]}>
            {form.photo ? (
              <>
                <LookButton kind="outline" icon="camera" label={t('add.change')} onPress={() => pick(false)} />
                <LookButton kind="quiet" label={t('add.removePhoto')} onPress={() => removePhoto()} style={{ marginLeft: 8 }} />
              </>
            ) : (
              <>
                <LookButton kind="outline" icon="camera" label={t('add.take')} onPress={() => pick(true)} style={styles.half} />
                <LookButton kind="outline" label={t('add.choose')} onPress={() => pick(false)} style={styles.half} />
              </>
            )}
          </View>
        </View>

        <View style={{ paddingHorizontal: margin, gap: 4 }}>
          <T bold>{t('add.name')}</T>
          <Field ref={field} value={form.name} onChangeText={rename} maxLength={80} autoCapitalize="words" autoCorrect={false}
            accessibilityLabel={t('add.name')} returnKeyType="done" onSubmitEditing={save} />
          <T v="caption" tone="muted" accessibilityLiveRegion="polite">{t(form.read === 'reading' ? 'add.reading' : form.read === 'read' ? 'add.read' : form.read === 'unread' ? 'add.unread' : 'add.nameHint')}</T>
        </View>

        <View style={{ gap: 8 }}>
          <T bold style={{ paddingHorizontal: margin }}>{t('add.shape')}</T>
          <BlockChoice label={t('add.shape')} value={form.shape} onChange={(shape) => set({ shape })} height={128}
            options={SHAPE_NAMES.map((value) => ({ value, label: t(`add.shapes.${value}`), picture: <FlaskArt shape={value} height={78} fill={form.color} line={value === form.shape ? WHITE : undefined} style={styles.small} /> }))} />
        </View>

        <View style={{ paddingHorizontal: margin, gap: 8 }}>
          <T bold>{t('add.color')}</T>
          <View accessibilityRole="radiogroup" accessibilityLabel={t('add.color')} style={styles.row}>
            {swatches.map(([label, color]) => (
              <Pressable key={label} accessibilityRole="radio" aria-checked={form.color === color} accessibilityLabel={t(label)} onPress={() => set({ color })} style={[styles.color, { backgroundColor: color }]}>
                {form.color === color ? <Icon name="check" color={strip(color)[1]} /> : null}
              </Pressable>
            ))}
            {Platform.OS === 'web' ? createElement('input', { type: 'color', value: form.color, 'aria-label': t('add.colorAny'), title: t('add.colorAny'), onChange: (e: { target: { value: string } }) => set({ color: e.target.value }), style: { width: 48, height: 48, padding: 0, border: '1px solid #858C91', borderRadius: 8, background: '#fff' } }) : null}
          </View>
        </View>

        <Press accessibilityRole="switch" aria-checked={form.fake} accessibilityLabel={t('add.fake')} onPress={() => set({ fake: !form.fake })}
          style={[styles.fake, { paddingHorizontal: margin, backgroundColor: form.fake ? INK : QUIET }]}>
          <T bold style={{ flex: 1, color: form.fake ? WHITE : INK }}>{t('add.fake')}</T>
          <View style={[styles.box, { borderColor: form.fake ? WHITE : INK }]}>{form.fake ? <Icon name="check" color={WHITE} size={20} /> : null}</View>
        </Press>
      </View>}
    </Sheet>
  );
}

/** It is on the shelf now: the bottle with what is known, and its brand and smell the moment the server finds them. */
function Arrived({ id }: { id: string }) {
  const { t } = useTranslation();
  const { entries, now } = useStore();
  const close = useCloseSheet();
  const item = entries[id]?.snapshot;
  const top = useRef<ComponentRef<typeof View>>(null);
  // The form may have been scrolled down.
  useEffect(() => { if (Platform.OS === 'web') (top.current as unknown as Element | null)?.scrollIntoView({ block: 'end' }); }, []);
  if (!item) return null;
  return (
    <>
      <View ref={top} style={[styles.stage, { justifyContent: 'center', backgroundColor: wallGround(tintOf(item)) }]}><Bottle item={item} height={180} blend /></View>
      <Panel item={item} part={partNow(now)}>
        <LookButton kind="outline" label={t('add.see')} onPress={() => close(() => router.push('/collection'))} />
      </Panel>
    </>
  );
}

const styles = StyleSheet.create({
  stage: { height: 200, flexDirection: 'row', alignItems: 'flex-end', overflow: 'hidden' },
  photo: { width: '42%', height: '100%' },
  stand: { flex: 1, alignItems: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  half: { flexGrow: 1 },
  small: { position: 'absolute', right: 8, bottom: 8 },
  color: { width: 48, height: 48, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  fake: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12 },
  box: { width: 28, height: 28, borderWidth: 2, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
});
