/** «هل الكوبوناتُ معروضةٌ على صاحب هذه الشاشة؟» — سؤالٌ بجواب واحد.
 *
 * يجيبه هذا الملف وحده كما يفعل `lib/multistop.ts` و`lib/women.ts`: ورقةُ
 * الكوبون في تأكيد الطلب هي القارئُ الوحيد اليوم، وصفُّ الإيصال يقرأ الدفعةَ
 * لا المفتاح — فما وقع يُعرض ولو أُطفئ المفتاحُ بعده.
 *
 * **ومطفأً لا يظهر شيءٌ إطلاقاً**: لا زرَّ «عندي كوبون» ولا حقلاً معطّلاً. وزرٌّ
 * يفتح حقلاً لا يُقبل فيه رمزٌ أسوأ من غيابه — يجعل الراكبَ يجرّب رموزاً ثم
 * يظن العرضَ كاذباً.
 *
 * **والإخفاءُ راحةٌ لا حماية**: الخلفيةُ ترفض رمزاً في دولةٍ مفتاحُها مطفأ
 * (`promo_unavailable`) في التحقق وفي إنشاء الطلب معاً (SPEC القسم 6.6).
 */

import { useFeature } from "@/lib/config";
import { useSession } from "@/lib/session";

export function usePromoCodes(): boolean {
  const { user } = useSession();
  return useFeature(user?.country_code, "promo_codes_enabled");
}

/** **رمزٌ كُتب في «عروضي» لمشوارٍ قادم** (أمرُ المالك ١٨/١٢: «إدخالُ رمز خصمٍ بشكلٍ سهلٍ وواضح»).
 *
 * **لا يُتحقَّق منه هناك**: الخصمُ يُحسب على أجرة مشوار، ولا مشوارَ بعد — فيُحفظ هنا ويُطبَّق في تأكيد الطلب أوّلَ ما يصل التقدير
 * (`useConfirmRide`)، **بتحقّق الخلفية نفسِه**، وما ترفضه يظهر في حقل الرمز بنصّ رفضه. **و`sessionStorage`**: نيّةُ جلسةٍ لا تفاجئ
 * صاحبَها بعد أسبوع. */
const PENDING_KEY = "taxo.pendingPromo";

export function savePendingPromo(code: string): void {
  try {
    sessionStorage.setItem(PENDING_KEY, code.trim().toUpperCase());
  } catch {
    /* تخزينٌ ممنوع ⇒ يُكتب الرمزُ في التأكيد كما كان */
  }
}

export function takePendingPromo(): string | null {
  try {
    const code = sessionStorage.getItem(PENDING_KEY);
    sessionStorage.removeItem(PENDING_KEY);
    return code && code.trim() ? code : null;
  } catch {
    return null;
  }
}

export function peekPendingPromo(): string | null {
  try {
    return sessionStorage.getItem(PENDING_KEY);
  } catch {
    return null;
  }
}
