/** **زرُّ «نقاط الهدايا» في الرئيسيّة** (إضافةُ المالك ١٨/١٢ على أمر الرفع ٦٧ — لوحةُ Claude Design «زرّ نقاط الهدايا في الرئيسيّة»).
 *
 * - كبسولةٌ تفتح صفحةَ نقاط الهدايا ومتجرها مباشرةً (`/gift-points`)، **تحت «إلى أين؟» بجانب «باقاتي»** — لا فوق الخريطة ولا بجانب زرّ الطلب.
 * - **بريقٌ يعبرها كلَّ ٦٫٥ ثانية** ومعه حلقةٌ ونجمتان وهزّةُ غطاء الهديّة — `transform` و`opacity` وحدَهما (لا رسمَ يُعاد)، ٠٫٩ ث نشاطٌ ثمّ سكون.
 * - **«تقليل الحركة» في الهاتف أو الجهازُ الضعيف (`html.t2-calm`) ⇐ لا حركةَ أصلاً** وتبقى حلقةٌ ساكنة (`gift-shortcut.css`).
 * - **لا يُرسم شيءٌ** حيث نقاطُ الهدايا مطفأةٌ في دولة الحساب — كزرّها في المحفظة.
 */
import { useNavigate } from "react-router-dom";

import { useCountryConfig } from "@/lib/config";
import { tr } from "@/lib/i18n";
import { useSession } from "@/lib/session";
import "./gift-shortcut.css";

const SPARK = "M5 0 6 4 10 5 6 6 5 10 4 6 0 5 4 4Z";

/** `tile`: **بلاطةٌ في الرئيسيّة** بجانب بلاطة «باقاتي» وبمقاسها، وتحت الاسم «متجر الهدايا» (إعادةُ تصميم ١٨/١٢) — والكبسولةُ كما كانت بلاه. */
export function GiftShortcut({ className, tile = false }: { className?: string; tile?: boolean }) {
  const navigate = useNavigate();
  const { user } = useSession();
  const enabled = useCountryConfig(user?.country_code)?.features.gift_points_enabled === true;
  if (!enabled) return null;
  const classes = ["gsc", tile ? "tile" : null, className].filter(Boolean).join(" ");
  return (
    <button type="button" className={classes} onClick={() => navigate("/gift-points")}>
      <span className="gsc-orb" aria-hidden="true">
        <span className="gsc-ring" />
        <span className="gsc-ball">
          <svg className="gsc-lid" width="18" height="18" viewBox="0 0 24 24" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3.5" y="9" width="17" height="11.5" rx="2" />
            <path d="M2.5 9h19M12 9v11.5M12 9C10 5 6.5 5 7 7.5 7.4 9 12 9 12 9Zm0 0c2-4 5.5-4 5-1.5C16.6 9 12 9 12 9Z" />
          </svg>
        </span>
        <svg className="gsc-spark a" viewBox="0 0 10 10">
          <path d={SPARK} />
        </svg>
        <svg className="gsc-spark b" viewBox="0 0 10 10">
          <path d={SPARK} />
        </svg>
      </span>
      {tile ? (
        <span className="gsc-text">
          <span className="gsc-label">{tr("نقاط الهدايا")}</span>
          <span className="gsc-sub">{tr("متجر الهدايا")}</span>
        </span>
      ) : (
        <>
          <span className="gsc-label">{tr("نقاط الهدايا")}</span>
          <svg className="gsc-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M14 6l-6 6 6 6" />
          </svg>
        </>
      )}
      <span className="gsc-clip" aria-hidden="true">
        <span className="gsc-sheen" />
      </span>
    </button>
  );
}
