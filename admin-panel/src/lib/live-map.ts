/** **الخريطةُ الحيّة — الاستطلاعُ وتفضيلاتُ الحرارة** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً الثالث، `design/OWNER-2026-12-07-NIGHT-LIVE-MAP.md`).
 *
 * * **الاستطلاعُ محدود** (الأمرُ الثالث/٥): كلَّ `ms` والصفحةُ ظاهرة، **ويتوقّف حين تُخفى** (تبويبٌ آخر، أو التطبيقُ في الخلفية)
 *   ويُقرأ فوراً حين تعود — فهاتفٌ في الجيب لا يسأل الخادمَ كلَّ خمس ثوانٍ. والخادمُ يخبئ الجوابَ ثلاثَ ثوانٍ لكلِّ دولة.
 * * **«تشغيل/إيقاف الحرارة يُذكر لكلِّ مستخدم»** (الأمرُ الثالث/٢): المفتاحُ باسم صاحب الجلسة، **فمشرفان على جهازٍ واحدٍ لا يتقاسمانه**،
 *   ومعه الطبقةُ والمدّة. والتخزينُ محلّيٌّ على الجهاز — **وتعذّرُه افتراضٌ لا عطب** (مطفأة · الطلبات · آخرُ ساعة).
 */
import { useCallback, useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import { emptyFeed, feedAnswered, feedFor, isLate } from "@/lib/live-feed";
import { getLiveMap } from "@/api/endpoints";
import type { CountryCode, LiveActiveRide, LiveCounts, LiveHeatLayer, LiveHeatPeriod, LiveMap } from "@/api/types";

export interface HeatPrefs {
  on: boolean;
  layer: LiveHeatLayer;
  period: LiveHeatPeriod;
}

const DEFAULT_PREFS: HeatPrefs = { on: false, layer: "requests", period: "hour" };

function prefsKey(userId: string): string {
  return `taxo.admin.liveheat.${userId}`;
}

export function readHeatPrefs(userId: string | null | undefined): HeatPrefs {
  if (!userId) return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(prefsKey(userId));
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<HeatPrefs>;
    return {
      on: parsed.on === true,
      layer: parsed.layer === "presence" ? "presence" : "requests",
      period: parsed.period === "today" || parsed.period === "week" ? parsed.period : "hour",
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function writeHeatPrefs(userId: string | null | undefined, prefs: HeatPrefs): void {
  if (!userId) return;
  try {
    window.localStorage.setItem(prefsKey(userId), JSON.stringify(prefs));
  } catch {
    // تخزينٌ ممنوع (نافذةٌ خاصّة) — التفضيلُ يبقى للجلسة وحدَها
  }
}

/** تفضيلاتُ الحرارة لصاحب الجلسة — تُقرأ عند تغيّره وتُكتب مع كلِّ تبديل */
export function useHeatPrefs(userId: string | null | undefined): [HeatPrefs, (next: Partial<HeatPrefs>) => void] {
  const [prefs, setPrefs] = useState<HeatPrefs>(() => readHeatPrefs(userId));
  useEffect(() => setPrefs(readHeatPrefs(userId)), [userId]);
  const update = useCallback(
    (next: Partial<HeatPrefs>) =>
      setPrefs((current) => {
        const merged = { ...current, ...next };
        writeHeatPrefs(userId, merged);
        return merged;
      }),
    [userId],
  );
  return [prefs, update];
}

/** **الرحلاتُ المرسومة** — من الخادم إن نشرها، **وإلا الطلباتُ المنتظرةُ وحدَها** (خادمٌ أقدم): نقطةٌ بلا خطّ */
export function ridesOf(data: LiveMap | null): LiveActiveRide[] {
  if (!data) return [];
  if (data.active_rides) return data.active_rides;
  return data.pending_rides.map((ride) => ({
    ride_id: ride.ride_id,
    status: ride.status,
    pickup_lat: ride.lat,
    pickup_lng: ride.lng,
    dropoff_lat: null,
    dropoff_lng: null,
    driver_id: null,
    created_at: ride.created_at,
    is_test: ride.is_test,
  }));
}

/** **العدّادُ** من الخادم — وإلا يُعدّ من القوائم بالقاعدة نفسِها (التجربةُ لا تُعدّ) */
export function countsOf(data: LiveMap | null): LiveCounts | null {
  if (!data) return null;
  if (data.counts) return data.counts;
  const rides = ridesOf(data).filter((ride) => !ride.is_test);
  return {
    online_drivers: data.drivers.filter((row) => !row.is_test).length,
    active_rides: rides.filter((ride) => ride.status !== "requested" && ride.status !== "searching").length,
    waiting_requests: data.pending_rides.filter((ride) => !ride.is_test).length,
  };
}

/** **آخرُ ما عُرف لكلِّ دولة** — يبقى بين الصفحات: الرئيسيّةُ والخريطةُ تقرآن الشيءَ نفسَه، والعائدُ إلى الصفحة يرى الكباتنَ حالاً */
const FEED = emptyFeed<LiveMap>();

/** **استطلاعُ الخريطة** — كلَّ `ms` والصفحةُ ظاهرة، ويتوقّف حين تُخفى.
 *
 *  **ولا يُمحى المعروضُ أبداً** (أمرُ المالك ١/١/٢٠٢٧): انقطاعٌ أو بطءٌ ⇐ `late` («جارٍ التحديث») وما ظهر باقٍ، ويعود وحدَه مع أوّل جواب.
 *  والسؤالُ السابقُ يُقطع حين تُبدَّل الدولة — كان جوابُه المتأخّر يُرسم فوق الدولة الجديدة، **وسؤالٌ علِق كان يمنع كلَّ ما بعده** فتتجمّد الخريطة. */
export function useLiveMapPoll(country: CountryCode, ms: number, enabled = true) {
  const [, redraw] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (signal: AbortSignal) => {
      try {
        const value = await getLiveMap(country, signal);
        feedAnswered(FEED, country, value, Date.now());
        if (!signal.aborted) setError(null);
      } catch (caught) {
        if (!signal.aborted) setError(caught instanceof ApiError ? caught.message : "تعذّر تحديث الخريطة");
      }
      if (!signal.aborted) redraw((n) => n + 1);
    },
    [country],
  );

  useEffect(() => {
    setError(null);
    if (!enabled) return undefined;
    let asked: AbortController | null = null;
    let since = 0;
    const ask = () => {
      if (document.visibilityState === "hidden") return;
      // **سؤالٌ لم يُجب عشرَ ثوانٍ يُترك ويُسأل غيرُه** — نفقٌ أو هاتفٌ نام لا يجمّد الخريطة
      if (asked && Date.now() - since < 10_000) return;
      asked?.abort();
      const mine = new AbortController();
      asked = mine;
      since = Date.now();
      void load(mine.signal).finally(() => {
        if (asked === mine) asked = null;
      });
    };
    ask();
    const every = window.setInterval(() => {
      ask();
      // «منذ كم» و«جارٍ التحديث» يتغيّران بلا جواب
      redraw((n) => n + 1);
    }, ms);
    const back = () => {
      if (document.visibilityState !== "visible") return;
      asked?.abort();
      asked = null;
      ask();
    };
    document.addEventListener("visibilitychange", back);
    window.addEventListener("online", back);
    window.addEventListener("pageshow", back);
    return () => {
      asked?.abort();
      window.clearInterval(every);
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("online", back);
      window.removeEventListener("pageshow", back);
    };
  }, [load, ms, enabled]);

  const kept = feedFor(FEED, country, Date.now());
  return {
    data: kept?.value ?? null,
    /** يُعرض حين لا شيءَ معروضاً وحدَه — وإلا «جارٍ التحديث» */
    error: kept === null ? error : null,
    freshAt: kept === null ? null : new Date(kept.at),
    late: enabled && isLate(kept, Date.now(), ms),
  };
}
