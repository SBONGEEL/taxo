/** **«الدفع من باقة الكيلومترات»** في ورقة الطلب (أمرُ المالك ٢٠٢٦-١٢-١٣ — SPEC §١٦٧، لوحةُ التصميم «RideRequest» و«RiderLimits»).
 *
 * الخلفيةُ تقول قبل الطلب أتصلح الباقةُ وكم تخصم وكم يبقى (`estimate.package`) — **ولا حسابَ هنا**. وحالتان لهما بطاقتُهما (ملاحظةُ المالك ٢):
 * **الرصيدُ لا يكفي** (اشحن كيلومتراتٍ إضافيّة أو اطلبها عاديّة) و**الرحلةُ أطولُ من الحدّ** (تُطلب عاديّةً مدفوعة). وما سواهما لا يُرسم.
 */
import { useNavigate } from "react-router-dom";

import type { RideEstimate } from "@/api/types";
import { tr } from "@/lib/i18n";
import { digits, formatMoney } from "@/lib/utils";
import { Icon, Switch } from "@/taxo2";

function km(value: string): string {
  const trimmed = value.includes(".") ? value.replace(/0+$/, "").replace(/\.$/, "") : value;
  return digits(trimmed);
}

export function PackageOptionT2({
  estimate,
  on,
  onChange,
}: {
  estimate: RideEstimate;
  on: boolean;
  onChange: (next: boolean) => void;
}) {
  const navigate = useNavigate();
  const quote = estimate.package;
  if (!quote) return null;

  if (quote.eligible) {
    return (
      <div className="t2-schedule">
        <button type="button" role="switch" aria-checked={on} className="t2-guarantee" onClick={() => onChange(!on)}>
          <span className="t2-share-main">
            <span className="t2-share-title">
              <Icon name="confirmation_number" />
              {tr("الدفع من باقة الكيلومترات")}
            </span>
            <span className="t2-share-body">
              {tr("تخصم {0} كم · يبقى {1} كم", {
                0: km(quote.km_needed),
                1: km(String(Math.max(0, Number(quote.km_left) - Number(quote.km_needed)))),
              })}
            </span>
          </span>
          <Switch on={on} />
        </button>
        {on ? (
          <p className="t2-sheet-fine">
            {tr("المسافةُ مقرّبةً لنصف كيلو مع فتح العدّاد. وإن طالت الرحلةُ عن المقدَّر يُخصم الفرقُ من باقتك، وما لا يغطّيه رصيدُها تدفعه كالعادة.")}
          </p>
        ) : null}
      </div>
    );
  }

  if (quote.reason === "insufficient") {
    return (
      <div className="t2-schedule" role="note">
        <p className="t2-share-title">
          <Icon name="confirmation_number" />
          {tr("رصيدُ باقتك لا يكفي هذه الرحلة")}
        </p>
        <p className="t2-sheet-fine">
          {tr("تحتاج {0} كم ومعك {1} كم.", { 0: km(quote.km_needed), 1: km(quote.km_left) })}
        </p>
        <button type="button" className="t2-btn ghost" onClick={() => navigate("/packages")}>
          {tr("اشحن كيلومتراتٍ إضافيّة")}
        </button>
        <p className="t2-sheet-fine">
          {tr("أو اطلبها رحلةً عاديّةً مدفوعة · نحو {0}", { 0: formatMoney(estimate.estimated_fare, estimate.currency) })}
        </p>
      </div>
    );
  }

  if (quote.reason === "too_long") {
    return (
      <div className="t2-schedule" role="note">
        <p className="t2-share-title">
          <Icon name="confirmation_number" />
          {tr("الرحلةُ أطولُ من حدِّ الباقة")}
        </p>
        <p className="t2-sheet-fine">
          {tr("الباقةُ للرحلات حتى {0} كم. تُطلب هذه رحلةً عاديّةً مدفوعة · نحو {1}", {
            0: km(quote.max_trip_km),
            1: formatMoney(estimate.estimated_fare, estimate.currency),
          })}
        </p>
      </div>
    );
  }

  if (quote.reason === "surge_off") {
    return <p className="t2-sheet-fine">{tr("الباقةُ لا تعمل في هذا الوقت — تُطلب الرحلةُ مدفوعةً كالعادة.")}</p>;
  }
  return null;
}
