/** **أزرارُ الشريط العائم لتطبيق المشرف** (أمرُ المالك ٢٠٢٦-١٢-١٠، البندان ٦ و٧) — الوجهاتُ المسموحةُ وأثرُ كلٍّ منها.
 *
 * **القائمةُ نفسُها في الخادم** (`backend/app/services/nav_bars.py`، `REGISTRY["supervisor"]`): هو يتحقّق وينشر المفاتيحَ في `/config`
 * (`nav_bars.supervisor` للدولة المختارة في اللوحة)، وهذا يرسمها. **ومفتاحٌ لا يعرفه هذا الإصدارُ يُسقط، وقائمةٌ لا تصحّ = الافتراضيّ.**
 * و«القائمة» (`menu`) ليست صفحةً بل زرُّ الدرج — لازمةٌ في كلِّ شريط.
 */

export interface NavDest {
  key: string;
  /** المسار — وفارغٌ لـ«القائمة» */
  to: string;
  label: string;
  icon: string;
  fx: string;
}

export const DESTS: NavDest[] = [
  { key: "home", to: "/overview", label: "الرئيسيّة", icon: "home", fx: "home" },
  { key: "drivers", to: "/drivers", label: "الكباتن", icon: "badge", fx: "idcard" },
  { key: "alerts", to: "/alerts", label: "الإشعارات", icon: "notifications", fx: "bell" },
  { key: "trips", to: "/live-map", label: "الرحلات", icon: "map", fx: "pin" },
  { key: "menu", to: "", label: "القائمة", icon: "menu", fx: "menu" },
  { key: "riders", to: "/riders", label: "الركّاب", icon: "group", fx: "group" },
  { key: "support", to: "/support", label: "الطلبات", icon: "support_agent", fx: "help" },
  { key: "emergencies", to: "/emergencies", label: "الطوارئ", icon: "warning", fx: "bell" },
  { key: "rides_log", to: "/rides", label: "السجلّ", icon: "route", fx: "route" },
  { key: "numbers", to: "/numbers", label: "الأرقام", icon: "space_dashboard", fx: "chart" },
];

const BY_KEY = new Map(DESTS.map((d) => [d.key, d]));

/** **البداية** — كالخادم (`DEFAULTS["supervisor"]`) */
export const DEFAULT_BAR = ["drivers", "alerts", "home", "trips", "menu"];

function valid(keys: string[]): boolean {
  return (keys.length === 3 || keys.length === 5) && keys[Math.floor(keys.length / 2)] === "home" && keys.includes("menu");
}

/** المفاتيحُ إلى وجهات، **ثمّ ما لا يفتحه هذا الموظّفُ يُسقط** (`canOpen` — شرطُ القائمة نفسُه). وإن لم يبقَ الشريطُ صحيحاً بعدها
 *  (عددٌ زوجيٌّ أو الرئيسيّةُ خارج الوسط) فثلاثةٌ: أوّلُ ما يفتحه · الرئيسيّة · القائمة */
export function barOf(keys: readonly string[] | null | undefined, canOpen: (to: string) => boolean): NavDest[] {
  const known = (keys ?? []).filter((k, i, all) => BY_KEY.has(k) && all.indexOf(k) === i);
  const chosen = valid(known) ? known : DEFAULT_BAR;
  const open = chosen.filter((k) => k === "menu" || k === "home" || canOpen(BY_KEY.get(k)!.to));
  if (valid(open)) return open.map((k) => BY_KEY.get(k)!);
  const first = open.find((k) => k !== "home" && k !== "menu");
  return (first ? [first, "home", "menu"] : ["home", "menu"]).map((k) => BY_KEY.get(k)!);
}
