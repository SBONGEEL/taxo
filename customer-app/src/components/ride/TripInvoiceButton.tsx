/** **«تنزيل الفاتورة PDF»** (أمرُ المالك ١٩/١٢، فاتورةُ الرحلة المفصّلة؛ اللوحة https://claude.ai/artifact/QocKmRKntPQxXuSPSYctEM) —
 * **نسخةُ الراكب** لرحلته المنتهية. **يظهر بجواب الخلفية وحدَه** (`GET /rides/:id/invoice`): دولةٌ مفعَّلةٌ ورحلةٌ اكتملت بعد يوم البدء —
 * **ولا قرارَ هنا**، فمطفأٌ في ليبيا والجزائر ⇐ لا زرّ. والملفُّ يُنزَّل من رابطٍ قصيرِ العمر في المتصفّح (كإيصال الشحن)، **ولا ملفَّ يُكتب
 * في التطبيق، ولا رقمَ يُحسب** — الأرقامُ كلُّها في الخلفية. */

import { useEffect, useState } from "react";

import { tripInvoiceLink, tripInvoiceState } from "@/api/endpoints";
import { tr } from "@/lib/i18n";
import { openReceiptUrl } from "@/lib/receipt";
import { Icon } from "@/taxo2";

export function TripInvoiceButton({ rideId }: { rideId: string }) {
  const [available, setAvailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    if (!rideId) return;
    void tripInvoiceState(rideId)
      .then((state) => live && setAvailable(state.available))
      .catch(() => undefined); // **فشلُ السؤال يُخفي الزرّ** ولا يمسّ التقييم
    return () => {
      live = false;
    };
  }, [rideId]);

  if (!available) return null;

  async function download() {
    setBusy(true);
    setFailed(false);
    try {
      const { url } = await tripInvoiceLink(rideId);
      await openReceiptUrl(url);
    } catch {
      setFailed(true);
    }
    setBusy(false);
  }

  return (
    <div className="t2-r10-invoice">
      <button type="button" className="t2-r10-invoice-btn" disabled={busy} onClick={() => void download()}>
        <Icon name="receipt_long" />
        <span>{busy ? tr("جارٍ تجهيز الفاتورة…") : tr("تنزيل الفاتورة PDF")}</span>
      </button>
      {failed ? <p className="t2-r10-invoice-err">{tr("تعذّر تجهيز الفاتورة — أعد المحاولة")}</p> : null}
    </div>
  );
}
