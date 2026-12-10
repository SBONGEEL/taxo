/** شريطُ التبويب السفليّ المتحرّك للكبتن — لوحةُ v43 المعتمدة (أمرُ المالك التاسعَ عشر/ب ٥–٦ والعشرون/1هـ)، **في المظهرين**.
 *
 * **تجويفٌ منحنٍ فوق التبويب النشط وأيقونتُه مرفوعةٌ في دائرةٍ برتقاليّة**؛ والنقرُ على غيره يزلق التجويفَ والدائرةَ إليه نابضيّاً
 * (٣٢٠ م.ث، `transform` وحدَه) فتنزل الأيقونةُ القديمة وترتفع الجديدة. **بلا اهتزاز** (العشرون/1هـ)، **والشارةُ عددُ الإشعارات غيرِ
 * المقروءة على «حسابي»** باسمٍ يقرؤه قارئُ الشاشة. الترتيبُ من اليمين، ويحترم حافّةَ الأمان السفليّة، والتبويباتُ هي هي (`lib/tabs.ts`):
 * الرئيسية · الأرباح · المستوى · حسابي. **والرسمُ في `taxo2/primitives.css`** (`t2-nav`) — نسخةٌ واحدةٌ في التطبيقين.
 */

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { NavLink, matchPath, useLocation } from "react-router-dom";

import { getUnreadCount } from "@/api/endpoints";
import { tr } from "@/lib/i18n";
import { TABS } from "@/lib/tabs";

import "@/taxo2";
import { Icon } from "@/taxo2";

/** أيقونةُ كلِّ وجهةٍ كما في اللوحة (Material Symbols) — بالمسار لا بالترتيب. */
const TAB_ICON: Record<string, string> = {
  "/": "home",
  "/wallet": "payments",
  "/account/missions": "workspace_premium",
  "/account": "person",
};

/** **و«حسابي» لا يُضاء على «المستوى»** — مسارُه يبدأ به */
const END = (to: string) => to === "/" || to === "/account";

/** هندسةُ اللوحة: الشريطُ ٩٢، والتجويفُ ١٢٨ عرضاً و٣٨ عمقاً، والدائرةُ ٥٨ */
const BAR_H = 92;
const DOT = 58;

/** شكلُ الشريط بعرض ثلاثة أضعاف الشاشة والتجويفُ في منتصفه — يُزلق بـ`translateX` وحدَه */
function bandPath(w: number) {
  const bw = w * 3, c = w * 1.5;
  return `M0 0 H${c - 64} C${c - 36} 0 ${c - 34} 38 ${c} 38 C${c + 34} 38 ${c + 36} 0 ${c + 64} 0 H${bw} V${BAR_H} H0 Z`;
}

export function BottomNavT2() {
  const { pathname } = useLocation();
  const nav = useRef<HTMLElement>(null);
  const [box, setBox] = useState({ w: typeof window === "undefined" ? 390 : window.innerWidth, rtl: true });
  const [unread, setUnread] = useState(0);

  useLayoutEffect(() => {
    const el = nav.current;
    if (!el) return;
    const read = () => setBox({ w: el.clientWidth || window.innerWidth, rtl: getComputedStyle(el).direction === "rtl" });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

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

  const active = TABS.findIndex((tab) => matchPath({ path: tab.to, end: END(tab.to) }, pathname) !== null);
  const tw = box.w / TABS.length;
  // **بلا تبويبٍ نشط** (صفحةٌ يظهر عليها الشريطُ وليست منه) يخرج التجويفُ والدائرةُ عن الشاشة
  const cx = active < 0 ? -box.w : box.rtl ? box.w - (active + 0.5) * tw : (active + 0.5) * tw;
  const badge = unread > 99 ? "99+" : String(unread);

  return (
    // **الحاويةُ لا تلتقط اللمس** كي تمرّ إيماءاتُ الخريطة من حولها — الصفُّ وحدَه يلتقط
    <nav ref={nav} aria-label={tr("التنقّل الرئيسيّ")} className="t2 t2-nav">
      <div className="t2-nav-band" aria-hidden="true">
        <svg width={box.w * 3} height={BAR_H} viewBox={`0 0 ${box.w * 3} ${BAR_H}`} style={{ transform: `translateX(${cx - box.w * 1.5}px)` }}>
          <path d={bandPath(box.w)} />
        </svg>
      </div>
      <div className="t2-nav-safe" aria-hidden="true" />
      <div className="t2-nav-dot" aria-hidden="true" style={{ transform: `translateX(${cx - DOT / 2}px)` }} />
      <div className="t2-nav-row">
        {TABS.map((tab, i) => {
          const withBadge = tab.to === "/account" && unread > 0;
          return (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={END(tab.to)}
              aria-label={withBadge ? `${tab.label}، ${tr("إشعارات غير مقروءة")}: ${badge}` : tab.label}
              className={i === active ? "t2-nav-tab on" : "t2-nav-tab"}
            >
              <span className="t2-nav-ico">
                <Icon name={TAB_ICON[tab.to] ?? "circle"} />
                {withBadge ? <span className="t2-nav-badge" aria-hidden="true">{badge}</span> : null}
              </span>
              <span className="t2-nav-label" aria-hidden="true">{tab.label}</span>
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
