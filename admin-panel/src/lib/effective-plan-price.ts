/**
 * **سعرُ الاشتراك الفعليّ = سعرُ الخطّة بعد عرضٍ ساريٍ للجميع** (أمرُ المالك ٢١/١٢، البند ٥: «الاشتراك بسعره الفعليّ بعد التخفيض —
 * في الأردن ٤٥ لا ٦٠»). كانت الحاسبةُ تأخذ سعرَ الخطّة المكتوب (٦٠) فتُكبّر دخلَ TAXO في جدول الربح والخسارة.
 *
 * **ما يُعدّ**: عرضٌ مفعَّلٌ جمهورُه «الجميع» (`all`)، لهذه الخطّة أو لكلِّ الخطط، وفي مدّته — **وعروضُ الكابتن الجديد والعائد والمنحُ اليدويّة
 * لا تُعدّ**: هي لبعضهم لا السعرُ الذي يدفعه الكبتنُ العاديّ. والخصمُ نسبةٌ من السعر بسقفه إن كان (`money_percent` النوعُ الوحيد في الخلفيّة)،
 * ويُؤخذ أكبرُ خصمٍ إن سرى أكثرُ من عرض — **كما يختار الشراءُ للكبتن أنفعَ عرض**. والحسابُ بالألف (الفلس) لا بالكسور العشريّة.
 */
export interface PlanLike {
  id: string;
  price: string;
}

export interface OfferLike {
  plan_id: string | null;
  discount_type: string;
  discount_value: string;
  max_discount: string | null;
  starts_at: string | null;
  ends_at: string | null;
  is_active: boolean;
  audience: string;
}

const thousandths = (value: string | null | undefined) => {
  const parsed = Number(String(value ?? "").replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(parsed) ? Math.round(parsed * 1000) : 0;
};

const live = (offer: OfferLike, now: number) =>
  offer.is_active &&
  offer.audience === "all" &&
  (!offer.starts_at || Date.parse(offer.starts_at) <= now) &&
  (!offer.ends_at || Date.parse(offer.ends_at) > now);

/** **الخصمُ بالفلس** لعرضٍ واحدٍ على سعرٍ بالفلس — نوعٌ لا تعرفه الحاسبةُ ⇐ صفر (لا تخمين) */
function discountOf(offer: OfferLike, price: number): number {
  if (offer.discount_type !== "money_percent") return 0;
  const percent = Number(offer.discount_value);
  if (!Number.isFinite(percent) || percent <= 0) return 0;
  const raw = Math.round((price * Math.min(percent, 100)) / 100);
  const cap = offer.max_discount === null ? null : thousandths(offer.max_discount);
  return cap === null ? raw : Math.min(raw, cap);
}

/** **السعرُ الفعليّ نصّاً بثلاث خانات** («45.000») — وبلا عرضٍ سارٍ هو سعرُ الخطّة نفسُه */
export function effectivePlanPrice(plan: PlanLike, offers: OfferLike[], now: number = Date.now()): string {
  const price = thousandths(plan.price);
  const best = offers
    .filter((offer) => live(offer, now) && (offer.plan_id === null || offer.plan_id === plan.id))
    .reduce((max, offer) => Math.max(max, discountOf(offer, price)), 0);
  return (Math.max(price - best, 0) / 1000).toFixed(3);
}
