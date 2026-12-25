import { type RefObject, useCallback } from 'react';
import type { ViewInstance } from 'react-native';

import type { MenuItem } from '../api/types';
import { useFeedback } from '@taxo/delivery/kit/feedback';
import { artOf } from '@taxo/delivery/kit/icons';
import { useNav } from '../nav';
import { type HeldStore, needsChoice, useCart } from '../state/cart';

interface Ask {
  store: HeldStore;
  item: MenuItem;
  from: RefObject<ViewInstance | null>;
}

/**
 * **بابٌ واحدٌ للإضافة بضغطة** — من الرأس ومن صفحة المتجر:
 * صنفٌ له خياراتٌ إلزاميّة يفتح خياراتِه ولا يُضاف ناقصاً، وصنفٌ من متجرٍ آخر يُسأل عنه أوّلاً. `true` = أُضيف الآن.
 */
export function useAdd(): (ask: Ask) => boolean {
  const { open } = useNav();
  const { add } = useCart();
  const { fly } = useFeedback();
  return useCallback(
    ({ store, item, from }) => {
      const held: HeldStore = { id: store.id, branch_id: store.branch_id, name: store.name, category: store.category, cover_url: store.cover_url };
      if (needsChoice(item)) {
        open({ name: 'item', store: held, item });
        return false;
      }
      return add({ store: held, item, option_ids: [], qty: 1 }, () => fly(from, item.image_url, artOf(store.category)));
    },
    [add, fly, open],
  );
}
