/** أسماءُ الحالات ونغماتُها — **بيتٌ واحدٌ لكلِّ تعداد** (2026-09-02).
 *
 * **العلّةُ مقيسةٌ في هذه الشجرة لا مفترضة**: `METHOD_LABEL` كان **مكتوباً
 * ثلاث مرّات** (المدفوعات · الرحلات · الاشتراكات) **وافترق فعلاً** — «كوبون»
 * في واحدة و«خصم كوبون» في الأخرى للقيمة نفسِها. وهو الشكلُ الثامن يُصنع
 * بيد: **موضعان ينشران الشيءَ نفسَه، وكلٌّ صحيحٌ منفرداً**.
 *
 * **وما جعله يستحقّ البيتَ الآن**: الملفُّ الشخصيُّ (§37) يعرض رحلاتِ الشخص
 * ودفعاتِه واشتراكَه ورسومَه في درجٍ واحد — **فنسخةٌ رابعةٌ كانت ستُولد**،
 * وتُفتح إلى جانبِ الأصل في الشاشة نفسِها فيُقرأ الاختلافُ عطباً في البيانات.
 *
 * **ولا نغمةَ تُخترع هنا**: خمسُ نغماتٍ في `DESIGN.md` §2.6، و`Badge` يأخذ
 * النغمةَ لا الحالة.
 *
 * ## وما لا يسكن هنا
 *
 * **ما ليس ترجمةَ تعداد**: `coverage()` في شاشة الاشتراكات تقرأ الساعةَ
 * وتقرّر — **وهي حسبةٌ لا اسم**، وموضعُها حيث تُقرأ. و`DURATION_DAYS` ثوابتُ
 * خلفيةٍ لا أسماءُ عرض.
 */

import type {
  CardShopPaymentMode,
  GatewayFeeBearer,
  PaymentProviderKind,
  PaymentRequestPurpose,
  PaymentRequestStatus,
  TaxoCardBatchStatus,
  TaxoCardStatus,
  WithdrawalMethod,
} from "@/api/types";
import type { Tone } from "@/components/ui/Badge";
import type {
  AdminUnconfirmedState,
  CancellationChargeStatus,
  SearchKind,
  TopupStatus,
  PaymentMethod,
  PaymentStatus,
  RideStatus,
  RoundingMode,
  SubscriptionDurationType,
  WalletTransactionType,
} from "@/api/types";

// ─────────────────────────────────────────────── الرحلة

export const RIDE_STATUS_LABEL: Record<RideStatus, string> = {
  requested: "مطلوبة",
  searching: "يُبحث عن سائق",
  accepted: "مقبولة",
  arrived: "وصل السائق",
  at_stop: "وقوفٌ عند محطة",
  in_progress: "جارية",
  completed: "مكتملة",
  cancelled_by_rider: "ألغاها الراكب",
  cancelled_by_driver: "ألغاها السائق",
  no_driver_found: "لم يُوجد سائق",
};

/** نغماتُ الحالات من `DESIGN.md` §2.6 — لا اجتهادَ في اللون. */
export const RIDE_STATUS_TONE: Record<RideStatus, Tone> = {
  requested: "warn",
  searching: "warn",
  accepted: "warn",
  arrived: "warn",
  at_stop: "warn",
  in_progress: "warn",
  completed: "ok",
  cancelled_by_rider: "danger",
  cancelled_by_driver: "danger",
  no_driver_found: "muted",
};

// ─────────────────────────────────────────────── الدفع

/** **الخريطةُ شاملةٌ للتعداد** فلا تظهر سلسلةٌ خام في شاشة — ولو كانت القيمةُ
 *  لا تقع في هذا السياق (لا تُشترى باقةٌ بكوبون). */
export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: "كاش",
  cliq: "كليك",
  card: "بطاقة",
  wallet: "محفظة",
  promo: "خصم كوبون",
  share: "خصم مشاركة",
  // **المشوارُ الثابت** (§٦٣-ج/٦) — مالُ الراكب دفعه مقدّماً مع اشتراكه، تكتبه المنصّةُ لكلِّ رحلةٍ تكتمل
  commute: "اشتراك المشوار",
  // **رصيدُ الاشتراك من نقاط الالتزام** (§١١٤-ب) — يدفع اشتراك TAXO وحدَه
  subscription_credit: "رصيد الاشتراك",
};

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  pending: "بانتظار التأكيد",
  confirmed: "مؤكَّدة",
  failed: "فاشلة",
  disputed: "متنازَعٌ عليها",
  refunded: "مردودة",
  // **بدّل الراكبُ طريقتَها** (§٦٤-ز) — صفٌّ باقٍ لا مالٌ ضاع، والجديدةُ صفٌّ تحته بقناتها
  voided: "بُدِّلت طريقتُها",
};

export const PAYMENT_STATUS_TONE: Record<PaymentStatus, Tone> = {
  pending: "warn",
  confirmed: "ok",
  failed: "danger",
  disputed: "danger",
  refunded: "muted",
  voided: "muted",
};

/** **حالُ الصفّ في «المدفوعات غير المؤكدة»** — أسماءُ التصميم حرفاً (`design/PAYMENTS-UNCONFIRMED.md` §٥)، **خمسٌ من ستّ**:
 *  «رحلةٌ لم تُنهَ» لا تقع (الإنهاءُ الآليُّ لم يُبنَ، SPEC §٦٤-ز). */
export const UNCONFIRMED_STATE_LABEL: Record<AdminUnconfirmedState, string> = {
  awaiting_captain: "بانتظار الكابتن",
  awaiting_rider: "بانتظار الراكب",
  cliq_no_reference: "كليك بلا مرجع",
  disputed: "نزاع",
  auto_confirmed_objected: "مُتمٌّ آلياً ومعترَضٌ عليه",
};

/** **ونغمتُه** — النزاعُ والاعتراضُ حكمٌ ينتظر بالأحمر، والانتظارُ بالكهرمان. */
export const UNCONFIRMED_STATE_TONE: Record<AdminUnconfirmedState, Tone> = {
  awaiting_captain: "warn",
  awaiting_rider: "warn",
  cliq_no_reference: "warn",
  disputed: "danger",
  auto_confirmed_objected: "danger",
};

// ─────────────────────────────────────────────── الدفتر

/** أنواعُ قيود الدفتر — **بمرآةِ التعداد لا `Record<string, string>`**:
 *  الشكلُ الفضفاضُ يمرّر نوعاً جديداً بلا ترجمةٍ فيُعرض خاماً. */
export const WALLET_TX_LABEL: Record<WalletTransactionType, string> = {
  topup: "شحن",
  ride_payment: "دفع رحلة",
  ride_earning: "أرباح رحلة",
  commission: "عمولة",
  transfer_in: "تحويل وارد",
  transfer_out: "تحويل صادر",
  withdrawal: "سحب",
  refund: "استرداد",
  subscription_payment: "اشتراك",
  adjustment: "تسوية",
  // **تُسمّى بما يفهمه المشرفُ لا بترجمة المفتاح** (قرارُ المالك 2026-09-07):
  // من يقرأ الدفترَ يسأل «ماذا جرى لهذا المال؟» لا «ما اسمُ العمود؟».
  //
  // **والأزواجُ تُسمّى بجهتها**: البقشيشُ والإلغاءُ والسلفةُ **قيدان متقابلان
  // بين طرفين** — واسمٌ واحدٌ لهما يجعل المشرفَ يقرأ الخصمَ إضافةً.
  tip: "بقشيش مقبوض",
  tip_payment: "بقشيش مدفوع",
  cancellation_fee: "رسم إلغاء مستحقّ",
  cancellation_compensation: "تعويض إلغاء",
  advance: "سلفة مصروفة",
  advance_repayment: "سداد سلفة",
  skin_purchase: "شراء زينة مركبة",
  referral_bonus: "حافز إحالة",
  // **الحجزُ المضمون** (§٦٣-ج/٣) — **يُسمّى بجهته** كالأزواج أعلاه: حفظٌ من الراكب، ووصولٌ للكبتن، وردٌّ، وغرامةٌ وتعويضُها
  guarantee_hold: "رسم ضمان محفوظ",
  guarantee_fee: "رسم ضمان للكابتن",
  guarantee_refund: "ردّ رسم الضمان",
  guarantee_penalty: "غرامة اعتذار عن حجز مضمون",
  guarantee_compensation: "تعويض اعتذار الكابتن",
  // **المشوارُ الثابت** (§٦٣-ج/٦) — **بجهته** كذلك: مقدَّمُ الراكب، وما عاد إليه، وحافزُ الكبتن المعتمد
  commute_prepay: "اشتراك المشوار الثابت",
  commute_credit: "رصيدُ أيامٍ لم تُستعمل",
  commute_incentive: "حافزُ المشوار الثابت",
  // **بين المدن** (§٦٣-ج/٧) — **بجهته** كذلك: مقعدُ الراكب، وما رُدّ إليه، وأجرةُ الكبتن عند الإنهاء
  intercity_hold: "حجزُ مقعدٍ بين المدن",
  intercity_refund: "ردُّ حجزٍ بين المدن",
  intercity_earning: "أجرةُ رحلةٍ بين المدن",
  // **الاسترداد الأسبوعي** (§٦٣-ج/٨) — للراكب من TAXO في اليوم الأخير من أسبوعه
  cashback: "الاسترداد الأسبوعي",
  goal_reward: "مكافأة هدف",
  loyalty_reward: "استبدال نقاط الولاء",
  rider_plan_payment: "ثمن اشتراك الراكب",
  // **التقريب** (§٧٠-ج/٦) — زائدُ «سدّد كلَّه» يعود إلى محفظة الكبتن؛ **اسمُ الخلفية نفسُه** (`finance_summary`: «تقريب»)
  rounding: "تقريب",
  // **بطاقةُ TAXO** (§٧٣-هـ المرحلة ٢) — اسمٌ مميَّزٌ في السجلّ بأمر المالك
  taxo_card: "شحن ببطاقة TAXO",
  cross_transfer_out: "تحويل إلى دولة أخرى",
  cross_transfer_in: "تحويل وارد من دولة أخرى",
  cross_transfer_fee: "رسم تحويل بين الدول",
  card_purchase: "شراء بطاقات TAXO للبيع (كابتن)",
  rider_offer_share: "خصم عرض راكب (كابتن)",
  savings_freeze: "تجميد في حصّالة الكابتن",
  savings_release: "فكّ من حصّالة الكابتن",
  package_purchase: "شراء باقة كيلومترات (راكب)",
  package_refund: "إرجاع باقي باقة (راكب)",
  delivery_order_payment: "دفع طلب توصيل (زبون)",
  delivery_earning: "أجر توصيل طلب (كابتن)",
  store_earning: "صافي طلب (متجر)",
  delivery_compensation: "تعويض طلب توصيل (كابتن)",
  merchant_settlement: "صرف مستحقات متجر",
  store_charge: "أجر كابتن على المتجر",
  shortage_payment: "سداد نقص لمتجر (كابتن)",
  shortage_received: "وصل المتجر من نقص (كابتن)",
};

/** **اتجاهُ التقريب** (SPEC §٧٠-ج/٢) — بنصّ المالك: «الأقرب» نصفُه للأعلى (`2.250 ⇐ 2.500`)، و«للأعلى» سقفٌ، و«للأدنى» أرضيّة. */
export const ROUNDING_MODE_LABEL: Record<RoundingMode, string> = {
  nearest: "الأقرب",
  up: "للأعلى",
  down: "للأدنى",
};

// ─────────────────────────────────────────────── الاشتراك

export const SUBSCRIPTION_DURATION_LABEL: Record<
  SubscriptionDurationType,
  string
> = {
  daily: "يومية",
  weekly: "أسبوعية",
  monthly: "شهرية",
};

// ─────────────────────────────────────────────── رسمُ الإلغاء

export const CHARGE_STATUS_LABEL: Record<CancellationChargeStatus, string> = {
  pending: "لم يُحصَّل",
  settled: "وصل الكابتن",
  waived: "أُعفي",
  written_off: "شُطب",
};

export const CHARGE_STATUS_TONE: Record<CancellationChargeStatus, Tone> = {
  pending: "warn",
  settled: "ok",
  waived: "muted",
  written_off: "muted",
};

// ─────────────────────────────────────────────── السلفة والمستحقّ

export type AdvanceStatus = "outstanding" | "repaid" | "written_off";

export const ADVANCE_STATUS_LABEL: Record<AdvanceStatus, string> = {
  outstanding: "قائمة",
  repaid: "سُدِّدت",
  written_off: "شُطبت",
};

export const ADVANCE_STATUS_TONE: Record<AdvanceStatus, Tone> = {
  outstanding: "warn",
  repaid: "ok",
  written_off: "muted",
};

export type DebtStatus = "outstanding" | "settled" | "written_off";

export const DEBT_STATUS_LABEL: Record<DebtStatus, string> = {
  outstanding: "قائم",
  settled: "سُدِّد",
  written_off: "شُطب",
};

export const DEBT_STATUS_TONE: Record<DebtStatus, Tone> = {
  outstanding: "warn",
  settled: "ok",
  written_off: "muted",
};

// ────────────────────────────────────────────────── شحناتُ المحفظة

/** حالُ شحنةِ محفظة — **وكانت تُقرأ من خريطة السحوبات** حتى ٢٠٢٦-٠٩-٠٤.
 *
 * **والعطبُ كان مستوراً بمرشِّح**: جدولُ الشحنات ينادي `listTopups("pending")`
 * **فلا يعرض غيرَ المعلّق أبداً**، و`WITHDRAWAL_LABEL` ليس فيه `confirmed` —
 * **فصفٌّ مؤكَّدٌ كان سيُرسم باسمٍ فارغ**. **وأوّلُ مرشِّحٍ يُضاف يكشفه.**
 *
 * **وهو الشكلُ الثاني عشر**: احتياطٌ يعمل ويستر العطبَ الذي بُني له.
 */
export const TOPUP_STATUS_LABEL: Record<TopupStatus, string> = {
  pending: "بانتظار التأكيد",
  confirmed: "مؤكَّدة",
  rejected: "مرفوضة",
};

export const TOPUP_STATUS_TONE: Record<TopupStatus, string> = {
  pending: "text-warn",
  confirmed: "text-ok",
  rejected: "text-danger",
};

// ─────────────────────────────────────── البحثُ العامُّ في الرأس (§39٫١٢٫٤)

/** أصنافُ إصابة البحث العامّ — **وجهةٌ لا حال**.
 *
 * **ولمَ هي هنا وليست تعداداً**: لا جدولَ اسمُه «صنفُ إصابة» — الصنفُ يقول
 * **إلى أيِّ شاشةٍ يقفز الدرج**، وهو معنًى في الواجهة لا في القاعدة. ومكانُه
 * هذا الملفّ لأن **الاسمَ المعروضَ لا يُكتب في مكوّن**: من كتبه هناك كتب
 * ثانياً حين تُضاف شاشةُ بحثٍ أخرى فافترقا.
 */
export const SEARCH_KIND_LABEL: Record<SearchKind, string> = {
  user: "حساب",
  driver: "كابتن",
  ride: "رحلة",
  claim: "مطالبة",
};

// ─────────────────────────────────────── نظامُ الدفع الجديد (SPEC §٧٣-هـ)

export const PAYMENT_REQUEST_STATUS_LABEL: Record<PaymentRequestStatus, string> = {
  pending: "قيد المراجعة",
  approved: "معتمَدة",
  rejected: "مرفوضة",
  refunded: "مردودة",
  cancelled: "ملغاة",
};

export const PAYMENT_REQUEST_STATUS_TONE: Record<PaymentRequestStatus, string> = {
  pending: "text-warn",
  approved: "text-ok",
  rejected: "text-danger",
  refunded: "text-muted",
  cancelled: "text-muted",
};

/** **الأنواعُ الأربعة بلغة الموظّف** — وBaridiMob وCCP والتحويلُ البنكيُّ ورمزُ QR كلُّها «تحويل» (§٧٣-هـ/٢). */
/** **قناةُ صرف السحب** — والجزائريّةُ معها (SPEC §٧٣-هـ المرحلة ٤). */
export const WITHDRAWAL_METHOD_LABEL: Record<WithdrawalMethod, string> = {
  cliq: "كليك",
  bank: "حوالة بنكية",
  ccp: "حساب CCP",
  baridimob: "بريدي موب",
  cash_office: "كاش من المكتب",
};

export const PAYMENT_PROVIDER_KIND_LABEL: Record<PaymentProviderKind, string> = {
  cash: "كاش",
  bank_transfer: "تحويل (بنك · CCP · BaridiMob · QR)",
  purchase_code: "رمز شراء",
  phone_number: "رقم هاتف",
};

/** **من يحمل رسومَ الوسيط** — بلغة الموظّف. */
export const GATEWAY_FEE_BEARER_LABEL: Record<GatewayFeeBearer, string> = {
  taxo: "TAXO — المحفظةُ تستلم المبلغَ المشحونَ كاملاً",
  user: "الدافع — تُضاف الرسومُ فوقه وتُعرض قبل الدفع",
  split: "مناصفةً",
};

export const PAYMENT_REQUEST_PURPOSE_LABEL: Record<PaymentRequestPurpose, string> = {
  wallet_topup: "شحن محفظة",
  subscription: "اشتراك",
};

// ─────────────────────────────────────── بطاقاتُ شحن TAXO (SPEC §٧٣-هـ المرحلة ٢)

export const TAXO_CARD_STATUS_LABEL: Record<TaxoCardStatus, string> = {
  active: "قائمة",
  redeemed: "مستعمَلة",
  cancelled: "ملغاة",
};

export const TAXO_CARD_BATCH_STATUS_LABEL: Record<TaxoCardBatchStatus, string> = {
  active: "قائمة",
  cancelled: "ملغاة",
};

export const CARD_SHOP_PAYMENT_MODE_LABEL: Record<CardShopPaymentMode, string> = {
  before_receipt: "يدفع قبل الاستلام",
  after_sale: "يدفع بعد البيع",
};
