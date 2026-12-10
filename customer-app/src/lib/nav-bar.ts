/** **أزرارُ الشريط العائم من اللوحة** (أمرُ المالك ٢٠٢٦-١٢-١٠، البند ٧) — الوجهاتُ المسموحةُ للراكب وأثرُ كلٍّ منها.
 *
 * **القائمةُ نفسُها في الخادم** (`backend/app/services/nav_bars.py`، `REGISTRY["rider"]`): هو يتحقّق وينشر المفاتيحَ في `/config`
 * (`countries[].nav_bars.rider`)، وهذا يرسمها. **مفتاحٌ لا يعرفه هذا الإصدارُ يُسقط** (أُضيف بعده)، **وقائمةٌ لا تصحّ بعد الإسقاط أو حقلٌ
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
  { key: "rides", to: "/rides", label: tr("رحلاتي"), icon: "route", fx: "route" },
  { key: "wallet", to: "/wallet", label: tr("المحفظة"), icon: "account_balance_wallet", fx: "wallet" },
  { key: "offers", to: "/offers", label: tr("عروضي"), icon: "sell", fx: "tag" },
  { key: "account", to: "/account", label: tr("حسابي"), icon: "person", fx: "person" },
  { key: "loyalty", to: "/loyalty", label: tr("نقاطي"), icon: "star", fx: "star" },
  { key: "notifications", to: "/account/notifications", label: tr("الإشعارات"), icon: "notifications", fx: "bell" },
  { key: "places", to: "/account/places", label: tr("أماكني"), icon: "location_on", fx: "pin" },
  { key: "referrals", to: "/account/referrals", label: tr("الدعوات"), icon: "group", fx: "group" },
  { key: "support", to: "/support", label: tr("المساعدة"), icon: "support", fx: "help" },
];

const BY_KEY = new Map(DESTS.map((d) => [d.key, d]));

/** **البداية** — كالخادم (`DEFAULTS["rider"]`): خمسةٌ والرئيسيّةُ في الوسط */
export const DEFAULT_BAR = ["rides", "wallet", "home", "offers", "account"];

/** المفاتيحُ إلى وجهات — **والقائمةُ كلُّها تُرفض** إن لم تبقَ ٣ أو ٥ والرئيسيّةُ في وسطها بعد إسقاط ما لا يُعرف */
export function barOf(keys: readonly string[] | null | undefined): NavDest[] {
  const known = (keys ?? []).filter((k, i, all) => BY_KEY.has(k) && all.indexOf(k) === i);
  const ok = (known.length === 3 || known.length === 5) && known[Math.floor(known.length / 2)] === "home";
  return (ok ? known : DEFAULT_BAR).map((k) => BY_KEY.get(k) as NavDest);
}

/** **الشريطُ الحيُّ الآن** — يكتبه `BottomNavT2` حين تصل الإعدادات، ويقرؤه `nav-order` (اتجاهُ الانتقال بترتيب الأزرار) */
let current: NavDest[] = barOf(DEFAULT_BAR);

export function currentBar(): NavDest[] {
  return current;
}

export function setCurrentBar(bar: NavDest[]): void {
  current = bar;
}

/** الرئيسيّةُ وحدَها بمطابقةٍ تامّة — كالشريط السابق */
export function endFor(to: string): boolean {
  return to === "/";
}
