/** صياغةُ صفِّ الإشعار ووجهتُه — **بيتٌ واحدٌ للشاشتين** (القائمة وTAXO 2.0 «R14»).
 *
 * **نُقلتا من `screens/Notifications.tsx` حرفاً** يومَ صار للإشعارات شاشتان (§61-ب: المظهرُ
 * المرسومُ بتصميمه الجديد، والآخرُ بشاشته القائمة حتى يُرسم). **وشاشتان تصوغان النصَّ مرّتين
 * تفترقان أوّلَ نوعٍ يُضاف** — فالصياغةُ والوجهةُ هنا، وكلُّ شاشةٍ ترسم ما يخرج منهما.
 *
 * **والنصُّ يُصاغ من `data` لا يُقرأ من `body`**: الخلفيةُ تكتب `title` و`body` لدرج نظام
 * التشغيل وتضع القيمَ خاماً في `data` (القسم 10). فما نعرف صياغتَه نصوغه، وما لا نعرفه يقع
 * على نصِّ الخلفية: **نوعٌ جديدٌ يظهر بنصٍّ صحيح بدل صفٍّ فارغ**.
 */

import type { UserNotification } from "@/api/types";
import { formatMoney } from "@/lib/utils"; import { tr } from "@/lib/i18n";

/** نصُّ الصف مصوغاً من القيم الخام — و`null` يعني «قع على نصّ الخلفية». */
export function composeBody(entry: UserNotification): string | null {
  const data = entry.data;
  if (!data) return null;

  const money =
    data.amount && data.currency
      ? formatMoney(data.amount, data.currency)
      : null;

  switch (entry.kind) {
    case "ride_completed":
      return money ? tr("أجرة الرحلة {0}.", { 0: money }) : null;
    case "cliq_confirmation_expired":
      return money ? tr("{0} — تفصل فيها الإدارة الآن.", { 0: money }) : null;
    case "topup_confirmed":
    // **«شُحنت محفظتك ببطاقة TAXO»** (أمرُ المالك ٢٠٢٦-١١-٢١) — المبلغُ من `data`
    case "taxo_card_topup":
      return money ? tr("أُضيف {0} إلى رصيدك.", { 0: money }) : null;
    default:
      return null;
  }
}

/** **إشعاراتُ المدفوعات غير المؤكَّدة** (`services/unconfirmed_payments.py`: `REMINDER_KIND` · `DISPUTED_KIND`) — التذكيرُ و«الكبتنُ
 *  يقول إنه لم يستلم» و«أحال فريقُ TAXO دفعَك إلى نزاع». **و«الإشعارُ يفتح البطاقةَ نفسَها»** (`design/PAYMENTS-UNCONFIRMED.md` §٣):
 *  الصفحةُ التي تُعرض عند الفتح، لا تفاصيلُ الرحلة — ولذلك يُسأل النوعُ قبل `ride_id` الذي تحمله الحمولةُ أيضاً. */
const UNCONFIRMED_KINDS: readonly string[] = ["payment_reminder", "payment_disputed"];

/** أين يذهب الصفُّ حين يُنقر — **من `data` لا من نصّ العنوان**. */
export function destinationOf(entry: UserNotification): string | null {
  if (UNCONFIRMED_KINDS.includes(entry.kind)) return "/payments/unconfirmed";
  // **طلباتي** (البندان ٨ و٩) — كلُّ ردٍّ أو قرارٍ يفتح خيطَه
  if (entry.kind === "support_update" && entry.data?.ticket_id) return `/support/${entry.data.ticket_id}`;
  const rideId = entry.data?.ride_id;
  const bookingId = entry.data?.booking_id;
  // **حجزٌ بلا رحلة** — لم يُنفَّذ أو فات أو **ينتظر اختيارَها** (`booking_women_paused`، §٦٤-ج/٤-١): بطاقتُه في «رحلاتي المجدولة»
  if (bookingId && !rideId) return "/account/bookings";
  if (rideId) return `/rides/${rideId}`;
  if (entry.kind === "topup_confirmed" || entry.kind === "taxo_card_topup") return "/wallet";
  // **تذكيرُ الاسترداد الأسبوعي** (§٦٣-ج/٨) — إلى الرئيسية حيث النارُ وأيامُها، ومنها يطلب رحلةَ اليوم
  if (entry.kind === "cashback_reminder") return "/";
  return null;
}


/** **صورةُ الإشعار** (أمرُ المالك ١٠/١٢ الثالث/ب/٦) — رابطُ `data.image` **من بابنا العامّ وحدَه** (`/public/notification-images/<id>.jpg`)؛
 *  وما سواه لا يُرسم: صفُّ الصندوق لا يجلب صورةً من مكانٍ آخر ولو وصلت في الحمولة. */
export function notificationImage(entry: { data?: Record<string, unknown> | null }): string | null {
  const raw = entry.data?.image;
  if (typeof raw !== "string") return null;
  return /^https?:\/\/[^\s/]+(?:\/[^\s]*)?\/public\/notification-images\/[0-9a-f-]{36}\.jpg$/.test(raw) ? raw : null;
}
