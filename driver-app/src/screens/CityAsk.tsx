/** **«مدينتك» مرّةً واحدة** (كانت «في أيِّ مدينةٍ تعمل؟»؛ النصُّ أ/٢-أ من أمر ١٠/١٢ الثالث — للإحصاء والعروض لا لنطاق العمل) (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٢، SPEC §١٢٤).
 *
 * لمن سُجّل قبل حقل المدينة: يُسأل عند أوّل فتحٍ بعد التحديث، **ولا يتغيّر في حسابه شيءٌ غيرُها** (`PUT /drivers/me/city`).
 *
 * **وأعطالُ البند ١٩** (`design/OWNER-2026-12-07-CITY-BUGS.md`): كان زرُّ الحفظ **خلف شريط التنقّل العائم** — فالنافذةُ الآن صفحةٌ ثابتةٌ
 * فوق الشريط، **والأزرارُ ملتصقةٌ بأسفلها فوق المنطقة الآمنة**؛ والحقلُ مكوّنُ المدينة الواحد. **وقائمةٌ غائبةٌ لا تُخفى**: رسالةٌ
 * وإعادةٌ و«لاحقاً» لهذه الفتحة.
 */
import { useState } from "react";

import { ApiError } from "@/api/client";
import { setMyCity } from "@/api/endpoints";
import type { CountryCode } from "@/api/types";
import { CityField, useCities, useDetectedCity } from "@/components/city/CityField";
import { tr } from "@/lib/i18n";
import { AuthBlock, AuthPage, AuthTitle, AuthTop } from "@/taxo2";

export function CityAskScreen({
  country,
  onDone,
  onUnavailable,
}: {
  country: CountryCode;
  onDone: () => void;
  onUnavailable: () => void;
}) {
  const state = useCities(country);
  const [city, setCity] = useState("");
  // **من موقع الجهاز إن كان الإذنُ ممنوحاً** (أ/٢-ب) — يملأ الفارغَ وحدَه، والحفظُ بيد الكابتن
  const locating = useDetectedCity(country, state, !city, setCity);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!city || busy) return;
    setBusy(true);
    setError(null);
    try {
      await setMyCity(city);
      onDone();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr("تعذّر الاتصال بالخادم — أعد المحاولة"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="t2 t2-city-ask v43 cap-auth" role="dialog" aria-modal="true" aria-labelledby="city-ask-title">
      <div className="t2-city-ask-body">
        {/* **بطراز شاشات التسجيل المعتمدة** (v43 — البند ٥ من أمر المالك ٢٠٢٦-١٢-١٠): الرأسُ البرتقاليُّ والورقةُ، والزرّان فيها بعد الحقل */}
        <AuthPage>
          <AuthTop />
          {/* **المدينةُ للإحصاء والعروض لا لنطاق العمل** (أمرُ المالك ١٠/١٢ الثالث/أ/٢-أ): كانت «في أيّ مدينة تعمل؟ … لتصلك الطلباتُ القريبة»
              — والخلفيةُ لا تقرؤها في التوزيع أصلاً */}
          <AuthTitle title={tr("مدينتك")} sub={tr("لنخدمك أفضل ونرسل لك العروضَ التي تهمّك — لا تحدّد أين تعمل، وتغيّرها متى شئت من حسابك.")} />
          <span id="city-ask-title" hidden>
            {tr("مدينتك")}
          </span>
          <AuthBlock label={tr("المدينة")} htmlFor="city" error={error}>
            <CityField id="city" state={state} value={city || null} locating={locating} onChange={setCity} invalid={Boolean(error)} />
          </AuthBlock>
          <div className="t2-auth-actions">
            <button type="button" className="t2-button primary" disabled={busy || !city} onClick={() => void save()}>
              {busy ? tr("لحظة…") : tr("حفظ")}
            </button>
            {state.failed ? (
              <button type="button" className="t2-button secondary" onClick={onUnavailable}>
                {tr("لاحقاً")}
              </button>
            ) : null}
          </div>
        </AuthPage>
      </div>
    </div>
  );
}
