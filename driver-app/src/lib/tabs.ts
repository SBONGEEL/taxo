/** تبويباتُ الشريط السفلي — **بيتٌ واحدٌ لها**.
 *
 * كانت مسطورةً في `BottomNav.tsx` وحدَه، ثم صار لها قارئٌ ثانٍ: اتجاهُ انتقال
 * الشاشات (`lib/nav-order.ts`) يُقاس بترتيب التبويب. وقائمتان لترتيبٍ واحد
 * تفترقان أوّلَ ما يُضاف تبويبٌ خامس — فتُضاء حبّةٌ في مكانٍ وينزلق الانتقالُ
 * إلى غيره.
 */

import { Award, Home, User, Wallet } from "lucide-react";
import type { LucideIcon } from "lucide-react"; import { tr } from "@/lib/i18n";

export interface Tab {
  to: string;
  label: string;
  icon: LucideIcon;
}

/** **تبويباتُ C04 كما رُسمت** (§٦٢-ب/٢٦): الرئيسية · الأرباح · المستوى · حسابي — **كانت تنتظر سجلَّ الرحلات** بباب الاعتراض فيه
 * (§٦١-ب/٣)، **فلمّا بُني (C16) خرج من الشريط إلى «الأرباح»** حيث أسئلةُ المال. **و«المستوى» قبل «حسابي»** — `nav-order` يأخذ أوّلَ
 * تبويبٍ يبدأ به المسار، و`/account/missions` يبدأ بـ`/account` أيضاً. */
export const TABS: Tab[] = [
  { to: "/", label: tr("الرئيسية"), icon: Home },
  { to: "/wallet", label: tr("الأرباح"), icon: Wallet },
  { to: "/account/missions", label: tr("المستوى"), icon: Award },
  { to: "/account", label: tr("حسابي"), icon: User },
];

/** الشاشاتُ التي تُظهر الشريط — **قائمةُ سماحٍ هنا لا منع**، على عكس تطبيق
 * الراكب، وليس هذا تناقضاً بل فرقاً في النموذجين: صفحاتُ الكبتن الداخلية
 * (السحب، الأرباح، المركبة، البطاقات، الإحالة، النزاع) **تغطّي الشاشة** كلَّها
 * في تصميمه، بينما صفحاتُ الراكب الداخلية تُبقيه (القرار 53). فالافتراضُ في كلٍّ
 * منهما هو ما يقوله نموذجُه، والقائمةُ تصف الفرقَ بدل أن تخفيه.
 */
const WITH_NAV = ["/", "/wallet", "/account/missions", "/account", "/subscription"];

/** **ووجهاتُ الشريط الحيّ معها** (أمرُ المالك ٢٠٢٦-١٢-١٠، البند ٧): زرٌّ يضيفه المشرفُ من اللوحة يُظهر الشريطَ على صفحته — وإلا
 *  ضغطه الكابتنُ فاختفى الشريطُ الذي ضغطه */
export function showsNav(pathname: string, bar: readonly { to: string }[] = []): boolean {
  return WITH_NAV.includes(pathname) || bar.some((dest) => dest.to === pathname);
}
