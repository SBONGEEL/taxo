// صفحاتُ تطبيق الزبون وتبويباتُه — والحركةُ وزرُّ الرجوع في المشترك.
import { useCallback } from 'react';
import { createNav } from '@taxo/delivery/nav';

import type { Address, MenuItem, Order, StoreCard } from './api/types';
import type { HeldStore } from './state/cart';

export type Tab = 'orders' | 'wallet' | 'home' | 'offers' | 'account';

export type Page =
  | { name: 'store'; store: Pick<StoreCard, 'id'> & Partial<StoreCard> }
  | { name: 'item'; store: HeldStore; item: MenuItem }
  | { name: 'cart' }
  | { name: 'pay' }
  | { name: 'order'; id: string; fresh?: boolean }
  | { name: 'report'; order: Order }
  | { name: 'notes' }
  | { name: 'topup' }
  | { name: 'addresses'; choose?: boolean }
  | { name: 'address'; first?: boolean; done?: (place: Address) => void };

export const { Navigator, useNav } = createNav<Tab, Page>('home');

/** **إلى أين يأخذ الإشعار** — طلبٌ بعينه، أو متجرٌ فتح، وما لا يُعرف يبقى حيث هو */
export function useNoticeRoute(): (data: Record<string, unknown> | null) => void {
  const { open } = useNav();
  return useCallback(
    (data) => {
      if (typeof data?.order_id === 'string') open({ name: 'order', id: data.order_id });
      else if (data?.type === 'delivery_store_open' && typeof data.merchant_id === 'string') open({ name: 'store', store: { id: data.merchant_id } });
    },
    [open],
  );
}
