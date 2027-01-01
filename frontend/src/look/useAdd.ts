import { useEffect, useRef, useState } from 'react';
import { ApiError, api, type OwnFields } from '@/lib/api';
import { useStore } from '@/lib/store';
import { COLORS, pickPhoto } from './ownLook';
import { photoColor } from './photoColor';

export interface AddFields extends OwnFields {
  photo: string | null;
  /** The bottle's colour in the photo. */
  seen?: string;
  /** Where the name stands: being read in the photo, read, or not found there. */
  read?: 'reading' | 'read' | 'unread';
}
/** What was written when the form was closed without adding, for when it is opened again the same way. */
const kept: { from: string; form?: AddFields } = { from: '' };

/** What the add form does, without how it looks. `name` and `photo` (base64): what it starts with. `onMissing`: there is no name yet. */
export function useAdd({ name = '', photo = null, onMissing }: { name?: string; photo?: string | null; onMissing: () => void }) {
  const { add } = useStore();
  const from = `${name}|${photo ?? ''}`;
  const [form, setForm] = useState<AddFields>(() => (kept.from === from && kept.form) || { name, photo, shape: 'slab', color: COLORS.darkBlue, fake: false, read: photo ? (name ? 'read' : 'unread') : undefined });
  const [busy, setBusy] = useState(false), [id, setId] = useState<string>();
  /** The key of the text that says what went wrong. */
  const [problem, setProblem] = useState('');
  const sending = useRef(false);
  const set = (patch: Partial<AddFields>) => setForm((f) => ({ ...f, ...patch }));

  useEffect(() => { Object.assign(kept, { from, form: { ...form, read: form.read === 'reading' ? undefined : form.read } }); }, [from, form]);
  // The colour starts as the one in the photo, until another is chosen.
  useEffect(() => {
    if (!form.photo) return;
    let live = true;
    photoColor(form.photo).then((seen) => { if (live && seen) setForm((f) => ({ ...f, seen, color: f.color === COLORS.darkBlue || f.color === f.seen ? seen : f.color })); }, () => undefined);
    return () => { live = false; };
  }, [form.photo]);

  const pick = async (camera: boolean) => {
    setProblem('');
    try {
      const chosen = await pickPhoto({ camera });
      if (!chosen) return;
      if (form.name.trim()) return set({ photo: chosen, read: undefined });
      set({ photo: chosen, read: 'reading' });
      const r = await api.identify(chosen).catch(() => null);
      const found = (r?.confident ? r.candidates[0].name : r?.proposedName) ?? '';
      // What was typed meanwhile stays, and so does a newer photo.
      setForm((f) => (f.photo !== chosen || f.read !== 'reading' ? f : { ...f, name: found, read: found ? 'read' : 'unread' }));
    } catch (e) { setProblem(e instanceof Error && e.message === 'camera' ? 'identify.cameraDenied' : 'add.badPhoto'); }
  };

  const save = async () => {
    if (sending.current) return; // a second tap before the button shows it is busy
    const typed = form.name.trim();
    if (!typed) { setProblem('add.needName'); return onMissing(); }
    sending.current = true;
    setBusy(true); setProblem('');
    try {
      const added = await add({ name: typed, shape: form.shape, color: form.color, fake: form.fake, photo: form.photo });
      kept.form = undefined;
      setId(added);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : '';
      setProblem(code === 'offline' ? 'add.failedOffline' : code === 'image_too_large' ? 'identify.tooBigBody' : code === 'unreadable_image' ? 'add.badPhoto' : 'add.failed');
    }
    sending.current = false;
    setBusy(false);
  };

  return {
    form, busy, problem, /** The new cologne, once it is added. */ id, pick, save, set,
    rename: (typed: string) => { set({ name: typed, read: undefined }); if (problem === 'add.needName') setProblem(''); },
    removePhoto: () => set({ photo: null, seen: undefined, read: undefined }),
  };
}
