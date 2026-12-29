/** **ذاكرةُ الإقلاع** (أمرُ الجودة ٢٩/١٢) — التطبيقُ يُفتح بآخر ما عرفه ثمّ يحدّث، ولا ينتظر جوابَين من الشبكة في كلِّ فتح.
 *
 * كان لا يُرسم شيءٌ قبل `GET /config` و`GET /auth/me` معاً: على هواوي ثلاثُ ثوانٍ ونصف، وعلى شبكةٍ ضعيفة أكثر.
 *
 * * **لا مالَ ولا رحلةَ فيها**: الإعداداتُ وصاحبُ الحساب وواجهةُ الرئيسيّة (خدماتٌ وبطاقاتٌ وأماكنُه)؛ والأرصدةُ والأسعارُ والرحلةُ الجارية من الخادم كما كانت.
 * * **والخادمُ يبقى الحكم**: يُسأل في الفتح نفسِه، وما ردّه يحلّ محلَّها في الحال — وجلسةٌ رفضها تُغلق كما كانت.
 * * **تُمحى مع الجلسة** (خروجٌ أو رفض)، ولا يُقرأ حسابٌ بلا رمزِ جلسةٍ على الجهاز.
 * * **على الجهاز وحدَه** (`isNativePlatform`)، وأقدمُ من أسبوعٍ تُهمل.
 */

import { Capacitor } from "@capacitor/core";

const PREFIX = "taxo.driver.boot.";
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
/** يرتفع حين يتغيّر شكلُ ما يُحفظ — فلا تُقرأ نسخةٌ قديمةٌ بشكلٍ جديد */
const VERSION = 1;

/** ما يُحفظ — أسماءُ مواضعَ على الجهاز لا قيمُ عقد */
const SLOTS = { config: "config", user: "user", storefront: "storefront", places: "places", driver: "driver", gifts: "gifts" } as const;
type Slot = keyof typeof SLOTS;

export function readBoot<T>(slot: Slot, now: number = Date.now()): T | null {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const raw = localStorage.getItem(PREFIX + SLOTS[slot]);
    if (raw === null) return null;
    const saved = JSON.parse(raw) as { v?: number; at?: number; value?: T };
    if (saved.v !== VERSION || typeof saved.at !== "number" || saved.value == null) return null;
    const age = now - saved.at;
    return age >= 0 && age < MAX_AGE_MS ? saved.value : null;
  } catch {
    return null;
  }
}

export function writeBoot(slot: Slot, value: unknown, now: number = Date.now()): void {
  if (!Capacitor.isNativePlatform()) return;
  try {
    localStorage.setItem(PREFIX + SLOTS[slot], JSON.stringify({ v: VERSION, at: now, value }));
  } catch {
    // مخزنٌ ممتلئٌ أو محجوب — الفتحُ القادم ينتظر الشبكةَ كما كان
  }
}

export function clearBootUser(): void {
  try {
    localStorage.removeItem(`${PREFIX}user`);
    // الواجهةُ واجهةُ سوق صاحبها
    localStorage.removeItem(`${PREFIX}storefront`);
    localStorage.removeItem(`${PREFIX}places`);
    localStorage.removeItem(`${PREFIX}driver`);
    localStorage.removeItem(`${PREFIX}gifts`);
  } catch {
    // لا مخزن — فلا شيءَ يُمحى
  }
}

/** **الجوابُ نفسُه لا يُعيد الرسم**: مرجعٌ جديدٌ لحسابٍ لم يتغيّر يعيد تشغيلَ كلِّ أثرٍ معلَّقٍ به */
export function sameOr<T>(before: T | null, after: T): T {
  return before !== null && JSON.stringify(before) === JSON.stringify(after) ? before : after;
}
