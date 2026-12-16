/** **بطاقةُ الاشتراك في رئيسيّة الكابتن** (أمرُ المالك ٢٠٢٦-١٢-١٦، ٢ — لوحةُ https://claude.ai/artifact/14U3b5XwESjByPmdixbwbQ «SubCard»).
 *
 * **مكانَ لافتة «سجّل قبل الإطلاق…»** بعدّادها و«الباقي على نهاية الحملة» و«فترتك المجّانية» — تحت «سيارتك» و«متجر المركبات» وبأسلوبهما،
 * **لا بشكل تنبيه**. ونافذةُ «شريك TAXO للإطلاق» باقيةٌ كما هي (`LaunchCampaignT2`)، وموعدُ الفترة المجّانيّة في صفحة الاشتراك (`useFreeUntil`).
 *
 * **ثلاثةُ أحوال**: غيرُ مشترك ⇐ بطاقةٌ تعريفيّة (سعرُ الخطّة الشهريّة، وعمولةُ الرحلة، و«اعرف الخطط») · مشتركٌ ⇐ ما بقي وتاريخُ الانتهاء و«جدِّد» ·
 * في الفترة المجّانيّة ⇐ مثلُه بعنوانها. **والبطاقةُ كلُّها زرٌّ** يفتح خطط الاشتراك.
 *
 * **لا رقمَ مكتوبٌ هنا**: السعرُ والعملةُ والخصمُ من `/subscriptions/me` (خططُ دولة الكابتن كما تراها صفحةُ الاشتراك، والمشطوبُ حيث عرضٌ حقيقيّ
 * وحدَه)، والعمولةُ من إعداد الدولة (`commission_percent`، ما يجمّده الشراء) — **فتتغيّر البطاقةُ حين تتغيّر اللوحة**. ولا حسابَ مالٍ هنا (§14).
 */

import { useEffect, useState } from "react";

import { getMyLaunchCampaign } from "@/api/endpoints";
import type { MySubscription, SubscriptionPlan } from "@/api/types";
import { tr } from "@/lib/i18n";
import { CURRENCY_LABEL } from "@/lib/rideFormat";
import { DISPLAY_LOCALE, digits, formatAmount } from "@/lib/utils";
import { Icon } from "@/taxo2";

import { countOf, DAYS, HOURS } from "@/lib/arabic-count";
import "./sub-card.css";

/** **ما بقي** — أيّامُ الخلفيّة نفسُها (`days_remaining`، كشارة «الاشتراك» في «خدماتك» — قِيس أن حسابَها هنا أعطى ٥ والشارةُ ٦)،
 *  أو ساعاتٌ في اليوم الأخير */
function remainingLine(until: string, now: number, days: number | null): string {
  const ms = Date.parse(until) - now;
  if (ms <= 0) return tr("انتهى");
  if (days !== null && days >= 1) return tr("يتبقّى {0}", { 0: countOf(days, DAYS) });
  const hours = Math.floor(ms / 3_600_000);
  return hours > 0 ? tr("يتبقّى {0}", { 0: countOf(hours, HOURS) }) : tr("ينتهي خلال أقل من ساعة");
}

/** **نهايةُ الفترة المجّانيّة** إن كان فيها الآن — من الحملة نفسِها التي كانت اللافتةُ تقرؤها (`status === "granted"`)، و`null` غيرَ ذلك */
export function useFreeUntil(): string | null {
  const [until, setUntil] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    getMyLaunchCampaign()
      .then((data) => {
        if (!alive) return;
        const end = data.enabled && data.status === "granted" ? data.grant_ends_at : null;
        setUntil(end && Date.parse(end) > Date.now() ? end : null);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return until;
}

/** **الخطّةُ الشهريّة** — وإن غابت فأوّلُ خطّةٍ مفعّلة (ترتيبُ الخلفية) */
function featured(plans: SubscriptionPlan[]): SubscriptionPlan | null {
  const live = plans.filter((row) => row.is_active);
  return live.find((row) => row.duration_type === "monthly") ?? live[0] ?? null;
}

function dateText(iso: string): string {
  // **اليومُ واسمُ الشهر** («22 ديسمبر 2026») — الأرقامُ وحدَها بشرطاتٍ تنقلب في سطرٍ عربيّ فتُقرأ «2026/12/22» (قِيس في المتصفّح)
  return digits(new Date(iso).toLocaleDateString(DISPLAY_LOCALE, { day: "numeric", month: "long", year: "numeric" }));
}

export function SubscriptionCardT2({
  subscription,
  onOpen,
}: {
  subscription: MySubscription | null;
  onOpen: () => void;
}) {
  const freeUntil = useFreeUntil();
  if (subscription === null) return null;

  // ── مشتركٌ أو في فترته المجّانيّة: حالُه باختصار و«جدِّد»
  if (subscription.is_active) {
    const ambassador = subscription.ambassador === true;
    const until = subscription.coverage_until;
    const free = !ambassador && freeUntil !== null;
    const current = subscription.current;
    const now = Date.now();
    const elapsed =
      current && until
        ? Math.min(1, Math.max(0, (now - Date.parse(current.starts_at)) / Math.max(1, Date.parse(until) - Date.parse(current.starts_at))))
        : null;
    return (
      <button type="button" className="sc-card sc-status" onClick={onOpen} data-testid="sub-card-status">
        <span className="sc-ico" aria-hidden="true">
          <Icon name={free ? "redeem" : "verified_user"} />
        </span>
        <span className="sc-main">
          <span className="sc-title">
            {ambassador ? tr("اشتراكك دائم · سفير TAXO") : free ? tr("فترتك المجّانيّة") : tr("اشتراكك ساري")}
          </span>
          {!ambassador && until ? (
            <>
              <span className="sc-line">
                {remainingLine(until, now, subscription.days_remaining)}
                {" · "}
                {free ? tr("تنتهي في {0}", { 0: dateText(until) }) : tr("ينتهي في {0}", { 0: dateText(until) })}
              </span>
              {elapsed !== null ? (
                <span className="sc-track" aria-hidden="true">
                  <span className="sc-fill" style={{ width: `${Math.round((1 - elapsed) * 100)}%` }} />
                </span>
              ) : null}
            </>
          ) : null}
        </span>
        {/* **«جدِّد» للمشترك وحدَه** — وفي الفترة المجّانيّة «اعرف الخطط»: لا شيءَ يُجدَّد فيها (موافقةُ المالك على اللوحة ١٦/١٢، ٢) */}
        {ambassador ? null : <span className="sc-renew">{free ? tr("اعرف الخطط") : tr("جدِّد")}</span>}
      </button>
    );
  }

  // ── غيرُ مشترك: البطاقةُ التعريفيّة — وبلا خطّةٍ مفعّلةٍ في دولته لا تُرسم (لا سعرَ يُخترع)
  const plan = featured(subscription.plans);
  if (plan === null) return null;
  const pay = plan.price_to_pay ?? plan.price;
  const was = plan.price_after_discount !== null ? plan.price : null;
  const monthly = plan.duration_type === "monthly";
  const percent = subscription.commission_percent == null ? null : Number(subscription.commission_percent);
  const currency = CURRENCY_LABEL[plan.currency];
  return (
    <button type="button" className="sc-card sc-promo" onClick={onOpen} data-testid="sub-card-promo">
      <span className="sc-head">
        <span className="sc-ico" aria-hidden="true">
          <Icon name="card_membership" />
        </span>
        <span className="sc-main">
          <span className="sc-eyebrow">{tr("اشتراك TAXO")}</span>
          <span className="sc-title">{tr("اشتغل وتعرف تكلفتك من أوّل الشهر")}</span>
        </span>
      </span>
      <span className="sc-price">
        {was !== null ? (
          <s className="sc-was" dir="ltr">
            {formatAmount(was, plan.currency)}
          </s>
        ) : null}
        <span className="sc-now" dir="ltr">
          {formatAmount(pay, plan.currency)}
        </span>
        <span className="sc-per">
          {currency} {monthly ? tr("شهرياً") : plan.name}
        </span>
      </span>
      <span className="sc-points">
        {percent === null ? null : (
          <span className="sc-point">
            <Icon name="check" />
            {percent > 0
              ? monthly
                ? tr("عمولة {0}% فقط على كلِّ رحلة طوال الشهر", { 0: digits(String(percent)) })
                : tr("عمولة {0}% فقط على كلِّ رحلة طوال اشتراكك", { 0: digits(String(percent)) })
              : tr("بلا عمولة على الرحلة حالياً")}
          </span>
        )}
        <span className="sc-point">
          <Icon name="check" />
          {tr("بلا رسومٍ ولا تكاليفَ أخرى")}
        </span>
        <span className="sc-point">
          <Icon name="check" />
          {tr("يبقى لك معظمُ أجرة الرحلة")}
        </span>
      </span>
      <span className="sc-cta">
        {tr("اعرف الخطط")}
        <Icon name="chevron_left" />
      </span>
    </button>
  );
}
