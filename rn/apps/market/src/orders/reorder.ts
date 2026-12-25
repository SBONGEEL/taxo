// **«اطلبه ثانيةً»** — من قائمة المتجر **اليوم**: ما نفد أو تغيّر لا يُضاف خلسة، ويُقال كم بقي منه.
import { useCallback } from 'react';

import { sayError } from '@taxo/delivery/api/client';
import { store as fetchStore } from '../api/endpoints';
import type { CartLine, MenuItem, Order } from '../api/types';
import { useFeedback } from '@taxo/delivery/kit/feedback';
import { useNav } from '../nav';
import { type Picked, useCart } from '../state/cart';
import { useSession } from '../state/place';

/** الصنفُ بخياراته نفسِها — أو لا شيء إن لم تعد تُطلب كما كانت */
function same(item: MenuItem | undefined, line: CartLine): Picked | null {
  if (!item?.is_available) return null;
  const ids: string[] = [];
  for (const wanted of line.options) {
    const found = item.option_groups.find((group) => group.name === wanted.group)?.options.find((option) => option.name === wanted.option);
    if (!found?.is_available) return null;
    ids.push(found.id);
  }
  const fits = item.option_groups.every((group) => {
    const count = group.options.filter((option) => ids.includes(option.id)).length;
    return count >= group.min_select && count <= group.max_select;
  });
  return fits ? { item, option_ids: ids, qty: line.qty } : null;
}

export function useReorder(): (order: Order) => Promise<void> {
  const nav = useNav();
  const cart = useCart();
  const { place } = useSession();
  const { say } = useFeedback();
  return useCallback(
    async (order: Order) => {
      if (place === null) return;
      try {
        const page = await fetchStore(order.merchant_id, null, { lat: place.lat, lng: place.lng });
        const menu = new Map(page.menu.flatMap((category) => category.items.map((item) => [item.id, item] as const)));
        const picked = order.items.map((line) => same(line.item_id ? menu.get(line.item_id) : undefined, line)).filter((row): row is Picked => row !== null);
        const [first, ...rest] = picked;
        if (first === undefined) {
          say('لم يعد أيٌّ من هذه الأصناف متاحاً اليوم');
          nav.open({ name: 'store', store: page });
          return;
        }
        const store = { id: page.id, branch_id: page.branch_id, name: page.name, category: page.category, cover_url: page.cover_url };
        cart.add({ store, ...first, rest }, () => {
          if (picked.length < order.items.length) say('بعض الأصناف لم تعد متاحة، فراجع سلتك');
          nav.reset('home', { name: 'cart' });
        });
      } catch (error) {
        say(sayError(error));
      }
    },
    [cart, nav, place, say],
  );
}
