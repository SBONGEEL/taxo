/** **«مدينتك» مرّةً واحدة** (كانت «في أيِّ مدينةٍ تسكن؟»؛ النصُّ أ/٢-أ من أمر ١٠/١٢ الثالث) (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٩، SPEC §١٣١) — لكلِّ راكبٍ قائمٍ بلا مدينة.
 *
 * **وأعطالُه** (`design/OWNER-2026-12-07-CITY-BUGS.md`): رآها المالكُ على هاتفه **صندوقاً أبيضَ فارغاً** — `<select>` أصليٌّ ترسمه
 * WebView بألوان النظام. فالحقلُ الآن مكوّنُ المدينة الواحد (زرٌّ برموز الهوية وقائمةٌ ببحث)، **وقائمةٌ غائبةٌ رسالةٌ وإعادةٌ لا صندوق**،
 * والأزرارُ ملتصقةٌ بأسفل الصفحة فوق المنطقة الآمنة. ومخرجٌ صادق: «لاحقاً» لهذه الفتحة. */
import { useState } from "react";

import { ApiError } from "@/api/client";
import { setMyAccountCity } from "@/api/endpoints";
import { CityField, useCities, useDetectedCity } from "@/components/city/CityField";
import { useBackLayer } from "@/lib/back-layers";
import { useBootGone } from "@/lib/splash";
import { tr } from "@/lib/i18n";
import { useSession } from "@/lib/session";
import { AuthBlock, AuthError, AuthPage, AuthTitle, AuthTop } from "@/taxo2";

export function CityGate() {
  const { user } = useSession();
  // **`null` صريحةٌ من الخادم** لا `undefined` من خادمٍ أقدم
  const asking = Boolean(user && user.city_id === null && !user.temporary_login);
  // **بعد الافتتاحيّة لا فوقها** — طبقتُها ١٠٠٠ و`#boot` ١٠٠، فكانت تقطع الحركةَ حين تصل الجلسة (S21، ١٠/١٢)
  const bootGone = useBootGone();
  if (!asking || !user || !bootGone) return null;
  return <CityAsk country={user.country_code} />;
}

function CityAsk({ country }: { country: import("@/api/types").CountryCode }) {
  const { refreshUser } = useSession();
  const state = useCities(country);
  const [city, setCity] = useState("");
  // **من موقع الجهاز إن كان الإذنُ ممنوحاً** (أ/٢-ب) — يملأ الفارغَ وحدَه، والحفظُ بيد الراكب
  const locating = useDetectedCity(country, state, !city, setCity);
  const [later, setLater] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // **زرُّ الرجوع يغلقها وحدَها كـ«لاحقاً»** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثامن/ب ٣، قِيس على S21): كانت تُترك فيقول الرجوعُ «اضغط مرّةً
  // أخرى للخروج» فوقها
  useBackLayer(!later, () => setLater(true));

  if (later) return null;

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
    <div className="t2 t2-city-ask v43" role="dialog" aria-modal="true" aria-labelledby="rider-city-title">
      <div className="t2-city-ask-body">
        {/* **بطراز شاشات التسجيل المعتمدة** (v43 — البند ٥ من أمر المالك ٢٠٢٦-١٢-١٠): الرأسُ البرتقاليُّ والورقةُ، والزرّان فيها بعد الحقل */}
        <AuthPage>
          <AuthTop />
          {/* **المدينةُ للخدمة والعروض لا لنطاق العمل** (أمرُ المالك ١٠/١٢ الثالث/أ/٢-أ): كانت «لتصلك … الكباتنُ الأقربُ إليك» */}
          <AuthTitle title={tr("مدينتك")} sub={tr("لنخدمك أفضل ونرسل لك العروضَ التي تهمّك في مدينتك — وتغيّرها متى شئت من حسابك.")} />
          <span id="rider-city-title" hidden>
            {tr("مدينتك")}
          </span>
          <AuthBlock label={tr("المدينة")} htmlFor="rider-city">
            <CityField id="rider-city" state={state} value={city || null} locating={locating} onChange={setCity} />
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
    </div>
  );
}
