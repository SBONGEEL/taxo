/** **الآيفون من المتصفّح** (أمرُ المالك ٣١/١٢/٢٠٢٦، البنود ٥–٧) — من أين فُتحت الصفحة، وأمُثبَّتةٌ هي على الشاشة الرئيسيّة.
 *
 * **ولا أثرَ على أندرويد ولا على غلافٍ أصليّ**: كلُّ ما هنا يبدأ بـ`isIphone()`، والغلافُ يخرج أوّلاً. */
import { Capacitor } from "@capacitor/core";

/** آيفون أو آيباد في متصفّح — وآيبادُ يقول عن نفسه «Macintosh» ولمسُه يكشفه */
export function isIphoneAgent(agent: string, touchPoints: number): boolean {
  return /iPhone|iPod|iPad/.test(agent) || (/Macintosh/.test(agent) && touchPoints > 1);
}

/** **متصفّحٌ داخل تطبيقٍ آخر** (فيسبوك · واتساب · إنستغرام…) — لا يستطيع التثبيت. وما لا يقول «Safari» عن نفسه نافذةُ تطبيقٍ أيضاً */
export function isInAppAgent(agent: string): boolean {
  return /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Snapchat|Line\/|musical_ly|BytedanceWebview|TikTok|Twitter/i.test(agent) || !/Safari\//.test(agent);
}

export function isIphone(): boolean {
  return !Capacitor.isNativePlatform() && isIphoneAgent(navigator.userAgent, navigator.maxTouchPoints ?? 0);
}

/** فُتح من أيقونته على الشاشة الرئيسيّة */
export function isInstalled(): boolean {
  return (navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia("(display-mode: standalone)").matches;
}

/** **الآيفونُ لا يقبل سؤالَ الإشعارات إلا بلمسة** — فلا يُسأل عند الدخول وحدَه، بل من زرٍّ (`IphoneGuide`) */
export function pushNeedsTap(): boolean {
  return isIphone() && "Notification" in window && Notification.permission === "default";
}

/** لُمس الزرُّ وأُذن ⇐ يُسجَّل الجهازُ الآن (`lib/session.tsx` يسمعه) */
export const PUSH_ALLOWED_EVENT = "taxo:push-allowed";
