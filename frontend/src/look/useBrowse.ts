import { useEffect, useState } from 'react';
import { ApiError, api, type Card } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { queryOf, type Filters } from './filters';

/** What Browse does, without how it looks: the filters, and the colognes that match them, 20 at a time. */
export function useBrowse() {
  const [f, setF] = useState<Filters>({ sort: 'popular' });
  const [page, setPage] = useState(1);
  const [nonce, setNonce] = useState(0);
  const [res, setRes] = useState<{ for: string; items: Card[]; total: number; hasMore: boolean; error: string | null }>({ for: '', items: [], total: 0, hasMore: false, error: null });
  const facets = useAsync(api.facets, '');
  const want = `${JSON.stringify(f)}|${page}|${nonce}`;
  const loading = res.for !== want;

  useEffect(() => {
    let live = true;
    api.list({ ...queryOf(f), page, limit: 20 })
      .then((r) => live && setRes((prev) => ({ for: want, items: page === 1 ? r.items : [...prev.items, ...r.items], total: r.total, hasMore: r.hasMore, error: null })))
      // A failed new filter must not leave the old colognes looking like its answer.
      .catch((e) => live && setRes((prev) => ({ ...prev, ...(page === 1 ? { items: [], total: 0, hasMore: false } : null), for: want, error: e instanceof ApiError ? e.code : 'server' })));
    return () => { live = false; };
    // `want` covers filters, page and retries.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [want]);

  const { items, total, hasMore, error } = res;
  return {
    f, items, total, hasMore, error, loading, facets,
    /** The ones of the filter before, while the new ones load. */
    stale: loading && page === 1 && items.length > 0,
    set: (patch: Partial<Filters>) => { setF((prev) => ({ ...prev, ...patch })); setPage(1); },
    /** The order isn't a filter: it stays. */
    clear: () => { setF(({ sort }) => ({ sort })); setPage(1); },
    retry: () => setNonce((n) => n + 1),
    // Not after an error: the next page would leave the failed one out for good.
    more: () => { if (hasMore && !loading && !error) setPage((p) => p + 1); },
  };
}
