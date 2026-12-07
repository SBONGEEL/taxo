/** **«في أيِّ مدينةٍ تسكن؟» مرّةً واحدة** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٩، SPEC §١٣١) — لكلِّ راكبٍ قائمٍ بلا مدينة.
 *  **لا يحبس صاحبَه** إن لم تصل القائمة (خادمٌ أقدمُ أو شبكة): تُتخطّى في هذه الفتحة ويُسأل في التالية. ومخرجٌ صادق: «لاحقاً» لهذه الفتحة. */
import { useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import { citiesOf, setMyAccountCity } from "@/api/endpoints";
import type { CatalogCity } from "@/api/types";
import { language, tr } from "@/lib/i18n";
import { useSession } from "@/lib/session";
import { AuthBlock, AuthError, AuthPage, AuthTitle } from "@/taxo2";

const nameOf = (city: CatalogCity) => (language === "fr" ? city.name_en ?? city.name_ar : city.name_ar);

export function CityGate() {
  const { user, refreshUser } = useSession();
  const [cities, setCities] = useState<CatalogCity[] | null>(null);
  const [city, setCity] = useState("");
  const [later, setLater] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // **`null` صريحةٌ من الخادم** لا `undefined` من خادمٍ أقدم
  const asking = Boolean(user && user.city_id === null && !user.temporary_login && !later);

  useEffect(() => {
    if (!asking || !user) return;
    let alive = true;
    citiesOf(user.country_code)
      .then((rows) => alive && setCities(rows))
      .catch(() => alive && setCities([]));
    return () => {
      alive = false;
    };
  }, [asking, user]);

  if (!asking || !cities || cities.length === 0) return null;

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await setMyAccountCity(city);
      await refreshUser();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : tr("تعذّر الحفظ — تحقّق من الاتصال وأعد المحاولة."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="t2-password-gate" role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, zIndex: 1000, overflowY: "auto" }}>
      <AuthPage>
        <AuthTitle title={tr("في أيّ مدينة تسكن؟")} sub={tr("نسألك مرّةً واحدة — لتصلك العروضُ والكباتنُ الأقربُ إليك.")} />
        <AuthBlock label={tr("المدينة")} htmlFor="rider-city">
          <div className="t2-auth-field">
            <select id="rider-city" name="city" value={city} onChange={(event) => setCity(event.target.value)}>
              <option value="" disabled>
                {tr("اختر مدينتك")}
              </option>
              {cities.map((row) => (
                <option key={row.id} value={row.id}>
                  {nameOf(row)}
                </option>
              ))}
            </select>
          </div>
        </AuthBlock>
        <AuthError message={error} />
        <div className="t2-auth-actions">
          <button type="button" className="t2-button primary" disabled={busy || !city} onClick={() => void save()}>
            {busy ? tr("لحظة…") : tr("حفظ")}
          </button>
          <button type="button" className="t2-button secondary" disabled={busy} onClick={() => setLater(true)}>
            {tr("لاحقاً")}
          </button>
        </div>
      </AuthPage>
    </div>
  );
}
