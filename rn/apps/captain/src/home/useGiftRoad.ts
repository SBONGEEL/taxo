// **طريقُ الهدية في الرئيسيّة** — رصيدُه ومتجرُ بلده من الخادم حين تظهر الرئيسيّة، والهديّةُ المختارةُ من هاتفه (`core/gift-goal`).
// **ولا يُرسم شيءٌ** حيث النقاطُ مطفأةٌ أو لا هديّةَ متاحةٌ في المتجر: لا وعدَ بما لا يُستبدل.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { type GiftRoadState, giftRoadOf, takeGiftGain, useGiftGoal } from '@taxo/core';

import { getGiftStanding, getGiftStore } from '@/api/endpoints';
import type { GiftItem, GiftStanding, GiftStore } from '@/api/types';
import { readBoot, writeBoot } from '@/lib/boot-cache';
import { digits } from '@/lib/utils';

export interface GiftView {
  road: GiftRoadState<GiftItem>;
  /** رصيدُه المتاح — لعدّاد الرأس */
  points: number;
  /** «+45» منذ آخر مرّة — وغيابُه لا جديد */
  gained: number;
  reload: () => void;
}

export const giftNumber = (value: number) => digits(value.toLocaleString('en-US'));

export function useGiftRoad(userId: string | undefined, active: boolean): GiftView | null {
  // آخرُ ما عرفه الهاتفُ لصاحبه — السطرُ يُرسم مع الرئيسيّة لا بعدها بثانيتين فيُنزل ما تحته (هواوي ٢٩/١٢)
  const [known] = useState(() => readBoot<{ user: string; standing: GiftStanding; store: GiftStore }>('gifts'));
  const own = known !== null && known.user === userId ? known : null;
  const [standing, setStanding] = useState<GiftStanding | null>(own?.standing ?? null);
  const [store, setStore] = useState<GiftStore | null>(own?.store ?? null);
  const [gained, setGained] = useState(0);
  const goal = useGiftGoal(userId);

  const load = useCallback(() => {
    if (!userId) return () => undefined;
    let alive = true;
    // **والخطأُ صمت**: الشريطُ زينةٌ مفيدةٌ لا بابٌ ينتظره أحد
    Promise.all([getGiftStanding('captain'), getGiftStore('captain')])
      .then(([mine, shop]) => {
        if (!alive) return;
        setStanding(mine);
        setStore(shop);
        writeBoot('gifts', { user: userId, standing: mine, store: shop });
        if (mine.enabled) setGained(takeGiftGain(userId, mine.available + mine.pending));
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [userId]);
  useEffect(() => (active ? load() : undefined), [active, load]);

  return useMemo(() => {
    if (!standing?.enabled || !store?.enabled) return null;
    const road = giftRoadOf(store.categories.flatMap((category) => category.products), store.available, goal);
    return road === null ? null : { road, points: store.available, gained, reload: () => void load() };
  }, [gained, goal, load, standing, store]);
}
