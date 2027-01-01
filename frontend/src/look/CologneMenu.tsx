import { Image } from 'expo-image';
import { createElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Icon } from '@/components/icons';
import { Field, Picture, T } from '@/components/ui';
import { ApiError, type Card, type OwnFields } from '@/lib/api';
import { strip } from '@/lib/colour';
import { useStore } from '@/lib/store';
import { Sheet, useCloseSheet } from './Sheet';
import { LookButton } from './buttons';
import { BlockChoice, Choice } from './choices';
import { SHAPE_NAMES } from './drawings';
import { FlaskArt } from './flask';
import { COLORS, pickPhoto } from './ownLook';
import { useMargin } from './press';

/** What can be done with a bottle of mine: change it, when it was added by hand, and take it out of the collection. */
export default function CologneMenu({ item, onClose, onRemove }: { item: Card; onClose: () => void; onRemove: () => void }) {
  const { t } = useTranslation();
  const [edit, setEdit] = useState(false);
  return (
    <Sheet title={edit ? t('add.editTitle') : item.name} onClose={onClose}>
      {edit ? <Edit item={item} /> : <Options item={item} onEdit={() => setEdit(true)} onRemove={onRemove} />}
    </Sheet>
  );
}

function Options({ item, onEdit, onRemove }: { item: Card; onEdit: () => void; onRemove: () => void }) {
  const { t } = useTranslation();
  const close = useCloseSheet();
  return (
    <View style={{ paddingHorizontal: useMargin() }}>
      {item.own ? <LookButton kind="quiet" label={t('cologne.change')} onPress={onEdit} /> : null}
      <LookButton kind="quiet" label={t('cologne.unown')} onPress={() => close(onRemove)} />
    </View>
  );
}

/** Only what the owner decides: name, photo, shape, color and whether it is a fake. Its brand and smell are the server's work. */
function Edit({ item }: { item: Card }) {
  const { t } = useTranslation();
  const { change } = useStore();
  const close = useCloseSheet(), margin = useMargin();
  const own = item.own!;
  const [form, setForm] = useState({ name: item.name, ...own });
  // Missing: as it was. null: taken away.
  const [photo, setPhoto] = useState<string | null | undefined>();
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState('');
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const hasPhoto = photo === undefined ? item.picture : !!photo;

  const pick = async () => {
    try {
      const chosen = await pickPhoto();
      if (chosen) { setPhoto(chosen); setProblem(''); }
    } catch { setProblem(t('add.badPhoto')); }
  };
  const save = async () => {
    const name = form.name.trim();
    if (!name) return setProblem(t('add.needName'));
    const patch: Partial<OwnFields> = { ...(name !== item.name && { name }), ...(form.shape !== own.shape && { shape: form.shape }), ...(form.color !== own.color && { color: form.color }), ...(form.fake !== own.fake && { fake: form.fake }), ...(photo !== undefined && { photo }) };
    if (!Object.keys(patch).length) return close();
    setBusy(true); setProblem('');
    try { await change(item.id, patch); close(); } catch (e) { setBusy(false); setProblem(t(e instanceof ApiError && e.code === 'offline' ? 'add.failedOffline' : 'add.failed')); }
  };

  return (
    <View style={{ gap: 20 }}>
      <View style={{ paddingHorizontal: margin, gap: 4 }}>
        <T bold>{t('add.name')}</T>
        <Field value={form.name} onChangeText={(name) => set({ name })} maxLength={80} accessibilityLabel={t('add.name')} />
      </View>
      <View style={[styles.row, styles.middle, { paddingHorizontal: margin }]}>
        {photo ? <Image source={{ uri: `data:image/webp;base64,${photo}` }} contentFit="cover" accessible={false} accessibilityIgnoresInvertColors style={styles.photo} />
          : hasPhoto ? <Picture item={{ id: item.id, accords: item.accords, picture: true }} size={72} /> : null}
        <LookButton kind="outline" icon="camera" label={t(hasPhoto ? 'add.change' : 'add.choose')} onPress={pick} />
        {hasPhoto ? <LookButton kind="quiet" label={t('add.removePhoto')} onPress={() => setPhoto(null)} /> : null}
      </View>
      <View style={{ gap: 8 }}>
        <T bold style={{ paddingHorizontal: margin }}>{t('add.shape')}</T>
        <BlockChoice label={t('add.shape')} value={form.shape} onChange={(shape) => set({ shape })} height={128}
          options={SHAPE_NAMES.map((value) => ({ value, label: t(`add.shapes.${value}`), picture: <FlaskArt shape={value} height={78} fill={form.color} line={value === form.shape ? '#FFFFFF' : undefined} style={styles.flask} /> }))} />
      </View>
      <View style={{ paddingHorizontal: margin, gap: 8 }}>
        <T bold>{t('add.color')}</T>
        <View accessibilityRole="radiogroup" accessibilityLabel={t('add.color')} style={styles.row}>
          {Object.entries(COLORS).map(([name, color]) => {
            const on = form.color.toLowerCase() === color;
            return <Pressable key={name} accessibilityRole="radio" aria-checked={on} accessibilityLabel={t(`add.colors.${name}`)} onPress={() => set({ color })} style={[styles.color, { backgroundColor: color }]}>{on ? <Icon name="check" color={strip(color)[1]} /> : null}</Pressable>;
          })}
          {Platform.OS === 'web' ? createElement('input', { type: 'color', value: form.color, 'aria-label': t('add.colorAny'), title: t('add.colorAny'), onChange: (e: { target: { value: string } }) => set({ color: e.target.value }), style: { width: 48, height: 48, padding: 0, border: '1px solid #858C91', borderRadius: 8, background: '#fff' } }) : null}
        </View>
      </View>
      <View style={{ paddingHorizontal: margin, gap: 12 }}>
        <Choice label={t('add.fake')} value={form.fake ? 1 : undefined} clear onChange={(v) => set({ fake: !!v })} options={[{ value: 1, label: t('add.fake') }]} />
        {problem ? <T bold accessibilityLiveRegion="assertive">{problem}</T> : null}
        <LookButton label={t(busy ? 'add.saving' : 'add.saveChanges')} busy={busy} onPress={save} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  middle: { alignItems: 'center' },
  photo: { width: 72, height: 72, borderRadius: 12 },
  flask: { position: 'absolute', right: 8, bottom: 8 },
  color: { width: 48, height: 48, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
});
