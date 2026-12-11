/** **«تقييمك يهمّنا» داخل التطبيق** (أمرُ المالك ٢٠٢٦-١٢-١١، لوحةُ W4M9 المعتمدة؛ SPEC §١٦٢).
 *
 * - **التقييمُ ببطاقة Google In-App Review الرسميّة وحدَها** (ملحقُ `InAppReview` في الغلاف) — **لا صفحةَ متجرٍ ولا رابطَ خارجيّ أبداً**.
 *   وإن لم يُظهرها Google (له حدٌّ في المرّات) **لا يُفتح شيء**، ونحاول في الموعد التالي.
 * - **لا سؤالَ قبلها ولا تصفيةَ ولا طلبَ نجومٍ ولا مكافأة** (سياسةُ Google Play): بطاقتُنا تدعو بلطفٍ وتفتح بطاقةَ Google، ولا تعرف رأيَ أحد.
 * - **متى تظهر قرارُ الخلفية** (`GET /rating-prompt/me`)، **واللحظةُ الهادئةُ قرارُ الشاشة** (لا رحلة، ولا عرضُ طلب — وتُغلق إن وصل عرض).
 * - **مطفأٌ لكلِّ تطبيقٍ ودولة** (`rate_prompt_rider`) — ومطفأً لا بطاقةَ ولا مدخلَ في «حسابي» ولا يعمل رابطُ الإشعار.
 * - **وغلافٌ بلا الملحق أو متصفّحٌ لا يرى شيئاً** — بطاقةٌ تعد بتقييمٍ لا يُفتح أسوأُ من لا بطاقة.
 */

import { Capacitor, registerPlugin } from "@capacitor/core";

import { sendRatePromptEvent, type RatePromptEvent, type RatePromptSource } from "@/api/endpoints";

export const RATE_APP = "driver" as const;
export const RATE_FLAG = "rate_prompt_captain";

const plugin = registerPlugin<{ request(): Promise<void> }>("InAppReview");

/** **بطاقةُ Google ممكنةٌ هنا** — غلافُ أندرويد يحمل الملحق. */
export function googleReviewAvailable(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android" && Capacitor.isPluginAvailable("InAppReview");
}

/** يفتح بطاقةَ Google داخل التطبيق — **ولا يرمي**: إن لم تظهر فلا شيء. */
export async function launchGoogleReview(): Promise<void> {
  if (!googleReviewAvailable()) return;
  try {
    await plugin.request();
  } catch {
    // Google لم يُجب أو لم يُظهرها — لا شيءَ يُفتح، ونحاول في الموعد التالي
  }
}

/** يُبلغ الفعلَ ولا ينتظره — **فالبطاقةُ لا تتعطّل على شبكةٍ بطيئة**. */
export function reportRateEvent(event: RatePromptEvent, source: RatePromptSource = "card"): void {
  void sendRatePromptEvent(RATE_APP, event, source).catch(() => undefined);
}

/** «قيّم الآن» من أيِّ باب — **النقرُ يُعدّ تقييماً** (Google لا يخبرنا هل قيّم)، ثمّ بطاقةُ Google. */
export async function rateNow(source: RatePromptSource): Promise<void> {
  reportRateEvent("rate_now", source);
  await launchGoogleReview();
}

/** **سؤالٌ واحدٌ في كلِّ فتحةٍ للتطبيق** — الرئيسيّةُ تُعاد تركيباً كلّما عاد إليها المستخدم. */
let askedThisLaunch = false;

export function takeLaunchAsk(): boolean {
  if (askedThisLaunch) return false;
  askedThisLaunch = true;
  return true;
}
