/** **شريطُ «وضع تجريبي» في كلِّ شاشة** (أمرُ المالك ٢٠٢٦-١٠-١٥، SPEC §٧٦-ن/٢).
 *
 * فوق كلِّ شيء ولا يُغلق — **من في العرض يعرف أنه في العرض أينما كان**، ومنه يخرج: الخروجُ يمحو العرضَ كلَّه ويعيد الترحيب، والتسجيلُ
 * بعده هو التسجيلُ المعتاد بالتحقّق من الرقم.
 *
 * **وهو أوّلُ سطرٍ في كلِّ صفحةٍ لا شريطٌ ثابتٌ فوقها** (أمرُ المالك ٢٠٢٦-١٢-١٥ الثالث — «لا شريطَ ثابتاً في الأعلى، ولا شيءَ مخفيّاً»):
 * قِيس على S21 أنه كان يغطّي «الوضع الليلي» في رئيسيّة الراكب و«اليوم/الأسبوع» في محفظة الكابتن. **فصار له مكانُه**: الصفحةُ كلُّها تبدأ
 * تحته (`html.t2-demo #root` في `demo-banner.css`)، **ويمضي مع التمرير** كأنه من الصفحة — يرتفع بقدر ما تمرّر أيُّ صندوقٍ عموديٍّ حتى
 * يغيب تحت شريط الساعة، ويعود في أعلى كلِّ صفحةٍ جديدة.
 */

import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

import { tokens } from "@/api/client";
import { demoReset } from "@/demo/engine";
import { demoActive, leaveDemo } from "@/demo/mode";
import { useConfig } from "@/lib/config";
import { tr } from "@/lib/i18n";

import "./demo-banner.css";

function exitDemo() {
  leaveDemo();
  demoReset();
  tokens.clear();
  window.location.replace("/");
}

/** أقصى ما يرتفعه الشريطُ: حتى يغيب كلُّه تحت شريط الساعة (ارتفاعُه ٣٢ ومكانُه ٦ تحت الشريط) */
const HIDE = 48;

export function DemoBanner() {
  const { config } = useConfig();
  const { pathname } = useLocation();
  const pill = useRef<HTMLDivElement>(null);
  // **المفتاحُ يسري على من دخل قبل إطفائه** (أمرُ المالك ٢٠٢٦-١٢-١٠): العرضُ حالٌ على الجهاز (`taxo.demo`)، فكان من بدأه قبل أن
  // يُطفئ المالكُ «الوضع التجريبي» يبقى فيه ويرى «وضع تجريبي / خروج» والمفتاحُ مطفأ. **فالإعدادُ الحيُّ يحكم**: مطفأٌ ⇐ خروجٌ
  // كالخروج بالزرّ نفسِه (يمحو العرضَ ويعيد الترحيب). **وغيابُ الإعداد ليس إطفاءً** — لا يُخرج أحداً قبل أن يصل الجواب.
  const off = config !== null && config !== undefined && !config.guest_mode?.driver;
  const active = demoActive();
  const shown = active && !off;
  useEffect(() => {
    if (off && active) exitDemo();
  }, [off, active]);
  // **مكانُه في الصفحة**: الجذرُ يبدأ تحته ما دام ظاهراً (صنفٌ لا `:has` — WebView القديمُ لا يعرفه)
  useEffect(() => {
    document.documentElement.classList.toggle("t2-demo", shown);
    return () => document.documentElement.classList.remove("t2-demo");
  }, [shown]);
  // **ويمضي مع التمرير**: أيُّ صندوقٍ عموديٍّ تمرّر (المستندُ في الراكب، وصناديقُ الصفحات في الكابتن) يرفعه بقدره
  useEffect(() => {
    if (!shown) return;
    const move = (event: Event) => {
      const box = event.target === document ? document.scrollingElement : event.target;
      if (!(box instanceof Element) || !pill.current) return;
      if (box !== document.scrollingElement && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) return;
      if (box.scrollHeight - box.clientHeight < 2) return;
      pill.current.style.setProperty("--demo-lift", `${-Math.min(box.scrollTop, HIDE)}px`);
    };
    document.addEventListener("scroll", move, { capture: true, passive: true });
    return () => document.removeEventListener("scroll", move, { capture: true });
  }, [shown]);
  // **ويعود في أعلى كلِّ صفحةٍ جديدة**
  useEffect(() => {
    pill.current?.style.removeProperty("--demo-lift");
  }, [pathname]);
  if (!shown) return null;
  return (
    <div ref={pill} className="demo-banner" role="status" data-demo-banner>
      <span className="demo-banner-dot" aria-hidden="true" />
      <span className="demo-banner-text">{tr("وضع تجريبي")}</span>
      <button
        type="button"
        className="demo-banner-exit"
        onClick={exitDemo}
      >
        {tr("خروج")}
      </button>
    </div>
  );
}
