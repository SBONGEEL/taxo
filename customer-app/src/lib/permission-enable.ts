/** **«تفعيل» بلمسةٍ واحدةٍ إلى الموضع بعينه** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثامن/ج، SPEC §١٥٠) — **نسختان بايتاً** في تطبيقَي الكبتن
 *  والراكب (`check:storefront-card`).
 *
 *  **حوارُ النظام أوّلاً**: إذنُ تشغيلٍ (الموقع، الإشعارات، الميكروفون) يُطلب داخل التطبيق؛ **وإن بقي مرفوضاً والنظامُ يقول إنه رفضٌ
 *  نهائيّ** (`permanent` من الغلاف) تُفتح صفحةُ أذونات التطبيق نفسُها. **والغلافُ الأقدمُ لا يقول** — فيُفتح الموضعُ كما كان يُفتح.
 *  وما ليس إذنَ تشغيل (الفقاعة، البطاريّة، ملءُ الشاشة، التشغيلُ التلقائيّ) يُفتح بصفحته الدقيقة، **وقبلها تلميحٌ مرئيٌّ** (`hintFor`)
 *  لما يُلمس بالضبط على صفحة النظام.
 */

import {
  openLocationServices,
  openPermission,
  requestPermission,
  type OpenedAt,
  type PermissionKey,
} from "@/lib/permissions-center";

/** ما يطلبه النظامُ بحوارٍ داخل التطبيق */
const RUNTIME: ReadonlySet<PermissionKey> = new Set(["location", "location_background", "notifications", "microphone"]);

export type EnableResult = "granted" | "denied" | "dialog" | OpenedAt;

export async function enablePermission(key: PermissionKey): Promise<EnableResult> {
  if (!RUNTIME.has(key)) return openPermission(key);
  const answer = await requestPermission(key);
  if (!answer) return openPermission(key);
  if (answer.opened) return answer.opened;
  const state = answer.rows?.find((row) => row.key === key)?.state;
  if (state === "on") return "granted";
  // **رفضٌ أوّلُ يُحترم** — يبقى الصفُّ أحمرَ ويُطلب ثانيةً بلمسة؛ **ورفضٌ نهائيٌّ لا حوارَ بعده** فتُفتح صفحةُ التطبيق
  if (answer.permanent === false) return "denied";
  return openPermission(key);
}

/** **زرُّ الموقع في الهاتف** (GPS) — حوارُ «شغّل الموقع» من النظام إن حمله الغلاف، وإلا صفحةُ «الموقع» نفسُها */
export function enableLocationServices(): Promise<OpenedAt | "dialog"> {
  return openLocationServices() as Promise<OpenedAt | "dialog">;
}

// ── التلميحُ المرئيّ قبل صفحة النظام ─────────────────────────────────────

export interface Hint {
  /** ما يُقال فوق الصورة: «في الصفحة التالية …» */
  title: string;
  /** شكلُ ما سيراه: قائمةُ خيارات، أو مفتاحٌ يُشعَل، أو حوارٌ بزرّين */
  kind: "options" | "toggle" | "dialog";
  items: string[];
  /** ما يُلمس — فهرسٌ في `items` */
  pick: number;
  /** **الإفصاحُ البارز** (سياسةُ Play للموقع في الخلفية) أو سطرُ شرحٍ قصير */
  note?: string;
}

const SAMSUNG = /samsung/i;

/** **التلميحُ لكلِّ إذنٍ يحتاج اختياراً على صفحة النظام** — وما لا يحتاجه (حوارُ «سماح/رفض» العاديّ) لا تلميحَ له */
export function hintFor(key: PermissionKey, brand: string): Hint | null {
  switch (key) {
    case "location_background":
      return {
        title: "في الصفحة التالية اختر «السماح طوال الوقت»",
        kind: "options",
        items: ["السماح طوال الوقت", "السماح فقط أثناء استخدام التطبيق", "السؤال في كل مرة", "عدم السماح"],
        pick: 0,
        note:
          "يجمع TAXO موقعك وأنت «متّصل» حتى حين يكون التطبيق مغلقاً أو غير مستخدم، لتصلك الطلبات القريبة ويرى الراكب وصولك. " +
          "لا يُجمع موقعك وأنت غير متّصل.",
      };
    case "battery":
      return {
        title: "في النافذة التالية اختر «سماح»",
        kind: "dialog",
        items: ["رفض", "سماح"],
        pick: 1,
        note: "ليبقى TAXO يعمل في الخلفية وأنت متّصل.",
      };
    case "overlay":
      return {
        title: "في الصفحة التالية شغّل المفتاح بجانب TAXO",
        kind: "toggle",
        items: ["السماح بالظهور فوق التطبيقات الأخرى"],
        pick: 0,
      };
    case "full_screen":
      return {
        title: "في الصفحة التالية شغّل المفتاح",
        kind: "toggle",
        items: ["السماح بإشعارات ملء الشاشة"],
        pick: 0,
      };
    case "autostart":
      return SAMSUNG.test(brand)
        ? {
            title: "في صفحة البطارية اختر «غير مقيّد»",
            kind: "options",
            items: ["غير مقيّد", "مُحسَّن", "مقيّد"],
            pick: 0,
            note: "وإن ظهرت «التطبيقات في وضع السكون» فأخرج TAXO منها.",
          }
        : {
            title: "في الصفحة التالية شغّل التشغيل التلقائي لـTAXO",
            kind: "toggle",
            items: ["التشغيل التلقائي — TAXO"],
            pick: 0,
          };
    default:
      return null;
  }
}
