import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import { priceCart } from '../api/endpoints';
import type { CartIn, PricedCart } from '../api/types';

export interface Priced {
  /** سعرُ هذه الأصناف بعينها — وفارغٌ ما دام يُحسب أو تعذّر */
  cart: PricedCart | null;
  error: unknown;
  reprice: () => void;
}

/** **كلُّ مبلغٍ من الخادم**: تُسأل الأسعارُ حين تهدأ الضغطات، ولا يُعرض ردٌّ لأصنافٍ تغيّرت بعده */
export function usePrice(body: CartIn | null): Priced {
  const [held, setHeld] = useState<{ of: string; cart: PricedCart | null; error: unknown } | null>(null);
  const [again, setAgain] = useState(0);
  const signature = useMemo(() => JSON.stringify(body), [body]);
  useEffect(() => {
    if (body === null) return;
    const stop = new AbortController();
    const wait = setTimeout(() => {
      priceCart(body, stop.signal).then(
        (cart) => {
          if (!stop.signal.aborted) setHeld({ of: signature, cart, error: null });
        },
        (error: unknown) => {
          if (!stop.signal.aborted) setHeld({ of: signature, cart: null, error });
        },
      );
    }, 220);
    return () => {
      clearTimeout(wait);
      stop.abort();
    };
    // `signature` هو `body` نصّاً: كائنٌ جديدٌ بالمحتوى نفسِه لا يسأل ثانيةً
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [again, signature]);
  const reprice = useCallback(() => setAgain((n) => n + 1), []);
  // عاد إلى التطبيق بعد غياب: قد نفد صنفٌ أو أُغلق المتجر. والسعرُ المعروضُ يبقى حتى يصل الجديد
  useEffect(() => {
    const back = AppState.addEventListener('change', (state) => {
      if (state === 'active') reprice();
    });
    return () => back.remove();
  }, [reprice]);
  const mine = held !== null && held.of === signature ? held : null;
  return { cart: mine?.cart ?? null, error: mine?.error ?? null, reprice };
}
