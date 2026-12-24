// @taxo-shim-of driver-app/src/components/CliqTransferSheet.tsx
// **بديلٌ بالنوع وحدَه**: الأصلُ ورقةُ ويب (تُبنى هنا شاشةً مع رحلة الكابتن)، و`lib/ride` المنقول يحتاج منها
// شكلَ «تحويل CliQ الذي ينتظر تأكيدَ الكابتن» لا غير — حرفاً كما في الأصل، ويقيس ذلك `rn/tools/check-ported.mjs`.

export interface CliqTransfer {
  rideId: string;
  paymentId: string;
  amount: string;
  currency: string;
  transferReference: string;
  /** موعدُ الانقضاء كما جمّدته الخلفية — `null` لدفعةٍ سبقت المهلة. */
  expiresAt: string | null;
}
