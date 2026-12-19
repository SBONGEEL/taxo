/** **«تنزيل الفاتورة PDF»** (أمرُ المالك ١٩/١٢، فاتورةُ الرحلة المفصّلة؛ اللوحة https://claude.ai/artifact/QocKmRKntPQxXuSPSYctEM) —
 * **نسخةُ الكابتن** (الأجرة، واقتطاعاتُه، وصافيه) لرحلته المنتهية. **يظهر بجواب الخلفية وحدَه** (`GET /rides/:id/invoice`): دولةٌ مفعَّلةٌ
 * ورحلةٌ اكتملت بعد يوم البدء — فمطفأٌ في ليبيا والجزائر ⇐ لا زرّ. والملفُّ من رابطٍ قصيرِ العمر في المتصفّح (كإيصال الشحن)،
 * **ولا ملفَّ يُكتب في التطبيق، ولا رقمَ يُحسب** — الأرقامُ كلُّها في الخلفية. */

import { useEffect, useState } from "react";

import { tripInvoiceLink, tripInvoiceState } from "@/api/endpoints";
import { Button } from "@/components/ui/Button";
import { tr } from "@/lib/i18n";
import { openReceiptUrl } from "@/lib/receipt";
import { Icon } from "@/taxo2";

/** `look`: **`t2`** في شاشة التحصيل (رموزُ `.t2`)، و**`classic`** في شاشة التقييم القديمة — زرُّ `Button` الثانويُّ نفسُه، فرموزُ `.t2` لا تبلغها. */
export function TripInvoiceButton({ rideId, look = "t2" }: { rideId: string; look?: "t2" | "classic" }) {
  const [available, setAvailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    if (!rideId) return;
    void tripInvoiceState(rideId)
      .then((state) => live && setAvailable(state.available))
      .catch(() => undefined); // **فشلُ السؤال يُخفي الزرّ** ولا يمسّ التحصيل ولا التقييم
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

  const label = busy ? tr("جارٍ تجهيز الفاتورة…") : tr("تنزيل الفاتورة PDF");
  const failure = tr("تعذّر تجهيز الفاتورة — أعد المحاولة");
  if (look === "classic")
    return (
      <div className="mt-12">
        <Button variant="secondary" className="w-full" loading={busy} onClick={() => void download()}>
          {label}
        </Button>
        {failed ? <p className="mt-6 text-12.5 text-danger">{failure}</p> : null}
      </div>
    );
  return (
    <div className="t2-invoice">
      <button type="button" className="t2-invoice-btn" disabled={busy} onClick={() => void download()}>
        <Icon name="receipt_long" />
        <span>{label}</span>
      </button>
      {failed ? <p className="t2-invoice-err">{failure}</p> : null}
    </div>
  );
}
