// **الطلباتُ الجارية** — تُسأل ما دام التطبيقُ ظاهراً، والقناةُ الحيّةُ تسبقها. والجديدُ يرنّ حتى يُفتح أو يُجاب.
import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { ApiError } from '@taxo/delivery/api/client';
import { usePolling } from '@taxo/delivery/state/polling';
import { onOrderChanged } from '@taxo/delivery/state/signals';

import { orders as fetchOrders, oneOrder } from '../api/endpoints';
import type { StoreOrder } from '../api/types';
import { inStore, isOver } from '../orders/stage';
import { useRing } from './ring';
import { useStores } from './store';

interface Orders {
  /** كلُّ ما لم ينته، ومنه ما خرج مع الكابتن. `null` = لم يُقرأ بعد */
  live: StoreOrder[] | null;
  /** ما في يد المتجر — والجديدُ أوّلاً */
  here: StoreOrder[];
  error: unknown;
  refresh: () => Promise<void>;
  learn: (order: StoreOrder) => void;
  /** فُتح الطلبُ الجديد ⇒ يسكت رنينُه */
  see: (id: string) => void;
}

const Context = createContext<Orders | null>(null);

export function OrdersProvider({ children }: { children: ReactNode }) {
  const { store } = useStores();
  const id = store !== null && store.status !== 'pending_review' ? store.id : null;
  const [held, setHeld] = useState<{ store: string; rows: StoreOrder[] } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set());
  const live = held !== null && held.store === id ? held.rows : null;

  const refresh = useCallback(async () => {
    if (id === null) return;
    try {
      const rows = await fetchOrders(id, 'active');
      setHeld({ store: id, rows });
      setError(null);
    } catch (failed) {
      setError(failed);
    }
  }, [id]);
  const learn = useCallback(
    (order: StoreOrder) =>
      setHeld((was) => {
        if (was === null) return was;
        const rest = was.rows.filter((row) => row.id !== order.id);
        return { ...was, rows: isOver(order) ? rest : [...rest, order].sort((a, b) => a.placed_at.localeCompare(b.placed_at)) };
      }),
    [],
  );
  const see = useCallback((order: string) => setSeen((was) => (was.has(order) ? was : new Set(was).add(order))), []);
  usePolling(refresh, id === null ? null : 15_000);
  // بُدّل المتجر: طلباتُه الآن لا في الدورة التالية
  useEffect(() => void refresh(), [refresh]);

  const here = useMemo(() => (live ?? []).filter(inStore).sort((a, b) => Number(b.status === 'placed') - Number(a.status === 'placed')), [live]);
  useRing(here.some((order) => order.status === 'placed' && !seen.has(order.id)));
  const value = useMemo(() => ({ live, here, error, refresh, learn, see }), [error, here, learn, live, refresh, see]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useOrders(): Orders {
  const held = useContext(Context);
  if (held === null) throw new Error('useOrders خارج OrdersProvider');
  return held;
}

/** طلبٌ واحد — من الجارية إن كان فيها، وإلا من بابه (إشعارُ بلاغٍ على طلبٍ انتهى) */
export function useOrder(id: string): { order: StoreOrder | null; error: unknown; set: (order: StoreOrder) => void; reload: () => Promise<void> } {
  const { live, learn } = useOrders();
  const { store } = useStores();
  const [own, setOwn] = useState<StoreOrder | null>(null);
  const [error, setError] = useState<unknown>(null);
  const order = live?.find((row) => row.id === id) ?? own;
  const set = useCallback(
    (fresh: StoreOrder) => {
      setOwn(fresh);
      setError(null);
      learn(fresh);
    },
    [learn],
  );
  const reload = useCallback(async () => {
    if (store === null) return;
    try {
      set(await oneOrder(store.id, id));
    } catch (failed) {
      setError(failed);
    }
  }, [id, set, store]);
  // خرج من الجارية وأنا فيه: يُقرأ كيف انتهى
  const missing = live !== null && !live.some((row) => row.id === id);
  useEffect(() => {
    if (missing) void reload();
    // `reload` يتبدّل مع كلِّ قراءةٍ للمتجر — والسؤالُ هنا عن خروج الطلب وحدَه
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, missing]);
  useEffect(
    () =>
      onOrderChanged((changed) => {
        if (changed === id) void reload();
      }),
    [id, reload],
  );
  return { order, error: error instanceof ApiError || order === null ? error : null, set, reload };
}
