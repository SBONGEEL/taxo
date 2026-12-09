/** **شريطُ «وضع تجريبي» في كلِّ شاشة** (أمرُ المالك ٢٠٢٦-١٠-١٥، SPEC §٧٦-ن/٢).
 *
 * فوق كلِّ شيء ولا يُغلق — **من في العرض يعرف أنه في العرض أينما كان**، ومنه يخرج: الخروجُ يمحو العرضَ كلَّه ويعيد الترحيب، والتسجيلُ
 * بعده هو التسجيلُ المعتاد بالتحقّق من الرقم.
 */

import { useEffect } from "react";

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

export function DemoBanner() {
  const { config } = useConfig();
  // **المفتاحُ يسري على من دخل قبل إطفائه** (أمرُ المالك ٢٠٢٦-١٢-١٠): العرضُ حالٌ على الجهاز (`taxo.demo`)، فكان من بدأه قبل أن
  // يُطفئ المالكُ «الوضع التجريبي» يبقى فيه ويرى «وضع تجريبي / خروج» والمفتاحُ مطفأ. **فالإعدادُ الحيُّ يحكم**: مطفأٌ ⇐ خروجٌ
  // كالخروج بالزرّ نفسِه (يمحو العرضَ ويعيد الترحيب). **وغيابُ الإعداد ليس إطفاءً** — لا يُخرج أحداً قبل أن يصل الجواب.
  const off = config !== null && config !== undefined && !config.guest_mode?.driver;
  const active = demoActive();
  useEffect(() => {
    if (off && active) exitDemo();
  }, [off, active]);
  if (!active || off) return null;
  return (
    <div className="demo-banner" role="status" data-demo-banner>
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
