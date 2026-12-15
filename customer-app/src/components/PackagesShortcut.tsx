/** **اختصارا «باقاتي»** (أمرُ المالك ٢٠٢٦-١٢-١٥/٦د و٦هـ — لوحةُ «Shortcuts» المعتمدة، وملاحظتُه ٦).
 *
 * - `PackagesAccountCard` بطاقةٌ في «حسابي»، و`PackagesHomeChip` شريحةٌ صغيرةٌ في الرئيسيّة **لا تزاحم «إلى أين؟»**.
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

function useMyPackages(): MyKmPackages | null {
  const [data, setData] = useState<MyKmPackages | null>(null);
  useEffect(() => {
    let live = true;
    getMyKmPackages()
      .then((value) => {
        if (live) setData(value);
      })
      .catch(() => undefined);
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

export function PackagesHomeChip() {
  const navigate = useNavigate();
  const data = useMyPackages();
  if (!data || (!data.enabled && data.packages.length === 0)) return null;
  const current = data.packages[0] ?? null;
  return (
    <div className="pks-home">
      <button type="button" className="pks-chip" onClick={() => navigate("/packages")}>
        <span className="pks-dot" aria-hidden="true" />
        {current ? tr("{0} كم في باقتك", { 0: km(data.km) }) : invite(data)}
        <Icon name="chevron_left" className="pks-chev" />
      </button>
    </div>
  );
}
