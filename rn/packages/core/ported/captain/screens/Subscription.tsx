// @taxo-shim-of driver-app/src/screens/Subscription.tsx
// **بديلٌ بلا شاشة الويب**: الأصلُ شاشةٌ كاملة (وورقةُ تأكيدٍ بلبنات الويب وتنقّلٍ بالمتصفّح)، والنسخةُ الجديدة تحتاج منه **الحالَ الأربع
// ونصوصَها وصيغةَ المدّة** وحدَها — حرفاً كما في الأصل، ويقيس ذلك `rn/tools/check-ported.mjs`. والخطّافُ والورقةُ في
// `rn/apps/captain/src/account/Subscription.tsx` بالمنطق نفسِه.

import type {
  DriverSubscription,
  MySubscription,
  SubscriptionDuration,
  SubscriptionPlan,
} from "@/api/types";

import { digits, cn, formatAmount,
  DISPLAY_LOCALE, isZeroAmount, newIdempotencyKey,
} from "@/lib/utils";

import { tr } from "@/lib/i18n";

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

export function formatRange(from: string, to: string): string {
  const format = (value: string) =>
    new Date(value).toLocaleDateString(DISPLAY_LOCALE, {
      day: "numeric",
      month: "long",
    });
  return `${format(from)} – ${format(to)}`;
}
