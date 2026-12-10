/** **الشريطُ العائم للكابتن** (لوحةُ «الشريطُ العائم v3»، أمرُ المالك ٢٠٢٦-١٢-١٠، البندان ٦ و٧) — **في المظهرين**.
 *
 * يرسمه `taxo2/FloatBar.tsx` (نسخةٌ واحدةٌ في التطبيقات الثلاثة)؛ وهذا الملفُّ **يختار الأزرارَ ويتنقّل**: الأزرارُ من `/config`
 * (`nav_bars.captain` لدولة الكابتن — يضبطها المشرفُ من اللوحة) عبر `lib/nav-bar.ts`، والافتراضيُّ إن غابت. **بلا اهتزاز، والشارةُ
 * عددُ الإشعارات غيرِ المقروءة على «حسابي»** باسمٍ يقرؤه قارئُ الشاشة.
 */

import { useEffect, useMemo, useState } from "react";
import { matchPath, useLocation, useNavigate } from "react-router-dom";

import { getUnreadCount } from "@/api/endpoints";
import { useCountryConfig } from "@/lib/config";
import { tr } from "@/lib/i18n";
import { barOf, endFor, setCurrentBar } from "@/lib/nav-bar";
import { useSession } from "@/lib/session";

import "@/taxo2";
import { FloatBar } from "@/taxo2/FloatBar";

/** أزرارُ دولة الكابتن الآن — يقرؤها الشريطُ و`App` (أيُّ مسارٍ يُظهر الشريط) */
export function useCaptainBar() {
  const { user } = useSession();
  const keys = useCountryConfig(user?.country_code)?.nav_bars?.captain;
  return useMemo(() => barOf(keys), [keys]);
}

export function BottomNavT2() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const bar = useCaptainBar();
  const [unread, setUnread] = useState(0);

  useEffect(() => setCurrentBar(bar), [bar]);

  // **قراءةٌ عند كلِّ تنقّلٍ بين الجذور** لا استفتاءٌ دوريّ — ما يُقرأ في «الإشعارات» ينقص العددَ حين يعود إلى الشريط
  useEffect(() => {
    let live = true;
    getUnreadCount()
      .then((body) => live && setUnread(Math.max(0, body.unread)))
      .catch(() => undefined); // شريطٌ بلا شارةٍ أهونُ من خطأ
    return () => {
      live = false;
    };
  }, [pathname]);

  let active = -1;
  bar.forEach((dest, i) => {
    if (matchPath({ path: dest.to, end: endFor(dest.to) }, pathname) === null) return;
    if (active < 0 || dest.to.length > bar[active].to.length) active = i;
  });
  const badge = unread > 99 ? "99+" : String(unread);

  return (
    <FloatBar
      label={tr("التنقّل الرئيسيّ")}
      active={active}
      onPick={(i) => {
        const to = bar[i].to;
        if (to !== pathname) navigate(to);
      }}
      items={bar.map((dest) => {
        const withBadge = dest.key === "account" && unread > 0;
        return {
          key: dest.key,
          label: dest.label,
          icon: dest.icon,
          fx: dest.fx,
          badge: withBadge ? badge : null,
          ariaLabel: withBadge ? `${dest.label}، ${tr("إشعارات غير مقروءة")}: ${badge}` : dest.label,
        };
      })}
    />
  );
}
