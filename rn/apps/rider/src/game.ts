// **لعبةُ القيادة عند الراكب** (أمرُ المالك ٢٨/١٢ السابعَ عشر، ثانياً ٥): «عند الراكب يظهر قبول الكابتن ووصوله والمكالمة فوقها فوراً».
//
// تُفتح من سيّارة الرأس ومن شاشة البحث. القبولُ والوصولُ بطاقةٌ فوقها توقفها، والمكالمةُ والبلاغاتُ فوقها بطبقاتها؛ وتُغلق حين تنتهي الرحلةُ أو
// يُلغى الطلبُ أو لا يوجد كابتن — فما بعدها شاشةٌ تطلب منه شيئاً.

import { useCallback, useEffect, useState } from 'react';

import type { Ride } from '@/api/types';

import { pick } from './owner-texts';

const LIVE: readonly Ride['status'][] = ['requested', 'searching', 'accepted', 'arrived', 'in_progress', 'at_stop'];

export function useDriveGame(on: boolean, ride: Ride | null, busy: boolean) {
  const [open, setOpen] = useState(false);
  const allowed = on && !busy && (ride === null || LIVE.includes(ride.status));
  useEffect(() => {
    if (!allowed) setOpen(false);
  }, [allowed]);
  const start = useCallback(() => setOpen(true), []);
  const close = useCallback(() => setOpen(false), []);
  const interrupt =
    ride?.status === 'accepted'
      ? { key: `${ride.id}:accepted`, title: pick('الكابتن قبل طلبك، وهو في الطريق إليك', 'Un chauffeur a accepté, il arrive') }
      : ride?.status === 'arrived'
        ? { key: `${ride.id}:arrived`, title: pick('وصل الكابتن. هو ينتظرك الآن', 'Votre chauffeur est arrivé, il vous attend') }
        : null;
  return { playing: open && allowed, start, close, interrupt };
}
