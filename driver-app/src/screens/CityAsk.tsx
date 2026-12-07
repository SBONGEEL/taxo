/** **«في أيِّ مدينةٍ تعمل؟» مرّةً واحدة** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٢، SPEC §١٢٤).
 *
 * لمن سُجّل قبل حقل المدينة: يُسأل عند أوّل فتحٍ بعد التحديث، **ولا يتغيّر في حسابه شيءٌ غيرُها** (`PUT /drivers/me/city`).
 * **ولا يحبس صاحبَه** إن لم تصل القائمة (خادمٌ أقدمُ أو شبكة): يمضي إلى رئيسيّته ويُسأل في الفتح التالي.
 */
import { type FormEvent, useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import { setMyCity } from "@/api/endpoints";
import type { CountryCode } from "@/api/types";
import { CityPicker, useCities } from "@/components/CityPicker";
import { tr } from "@/lib/i18n";
import { AuthBlock, AuthPage, AuthTitle } from "@/taxo2";

export function CityAskScreen({
  country,
  onDone,
  onUnavailable,
}: {
  country: CountryCode;
  onDone: () => void;
  onUnavailable: () => void;
}) {
  const cities = useCities(country);
  const [city, setCity] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (cities !== null && cities.length === 0) onUnavailable();
  }, [cities, onUnavailable]);

  async function save(event: FormEvent) {
    event.preventDefault();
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

  if (!cities || cities.length === 0) return null;
  return (
    <div className="cap-auth scr">
      <AuthPage>
        <AuthTitle title={tr("في أيّ مدينة تعمل؟")} sub={tr("نسألك مرّةً واحدة — لتصلك الطلباتُ والعروضُ القريبةُ منك.")} />
        <form onSubmit={(event) => void save(event)} className="t2-auth-form" noValidate>
          <AuthBlock label={tr("المدينة")} htmlFor="city" error={error}>
            <CityPicker id="city" cities={cities} value={city} onChange={setCity} invalid={Boolean(error)} />
          </AuthBlock>
          <div className="t2-auth-push" />
          <div className="t2-auth-actions">
            <button type="submit" className="t2-button primary" disabled={busy || !city}>
              {busy ? tr("لحظة…") : tr("حفظ")}
            </button>
          </div>
        </form>
      </AuthPage>
    </div>
  );
}
