/** الاشتراك — SPEC القسم 12/5 و8، وشكلُه من `DESIGN.md` §5.3.
 *
 * **أربع حالاتٍ لا حالتان**، وهي ما يقرأه الكبتن قبل أن يقرأ أي شيء آخر:
 *
 * | الحال | اللون | ماذا يعني |
 * |---|---|---|
 * | ساري | `--ok` | يستقبل الطلبات |
 * | ينتهي قريباً (< ٢٤ ساعة) | `--warn` | ما زال يستقبل، ويوشك ألّا يفعل |
 * | منتهٍ | `--dng` | **خارج التوزيع الآن** |
 * | لا اشتراك بعد | `--mut` | لم يبدأ أصلاً |
 *
 * والفرقُ بين «منتهٍ» و«لا اشتراك» ليس تجميلاً: الأول يعرف ما فقده والثاني
 * لا يعرف أن عليه شيئاً. والفرقُ بين «ساري» و«ينتهي قريباً» هو الفرقُ بين
 * كبتنٍ يعمل غداً وكبتنٍ يكتشف صباحاً أنه خارج التوزيع.
 *
 * **والاشتراك سؤالٌ عن الساعة لا عن عمود**: `is_active` من الخلفية يقرأ
 * `starts_at <= now < expires_at` لا حالةَ الصف وحدها — والمهمةُ الدورية
 * تعلّم المنتهي كل خمس دقائق (`subscriptions.coverage_condition`). و
 * `coverage_until` **أقصى** انتهاء لا الأحدث: من جدّد مبكراً له صفّان
 * متتاليان، وعدُّ أيام أولهما يقول له إن اشتراكه ينتهي غداً وهو مغطّى شهراً.
 *
 * **قناتان من التطبيق: المحفظة والبطاقة.** والكاش وكليك **تسجّلهما الإدارة
 * بعد قبض المال** ولا تُشترى من التطبيق أصلاً (القسم 8) — فزرٌّ لهما هنا يعد
 * بما لا يقع.
 *
 * والبطاقةُ تفتح صفحة المزود المستضافة ثم تعود إلى `/payments/card/return`
 * **على هذا التطبيق**: صار لكل تطبيق عنوانُ عودةٍ تختاره الخلفية من دور
 * الدافع، وكان العنوانُ واحداً يشير إلى تطبيق الراكب فتعيد الصفحةُ الكبتنَ
 * إلى تطبيقٍ ليس تطبيقه.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { countOf, DAYS } from "@/lib/arabic-count";

import { ApiError } from "@/api/client";
import { Stagger, StaggerItem } from "@/components/ui/Motion";
import {
  buySubscription,
  buySubscriptionWithCredit,
  getMyCommitment,
  buySubscriptionWithCard,
  getMySubscription,
  getSubscriptionHistory,
  updateDriver,
  payySubscriptionWithCliq,
} from "@/api/endpoints";
import type {
  DriverSubscription,
  MySubscription,
  SubscriptionDuration,
  SubscriptionPlan,
} from "@/api/types";
import { useNavigate } from "react-router-dom";

import { useCountryConfig, useFeature } from "@/lib/config";
import { namesEdahabiaOrCib } from "@/lib/localCards";
import { useDriver } from "@/lib/driver";
import { useSession } from "@/lib/session";
import { Button } from "@/components/ui/Button";
import { ErrorNote, Spinner } from "@/components/ui/Feedback";
import { CURRENCY_LABEL } from "@/lib/rideFormat";
import { digits, cn, formatAmount,
  DISPLAY_LOCALE, isZeroAmount, newIdempotencyKey,
} from "@/lib/utils";
import { useGoBack } from "@/lib/back"; import { tr } from "@/lib/i18n";

const DURATION_LABEL: Record<SubscriptionDuration, string> = {
  daily: tr("24 ساعة من لحظة الشراء"),
  weekly: tr("7 أيام · الأوفر للدوام الجزئي"),
  monthly: tr("30 يوماً · الأوفر للمتفرغ"),
};

export type State = "active" | "expiring" | "expired" | "none";

/** الحالُ الأربع من جوابٍ واحد — لا حقلَ لها في الخلفية فتُشتق هنا. */
export function stateOf(subscription: MySubscription | null): State {
  if (!subscription) return "none";
  if (subscription.is_active) {
    // «ينتهي قريباً» هي نفسها نافذة تنبيه القسم 8: أقل من يومٍ واحد
    return subscription.days_remaining <= 1 ? "expiring" : "active";
  }
  // فرَّقَ بين من انتهى اشتراكه ومن لم يشترِ قط: `coverage_until` يبقى
  // محفوظاً للأول
  return subscription.coverage_until ? "expired" : "none";
}

export const COPY: Record<
  State,
  { title: string; body: string; tone: string; dot: string }
> = {
  active: {
    title: tr("اشتراكك ساري"),
    body: tr("لا تجديد تلقائي — جدّد قبل انتهائه."),
    tone: "border-line",
    dot: "bg-ok",
  },
  expiring: {
    title: tr("ينتهي اشتراكك قريباً"),
    body: tr("جدّد الآن لتبقى في التوزيع."),
    tone: "border-warn",
    dot: "bg-warn",
  },
  expired: {
    title: tr("انتهى اشتراكك"),
    body: tr("أنت خارج التوزيع حتى التجديد."),
    tone: "border-danger",
    dot: "bg-danger",
  },
  none: {
    title: tr("لا اشتراك بعد"),
    body: tr("اشترك لتبدأ استقبال الطلبات."),
    tone: "border-line",
    dot: "bg-muted",
  },
};

/** **حالُ الاشتراك وأفعالُه — بيتٌ واحدٌ للشاشتين** (القائمة وC10 في `screens/t2`).
 *
 * الشراءُ مالٌ يخرج من محفظة كبتن: مفتاحُ عدم التكرار، والتأكيدُ قبل الخصم، وقنواتُه الثلاث بعللها —
 * **وشاشتان تكتبانها مرّتين تفترقان في أوّل تعديل**. فالشاشتان ترسمان، والخطّافُ يفعل. */
export function useSubscriptionScreen() {
  const goBack = useGoBack();
  const { user } = useSession();
  // القناةُ تظهر إن كان مفتاحُها مرفوعاً في دولة الكبتن — والغيابُ معطَّل
  // دائماً (القسم 4). ولا اسمَ ميزةٍ مكتوبٌ هنا إلا هذا الواحد
  const navigate = useNavigate();
  const cardEnabled = useFeature(user?.country_code, "card_enabled");
  // **حسابُ كليك لسوقه** — و`null` تعني «لم يُضبط»، فالطريقةُ تُعطَّل بعلّتها
  const cliqAlias = useCountryConfig(user?.country_code)?.cliq_alias ?? null;
  // **المفتاحُ تفاؤليٌّ ويعود عند الرفض**: يجب أن يتحرك تحت الإصبع، ولا يجوز
  // أن يبقى مرفوعاً وقد رفضت الخلفيةُ — إذنٌ بمالٍ يُقرأ من الشاشة
  const { profile, refresh: refreshDriver } = useDriver();
  const [autoRenew, setAutoRenew] = useState(false);
  const [savingRenew, setSavingRenew] = useState(false);
  useEffect(() => {
    setAutoRenew(profile?.driver.auto_renew ?? false);
  }, [profile?.driver.auto_renew]);

  const toggleRenew = useCallback(async () => {
    const next = !autoRenew;
    setAutoRenew(next);
    setSavingRenew(true);
    try {
      await updateDriver({ auto_renew: next });
      await refreshDriver();
    } catch {
      setAutoRenew(!next);
    } finally {
      setSavingRenew(false);
    }
  }, [autoRenew, refreshDriver]);
  const [subscription, setSubscription] = useState<MySubscription | null>(null);
  const [history, setHistory] = useState<DriverSubscription[]>([]);
  const [loading, setLoading] = useState(true);
  const [buying, setBuying] = useState<string | null>(null);
  // **مفتاحٌ لكلِّ خطّةٍ يعيش حتى ينجح الشراء** (§١٠٣ B/24): كان يُولَّد من الساعة مع كلِّ ضغطة، **فإعادةٌ بعد ردٍّ ضاع في شبكةٍ ضعيفة
  // كانت شراءً ثانياً من المحفظة** — والخادمُ يقفل صفَّ الكبتن فيصنع فترتين متتاليتين لا واحدة
  const buyKeys = useRef(new Map<string, string>());
  // خطوةُ تأكيدٍ قبل الخصم: ضغطةٌ واحدة تُخرج ثمانين ديناراً من محفظته،
  // و«خصمتم مني بالخطأ» تذكرةُ دعمٍ لا تُغلق بغير قيدٍ مضاد
  const [confirming, setConfirming] = useState<SubscriptionPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [mine, past] = await Promise.all([
      getMySubscription(),
      getSubscriptionHistory().catch(() => []),
    ]);
    setSubscription(mine);
    setHistory(past);
  }, []);

  useEffect(() => {
    load()
      .catch((caught) =>
        setError(
          caught instanceof ApiError ? caught.message : tr("تعذّر قراءة الاشتراك"),
        ),
      )
      .finally(() => setLoading(false));
  }, [load]);

  async function buy(planId: string) {
    setBuying(planId);
    setError(null);
    setDone(null);
    try {
      // مفتاحُ عدم التكرار من العميل (القسم 14): ضغطتان لا تشتريان شهرين — **ولا إعادةٌ بعد انقطاع**
      const key = buyKeys.current.get(planId) ?? newIdempotencyKey(`sub-${planId.slice(0, 8)}`);
      buyKeys.current.set(planId, key);
      await buySubscription(planId, key);
      buyKeys.current.delete(planId);
      await load();
      setDone(tr("تم التجديد — اشتراكك ساري ✓"));
    } catch (caught) {
      setError(
        caught instanceof ApiError ? caught.message : tr("تعذّر إتمام الشراء"),
      );
    } finally {
      setBuying(null);
    }
  }

  /** **يفتح مطالبةً يدويّةً ثمّ ينتقل إلى شاشة الدفع** — ولا اشتراكَ قبل
   *  تأكيد المشرف. */
  async function payWithCliq(planId: string) {
    setBuying(planId);
    setError(null);
    try {
      const claim = await payySubscriptionWithCliq(planId);
      navigate(`/subscription/cliq/${claim.id}`);
    } catch (caught) {
      setError(
        caught instanceof ApiError ? caught.message : tr("تعذّر فتح صفحة الدفع"),
      );
    } finally {
      setBuying(null);
    }
  }

  async function buyWithCard(planId: string) {
    setBuying(planId);
    setError(null);
    setDone(null);
    try {
      const order = await buySubscriptionWithCard(planId);
      if (!order.redirect_url) {
        // لا اشتراكَ يُنشأ قبل جواب المزود، فغيابُ الرابط ليس نصفَ شراء
        setError(tr("تعذّر فتح صفحة الدفع — جرّب مرة أخرى أو ادفع من محفظتك."));
        return;
      }
      // مغادرةٌ إلى صفحة المزود: الحسمُ يقع هناك، والعودةُ إلى
      // `/payments/card/return` على هذا التطبيق
      window.location.assign(order.redirect_url);
    } catch (caught) {
      setError(
        caught instanceof ApiError ? caught.message : tr("تعذّر فتح صفحة الدفع"),
      );
    } finally {
      setBuying(null);
    }
  }

  // **رصيدُ الاشتراك من نقاط الالتزام** (§١١٤-ب) — يُعرض زرُّه حيث الرصيدُ غيرُ صفر، **والكفايةُ تحكم بها الخلفيّة**
  const [credit, setCredit] = useState<{ amount: string; currency: string } | null>(null);
  useEffect(() => {
    getMyCommitment()
      .then((mine) => setCredit(isZeroAmount(mine.credit_balance) ? null : { amount: mine.credit_balance, currency: mine.currency }))
      .catch(() => undefined);
  }, []);

  async function buyWithCredit(planId: string) {
    setBuying(planId);
    setError(null);
    setDone(null);
    try {
      const key = buyKeys.current.get(`credit-${planId}`) ?? newIdempotencyKey(`credit-${planId.slice(0, 8)}`);
      buyKeys.current.set(`credit-${planId}`, key);
      await buySubscriptionWithCredit(planId, key);
      buyKeys.current.delete(`credit-${planId}`);
      await load();
      setCredit(null);
      setDone(tr("تم التجديد من رصيد الاشتراك ✓"));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr("تعذّر إتمام الشراء"));
    } finally {
      setBuying(null);
    }
  }

  function payFromCredit(plan: SubscriptionPlan) {
    setConfirming(null);
    void buyWithCredit(plan.id);
  }

  /** **أفعالُ ورقة التأكيد** — تُغلق الورقةَ ثمّ تنادي القناة، كما كانت في الورقة نفسِها. */
  function payFromWallet(plan: SubscriptionPlan) {
    setConfirming(null);
    void buy(plan.id);
  }

  function payByCard(plan: SubscriptionPlan) {
    setConfirming(null);
    void buyWithCard(plan.id);
  }

  function payByCliq(plan: SubscriptionPlan) {
    setConfirming(null);
    void payWithCliq(plan.id);
  }

  return {
    goBack,
    cardEnabled,
    cliqAlias,
    autoRenew,
    savingRenew,
    toggleRenew,
    subscription,
    history,
    loading,
    buying,
    confirming,
    setConfirming,
    error,
    done,
    payFromWallet,
    payByCard,
    payByCliq,
    credit,
    payFromCredit,
  };
}

export function SubscriptionScreen() {
  const {
    goBack,
    cardEnabled,
    autoRenew,
    savingRenew,
    toggleRenew,
    subscription,
    history,
    loading,
    buying,
    confirming,
    setConfirming,
    error,
    done,
    cliqAlias,
    payFromWallet,
    payByCard,
    payByCliq,
  } = useSubscriptionScreen();

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center bg-bg">
        <Spinner />
      </div>
    );
  }

  const state = stateOf(subscription);
  const copy = COPY[state];

  return (
    <div className="relative h-full bg-bg">
      <div className="scr h-full px-16 pb-nav pt-safe">
        <div className="mb-16 flex items-center gap-10">
          <button
            type="button"
            onClick={() => goBack()}
            aria-label={tr("رجوع")}
            className="pressable text-18 text-muted"
          >
            →
          </button>
          <h1 className="text-20 font-bold text-ink">{tr("الاشتراك")}</h1>
        </div>

        {/* **مفتاحُ التجديد التلقائي** (البند ١٤): موضعُه هنا لا في «الإعدادات»
            — يُقرأ معناه بجوار حالة الاشتراك وثمنِه، لا بين أصواتٍ ومظهر.
            **والنصُّ يقول ما يقع بالضبط**: من أين يُخصم، ومتى، وأنه لن يقع
            بلا رصيد — فإذنٌ بمالٍ لا يُنتزع بجملةٍ عامة. */}
        <section className="mb-16 card p-15">
          <button
            type="button"
            role="switch"
            aria-checked={autoRenew}
            aria-label={tr("التجديد التلقائي")}
            disabled={savingRenew}
            onClick={() => void toggleRenew()}
            className="pressable flex w-full items-center gap-12 text-start"
          >
            <span className="flex-1">
              <span className="block text-13.5 font-semibold text-ink">
                {tr("التجديد التلقائي")}
              </span>
              <span className="block text-11 leading-snug text-muted">
                {tr("يُخصم ثمنُ خطتك من محفظتك قبل الانتهاء بيوم. لا يقع بلا رصيدٍ كافٍ، ونُخبرك إن تعذّر.")}

              </span>
            </span>
            <span
              className={cn(
                "relative block h-27 w-46 flex-none rounded-full transition-colors",
                autoRenew ? "bg-brand" : "bg-surface-2 border border-line",
              )}
            >
              <span
                className={cn(
                  "absolute top-3 block size-21 rounded-full bg-surface transition-all",
                  autoRenew ? "start-22" : "start-3",
                )}
              />
            </span>
          </button>
        </section>

        <section
          className={cn("mb-16 rounded-18 border bg-surface p-17", copy.tone)}
        >
          <div className="mb-6 flex items-center gap-10">
            <span className={cn("block size-9 rounded-full", copy.dot)} />
            <span className="text-14 font-bold text-ink">{copy.title}</span>
          </div>
          <p className="text-12.5 leading-snug text-muted">
            {subscription?.current
              ? `${subscription.current.plan_name} · `
              : ""}
            {copy.body}
          </p>
          {subscription?.is_active ? (
            <p className="mt-6 text-12.5 font-semibold text-ink">
              {subscription.days_remaining <= 1
                ? tr("ينتهي خلال أقل من يوم")
                : tr("باقٍ {0}", { 0: countOf(subscription.days_remaining, DAYS) })}
            </p>
          ) : null}
        </section>

        <ErrorNote message={error} />
        {done ? (
          <p className="mb-12 text-12.5 font-semibold text-ok">{done}</p>
        ) : null}

        <h2 className="mb-10 mt-16 text-13 font-bold text-muted">
          {tr("الخطط المتاحة")}
        </h2>
        <div className="flex flex-col gap-10">
          {(subscription?.plans ?? []).map((plan) => (
            <button
              key={plan.id}
              type="button"
              disabled={buying !== null}
              onClick={() => setConfirming(plan)}
              className={cn(
                // ولا خطةَ «موصى بها» بإطار: الإطارُ الأبيض في هذا التطبيق
                // معناه **مختار**، وإبرازُ الأسبوعي كان افتراضاً مكتوباً في
                // الكود عن أسعارٍ تديرها الإدارة وقد تنقلب غداً
                "flex items-center gap-12 rounded-16 border bg-surface p-15 text-start",
                subscription?.current?.plan_name === plan.name
                  ? "border-ink"
                  : "border-line",
                buying !== null && "opacity-60",
              )}
            >
              <span className="flex-1">
                <span className="block text-14 font-bold text-ink">
                  {plan.name}
                  {/* الإطارُ وحده غامض: كلمةٌ تقول لماذا هذه الخطة مؤطَّرة */}
                  {subscription?.current?.plan_name === plan.name ? (
                    <span className="ms-8 text-10.5 font-semibold text-muted">
                      {tr("خطتك الحالية")}
                    </span>
                  ) : null}
                </span>
                <span className="block text-11.5 text-muted">
                  {DURATION_LABEL[plan.duration_type]}
                </span>
                {/* **اسمُ العرض وموعدُ انتهائه** — والاسمُ وحدَه بلا موعدٍ يجعل
                    الكبتنَ يؤجّل ظانّاً أن الخصمَ باقٍ (البند ٥٤). ولا يُرسم
                    شيءٌ لمن لا يستحقّ: الخلفيةُ لا ترسل له عرضاً أصلاً */}
                {/* **«استفدتَ منه من قبل» يُقال، والصمتُ لمن لم يستحقّ قطُّ**:
                    من رأى الخصمَ ثم اختفى يظنّ العرضَ انتهى أو التطبيقَ عطب،
                    ومن لم يُعرض عليه شيءٌ لا يُقال له عن عرضٍ لغيره (الفرع و). */}
                {!plan.offer_name && plan.exhausted_offer_name ? (
                  <span className="mt-4 block text-10.5 text-muted">
                    {tr("استفدتَ من «")}{plan.exhausted_offer_name}{tr("» من قبل")}
                  </span>
                ) : null}
                {plan.offer_name ? (
                  <span className="mt-4 block text-10.5 font-semibold text-ok">
                    {plan.offer_name}
                    {plan.offer_ends_at
                      ? tr(" — حتى {0}", { 0: digits(
                          new Date(plan.offer_ends_at).toLocaleDateString(DISPLAY_LOCALE,
                            { day: "numeric", month: "numeric" },
                          ),
                        ) })
                      : ""}
                  </span>
                ) : null}
              </span>
              {/* العملةُ بجانب الرقم كما في كل شاشةٍ مالية، لا سطراً تحته */}
              <span className="whitespace-nowrap text-17 font-bold text-ink">
                {/* **السعرُ المشطوب بجانب المخفَّض** — والمخفَّضُ محسوبٌ في
                    الخلفية، فلا طرحَ هنا: المالُ لا يُحسب في المتصفح (§14) */}
                {buying === plan.id ? (
                  "…"
                ) : plan.price_after_discount ? (
                  <>
                    <span className="me-6 text-12 font-medium text-muted line-through">
                      {formatAmount(plan.price, plan.currency)}
                    </span>
                    {formatAmount(plan.price_to_pay ?? plan.price_after_discount, plan.currency)}
                  </>
                ) : (
                  // **بلا عرضٍ يُرسم ما يُخصم بلا شطب** — مقرَّباً إن اشتعل التقريب (SPEC §٧٠-ج/٥)، و`price` حرفاً مطفأً
                  formatAmount(plan.price_to_pay ?? plan.price, plan.currency)
                )}{" "}
                <span className="text-11 font-medium text-muted">
                  {CURRENCY_LABEL[plan.currency]}
                </span>
              </span>
            </button>
          ))}
        </div>

        <p className="mt-14 text-11.5 leading-note text-muted">
          {cardEnabled
            ? tr("الشراء هنا من محفظتك أو ببطاقتك. والكاش وكليك تسجّلهما الإدارة بعد قبض المال — ليست من التطبيق.")
            : tr("الشراء هنا من رصيد محفظتك. والكاش وكليك تسجّلهما الإدارة بعد قبض المال — ليست من التطبيق.")}
        </p>

        {history.length > 0 ? (
          <>
            <h2 className="mb-10 mt-18 text-13 font-bold text-muted">
              {tr("اشتراكات سابقة")}
            </h2>
            <Stagger className="flex flex-col gap-8">
              {history.map((item) => (
                <StaggerItem
                  key={item.id}
                  className="flex items-center gap-10 rounded-14 border border-line bg-surface px-14 py-12"
                >
                  <span className="flex-1">
                    <span className="block text-12.5 font-semibold text-ink">
                      {item.plan_name}
                    </span>
                    <span className="block text-11 text-muted">
                      {formatRange(item.starts_at, item.expires_at)}
                    </span>
                    {/* **ما وُفِّر فعلاً لا ما قرّره العرض** (شرطُ المالك):
                        `discount_amount` هو الفرقُ بين السعر المجمَّد وما دُفع،
                        فلو حصّل المشرفُ السعرَ كاملاً بالخطأ لم يُعرض خصمٌ
                        لم يَنَله. ولا طرحَ هنا — الرقمُ يصل محسوباً */}
                    {Number(item.discount_amount) > 0 ? (
                      <span className="mt-3 block text-10.5 font-semibold text-ok">
                        {tr("وفّرتَ")}{" "}{formatAmount(item.discount_amount, item.currency)}{" "}
                        {CURRENCY_LABEL[item.currency]}
                      </span>
                    ) : null}
                  </span>
                  <span className="text-end">
                    <span className="block text-13 font-bold text-ink">
                      {formatAmount(item.amount_paid, item.currency)}{" "}
                      {CURRENCY_LABEL[item.currency]}
                    </span>
                    <span
                      className={cn(
                        "block text-10",
                        item.status === "active" ? "text-ok" : "text-muted",
                      )}
                    >
                      {item.status === "active" ? tr("ساري") : tr("منتهٍ")}
                    </span>
                  </span>
                </StaggerItem>
              ))}
            </Stagger>
          </>
        ) : null}
      </div>

      {confirming ? (
        <ConfirmSubscriptionSheet
          plan={confirming}
          buying={buying}
          cardEnabled={cardEnabled}
          cliqAlias={cliqAlias}
          onClose={() => setConfirming(null)}
          onWallet={payFromWallet}
          onCard={payByCard}
          onCliq={payByCliq}
        />
      ) : null}

    </div>
  );
}

export function formatRange(from: string, to: string): string {
  const format = (value: string) =>
    new Date(value).toLocaleDateString(DISPLAY_LOCALE, {
      day: "numeric",
      month: "long",
    });
  return `${format(from)} – ${format(to)}`;
}

/** **ورقةُ التأكيد قبل الخصم — واحدةٌ للشاشتين**: المبلغُ فيها ما يُخصم فعلاً، والقنواتُ الثلاث بعللها. */
export function ConfirmSubscriptionSheet({
  plan,
  buying,
  cardEnabled,
  cliqAlias,
  onClose,
  onWallet,
  onCard,
  onCliq,
  onPayRequest,
  gateway = null,
  manual = true,
  onBankCard,
  bankCardFloor = null,
  cardFirst = false,
  onCrypto,
  cryptoFirst = false,
  credit = null,
  onCredit,
  walletBalance = null,
  onTopUp,
}: {
  plan: SubscriptionPlan;
  buying: string | null;
  cardEnabled: boolean;
  cliqAlias: string | null;
  onClose: () => void;
  onWallet: (plan: SubscriptionPlan) => void;
  onCard: (plan: SubscriptionPlan) => void;
  onCliq: (plan: SubscriptionPlan) => void;
  /** **الدفعُ بطرق السوق** (SPEC §٧٣-هـ) — يُمرَّر حيث `payment_requests_enabled` مشتعلٌ وحدَه؛ **وغيابُه يُبقي الورقةَ كما كانت حرفاً** */
  onPayRequest?: (plan: SubscriptionPlan, methodId?: string) => void;
  /** **وسيطُ البطاقة في السوق** (§٧٦-ع/٢، المشكلة ٦) — «الدفع ببطاقة» يفتحه حيث لا بطاقةَ رحلة (`card_enabled`)؛ كان معطَّلاً
   *  «لم يُفعَّل عقد المزوّد» وChargily تحت «بتحويلٍ أو نقداً» */
  gateway?: { id: string; name: string } | null;
  /** **طريقةٌ يدويّةٌ قائمة** — وإلا لا يُعرض «بتحويلٍ أو نقداً» */
  manual?: boolean;
  /** **الدفعُ بالبطاقة المصرفية** (أمرُ المالك ٢٠٢٦-١١-١١) — يُمرَّر حيث طريقتُها معروضةٌ في سوقه؛ **وغيابُه يُبقي الورقةَ كما كانت حرفاً** */
  onBankCard?: (plan: SubscriptionPlan) => void;
  /** **سطرُ الحدّ الأدنى** — حين ثمنُ الخطة تحت أقلِّ دفعٍ بالبطاقة: يُعرض مكانَ زرّها (قرارُ المالك ٢٠٢٦-١١-١١) */
  bankCardFloor?: string | null;
  /** **البطاقةُ أوّلاً ومقترحةً مسبقاً** (ترتيبُ السوق من اللوحة) — والمحفظةُ وكليك تحتها كما هما */
  cardFirst?: boolean;
  /** **الدفعُ بالعملات الرقميّة** (MoonPay Commerce، ٢٠٢٦-١١-١٤) — يُمرَّر حيث طريقتُه معروضةٌ في سوقه؛ **وغيابُه يُبقي الورقةَ كما كانت حرفاً** */
  onCrypto?: (plan: SubscriptionPlan) => void;
  /** **وأوّلاً** حيث رتّبه المالكُ كذلك (الأردن) — وإلا تحت الطرق القائمة */
  cryptoFirst?: boolean;
  /** **رصيدُ الاشتراك** (§١١٤-ب) — غيرُ صفرٍ وحدَه يُرسم زرُّه؛ **وغيابُه يُبقي الورقةَ كما كانت حرفاً** */
  credit?: { amount: string; currency: string } | null;
  onCredit?: (plan: SubscriptionPlan) => void;
  /** **رصيدُ المحفظة و«اشحن الفرق»** (ملاحظةُ المالك ١٥/١٢، ٤) — الناقصُ من الخلفية (`plan.shortfall`)؛ **وغيابُهما يُبقي الورقةَ كما كانت** */
  walletBalance?: string | null;
  onTopUp?: (shortfall: string) => void;
}) {
  const shortfall = plan.shortfall && Number(plan.shortfall) > 0 ? plan.shortfall : null;
  const cardViaGateway = !cardEnabled && gateway !== null && onPayRequest !== undefined;
  const bankCard = !cardEnabled && !cardViaGateway && onBankCard !== undefined;
  const cryptoRow = onCrypto ? (
    <>
      <Button size="md" variant={cryptoFirst ? undefined : "secondary"} disabled={buying !== null} onClick={() => onCrypto(plan)}>
        {tr("الدفع بالعملات الرقمية")}
      </Button>
      <p className="-mt-4 text-11 leading-note text-muted">
        {tr("من محفظتك الرقميّة (USDC وغيرها) — يُفعَّل اشتراكُك فورَ اكتمال الدفع.")}
      </p>
    </>
  ) : null;
  return (
    <div
      className="absolute inset-0 z-50 animate-fadein-fast bg-dim"
      onClick={onClose}
    >
      <div
        className="absolute inset-x-0 bottom-0 animate-slideup rounded-t-24 border-t border-line bg-surface px-18 pb-24 pt-20"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 className="mb-4 text-16 font-bold text-ink">
          {tr("تأكيد شراء")}{" "}{plan.name}
        </h2>
        <p className="mb-16 text-12 leading-note text-muted">
          {tr("يُخصم المبلغ من رصيد محفظتك فوراً، ويبدأ الاشتراك من انتهاء تغطيتك الحالية إن كانت سارية.")}

        </p>
        {/* **المبلغُ هنا هو ما يُخصم فعلاً، لا سعرُ الخطة** (قِيس على
            هاتفٍ حقيقي 2026-08-19): كانت الورقةُ تعرض ١٫٥٠٠ ويُخصم ١٫٢٧٥.
            والفرقُ لصالح الكبتن، لكنها **آخرُ شاشةٍ يقرؤها قبل أن يتحرك
            المال** — ورقمٌ فيها غيرُ المخصوم يجعلها تكذب في مبلغها.
            ولم يكشفه شيء: الفحصُ على سطح المكتب نادى الـAPI مباشرةً فلم
            يفتح الورقةَ أصلاً. */}
        <div className="mb-16 rounded-14 border border-line bg-surface-2 px-14 py-12">
          <div className="flex items-baseline justify-between">
            <span className="text-12.5 text-muted">{tr("المبلغ")}</span>
            <span className="text-17 font-bold text-ink">
              {formatAmount(plan.price_to_pay ?? plan.price, plan.currency)}{" "}
              <span className="text-11 font-medium text-muted">
                {CURRENCY_LABEL[plan.currency]}
              </span>
            </span>
          </div>
          {/* والسعرُ الأصليُّ يبقى مرئياً مشطوباً: من رأى «١٫٥٠٠» في
              البطاقة ثم «١٫٢٧٥» وحدَها هنا يظنّها خطةً أخرى */}
          {plan.price_after_discount && plan.offer_name ? (
            <div className="mt-8 flex items-baseline justify-between">
              <span className="text-11 text-ok">{plan.offer_name}</span>
              <span className="text-11.5 text-muted line-through">
                {formatAmount(plan.price, plan.currency)}{" "}
                {CURRENCY_LABEL[plan.currency]}
              </span>
            </div>
          ) : null}
          {/* **رصيدُك وما ينقصك** (ملاحظةُ المالك ١٥/١٢، ٤) — قبل الضغط لا بعد الرفض، والأرقامُ كلُّها من الخلفية */}
          {walletBalance !== null ? (
            <div className="mt-8 flex items-baseline justify-between">
              <span className="text-11.5 text-muted">{tr("رصيدُ المحفظة")}</span>
              <span className="text-12 text-ink">
                <span dir="ltr">{formatAmount(walletBalance, plan.currency)}</span> {CURRENCY_LABEL[plan.currency]}
              </span>
            </div>
          ) : null}
          {shortfall ? (
            <div className="mt-6 flex items-baseline justify-between font-bold text-danger">
              <span className="text-12.5">{tr("ينقصك")}</span>
              <span className="text-13">
                <span dir="ltr">{formatAmount(shortfall, plan.currency)}</span> {CURRENCY_LABEL[plan.currency]}
              </span>
            </div>
          ) : null}
        </div>
        <div className="flex flex-col gap-9">
          {shortfall && onTopUp ? (
            <Button size="md" disabled={buying !== null} onClick={() => onTopUp(shortfall)}>
              {tr("اشحن الفرق {0} {1}", { 0: formatAmount(shortfall, plan.currency), 1: CURRENCY_LABEL[plan.currency] })}
            </Button>
          ) : null}
          {cryptoFirst ? cryptoRow : null}
          {/* **البطاقةُ أوّلاً ومقترحةً مسبقاً** حيث رتّبها المالكُ كذلك (الأردن، ٢٠٢٦-١١-١٣) — والمحفظةُ تحتها زرّاً ثانياً لا محذوفاً */}
          {cardFirst && bankCard && !bankCardFloor ? (
            <>
              <Button size="md" variant={cryptoFirst && onCrypto ? "secondary" : undefined} disabled={buying !== null} onClick={() => onBankCard?.(plan)}>
                {tr("الدفع بالبطاقة المصرفية")}
              </Button>
              <p className="-mt-4 text-11 leading-note text-muted">
                {tr("ببطاقتك البنكيّة — يُفعَّل اشتراكُك فورَ اكتمال الدفع.")}
              </p>
            </>
          ) : null}
          {credit && onCredit ? (
            <Button size="md" variant="secondary" disabled={buying !== null} onClick={() => onCredit(plan)}>
              {tr("من رصيد الاشتراك ({0})", { 0: formatAmount(credit.amount, credit.currency) })}
            </Button>
          ) : null}
          <Button
            size="md"
            variant={(cardFirst && bankCard && !bankCardFloor) || (shortfall && onTopUp) ? "secondary" : undefined}
            loading={buying !== null}
            onClick={() => onWallet(plan)}
          >
            {tr("خصم من المحفظة")}
          </Button>
          {/* **ما لا عقدَ له يُعرض معطَّلاً بعلّته لا يُخفى** (قرارُ
              المالك 2026-08-29): الإخفاءُ يجعل الكبتنَ يظنّ الطريقةَ
              **غيرَ مدعومةٍ في التطبيق** فيسأل الدعمَ عن ميزةٍ يراها في
              غيره؛ **والمعطَّلُ بعلّته يقول «قادمة» لا «غيرُ موجودة»**.
              وهي قاعدةُ شاشة الإقلاع نفسُها: **يقول ما يعرفه.** */}
          {bankCard && bankCardFloor ? (
            <p className="text-11 leading-note text-muted">{bankCardFloor}</p>
          ) : bankCard && cardFirst ? null : bankCard ? (
            <>
              <Button size="md" variant="secondary" disabled={buying !== null} onClick={() => onBankCard?.(plan)}>
                {tr("الدفع بالبطاقة المصرفية")}
              </Button>
              <p className="-mt-4 text-11 leading-note text-muted">
                {tr("ببطاقتك البنكيّة — يُفعَّل اشتراكُك فورَ اكتمال الدفع.")}
              </p>
            </>
          ) : (
          <Button
            size="md"
            variant="secondary"
            disabled={(!cardEnabled && !cardViaGateway) || buying !== null}
            onClick={() => (cardViaGateway && gateway ? onPayRequest?.(plan, gateway.id) : onCard(plan))}
          >
            {tr("الدفع ببطاقة")}
          </Button>
          )}
          {bankCard ? null : cardViaGateway && gateway ? (
            <p className="-mt-4 text-11 leading-note text-muted">
              {namesEdahabiaOrCib(plan.country_code)
                ? tr("الذهبية أو CIB عبر {0} — يُفعَّل اشتراكُك فورَ تأكيده.", { 0: gateway.name })
                : // **«الذهبية أو CIB» للجزائر وحدَها** (قرارُ المالك ٢٥/١٢)
                  tr("بطاقة بنكية عبر {0} — يُفعَّل اشتراكُك فورَ تأكيده.", { 0: gateway.name })}
            </p>
          ) : !cardEnabled ? (
            <p className="-mt-4 text-11 leading-note text-muted">
              {tr("الدفع بالبطاقة غير متاح بعد — لم يُفعَّل عقد المزوّد.")}
            </p>
          ) : null}

          {cryptoFirst ? null : cryptoRow}
          {onPayRequest && manual ? (
            <Button
              size="md"
              variant="secondary"
              disabled={buying !== null}
              onClick={() => onPayRequest(plan)}
            >
              {tr("الدفع بتحويلٍ أو نقداً")}
            </Button>
          ) : null}
          {onPayRequest ? null : (
            <>
          {/* **كليك اليدويّ** — يظهر حين يكون لسوقه حسابٌ مضبوط، ويُعطَّل
              بعلّته حين لا يكون. **ولا يُدّعى أنه بوّابةٌ آلية**: الشاشةُ
              التالية تقول إن التحصيل يدويّ. */}
          {/* **وسوقٌ بلا حسابٍ مضبوطٍ لا يُرسم له زرٌّ معطّل** (أمرُ المالك ٢٠٢٦-١١-١٧، ليبيا): يُخفى ولا يُعرض بعلّته */}
          {cliqAlias ? (
            <Button
              size="md"
              variant="secondary"
              disabled={buying !== null}
              onClick={() => onCliq(plan)}
            >
              {tr("الدفع بكليك")}
            </Button>
          ) : null}
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            className="pressable w-full py-8 text-center text-12.5 font-semibold text-muted"
          >
            {tr("تراجع")}
          </button>
        </div>
      </div>
    </div>
  );
}
