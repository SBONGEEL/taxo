/** **«باقاتي»** (أمرُ المالك ٢٠٢٦-١٢-١٣ — SPEC §١٦٧؛ وإعادةُ تصميمها ٢٠٢٦-١٢-١٥/٦، لوحةُ Claude Design المعتمدة «Main · Checkout ·
 * Success · MyPackage» https://claude.ai/artifact/FsLRjdmtKKUGZ2ujJ4CKGq، وملاحظاتُ المالك عليها).
 *
 * ثلاثُ مراحلَ في شاشةٍ واحدة: **الباقات** (وفوقها «باقتي الحالية» وسجلُّها لمن اشترك) ⇐ **التأكيد** (طرقُ الدفع كلُّها والملخّصُ قبل الخصم)
 * ⇐ **النجاح** (الباقةُ ورصيدُ المحفظة بعدها). **لا حسابَ مالٍ هنا**: الثمنُ بعد الخصم والتوفيرُ والناقصُ ورصيدُ المحفظة كلُّها من الخلفيّة.
 * **والتواريخُ وأيّامُ الأسبوع من التقويم الحقيقيّ** (ملاحظةُ المالك ٨). والعنوانُ ثابتٌ والشريطُ لا يغطّي آخرَ زرّ (`.t2-page` و`pb-nav`).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  buyKmPackage,
  getMyKmPackages,
  setKmPackageAutoRenew,
  type KmEntryKind,
  type KmPackagePlan,
  type MyKmPackages,
} from "@/api/endpoints";
import { countOf, DAYS } from "@/lib/arabic-count";
import { useGoBack } from "@/lib/back";
import { useCountryConfig } from "@/lib/config";
import { tr } from "@/lib/i18n";
import { useSession } from "@/lib/session";
import { DISPLAY_LOCALE, currencyLabel, digits, formatAmount, newIdempotencyKey } from "@/lib/utils";
import { Icon, Switch } from "@/taxo2";
import "./t2.css";
import "./packages.css";

function km(value: string): string {
  const trimmed = value.includes(".") ? value.replace(/0+$/, "").replace(/\.$/, "") : value;
  return digits(trimmed);
}

/** **يومٌ من التقويم الحقيقيّ** — اسمُ اليوم وتاريخُه بلغة التطبيق (ملاحظةُ المالك ٨) */
function dayOf(iso: string | Date, weekday = true): string {
  return new Date(iso).toLocaleDateString(DISPLAY_LOCALE, weekday ? { weekday: "long", day: "numeric", month: "long" } : { day: "numeric", month: "long" });
}

/** نهايةُ باقةٍ تُشترى الآن — اليومُ + مدّتُها (للعرض؛ والخلفيّةُ تكتب التاريخَ الحقيقيّ عند الشراء) */
function endsIfBoughtNow(days: number): Date {
  return new Date(Date.now() + days * 86_400_000);
}

const ENTRY_LABEL: Record<KmEntryKind, string | undefined> = {
  purchase: "شراءُ الباقة",
  ride: "رحلة",
  ride_refund: "إعادةُ كيلومترات رحلةٍ أُلغيت",
  rollover_in: "ترحيلٌ من باقتك السابقة",
  rollover_out: "ترحيلٌ إلى باقتك الجديدة",
  expire: "انتهت الصلاحية",
  adjust: "تعديلٌ من الدعم",
  refund: "إرجاعُ الباقي إلى المحفظة",
};

type Stage = { kind: "list" } | { kind: "checkout"; planId: string } | { kind: "success"; planId: string };
type Method = "wallet" | "bank" | "cash" | "card" | "cliq";

export function PackagesT2() {
  const goBack = useGoBack("/wallet");
  const navigate = useNavigate();
  const { user } = useSession();
  const country = useCountryConfig(user?.country_code);
  const [data, setData] = useState<MyKmPackages | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState<Stage>({ kind: "list" });
  const [method, setMethod] = useState<Method>("wallet");
  // **مفتاحٌ واحدٌ لكلِّ تأكيد** — نقرتان على «ادفع» لا تشتريان مرّتين (الخلفيّةُ تعيد الباقةَ نفسَها)
  const payKey = useRef<string>(newIdempotencyKey("package"));
  const plansRef = useRef<HTMLDivElement | null>(null);
  const pageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    getMyKmPackages()
      .then(setData)
      .catch((cause: Error) => setError(cause.message));
  }, []);

  // كلُّ مرحلةٍ تبدأ من أعلاها
  useEffect(() => {
    pageRef.current?.scrollTo({ top: 0 });
  }, [stage]);

  const currency = data?.currency ?? "";
  const money = (value: string) => (
    <>
      <span dir="ltr">{formatAmount(value, currency)}</span> {currencyLabel(currency)}
    </>
  );

  const current = data?.packages[0] ?? null;
  const plan = useMemo<KmPackagePlan | null>(
    () => (stage.kind === "list" ? null : (data?.plans.find((p) => p.id === stage.planId) ?? null)),
    [data, stage],
  );
  const fixedPrice = data?.surge_mode === "exempt";
  // **كليك الأردن اليدويّ** مشتعلاً يُخفي باب كليك القديم (أمرُ المالك ١٨/١٢) — طريقٌ واحدٌ لكليك لا اثنان
  const cliqPay = country?.features.cliq_pay_enabled === true;
  const oldCliq = Boolean(country?.features.cliq_enabled) && !cliqPay;

  const openCheckout = (planId: string) => {
    payKey.current = newIdempotencyKey("package");
    setMethod("wallet");
    setError(null);
    setStage({ kind: "checkout", planId });
  };

  const pay = async () => {
    if (!plan) return;
    setBusy("pay");
    setError(null);
    try {
      setData(await buyKmPackage(plan.id, payKey.current, plan.price_to_pay));
      setStage({ kind: "success", planId: plan.id });
    } catch (cause) {
      setError((cause as Error).message);
      // **تغيّر السعرُ بين العرض والضغط** (٤٠٩) — يُعاد العرضُ بالثمن الجديد ولا يُخصم شيء
      getMyKmPackages().then(setData).catch(() => undefined);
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

  const back = () => (stage.kind === "list" ? goBack() : setStage({ kind: "list" }));
  const title = stage.kind === "checkout" ? tr("تأكيدُ الباقة") : tr("باقاتي");

  return (
    <div ref={pageRef} className="t2 t2-page pb-nav pk">
      <div className="t2-head">
        <button type="button" className="t2-back" aria-label={tr("رجوع")} onClick={back}>
          <Icon name="arrow_forward" />
        </button>
        <h1 className="t2-title">{title}</h1>
      </div>

      {error ? (
        <p className="pk-alert" role="alert">
          {error}
        </p>
      ) : null}

      {stage.kind === "list" ? (
        <>
          {current ? (
            <section className="pk-mine" aria-label={tr("باقتي الحالية")}>
              <div className="pk-mine-top">
                <span className="pk-mine-label">{tr("باقتي الحالية · {0} كم", { 0: km(current.km_bought) })}</span>
                <span className="pk-pill">{tr("فعّالة")}</span>
              </div>
              <div className="pk-mine-km">
                <span className="pk-num">{km(data?.km ?? "0")}</span>
                <span>{tr("كم باقية")}</span>
              </div>
              <div className="pk-bar" aria-hidden="true">
                <span style={{ width: `${Math.max(0, Math.min(100, (Number(current.km_left) / Number(current.km_bought)) * 100))}%` }} />
              </div>
              <span className="pk-mine-sub">
                ≈ {money(data?.value ?? "0")} · {tr("تنتهي {0}", { 0: dayOf(current.expires_at) })}
              </span>
              <div className="pk-mine-actions">
                <button type="button" className="pk-btn pk-btn-accent" onClick={() => openCheckout(current.plan_id)} disabled={!data?.plans.some((p) => p.id === current.plan_id)}>
                  {tr("جدِّد الآن")}
                </button>
                <button type="button" className="pk-btn pk-btn-ghost" onClick={() => plansRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}>
                  {tr("غيّر باقتك")}
                </button>
              </div>
            </section>
          ) : (
            <p className="pk-intro">
              <b>{tr("ادفع مرّةً واركب بالكيلومتر")}</b>
              <span>
                {fixedPrice
                  ? tr("سعرُ رحلتك ثابتٌ ليلاً ونهاراً — بلا زيادة الليل والذروة. وترى ما يُخصم قبل أن تطلب.")
                  : tr("كلُّ رحلةٍ تُخصم بالكيلومتر من باقتك، وترى ما يُخصم قبل أن تطلب.")}
              </span>
            </p>
          )}

          {current ? (
            <button
              type="button"
              role="switch"
              aria-checked={current.auto_renew}
              className="pk-renew"
              disabled={busy !== null}
              onClick={() => void toggleRenew(current.id, !current.auto_renew)}
            >
              <span className="pk-renew-main">
                <span className="pk-renew-title">{tr("التجديدُ التلقائيّ")}</span>
                <span className="pk-renew-body">
                  {current.auto_renew
                    ? tr("مشغَّل: نذكّرك قبل التجديد بيوم، ويُدفع من محفظتك. أطفئه متى شئت.")
                    : tr("مطفأ. إن شغّلتَه نذكّرك قبل التجديد بيوم، ولا يُسحب شيءٌ بلا موافقتك.")}
                </span>
              </span>
              <Switch on={current.auto_renew} />
            </button>
          ) : null}

          {data && data.enabled && data.plans.length > 0 ? (
            <div ref={plansRef} className="pk-plans">
              <h2 className="pk-h2">{current ? tr("جدِّد أو غيّر باقتك") : tr("اختر باقتك")}</h2>
              {data.plans.map((p) => {
                const popular = data.popular_plan_id === p.id;
                return (
                  <article key={p.id} className={popular ? "pk-plan pk-plan-hot" : "pk-plan"}>
                    {popular ? <span className="pk-flag">{tr("الأكثرُ اختياراً")}</span> : null}
                    <div className="pk-plan-row">
                      <span className="pk-plan-km">
                        <span className="pk-num">{km(p.km)}</span> {tr("كم")}
                      </span>
                      <span className="pk-plan-price">
                        {p.saving ? <s className="pk-old">{money(p.price)}</s> : null}
                        <b>{money(p.price_to_pay)}</b>
                      </span>
                    </div>
                    {p.saving && p.discount_percent ? (
                      <span className="pk-save">
                        {p.discount_ends_at
                          ? tr("وفّر {0}٪ · حتى {1}", { 0: km(p.discount_percent), 1: dayOf(p.discount_ends_at, false) })
                          : tr("وفّر {0}٪", { 0: km(p.discount_percent) })}
                      </span>
                    ) : null}
                    <div className="pk-chips">
                      <span className="pk-chip">{countOf(p.days, DAYS)}</span>
                      <span className="pk-chip">{tr("{0} للكيلو", { 0: digits(p.price_per_km) })}</span>
                      {Number(data.rollover_cap_km) > 0 ? <span className="pk-chip">{tr("ترحيلٌ حتى {0} كم", { 0: km(data.rollover_cap_km) })}</span> : null}
                    </div>
                    <button type="button" className={popular ? "pk-btn pk-btn-accent pk-wide" : "pk-btn pk-btn-ink pk-wide"} onClick={() => openCheckout(p.id)}>
                      {current?.plan_id === p.id ? tr("جدِّد باقة {0} كم", { 0: km(p.km) }) : tr("اختر باقة {0} كم", { 0: km(p.km) })}
                    </button>
                  </article>
                );
              })}
              <p className="pk-note">
                {tr("كلُّ رحلةٍ تخصم مسافتَها الحقيقيّة مقرّبةً لنصف كيلو + {0} كم فتحُ عدّاد، ولا أقلَّ من {1} كم، وحتى {2} كم للرحلة. ترى الخصمَ قبل أن تطلب.", {
                  0: km(data.opening_km),
                  1: km(data.min_trip_km),
                  2: km(data.max_trip_km),
                })}
                {Number(data.rollover_cap_km) > 0 ? ` ${tr("ما لم يُستعمل يُنقل للشهر القادم حتى {0} كم إن جدّدت.", { 0: km(data.rollover_cap_km) })}` : ""}
              </p>
            </div>
          ) : null}

          {current && data && data.entries.length > 0 ? (
            <section className="pk-log" aria-label={tr("سجلُّ الخصومات")}>
              <h2 className="pk-h2">{tr("سجلُّ الخصومات")}</h2>
              <ul>
                {data.entries.map((entry) => {
                  const plus = Number(entry.km) > 0;
                  return (
                    <li key={entry.id} className={plus ? "pk-entry pk-plus" : "pk-entry"}>
                      <span className="pk-entry-main">
                        <span className="pk-entry-title">{tr(ENTRY_LABEL[entry.kind] ?? entry.kind)}</span>
                        {entry.created_at ? <span className="pk-entry-date">{dayOf(entry.created_at)}</span> : null}
                      </span>
                      <span className="pk-entry-km">
                        <span dir="ltr">
                          {plus ? "+" : "−"}
                          {km(entry.km.replace("-", ""))}
                        </span>{" "}
                        {tr("كم")}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {data && !data.enabled && !current ? <p className="pk-note">{tr("الباقاتُ غيرُ متاحةٍ في بلدك حالياً.")}</p> : null}
        </>
      ) : null}

      {stage.kind === "checkout" && plan && data ? (
        <>
          <section className="pk-sum">
            <span className="pk-sum-label">{tr("باقة {0} كم", { 0: km(plan.km) })}</span>
            <span className="pk-sum-price">
              {plan.saving ? <s className="pk-old">{money(plan.price)}</s> : null}
              <b>{money(plan.price_to_pay)}</b>
            </span>
            <span className="pk-sum-sub">
              {countOf(plan.days, DAYS)} · {tr("تنتهي {0}", { 0: dayOf(endsIfBoughtNow(plan.days)) })}
            </span>
          </section>

          <h2 className="pk-h2">{tr("كيف تدفع؟")}</h2>
          <div className="pk-methods" role="radiogroup" aria-label={tr("كيف تدفع؟")}>
            {(
              [
                { key: "wallet", icon: "account_balance_wallet", title: tr("محفظة TAXO"), hint: tr("رصيدُك {0}", { 0: `${formatAmount(data.wallet_balance, currency)} ${currencyLabel(currency)}` }), on: true },
                // **كليك الأردن اليدويّ** (أمرُ المالك ١٨/١٢) — تحويلٌ بثمن الباقة، وتُفعَّل حين يعتمده موظّفٌ ماليّ؛ ومشتعلاً يغني عن كليك القديم
                {
                  key: "cliq",
                  icon: "smartphone",
                  title: tr("كليك"),
                  hint: tr("تحوّل ثمنَ الباقة وتُفعَّل بعد مراجعة الدفعة"),
                  on: cliqPay,
                },
                {
                  key: "bank",
                  icon: "credit_card",
                  title: oldCliq && country?.features.card_enabled ? tr("كليك أو بطاقة بنكيّة") : country?.features.card_enabled ? tr("بطاقة بنكيّة") : tr("كليك"),
                  hint: tr("تشحن محفظتك بالمبلغ ثمّ تفعّل الباقة"),
                  on: Boolean(country?.features.card_enabled || oldCliq),
                },
                { key: "cash", icon: "storefront", title: tr("نقداً عند وكيلٍ أو مكتب TAXO"), hint: tr("الموظّفُ يقبض ويفعّل الباقةَ لك"), on: true },
                { key: "card", icon: "confirmation_number", title: tr("بطاقة شحن TAXO"), hint: tr("اشحن محفظتك برمز البطاقة ثمّ فعّل الباقة"), on: Boolean(country?.features.taxo_cards_enabled) },
              ] as { key: Method; icon: string; title: string; hint: string; on: boolean }[]
            )
              .filter((m) => m.on)
              .map((m) => (
                <button
                  key={m.key}
                  type="button"
                  role="radio"
                  aria-checked={method === m.key}
                  className={method === m.key ? "pk-method on" : "pk-method"}
                  onClick={() => setMethod(m.key)}
                >
                  <Icon name={m.icon} />
                  <span className="pk-method-main">
                    <span className="pk-method-title">{m.title}</span>
                    <span className="pk-method-hint">{m.hint}</span>
                  </span>
                  <span className="pk-radio" aria-hidden="true" />
                </button>
              ))}
          </div>

          {method === "wallet" ? (
            <div className="pk-calc">
              <div>
                <span>{tr("رصيدُ المحفظة")}</span>
                <span>{money(data.wallet_balance)}</span>
              </div>
              <div>
                <span>{tr("ثمنُ الباقة")}</span>
                <span>− {money(plan.price_to_pay)}</span>
              </div>
              {Number(plan.shortfall) > 0 ? (
                <div className="pk-short" role="status">
                  <span>{tr("ينقصك")}</span>
                  <b>{money(plan.shortfall)}</b>
                </div>
              ) : null}
            </div>
          ) : null}

          {method === "cash" ? (
            <p className="pk-note">
              {tr("اذهب إلى وكيلٍ أو مكتب TAXO واذكر رقمَ هاتفك وباقة {0} كم؛ يقبض الموظّفُ الثمنَ ويفعّلها فتظهر هنا.", { 0: km(plan.km) })}
            </p>
          ) : null}

          {method === "wallet" && Number(plan.shortfall) > 0 ? (
            <button type="button" className="pk-btn pk-btn-accent pk-cta" onClick={() => navigate("/wallet/topup", { state: { amount: plan.shortfall } })}>
              {tr("اشحن الفرق {0}", { 0: `${formatAmount(plan.shortfall, currency)} ${currencyLabel(currency)}` })}
            </button>
          ) : method === "wallet" ? (
            <button type="button" className="pk-btn pk-btn-accent pk-cta" disabled={busy !== null} onClick={() => void pay()}>
              {busy === "pay" ? "…" : tr("ادفع {0} وفعّل الباقة", { 0: `${formatAmount(plan.price_to_pay, currency)} ${currencyLabel(currency)}` })}
            </button>
          ) : method === "bank" ? (
            <button
              type="button"
              className="pk-btn pk-btn-accent pk-cta"
              onClick={() => navigate("/wallet/topup", { state: { amount: Number(plan.shortfall) > 0 ? plan.shortfall : plan.price_to_pay } })}
            >
              {tr("اشحن المحفظة ثمّ فعّل الباقة")}
            </button>
          ) : method === "cliq" ? (
            <button
              type="button"
              className="pk-btn pk-btn-accent pk-cta"
              onClick={() =>
                navigate("/wallet/pay", {
                  state: {
                    methodCode: "cliq",
                    amount: plan.price_to_pay,
                    packagePlanId: plan.id,
                    packageLabel: tr("باقة {0} كم", { 0: km(plan.km) }),
                  },
                })
              }
            >
              {tr("ادفع {0} بكليك", { 0: `${formatAmount(plan.price_to_pay, currency)} ${currencyLabel(currency)}` })}
            </button>
          ) : method === "card" ? (
            <button type="button" className="pk-btn pk-btn-accent pk-cta" onClick={() => navigate("/wallet/card")}>
              {tr("أدخل رمز بطاقة الشحن")}
            </button>
          ) : null}
          {method === "wallet" ? <p className="pk-fine">{tr("لا يُخصم شيءٌ قبل أن تضغط.")}</p> : null}
        </>
      ) : null}

      {stage.kind === "success" && plan && data ? (
        <section className="pk-done">
          <span className="pk-done-mark" aria-hidden="true">
            <Icon name="check" />
          </span>
          <h2 className="pk-done-title">{tr("باقتُك جاهزة")}</h2>
          <div className="pk-done-card">
            <span className="pk-plan-km">
              <span className="pk-num">{km(plan.km)}</span> {tr("كم")}
            </span>
            {current ? <span className="pk-done-sub">{tr("تنتهي {0}", { 0: dayOf(current.expires_at) })}</span> : null}
          </div>
          <div className="pk-calc">
            <div>
              <span>{tr("دُفع من المحفظة")}</span>
              <span>{money(plan.price_to_pay)}</span>
            </div>
            <div>
              <span>{tr("رصيدُ المحفظة الآن")}</span>
              <span>{money(data.wallet_balance)}</span>
            </div>
          </div>
          <button type="button" className="pk-btn pk-btn-accent pk-cta" onClick={() => navigate("/")}>
            {tr("اطلب رحلة الآن")}
          </button>
          <button type="button" className="pk-btn pk-btn-ghost pk-cta" onClick={() => setStage({ kind: "list" })}>
            {tr("إلى باقاتي")}
          </button>
        </section>
      ) : null}
    </div>
  );
}
