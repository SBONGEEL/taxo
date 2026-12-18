/** الاشتراك — TAXO 2.0 «C10» (Claude Design «Captain»)، **في الداكن المرسوم وحدَه**.
 *
 * **وجهٌ ثانٍ لا شاشةٌ ثانية**: الحالُ والخططُ والشراءُ وقنواتُه والتجديدُ التلقائيُّ من `useSubscriptionScreen`
 * (`screens/Subscription.tsx`) — **ومالٌ يخرج من محفظة كبتنٍ يمرّ بورقة التأكيد نفسِها** (`ConfirmSubscriptionSheet`) بقنواتها
 * الثلاث وعللها، كما في الشاشة القائمة: اللوحةُ ترسم الاختيارَ ثمّ الزرّ، والزرُّ يفتح التأكيدَ لا يخصم.
 *
 * **وما رسمته اللوحةُ ولم يُبنَ — بعلّته** (`design/TAXO2-DESIGN-CORRECTIONS.md` §٢٦):
 * - **«0%» و«كل أجرة تحصّلها لك كاملة»**: التصحيحاتُ §١ — «عمولة أقل بكثير من السوق» بلا نسبةٍ ولا وعدٍ مطلق.
 * - **«توفّر 6.286 د.أ»**: موازنةُ خطّةٍ بأخرى حسابُ مالٍ في الواجهة (§14) ولا حقلَ له — والخصمُ الحقيقيُّ (العرض) يُرسم في موضعه.
 * - **«الدفع من: المحفظة · بطاقة •••• 1188»**: البطاقةُ اليومَ صفحةُ المزوّد لا بطاقةٌ محفوظة — **فالدفعُ ببطاقةٍ محفوظةٍ مسارُ مالٍ
 *   جديد**؛ والقناةُ تُختار في ورقة التأكيد كما هي اليوم.
 *
 * **وما في الشاشة القائمة ولم يُرسم يبقى بلغة اللوحة**: التجديدُ التلقائيّ · سطرُ القنوات · الاشتراكاتُ السابقة.
 */

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { bankCardMethod, cardFits, cryptoMethod, digistoreOnHere, freemiusOnHere } from "@/screens/t2/CardPayT2";

import { listPaymentMethods } from "@/api/endpoints";
import type { PayMethod, SubscriptionDuration, SubscriptionPlan } from "@/api/types";
import { Spinner } from "@/components/ui/Feedback";
import { useCountryConfig } from "@/lib/config";
import { cardFirst } from "@/lib/pay-order";
import { useDriver } from "@/lib/driver";
import { CURRENCY_LABEL } from "@/lib/rideFormat";
import { DISPLAY_LOCALE, digits, formatAmount } from "@/lib/utils";
import {
  COPY,
  ConfirmSubscriptionSheet,
  formatRange,
  stateOf,
  useSubscriptionScreen,
  type State,
} from "@/screens/Subscription";

import { countDays, countHours } from "./count";
import { useFreeUntil } from "./SubscriptionCardT2";

import "@/taxo2";
import { Icon } from "@/taxo2";
import "./t2.css"; import { tr } from "@/lib/i18n";

/** مدّةُ الخطة **كما كتبتها اللوحة** (C10). */
const DURATION_T2: Record<SubscriptionDuration, string> = {
  daily: tr("24 ساعة من لحظة الشراء"),
  weekly: tr("7 أيام"),
  monthly: tr("30 يوماً"),
};

/** **سطرُ الخطّة تحت اسمها** — مدّتُها، ثمّ عرضُها باسمه وموعده، أو ما استنفده منه (البند ٥٤). **بيتٌ واحدٌ لـC10 وC32**
 *  («عرض الباقات» قيد المراجعة): الخطّةُ نفسُها تُقال بالكلمات نفسِها في الصفحتين. **ومن لا يستحقّ لا يُقال له شيء.** */
export function planSubLine(row: SubscriptionPlan): string {
  const offer = row.offer_name
    ? ` · ${row.offer_name}${
        row.offer_ends_at
          ? tr(" — حتى {0}", { 0: digits(
              new Date(row.offer_ends_at).toLocaleDateString(DISPLAY_LOCALE, {
                day: "numeric",
                month: "numeric",
              }),
            ) })
          : ""
      }`
    : row.exhausted_offer_name
      ? tr(" · استفدتَ من «{0}» من قبل", { 0: row.exhausted_offer_name })
      : "";
  return `${DURATION_T2[row.duration_type]}${offer}`;
}

const CHIP: Record<State, { text: string; tone: string }> = {
  active: { text: tr("ساري"), tone: "ok" },
  expiring: { text: tr("ينتهي قريباً"), tone: "warn" },
  expired: { text: tr("منتهٍ"), tone: "danger" },
  none: { text: tr("لا اشتراك"), tone: "" },
};

/** «أسبوعي» ← «الأسبوعي» — والاسمُ المعرَّفُ يبقى كما هو، **واسمٌ لا يبدأ بحرفٍ عربيّ لا يُعرَّف** (§٧٦-ع/٢، المشكلة ٨): كان
 *  «اشترك بالTAXO X1». */
function definite(name: string): string {
  if (!/^[\u0600-\u06FF]/.test(name)) return name;
  return name.startsWith("ال") ? name : tr("ال{0}", { 0: name });
}

/** **ما بقي حتى نهاية التغطية** — وقتٌ لا مال، ومن `coverage_until` (أقصى انتهاءٍ لا الأحدث) كما في الشاشة القائمة. */
function remainingLine(until: string, now: number): string {
  const ms = new Date(until).getTime() - now;
  if (ms <= 0) return tr("انتهى");
  const totalHours = Math.floor(ms / 3_600_000);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days === 0 && hours === 0) return tr("ينتهي خلال أقل من ساعة");
  if (days === 0) return tr("باقٍ {0}", { 0: countHours(hours) });
  if (hours === 0) return tr("باقٍ {0}", { 0: countDays(days) });
  return tr("باقٍ {0} و{1}", { 0: countDays(days), 1: countHours(hours) });
}

/** «ينتهي الخميس 9 أكتوبر · 23:59» — يومٌ وتاريخٌ وساعةٌ بخاناتٍ لاتينية. */
function endsLine(until: string): string {
  const date = new Date(until);
  const day = date.toLocaleDateString(DISPLAY_LOCALE, { weekday: "long" });
  const dm = date.toLocaleDateString(DISPLAY_LOCALE, {
    day: "numeric",
    month: "long",
  });
  const time = date.toLocaleTimeString(DISPLAY_LOCALE, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return tr("ينتهي {0} {1} · {2}", { 0: day, 1: dm, 2: time });
}

export function SubscriptionT2Screen() {
  const s = useSubscriptionScreen();
  // **«سفير TAXO»**: اشتراكٌ دائم — لا عدّادَ ولا خططَ ولا تجديد (SPEC §١١١-د/٤)
  const ambassador = s.subscription?.ambassador === true;
  const freeUntil = useFreeUntil();
  const navigate = useNavigate();
  const { profile } = useDriver();
  // **نظامُ الدفع الجديد** (SPEC §٧٣-هـ) — خيارٌ في ورقة التأكيد حيث مفتاحُه مشتعلٌ وحدَه
  // **ودفعُ الاشتراك عبر Dpay** (أمرُ المالك ٢٠٢٦-١١-١٧) — بمفتاحه ونظامُ الدفع العامُّ مطفأٌ في سوقه. **ولا شرطَ بالدولة**: الطرقُ تقول
  // نفسَها — وسائلُ الدينار (ليبيا) تُعرض كوسيط السوق (أوّلُها بترتيب اللوحة زرُّ «الدفع عبر Dpay»)، **وطريقةُ البطاقة الدوليّة بعملة خصمٍ
  // أخرى** (الأردن) تُعرض بزرّ البطاقة المصرفية أدناه
  const subFeatures = useCountryConfig(profile?.user?.country_code)?.features;
  const dpaySub = subFeatures?.dpay_subscription_enabled === true;
  // **وكليك الأردن اليدويّ** (أمرُ المالك ١٨/١٢) — بمفتاحه من اللوحة ونظامُ الدفع العامُّ مطفأٌ في الأردن: يُعرض لكلِّ الخطط طريقةً يدويّة،
  // يحوّل الكبتن ويرفع الإيصالَ ورقمَ المرجع، ويُفعَّل اشتراكُه حين يعتمده موظّفٌ ماليّ
  const cliqPay = subFeatures?.cliq_pay_enabled === true;
  const payRequests = subFeatures?.payment_requests_enabled === true || dpaySub || cliqPay;
  // **طرقُ دفع الاشتراك في السوق** (§٧٦-ع/٢، المشكلة ٦): البطاقةُ عبر Chargily تُفتح من «الدفع ببطاقة» لا من «بتحويلٍ أو نقداً»،
  // والتحويلُ والنقدُ لا يُعرضان إلا إن وُجدت طريقةٌ يدويّة
  const [methods, setMethods] = useState<PayMethod[] | null>(null);
  useEffect(() => {
    if (!payRequests) return;
    let alive = true;
    listPaymentMethods("subscription")
      .then((body) => alive && setMethods(body.methods))
      .catch(() => alive && setMethods([]));
    return () => {
      alive = false;
    };
  }, [payRequests]);
  // **وطريقةُ البطاقة المصرفية ليست «وسيطَ السوق»** — لها زرُّها في الورقة؛ فلا تُقرأ هنا بديلاً عن Chargily
  // **والعملاتُ الرقميّةُ ليست «وسيطَ السوق» أيضاً** — لها زرُّها
  const gatewayMethod = methods?.find((row) => row.gateway && !row.charge_currency && !row.crypto) ?? null;
  // **الدفعُ بالبطاقة المصرفية** (أمرُ المالك ٢٠٢٦-١١-١١) — بمفتاحه الخاصّ في سوقه، **ونظامُ الدفع العامُّ مطفأٌ فيه** (الأردن)
  // **ومعه Whop** (٢٠٢٦-١١-١٣) — أيُّ وسيطِ بطاقةٍ مشتعلٌ في السوق؛ والطريقةُ نفسُها تُقرأ من القائمة لا من المفتاح
  const bankCardFeatures = useCountryConfig(profile?.user?.country_code)?.features;
  // **ترتيبُ السوق** (أمرُ المالك ٢٠٢٦-١١-١٣) — البطاقةُ أوّلاً في الأردن
  const countryOrder = useCountryConfig(profile?.user?.country_code)?.payment_method_order;
  // **وDigistore24 بمفتاح نسخته** (أمرُ المالك ٢٠٢٦-١١-٢٣) — الموقعُ بمفتاحه، ونسخةُ Play بمفتاحها المستقلّ
  const digistoreOn = digistoreOnHere(bankCardFeatures);
  // **وFreemius** (أمرُ المالك ٢٠٢٦-١١-٢٦) — البوّابةُ الاحتياطيّة، لنسخة الموقع وحدَها
  const freemiusOn = freemiusOnHere(bankCardFeatures);
  const bankCardOn = bankCardFeatures?.nowpay_card_enabled === true || bankCardFeatures?.whop_card_enabled === true ||
    bankCardFeatures?.polar_card_enabled === true || dpaySub || digistoreOn || freemiusOn;
  const [bankCard, setBankCard] = useState<PayMethod | null>(null);
  useEffect(() => {
    if (!bankCardOn) return;
    let alive = true;
    listPaymentMethods("subscription")
      .then((body) => alive && setBankCard(bankCardMethod(body.methods, digistoreOn, freemiusOn)))
      .catch(() => alive && setBankCard(null));
    return () => {
      alive = false;
    };
  }, [bankCardOn, digistoreOn, freemiusOn]);
  // **الدفعُ بالعملات الرقميّة** (MoonPay Commerce، أمرُ المالك ٢٠٢٦-١١-١٤) — بمفتاحه في سوقه، وأوّلاً حيث رتّبه المالك
  const cryptoOn = bankCardFeatures?.moonpay_driver_enabled === true;
  const cryptoOnTop = useCountryConfig(profile?.user?.country_code)?.crypto_first === true;
  const [crypto, setCrypto] = useState<PayMethod | null>(null);
  useEffect(() => {
    if (!cryptoOn) return;
    let alive = true;
    listPaymentMethods("subscription")
      .then((body) => alive && setCrypto(cryptoMethod(body.methods)))
      .catch(() => alive && setCrypto(null));
    return () => {
      alive = false;
    };
  }, [cryptoOn]);
  const gatewayName = gatewayMethod?.gateway_name ?? "Chargily";
  const hasManual = methods === null || methods.some((row) => !row.gateway && row.kind !== "purchase_code");
  const plans = s.subscription?.plans ?? [];
  const currentName = s.subscription?.current?.plan_name ?? null;

  if (s.loading) {
    return (
      <div className="t2 t2-sub t2-sub-loading">
        <Spinner />
      </div>
    );
  }

  const state = stateOf(s.subscription);
  const copy = COPY[state];
  const chip = CHIP[state];
  const current = s.subscription?.current ?? null;
  const until = s.subscription?.coverage_until ?? null;
  const now = Date.now();
  // **الشريطُ ما مضى من الفترة الحالية** — وقتٌ من بدايتها إلى نهايتها، لا مال
  const elapsed =
    current && s.subscription?.is_active
      ? Math.min(
          1,
          Math.max(
            0,
            (now - new Date(current.starts_at).getTime()) /
              (new Date(current.expires_at).getTime() -
                new Date(current.starts_at).getTime()),
          ),
        )
      : null;
  return (
    <div className="t2 t2-sub">
      <div className="t2-sub-scroll scr">
        <div className="t2-head">
          <button
            type="button"
            className="t2-back"
            aria-label={tr("رجوع")}
            onClick={() => s.goBack()}
          >
            <Icon name="arrow_forward" />
          </button>
          <h1 className="t2-title">{tr("الاشتراك")}</h1>
        </div>

        {/* بطاقةُ الحال: الخطّةُ وحالُها وما بقي ومتى ينتهي — وحالُ «منتهٍ» و«لا اشتراك» بنصّ الشاشة القائمة */}
        <div className="t2-sub-now">
          {/* **«اشتراكي الحالي»** (أمرُ المالك ١٥/١٢، ٧د) — عنوانُ البطاقة كما في اللوحة */}
          {s.subscription?.is_active && current && !ambassador ? (
            <span className="t2-sub-now-label">{tr("اشتراكي الحالي")}</span>
          ) : null}
          <div className="t2-sub-now-top">
            <span className="t2-sub-now-name">
              {ambassador
                ? tr("سفير TAXO")
                : s.subscription?.is_active && current
                ? current.plan_name
                : copy.title}
            </span>
            <span className={ambassador ? "t2-chip ok" : chip.tone ? `t2-chip ${chip.tone}` : "t2-chip"}>
              {ambassador ? tr("دائم") : chip.text}
            </span>
          </div>
          {ambassador ? (
            <div className="t2-sub-now-left">{tr("اشتراكُك دائمٌ لا ينتهي — لا تجديدَ ولا دفع.")}</div>
          ) : s.subscription?.is_active && until ? (
            <>
              <div className="t2-sub-now-left">{remainingLine(until, now)}</div>
              {elapsed !== null ? (
                <div className="t2-sub-track" aria-hidden="true">
                  <div
                    className="t2-sub-fill"
                    style={{ width: `${Math.round(elapsed * 100)}%` }}
                  />
                </div>
              ) : null}
              <div className="t2-sub-now-end">{endsLine(until)}</div>
              {/* **معلومةُ الفترة المجّانيّة لا تضيع** (أمرُ المالك ١٦/١٢، ٢) — كانت في لافتة الرئيسيّة التي أُزيلت */}
              {freeUntil ? (
                <div className="t2-sub-now-end" data-testid="sub-free-until">
                  {tr("فترتك المجّانية حتى {0}", {
                    0: digits(new Date(freeUntil).toLocaleDateString(DISPLAY_LOCALE)),
                  })}
                </div>
              ) : null}
            </>
          ) : (
            <div className="t2-sub-now-left muted">{copy.body}</div>
          )}
        </div>

        {/* **العمولة بنصّ التصحيحات §١** — بلا نسبةٍ ولا وعدٍ مطلق */}
        <div className="t2-sub-perk">
          <span>
            <b>{tr("عمولة")}</b>{" "}{tr("أقل بكثير من السوق")}
          </span>
        </div>

        {ambassador ? null : (<>
        {/* **بطاقاتُ الخطط بزرٍّ لكلٍّ منها** (أمرُ المالك ١٥/١٢، ٧ وملاحظتُه ٣ — لوحةُ CaptainPlans المعتمدة): الاسمُ والمدّةُ وما تشمله
            والسعر، **والعرضُ مشطوباً بجانب المخفَّض ونسبةِ التوفير وموعدِ انتهائه** — كلُّها من الخلفية واللوحة، لا رقمَ هنا مكتوب. والزرُّ
            يفتح ورقةَ التأكيد لا يخصم */}
        <div className="t2-section">{s.subscription?.is_active ? tr("جدِّد أو غيّر خطّتك") : tr("اختر خطّتك")}</div>
        <div className="t2-sub-cards">
          {plans.map((row) => {
            const isCurrent = currentName === row.name;
            const offered = row.price_after_discount !== null && row.offer_name !== null;
            return (
              <div key={row.id} className={offered ? "t2-sub-card offer" : "t2-sub-card"}>
                {offered && row.offer_saving_percent ? (
                  <span className="t2-sub-card-badge">
                    {tr("عرضٌ لك · وفّر {0}٪", { 0: digits(String(row.offer_saving_percent)) })}
                  </span>
                ) : null}
                <div className="t2-sub-card-top">
                  <span className="t2-sub-card-id">
                    <span className="t2-sub-card-name">
                      {row.name}
                      {isCurrent ? <span className="t2-sub-current">{tr("الحالية")}</span> : null}
                    </span>
                    <span className="t2-sub-card-days">{DURATION_T2[row.duration_type]}</span>
                  </span>
                  <span className="t2-sub-card-price">
                    {/* **ولا شطبَ بلا عرض**: `price_after_discount` للعرض الحقيقيّ وحدَه، **والمرسومُ ما يُخصم** (`price_to_pay`، SPEC §٧٠-ج/٥) */}
                    {offered ? (
                      <span className="t2-sub-was">
                        <span dir="ltr">{formatAmount(row.price, row.currency)}</span> {CURRENCY_LABEL[row.currency]}
                      </span>
                    ) : null}
                    <span className="t2-sub-card-now">
                      <span dir="ltr">{formatAmount(row.price_to_pay ?? row.price, row.currency)}</span>{" "}
                      <span className="t2-sub-cur">{CURRENCY_LABEL[row.currency]}</span>
                    </span>
                  </span>
                </div>
                <span className="t2-sub-card-incl">{tr("تستقبل الطلباتِ طوال المدّة · رحلاتٌ بلا حدّ")}</span>
                {offered ? (
                  <span className="t2-sub-card-offer">
                    {row.offer_ends_at
                      ? tr("{0} — حتى {1}", {
                          0: row.offer_name ?? "",
                          1: new Date(row.offer_ends_at).toLocaleDateString(DISPLAY_LOCALE, { weekday: "long", day: "numeric", month: "long" }),
                        })
                      : row.offer_name}
                  </span>
                ) : row.exhausted_offer_name ? (
                  <span className="t2-sub-card-days">{tr("استفدتَ من «{0}» من قبل", { 0: row.exhausted_offer_name })}</span>
                ) : null}
                <button
                  type="button"
                  className={isCurrent || offered ? "t2-sub-card-cta accent" : "t2-sub-card-cta"}
                  disabled={s.buying !== null}
                  onClick={() => s.setConfirming(row)}
                >
                  {s.buying === row.id
                    ? "…"
                    : isCurrent && s.subscription?.is_active
                      ? tr("جدِّد {0}", { 0: definite(row.name) })
                      : tr("اشترك في {0}", { 0: definite(row.name) })}
                </button>
              </div>
            );
          })}
        </div>
        {s.subscription?.is_active && current ? (
          <p className="t2-sub-after">{tr("يبدأ بعد انتهاء اشتراكك الحالي، فلا يضيع منه شيء.")}</p>
        ) : null}

        {s.error ? (
          <p className="t2-note danger">
            <Icon name="error" />
            {s.error}
          </p>
        ) : null}
        {s.done ? <p className="t2-sub-done">{s.done}</p> : null}

        {/* ── ما في الشاشة القائمة ولم يُرسم: التجديدُ التلقائيّ، والقنوات، والسجلّ ── */}
        <button
          type="button"
          role="switch"
          aria-checked={s.autoRenew}
          aria-label={tr("التجديد التلقائي")}
          disabled={s.savingRenew}
          className="t2-sub-renew"
          onClick={() => void s.toggleRenew()}
        >
          <span className="t2-sub-renew-main">
            <span className="t2-sub-renew-title">{tr("التجديد التلقائي")}</span>
            <span className="t2-sub-renew-hint">
              {tr("يُخصم ثمنُ خطتك من محفظتك قبل الانتهاء بيوم. لا يقع بلا رصيدٍ كافٍ، ونُخبرك إن تعذّر.")}

            </span>
          </span>
          <span
            className={s.autoRenew ? "t2-switch on" : "t2-switch"}
            aria-hidden="true"
          >
            <span className="t2-switch-knob" />
          </span>
        </button>

        <p className="t2-sub-fine">
          {payRequests && gatewayMethod && hasManual
            ? tr("الشراء هنا من محفظتك، أو بالبطاقة عبر {0} ويُفعَّل فورَ تأكيده، أو بتحويلٍ أو نقداً ويُفعَّل بعد اعتماد فريق المالية.", { 0: gatewayName })
            : payRequests && gatewayMethod
            ? tr("الشراء هنا من محفظتك، أو بالبطاقة عبر {0} ويُفعَّل فورَ تأكيده.", { 0: gatewayName })
            : (payRequests && hasManual) || (!s.cardEnabled && !s.cliqAlias)
            ?tr("الشراء هنا من محفظتك، أو بتحويلٍ أو نقداً بطرق سوقك — ويُفعَّل بعد أن يعتمد فريقُ المالية دفعتَك.")
            : s.cardEnabled && !s.cliqAlias
            ? tr("الشراء هنا من محفظتك أو ببطاقتك. والكاش تسجّله الإدارة بعد قبضه — ليس من التطبيق.")
            : s.cardEnabled
            ? tr("الشراء هنا من محفظتك أو ببطاقتك. والكاش وكليك تسجّلهما الإدارة بعد قبض المال — ليست من التطبيق.")
            : tr("الشراء هنا من رصيد محفظتك. والكاش وكليك تسجّلهما الإدارة بعد قبض المال — ليست من التطبيق.")}
        </p>
        </>)}

        {s.history.length > 0 ? (
          <>
            <div className="t2-section">{tr("اشتراكات سابقة")}</div>
            <div className="t2-list">
              {s.history.map((item) => (
                <div key={item.id} className="t2-row t2-sub-past">
                  <span className="t2-row-main">
                    <span className="t2-row-title">{item.plan_name}</span>
                    <span className="t2-row-body">
                      {formatRange(item.starts_at, item.expires_at)}
                    </span>
                    {/* **ما وُفِّر فعلاً** — `discount_amount` كما يصل، ولا طرح */}
                    {Number(item.discount_amount) > 0 ? (
                      <span className="t2-sub-saved">
                        {tr("وفّرتَ")}{" "}{formatAmount(item.discount_amount, item.currency)}{" "}
                        {CURRENCY_LABEL[item.currency]}
                      </span>
                    ) : null}
                  </span>
                  <span className="t2-sub-past-end">
                    <span className="t2-sub-past-amount">
                      {formatAmount(item.amount_paid, item.currency)} {CURRENCY_LABEL[item.currency]}
                    </span>
                    <span
                      className={
                        item.status === "active" ? "t2-chip ok" : "t2-chip"
                      }
                    >
                      {item.status === "active" ? tr("ساري") : tr("منتهٍ")}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </>
        ) : null}
      </div>

      {/* **لا ذيلَ بزرٍّ واحد بعد اليوم** — لكلِّ خطّةٍ زرُّها في بطاقتها (ملاحظةُ المالك ١٥/١٢، ٣) */}

      {s.confirming ? (
        // **ورقةُ التأكيد نفسُها** — بألوان الهوية عبر جسر الألوان القائمة (`.t2-legacy`)
        <div className="t2-legacy t2-sub-sheet">
          <ConfirmSubscriptionSheet
            plan={s.confirming}
            buying={s.buying}
            cardEnabled={s.cardEnabled}
            cliqAlias={s.cliqAlias}
            gateway={gatewayMethod ? { id: gatewayMethod.id, name: gatewayName } : null}
            manual={hasManual}
            onClose={() => s.setConfirming(null)}
            onWallet={s.payFromWallet}
            onCard={s.payByCard}
            onCliq={s.payByCliq}
            credit={s.credit}
            onCredit={s.payFromCredit}
            walletBalance={s.subscription?.wallet_balance ?? null}
            onTopUp={(shortfall) =>
              // **«اشحن الفرق»** (ملاحظةُ المالك ١٥/١٢، ٤) — بطرق السوق والمبلغُ مملوءٌ حيث بابُها مشتعل، وإلا صفحةُ المحفظة بأبواب شحنها
              payRequests ? navigate("/wallet/pay", { state: { amount: shortfall } }) : navigate("/wallet")
            }
            bankCardFloor={
              // **أقلُّ دفعٍ بالبطاقة** (قرارُ المالك ٢٠٢٦-١١-١١) — خطّةٌ ثمنُها تحته لا زرَّ بطاقةٍ لها، ويُقال لماذا
              bankCard?.min_amount != null &&
              Number(s.confirming.price_to_pay ?? s.confirming.price) < Number(bankCard.min_amount)
                ? s.cliqAlias
                  ? tr("أقلُّ دفعٍ بالبطاقة {0} {1} — للمبالغ الأصغر ادفع بكليك.", { 0: formatAmount(bankCard.min_amount, s.confirming.currency), 1: CURRENCY_LABEL[s.confirming.currency] })
                  : tr("أقلُّ دفعٍ بالبطاقة {0} {1}.", { 0: formatAmount(bankCard.min_amount, s.confirming.currency), 1: CURRENCY_LABEL[s.confirming.currency] })
                : null
            }
            cardFirst={cardFirst(bankCardFeatures ? countryOrder : null)}
            cryptoFirst={cryptoOnTop}
            onCrypto={
              crypto
                ? (chosen) =>
                    navigate("/wallet/card-pay", {
                      state: {
                        purpose: "subscription",
                        crypto: true,
                        planId: chosen.id,
                        planName: chosen.name,
                        amount: chosen.price_to_pay ?? chosen.price,
                      },
                    })
                : undefined
            }
            onBankCard={
              // **حارسُ السعر** (قرارُ المالك ٢٠٢٦-١١-٢٣) — طريقةٌ بمبالغَ ثابتة: الزرُّ لخطّةٍ يساوي ما يدفعه الكبتنُ الآن أحدَها وحدَها
              bankCard && cardFits(bankCard, s.confirming.price_to_pay ?? s.confirming.price)
                ? (chosen) =>
                    navigate("/wallet/card-pay", {
                      state: {
                        purpose: "subscription",
                        planId: chosen.id,
                        planName: chosen.name,
                        amount: chosen.price_to_pay ?? chosen.price,
                      },
                    })
                : undefined
            }
            onPayRequest={
              payRequests
                ? (chosen, methodId) =>
                    navigate("/wallet/pay", {
                      state: {
                        purpose: "subscription",
                        planId: chosen.id,
                        planName: chosen.name,
                        amount: chosen.price_to_pay ?? chosen.price,
                        methodId,
                      },
                    })
                : undefined
            }
          />
        </div>
      ) : null}
    </div>
  );
}
