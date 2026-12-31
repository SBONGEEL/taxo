/** **غلافُ كلِّ خريطةٍ في اللوحة** (أمرُ المالك ٢٠٢٦-١٢-٣١): تعذّر التحميلُ ⇐ جملةٌ وزرُّ «أعد المحاولة»، لا مساحةٌ فارغة. */
import type { Map as MapboxMap } from "mapbox-gl";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { Icon } from "@/taxo2";

/** ما بعده يُقال «لم تُحمَّل» — شبكةُ هاتفٍ بطيئةٍ تُكمل قبله */
const LATE_MS = 15_000;
const SOON_MS = 3_000;
/** مصدرُ البلاطات في `open-map-style.ts` */
const MAP_SOURCE = "openmaptiles";

export interface MapAttempt {
  /** يُدخَل في تبعيّات الإنشاء — فالمحاولةُ خريطةٌ جديدة */
  attempt: number;
  failed: boolean;
  retry: () => void;
  /** يُنشئ ويراقب — و`null` إن لم يقدر المتصفّحُ على رسم خريطة */
  open: (make: () => MapboxMap) => MapboxMap | null;
}

export function useMapAttempt(): MapAttempt {
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(() => () => window.clearTimeout(timer.current ?? undefined), []);
  const open = useCallback((make: () => MapboxMap) => {
    window.clearTimeout(timer.current ?? undefined);
    try {
      const instance = make();
      timer.current = window.setTimeout(() => setFailed(true), LATE_MS);
      // **أوّلُ بلاطةٍ وصلت هي النجاح لا `load`**: تلك تُطلق ولو سقطت البلاطاتُ كلُّها، فتبقى المساحةُ فارغةً بلا كلمة
      let arrived = false;
      instance.on("data", (event) => {
        if (arrived || !("tile" in event) || !event.tile || !("sourceId" in event) || event.sourceId !== MAP_SOURCE) return;
        arrived = true;
        window.clearTimeout(timer.current ?? undefined);
        setFailed(false);
      });
      // **وخطأٌ قبلها يعجّل القول** — لا ينتظر المشرفُ خمسَ عشرة ثانيةً وشبكتُه مقطوعة
      instance.once("error", () => {
        if (arrived) return;
        window.clearTimeout(timer.current ?? undefined);
        timer.current = window.setTimeout(() => setFailed(true), SOON_MS);
      });
      instance.on("remove", () => window.clearTimeout(timer.current ?? undefined));
      return instance;
    } catch (error) {
      console.error("[map]", error);
      setFailed(true);
      return null;
    }
  }, []);
  const retry = useCallback(() => {
    setFailed(false);
    setAttempt((value) => value + 1);
  }, []);
  return { attempt, failed, retry, open };
}

export function MapShell({ className, state, children }: { className: string; state: MapAttempt; children: ReactNode }) {
  return (
    <div className={`ad-map-shell ${className}`}>
      {children}
      {state.failed ? (
        <div className="ad-map-failed" role="alert">
          <Icon name="cloud_off" />
          <p>تعذّر تحميل الخريطة. تحقق من الإنترنت ثم أعد المحاولة.</p>
          <button type="button" className="ad-map-retry" onClick={state.retry}>
            أعد المحاولة
          </button>
        </div>
      ) : null}
    </div>
  );
}
