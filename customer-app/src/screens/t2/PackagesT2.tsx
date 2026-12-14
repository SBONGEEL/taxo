/** **«باقاتي»** (أمرُ المالك ٢٠٢٦-١٢-١٣ — SPEC §١٦٧، لوحةُ التصميم المعتمدة «Main»).
 *
 * رصيدُ الكيلومترات وقيمتُه وتاريخُ الانتهاء، **ومفتاحُ التجديد التلقائيّ مطفأٌ افتراضاً** (ملاحظةُ المالك ١: نذكّرك قبله بيوم، ولا يُسحب شيءٌ
 * بلا موافقتك)، والباقاتُ المعروضةُ بثمنها، والشراءُ من المحفظة — **أو نقداً عند وكيلٍ أو مكتبٍ يفعّلها الموظّف**. والبطاقةُ وبطاقةُ الشحن
 * تشحنان المحفظةَ أوّلاً. **لا حسابَ مالٍ هنا**: كلُّ رقمٍ كما وصل من الخلفية.
 */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { buyKmPackage, getMyKmPackages, setKmPackageAutoRenew, type MyKmPackages } from "@/api/endpoints";
import { countOf, DAYS } from "@/lib/arabic-count";
import { useGoBack } from "@/lib/back";
import { tr } from "@/lib/i18n";
import { DISPLAY_LOCALE, currencyLabel, digits, formatAmount, newIdempotencyKey } from "@/lib/utils";
import { Icon, Switch } from "@/taxo2";
import "./support.css";

function km(value: string): string {
  const trimmed = value.includes(".") ? value.replace(/0+$/, "").replace(/\.$/, "") : value;
  return digits(trimmed);
}

export function PackagesT2() {
  const goBack = useGoBack("/wallet");
  const navigate = useNavigate();
  const [data, setData] = useState<MyKmPackages | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getMyKmPackages()
      .then(setData)
      .catch((cause: Error) => setError(cause.message));
  }, []);

  // **العملةُ من الخلفية** مع الأرقام نفسِها — الشاشةُ لا تستنتجها
  const currency = data?.currency ?? "";

  const money = (value: string) => (
    <>
      <span dir="ltr">{formatAmount(value, currency)}</span> {currencyLabel(currency)}
    </>
  );
  const until = (iso: string) => new Date(iso).toLocaleDateString(DISPLAY_LOCALE, { day: "numeric", month: "long" });

  const buy = async (planId: string) => {
    setBusy(planId);
    setError(null);
    try {
      setData(await buyKmPackage(planId, newIdempotencyKey("package")));
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const toggleRenew = async (packageId: string, next: boolean) => {
    setBusy(packageId);
    setError(null);
    try {
      setData(await setKmPackageAutoRenew(packageId, next));
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const current = data?.packages[0] ?? null;

  return (
    <div className="sp-page">
      <div className="t2-head">
        <button type="button" className="t2-back" aria-label={tr("رجوع")} onClick={goBack}>
          <Icon name="arrow_forward" />
        </button>
        <h1 className="t2-title">{tr("باقاتي")}</h1>
      </div>
      <div className="sp-body">
        {error ? (
          <p className="sp-hint" role="alert">
            {error}
          </p>
        ) : null}
        {current ? (
          <div className="sp-card">
            <span className="sp-label">{tr("رصيدُك من الكيلومترات")}</span>
            <span className="sp-said">
              <b>{tr("{0} كم باقية", { 0: km(data?.km ?? "0") })}</b>
            </span>
            <span className="sp-hint">
              {tr("باقة {0} كم", { 0: km(current.km_bought) })} · ≈ {money(data?.value ?? "0")} {tr("باقية")} ·{" "}
              {tr("تنتهي {0}", { 0: until(current.expires_at) })}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={current.auto_renew}
              className="t2-guarantee"
              disabled={busy !== null}
              onClick={() => void toggleRenew(current.id, !current.auto_renew)}
            >
              <span className="t2-share-main">
                <span className="t2-share-title">{tr("التجديدُ التلقائيّ")}</span>
                <span className="t2-share-body">
                  {current.auto_renew
                    ? tr("مشغَّل: نذكّرك قبل التجديد بيوم، ويُدفع من محفظتك. أطفئه متى شئت.")
                    : tr("مطفأ. إن شغّلتَه نذكّرك قبل التجديد بيوم، ولا يُسحب شيءٌ بلا موافقتك.")}
                </span>
              </span>
              <Switch on={current.auto_renew} />
            </button>
          </div>
        ) : null}

        {data ? (
          <p className="sp-hint">
            {tr("كلُّ رحلةٍ تخصم مسافتَها الحقيقيّة مقرّبةً لنصف كيلو + {0} كم فتحُ عدّاد، ولا أقلَّ من {1} كم، وحتى {2} كم للرحلة. ترى الخصمَ قبل أن تطلب.", {
              0: km(data.opening_km),
              1: km(data.min_trip_km),
              2: km(data.max_trip_km),
            })}
          </p>
        ) : null}

        {data && data.enabled && data.plans.length > 0 ? (
          <>
            <span className="sp-label">{current ? tr("جدِّد أو غيّر باقتك") : tr("اختر باقتك")}</span>
            {data.plans.map((plan) => (
              <div key={plan.id} className="sp-card">
                <span className="sp-label">{plan.name}</span>
                <span className="sp-said">
                  {money(plan.price)} · {countOf(plan.days, DAYS)}
                </span>
                <span className="sp-hint">{tr("{0} للكيلو", { 0: digits(plan.price_per_km) })}</span>
                <button type="button" className="t2-cta sp-cta" disabled={busy !== null} onClick={() => void buy(plan.id)}>
                  {busy === plan.id ? "…" : tr("اشترِ من محفظة TAXO")}
                </button>
              </div>
            ))}
            {Number(data.rollover_cap_km) > 0 ? (
              <p className="sp-hint">
                {tr("ما لم يُستعمل يُنقل للشهر القادم حتى {0} كم إن جدّدت.", { 0: km(data.rollover_cap_km) })}
              </p>
            ) : null}
            <div className="sp-card">
              <span className="sp-label">{tr("طرقٌ أخرى للدفع")}</span>
              <span className="sp-hint">
                {tr("بالبطاقة أو ببطاقة شحن TAXO: اشحن محفظتك ثمّ اشترِ الباقة. ونقداً: عند وكيلٍ أو مكتب TAXO، والموظّفُ يفعّلها لك.")}
              </span>
              <button type="button" className="sp-link" onClick={() => navigate("/wallet")}>
                {tr("اشحن محفظتي")}
              </button>
            </div>
          </>
        ) : null}
        {data && !data.enabled && !current ? <p className="sp-hint">{tr("الباقاتُ غيرُ متاحةٍ في بلدك حالياً.")}</p> : null}
      </div>
    </div>
  );
}
