// **نشمي في تطبيق الراكب — متى يظهر** (الأمرُ الخامس ٢٥/١٢، البندان ٦ و١٠).
//
// **مفتاحٌ للدولة ومفتاحٌ لكلِّ فكرة**، كلُّها من `GET /config` (لوحةُ الإدارة): `nashmi_enabled` يُشعل الشخصيّةَ في الدولة، ثمّ
// `nashmi_arrival_enabled` · `nashmi_stickers_enabled` · `nashmi_mark_enabled` · `nashmi_cards_enabled` كلٌّ لفكرته. **وغيابُ المفتاح
// إطفاء** — فدولةٌ لم تُشعله شاشاتُها كاملةٌ من دونه.
//
// **لحظةُ الوصول مرّةً لكلِّ رحلة**: معرّفُ الرحلة يُحفظ على الجهاز لحظةَ تبدأ اللحظة، فلا تعود إن أُعيد فتحُ الشاشة. ولا تُعرض
// لرحلةٍ قديمةٍ تُفتح من السجلّ (مضى على اكتمالها أكثرُ من عشر دقائق).

import { useEffect, useState } from 'react';

import type { CountryConfig } from '@/api/types';

export interface NashmiFlags {
  arrival: boolean;
  stickers: boolean;
  mark: boolean;
  cards: boolean;
}

export function useNashmi(country: Pick<CountryConfig, 'features'> | null | undefined): NashmiFlags {
  const has = (key: string) => country?.features[key] === true;
  const on = has('nashmi_enabled');
  return { arrival: on && has('nashmi_arrival_enabled'), stickers: on && has('nashmi_stickers_enabled'), mark: on && has('nashmi_mark_enabled'), cards: on && has('nashmi_cards_enabled') };
}

const KEY = 'taxo.nashmi.farewell';
const KEEP = 30;
const FRESH_MS = 10 * 60_000;

function seen(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

/** أتُعرض لحظةُ الوصول الآن؟ — صحيحٌ مرّةً واحدةً لكلِّ رحلةٍ اكتملت للتوّ، ثمّ لا يعود صحيحاً لها أبداً. */
export function useFarewellOnce(enabled: boolean, rideId: string, completedAt: string | null | undefined): boolean {
  const [play, setPlay] = useState(false);
  useEffect(() => {
    if (!enabled || !completedAt) return;
    const age = Date.now() - new Date(completedAt).getTime();
    // ساعةُ الهاتف قد تسبق ساعةَ الخادم أو تتأخّر قليلاً — فيُقبل فرقٌ سالبٌ صغير
    if (!(age > -FRESH_MS / 2 && age < FRESH_MS)) return;
    const list = seen();
    if (list.includes(rideId)) return;
    try {
      localStorage.setItem(KEY, JSON.stringify([...list, rideId].slice(-KEEP)));
    } catch {
      return;
    }
    setPlay(true);
  }, [enabled, rideId, completedAt]);
  return play;
}
