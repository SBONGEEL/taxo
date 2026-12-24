/** **أزرارُ الشريط العائم من اللوحة** (أمرُ المالك ٢٠٢٦-١٢-١٠، البند ٧) — الوجهاتُ المسموحةُ للكابتن وأثرُ كلٍّ منها.
 *
 * **القائمةُ نفسُها في الخادم** (`backend/app/services/nav_bars.py`، `REGISTRY["captain"]`): هو يتحقّق وينشر المفاتيحَ في `/config`
 * (`countries[].nav_bars.captain`)، وهذا يرسمها. **مفتاحٌ لا يعرفه هذا الإصدارُ يُسقط** (أُضيف بعده)، **وقائمةٌ لا تصحّ بعد الإسقاط أو حقلٌ
 * غائبٌ = الشريطُ الافتراضيّ** — فلا يسقط شريطٌ بإعدادٍ لم يصل إليه إصدارُه.
 */

import { tr } from "@/lib/i18n";

export interface NavDest {
  key: string;
  to: string;
  label: string;
  icon: string;
  fx: string;
}

const DESTS: NavDest[] = [
  { key: "home", to: "/", label: tr("الرئيسية"), icon: "home", fx: "home" },
  { key: "earnings", to: "/wallet", label: tr("الأرباح"), icon: "payments", fx: "cash" },
  { key: "rides", to: "/rides", label: tr("رحلاتي"), icon: "route", fx: "route" },
  { key: "missions", to: "/account/missions", label: tr("المستوى"), icon: "workspace_premium", fx: "medal" },
  { key: "account", to: "/account", label: tr("حسابي"), icon: "person", fx: "person" },
  { key: "notifications", to: "/notifications", label: tr("الإشعارات"), icon: "notifications", fx: "bell" },
  { key: "subscription", to: "/subscription", label: tr("الاشتراك"), icon: "card_membership", fx: "card" },
  { key: "garage", to: "/account/garage", label: tr("المرآب"), icon: "garage", fx: "route" },
  { key: "referrals", to: "/account/referrals", label: tr("ادعُ واربح"), icon: "group", fx: "group" },
  { key: "support", to: "/support", label: tr("المساعدة"), icon: "support", fx: "help" },
];

const BY_KEY = new Map(DESTS.map((d) => [d.key, d]));

/** **البداية** — كالخادم (`DEFAULTS["captain"]`): خمسةٌ والرئيسيّةُ في الوسط، والخامسُ «رحلاتي» (سجلُّ الرحلات C16) */
export const DEFAULT_BAR = ["earnings", "rides", "home", "missions", "account"];

/** المفاتيحُ إلى وجهات — **والقائمةُ كلُّها تُرفض** إن لم تبقَ ٣ أو ٥ والرئيسيّةُ في وسطها بعد إسقاط ما لا يُعرف */
export function barOf(keys: readonly string[] | null | undefined): NavDest[] {
  const known = (keys ?? []).filter((k, i, all) => BY_KEY.has(k) && all.indexOf(k) === i);
  const ok = (known.length === 3 || known.length === 5) && known[Math.floor(known.length / 2)] === "home";
  return (ok ? known : DEFAULT_BAR).map((k) => BY_KEY.get(k) as NavDest);
}

/** **الشريطُ الحيُّ الآن** — يكتبه `BottomNavT2` حين تصل الإعدادات، ويقرؤه `nav-order` و`showsNav` */
let current: NavDest[] = barOf(DEFAULT_BAR);

export function currentBar(): NavDest[] {
  return current;
}

export function setCurrentBar(bar: NavDest[]): void {
  current = bar;
}

/** الرئيسيّةُ و«حسابي» بمطابقةٍ تامّة — «حسابي» لا يُضاء على «المستوى» ولا «المرآب»، فمساراتُهما تبدأ به */
export function endFor(to: string): boolean {
  return to === "/" || to === "/account";
}
