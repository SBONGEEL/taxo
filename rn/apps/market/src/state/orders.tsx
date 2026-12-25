// **الطلباتُ الجارية** — تُسأل ما دام التطبيقُ أمام صاحبه، وتقف حين يغيب. والحالُ من الخادم وحدَه: لا خطوةَ تُخمَّن هنا.
import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { ApiError } from '@taxo/delivery/api/client';
import { order as fetchOrder, orders as fetchOrders } from '../api/endpoints';
import type { Order, OrderStatus } from '../api/types';
import { onOrderChanged } from '@taxo/delivery/state/signals';
import { useSession } from './place';

const FINAL: ReadonlySet<OrderStatus> = new Set(['delivered', 'cancelled', 'rejected', 'expired']);
export const isFinal = (order: Pick<Order, 'status'>) => FINAL.has(order.status);

/** يُنادى الآن ثمّ كلَّ `every` والتطبيقُ ظاهر — ولا يبدأ نداءٌ والذي قبله لم يعد */
export function usePolling(run: () => Promise<unknown>, every: number | null): void {
  const held = useRef(run);
  held.current = run;
  useEffect(() => {
    if (every === null) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let running = false;
    const go = async () => {
      if (stopped || running) return;
      clearTimeout(timer);
      running = true;
      await held.current().catch(() => undefined);
      running = false;
      if (!stopped && AppState.currentState === 'active') timer = setTimeout(go, every);
    };
    void go();
    const seen = AppState.addEventListener('change', (state) => {
      if (state === 'active') void go();
      else clearTimeout(timer);
    });
    return () => {
      stopped = true;
      clearTimeout(timer);
      seen.remove();
    };
  }, [every]);
}

const changes = new Set<(order: Order) => void>();

interface Orders {
  active: Order[] | null;
  error: unknown;
  refresh: () => Promise<void>;
  /** طلبٌ عُرف حالُه الجديد في شاشته — فيتبعه العدّاد */
  learn: (order: Order) => void;
  /** طلبٌ غيّرته صفحةٌ أخرى (بلاغ) — فتتجدّد شاشتُه التي تحتها */
  changed: (order: Order) => void;
}

const Context = createContext<Orders | null>(null);

export function OrdersProvider({ children }: { children: ReactNode }) {
  const { phase } = useSession();
  const [active, setActive] = useState<Order[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const refresh = useCallback(async () => {
    try {
      setActive(await fetchOrders('active'));
      setError(null);
    } catch (failed) {
      setError(failed);
    }
  }, []);
  const learn = useCallback((order: Order) => {
    setActive((was) => {
      const rest = (was ?? []).filter((row) => row.id !== order.id);
      return isFinal(order) ? rest : [...rest, order].sort((a, b) => a.placed_at.localeCompare(b.placed_at));
    });
  }, []);
  useEffect(() => {
    if (phase !== 'in') setActive(null);
  }, [phase]);
  usePolling(refresh, phase === 'in' ? 20_000 : null);
  const changed = useCallback((order: Order) => changes.forEach((tell) => tell(order)), []);
  const value = useMemo(() => ({ active, error, refresh, learn, changed }), [active, changed, error, learn, refresh]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useOrders(): Orders {
  const held = useContext(Context);
  if (held === null) throw new Error('useOrders خارج OrdersProvider');
  return held;
}

/** طلبٌ واحدٌ يُتابع حتى ينتهي */
export function useOrder(id: string): { order: Order | null; error: unknown; set: (order: Order) => void; reload: () => Promise<void> } {
  const { active, learn } = useOrders();
  const [order, setOrder] = useState<Order | null>(() => active?.find((row) => row.id === id) ?? null);
  const [error, setError] = useState<unknown>(null);
  const set = useCallback(
    (fresh: Order) => {
      setOrder(fresh);
      setError(null);
      learn(fresh);
    },
    [learn],
  );
  const reload = useCallback(async () => {
    try {
      set(await fetchOrder(id));
    } catch (failed) {
      setError(failed);
    }
  }, [id, set]);
  useEffect(() => {
    const tell = (fresh: Order) => {
      if (fresh.id === id) set(fresh);
    };
    changes.add(tell);
    // القناةُ الحيّة تقول «تغيّر» — ويُقرأ الحالُ من بابه، ولو كان الطلبُ قد انتهى (قرارُ البلاغ يصل بعد النهاية)
    const stop = onOrderChanged((changedId) => {
      if (changedId === id) void reload();
    });
    return () => {
      changes.delete(tell);
      stop();
    };
  }, [id, reload, set]);
  const lost = error instanceof ApiError && error.status === 404;
  usePolling(reload, (order !== null && isFinal(order)) || lost ? null : order?.status === 'placed' ? 4_000 : 7_000);
  // ما انتهى وفُتح من القائمة يُقرأ مرّةً واحدة
  return { order, error, set, reload };
}

/** ثوانٍ باقيةٌ إلى موعد */
export function useLeft(until: string | null): number {
  const count = useCallback(() => (until === null ? 0 : Math.max(0, Math.ceil((new Date(until).getTime() - Date.now()) / 1000))), [until]);
  const [left, setLeft] = useState(count);
  useEffect(() => {
    setLeft(count());
    const every = setInterval(() => setLeft(count()), 1000);
    return () => clearInterval(every);
  }, [count]);
  return left;
}
