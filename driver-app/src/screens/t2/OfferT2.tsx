/** **C05 — طلبٌ وارد والتطبيقُ مفتوح** (TAXO 2.0، الليليُّ المرسوم وحدَه — §٦١-د).
 *
 * **البطاقةُ كما رُسمت**: الحلقةُ بثوانيها، و«طلب جديد · الفئة» والأجرةُ بخطّ الأرقام، والمسافةُ إلى الراكب، والطريقُ بنقطتيه
 * ومسافةِ الرحلة وزمنها، و«رفض» و«قبول». **والعدّادُ والمهلةُ من بيتهما** (`useOfferCountdown` — من لحظة الانتهاء لا عدٌّ
 * ينجرف)، **والقبولُ والرفضُ هما نداءا الشاشة القائمة** (يمرّرهما `HomeT2`).
 *
 * **وما رسمته اللوحةُ ولا مصدرَ له لا يُرسم مكانَه شيء** (§٦١-د/د):
 * - **«كاش»**: **صار له مصدرٌ حيث `unconfirmed_payments_enabled` مشتعل** (`design/PAYMENTS-UNCONFIRMED.md` §٢-١، SPEC §٦٤-ز) —
 *   الطريقةُ تُرسل مع الطلب وتصل على العرض (`payment_method_hint`)، فتُرسم «الدفع: كاش» كما تُرسم الفئة. **ومطفأً أو من تطبيقٍ لم
 *   يرسلها `null`**: طريقةُ الدفع يختارها الراكبُ بعد الرحلة (§6) — فلا سطرَ كما كان.
 * - **«4 د» حتى الراكب بُني** (§٦٢-ج/١٠): مسارُ العرض يُطلب بعد أن يصل العرضُ (`getOfferRoute`) فيُضاف حين يُعرف — **وحيث
 *   المفتاحُ مطفأٌ تبقى المسافةُ وحدَها** كما كانت.
 * - **صفُّ الراكب** («ليلى · 4.8 · 36 رحلة»): **العرضُ لا يحمل هويةَ الراكب** عمداً (الشاشةُ القائمة) — لا اسمَ ولا تقييم.
 *
 * **وما في الشاشة القائمة ولم يُرسم — باقٍ بلغة اللوحة**: شاراتُ الطلب (مشتركة · محجوزة · المحطات · مبلغٌ لكبتنٍ
 * آخر) **بنصّها وشرطها حرفاً** — تُقرأ قبل القبول — و«نغمة + اهتزاز» فوق البطاقة.
 *
 * **و«CW3» وجهُ هذه البطاقة لطلبٍ طُلبت فيه كبتنة** (§٦٢-ج/٢٣، `WomenRideT2.tsx` — وما لم يُبنَ منها بعلّته هناك): «رحلة نسائية ·
 * الفئة» بالبرقوق **مكانَ** «طلب جديد» وشارةِ «طلب نسائي»، وحافّةُ البطاقة وقوسُ المهلة و«قبول» بالبرقوق — **والقبولُ والرفضُ هما هما**.
 * **وطلبُ «ذكور» لم يعد يُوسم «طلب نسائي»** (`APPROVALS-WOMEN-MODES.md` §٦).
 *
 * **ورحلةٌ لشخصٍ آخر** (§٦٣-ج/١) — شارةُ «لشخص آخر» بين أخواتها **وسطرُ الدافع تحتها** (`ForOtherT2`)، بلا لوحة: من قَبِل وهو
 * يعرف أنه يقبض من غير صاحب الطلب أو لا يقبض شيئاً لا يشتكي.
 *
 * **ورحلةُ المطار** (§٦٣-ج/٢) — شارةُ «مطار» بين أخواتها، بلا لوحة: لا تصل إلا من أشعل «طلبات المطار» بنفسه، **والشارةُ تقول
 * له لمَ وصلته** قبل أن يقبل. والرسمُ داخلَ الأجرة المعروضة، وسطرُه في التفصيل بعد الرحلة.
 *
 * **والطرد** (§٦٣-ج/٤) — شارةُ «طرد» بين أخواتها **وسطرُ «يدفع المستلمُ نقداً عند التسليم»** حين يدفع هو، بلا لوحة: من قَبِل
 * وهو يعرف أنه يحمل غرضاً ويقبض من غير المرسل لا يشتكي. والمستلمُ يصله بعد القبول، ورسمُ الطرد داخلَ الأجرة المعروضة.
 *
 * **و«بالساعة»** (§٦٣-ج/٥) — شارةُ «بالساعة» بين أخواتها، **و«3 ساعات · حتى 45 كم» مكانَ مسافة الرحلة وزمنها** (سعرُها ساعاتٌ لا
 * طريق، فمسافةُ تقديرها صفر)، **و«الوجهاتُ يقولها الراكب»** حين لم تُختر وجهة — والأجرةُ المعروضةُ هي المحجوزُ نفسُه.
 */

import type { Offer } from "@/lib/ride";
import { useOfferCountdown } from "@/components/OfferSheet";
import { METHOD_LABEL, bookedTime, trimDistance } from "@/lib/rideFormat";
import { digits, formatAmount } from "@/lib/utils";
import { PayerNoteT2 } from "@/screens/t2/ForOtherT2";
import { RidePrefsT2 } from "@/screens/t2/RidePrefsT2";
import { hoursLabel, noDestination } from "@/screens/t2/HourlyT2";
import { WomenOfferChipT2, isWomenRide } from "@/screens/t2/WomenRideT2";
import { useState } from "react";

import { Icon } from "@/taxo2"; import { tr } from "@/lib/i18n";

/** محيطُ الحلقة كما رُسمت: `r=25` ⇒ ٢π×٢٥ ≈ ١٥٧ (`stroke-dasharray="157"` في اللوحة). */
const DASH = 157;

export function OfferT2({
  offer,
  minutes = null,
  currencyLabel,
  categoryLabel,
  busy,
  over,
  onAccept,
  onDecline,
  onCounter,
  counterError = null,
}: {
  offer: Offer;
  /** **دقائقُ الطريق إلى الراكب** من مسار العرض (§٦٢-ج/١٠) — و`null` حتى تُعرف أو حيث المفتاحُ مطفأ. */
  minutes?: number | null;
  currencyLabel: string;
  categoryLabel: string;
  busy: boolean;
  /** **فوق رحلةٍ جارية** (مشاركةٌ يُعرض فيها راكبٌ ثانٍ) — تُعتَّم الورقةُ تحتها كما تُعتَّم في الشاشة القائمة. */
  over: boolean;
  onAccept: () => void;
  onDecline: () => void;
  /** **«سعر آخر»** (SPEC §٩٢-أ/٣) — لطلب «تفاوض» وحدَه؛ ويُرسل السعرُ كما كُتب */
  onCounter?: (amount: string) => Promise<void> | void;
  /** **رفضُ الخلفية لسعرك** بنصّها — تحت الحقل */
  counterError?: string | null;
}) {
  const left = useOfferCountdown(offer);
  const offset = Math.round((1 - left / offer.totalSeconds) * DASH);
  const { ride } = offer;
  // **CW3 — رحلةٌ نسائية** (§٦٢-ج/٢٣): ما طُلبت فيه كبتنة — الشارةُ مكانَ «طلب جديد»، والبطاقةُ بالبرقوق
  const women = isWomenRide(ride);
  // **بالساعة** (§٦٣-ج/٥) — من صفِّ الرحلة لا من مفتاح السوق: طلبٌ وصل قبل الإطفاء يبقى بالساعة
  const hours = ride.ride_type === "hourly" ? ride.hourly_hours : null;
  // **«الدفع: كاش» كما يرى الفئة** (`design/PAYMENTS-UNCONFIRMED.md` §٢-١) — من صفِّ الرحلة، و`null` لا يُرسم شيئاً
  // **وما دُفع إلكترونيّاً يُقال قبل القبول** — كلُّ الأجرة، أو بعضُها والباقي يُحصَّل بطريقته
  const rest = ride.payment_method_hint ? METHOD_LABEL[ride.payment_method_hint] : METHOD_LABEL.cash;
  const methodLabel =
    ride.electronic_amount !== null
      ? Number(ride.due_amount) === 0
        ? tr("الدفع: {0}", { 0: METHOD_LABEL.promo })
        : tr("{0} إلكترونياً · {1} {2}", {
            0: formatAmount(ride.electronic_amount, ride.currency),
            1: formatAmount(ride.due_amount, ride.currency),
            2: rest,
          })
      : ride.payment_method_hint
        ? tr("الدفع: {0}", { 0: rest })
        : null;
  // **«تفاوض»** (§٩٢) — سعرُ الراكب هو الرقمُ الكبير، **وقبولُك قبولٌ به**؛ والمقدَّرُ سطرٌ تحته ليقرّر به
  const bargain = ride.negotiation_offer;
  const [counter, setCounter] = useState<string | null>(null);

  return (
    <>
      {over ? <div className="t2-of-dim" /> : null}
      <div className={women ? "t2-of women" : "t2-of"} role="dialog" aria-label={tr("طلب رحلة جديد")}>
        {/* **«نغمة + اهتزاز»** — حالُ الصوت لا زينة (الشاشةُ القائمة): من رآها ولم يسمع شيئاً عرف أنّ الصوتَ مطفأٌ في هاتفه */}
        <div className="t2-of-ring-note">
          <span className="t2-of-bars" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          {tr("نغمة + اهتزاز")}
        </div>

        <div className="t2-of-card">
          <div className="t2-of-top">
            <div className="t2-of-timer">
              <svg viewBox="0 0 56 56" width="58" height="58" aria-hidden="true">
                <circle className="t2-of-timer-track" cx="28" cy="28" r="25" fill="none" strokeWidth="4" />
                <circle
                  className="t2-of-timer-arc"
                  cx="28"
                  cy="28"
                  r="25"
                  fill="none"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={DASH}
                  strokeDashoffset={offset}
                />
              </svg>
              <span className="t2-of-timer-num" dir="ltr">
                {digits(String(left))}
              </span>
            </div>
            <div className="t2-of-head">
              {/* **والطريقةُ سطرٌ تحت الحبّة لا داخلها** في الرحلة النسائية: الحبّةُ `nowrap` (`women.css`)، و«رحلة نسائية ·
                  اقتصادي · الدفع: بطاقة» تتجاوز عرضَ البطاقة على هاتف 360 — **فتبقى الحبّةُ بالفئة وحدَها كما رُسمت** (CW3) */}
              {women ? (
                <>
                  <WomenOfferChipT2 categoryLabel={categoryLabel} />
                  {methodLabel ? <div className="t2-of-kind">{methodLabel}</div> : null}
                </>
              ) : (
                <div className="t2-of-kind">
                  {tr("طلب جديد ·")}{" "}{categoryLabel}
                  {methodLabel ? ` · ${methodLabel}` : ""}
                </div>
              )}
              <div className="t2-of-fare">
                {/* **ما سيقبضه مقرَّباً كما يُعرض على الراكب** (`current_fare`، SPEC §٧٠-ج/٤) — لا `estimated_fare` الدقيقة؛
                    ومطفأً هما سواء. وإشعارُ العرض في الخلفية يقول الرقمَ نفسَه */}
                <span className="t2-of-fare-num" dir="ltr">
                  {formatAmount(offer.countered ?? bargain ?? ride.current_fare, ride.currency)}
                </span>
                <span className="t2-of-fare-cur">{currencyLabel}</span>
              </div>
            </div>
          </div>

          {/* **«تفاوض»** (§٩٢) — سعرُ من؟ والمقدَّرُ للمقارنة، وبعد «سعر آخر» حالُه */}
          {bargain ? (
            <div className="t2-of-tags">
              <span className="t2-of-tag">
                {offer.countered
                  ? tr("عرضك في التفاوض — بانتظار جواب الراكب على")
                  : tr("عرض الراكب في التفاوض — المقدَّر")}{" "}
                {formatAmount(offer.countered ? bargain : ride.current_fare, ride.currency)} {currencyLabel}
              </span>
            </div>
          ) : null}
          {/* **خصمُ عرض الراكب — قبل القبول** (§١١٤-د، أمرُ المالك ٢٤/١١): أنّ في الطلب خصماً، ومقدارُه، **وصافيك إن كنت تتحمّله** */}
          {offer.discount ? (
            <div className="t2-of-tags">
              <span className="t2-of-tag" data-testid="offer-discount">
                {offer.discount.captain_bears && offer.net
                  ? tr("{0}: خصم {1} {2} تتحمّله", {
                      0: offer.discount.label,
                      1: formatAmount(offer.discount.discount, ride.currency),
                      2: currencyLabel,
                    })
                  : offer.discount.captain_bears
                  ? tr("{0}: خصم {1} {2} تتحمّله — صافيك تقريباً {3} {2}", {
                      0: offer.discount.label,
                      1: formatAmount(offer.discount.discount, ride.currency),
                      2: currencyLabel,
                      3: formatAmount(offer.discount.net_estimate, ride.currency),
                    })
                  : tr("{0}: خصم {1} {2} على الراكب — لا يُنقص أجرتك", {
                      0: offer.discount.label,
                      1: formatAmount(offer.discount.discount, ride.currency),
                      2: currencyLabel,
                    })}
              </span>
            </div>
          ) : null}
          {/* **صافيك وأسبابُ الإضافة — قبل القبول** (SPEC §١٤٥/٥): «تسعيرة ليلية · وقت ذروة · طقس» بمبلغها، وصافيك بعد عمولتك وخصمٍ
              تتحمّله — **من الخلفية لا حسابَ هنا** */}
          {offer.net ? (
            <div className="t2-of-tags">
              {offer.net.labels.length > 0 && offer.net.surcharge ? (
                <span className="t2-of-tag" data-testid="offer-surcharge">
                  {tr("{0}: +{1} {2}", { 0: offer.net.labels.join(" · "), 1: formatAmount(offer.net.surcharge, ride.currency), 2: currencyLabel })}
                </span>
              ) : null}
              <span className="t2-of-tag" data-testid="offer-net">
                {tr("صافيك تقريباً {0} {1} بعد عمولة {2}٪", {
                  0: formatAmount(offer.net.net_estimate, ride.currency),
                  1: currencyLabel,
                  2: digits(offer.net.commission_percent),
                })}
              </span>
            </div>
          ) : null}
          {/* **شاراتُ الطلب — بنصّها وشرطها من `OfferSheet` حرفاً**، وتُقرأ قبل القبول لا بعده */}
          <OfferTags offer={offer} currencyLabel={currencyLabel} />
          {/* **من يدفع رحلةً لشخصٍ آخر — يُقرأ قبل القبول** (§٦٣-ج/١): نقدٌ من الراكب الفعليّ، أو لا شيءَ يُقبض أصلاً.
              **وطردٌ يدفعه مستلمُه** (§٦٣-ج/٤) — ومرسلُه الدافعُ كأيِّ راكبٍ فلا سطر */}
          {ride.for_other || ride.payer === "recipient_cash" ? <PayerNoteT2 payer={ride.payer} /> : null}
          {/* **تفضيلاتُ الراكب قبل القبول** (SPEC §١٦٦) — لا تغيّر الأجرة */}
          <RidePrefsT2 ride={ride} />

          <div className="t2-of-near">
            <Icon name="near_me" />
            {digits(offer.distanceKm.toFixed(1))}{" "}{tr("كم")}{minutes !== null ? tr(" · {0} د", { 0: digits(String(minutes)) }) : ""}{" "}
            {/* **«أحضر غرضي»** (§٧٢-ج/١، C1): الانطلاقُ مكانُ الغرض لا راكب */}
            {ride.parcel_fetch ? tr("حتى مكان الغرض") : tr("حتى الراكب")}
          </div>

          <div className="t2-of-route">
            <span className="t2-of-from" />
            <div className="t2-of-place">{ride.pickup_address ?? tr("نقطة الانطلاق")}</div>
            <span className="t2-of-link" />
            {/* **مسافةُ الرحلة وزمنُها كما قدّرتهما الخلفية** (`distance_km` · `duration_min`) — لا حسابَ هنا. **وللساعات عددُها
                وكيلومتراتُها المشمولة** (§٦٣-ج/٥) — من الرحلة كما حسبتها الخلفية */}
            <div className="t2-of-trip">
              {hours !== null
                ? `${hoursLabel(hours)}${ride.hourly_included_km !== null ? tr(" · حتى {0} كم", { 0: digits(ride.hourly_included_km) }) : ""}`
                : tr("{0} كم · {1} د", { 0: trimDistance(ride.distance_km), 1: digits(String(Math.round(Number(ride.duration_min)))) })}
            </div>
            <span className="t2-of-to" />
            <div className="t2-of-place">
              {hours !== null && noDestination(ride) ? tr("الوجهاتُ يقولها الراكب") : (ride.dropoff_address ?? tr("الوجهة"))}
            </div>
          </div>

          {/* **«سعر آخر»** — حقلٌ وزرّ، والسعرُ يُرسل كما كُتب (لا حسابَ هنا، §١٤) */}
          {bargain && onCounter && !offer.countered && counter !== null ? (
            <div className="t2-of-tags">
              <input
                dir="ltr"
                inputMode="decimal"
                autoFocus
                aria-label={tr("عرضك في التفاوض")}
                className="t2-input"
                value={counter}
                onChange={(event) => setCounter(event.target.value.trim())}
              />
              <button
                type="button"
                className="t2-of-accept"
                disabled={busy || counter === ""}
                onClick={() => void onCounter(counter)}
              >
                {tr("أرسل عرضي")}
              </button>
              {counterError ? <span className="t2-of-tag warn">{counterError}</span> : null}
            </div>
          ) : null}

          <div className="t2-of-actions">
            <button type="button" className="t2-of-decline" onClick={onDecline} disabled={busy}>
              {offer.countered ? tr("اسحب عرضي") : tr("رفض")}
            </button>
            {bargain && onCounter && !offer.countered && counter === null ? (
              <button type="button" className="t2-of-decline" onClick={() => setCounter("")} disabled={busy}>
                {tr("عرض آخر")}
              </button>
            ) : null}
            {offer.countered ? null : (
              <button type="button" className="t2-of-accept" onClick={onAccept} disabled={busy}>
                <Icon name="check" />
                {bargain ? tr("قبول بسعره") : tr("قبول")}
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

/** شاراتُ ما يُقرأ قبل القبول — **كلُّ شرطٍ ونصٍّ من البطاقة القائمة** (`components/OfferSheet.tsx`)، وعللُها مكتوبةٌ هناك.
 *  **و«طلب نسائي» صار شارةَ الرأس** (CW3 — «رحلة نسائية») لما طُلبت فيه كبتنةٌ وحدَه: كان يُكتب لكلِّ تفضيلٍ غير «الجميع»، **ومنه
 *  من طلب كبتناً رجلاً** (`APPROVALS-WOMEN-MODES.md` §٦). */
function OfferTags({ offer, currencyLabel }: { offer: Offer; currencyLabel: string }) {
  const { ride } = offer;
  const shared = Number(ride.share_discount_percent) > 0;
  const carried = Number(ride.carried_cancellation_fee ?? 0) > 0;
  const parcel = ride.ride_type === "parcel";
  const hourly = ride.ride_type === "hourly";
  if (
    !shared &&
    !ride.scheduled_for &&
    (ride.stops ?? []).length === 0 &&
    !carried &&
    !ride.for_other &&
    !ride.airport &&
    !parcel &&
    !hourly &&
    !ride.commute
  ) {
    return null;
  }
  return (
    <div className="t2-of-tags">
      {/* **«مشوارٌ ثابت»** (§٦٣-ج/٦) — مدفوعةٌ مقدّماً من اشتراك راكبها، **فلا نقدَ يُستلم**؛ والسعرُ أعلاه مجمَّدٌ لا تقدير */}
      {ride.commute ? <span className="t2-of-tag">{tr("مشوارٌ ثابت — مدفوعة مقدّماً")}</span> : null}
      {/* **«طرد»** (§٦٣-ج/٤) — غرضٌ بدل راكب، **ومن صفِّ الرحلة لا من مفتاح السوق**: طلبٌ وصل قبل الإطفاء يبقى طرداً */}
      {parcel ? <span className="t2-of-tag">{ride.parcel_fetch ? tr("أحضر غرضي") : tr("طرد")}</span> : null}
      {/* **«بالساعة»** (§٦٣-ج/٥) — ساعاتٌ محجوزةٌ لا طريق، **ومن صفِّ الرحلة** بالحكم نفسِه */}
      {hourly ? <span className="t2-of-tag">{tr("بالساعة")}</span> : null}
      {/* **«مطار»** (§٦٣-ج/٢) — تبدأ أو تنتهي في مطار، **ورسمُه له كاملاً في الأجرة أعلاه**. ومن صفِّ الرحلة لا من مفتاح السوق:
          الرسمُ جُمِّد عليها يومَ طُلبت، **فإطفاءُ المفتاح بعدها لا يُسقط الشارةَ عن رحلةٍ تحمله** */}
      {ride.airport ? <span className="t2-of-tag">{tr("مطار")}</span> : null}
      {/* **«لشخص آخر»** (§٦٣-ج/١) — الراكبُ غيرُ صاحب الحساب، واسمُه ورقمُه يصلانه بعد القبول وحدَه */}
      {ride.for_other ? <span className="t2-of-tag">{tr("لشخص آخر")}</span> : null}
      {shared ? <span className="t2-of-tag">{tr("مشتركة — قد ينضم راكب ثانٍ")}</span> : null}
      {ride.scheduled_for ? (
        <span className="t2-of-tag">{tr("محجوزة —")}{" "}{bookedTime(ride.scheduled_for)}</span>
      ) : null}
      {(ride.stops ?? []).length > 0 ? (
        <span className="t2-of-tag">
          {(ride.stops ?? []).length === 1
            ? tr("محطة وسيطة واحدة")
            : tr("{0} محطات وسيطة", { 0: digits(String((ride.stops ?? []).length)) })}
        </span>
      ) : null}
      {carried ? (
        <span className="t2-of-tag warn">
          {tr("تحمل")}{" "}{formatAmount(ride.carried_cancellation_fee ?? "0", ride.currency)} {currencyLabel}{" "}{tr("لكابتنٍ آخر")}
        </span>
      ) : null}
    </div>
  );
}
