// **«طلب قريب» لغير المتّصل** — أبوابُه في الخادم (`routers/nearby_alerts.py`). هنا لا في `api/endpoints.ts`: المنقولُ نسخةٌ من التطبيق السابق،
// وهذه ميزةٌ لا وجودَ لها فيه.

import { api } from '@/api/client';
import type { Ride } from '@/api/types';

/** حالُ الطلب الآن: `open` يُعرض، وما عداه جملةٌ وزرّان */
export type NearbyState = 'open' | 'accepted' | 'mine' | 'taken' | 'cancelled' | 'far' | 'ended';

export interface NearbyAnswer {
  state: NearbyState;
  ride: Ride | null;
  distance_to_pickup_km: number | null;
  seconds_left: number | null;
}

export interface NearbyPref {
  available: boolean;
  enabled: boolean;
}

interface Here {
  lat: number;
  lng: number;
}

const base = '/drivers/me/nearby-alerts';
export const openNearby = (id: string, here: Here | null) => api.post<NearbyAnswer>(`${base}/${id}/open`, here ?? {});
export const acceptNearby = (id: string, here: Here) => api.post<NearbyAnswer>(`${base}/${id}/accept`, here);
export const dismissNearby = (id: string) => api.post<void>(`${base}/${id}/dismiss`, {});
export const getNearbyPref = () => api.get<NearbyPref>(base);
export const setNearbyPref = (enabled: boolean) => api.put<NearbyPref>(base, { enabled });
