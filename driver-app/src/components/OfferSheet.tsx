/** بطاقة الطلب الواردة — SPEC القسم 12/3، وشكلُها من `DESIGN.md` §2.10/5.3.
 *
 * **العدّاد يُحسب من لحظة الانتهاء لا بعدّ تنازلي مستقل**: عدّادٌ ينقص كل
 * ثانية ينجرف مع كل إعادة رسم، وبطاقةٌ مهلتُها عشرون ثانية لا تحتمل انجرافاً.
 * والمهلة نفسها من الخلفية (`expires_in_seconds`) لا رقمٌ مكتوبٌ هنا.
 *
 * والحلقة من §2.10 حرفاً: SVG بـ`viewBox="0 0 56 56"` مُدارةٌ `-90deg`،
 * دائرتان `r=26` بعرض 3.5، و`stroke-dasharray: 163`، والإزاحة
 * `(1 − المتبقي/الكل) × 163` بانتقالٍ `1s linear`.
 *
 * ولا تحمل هوية الراكب: نقطةُ الانطلاق والمسافة إليها والسعر والمهلة فقط.
 */

import { useEffect, useState } from "react";

import type { Offer } from "@/lib/ride";
import { bookedTime } from "@/lib/rideFormat";
import { digits, formatAmount } from "@/lib/utils"; import { tr } from "@/lib/i18n";

const DASH = 163;

interface Props {
  offer: Offer;
  currencyLabel: string;
  categoryLabel: string;
  /** **«كاش»** — و`null` تعني «لم تُعرف بعد» لا «لا توجد». */
  methodLabel: string | null;
  busy: boolean;
  onAccept: () => void;
  onDecline: () => void;
}

/** **ثوانٍ باقيةٌ من لحظة الانتهاء — بيتٌ واحدٌ للبطاقتين** (القائمة وC05 في `screens/t2`). */
export function useOfferCountdown(offer: Offer): number {
  const [left, setLeft] = useState(() =>
    Math.max(0, Math.ceil((offer.expiresAt - Date.now()) / 1_000)),
  );

  useEffect(() => {
    const timer = window.setInterval(() => {
      setLeft(Math.max(0, Math.ceil((offer.expiresAt - Date.now()) / 1_000)));
    }, 250);
    return () => window.clearInterval(timer);
  }, [offer.expiresAt]);

  return left;
}

export function OfferSheet({
  offer,
  currencyLabel,
  categoryLabel,
  methodLabel,
  busy,
  onAccept,
  onDecline,
}: Props) {
  const left = useOfferCountdown(offer);

  const offset = Math.round((1 - left / offer.totalSeconds) * DASH);

  return (
    <div className="absolute inset-0 z-50 animate-fadein bg-dim">
      {/* **بطاقةٌ عائمةٌ لا ورقةٌ من حافةٍ إلى حافة** — التصميمُ
          (`mobile-app-design-request`، الشاشة ٠١) يعوّمها بهامشِ ١٢ ويستدير
          بها ٢٦ من جوانبها الأربعة، **وحافّتان ملتصقتان بالشاشة تُقرآن ورقةَ
          نظامٍ لا بطاقةً داخل التطبيق** — وهو الفرقُ الذي ترسمه الشاشةُ ٠٢ */}
      <div className="absolute inset-x-0 bottom-0 animate-slideup px-12 pb-14">
        {/* **شارةُ «نغمة + اهتزاز» فوق البطاقة** — والحركةُ جزءٌ من الرسم لا
            زينة: هي ما يقول للكبتن إنّ صوتاً يعمل الآن، فمن رآها ولم يسمع
            شيئاً عرف أنّ الصوتَ مطفأٌ في هاتفه لا أنّ الطلبَ صامت */}
        <div className="mb-10 flex justify-center">
          <div className="flex animate-shake items-center gap-8 rounded-full border border-line bg-surface px-14 py-7 text-ok">
            <span className="flex items-center gap-2">
              <span className="eqb eqb-1" />
              <span className="eqb eqb-2" />
              <span className="eqb eqb-3" />
            </span>
            <span className="text-11 font-bold">{tr("نغمة + اهتزاز")}</span>
          </div>
        </div>
        <div className="rounded-26 border border-line bg-surface px-18 pb-20 pt-18 shadow-offer">
        <div className="mb-15 flex items-center gap-13">
          <div className="relative size-54 shrink-0">
            <svg
              width="54"
              height="54"
              viewBox="0 0 56 56"
              className="-rotate-90"
            >
              <circle
                cx="28"
                cy="28"
                r="26"
                fill="none"
                stroke="var(--brd)"
                strokeWidth="3.5"
              />
              <circle
                cx="28"
                cy="28"
                r="26"
                fill="none"
                stroke="var(--tx)"
                strokeWidth="3.5"
                strokeDasharray={DASH}
                strokeDashoffset={offset}
                style={{ transition: "stroke-dashoffset 1s linear" }}
              />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-17 font-bold text-ink">
              {digits(String(left))}
            </span>
          </div>

          <div className="flex-1">
            {/* شارةُ الطلب النسائي (المرحلة 10-ج): وصفُ الطلب لا هويةُ صاحبته.
                ومكانُها فوق السعر لأنها تُقرأ **قبل** قرار القبول لا بعده —
                كبتنٌ يقبل ثم يكتشف أنه ليس أهلاً للطلب يُلغي، وإلغاءٌ كان
                يمكن تجنّبه ببضع بكسلات. ولا تظهر على طلبٍ بلا تفضيل */}
            {offer.ride.gender_preference !== "any" ? (
              <span className="mb-4 inline-block rounded-full border border-brand-brd bg-brand-soft px-9 py-3 text-10 font-bold text-brand">
                {tr("طلب نسائي")}
              </span>
            ) : null}
            {/* شارةُ الحجز (12-ط) — **بموعدها لا بكلمة «مجدولة» وحدها**: الكلمةُ
                تُخبر والموعدُ يُفيد. كبتنٌ يصل قبل الموعد فيجد الراكبَ غير جاهزٍ
                يُلغي ويتذمّر، ومن يقرأ «موعدها ٧:٠٠» يعرف قبل أن يقبل. ومكانُها
                فوق السعر لأنها تُقرأ **قبل** قرار القبول كشارة الطلب النسائي */}
            {/* شارةُ المشاركة (12-ي) — **وهي شرطُ صحّةِ ما يقع بعدها**: راكبٌ
                ثانٍ قد يُضاف إلى هذه الرحلة بلا استئذانٍ ثانٍ، وما يجعل ذلك
                مقبولاً أنه مكتوبٌ هنا **قبل** القبول. فقبولُها قبولٌ بالمقعد
                الثاني، لا مفاجأةٌ تصله وهو في الطريق.
                ولا تَعِد بمن لم يأتِ: «قد ينضم» لا «سينضم» — المطابقةُ احتمالٌ
                يقع أو لا يقع، ووعدٌ بشريكٍ لا يجيء يُقرأ خُلفاً */}
            {Number(offer.ride.share_discount_percent) > 0 ? (
              <span className="mb-4 me-4 inline-block rounded-full border border-line bg-surface-2 px-9 py-3 text-10 font-bold text-ink">
                {tr("مشتركة — قد ينضم راكب ثانٍ")}
              </span>
            ) : null}
            {offer.ride.scheduled_for ? (
              <span className="mb-4 me-4 inline-block rounded-full border border-line bg-surface-2 px-9 py-3 text-10 font-bold text-ink">
                {tr("محجوزة —")}{" "}{bookedTime(offer.ride.scheduled_for)}
              </span>
            ) : null}
            {/* شارةُ المحطات (12-ب) — **وهي من صنف الشارتين فوقها لا زينة**:
                رحلةٌ بمحطتين وسيطتين رحلةٌ أطول ووقوفٌ ينتظره، وكان يقبلها
                وهو يرى نقطتين فيكتشف الثالثةَ بعد أن ركب الراكب. وكشفتها
                تجربةُ المرحلة ١٣ على الهاتفين: العنوانان يظهران والمحطاتُ
                تصل في `ride.stops` ولا يقرؤها أحد — بابٌ بلا قارئ.
                **والعددُ لا الأسماء**: البطاقةُ تُقرأ في ثوانٍ قبل انتهاء
                العرض، والعناوينُ الثلاثةُ فيها تُقرأ فلا يُقرأ السعر */}
            {(offer.ride.stops ?? []).length > 0 ? (
              <span className="mb-4 me-4 inline-block rounded-full border border-line bg-surface-2 px-9 py-3 text-10 font-bold text-ink">
                {(offer.ride.stops ?? []).length === 1
                  ? tr("محطة وسيطة واحدة")
                  : tr("{0} محطات وسيطة", { 0: digits(String((offer.ride.stops ?? []).length)) })}
              </span>
            ) : null}
            {/* مبلغٌ مستوفى لكبتنٍ آخر (`CANCELLATION-FEE.md` §6-أ) —
                **والشرحُ قبل أن يقبل لا بعدها**: هذا الراكبُ عليه رسمُ إلغاءٍ
                يسلّمه نقداً مع الأجرة، وعلى من يقبض تحويلَه من محفظته. ومن
                قَبِل وهو يعرف لا يشتكي، ومن لا يريد يرفض العرضَ بلا عقوبة —
                وهي حجّةُ شارتي «مشتركة» و«طلب نسائي» بعينها.
                **وبالمبلغ لا بكلمةٍ عامة**: «تحمل مبلغاً» تُقلق، و«٠٫٧٥٠»
                يقرّر. ومكانُها فوق السعر لأن السعرَ وحده لا يقول كم سيقبض */}
            {Number(offer.ride.carried_cancellation_fee ?? 0) > 0 ? (
              <span className="mb-4 me-4 inline-block rounded-full border border-line bg-surface-2 px-9 py-3 text-10 font-bold text-warn">
                {tr("تحمل")}{" "}{formatAmount(offer.ride.carried_cancellation_fee ?? "0", offer.ride.currency)}{" "}
                {currencyLabel}{" "}{tr("لكابتنٍ آخر")}
              </span>
            ) : null}
            <div className="text-23 font-bold text-ink">
              {formatAmount(offer.ride.estimated_fare, offer.ride.currency)}{" "}
              <span className="text-12 font-medium text-muted">
                {currencyLabel}
              </span>
            </div>
            {/* **طريقةُ الدفع ثم الصنف** كما في التصميم — و`methodLabel`
                فارغةٌ اليومَ لأن الراكبَ يختار القناةَ في شاشة الدفع بعد
                الرحلة (§6)، **فلا تُعرف لحظةَ العرض ولا تُخترع** */}
            <div className="text-11.5 text-muted">
              {methodLabel ? `${methodLabel} · ${categoryLabel}` : categoryLabel}
            </div>
          </div>

          <div className="text-end">
            <div className="text-15 font-bold text-ink">
              {digits(offer.distanceKm.toFixed(1))}{" "}{tr("كم")}
            </div>
            <div className="text-10.5 text-muted">{tr("حتى الراكب")}</div>
          </div>
        </div>

        <div className="mb-15 grid grid-cols-[12px_1fr] gap-x-10 gap-y-4">
          <span className="mx-auto mt-5 block size-8 rounded-full bg-ink" />
          <div className="text-13 text-ink">
            {offer.ride.pickup_address ?? tr("نقطة الانطلاق")}
          </div>
          <span className="mx-auto block h-12 w-2 bg-line" />
          <span />
          <span className="mx-auto mt-2 block size-8 rounded-2 bg-muted" />
          <div className="text-13 text-muted">
            {offer.ride.dropoff_address ?? tr("الوجهة")}
          </div>
        </div>

        <div className="flex gap-8">
          <button
            type="button"
            onClick={onAccept}
            disabled={busy}
            style={{ flex: 2.5 }}
            className="pressable rounded-15 bg-brand p-15 text-center text-15 font-bold text-brand-ink disabled:opacity-50"
          >
            {tr("قبول")}
          </button>
          <button
            type="button"
            onClick={onDecline}
            disabled={busy}
            className="pressable flex-1 rounded-15 border border-line p-15 text-center text-13 font-semibold text-muted disabled:opacity-50"
          >
            {tr("رفض")}
          </button>
        </div>
        </div>
      </div>
    </div>
  );
}
