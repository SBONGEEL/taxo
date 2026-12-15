/** **`/rate` — رابطُ إشعار «تقييمك يهمّنا»** (SPEC §١٦٢/٧): النقرُ يفتح التطبيقَ **وبطاقةَ تقييم Google داخلَه** ثمّ الرئيسيّة —
 * **لا صفحةَ متجرٍ أبداً**. ومطفأٌ المفتاحُ أو لا ملحقَ في الغلاف ⇐ الرئيسيّةُ وحدَها، بلا شيءٍ يُفتح ولا شيءٍ يُعدّ. */

import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";

import { useConfig, useFeature } from "@/lib/config";
import { RATE_FLAG, googleReviewAvailable, rateNow } from "@/lib/rate-prompt";
import { useDriver } from "@/lib/driver";

export function RateRoute() {
  const navigate = useNavigate();
  const { profile, error } = useDriver();
  const user = profile?.user;
  const ready = useConfig().config !== null;
  const on = useFeature(user?.country_code, RATE_FLAG);
  const done = useRef(false);

  // **تعذّر الملفُّ ⇒ إلى الرئيسية أيضاً** — وهي تقول الخطأَ ومعه «أعد المحاولة»؛ كانت هذه تبقى صفحةً فارغة (قِيس ١٥/١٢)
  useEffect(() => {
    if (done.current || !ready || (!user && !error)) return;
    done.current = true;
    navigate("/", { replace: true });
    if (user && on && googleReviewAvailable()) void rateNow("push");
  }, [ready, user, error, on, navigate]);

  return null;
}
