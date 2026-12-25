// **السلّة** — ما اختاره الزبونُ من متجرٍ واحد. **الأسعارُ من الخادم وحدَه** (`POST /market/cart`): هنا الأصنافُ والأعداد.
//
// ثلاثُ قواعدَ للمالك (٢٥/١٢):
//  ١. صنفٌ من متجرٍ آخر **لا يمسح السلّة**: يُسأل أوّلاً (`asking`).
//  ٢. صنفٌ له خياراتٌ إلزاميّة لا يُضاف ناقصاً (`needsChoice`).
//  ٣. طلبٌ أُرسل ولم يُعرف مصيرُه **يُعاد بالمفتاح نفسِه** — فلا يصير طلبَين (`attempt`).
import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { ApiError, NetworkError } from '@taxo/delivery/api/client';
import { placeOrder } from '../api/endpoints';
import type { MenuItem, Order, PlaceOrder, PricedCart, StoreCard } from '../api/types';
import { freshKey } from '@taxo/delivery/kit/format';
import { usePrice } from './price';
import { onLeave } from '@taxo/delivery/state/session';

import { useSession } from './place';

const KEY = 'market.cart';
const ATTEMPT = 'market.attempt';
const NOTE = 'market.note';
const MOST = 50;
/** ردودٌ تأتي قبل أن ينظر الخادمُ في المفتاح (`services/delivery_orders.place` ينظر فيه أوّلاً، قبل كلِّ شرط) */
const BEFORE_KEY = new Set([401, 408, 429]);

export interface HeldLine {
  /** الصنفُ بخياراته — الصنفُ نفسُه بخيارَين سطران */
  key: string;
  item: Pick<MenuItem, 'id' | 'name' | 'image_url'>;
  option_ids: string[];
  option_names: string[];
  qty: number;
}

export type HeldStore = Pick<StoreCard, 'id' | 'branch_id' | 'name' | 'category' | 'cover_url'>;

interface Held {
  store: HeldStore;
  lines: HeldLine[];
}

/** ما يُعرض من صنفٍ يُضاف — والاسمُ والصورةُ للعرض إلى أن يردّ الخادم */
export interface Picked {
  item: MenuItem;
  option_ids: string[];
  qty: number;
}
export interface Pick1 extends Picked {
  store: HeldStore;
  /** ما يُضاف معه دفعةً واحدة — «اطلبه ثانيةً» */
  rest?: Picked[];
}

type Outcome = { kind: 'placed'; order: Order } | { kind: 'refused'; error: ApiError } | { kind: 'unknown' };

interface CartState {
  store: HeldStore | null;
  lines: HeldLine[];
  count: number;
  /** سعرُ هذه السلّة بعينها — وفارغٌ ما دام يُحسب */
  priced: PricedCart | null;
  priceError: unknown;
  reprice: () => void;
  /** كم من هذا الصنف في السلّة، بكلِّ خياراته */
  qtyOf: (itemId: string) => number;
  /** `false` = السلّةُ من متجرٍ آخر فسُئل الزبون */
  add: (pick: Pick1, done?: () => void) => boolean;
  setQty: (key: string, qty: number) => void;
  clear: () => void;
  /** ملاحظةُ الزبون على الطلب — تُحفظ مع السلّة وتُمحى معها */
  note: string;
  setNote: (note: string) => void;
  asking: Pick1 | null;
  answer: (fresh: boolean) => void;
  /** طلبٌ أُرسل ولم يُعرف مصيرُه */
  attempt: PlaceOrder | null;
  send: (order: Omit<PlaceOrder, 'idempotency_key'>) => Promise<Outcome>;
  resend: () => Promise<Outcome>;
}

const Context = createContext<CartState | null>(null);

export function needsChoice(item: Pick<MenuItem, 'option_groups'>): boolean {
  return item.option_groups.some((group) => group.min_select > 0);
}

function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  if (value === null) localStorage.removeItem(key);
  else localStorage.setItem(key, JSON.stringify(value));
}

function lineOf(pick: Picked): HeldLine {
  const wanted = [...pick.option_ids].sort();
  const names = pick.item.option_groups.flatMap((group) => group.options.filter((option) => wanted.includes(option.id)).map((option) => option.name));
  return {
    key: [pick.item.id, ...wanted].join('+'),
    item: { id: pick.item.id, name: pick.item.name, image_url: pick.item.image_url },
    option_ids: wanted,
    option_names: names,
    qty: pick.qty,
  };
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { place } = useSession();
  const [held, setHeld] = useState<Held | null>(() => read<Held>(KEY));
  const [attempt, setAttempt] = useState<PlaceOrder | null>(() => read<PlaceOrder>(ATTEMPT));
  const [asking, setAsking] = useState<(Pick1 & { done?: () => void }) | null>(null);

  const [note, setNote] = useState<string>(() => read<string>(NOTE) ?? '');

  useEffect(() => write(KEY, held), [held]);
  useEffect(() => write(NOTE, note || null), [note]);
  // سلّةٌ فرغت أو أُرسلت أو صارت من متجرٍ آخر: ملاحظتُها ليست لما بعدها
  const of = held?.store.id ?? null;
  const noteOf = useRef(of);
  useEffect(() => {
    if (noteOf.current !== of && noteOf.current !== null) setNote('');
    noteOf.current = of;
  }, [of]);
  const keep = useCallback((next: PlaceOrder | null) => {
    // **يُكتب قبل الإرسال**: من أُغلق تطبيقُه والطلبُ في الطريق يجده حين يعود
    write(ATTEMPT, next);
    setAttempt(next);
  }, []);
  useEffect(
    () =>
      onLeave(() => {
        setHeld(null);
        keep(null);
      }),
    [keep],
  );

  // ------------------------------------------------ السعرُ من الخادم

  const body = useMemo(
    () =>
      held && place
        ? {
            merchant_id: held.store.id,
            branch_id: held.store.branch_id,
            lat: place.lat,
            lng: place.lng,
            items: held.lines.map((line) => ({ item_id: line.item.id, qty: line.qty, option_ids: line.option_ids })),
          }
        : null,
    [held, place],
  );
  const price = usePrice(body);

  // ------------------------------------------------ الأصناف

  const put = useCallback((pick: Pick1, fresh: boolean) => {
    const coming = [pick, ...(pick.rest ?? [])].map(lineOf);
    setHeld((was) => ({
      store: pick.store,
      lines: coming.reduce<HeldLine[]>(
        (lines, line) =>
          lines.some((row) => row.key === line.key)
            ? lines.map((row) => (row.key === line.key ? { ...row, qty: Math.min(MOST, row.qty + line.qty) } : row))
            : [...lines, line],
        fresh || was === null || was.store.id !== pick.store.id ? [] : was.lines,
      ),
    }));
  }, []);

  const heldNow = useRef(held);
  heldNow.current = held;
  const add = useCallback(
    (pick: Pick1, done?: () => void) => {
      const now = heldNow.current;
      if (now !== null && now.lines.length > 0 && now.store.id !== pick.store.id) {
        setAsking({ ...pick, done });
        return false;
      }
      put(pick, false);
      done?.();
      return true;
    },
    [put],
  );
  const answer = useCallback(
    (fresh: boolean) => {
      if (fresh && asking) {
        put(asking, true);
        asking.done?.();
      }
      setAsking(null);
    },
    [asking, put],
  );
  const keepLines = useCallback((change: (lines: HeldLine[]) => HeldLine[]) => {
    setHeld((was) => {
      if (was === null) return null;
      const lines = change(was.lines);
      return lines.length > 0 ? { ...was, lines } : null;
    });
  }, []);
  const setQty = useCallback(
    (key: string, qty: number) =>
      keepLines((lines) => (qty <= 0 ? lines.filter((row) => row.key !== key) : lines.map((row) => (row.key === key ? { ...row, qty: Math.min(MOST, qty) } : row)))),
    [keepLines],
  );
  const clear = useCallback(() => setHeld(null), []);

  // ------------------------------------------------ الإرسال

  const dispatch = useCallback(
    async (order: PlaceOrder, again: boolean): Promise<Outcome> => {
      keep(order);
      try {
        const placed = await placeOrder(order);
        keep(null);
        setHeld(null);
        return { kind: 'placed', order: placed };
      } catch (error) {
        // الخادمُ رفض: لم يحدث شيء، والمفتاحُ يُترك. وما عداه **مجهول**: يبقى المفتاحُ للإعادة.
        // **وفي الإعادة**: ردٌّ يسبق النظرَ في المفتاح (جلسة، كثرةُ طلبات) لا يقول شيئاً عن الطلب الأوّل
        if (error instanceof ApiError && error.status < 500 && !(again && BEFORE_KEY.has(error.status))) {
          keep(null);
          return { kind: 'refused', error };
        }
        if (error instanceof ApiError || error instanceof NetworkError) return { kind: 'unknown' };
        throw error;
      }
    },
    [keep],
  );
  const send = useCallback((order: Omit<PlaceOrder, 'idempotency_key'>) => dispatch({ ...order, idempotency_key: freshKey() }, false), [dispatch]);
  const resend = useCallback(async (): Promise<Outcome> => (attempt ? dispatch(attempt, true) : { kind: 'unknown' }), [attempt, dispatch]);

  const value = useMemo<CartState>(() => {
    const lines = held?.lines ?? [];
    return {
      store: held?.store ?? null,
      lines,
      count: lines.reduce((sum, line) => sum + line.qty, 0),
      priced: price.cart,
      priceError: price.error,
      reprice: price.reprice,
      qtyOf: (id) => lines.reduce((sum, line) => (line.item.id === id ? sum + line.qty : sum), 0),
      add,
      setQty,
      clear,
      note,
      setNote,
      asking,
      answer,
      attempt,
      send,
      resend,
    };
  }, [add, answer, asking, attempt, clear, held, note, price.cart, price.error, price.reprice, resend, send, setQty]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useCart(): CartState {
  const held = useContext(Context);
  if (held === null) throw new Error('useCart خارج CartProvider');
  return held;
}
