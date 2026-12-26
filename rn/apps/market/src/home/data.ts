import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { type Spot, type StoreQuery, featured, stores } from '../api/endpoints';
import type { Dish, Featured, StoreCard, Stores } from '../api/types';
import { useReturned } from '@taxo/delivery/state/polling';

interface Held {
  key: string;
  data: Stores | null;
  error: unknown;
}

export interface StoresView {
  data: Stores | null;
  /** لا شيء يُعرض بعدُ لهذا السؤال */
  loading: boolean;
  error: unknown;
  refreshing: boolean;
  refresh: () => Promise<void>;
  more: () => void;
}

const KEEP = 12;

/** قائمةُ المتاجر لهذا السؤال — تظهر محفوظةً فوراً وتُحدَّث في الخلف، ولا يكتب ردٌّ قديمٌ فوق سؤالٍ جديد */
export function useStores(at: Spot | null, ask: StoreQuery): StoresView {
  const key = useMemo(() => JSON.stringify([at?.lat, at?.lng, ask]), [ask, at?.lat, at?.lng]);
  const cache = useRef(new Map<string, Stores>());
  const [held, setHeld] = useState<Held>({ key: '', data: null, error: null });
  const [refreshing, setRefreshing] = useState(false);
  const now = useRef(key);
  now.current = key;
  const paging = useRef(false);

  const keep = useCallback((of: string, data: Stores) => {
    cache.current.delete(of);
    cache.current.set(of, data);
    if (cache.current.size > KEEP) cache.current.delete(cache.current.keys().next().value as string);
    if (now.current === of) setHeld({ key: of, data, error: null });
  }, []);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      if (at === null) return;
      try {
        keep(key, await stores(at, ask, 0, signal));
      } catch (error) {
        if (!signal?.aborted && now.current === key) setHeld({ key, data: cache.current.get(key) ?? null, error });
      }
    },
    [ask, at, keep, key],
  );
  useEffect(() => {
    const stop = new AbortController();
    paging.current = false;
    void load(stop.signal);
    return () => stop.abort();
  }, [load]);

  useReturned(() => {
    if (at === null) return;
    stores(at, ask, 0).then(
      (fresh) => {
        // ما مُرِّر إليه من الصفحات التالية يبقى تحت الجديد
        const seen = new Set(fresh.stores.map((row) => row.id));
        keep(key, { ...fresh, stores: [...fresh.stores, ...(cache.current.get(key)?.stores ?? []).slice(fresh.stores.length).filter((row) => !seen.has(row.id))] });
      },
      () => undefined,
    );
  });

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const shown = held.key === key ? held : { key, data: cache.current.get(key) ?? null, error: null };
  const data = shown.data;
  const more = useCallback(() => {
    if (at === null || data === null || paging.current || data.stores.length >= data.total_count) return;
    paging.current = true;
    stores(at, ask, data.stores.length)
      .then((next) => {
        const seen = new Set(data.stores.map((row) => row.id));
        keep(key, { ...next, stores: [...data.stores, ...next.stores.filter((row: StoreCard) => !seen.has(row.id))] });
      })
      // تعذّرت الصفحةُ التالية: ما ظهر باقٍ، والتمريرُ يعيد المحاولة
      .catch(() => undefined)
      .finally(() => {
        paging.current = false;
      });
  }, [ask, at, data, keep, key]);

  return { data, loading: data === null && shown.error === null, error: shown.error, refreshing, refresh, more };
}

/** أطباقُ الرأس — وتعذّرُها لا يعطّل الشاشة */
export function useFeatured(at: Spot | null, tick: number): { dishes: Dish[]; currency: Featured['currency'] } {
  const [held, setHeld] = useState<Featured>({ currency: 'JOD', dishes: [] });
  const lat = at?.lat;
  const lng = at?.lng;
  useEffect(() => {
    if (lat === undefined || lng === undefined) return;
    let live = true;
    featured({ lat, lng }).then(
      (fresh) => {
        if (live) setHeld(fresh);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [lat, lng, tick]);
  return held;
}
