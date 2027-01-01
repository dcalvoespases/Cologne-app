import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ApiError, api, type Card } from '@/lib/api';

type Remote = { name: string; house: string; family: string | null };
const NONE: Card[] = [];

/** What Search does, without how it looks: our colognes for what is typed, then the ones of Scento that can be added. */
export function useSearch(start = '') {
  const [q, setQ] = useState(start);
  // The last answers stay on screen until newer ones arrive, so the list never blanks while typing.
  const [local, setLocal] = useState<{ q: string; items: Card[] } | null>(null);
  const [remote, setRemote] = useState<{ q: string; items: Remote[] } | null>(null);
  const [error, setError] = useState<{ q: string; code: string } | null>(null);
  const term = q.trim();
  const [adding, setAdding] = useState<Remote | null>(null);
  const [addError, setAddError] = useState(false);

  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    if (!term) return;
    let live = true;
    const a = setTimeout(() => {
      api.search(term).then((r) => { if (live) { setLocal({ q: term, items: r.items }); setError(null); } })
        // A failed search must not leave the old rows looking like its answer.
        .catch((e) => { if (live) { setLocal(null); setError({ q: term, code: e instanceof ApiError ? e.code : 'server' }); } });
    }, 150);
    // The outside lookup is slower and rate limited, so wait until typing pauses; under 3 letters it isn't asked.
    const b = setTimeout(() => {
      if (term.length < 3) { setRemote({ q: term, items: [] }); return; }
      api.searchRemote(term).then((r) => live && setRemote({ q: term, items: r.items })).catch(() => live && setRemote({ q: term, items: [] }));
    }, 600);
    return () => { live = false; clearTimeout(a); clearTimeout(b); };
  }, [term, nonce]);

  const add = async (m: Remote) => {
    setAdding(m); setAddError(false);
    try {
      const { id } = await api.importRemote(m.name, m.house);
      router.replace(`/cologne/${id}`);
    } catch {
      setAddError(true);
    } finally {
      setAdding(null);
    }
  };

  const items = term && local ? local.items : NONE;
  const others = term ? remote?.items ?? [] : [];
  // "No matches" only once both sources have answered for what is in the box now.
  const nothing = !!term && local?.q === term && remote?.q === term && !items.length && !others.length;
  return {
    q, setQ, term, items, others, nothing, add, adding, addError,
    error: term && error?.q === term ? error.code : null,
    /** Nothing to show yet for what is typed. */
    waiting: !!term && !local && error?.q !== term,
    retry: () => { setError(null); setNonce((n) => n + 1); },
  };
}
