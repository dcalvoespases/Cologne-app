import { useEffect, useState } from 'react';
import { ApiError } from './api';

/** Load something and reload whenever `key` changes; keeps the last good data while reloading. */
export function useAsync<T>(fn: () => Promise<T>, key: string) {
  const [nonce, setNonce] = useState(0);
  const [res, setRes] = useState<{ for: string; data: T | null; error: string | null }>({ for: '', data: null, error: null });
  const want = `${key}#${nonce}`;

  useEffect(() => {
    let live = true;
    fn()
      .then((data) => live && setRes({ for: want, data, error: null }))
      .catch((e) => live && setRes((r) => ({ for: want, data: r.data, error: e instanceof ApiError ? e.code : 'server' })));
    return () => { live = false; };
    // fn is recreated every render; `want` is what decides a reload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [want]);

  return { data: res.data, error: res.error, loading: res.for !== want, reload: () => setNonce((n) => n + 1) };
}
