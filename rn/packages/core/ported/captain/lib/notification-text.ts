/** صياغةُ صفِّ الإشعار — **بيتٌ واحدٌ للشاشتين** (القائمة وTAXO 2.0 «C14»).
 *
 * **نُقلت من `screens/Notifications.tsx` حرفاً** يومَ صار للإشعارات شاشتان (§61-ب: المظهرُ
 * المرسومُ بتصميمه الجديد، والآخرُ بشاشته القائمة حتى يُرسم). **وشاشتان تصوغان النصَّ مرّتين
 * تفترقان أوّلَ نوعٍ يُضاف.** والوجهةُ بيتُها `lib/notification-route` منذ 2026-08-21.
 *
 * **والنصُّ يُصاغ من `data` لا يُقرأ من `body`.** الخلفية تكتب `title` و`body` لدرج نظام
 * التشغيل وتضع القيمَ خاماً في `data`. فما نعرف صياغته نصوغه، وما لا نعرفه يقع على نصّ
 * الخلفية: نوعٌ جديدٌ يظهر بنصٍّ صحيح بدل صفٍّ فارغ.
 */

import type { Currency, UserNotification } from "@/api/types";
import { CURRENCY_LABEL, formatWhen } from "@/lib/rideFormat";
import { formatAmount } from "@/lib/utils"; import { tr } from "@/lib/i18n";

/** نصُّ الصف مصوغاً من القيم الخام — و`null` يعني «قع على نصّ الخلفية». */
export function composeBody(entry: UserNotification): string | null {
  const data = entry.data;
  if (!data) return null;

  const money =
    data.amount && data.currency
      ? `${formatAmount(data.amount, data.currency as string | undefined)} ${CURRENCY_LABEL[data.currency as Currency] ?? ""}`
      : null;

  switch (entry.kind) {
    case "cliq_transfer_submitted":
      return money && data.transfer_reference
        ? tr("{0} — مرجع الحوالة {1}", { 0: money, 1: data.transfer_reference })
        : money;
    case "cliq_confirmation_expired":
      return money ? tr("{0} — تفصل فيها الإدارة الآن.", { 0: money }) : null;
    case "ride_completed":
      return money ? tr("أجرة الرحلة {0}.", { 0: money }) : null;
    case "taxo_card_topup":
      return money ? tr("أُضيف {0} إلى رصيدك.", { 0: money }) : null;
    case "document_rejected":
      return data.review_note || null;
    case "subscription_expiring":
    case "subscription_expired":
      return data.expires_at
        ? tr("تغطيتك حتى {0}.", { 0: formatWhen(data.expires_at) })
        : null;
    default:
      return null;
  }
}


/** **صورةُ الإشعار** (أمرُ المالك ١٠/١٢ الثالث/ب/٦) — رابطُ `data.image` **من بابنا العامّ وحدَه** (`/public/notification-images/<id>.jpg`)؛
 *  وما سواه لا يُرسم: صفُّ الصندوق لا يجلب صورةً من مكانٍ آخر ولو وصلت في الحمولة. */
export function notificationImage(entry: { data?: Record<string, unknown> | null }): string | null {
  const raw = entry.data?.image;
  if (typeof raw !== "string") return null;
  return /^https?:\/\/[^\s/]+(?:\/[^\s]*)?\/public\/notification-images\/[0-9a-f-]{36}\.jpg$/.test(raw) ? raw : null;
}
