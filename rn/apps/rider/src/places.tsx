// **أماكنُ الراكب المحفوظة ووجهاتُه الأخيرة** — مصدرٌ واحدٌ تتشاركه الرئيسيّةُ ولوحُ البحث.
//
// **المنطقُ من `lib/places.tsx` في التطبيق الحاليّ بنداً بنداً** (الأصلُ مربوطٌ بـ`lib/session` فلا يُنسخ بايتاً حتى يُنقل):
// المحفوظةُ من `/me/places`، والأخيرةُ من آخر عشرين رحلة — **داخل سوق المستخدم وحدَه** (وجهةٌ في سوقٍ آخر لا تُطلب)، وما صار
// محفوظاً يخرج من «الأخيرة»، والنقطةُ نفسُها لا تتكرّر (طيٌّ بأربع منازل ≈ 11 متراً)، وأربعٌ على الأكثر.
// **ولا يسقط أحدُهما بسقوط الآخر**: فشلُ سجلّ الرحلات لا يُفرغ الأماكنَ من الشاشة.

import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { ApiError } from '@/api/client';
import { listMyRides, listPlaces } from '@/api/endpoints';
import type { Coordinates, SavedPlace } from '@/api/types';
import { readBoot, writeBoot } from '@/lib/boot-cache';
import { tr } from '@/lib/i18n';

import { useAppState } from './state';

export interface RecentDestination {
  key: string;
  address: string;
  point: Coordinates;
}

const RECENT_LIMIT = 4;

function pointKey(point: Coordinates): string {
  return `${point.lat.toFixed(4)},${point.lng.toFixed(4)}`;
}

interface PlacesState {
  places: SavedPlace[];
  recents: RecentDestination[];
  loading: boolean;
  /** تعذّرُ قراءة الأماكن — نصُّه للعرض؛ فلا تقول الصفحةُ «لا أماكن محفوظة» وهي لم تقرأ */
  error: string | null;
  refresh: () => Promise<void>;
}

const PlacesContext = createContext<PlacesState>({
  places: [],
  recents: [],
  loading: false,
  error: null,
  refresh: async () => undefined,
});

export function PlacesProvider({ children }: { children: ReactNode }) {
  const { user } = useAppState();
  const userId = user?.id;
  const userCountry = user?.country_code;
  // **آخرُ ما عرفه الهاتف يُرسم فوراً** ويحلّ محلَّه جوابُ الخادم — كانت ثلاثةُ هياكلَ رماديّةٍ في كلِّ فتح. ولصاحبه وحدَه
  const [saved] = useState(() => readBoot<{ user: string; places: SavedPlace[]; recents: RecentDestination[] }>('places'));
  const own = saved !== null && saved.user === userId ? saved : null;
  const [places, setPlaces] = useState<SavedPlace[]>(own?.places ?? []);
  const [recents, setRecents] = useState<RecentDestination[]>(own?.recents ?? []);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!userId) {
      setPlaces([]);
      setRecents([]);
      return;
    }
    setLoading(true);
    try {
      const [saved_, rides] = await Promise.allSettled([listPlaces(), listMyRides(20, 0)]);

      if (saved_.status === 'fulfilled') {
        setPlaces(saved_.value);
        setError(null);
      } else {
        setError(saved_.reason instanceof ApiError ? saved_.reason.message : tr('تعذّر تحميلُ أماكنك المحفوظة'));
      }

      if (rides.status === 'fulfilled') {
        const saved = new Set(
          (saved_.status === 'fulfilled' ? saved_.value : []).map((place) => pointKey({ lat: place.lat, lng: place.lng })),
        );
        const seen = new Set<string>();
        const found: RecentDestination[] = [];
        for (const { ride } of rides.value) {
          if (userCountry && ride.country_code !== userCountry) continue;
          const key = pointKey(ride.dropoff);
          if (seen.has(key) || saved.has(key)) continue;
          seen.add(key);
          found.push({ key, address: ride.dropoff_address ?? tr('نقطة على الخريطة'), point: ride.dropoff });
          if (found.length === RECENT_LIMIT) break;
        }
        setRecents(found);
        if (saved_.status === 'fulfilled') writeBoot('places', { user: userId, places: saved_.value, recents: found });
      }
    } finally {
      setLoading(false);
    }
  }, [userId, userCountry]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo<PlacesState>(() => ({ places, recents, loading, error, refresh }), [places, recents, loading, error, refresh]);
  return <PlacesContext.Provider value={value}>{children}</PlacesContext.Provider>;
}

export function usePlaces(): PlacesState {
  return useContext(PlacesContext);
}
