// **حالُ البحث من الخادم** — «نبلّغ كباتن قريبين» وما بقي منه (أمرُ المالك ٢٩/١٢ ليلاً، ثانياً/٧)، **وكابتنٌ بعيدٌ قَبِل وينتظر موافقتَه** (أمرُه ٣١/١٢،
// البند ٤). تُسأل كلَّ ثلاث ثوانٍ ما دام البحث: السؤالُ له مهلةٌ، وما تأخّر ظهورُه يأكل منها. وخادمٌ لا يعرف البابَ يُترك من أوّل جواب.

import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiError, api } from '@/api/client';
import type { Ride } from '@/api/types';

export interface FarCaptainAsk {
  km: number;
  minutes: number;
  /** اللحظةُ التي ينتهي عندها السؤال — والبحثُ يمضي بعدها وحدَه */
  until: number;
  total: number;
  driver: { name: string; rating: string | null; vehicle: string | null; color: string | null };
}

interface SearchState {
  nearby_alerted: boolean;
  seconds_left: number | null;
  captains_were_busy?: boolean | null;
  /** بطاقةُ الطلب أمام كابتنٍ هذه اللحظة (SPEC §١٩٣) — وخادمٌ أقدمُ لا يقولها */
  with_captain?: boolean;
  far_captain?: { km: number; minutes: number; seconds_left: number; total_seconds: number; driver: FarCaptainAsk['driver'] } | null;
}

/** انتهى البحثُ بلا كابتن — أعُرض على كباتن فلم يلحقوه؟ يُسأل مرّةً، وبلا جوابٍ يبقى المعنى العامّ */
export function useWereBusy(rideId: string, unserved: boolean): boolean {
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setBusy(false);
    if (!unserved) return undefined;
    let live = true;
    api
      .get<SearchState>(`/rides/${rideId}/search-state`)
      .then((state) => live && setBusy(state.captains_were_busy === true))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [rideId, unserved]);
  return busy;
}

export const answerFarCaptain = (rideId: string, accept: boolean) => api.post<Ride>(`/rides/${rideId}/far-captain`, { accept });

export function useSearchState(rideId: string, searching: boolean): { toldUntil: number | null; far: FarCaptainAsk | null; withCaptain: boolean; settleFar: () => void } {
  const [toldUntil, setToldUntil] = useState<number | null>(null);
  const [far, setFar] = useState<FarCaptainAsk | null>(null);
  const [withCaptain, setWithCaptain] = useState(false);
  // **أجاب ⇐ لا تعود الورقةُ بجوابٍ قرأناه قبل جوابه** — تُنتظر حتى يقول الخادمُ «لا سؤال»
  const answered = useRef(false);
  const settleFar = useCallback(() => {
    answered.current = true;
    setFar(null);
  }, []);
  useEffect(() => {
    setToldUntil(null);
    setFar(null);
    setWithCaptain(false);
    answered.current = false;
    if (!searching) return undefined;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const read = async () => {
      try {
        const state = await api.get<SearchState>(`/rides/${rideId}/search-state`);
        if (!live) return;
        if (state.nearby_alerted && state.seconds_left !== null) setToldUntil(Date.now() + state.seconds_left * 1000);
        setWithCaptain(state.with_captain === true);
        const ask = state.far_captain ?? null;
        if (ask === null) {
          answered.current = false;
          setFar(null);
        } else if (!answered.current) {
          setFar({ km: ask.km, minutes: ask.minutes, driver: ask.driver, total: ask.total_seconds, until: Date.now() + ask.seconds_left * 1000 });
        }
      } catch (caught) {
        if (caught instanceof ApiError && caught.status === 404) return;
      }
      if (live) timer = setTimeout(() => void read(), 3000);
    };
    timer = setTimeout(() => void read(), 2000);
    return () => {
      live = false;
      if (timer !== null) clearTimeout(timer);
    };
  }, [rideId, searching]);
  return { toldUntil, far, withCaptain, settleFar };
}
