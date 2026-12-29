// **«نبلّغ كباتن قريبين»** (أمرُ المالك ٢٩/١٢ ليلاً، ثانياً/٧) — تُقال بعد أن أبلغهم الخادمُ فعلاً، ومعها ما بقي من البحث الذي امتدّ لهم.
// تُسأل كلَّ ثماني ثوانٍ ما دام البحث؛ وخادمٌ لا يعرف البابَ يُترك من أوّل جواب.

import { useEffect, useState } from 'react';

import { ApiError, api } from '@/api/client';

interface SearchState {
  nearby_alerted: boolean;
  seconds_left: number | null;
}

/** اللحظةُ التي ينتهي عندها البحثُ الممتدّ — و`null` ما لم يُبلَّغ أحد */
export function useNearbyTold(rideId: string, searching: boolean): number | null {
  const [endsAt, setEndsAt] = useState<number | null>(null);
  useEffect(() => {
    setEndsAt(null);
    if (!searching) return undefined;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const read = async () => {
      try {
        const answer = await api.get<SearchState>(`/rides/${rideId}/search-state`);
        if (live && answer.nearby_alerted && answer.seconds_left !== null) setEndsAt(Date.now() + answer.seconds_left * 1000);
      } catch (caught) {
        if (caught instanceof ApiError && caught.status === 404) return;
      }
      if (live) timer = setTimeout(() => void read(), 8000);
    };
    timer = setTimeout(() => void read(), 4000);
    return () => {
      live = false;
      if (timer !== null) clearTimeout(timer);
    };
  }, [rideId, searching]);
  return endsAt;
}
