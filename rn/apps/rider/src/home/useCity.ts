// **اسمُ المدينة من موضعه** — عبر الخادم (`/catalog/cities/locate`)، للرئيسيّة ولشاشات الرحلة معاً.
// السؤالُ مرّةً لكلِّ خليّةٍ من ثلاث منازل (≈110 م) ولغة: حركةٌ داخلها، والانتقالُ بين الرئيسيّة والرحلة، لا يعيدانه.

import { useEffect, useState } from 'react';

import { locateCity } from '@/api/endpoints';
import type { Coordinates, CountryCode } from '@/api/types';

const known = new Map<string, string>();

export function useCity(countryCode: CountryCode | undefined, point: Coordinates | null, french: boolean): string | null {
  const cell = countryCode !== undefined && point !== null ? `${countryCode}:${point.lat.toFixed(3)},${point.lng.toFixed(3)}:${french ? 'fr' : 'ar'}` : null;
  const [city, setCity] = useState<string | null>(cell !== null ? (known.get(cell) ?? null) : null);
  const lat = point?.lat;
  const lng = point?.lng;
  useEffect(() => {
    if (cell === null || countryCode === undefined || lat === undefined || lng === undefined) return undefined;
    const kept = known.get(cell);
    if (kept !== undefined) {
      setCity(kept);
      return undefined;
    }
    let cancelled = false;
    locateCity(countryCode, lat, lng)
      .then((found) => {
        if (cancelled || !found) return;
        const name = french ? (found.name_en ?? found.name_ar) : found.name_ar;
        known.set(cell, name);
        setCity(name);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // الحكمُ بالخليّة لا بالإحداثيّتين: حركةٌ داخلها لا تعيد السؤال
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cell]);
  return city;
}
