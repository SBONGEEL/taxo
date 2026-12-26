// صفحاتُ تطبيق المتجر وتبويباتُه — والحركةُ وزرُّ الرجوع في المشترك.
import { useCallback } from 'react';
import { createNav } from '@taxo/delivery/nav';

import type { MenuItem } from './api/types';

export type Tab = 'menu' | 'past' | 'orders' | 'money' | 'store';

export type Page =
  | { name: 'order'; id: string }
  | { name: 'refuse'; id: string }
  | { name: 'pause' }
  | { name: 'notes' }
  | { name: 'item'; item: MenuItem | null; category?: string }
  | { name: 'options'; item: MenuItem }
  | { name: 'sections' }
  | { name: 'statement'; id: string }
  | { name: 'report' }
  | { name: 'profile' }
  | { name: 'limits' }
  | { name: 'hours' }
  | { name: 'device' }
  | { name: 'papers' };

export const { Navigator, useNav } = createNav<Tab, Page>('orders');

/** إشعارُ طلبٍ يفتح طلبَه، وإشعارُ تسويةٍ يفتح المال */
export function useNoticeRoute(): (data: Record<string, unknown> | null) => void {
  const { open } = useNav();
  return useCallback(
    (data) => {
      if (typeof data?.order_id === 'string') open({ name: 'order', id: data.order_id });
    },
    [open],
  );
}
