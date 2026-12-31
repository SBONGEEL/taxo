/** تتبّعُ الرحلة — TAXO 2.0 «R07 البحث · R08 الكبتن في الطريق · R09 أثناء الرحلة» (Claude Design «Rider»)،
 * **في المظهرين** — رُسم نهاريّاً، **والليليُّ برموز إسفلت الهوية نفسِها** (§٦٢/٣).
 *
 * **وجهٌ ثانٍ لورقة التتبّع لا ورقةٌ ثانية**: الإلغاءُ بأسبابه، وإرسالُ التفاصيل، ورسمةُ المركبة كلُّها من `useTrackingSheet`
 * — **فلا يفترق الوجهان في إلغاءٍ ولا في سببٍ ولا في رسم**. **وكان القائمُ في الليليّ** (`TrackingSheet`) — **ونُزع** (§٦٢/٣).
 *
 * **والقيمُ الحيّةُ من بياناتٍ أو لا شيء** (§٦١-د/د): المسافةُ إلى الكبتن من موقعه المبثوث ونقطة الالتقاء، و«كم متبقية» من
 * المسار المجمَّد على الرحلة وموضع الكبتن عليه — **حسابُ هندسةٍ للعرض لا يُسعَّر منه شيء** (`lib/route-line`).
 *
 * **وما رسمته اللوحةُ ولا مصدرَ له اليوم — لم يُرسم** (`TAXO2-DESIGN-CORRECTIONS.md` §٢٤): رمزُ الرحلة · مهلةُ الوصول ووقتُه ·
 * «أمان» و«طوارئ SOS» · «عادةً أقل من دقيقة». **و«رسالة» و«اتصال» صار لهما مصدر** (SPEC §٦٦، ٢٠٢٦-١٠-٠٨): `CommsButtonsT2` في
 * R08 · R09 من قبول الكبتن حتى انتهاء الرحلة، وطبقتُهما فوق الشاشات (`lib/comms.tsx`).
 *
 * **وبُني منها بندان** (§٦٢-ج/٢٧): **السياراتُ حولك أثناء البحث** وعدُّها في سطر R07 («6 كباتن حولك الآن» — ممّا تُرسمه الخريطةُ
 * نفسُها، `Home.tsx`)، **وعددُ رحلات الكبتن** في بطاقة R08 («4.92 · 2,140 رحلة» — `GET /rides/{id}/driver/stats`).
 *
 * **و«RW4» وجهُ R08 لمن طلبت كبتنة** (§٦٢-ج/٢٣، `WomenRideT2.tsx` — وما لم يُبنَ منها بعلّته هناك): الحبّةُ برقوقاً، والعنوانُ
 * مؤنّثاً، وبطاقةُ الكبتنة بدائرتها وعلامتها — **والإلغاءُ والإرسالُ والرسمةُ هي هي**.
 *
 * **وما في الورقة القائمة ولم يُرسم يبقى بلغة اللوحة**: شارةُ «رحلة نسائية» وانتظارُ الكبتنة واقتراحُ المشاركة لها (§61: كما هي
 * اليوم) · شارتا المشاركة · المحطاتُ وعدّادُ الانتظار والوقفةُ غيرُ المخطَّطة (مالٌ يُقال حين ينشأ) · رسمةُ مركبة المتجر · أسبابُ
 * الإلغاء بعد القبول.
 *
 * **ورحلةٌ لشخصٍ آخر** (§٦٣-ج/١، `ForOtherTrackT2`) — لا لوحةَ لها: اسمُ الراكب حين يُنشر، وسطرُ الدافع، و«شارك رابط التتبّع»
 * في الأطوار الثلاثة؛ **وقنواتُ الدفع المعروضةُ تضيق بالدافع** (`usePayerPreference`).
 *
 * **والطرد** (§٦٣-ج/٤، `ParcelTrackT2`) — لا لوحةَ له: شارةُ «طرد» بين أخواتها، و«إلى: المستلم» وعنوانُه حين يُنشران، وسطرُ
 * «يدفع المستلمُ نقداً» **ولا قناةَ تُعرض** حينها؛ **وبطاقةُ الطريق في R09 «طردك في الطريق» إلى مستلمه**. ومن الصفّ لا من المفتاح.
 *
 * **و«بالساعة»** (§٦٣-ج/٥، `HourlyTrackT2`) — لا لوحةَ لها: شارةُ «بالساعة»، و«بالساعة · 3 ساعات · حتى 45 كم»، **وقبل البدء من أين
 * يُدفع المحجوزُ بزرِّ تبديله**؛ **وفي R09 الساعةُ مكانَ «كم متبقية»** — الباقي من الساعات ثمّ «وقتٌ زائد» بنبرة التنبيه — **والوجهةُ
 * «بلا وجهة» حين لم تُختر**. وتأكيدُ الإلغاء يقول رسمَ ما بعد الوصول. ومن الصفّ لا من المفتاح.
 */

import { useEffect, useState } from "react";

import { ApiError } from "@/api/client";
import { changeHourlyPrepay, getRideDriverStats } from "@/api/endpoints";
import type { Ride } from "@/api/types";
import { PaymentPicker, PAY_ICON_T2 } from "@/components/payment/PaymentPicker";
import { DriverAvatar } from "@/components/ride/DriverAvatar";
import { PauseNotice } from "@/components/ride/PauseNotice";
import { RideOfferNoteT2, useRideOfferNote } from "@/components/ride/RideOfferNoteT2";
import { StopProgress } from "@/components/ride/StopProgress";
import { CANCELLABLE, shareRide, useTrackingSheet } from "@/components/ride/useTrackingSheet";
import { useBubbleAction } from "@/lib/bubble-actions";
import { EmergencyRowT2 } from "@/components/ride/EmergencyT2";
import { DestinationChangeT2 } from "@/components/ride/DestinationChangeT2";
import { createTrackLink } from "@/api/endpoints";
import { trackUrl } from "@/lib/for-other";
import { ErrorNote } from "@/components/ui/Feedback";
import { useCountryConfig } from "@/lib/config";
import { payerScope, usePayerPreference } from "@/lib/for-other";
import { clockText, hoursLabel, noDestination, useHourlyClock } from "@/lib/hourly";
import { useNearestEta } from "@/lib/arrival";
import { FOUND_MS, foundNow, type RideMoment } from "@/lib/ride-found";
import { ownReverse } from "@/lib/geocode";
import { CATEGORY_ICON, PAYMENT_METHOD_LABEL, VEHICLE_LABEL } from "@/lib/labels";
import { isGenericPlace, shortPlace } from "@/lib/place-name";
import { distanceKm, lengthKm, trimRoute, type LatLng } from "@/lib/route-line";
import { skinImageUrl } from "@/lib/skin";
import { currencyLabel, digits, DISPLAY_LOCALE, formatAmount, formatDistance, ratedAverage } from "@/lib/utils";

import { CommsButtonsT2 } from "./CommsT2";
import { ForOtherTrackT2 } from "./ForOtherT2";
import { HourlyTrackT2 } from "./HourlyT2";
import { NegotiationTrackT2 } from "./NegotiationT2";
import { ParcelTrackT2 } from "./ParcelT2";
import { nearbyLabel } from "./RiderHomeT2";
import { SheetT2 } from "./SheetT2";
import { isWomenRide, RideCodeCardT2, WomenApproachChipT2, womenApproachTitle, WomenCaptainCardT2 } from "./WomenRideT2";
import "@/taxo2";
import "./t2.css";
import { Icon } from "@/taxo2";
import "./tracking-count.css"; import { tr } from "@/lib/i18n";

export interface TrackingT2Props {
  ride: Ride;
  onChanged: () => void;
  /** موضعُ الكبتن المبثوث — منه «كم متبقية». */
  driverPing: LatLng | null;
  /** المسارُ المجمَّد على الرحلة بعد القبول (البند ٨) — `[lng, lat]`. */
  routePoints: number[][] | null;
  /** **عنوانُ نقطة الانطلاق من Mapbox** حين طُلبت من موقع الجهاز بلا عنوان — ما رأته في «R06» بعينه، **ويُمرَّر حين تكون
   *  النقطةُ هي هي** (`Home`)، وإلا فلا: عنوانُ موقعٍ آخرَ ليس انطلاقَ هذه الرحلة. */
  pickupLine?: string | null;
  /** **كم سيارةً ترسمها الخريطةُ حولك أثناء البحث** (R07، §٦٢-ج/٢٧) — العددُ نفسُه لا عدٌّ ثانٍ، و`null` حين لا تُرسم سيارة
   *  (تفضيلُ الرحلة غيرُ تفضيل الملفّ) فلا يُقال عددٌ لا تراه. */
  nearby?: number | null;
  /** **«تم العثور على كبتن»** — من `useJustFound` في `Home`: الورقةُ وحدَها لا تعرف الحالَ التي قبلها. */
  justFound?: boolean;
}

/** «2,140 رحلة» كما رُسمت في R08 — **والتمييزُ بآخر خانتين**: «3 رحلات» و«103 رحلات»، و«11 رحلة» و«2,140 رحلة»؛ والخاناتُ
 *  لاتينيةٌ بفواصل الآلاف (`DISPLAY_LOCALE`، §20). */
function ridesLabel(count: number): string {
  if (count === 1) return tr("رحلة واحدة");
  if (count === 2) return tr("رحلتان");
  const tail = count % 100;
  // **مسافةٌ لا تنكسر** بين العدد ومعدوده — فلا يبقى الرقمُ آخرَ سطرٍ والتمييزُ أوّلَ تاليه
  return `${new Intl.NumberFormat(DISPLAY_LOCALE).format(count)} ${tail >= 3 && tail <= 10 ? tr("رحلات") : tr("رحلة")}`;
}

/** **عددُ رحلات الكبتن المكتملة لبطاقته في R08** — يُسأل مرّةً لكلِّ رحلةٍ ما دام الكبتنُ في الطريق أو ينتظر، **ولا يُعرض صفرٌ
 *  ولا يُنتظر**: بطاقةٌ بلا العدد حتى يصل، أو إن تعثّر. */
function useDriverRides(ride: Ride): number | null {
  const [count, setCount] = useState<number | null>(null);
  const approaching = ride.driver !== null && (ride.status === "accepted" || ride.status === "arrived");
  useEffect(() => {
    if (!approaching) return;
    let live = true;
    getRideDriverStats(ride.id)
      .then((stats) => {
        if (live) setCount(stats.completed_rides);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [ride.id, approaching]);
  return count;
}

/** **أقُبل الطلبُ للتوّ أمام الراكب؟** — `true` خمسَ ثوانٍ بعد انتقاله من البحث إلى القبول (`foundNow`)، وإلّا `false`.
 *  **يُنادى من `Home` لا من الورقة**: الورقةُ تُركَّب من جديدٍ مع كلِّ حال، فلا ترى الحالَ التي قبلها (قِيس على الإنتاج ٢٠٢٦-١١-١٩). */
export function useJustFound(ride: RideMoment | null): boolean {
  const moment = ride ? { id: ride.id, status: ride.status } : null;
  const [previous, setPrevious] = useState<RideMoment | null>(moment);
  const [found, setFound] = useState(false);
  if (moment?.id !== previous?.id || moment?.status !== previous?.status) {
    setPrevious(moment);
    setFound(foundNow(previous, moment));
  }
  useEffect(() => {
    if (!found) return;
    const timer = window.setTimeout(() => setFound(false), FOUND_MS);
    return () => window.clearTimeout(timer);
  }, [found]);
  return found;
}

/** **اسمُ النقطة مختصراً وكاملاً** (أمرُ المالك ٢٠٢٦-١١-١٩) — المحفوظُ على الرحلة، **وإن لم يزد على اسم المدينة** («طرابلس»،
 *  «طرابلس، شعبية طرابلس، ليبيا») يُسأل عن النقطة بإحداثيّتيها من بياناتنا مرّةً («تاجوراء، قرب مصحة ابن النفيس»). **ولا يُخترع
 *  اسم**: بلا جوابٍ يبقى المحفوظُ كما هو. */
function usePlaceName(saved: string | null, point: { lat: number; lng: number }, active: boolean) {
  const [better, setBetter] = useState<string | null>(null);
  const generic = isGenericPlace(saved);
  useEffect(() => {
    if (!active || !generic) return;
    const controller = new AbortController();
    void ownReverse(point, controller.signal).then((name) => {
      if (!controller.signal.aborted && name) setBetter(name);
    });
    return () => controller.abort();
    // النقطةُ بإحداثيّتيها لا بهويّة الكائن — كلُّ إطارٍ يحمل رحلةً بكائنٍ جديد
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, generic, point.lat, point.lng]);
  const full = (generic && better) || saved;
  return { full, short: shortPlace(full) };
}

/** ما بقي من الطريق وما مضى منه — **من المسار المجمَّد وموضع الكبتن عليه**، و`null` بلا أحدهما: لا رقمَ يُخمَّن. */
export function tripProgress(routePoints: number[][] | null, driverPing: LatLng | null) {
  if (!routePoints || routePoints.length < 2 || !driverPing) return null;
  const whole = lengthKm(routePoints);
  if (whole <= 0) return null;
  const left = lengthKm(trimRoute(routePoints, driverPing));
  return { left, done: Math.min(1, Math.max(0, 1 - left / whole)) };
}

const riding = (ride: Ride) => ride.status === "in_progress" || ride.status === "at_stop";

/** **«ادفع الساعاتِ نقداً بدل المحفظة» وعكسُه** (§٦٣-ج/٥) — قبل البدء وحدَه، **والرحلةُ تُعاد من الخلفية بعده** (`onChanged`)
 *  فلا تُكتب القيمةُ الجديدةُ محلّياً قبل أن تقبلها. ورفضُه (٤٠٩ بعد البدء) يُقال بنصّ الخلفية تحت الزرّ. */
function useHourlyPrepaySwitch(ride: Ride, onChanged: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function toggle() {
    setBusy(true);
    setError(null);
    try {
      await changeHourlyPrepay(ride.id, ride.hourly_prepay_method === "cash" ? "wallet" : "cash");
      onChanged();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr("تعذّر تغيير طريقة الدفع"));
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, toggle: () => void toggle() };
}

export function TrackingSheetT2({
  ride,
  onChanged,
  driverPing,
  routePoints,
  pickupLine,
  nearby = null,
  justFound: found = false,
}: TrackingT2Props) {
  const t = useTrackingSheet({ ride, onChanged });
  const driverRides = useDriverRides(ride);
  const countryConfig = useCountryConfig(ride.country_code);
  // **رسومُ الإلغاء بيد المالك** (أمرُه ٣١/١٢) — متوقّفةٌ ⇐ لا يُقال عنها حرف
  const fees = countryConfig?.features.cancellation_fee_enabled === true;
  // **طريقةُ الدفع تفضيلٌ محلّي** كما في ورقة الطلب — تُعرض هنا وتُبدَّل، **ولا تُرسل مع الرحلة** (`lib/payment`).
  // **ومضيَّقةٌ بالدافع في رحلةٍ لغيره** (§٦٣-ج/١): المحفظةُ والبطاقةُ وحدهما، **ولا قناةَ تُعرض** إن دفع الراكبُ نقداً —
  // فسطرُ الدافع في كتلتها (`ForOtherTrackT2`) هو ما يُقال بدلها. **وطردٌ يدفعه مستلمُه كذلك** (`ParcelTrackT2`)
  const { available: channels, resolved: payMethod, choose } = usePayerPreference(countryConfig, payerScope(ride));
  const parcel = ride.ride_type === "parcel";
  // **بالساعة** (§٦٣-ج/٥) — من الصفّ لا من المفتاح، **وساعتُها من البدء المقيس** (`null` قبله): وقتٌ يُحسب لا مال
  const hourly = ride.ride_type === "hourly";
  const clock = useHourlyClock(hourly ? ride.started_at : null, ride.hourly_hours);
  const prepaySwitch = useHourlyPrepaySwitch(ride, onChanged);
  // **خصمُ العرض** (لوحةُ العروض ١٢/١٢، البند ٤) — معلَّقٌ حتى يقبل كابتنٌ مشارك، ويُقرأ ثانيةً مع كلِّ حال
  const offerNote = useRideOfferNote(ride.id, ride.status);
  // **والرحلةُ الأولى بما يبقى على الراكب منها** — صفرٌ أو الفرقُ وحدَه (`due_amount`)
  const estimateShown =
    ride.due_amount ?? (offerNote?.pending_until_accept && offerNote.fare_without ? offerNote.fare_without : ride.rider_estimate);
  // **المشوارُ الثابت** (§٦٣-ج/٦) — مدفوعةٌ من الاشتراك: **لا قناةَ تُعرض ولا تُبدَّل**، بل «مدفوعة من اشتراكك». ومن الصفّ
  const commute = ride.commute;
  const [pickingPay, setPickingPay] = useState(false);
  // **ورقةُ البحث** (أمرُ المالك ٢٠٢٦-١١-١٩): أيُّ النقطتين مفتوحةٌ باسمها الكامل، ودقائقُ أقرب كبتنٍ ما دام البحثُ جارياً، واسمٌ
  // عربيٌّ مفيدٌ لنقطةٍ حُفظت باسم المدينة وحدَها («طرابلس») — يُسأل عنها بإحداثيّتيها مرّة
  const [openStop, setOpenStop] = useState<"from" | "to" | null>(null);
  const searchEta = useNearestEta(t.searching ? ride.pickup : null, t.searching);
  const pickupName = usePlaceName(ride.pickup_address ?? pickupLine ?? null, ride.pickup, t.searching);
  const dropoffName = usePlaceName(ride.dropoff_address ?? null, ride.dropoff, t.searching && !(hourly && noDestination(ride)));

  // **من الفقاعة** (SPEC §١١٠): الإلغاءُ يفتح التأكيدَ نفسَه برسمه إن وُجد، والمشاركةُ زرُّها
  useBubbleAction("cancel_ride", () => t.setConfirming(true), CANCELLABLE.has(ride.status));
  useBubbleAction("share_ride", () => void share());
  const share = async () => {
    // **رابطٌ حيٌّ لا نصٌّ ساكن** (البند ٧، ٢٠٢٦-١١-١٠) — من يفتحه يرى السيارةَ تتحرّك واسمَ الكبتن الأوّلَ ولوحتَه، ويتوقّف بانتهاء
    // الرحلة. **وتعذُّرُه لا يُسقط المشاركة**: النصُّ القديمُ (الكبتن واللوحة والوجهة) يُرسل وحدَه
    let live: string | null = null;
    try {
      live = trackUrl((await createTrackLink(ride.id)).token);
    } catch {
      live = null;
    }
    const shared = await shareRide(ride, live);
    if (!shared) {
      t.setCopied(true);
      window.setTimeout(() => t.setCopied(false), 2_500);
    }
  };

  /** شارتا الطلب — **وصفٌ لما طُلب** كما في الورقة القائمة: «رحلة نسائية» تطمينٌ بأن الشرطَ سارٍ، والمشاركةُ بحاليها. */
  const badges =
    t.women || Number(ride.share_discount_percent) > 0 || parcel || hourly || commute || ride.negotiation_offer ? (
      <div className="t2-trk-badges">
        {/* **«تفاوض»** (§٩٢) — «سعرك» أثناء البحث، و«سعرٌ متّفقٌ عليه» بعد القبول */}
        {ride.negotiated_fare ? (
          <span className="t2-trk-badge">{tr("سعر متفاوض عليه")}{" "}{formatAmount(ride.negotiated_fare, ride.currency)}</span>
        ) : ride.negotiation_offer ? (
          <span className="t2-trk-badge">{tr("تفاوض")}</span>
        ) : null}
        {/* **«مشوارٌ ثابت»** (§٦٣-ج/٦) — رحلةٌ من اشتراكه، من الصفّ لا من المفتاح */}
        {commute ? <span className="t2-trk-badge">{tr("مشوارٌ ثابت")}</span> : null}
        {/* **«طرد»** (§٦٣-ج/٤) — وصفٌ لما طُلب كأخواتها، من الصفّ لا من المفتاح */}
        {parcel ? <span className="t2-trk-badge">{ride.parcel_fetch ? tr("أحضر غرضي") : tr("طرد")}</span> : null}
        {/* **«بالساعة»** (§٦٣-ج/٥) — بالحكم نفسِه */}
        {hourly ? <span className="t2-trk-badge">{tr("بالساعة")}</span> : null}
        {t.women ? <span className="t2-trk-badge women">{tr("رحلة نسائية")}</span> : null}
        {Number(ride.share_discount_percent) > 0 ? (
          <span className="t2-trk-badge">{ride.share_group_id ? tr("رحلة مشتركة") : tr("بانتظار شريك")}</span>
        ) : null}
      </div>
    ) : null;

  /** **تأكيدُ الإلغاء بنصِّ الورقة القائمة حرفاً** — وأسبابُه بعد القبول وحدَه، و«ليس أنثى» لرحلةٍ طُلب فيها جنس. */
  const confirm = t.confirming ? (
    <div className="t2-trk-confirm">
      <p className="t2-trk-confirm-text">
        {/* **وللساعات رسمُ ما بعد الوصول من سعرها** (§٦٣-ج/٥، `hourly.cancel_fee`) — يُقال قبل «نعم» **بلا رقم**: الرحلةُ لا تنشر
            دقائقَه، ورقمٌ يُخمَّن هنا يفترق عمّا جُمِّد عليها */}
        {t.afterAccept
          ? !fees
            ? ride.status === "arrived"
              ? tr("الكابتن عندك. هل تريد إلغاء الرحلة؟")
              : tr("الكابتن في طريقه إليك. هل تريد إلغاء الرحلة؟")
            : hourly && ride.status === "arrived"
            ? tr("الكابتن عندك — إلغاؤك بعد وصول الكابتن يُحتسب عليه رسمُ إلغاءٍ من سعر الساعة.")
            : hourly
              ? tr("الكابتن في طريقه إليك — قد تُطبَّق رسوم إلغاء، وإلغاؤك بعد وصوله يُحتسب عليه رسمُ إلغاءٍ من سعر الساعة.")
              : ride.status === "arrived"
                ? tr("الكابتن عندك — قد تُطبَّق رسوم إلغاء.")
                : tr("الكابتن في طريقه إليك — قد تُطبَّق رسوم إلغاء.")
          : tr("سيتوقف البحث عن كابتن. متأكد؟")}
      </p>
      {t.afterAccept ? (
        <div className="t2-trk-reasons">
          {t.reasons.map((option) => (
            <button
              key={option.label}
              type="button"
              className={t.reason?.label === option.label ? "t2-trk-reason on" : "t2-trk-reason"}
              onClick={() => t.setReason(option)}
            >
              {option.label}
            </button>
          ))}
          {t.reason?.code === "gender_mismatch" ? (
            <p className="t2-trk-reason-note">
              {tr("بلا رسوم إلغاء على أيٍّ من الطرفين. ويُسجَّل بلاغٌ على الحساب الآخر، وتكرارُ البلاغات يوسم الحساب للمراجعة.")}
            </p>
          ) : null}
        </div>
      ) : null}
      <div className="t2-trk-confirm-row">
        <button type="button" className="t2-button danger" disabled={t.busy} aria-busy={t.busy} onClick={t.cancel}>
          {tr("نعم، ألغِ الرحلة")}
        </button>
        <button type="button" className="t2-button secondary" onClick={() => t.setConfirming(false)}>
          {tr("تراجع")}
        </button>
      </div>
    </div>
  ) : null;

  const picker =
    pickingPay && payMethod ? (
      <PaymentPicker
        channels={channels}
        selected={payMethod.method}
        onSelect={(method) => {
          choose(method);
          setPickingPay(false);
        }}
        onClose={() => setPickingPay(false)}
        walletHint={null}
      />
    ) : null;

  // ── R07: البحث ─────────────────────────────────────────────────────────────────────────────────────
  // **أُعيد رسمُها** (أمرُ المالك ٢٠٢٦-١١-١٩): كان في رأسها اسمُ أيقونةٍ خامٌ («LOCATION_🔍ING») يأخذ العرضَ كلَّه — رمزٌ لا يحمله
  // خطُّ التطبيق فيُرسم نصُّه. **والآن نبضةُ رادارٍ بالـCSS** كنبضة الخريطة، والعنوانُ بعرضه، وبطاقةُ رحلةٍ بخطٍّ رفيعٍ بين النقطتين،
  // **وما يُقال حيّاً من بياناتٍ أو لا يُقال**: عددُ ما ترسمه الخريطةُ من سيارات، ودقائقُ أقرب كبتنٍ من `/rides/eta` حين تُحسب
  if (t.searching) {
    const nearestMinutes = searchEta.minutes?.[ride.vehicle_category] ?? null;
    const price = ride.negotiation_offer ?? estimateShown;
    const fromFull = pickupName.full ?? tr("نقطة الانطلاق");
    const toFull = hourly && noDestination(ride) ? tr("بلا وجهة — تقولها للكابتن") : (dropoffName.full ?? tr("الوجهة"));
    const stop = (which: "from" | "to", label: string, full: string, short: string | null) => (
      <button
        type="button"
        className={openStop === which ? "t2-srch-stop open" : "t2-srch-stop"}
        aria-expanded={openStop === which}
        // **الاسمُ الكاملُ باللمس** — والمختصرُ أوّلُ ما يدلّ منه
        onClick={() => setOpenStop(openStop === which ? null : which)}
      >
        <span className="t2-srch-stop-label">{label}</span>
        <span className="t2-srch-stop-name">{openStop === which ? full : (short ?? full)}</span>
      </button>
    );
    return (
      <SheetT2
        footer={
          confirm ?? (
            <div className="t2-srch-actions t2-phase">
              {/* **«تعديل الوجهة»** (SPEC §١٠٩-أ) — خلف مفتاح «أثناء البحث» في الدولة، وبتأكيد السعر الجديد؛ مطفأً لا يُرسم */}
              <DestinationChangeT2 ride={ride} onChanged={onChanged} />
              {/* **«مشاركة الرحلة» قائمةٌ من البحث** — رابطُ التتبّع يُفتح لكلِّ رحلةٍ نشطة (`ride_for_other.TRACKABLE`) */}
              <button type="button" className="t2-srch-share" onClick={() => void share()}>
                <Icon name="share" />
                <span>{t.copied ? tr("نُسخت التفاصيل") : tr("مشاركة الرحلة")}</span>
              </button>
              {/* **إلغاءٌ واضحٌ هادئ** — حافّةٌ وحبرٌ لا أحمرُ ينذر؛ والتأكيدُ بعده يقول ما سيقع */}
              <button type="button" className="t2-srch-cancel" disabled={t.busy} onClick={() => t.setConfirming(true)}>
                {tr("إلغاء الطلب")}
              </button>
              {/* **صدقٌ لا وعد**: الإلغاءُ مجانيٌّ قبل القبول (القسم 5) — ورسمُه بعده يُقال هناك */}
              <p className="t2-trk-free">{tr("الإلغاء الآن مجاني")}</p>
            </div>
          )
        }
      >
        <div className="t2-phase">
          <div className="t2-srch-head">
            {/* **نبضةُ الرادار** — حلقتان بالـCSS كرادار الخريطة، وتقفان على طورٍ واحدٍ مع «تقليل الحركة» أو على جهازٍ ضعيف */}
            <span className="t2-srch-pulse" aria-hidden="true">
              <i />
              <i />
              <b />
            </span>
            <div className="t2-srch-titles">
              <h3 className="t2-srch-title">{tr("نبحث لك عن كابتن قريب")}</h3>
              {/* **«انتظري، نوسّع البحث» اختارته هي** (§٦٤-ج/٤-٣) — بلا عددٍ ولا نصفِ قطر؛ **والتفاوضُ يُعرض على واحدٍ في كلِّ مرّة** */}
              <p className="t2-srch-sub">
                {ride.search_widened
                  ? tr("نوسّع البحث بين الكابتنات…")
                  : ride.negotiation_offer
                    ? tr("نعرض عرضك على كابتنٍ واحدٍ في كلِّ مرّة")
                    : tr("نعرض طلبك على أقرب الكباتن")}
              </p>
            </div>
          </div>
          {badges}
          {/* **خصمُ العرض بلا وعد** (لوحةُ العروض ١٢/١٢، البند ٤) — يُطبَّق عند قبول كابتنٍ مشارك */}
          <RideOfferNoteT2 note={offerNote} />
          {/* **ما يُقال حيّاً — من بياناتٍ أو لا يُقال** (§٦١-د/د): عددُ السيارات التي ترسمها الخريطةُ نفسُها، ودقائقُ أقرب كبتنٍ من فئتك
              حين يحسبها `/rides/eta`؛ وبلاهما «قد يستغرق دقيقتين» كما كانت الورقة تقول */}
          <div className="t2-srch-live" aria-live="polite">
            {nearby && !ride.search_widened ? (
              <span className="t2-srch-chip">
                <Icon name="local_taxi" />
                {tr("{0}{1} الآن", { 0: nearby > 2 ? `${nearby} ` : "", 1: nearbyLabel(nearby) })}
              </span>
            ) : null}
            <span className="t2-srch-chip">
              <Icon name="schedule" />
              {nearestMinutes !== null
                ? tr("أقرب كابتن على بُعد {0} د تقريباً", { 0: Math.max(1, Math.round(nearestMinutes)) })
                : tr("قد يستغرق دقيقتين")}
            </span>
          </div>

          <div className="t2-srch-trip">
            <div className="t2-srch-stops">
              {/* **النقطتان بخطٍّ رفيع** — دائرةُ الانطلاق بالحبر ومربّعُ الوجهة بالجمر، لغةُ الخريطة نفسُها */}
              <span className="t2-srch-rail" aria-hidden="true">
                <i className="from" />
                <b />
                <i className="to" />
              </span>
              {stop("from", tr("من"), fromFull, pickupName.short)}
              {stop("to", tr("إلى"), toFull, hourly && noDestination(ride) ? null : dropoffName.short)}
            </div>
            <div className="t2-srch-meta">
              <span className="t2-srch-cat">
                <Icon name={CATEGORY_ICON[ride.vehicle_category] ?? "local_taxi"} art car={ride.vehicle_category} />
                <span>{VEHICLE_LABEL[ride.vehicle_category]}</span>
              </span>
              <span className="t2-srch-fare">
                {/* **ما سيدفعه كما تنشره الخلفية** (`rider_estimate`، مراجعةُ المال البند ٨) — والمشوارُ الثابتُ بسعره المجمَّد */}
                <span className="t2-srch-price">
                  <span dir="ltr" className="t2-num">{formatAmount(price, ride.currency)}</span> {currencyLabel(ride.currency)}
                </span>
                <span className="t2-srch-pay">
                  {commute ? tr("مدفوعة من اشتراكك") : payMethod ? PAYMENT_METHOD_LABEL[payMethod.method] : ""}
                </span>
              </span>
            </div>
          </div>
          {/* **رحلةٌ لشخصٍ آخر** (§٦٣-ج/١): الدافعُ ورابطُ التتبّع من أوّل البحث — والاسمُ لا يُنشر قبل القبول */}
          {ride.for_other ? <ForOtherTrackT2 ride={ride} /> : null}
          {/* **والطرد** (§٦٣-ج/٤): دافعُه من أوّل البحث، والمستلمُ بعد القبول */}
          {parcel ? <ParcelTrackT2 ride={ride} /> : null}
          {/* **والساعات** (§٦٣-ج/٥): عددُها وكيلومتراتُها، ومن أين يُدفع محجوزُها بزرِّ تبديله — من أوّل البحث */}
          {hourly ? <HourlyTrackT2 ride={ride} prepaySwitch={prepaySwitch} /> : null}
          {/* **«تفاوض»** (§٩٢): العرضُ المقابلُ بقبوله ورفضه، وتغييرُ السعر */}
          {ride.negotiation_offer ? <NegotiationTrackT2 ride={ride} onChanged={onChanged} /> : null}
          {/* انتظارُ الكبتنة يُقال حين يُشعر به (المرحلة 10-ج) — كما هو اليوم */}
          {t.women ? (
            <p className="t2-note">
              <Icon name="schedule" />
              {tr("نبحث عن كابتنة متاحة. عددهنّ أقل، فقد يطول الانتظار قليلاً — ونوسّع دائرة البحث قبل أن نعتذر.")}
            </p>
          ) : null}
          <ErrorNote message={t.error} className="t2-error" />
        </div>
      </SheetT2>
    );
  }

  const driver = ride.driver;
  const vehicle = driver?.vehicle ?? null;
  const skinRow =
    driver?.skin && t.skinArt !== "broken" ? (
      // **مركبةُ المتجر — ما يتحرّك على الخريطة هو ما يُرسم هنا** (2026-08-22)، ولا يُحجز مكانٌ لرسمةٍ لم تصل
      <div className={t.skinArt === "loading" ? "t2-trk-skin is-hidden" : "t2-trk-skin"}>
        <img
          src={skinImageUrl(driver.skin.image_url)}
          alt=""
          width={44}
          height={44}
          onLoad={() => t.setSkinArt("ready")}
          onError={() => t.setSkinArt("broken")}
        />
        <p>{tr("هذه المركبة التي تتحرّك على خريطتك — ابحث عنها في الشارع.")}</p>
      </div>
    ) : null;

  const shareRow = (
    <button type="button" className="t2-trk-rowbtn" onClick={() => void share()}>
      <Icon name="share_location" />
      <span className="t2-trk-rowbtn-text">{t.copied ? tr("نُسخت التفاصيل") : tr("شارك رحلتك مع شخص تثق به")}</span>
      <Icon name="chevron_left" className="t2-trk-rowbtn-go" />
    </button>
  );

  // ── R09: أثناء الرحلة ────────────────────────────────────────────────────────────────────────────────
  if (riding(ride)) {
    const progress = tripProgress(routePoints, driverPing);
    return (
      <SheetT2>
        {driver ? (
          <div className="t2-trk-drow">
            <DriverAvatar rideId={ride.id} name={driver.name} className="t2-trk-avatar sm" />
            <div className="t2-trk-dmain">
              <div className="t2-trk-dname">{driver.name}</div>
              {vehicle ? (
                <div className="t2-trk-dmeta">
                  {vehicle.make} {vehicle.model} · <span dir="ltr">{vehicle.plate_number}</span>
                  {/* **فئةُ مركبة الكابتن الفعليّة حين تعلو فئةَ الطلب** («الأعلى يأخذ الأدنى»، SPEC §١٢٠/٢) — والأجرةُ أجرةُ ما طُلب */}
                  {vehicle.category !== ride.vehicle_category ? ` · ${VEHICLE_LABEL[vehicle.category]}` : null}
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
        {/* **«رسالة» و«اتصال»** (§٦٦) — تحت الكبتن ما دامت الرحلةُ جارية، ويغيبان بانتهائها */}
        <CommsButtonsT2 />
        {badges}
        <div className={progress || clock ? "t2-trk-stats" : "t2-trk-stats two"}>
          {/* **الساعةُ مكانَ «كم متبقية» للساعات** (§٦٣-ج/٥): الباقي من «البدء + الساعات»، **ثمّ «وقتٌ زائد» بنبرة التنبيه** — وما
              زاد يُسعَّر في الخلفية عند الإنهاء، فلا مبلغَ يُقال هنا */}
          {clock ? (
            clock.left > 0 ? (
              <div className="t2-trk-stat">
                <div dir="ltr" className="t2-trk-stat-value">{clockText(clock.left)}</div>
                <div className="t2-trk-stat-label">{tr("الوقتُ الباقي")}</div>
              </div>
            ) : (
              <div className="t2-trk-stat t2-hr-over" role="status">
                <div className="t2-trk-stat-value">{tr("وقتٌ زائد ·")}{" "}{clock.over}{" "}{tr("د")}</div>
                <div className="t2-trk-stat-label">{tr("فوق الساعات المحجوزة")}</div>
              </div>
            )
          ) : progress ? (
            <div className="t2-trk-stat">
              <div dir="ltr" className="t2-trk-stat-value">{progress.left.toFixed(1)}</div>
              <div className="t2-trk-stat-label">{tr("كم متبقية")}</div>
            </div>
          ) : null}
          <div className="t2-trk-stat">
            {/* **التقديرُ كما سيدفعه** (`rider_estimate`، مراجعةُ المال البند ٨): **مطفأً `estimated_fare` حرفاً** — ما عرضه العدّادُ قبل
                §٧٠، فلا انتظارَ ولا وقفاتٍ تدخله بلا إذن المالك؛ **ومشتعلاً المقدَّرةُ بعد الخصم المجمَّد مقرَّبةً** (SPEC §٧٠-ج/٤).
                **والمشوارُ الثابتُ بسعره المجمَّد** — لا يُقرَّب (مدفوعٌ مع الاشتراك) */}
            {/* **وخصمُ العرض المعلَّقُ لا يدخل التقدير** (لوحةُ العروض ١٢/١٢، البند ٤) — الرقمُ بلا خصمه من الخادم حتى يقبل كابتنٌ مشارك */}
            <div dir="ltr" className="t2-trk-stat-value">
              {formatAmount(estimateShown, ride.currency)}
            </div>
            {/* **سعرُ المشوار مجمَّدٌ لا تقدير** (§٦٣-ج/٦) — دُفع مع الاشتراك */}
            <div className="t2-trk-stat-label">
              {currencyLabel(ride.currency)} {commute ? tr("من اشتراكك") : tr("تقديرياً")}
            </div>
          </div>
        </div>
        {/* المحطاتُ وعدّادُ الانتظار، والوقفةُ غيرُ المخطَّطة حين تنشأ — **مالٌ يُقال في لحظته** كما في الورقة القائمة */}
        <StopProgress ride={ride} />
        <PauseNotice ride={ride} />
        {/* **اقتراحُ المشاركة لمن طلبت الخدمة** لحظةَ تحرّك السيارة (المرحلة 10-ج) — كما هو اليوم */}
        {ride.status === "in_progress" && t.women && !t.shareHintClosed ? (
          <div className="t2-callout">
            <Icon name="verified_user" fill />
            <div className="t2-callout-main">
              <div className="t2-callout-title">{tr("شاركي رحلتك مع من تثقين")}</div>
              <p className="t2-callout-body">{tr("نرسل اسم الكابتن ولوحة المركبة والوجهة — بلا موقعك اللحظي.")}</p>
              <div className="t2-trk-hint-row">
                <button
                  type="button"
                  className="t2-button primary"
                  onClick={async () => {
                    await share();
                    t.setShareHintClosed(true);
                  }}
                >
                  {tr("مشاركة")}
                </button>
                <button type="button" className="t2-button secondary" onClick={() => t.setShareHintClosed(true)}>
                  {tr("ليس الآن")}
                </button>
              </div>
            </div>
          </div>
        ) : null}
        {/* **الراكبُ الفعليُّ والدافعُ ورابطُ التتبّع** (§٦٣-ج/١) — تحت بطاقة الرحلة */}
        {ride.for_other ? <ForOtherTrackT2 ride={ride} /> : null}
        {/* **مستلمُ الطرد ودافعُه** (§٦٣-ج/٤) */}
        {parcel ? <ParcelTrackT2 ride={ride} /> : null}
        {/* **والساعاتُ وكيلومتراتُها المشمولة** (§٦٣-ج/٥) — بلا تبديل: المحجوزُ دُفع عند البدء */}
        {hourly ? <HourlyTrackT2 ride={ride} prepaySwitch={prepaySwitch} /> : null}
        {skinRow}
        {/* **«تعديل الوجهة» أثناء الرحلة** (SPEC §١٠٩-أ) — المقطوعُ + الباقي بالمعادلة نفسِها، وبتأكيد الراكب */}
        <DestinationChangeT2 ride={ride} onChanged={onChanged} />
        {shareRow}
        <EmergencyRowT2 rideId={ride.id} country={ride.country_code} />
        {/* **«مدفوعة من اشتراكك» مكانَ صفِّ الدفع** (§٦٣-ج/٦) — صفٌّ يُقرأ ولا يُضغط: لا قناةَ تُبدَّل */}
        {commute ? (
          <div className="t2-trk-rowbtn" role="note">
            <Icon name="event_repeat" />
            <span className="t2-trk-rowbtn-text">{tr("الدفع: مدفوعة من اشتراكك")}</span>
          </div>
        ) : payMethod ? (
          <button
            type="button"
            className="t2-trk-rowbtn"
            disabled={channels.length < 2}
            onClick={() => setPickingPay(true)}
          >
            <Icon name={PAY_ICON_T2[payMethod.method]} />
            <span className="t2-trk-rowbtn-text">{tr("الدفع:")}{" "}{PAYMENT_METHOD_LABEL[payMethod.method]}</span>
            {channels.length > 1 ? <span className="t2-trk-change">{tr("تغيير")}</span> : null}
          </button>
        ) : null}
        <ErrorNote message={t.error} className="t2-error" />
        {picker}
      </SheetT2>
    );
  }

  // ── R08: الكبتن في الطريق · ينتظرك ───────────────────────────────────────────────────────────────────
  const arrived = ride.status === "arrived";
  // **RW4 — الكبتنةُ لمن طلبتها** (§٦٢-ج/٢٣): العنوانُ مؤنّثاً، وبطاقتُها بالبرقوق (`WomenRideT2`)
  const womenRide = isWomenRide(ride);
  return (
    <SheetT2
      footer={
        CANCELLABLE.has(ride.status)
          ? confirm ?? (
              <button
                type="button"
                className="t2-trk-cancel-link"
                disabled={t.busy}
                onClick={() => t.setConfirming(true)}
              >
                {fees ? tr("إلغاء الرحلة · قد تُطبَّق رسوم") : tr("إلغاء الرحلة")}
              </button>
            )
          : null
      }
    >
      {/* **«تم العثور على كبتن»** (أمرُ المالك ٢٠٢٦-١١-١٩) — لحظةَ ينتقل الطلبُ من البحث إلى القبول أمام عينه، ثوانيَ ثمّ يخفت؛
          ورحلةٌ فُتحت مقبولةً لا يُقال لها «وجدنا» عن قبولٍ قديم */}
      {found ? (
        <p className="t2-found t2-phase" role="status">
          <Icon name="check_circle" fill />
          {tr("تم العثور على كابتن")}
        </p>
      ) : null}
      <div className="t2-trk-head2 t2-phase">
        <div className="t2-trk-head2-main">
          <div className="t2-trk-title2">
            {womenRide ? womenApproachTitle(arrived) : arrived ? tr("الكابتن ينتظرك في نقطة الانطلاق") : tr("الكابتن في الطريق إليك")}
          </div>
          {vehicle ? (
            <div className="t2-trk-veh">
              {vehicle.make} {vehicle.model} · {vehicle.color}
            </div>
          ) : null}
        </div>
        {badges}
      </div>
      {driver && womenRide ? <WomenCaptainCardT2 ride={ride} /> : null}
      {/* **رمزُ الرحلة تحت بطاقتها** (RW4، §٦٢-ج/٥) — لرحلةٍ تطلبه وحدَها */}
      {driver && womenRide ? <RideCodeCardT2 ride={ride} /> : null}
      {driver && !womenRide ? (
        <div className={driver.founder_number ? "t2-trk-driver founder" : "t2-trk-driver"}>
          <DriverAvatar rideId={ride.id} name={driver.name} className="t2-trk-avatar" />
          <div className="t2-trk-dmain">
            <div className="t2-trk-dname lg">
              {driver.name}
              {/* **«سفير TAXO»** (SPEC §١١١-د/٤) — شارةٌ بجانب الاسم لا بدلَه */}
              {driver.ambassador ? <span className="t2-chip ok t2-trk-amb">{tr("سفير TAXO")}</span> : null}
              {/* **«كابتن مؤسِّس»** (SPEC §١٤٤/١٠) — شارةٌ ذهبيّةٌ والصورةُ بإطارٍ ذهبيّ */}
              {driver.founder_number ? (
                <span className="t2-chip t2-trk-founder">{tr("كابتن مؤسِّس #{0}", { 0: digits(String(driver.founder_number)) })}</span>
              ) : null}
            </div>
            {/* **ولا «★ 0.00» لكبتنٍ لم يُقيَّم بعد** (`ratedAverage`، §٦٢-ب/٤٩) — والسطرُ كلُّه يغيب إن لم يبقَ فيه شيء */}
            {ratedAverage(driver.rating_avg) || driverRides ? (
              <div className={driverRides ? "t2-trk-rating with-rides" : "t2-trk-rating"}>
                {ratedAverage(driver.rating_avg) ? (
                  <>
                    <Icon name="star" fill />
                    <span className="t2-trk-rating-value">{Number(driver.rating_avg).toFixed(2)}</span>
                  </>
                ) : null}
                {/* **«· 2,140 رحلة» كما رُسمت** (§٦٢-ج/٢٧) — ما أكمله فعلاً، **ولا يُرسم صفرٌ** لكبتنٍ في أوّل رحلاته. **والعددُ ومعدودُه
                    لا ينفصلان** (`t2-trk-rides`): على ٣٦٠ ينزلان سطراً معاً بدل «2,140» وحدَها و«رحلة» تحتها (قِيس) */}
                {driverRides ? (
                  <>
                    {ratedAverage(driver.rating_avg) ? <span aria-hidden="true">·</span> : null}
                    <span className="t2-trk-rides">{ridesLabel(driverRides)}</span>
                  </>
                ) : null}
              </div>
            ) : null}
          </div>
          {vehicle ? (
            <div dir="ltr" className="t2-trk-plate">
              <span className="t2-trk-plate-cc">{ride.country_code}</span>
              <span className="t2-trk-plate-no">{vehicle.plate_number}</span>
            </div>
          ) : null}
        </div>
      ) : null}
      {/* **«رسالة» و«اتصال»** (§٦٦) — من قبول الكبتن، تحت بطاقته (وبطاقةِ الكبتنة ورمزِ الرحلة في RW4) */}
      {driver ? <CommsButtonsT2 /> : null}
      {/* **الراكبُ الفعليُّ والدافعُ ورابطُ التتبّع** (§٦٣-ج/١) — تحت بطاقة الكبتن */}
      {ride.for_other ? <ForOtherTrackT2 ride={ride} /> : null}
      {/* **مستلمُ الطرد ودافعُه** (§٦٣-ج/٤) — تحت بطاقة الكبتن */}
      {parcel ? <ParcelTrackT2 ride={ride} /> : null}
      {/* **والساعاتُ ومن أين يُدفع محجوزُها** (§٦٣-ج/٥) — والتبديلُ ممكنٌ حتى يبدأ الكبتن */}
      {hourly ? <HourlyTrackT2 ride={ride} prepaySwitch={prepaySwitch} /> : null}
      {skinRow}
      {/* **انتظارُ الوصول يُقال حين ينشأ** (§5.10) — مالٌ في لحظته كما في الورقة القائمة */}
      <PauseNotice ride={ride} />
      <div className="t2-trk-gap" />
      {/* **«تعديل الوجهة» بعد القبول** (SPEC §١٠٩-أ) — السعرُ من نقطة الانطلاق إلى الوجهة الجديدة، وبتأكيد الراكب */}
      <DestinationChangeT2 ride={ride} onChanged={onChanged} />
      {shareRow}
      {driver ? <EmergencyRowT2 rideId={ride.id} country={ride.country_code} /> : null}
      <ErrorNote message={t.error} className="t2-error" />
    </SheetT2>
  );
}

/** **«الكبتن على بعد…» فوق الخريطة** (R08) — من موقعه المبثوث إلى نقطة الالتقاء خطّاً مستقيماً، و«وصل» حين يصل. */
export function ApproachChipT2({
  ride,
  driverPing,
  minutes = null,
}: {
  ride: Ride;
  driverPing: LatLng | null;
  /** **دقائقُه الباقية** من مسار الاقتراب (§٦٢-ج/١٠) — و`null` حيث المفتاحُ مطفأ: المسافةُ وحدَها كما كانت. */
  minutes?: number | null;
}) {
  // **RW4 — حبّةُ الكبتنة بالبرقوق** لمن طلبت كبتنة (§٦٢-ج/٢٣)
  if (isWomenRide(ride)) return <WomenApproachChipT2 ride={ride} driverPing={driverPing} minutes={minutes} />;
  if (ride.status === "arrived") {
    return (
      <div className="t2 t2-trk-chip">
        <span className="t2-trk-chip-dot" aria-hidden="true" />
        {tr("وصل الكابتن")}
      </div>
    );
  }
  if (ride.status !== "accepted" || !driverPing) return null;
  return (
    <div className="t2 t2-trk-chip">
      <span className="t2-trk-chip-dot" aria-hidden="true" />
      {tr("الكابتن على بعد")}{" "}{formatDistance(distanceKm(driverPing, ride.pickup))}
      {minutes !== null ? tr(" · {0} د", { 0: minutes }) : ""}
    </div>
  );
}

/** **بطاقةُ الطريق فوق الخريطة** (R09) — الوجهةُ وتقدّمُ الكبتن على المسار المجمَّد. **ولا «وقت الوصول»**: لا مصدرَ له. */
export function TripCardT2({
  ride,
  driverPing,
  routePoints,
}: {
  ride: Ride;
  driverPing: LatLng | null;
  routePoints: number[][] | null;
}) {
  const progress = tripProgress(routePoints, driverPing);
  // **الطرد** (§٦٣-ج/٤): «طردك في الطريق» — **وإلى مستلمه باسمه** حين يُنشر، وإلا فإلى وجهته كأيِّ رحلة
  const parcel = ride.ride_type === "parcel";
  // **بالساعة** (§٦٣-ج/٥): «بالساعة · 3 ساعات» — **و«بلا وجهة» حين لم تُختر**: الوجهاتُ يقولها الراكبُ للكبتن
  const hourly = ride.ride_type === "hourly" && ride.hourly_hours !== null;
  return (
    <div className="t2 t2-trk-card">
      <div className="t2-trk-card-label">
        {parcel ? (ride.parcel_fetch ? tr("غرضك في الطريق إليك") : tr("طردك في الطريق")) : hourly ? tr("بالساعة · {0}", { 0: hoursLabel(ride.hourly_hours!) }) : tr("في الطريق إلى")}
      </div>
      <div className="t2-trk-card-dest">
        {parcel && ride.parcel_fetch
          ? (ride.dropoff_address ?? tr("إليك"))
          : parcel && ride.recipient_name
          ? tr("إلى: {0}", { 0: ride.recipient_name })
          : hourly && noDestination(ride)
            ? tr("بلا وجهة — تقولها للكابتن")
            : (ride.dropoff_address ?? tr("وجهتك"))}
      </div>
      {progress ? (
        <div className="t2-trk-progress" role="img" aria-label={tr("قُطع {0}٪ من الطريق", { 0: Math.round(progress.done * 100) })}>
          <span className="t2-trk-progress-track" />
          <span className="t2-trk-progress-fill" style={{ width: `${progress.done * 100}%` }} />
          <span className="t2-trk-progress-from" />
          <span className="t2-trk-progress-to" />
          {/* **علامةُ الكبتن على الشريط X الهوية** كما رُسمت — خطٌّ بالجمر وآخرُ أبيض */}
          <span className="t2-trk-progress-car" style={{ insetInlineStart: `${progress.done * 100}%` }}>
            <i />
            <i />
          </span>
        </div>
      ) : null}
    </div>
  );
}

/** **مبدّلُ السِمة أثناء الرحلة** — لم يُرسم في R07–R09، **وقرارُ المالك ٢٥ يُبقيه**: «من يبدّلها لأن الشمس على الشاشة يبدّلها وهو
 *  ينظر إلى الخريطة» — وفي الرحلة لا شريطَ ولا «إعدادات» يُبلغان. وموضعُه طرفُ الرأس، **وتحت بطاقة الطريق** في R09. */
export function ThemeButtonT2({ dark, low, onToggle }: { dark: boolean; low: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      className={low ? "t2 t2-mapbtn t2-trk-theme low" : "t2 t2-mapbtn t2-trk-theme"}
      onClick={onToggle}
      aria-label={dark ? tr("الوضع النهاري") : tr("الوضع الليلي")}
    >
      <Icon name={dark ? "light_mode" : "dark_mode"} />
    </button>
  );
}
