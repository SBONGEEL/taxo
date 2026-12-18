/** **اختصارا «باقاتي»** (أمرُ المالك ٢٠٢٦-١٢-١٥/٦د و٦هـ — لوحةُ «Shortcuts» المعتمدة، وملاحظتُه ٦).
 *
 * - `PackagesAccountCard` بطاقةٌ في «حسابي»، و`PackagesHomeTile` بلاطةٌ في الرئيسيّة بجانب «نقاط الهدايا» **لا تزاحم «إلى أين؟»**.
 * - **للمشترك**: الكيلومتراتُ الباقية (وتاريخُ الانتهاء في البطاقة). **ولغيره دعوةٌ بميزةٍ حقيقيّة لا بسعر الكيلو** (ملاحظةُ المالك ٦):
 *   «السعرُ ثابتٌ ليلاً ونهاراً بلا زيادة الليل والذروة» **حين يكون ذلك صحيحاً** (`surge_mode = exempt`)، وإلا دعوةٌ عامّة.
 * - **لا يُرسم شيءٌ** حيث الباقاتُ مطفأةٌ وليس للراكب باقة — كزرّ «باقاتي» في المحفظة.
 */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { getMyKmPackages, type MyKmPackages } from "@/api/endpoints";
import { tr } from "@/lib/i18n";
import { DISPLAY_LOCALE, digits } from "@/lib/utils";
import { Icon } from "@/taxo2";
import "./packages-shortcut.css";

function km(value: string): string {
  const trimmed = value.includes(".") ? value.replace(/0+$/, "").replace(/\.$/, "") : value;
  return digits(trimmed);
}

/** `undefined` ما دام الطلبُ جارياً، و`null` إن سقط — فالرئيسيّةُ تحجز مكانَ البلاطة في الأولى وتطويه في الثانية. */
function useMyPackages(): MyKmPackages | null | undefined {
  const [data, setData] = useState<MyKmPackages | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    getMyKmPackages()
      .then((value) => {
        if (live) setData(value);
      })
      .catch(() => {
        if (live) setData(null);
      });
    return () => {
      live = false;
    };
  }, []);
  return data;
}

function invite(data: MyKmPackages): string {
  return data.surge_mode === "exempt"
    ? tr("سعرٌ ثابتٌ ليلاً ونهاراً — بلا زيادة الليل والذروة")
    : tr("ادفع مرّةً واركب بالكيلومتر");
}

export function PackagesAccountCard() {
  const navigate = useNavigate();
  const data = useMyPackages();
  if (!data || (!data.enabled && data.packages.length === 0)) return null;
  const current = data.packages[0] ?? null;
  return (
    <button type="button" className="pks-card" onClick={() => navigate("/packages")}>
      <span className="pks-tile" aria-hidden="true">
        <Icon name="confirmation_number" />
      </span>
      <span className="pks-main">
        <span className="pks-title">{tr("باقاتي")}</span>
        <span className="pks-line">
          {current
            ? tr("{0} كم باقية · تنتهي {1}", {
                0: km(data.km),
                1: new Date(current.expires_at).toLocaleDateString(DISPLAY_LOCALE, { weekday: "long", day: "numeric", month: "long" }),
              })
            : invite(data)}
        </span>
      </span>
      <Icon name="chevron_left" className="pks-chev" />
    </button>
  );
}

/** آخرُ ما عُرف في هذا الهاتف: أتظهر البلاطة؟ — فلا تُحجز مساحةٌ تُطوى بعد لحظة لمن لا باقاتَ في دولته. */
const SHOWN = "taxo.pks.home";

function readShown(): boolean {
  try {
    return window.localStorage.getItem(SHOWN) !== "0";
  } catch {
    return true;
  }
}

function writeShown(shown: boolean): void {
  try {
    window.localStorage.setItem(SHOWN, shown ? "1" : "0");
  } catch {
    // تخزينٌ ممنوع — يُحجز المكانُ في كلِّ فتحةٍ كما لو لم يُعرف
  }
}

/** **بلاطةُ «باقاتي» في الرئيسيّة** (إعادةُ تصميم ١٨/١٢) — بجانب «نقاط الهدايا» بالحجم نفسِه، وسطرُها سطرٌ واحد (كانت شريحةً في سطرين).
 * **وما دام الطلبُ جارياً مكانُها محجوزٌ بهيكلٍ ساكن** بارتفاعها، فلا يتحرّك ما تحتها حين تصل. */
export function PackagesHomeTile() {
  const navigate = useNavigate();
  const data = useMyPackages();
  const shown = !!data && (data.enabled || data.packages.length > 0);
  useEffect(() => {
    if (data !== undefined) writeShown(shown);
  }, [data, shown]);
  if (data === undefined) return readShown() ? <span className="pks-htile skel" aria-hidden="true" /> : null;
  if (!data || !shown) return null;
  const current = data.packages[0] ?? null;
  return (
    <button type="button" className="pks-htile" onClick={() => navigate("/packages")}>
      <span className="pks-htile-icon" aria-hidden="true">
        <Icon name="confirmation_number" />
      </span>
      <span className="pks-htile-text">
        <span className="pks-htile-title">{tr("باقاتي")}</span>
        <span className="pks-htile-sub">{current ? tr("{0} كم في باقتك", { 0: km(data.km) }) : invite(data)}</span>
      </span>
    </button>
  );
}
