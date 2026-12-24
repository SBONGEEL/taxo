// @taxo-shim-of driver-app/src/lib/walletFormat.ts
// **بديلٌ بلا أيقونات الويب**: الأصلُ يستورد `lucide-react` لجدول `TRANSACTION_ICON` (شاشةٌ قديمة)، وهو لا يُحمَّل هنا. الباقي —
// تسمياتُ القيود وحالاتُ السحب وقنواتُه وإشارةُ المبلغ — حرفاً كما في الأصل، ويقيس ذلك `rn/tools/check-ported.mjs`.

import type {
  WalletTransactionType,
  WithdrawalMethod,
  WithdrawalStatus,
} from "@/api/types"; import { tr } from "@/lib/i18n";

export const TRANSACTION_LABEL: Record<WalletTransactionType, string> = {
  topup: tr("شحن رصيد"),
  ride_payment: tr("دفع رحلة"),
  ride_earning: tr("أجرة رحلة — دفع إلكتروني"),
  commission: tr("عمولة المنصة"),
  transfer_in: tr("تحويل وارد"),
  transfer_out: tr("تحويل صادر"),
  withdrawal: tr("سحب"),
  refund: tr("استرجاع"),
  subscription_payment: tr("اشتراك"),
  adjustment: tr("تسوية"),
  // البقشيش (12-و). و`tip_payment` لا يظهر في كشف الكبتن أبداً — هو خصمُ
  // الراكب — لكن الاتحادَ مرآةُ التعداد فيُسمّى، فلا تظهر سلسلةٌ خامٌ يوماً
  tip: tr("بقشيش"),
  tip_payment: tr("بقشيش مدفوع"),
  advance: tr("سلفة"),
  advance_repayment: tr("اقتطاع سداد سلفة"),
  cancellation_fee: tr("رسم إلغاء"),
  cancellation_compensation: tr("تعويض إلغاء"),
  referral_bonus: tr("مكافأة إحالة"),
  skin_purchase: tr("شراء مركبة"),
  // **الحجزُ المضمون** (§٦٣-ج/٣) — الرسمُ يصله والغرامةُ تخرج منه، والثلاثةُ الباقيةُ للراكب وتُسمّى للعلّة أعلاه
  guarantee_fee: tr("رسم حجز مضمون"),
  guarantee_penalty: tr("غرامة اعتذار عن حجز مضمون"),
  guarantee_hold: tr("رسم ضمان محفوظ"),
  guarantee_refund: tr("ردّ رسم الضمان"),
  guarantee_compensation: tr("تعويض حجز مضمون"),
  // **المشوارُ الثابت** (§٦٣-ج/٦) — الحافزُ يصله لكلِّ رحلةٍ يقودها معتمداً، والاثنان الباقيان للراكب ويُسمّيان للعلّة أعلاه
  commute_incentive: tr("حافزُ المشوار الثابت"),
  commute_prepay: tr("اشتراك المشوار الثابت"),
  commute_credit: tr("رصيدُ أيامٍ لم تُستعمل"),
  // **بين المدن** (§٦٣-ج/٧) — أجرةُ رحلته من مال المقاعد المحفوظ عند الإنهاء، والاثنان الباقيان للراكب ويُسمّيان للعلّة أعلاه
  intercity_earning: tr("أجرةُ رحلةٍ بين المدن"),
  intercity_hold: tr("حجزُ مقعدٍ بين المدن"),
  intercity_refund: tr("ردُّ حجزٍ بين المدن"),
  // **الاسترداد الأسبوعي** (§٦٣-ج/٨) — للراكب وحدَه من TAXO، ويُسمّى للعلّة أعلاه
  cashback: tr("الاسترداد الأسبوعي"),
  goal_reward: tr("مكافأة هدف"),
  loyalty_reward: tr("رصيد من نقاطك"),
  rider_plan_payment: tr("ثمن الاشتراك"),
  // **التقريب** (§٧٠-ج/٦) — زائدُ «سدّد كلَّه» (الدَّين بكليك أو السلفة) يعود إلى محفظته: دفع المبلغَ مقرَّباً للأعلى، والفرقُ له.
  // **واسمُه اسمُ الخلفية** (`finance_summary`: «تقريب») — والإشارةُ على المبلغ تقول اتجاهَه
  rounding: tr("تقريب"),
  // **بطاقةُ TAXO** (§٧٣-هـ المرحلة ٢) — اسمٌ مميَّزٌ في السجلّ بأمر المالك
  taxo_card: tr("شحن ببطاقة TAXO"),
  cross_transfer_out: tr("تحويل إلى دولة أخرى"),
  cross_transfer_in: tr("تحويل وارد من دولة أخرى"),
  cross_transfer_fee: tr("رسم تحويل بين الدول"),
  card_purchase: tr("شراء بطاقات TAXO للبيع"),
  rider_offer_share: tr("خصم عرض راكب"),
  // **«حصّالة الكابتن»** (§١٤٦) — مالُه باقٍ في محفظته
  savings_freeze: tr("تجميد في الحصّالة"),
  savings_release: tr("فكّ من الحصّالة"),
  package_purchase: tr("شراء باقة كيلومترات"),
  package_refund: tr("إرجاع باقي باقة"),
};

export const WITHDRAWAL_STATUS_LABEL: Record<WithdrawalStatus, string> = {
  pending: tr("معلّق"),
  approved: tr("موافَق عليه"),
  paid: tr("مدفوع"),
  rejected: tr("مرفوض"),
};

/** «معلّق» و«موافَق عليه» كلاهما يحجز المبلغ ولم يُدفع بعد. */
export function withdrawalTone(status: WithdrawalStatus): string {
  if (status === "paid") return "text-ok";
  if (status === "rejected") return "text-danger";
  return "text-warn";
}

export const WITHDRAWAL_METHOD_LABEL: Record<WithdrawalMethod, string> = {
  cliq: tr("كليك"),
  bank: tr("حوالة بنكية"),
  ccp: tr("حساب CCP"),
  baridimob: tr("بريدي موب"),
  cash_office: tr("كاش من المكتب"),
};

/** قيدٌ يزيد الرصيد أم ينقصه — من إشارة المبلغ لا من جدولٍ ثانٍ يخالفها. */
export function isDebit(amount: string): boolean {
  return amount.trimStart().startsWith("-");
}

/** المبلغ بلا إشارته — الإشارةُ تُرسم محرفاً مستقلاً في اتجاهٍ ثابت. */
export function unsigned(amount: string): string {
  return amount.replace(/^\s*-/, "");
}
