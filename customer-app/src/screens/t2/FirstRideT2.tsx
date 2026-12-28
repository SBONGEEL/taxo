/** **«رحلتك الأولى علينا» — «التذكرة»** (الاقتراحُ الأوّلُ الذي أقرّه المالك ٢٠٢٦-١٢-٢٣، https://claude.ai/artifact/2s2swCrRqh8kp8y15yfCwR).
 *
 * تذكرةٌ واحدةٌ في ثلاثة مواضع: **الرئيسيّة** (وكعبُها «إلى أين؟») · **التأكيد** (الأجرةُ، وما تدفعه TAXO، وما يبقى) · **والكباتن مشغولون**
 * (التذكرةُ محفوظة). **والمبالغُ من الخلفية كما هي**، والسيّارةُ من سيّارات الفئات نفسِها، والنصُّ على البرتقاليّ داكنٌ دائماً.
 */
import { useEffect, useState } from "react";

import { estimateRide } from "@/api/endpoints";
import type { Currency, FirstRideOffer, FirstRideShare, Ride, VehicleCategory } from "@/api/types";
import { useBackLayer } from "@/lib/back-layers";
import { busyLines, nothingDue, spokenAmount } from "@/lib/first-ride";
import { tr } from "@/lib/i18n";
import { CATEGORY_ICON, PAYMENT_METHOD_LABEL } from "@/lib/labels";
import { compactAmount } from "@/lib/order-sheet";
import type { PayableMethod } from "@/lib/payment";
import { currencyLabel, formatAmount } from "@/lib/utils";
import { Icon } from "@/taxo2";
import { carKey, carSrc, carSrcSet } from "@/taxo2/cars";

import { NoteT2 } from "./KitT2";
import "./first-ride.css";

/** السيّارةُ على البرتقاليّ — **النهاريّةُ في المظهرين**: التذكرةُ برتقاليّةٌ فيهما معاً. */
function TicketCar({ category }: { category: VehicleCategory }) {
  const key = carKey(CATEGORY_ICON[category] ?? "local_taxi", category);
  return (
    <img className="fr-car" src={carSrc(key, false)} srcSet={carSrcSet(key, false)} sizes="240px" alt="" aria-hidden="true" decoding="async" />
  );
}

function TicketFace({ category }: { category: VehicleCategory }) {
  return (
    <>
      <TicketCar category={category} />
      <h2 className="fr-title">
        {tr("رحلة مجانية")}
        <br />
        {tr("علينا")}
      </h2>
    </>
  );
}

/** **الرئيسيّة** — مكانَ حقل «إلى أين؟» وبفعله نفسِه: العرضُ وأوّلُ خطوةٍ إليه شيءٌ واحد. */
export function FirstRideTicketT2({ offer, category, onWhereTo }: { offer: FirstRideOffer; category: VehicleCategory; onWhereTo: () => void }) {
  const limit = spokenAmount(offer.max_amount, offer.currency);
  return (
    <>
      <div className="fr-ticket" data-testid="first-ride-ticket">
        <div className="fr-face">
          <TicketFace category={category} />
          <p className="fr-limit">{tr("حتى {0}", { 0: limit })}</p>
        </div>
        <div className="fr-stub">
          <button type="button" className="fr-where" onClick={onWhereTo}>
            <Icon name="search" className="fr-where-icon" />
            <span className="fr-where-text">{tr("إلى أين؟")}</span>
            <span className="fr-where-go" aria-hidden="true">
              <Icon name="arrow_back" />
            </span>
          </button>
        </div>
      </div>
      <p className="fr-fine">
        {tr("إذا زادت الأجرة عن {0} تدفع الفرق فقط.", { 0: limit })}
        {offer.all_services ? ` ${tr("تشمل كل خدمات الرحلات.")}` : ""}
      </p>
    </>
  );
}

function Money({ amount, currency, minus = false }: { amount: string; currency: string; minus?: boolean }) {
  return (
    <span className="fr-money">
      <span dir="ltr" className="t2-num">
        {minus ? "−" : ""}
        {compactAmount(formatAmount(amount, currency))}
      </span>{" "}
      <small>{currencyLabel(currency)}</small>
    </span>
  );
}

export interface FirstRideQuoteProps {
  quote: FirstRideShare;
  /** الأجرةُ التي يُطرح منها (`useConfirmRide.freeFare`) */
  fare: string;
  currency: string;
  method: PayableMethod | null;
  /** من يدفع الباقي حين ليس صاحبَ الطلب */
  payer?: "recipient" | "passenger" | null;
}

/** من يدفع الباقي — باسمه */
export function firstRidePayer(payer: "recipient" | "passenger" | null): string {
  return payer === "recipient" ? tr("يدفع المستلم") : payer === "passenger" ? tr("يدفع الراكب") : tr("تدفع أنت");
}

/** **التأكيد** — ثلاثةُ أرقامٍ: الأجرةُ، وما تدفعه TAXO، **وما يدفعه الراكبُ كبيراً**. */
export function FirstRideQuoteT2({ quote, fare, currency, method, payer = null }: FirstRideQuoteProps) {
  const free = nothingDue(quote.due_amount);
  return (
    <>
      <section className="fr-quote" aria-label={tr("رحلة مجانية علينا")} data-testid="first-ride-quote">
        <div className="fr-quote-head">
          <span>{quote.max_amount ? tr("رحلة مجانية علينا، حتى {0}", { 0: spokenAmount(quote.max_amount, currency as Currency) }) : tr("رحلة مجانية علينا")}</span>
          <Icon name="confirmation_number" />
        </div>
        <div className="fr-quote-row">
          <span>{tr("أجرة الرحلة")}</span>
          <Money amount={fare} currency={currency} />
        </div>
        <div className="fr-quote-row ours">
          <span>{tr("تدفع عنك TAXO")}</span>
          {/* لا شيءَ عليه ⇒ السطران برقمٍ واحد: الأجرةُ معروضةٌ مقرَّبة، والدفعةُ بدقّتها */}
          <Money amount={free ? fare : quote.covered_amount} currency={currency} minus />
        </div>
        <div className="fr-tear" aria-hidden="true" />
        <div className="fr-quote-due">
          <span>{firstRidePayer(payer)}</span>
          <Money amount={quote.due_amount} currency={currency} />
        </div>
      </section>
      <p className="fr-quote-note">
        <span>{free ? tr("لا شيء عليك في هذه الرحلة") : method === "cash" || method === null || payer !== null ? tr("الفرق فقط، نقداً للكابتن") : tr("الفرق فقط — {0}", { 0: PAYMENT_METHOD_LABEL[method] })}</span>
        <Icon name={free ? "verified" : "payments"} />
      </p>
    </>
  );
}

/** ما يقوله زرُّ الطلب حين تحمل الرحلةُ العرض. */
export function firstRideCta(quote: FirstRideShare, currency: string): string {
  const due = quote.due_amount;
  return nothingDue(due)
    ? tr("اطلب رحلتك المجانية")
    : tr("اطلب وادفع {0}", { 0: `${compactAmount(formatAmount(due, currency))} ${currencyLabel(currency)}` });
}

/** **«الكباتن مشغولون حالياً»** — لا «لم نجد كابتناً»: العرضُ باقٍ، وله أن يحاول ثانيةً أو يطلب الآن ويدفع (**ولا يضيع عرضُه بها**). */
export function FirstRideBusyT2({
  ride,
  message,
  onRetry,
  onPay,
  onDismiss,
  error,
}: {
  ride: Ride;
  /** نصُّ اللوحة — وبلاه نصُّها الافتراضيّ */
  message: string | null;
  onRetry: () => Promise<void>;
  onPay: () => Promise<void>;
  onDismiss: () => void;
  error: string | null;
}) {
  const [busy, setBusy] = useState<"retry" | "pay" | null>(null);
  // **وزرُّ الرجوع يغلقها** (SPEC §٩٣-ب) — وأثناء الإرسال لا يُغلق
  useBackLayer(busy === null, onDismiss);
  // **سعرُ «الآن وادفع» يُسأل من جديد** — الطلبُ التالي رحلةٌ جديدةٌ بسعرها، ولا يُعرض رقمُ الرحلة التي انتهت
  const [fare, setFare] = useState<{ amount: string; currency: string } | null>(null);
  useEffect(() => {
    let cancelled = false;
    estimateRide({
      pickup: ride.pickup,
      dropoff: ride.dropoff,
      vehicle_category: ride.vehicle_category,
      stops: ride.stops.map((stop) => ({ lat: stop.lat, lng: stop.lng })),
    })
      .then((next) => !cancelled && setFare({ amount: next.estimated_fare, currency: next.currency }))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [ride.id]);
  const { title, hint } = busyLines(message);
  const run = async (kind: "retry" | "pay", action: () => Promise<void>) => {
    setBusy(kind);
    try {
      await action();
    } finally {
      setBusy(null);
    }
  };
  return (
    <section className="t2 fr-busy" role="dialog" aria-label={title}>
      <button type="button" className="fr-busy-close" onClick={onDismiss} aria-label={tr("العودة إلى الرئيسية")}>
        <Icon name="close" />
      </button>
      <div className="fr-busy-main">
        <div className="fr-ticket kept">
          <div className="fr-face">
            <TicketFace category={ride.vehicle_category} />
          </div>
          <div className="fr-stub">
            <Icon name="verified" />
            <span>{tr("محفوظة لك")}</span>
          </div>
        </div>
        <h3 className="fr-busy-title">{title}</h3>
        <p className="fr-busy-text">{hint ? tr("{0}، وعرضك يبقى كما هو.", { 0: hint }) : tr("عرضك يبقى كما هو.")}</p>
      </div>
      <div className="fr-busy-actions">
        {error ? <NoteT2 tone="danger">{error}</NoteT2> : null}
        <button type="button" className="t2-button primary" disabled={busy !== null} aria-busy={busy === "retry"} onClick={() => void run("retry", onRetry)}>
          {tr("حاول مرة ثانية")}
        </button>
        <button type="button" className="t2-button secondary" disabled={busy !== null} aria-busy={busy === "pay"} onClick={() => void run("pay", onPay)}>
          {fare
            ? tr("اطلب الآن وادفع {0}", { 0: `${compactAmount(formatAmount(fare.amount, fare.currency))} ${currencyLabel(fare.currency)}` })
            : tr("اطلب الآن وادفع الأجرة")}
        </button>
      </div>
    </section>
  );
}
