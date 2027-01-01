import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { cologneHref } from '@/components/ui';
import { ApiError, api, type IdentifyResult } from '@/lib/api';
import { pickPhoto, smaller } from './ownLook';

/** `photo` is base64, already made small. Missing while it is being made, or when it could not be read. */
export type Identifying =
  | { s: 'idle' }
  | { s: 'reading'; photo?: string }
  | { s: 'done'; photo: string; res: IdentifyResult }
  /** 'camera' (not allowed), 'not_image', or the code of an ApiError. */
  | { s: 'error'; photo?: string; code: string };

/** What the Identify screen does, without how it looks: a photo, the server's answer, and the page of the one it is sure about. */
export function useIdentify() {
  const [st, setSt] = useState<Identifying>({ s: 'idle' });
  const focused = useRef(true), turn = useRef(0);
  useFocusEffect(useCallback(() => {
    focused.current = true;
    return () => { focused.current = false; };
  }, []));

  const send = async (photo: string) => {
    const mine = ++turn.current;
    setSt({ s: 'reading', photo });
    try {
      const res = await api.identify(photo);
      if (mine !== turn.current) return;
      setSt({ s: 'done', photo, res });
      // Only while Identify is still in view: a late answer must not pull you away from another screen.
      if (res.confident && focused.current) router.push(cologneHref(res.candidates[0].id) as Href);
    } catch (e) {
      if (mine === turn.current) setSt({ s: 'error', photo, code: e instanceof ApiError ? e.code : 'server' });
    }
  };
  const read = async (get: () => Promise<string | null>) => {
    try {
      const photo = await get();
      if (photo) await send(photo);
    } catch (e) {
      setSt({ s: 'error', code: e instanceof Error && e.message === 'camera' ? 'camera' : 'not_image' });
    }
  };

  // Android may close the app while the camera is open; the photo is then waiting for us here.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    ImagePicker.getPendingResultAsync().then((r) => { const a = r && 'assets' in r && r.assets?.[0]; if (a) void read(() => smaller(a)); }).catch(() => undefined);
    // Once, when the app starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const photo = 'photo' in st ? st.photo : undefined;
  return {
    st, photo,
    pick: (camera: boolean) => read(() => pickPhoto({ camera, onChosen: () => setSt({ s: 'reading' }) })),
    /** The same photo again. */
    retry: () => { if (photo) void send(photo); },
    /** Back to the beginning; an answer that is still on its way is ignored. */
    reset: () => { turn.current++; setSt({ s: 'idle' }); },
  };
}
