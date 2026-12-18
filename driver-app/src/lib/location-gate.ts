/** **لا استقبالَ بلا موقع** (أمرُ المالك ٢٠٢٦-١١-٢٠، SPEC §١٠٩-ج) — زرُّ الاستقبال يسأل الجهازَ عن موقعه أوّلاً.
 *
 *  **العلّة**: كبتنٌ يتّصل بلا موقعٍ لا يدخل الفهرسَ الجغرافيّ، فلا يصله طلبٌ — **ويقرأ الصمتَ «لا طلبات اليوم»** (`socket.ts`
 *  يبتلع رفضَ الإذن بقصدٍ كي لا يسقط المقبس). فيُسأل قبل الاتصال، ويُقال السببُ بنصّ المالك وزرُّه بحسب السبب، **ويُعاد السؤالُ
 *  تلقائيّاً عند العودة من الإعدادات** — فإن وُجد الموقعُ أكمل الاتصالَ الذي طلبه، بلا نقرةٍ ثانية.
 *  **وطلبٌ واحدٌ في كلِّ مرّة** (`busy`): النقرُ المتكرّر لا يراكم أسئلةً للـGPS.
 *
 *  **ولا انتظارَ لقمرٍ صناعيّ** (أمرُ المالك ١٨/١٢ «بطءُ ابدأ الاستقبال»، قِيس على S21 بنسخة التطوير وحساب التجربة): كان السؤالُ
 *  `enableHighAccuracy` بمهلة عشر ثوانٍ، **فكلُّ نقرةٍ في مكانٍ مغلقٍ انتظرت العشرَ كاملةً بلا أيِّ أثرٍ على الزرّ ثمّ رفضت الاتصال**
 *  (ثلاثُ محاولاتٍ: ١٠٫٠٠ ث ثمّ «الإشارة ضعيفة»). فالآن: **آخرُ موقعٍ معروفٍ أو موقعُ الشبكة** (دقّةٌ منخفضة، عمرٌ حتى عشر دقائق،
 *  مهلةُ ١٫٥ ث) — والحكمُ كما كان لما يُصلحه الكابتن (**الإذنُ مرفوضٌ أو زرُّ الموقع مطفأ** ⇐ لا اتصال وسببُه وزرُّه)؛
 *  **أمّا الإشارةُ الضعيفةُ وحدَها فيتّصل** — المقبسُ يراقب بالدقّة العالية (`socket.ts`)، **والزرُّ يقول «متصل — بانتظار إشارة الموقع»**
 *  حتى أوّلِ قراءة، فلا يقرأ الصمتَ «لا طلبات» (وهي علّةُ هذا الباب أصلاً). */
import { useCallback, useEffect, useRef, useState } from "react";

import { locationCause, type LocationCause } from "@/lib/location-help";
import { readLocationSignals } from "@/lib/permissions-center";

type Probe = { ok: true } | { ok: false; code: number | null };

function probe(): Promise<Probe> {
  if (typeof navigator === "undefined" || !("geolocation" in navigator)) return Promise.resolve({ ok: false, code: null });
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      () => resolve({ ok: true }),
      // 1 = رفضُ الإذن · 2 = لا مصدرَ (GPS مطفأٌ غالباً) · 3 = مهلةٌ بلا قراءة (إشارةٌ ضعيفة)
      (error) => resolve({ ok: false, code: error.code }),
      { enableHighAccuracy: false, timeout: 1_500, maximumAge: 600_000 },
    );
  });
}

export function useLocationGate(onReady: () => void) {
  const [help, setHelp] = useState<LocationCause | null>(null);
  const [locating, setLocating] = useState(false);
  const busy = useRef(false);
  const ready = useRef(onReady);
  ready.current = onReady;

  const attempt = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setLocating(true);
    try {
      const fix = await probe();
      if (fix.ok) {
        setHelp(null);
        ready.current();
        return;
      }
      const signals = await readLocationSignals();
      const cause = locationCause({ errorCode: fix.code, ...signals });
      if (cause === "weak") {
        setHelp(null);
        ready.current();
        return;
      }
      setHelp(cause);
    } finally {
      busy.current = false;
      setLocating(false);
    }
  }, []);

  // **إعادةُ المحاولة عند العودة من الإعدادات** — ما دامت الرسالةُ معروضةً وحدَها
  useEffect(() => {
    if (!help) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") void attempt();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [help, attempt]);

  const dismiss = useCallback(() => setHelp(null), []);
  return { help, locating, attempt, dismiss };
}
