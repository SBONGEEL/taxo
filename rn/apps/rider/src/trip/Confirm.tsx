// **تذكرةُ الطلب** — حالتا `confirm` و`ask` في لوحة ج: التذكرةُ (`.tk`: السيّارةُ والفئةُ ومقاعدُها ودقائقُ وصولها ومقطعُ الفئات، وفي
// كعبها السعرُ وطريقةُ الدفع)، ثمّ الخياراتُ (`.ops`)، ثمّ شريطُ «اسحب لطلب…» (`.sld`) وسؤالُه (`.ask`).
//
// **المنطقُ كلُّه منقول** (`useConfirmRide` من التطبيق الحاليّ): السعرُ من الخادم (`POST /rides/estimate`) عند كلِّ تبديل فئة،
// وطريقةُ الدفع من قنوات دولته، والخدمةُ النسائيّة بمفتاحها وجنس الحساب، ورمزُ العرض بتحقّق الخادم. **وهنا الرسمُ وحدَه** —
// لا رقمَ يُحسب في هذه الشاشة.
//
// **ما في اللوحة ولم يُبنَ، بقصد**: «ملاحظة للكابتن» — لا مقابلَ لها في التطبيق الحاليّ ولا في الخادم (ميزةٌ جديدة تحتاج إذنَ
// المالك). مكانَها «رمز العرض» الموجود، حيث مفتاحُه مشتعل.

import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import { elevation, fonts, motion, radius, space } from '@taxo/core';
import { Button, Chip, Dashes, Field, InkSurface, LineIcon, Press, Sheet, Skeleton, Txt, carImage, useUi } from '@taxo/ui';

import { ApiError } from '@/api/client';
import { createBooking, getMyUnconfirmed, requestRide } from '@/api/endpoints';
import type { Ride, RideEstimate, VehicleCategory } from '@/api/types';
import { useConfirmRide } from '@/components/home/useConfirmRide';
import { useNearestEta } from '@/lib/arrival';
import { useConnection } from '@/lib/connection';
import { reverseArea } from '@/lib/geocode';
import { shownCategories } from '@/lib/home-cars-core';
import { hoursLabel } from '@/lib/hourly';
import { language, tr } from '@/lib/i18n';
import { usePickupSuggestion } from '@/lib/pickup-suggestion';
import { PAYMENT_METHOD_LABEL, VEHICLE_LABEL } from '@/lib/labels';
import { MAX_STOPS } from '@/lib/multistop';
import { activeChips, oneLine } from '@/lib/order-sheet';
import { UNCONFIRMED_FLAG } from '@/lib/payment';
import { play } from '@/lib/sound';
import { currencyLabel, digits, formatAmount, formatMoney } from '@/lib/utils';
import { carKey } from '@/taxo2/cars';

import { useCancelFees } from '../cancel-fee';
import { useAppState } from '../state';
import { Check } from './kit';
import { ChosenQuote, FREE_RIDE, OfferBar, OfferPicker, RIDE_FOR_OTHER, useChosenOffer } from '../offers/chosen';
import { chosenOffer as offerWords } from '../owner-texts';
import { FirstRideQuote, firstRideCta } from './FirstRide';
import { ForOtherSheet } from './ForOther';
import { HourlyBlock } from './Hourly';
import { OptionsSheet, StopsList, firstSlot } from './Options';
import { OrderBar } from './OrderBar';
import { ParcelSheet } from './Parcel';
import { HOURLY_START, NO_STOPS, type TripDraft } from './types';

const INK = '#14161A';
const nothing = () => undefined;
/** أعطالُ الطريق لا رفضُ الخادم — بنصوص `@/api/client` نفسِها (المنطقُ المنقول يعيد نصّاً لا رمزاً)، وباللغة الحاضرة */
const transient = (error: string) =>
  error === tr('اتصالك بالإنترنت ضعيف أو غير مستقر — نعيد المحاولة تلقائياً') ||
  error === tr('لا يوجد اتصال بالإنترنت') ||
  error === tr('الخدمة متوقفة مؤقتاً، نعمل على إصلاحها') ||
  error === tr('ردٌّ غير متوقَّع من الخادم — أعد المحاولة') ||
  error === tr('تعذّر الاتصال بالخادم') ||
  error === tr('تعذّر حساب السعر');

interface Props {
  draft: TripDraft;
  /** التقديرُ الحاضر (المسافةُ والدقائقُ وخطُّ الطريق إن أرسله الخادم) — لشريط الوجهة والخريطة فوق التذكرة */
  onQuote: (estimate: RideEstimate | null) => void;
  /** أُرسل الطلبُ وقَبِله الخادم — الرحلةُ صارت قائمة */
  onRequested: (ride: Ride) => void;
  /** دفعُ رحلةٍ سابقةٍ يمنع الطلب — تُفتح شاشةُ دفعها */
  onPayDue: (rideId: string) => void;
  /** المحطّاتُ وبياناتُ الطرد والساعاتُ في المسوّدة عند الغلاف — تبقى إن عُدّلت الوجهة */
  onDraft: (next: TripDraft) => void;
  /** «+ محطة» — لوحُ البحث */
  onAddStop: () => void;
  /** «تغيير» الانطلاق */
  onEditPickup: () => void;
  /** ثُبّت الحجز — إلى «رحلاتي المجدولة» */
  onBooked: () => void;
}

export function Confirm({ draft, onQuote, onRequested, onPayDue, onDraft, onAddStop, onEditPickup, onBooked }: Props) {
  const ui = useUi();
  const app = useAppState();
  const fees = useCancelFees();
  const country = app.country;
  const token = app.config?.providers.mapbox?.public_token ?? null;

  // ——— اسمُ نقطة الانطلاق كما يقرؤه الكابتن — يُسأل لإحداثيّتَي الانطلاق نفسِهما (كما في `Home.tsx` الحاليّ)
  const [pickupLine, setPickupLine] = useState<string | null>(null);
  useEffect(() => {
    if (!token) return undefined;
    const controller = new AbortController();
    void reverseArea(token, draft.pickup, controller.signal)
      .then((reading) => {
        if (!controller.signal.aborted) setPickupLine(reading.address);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [token, draft.pickup]);

  const [requesting, setRequesting] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [blockedByPreference, setBlockedByPreference] = useState(false);
  const [blockedByPayment, setBlockedByPayment] = useState(false);
  // «افتح ما ينتظر تأكيدك»: الأقدمُ أوّلاً كما يرتّبه الخادم — وشاشةُ دفعه تُفتح مباشرةً (قائمةُ «دفعاتٌ لم تتأكّد» بندٌ قادمٌ في الجرد)
  const [openingDue, setOpeningDue] = useState(false);
  const openDue = () => {
    setOpeningDue(true);
    getMyUnconfirmed()
      .then((waiting) => {
        const first = waiting.items[0];
        // المنعُ يُمحى في الحالَين: إن حُسمت في الأثناء ارتفع، وإن فُتحت شاشةُ دفعها فالعائدُ منها يطلب من جديد والخادمُ يقول كلمتَه —
        // قِيس على S21 (2079): عاد من الدفع والتقييم إلى تذكرته فوجد المنعَ القديم معروضاً وقد زال سببُه
        setRequestError(null);
        setBlockedByPayment(false);
        if (first) onPayDue(first.ride_id);
      })
      .catch((caught: unknown) => setRequestError(caught instanceof ApiError ? caught.message : tr('تعذّر الاتصال بالخادم — أعد المحاولة')))
      .finally(() => setOpeningDue(false));
  };

  // الفئاتُ بترتيب دولته — والنسائيّةُ منها حيث الخدمةُ له (مفتاحُها وجنسُ حسابه)، كما في الرئيسيّة الحاليّة
  const womenOn = app.feature('women_service_enabled') && app.user?.gender === 'female';
  const categories = useMemo(() => shownCategories(country?.vehicle_categories ?? [], womenOn), [country, womenOn]);

  const stops = draft.stops ?? NO_STOPS;
  const { service } = draft;
  // **إعادةُ السعر** (قِيس على هواوي ٢٨/١٢): سقط الخادمُ لحظةً فقالت الشاشةُ «نعيد المحاولة تلقائياً» ولم يُسأل ثانيةً — والمنطقُ
  // المنقول يسأل حين تتبدّل مدخلاتُه وحدَها. فنسخةٌ جديدةٌ من نقطة الانطلاق نفسِها تعيد السؤال، بلا مسٍّ للمنقول
  const [asked, setAsked] = useState(0);
  const pickup = useMemo(() => (asked >= 0 ? { ...draft.pickup } : draft.pickup), [draft.pickup, asked]);
  // **العرضُ الذي ضغطه يصل معه** — هو وحدَه على هذا الطلب، ومن أزاله لا تتقدّم عنده المجّانيّة
  const { chosen, choose, removed, remove, forOther: askedForOther, askForOther, later: askedLater, askLater } = useChosenOffer();
  const boardKey = chosen !== null && chosen.key !== FREE_RIDE ? chosen.key : null;
  const [pickingOffer, setPickingOffer] = useState(false);
  const c = useConfirmRide({
    offerKey: boardKey,
    withoutFree: removed || boardKey !== null,
    pickup,
    pickupAddress: draft.pickupName ?? pickupLine,
    dropoff: draft.dropoff,
    dropoffAddress: draft.dropoffAddress,
    categories,
    stops,
    parcel: service === 'parcel' || service === 'fetch' ? { draft: draft.parcel ?? null, onChange: (parcel) => onDraft({ ...draft, parcel }), fetch: service === 'fetch' } : undefined,
    hourly: service === 'hourly' ? { draft: draft.hourly ?? HOURLY_START, onChange: (hourly) => onDraft({ ...draft, hourly }), destination: draft.noDestination !== true } : undefined,
    countryConfig: country,
    initialCategory: draft.category,
    requesting,
    requestError,
    blockedByPreference,
    // ما يلي تنادي به واجهةُ الورقة الحاليّة لا المنطق — وهنا الواجهةُ هذه الشاشة
    onEditDestination: nothing,
    onRequest: nothing,
    onStopsChange: nothing,
    onAddStop: nothing,
    onClearPreference: nothing,
    onSchedule: nothing,
    onBack: nothing,
  });

  const { estimate } = c;

  // انقطاعٌ لا رفض: يُعاد وحدَه بمهلةٍ تطول (٣ ثمّ ٦ ثمّ ١٢ ثمّ كلَّ ٢٠ ثانية)، وفوراً حين تعود الشبكة. وما رفضه الخادمُ بنصّه لا يُكرَّر إلا بزرّه
  const connection = useConnection();
  const failures = useRef(0);
  const wasDown = useRef(false);
  const lost = c.error !== null && transient(c.error);
  useEffect(() => {
    if (c.loading) return undefined;
    if (!lost) {
      failures.current = 0;
      return undefined;
    }
    const timer = setTimeout(() => setAsked((n) => n + 1), Math.min(20_000, 3_000 * 2 ** failures.current));
    failures.current += 1;
    return () => clearTimeout(timer);
  }, [c.loading, lost]);
  useEffect(() => {
    if (connection !== 'ok') {
      wasDown.current = true;
      return;
    }
    if (!wasDown.current) return;
    wasDown.current = false;
    failures.current = 0;
    if (lost) setAsked((n) => n + 1);
  }, [connection, lost]);

  // ——— «تفاوض» والباقة: بشروط `ConfirmRideT2` نفسِها — وما يُختار ممّا لا يُجمع يُطفئه بعلّته لا صامتاً
  const special = c.parcelMode || c.hourlyMode;
  const [bargain, setBargain] = useState<string | null>(null);
  const bargainOffered = Boolean(estimate?.negotiation_minimum) && !c.loading && !special && !c.scheduling;
  const [packageOn, setPackageOn] = useState(false);
  const packageOffered = estimate?.package?.eligible === true && !c.loading && !special && !c.scheduling && !c.forOther && !c.freeOffer;
  const usingPackage = packageOn && packageOffered;
  const bargaining = bargain !== null && bargainOffered && !c.share && !c.applied && !usingPackage;

  const [optionsOpen, setOptionsOpen] = useState(false);
  // «مشوارٌ لغيرك» يفتح ورقةَ «لشخص آخر» معه
  const [forOtherOpen, setForOtherOpen] = useState(chosen?.key === RIDE_FOR_OTHER || askedForOther);
  useEffect(() => {
    if (askedForOther) askForOther(false);
  }, [askedForOther, askForOther]);
  // «احجز لموعد» — الموعدُ مفتوحٌ من أوّل لحظة؛ وحيث الحجزُ مطفأٌ أو الخدمةُ لا تحمله تبقى التذكرةُ كما هي
  const { scheduled: canSchedule, setWhen, setScheduling } = c;
  useEffect(() => {
    if (!askedLater) return;
    askLater(false);
    if (!canSchedule || special) return;
    setWhen(firstSlot());
    setScheduling(true);
    setOptionsOpen(true);
  }, [askedLater, askLater, canSchedule, special, setWhen, setScheduling]);
  // **ورقةُ الطرد تُفتح أوّلَ ما تُفتح التذكرة** ما دام لا مستلمَ مكتوب
  const parcelPending = c.parcelMode && c.parcel === null;
  const [parcelOpen, setParcelOpen] = useState(parcelPending);
  const pickupText = draft.pickupName ?? pickupLine;
  const hint = usePickupSuggestion(draft.pickup, !c.parcelMode);
  const hintName = (language === 'fr' ? hint.suggestion?.name_en : null) ?? hint.suggestion?.name_ar ?? null;

  const [booking, setBooking] = useState(false);
  const [bookError, setBookError] = useState<string | null>(null);
  const book = async () => {
    setBooking(true);
    setBookError(null);
    try {
      await createBooking({
        pickup: draft.pickup,
        dropoff: draft.dropoff,
        vehicle_category: c.category,
        pickup_address: pickupText,
        dropoff_address: draft.dropoffAddress ?? draft.dropoffName,
        gender_preference: c.preference,
        scheduled_at: new Date(c.when).toISOString(),
        guaranteed: c.guaranteed || undefined,
        // **العرضُ يُحجز لهذا الموعد** — حين رأى ما يدفعه وحدَه
        first_ride: c.freeOffer !== null ? true : undefined,
        payment_method_hint: unconfirmedOn ? c.payMethod?.method : undefined,
      });
      setOptionsOpen(false);
      choose(null);
      onBooked();
    } catch (caught) {
      setBookError(caught instanceof ApiError ? caught.message : tr('تعذّر تثبيت الحجز'));
    } finally {
      setBooking(false);
    }
  };
  useEffect(() => {
    onQuote(estimate);
  }, [estimate, onQuote]);

  const face = country?.ride_categories.find((entry) => entry.key === c.category) ?? null;
  const name = VEHICLE_LABEL[c.category] ?? face?.name ?? c.category;
  const car = carKey(face?.icon ?? '', c.category);
  const eta = useNearestEta(draft.pickup, true);
  const minutes = eta.minutes?.[c.category] ?? null;

  // السيّارةُ تدخل من جهتها عند تبديل الفئة (`.tkc img.off`)
  const [carIn] = useState(() => new Animated.Value(1));
  useEffect(() => {
    carIn.setValue(0);
    Animated.timing(carIn, { toValue: 1, duration: motion.slow, easing: Easing.bezier(...motion.ease), useNativeDriver: true }).start();
  }, [carIn, c.category]);

  const currency = estimate?.currency ?? country?.currency ?? null;
  const fare = bargaining ? bargain : c.shownFare;
  const blocked = c.parcelUnavailable || c.hourlyBlocked;
  const priced = fare !== null && fare !== '' && !c.loading && estimate !== null && !blocked;
  const women = c.preference === 'female';
  const unconfirmedOn = app.feature(UNCONFIRMED_FLAG);

  // ——— العرضُ المختار: ينطبق أو سببُه (`chosen_offer` في التقدير) — ولا يجتمع مع «تفاوض» ولا الباقة ولا رمزٍ مكتوب
  const verdict = c.loading || bargaining || usingPackage ? null : c.chosenOffer;
  const offerOn = boardKey !== null && verdict?.applies === true;
  const { applied, setApplied } = c;
  useEffect(() => {
    if (boardKey !== null && applied !== null) setApplied(null);
  }, [boardKey, applied, setApplied]);
  const offerFare = (c.shareReady ? estimate?.share_fare : null) ?? estimate?.estimated_fare ?? null;
  const offerDue = c.shareReady ? (verdict?.due_share ?? null) : (verdict?.due_amount ?? null);
  const freeShown = c.freeOffer !== null && !bargaining && !c.scheduling;

  const order = async () => {
    if (!priced || requesting) return;
    setRequesting(true);
    setRequestError(null);
    setBlockedByPreference(false);
    setBlockedByPayment(false);
    const free = c.freeOffer !== null && !bargaining;
    const plain = !usingPackage && !free && !offerOn;
    try {
      // الحمولةُ كما يبنيها `payloadFor` في الرئيسيّة الحاليّة بحجج ورقتها (`requestArgs`)
      const created = await requestRide({
        pickup: draft.pickup,
        dropoff: draft.dropoff,
        vehicle_category: c.category,
        pickup_address: pickupText,
        dropoff_address: draft.noDestination ? null : (draft.dropoffAddress ?? draft.dropoffName),
        gender_preference: c.preference,
        promo_code: plain ? c.applied?.code : undefined,
        share: c.shareReady && !c.forOther && !usingPackage,
        share_gender_confirmed: c.shareReady && c.shareGuarded && !c.forOther && !usingPackage,
        for_other: c.forOther ?? undefined,
        parcel: c.parcel ?? undefined,
        hourly: c.hourly ?? undefined,
        // لا طريقةَ للساعات (محجوزُها هو طريقتُها)، ورحلةُ الباقة بقناة المحفظة
        payment_method: !unconfirmedOn || c.hourlyMode ? undefined : usingPackage ? 'wallet' : c.payMethod?.method,
        negotiation: bargaining && bargain ? { offer: bargain } : undefined,
        use_package: usingPackage ? true : undefined,
        first_ride: free ? true : undefined,
        // **الذي رآه مطبَّقاً هو الذي يُرسل** — وما لا ينطبق يُطلب بلا اسمه
        offer_key: offerOn ? (boardKey ?? undefined) : undefined,
        stops: c.multiStop && !c.hourlyMode ? stops.map((stop) => ({ lat: stop.lat, lng: stop.lng, address: stop.address })) : [],
      });
      play('request');
      choose(null);
      onRequested(created);
    } catch (caught) {
      setRequestError(caught instanceof ApiError ? caught.message : ui.pick('تعذّر إرسال الطلب', 'Impossible d’envoyer la demande'));
      setBlockedByPreference(caught instanceof ApiError && caught.code === 'women_service_unavailable');
      setBlockedByPayment(caught instanceof ApiError && caught.code === 'unconfirmed_payment_blocked');
      // **العرضُ لم يعد له** — يُسأل السعرُ من جديد كاملاً، فلا يطلب على رقمٍ لا يقع
      if (caught instanceof ApiError && (caught.code === 'first_ride_unavailable' || caught.code === 'offer_not_applicable')) setAsked((n) => n + 1);
    } finally {
      setRequesting(false);
    }
  };

  const payLabel = c.payMethod && !c.hourlyMode ? PAYMENT_METHOD_LABEL[c.payMethod.method] : null;
  const fareLine = fare !== null && fare !== '' ? formatMoney(fare, currency ?? undefined) : '';
  const serviceLabel = c.hourlyMode ? tr('اطلب بالساعة') : c.parcelFetch ? tr('اطلب إحضار غرضك') : tr('اطلب توصيل الطرد');
  // ما اختير من «خيارات» يُقرأ على زرّها — فلا يُرسل شيءٌ لا يراه
  const chips = activeChips({ bargain: bargaining, share: c.share && !c.parcelMode, forOther: c.forOther !== null, scheduling: c.scheduling }).map((key) =>
    key === 'bargain' ? tr('تفاوض') : key === 'share' ? tr('مشاركة') : key === 'forOther' ? tr('لـ: {0}', { 0: c.forOther?.name ?? '' }) : tr('موعد'),
  );

  const freeQuote = c.freeOffer !== null && c.freeFare !== null && !bargaining && !c.loading && estimate ? <FirstRideQuote quote={c.freeOffer} fare={c.freeFare} currency={estimate.currency} method={c.hourlyMode ? (c.hourly?.prepay ?? null) : (c.payMethod?.method ?? null)} payer={c.freePayer} bare={freeShown} /> : null;

  return (
    <View style={styles.root} testID="trip-confirm">
      {/* ——— التذكرة */}
      <View style={[styles.ticket, { elevation: elevation.raised }]} testID="trip-ticket">
        <View style={[styles.ticketBack, { borderColor: ui.c.inkBorder }]}>
          <InkSurface id="taxo-ticket" />
        </View>
        <View style={styles.main}>
          <View style={styles.head}>
            <Animated.View
              pointerEvents="none"
              style={[styles.carBox, { opacity: carIn, transform: [{ translateX: carIn.interpolate({ inputRange: [0, 1], outputRange: [ui.direction === 'rtl' ? 40 : -40, 0] }) }] }]}
            >
              {/* الصورةُ تتّجه يساراً في أصلها — تُقلب في العربيّة لتواجه النصّ */}
              <Image source={carImage(car)} style={[styles.car, ui.direction === 'rtl' ? styles.flip : null]} resizeMode="contain" accessibilityIgnoresInvertColors />
            </Animated.View>
            <View style={styles.headText}>
              <View style={styles.nameRow}>
                <Txt color="#FFFFFF" numberOfLines={1} style={styles.name} testID="trip-category">
                  {name}
                </Txt>
                {face?.seats ? (
                  <View style={styles.seat} accessibilityLabel={ui.pick(`${face.seats} مقاعد`, `${face.seats} places`)}>
                    <LineIcon name="account" size={11} color="#FFFFFF" filled />
                    <Txt color="#FFFFFF" style={styles.seatText}>
                      {String(face.seats)}
                    </Txt>
                  </View>
                ) : null}
              </View>
              {minutes !== null ? (
                <Txt color="rgba(255,255,255,0.74)" numberOfLines={1} style={styles.sub} testID="trip-eta">
                  {ui.pick(`يصل خلال ${minutes} د`, `Arrive dans ${minutes} min`)}
                </Txt>
              ) : null}
            </View>
          </View>
          {/* الطردُ والساعاتُ بفئةٍ واحدة — لا مقطعَ فئات */}
          {categories.length > 1 && !special ? (
            <View style={styles.seg} accessibilityRole="tablist">
              {categories.map((key: VehicleCategory) => {
                const on = key === c.category;
                const label = VEHICLE_LABEL[key] ?? country?.ride_categories.find((entry) => entry.key === key)?.name ?? key;
                return (
                  <Press
                    key={key}
                    testID={`trip-cat-${key}`}
                    role="tab"
                    selected={on}
                    onPress={() => c.setCategory(key)}
                    label={label}
                    outerStyle={styles.grow}
                    style={[styles.segItem, on ? [styles.segOn, { backgroundColor: ui.c.brand }] : null]}
                  >
                    <Txt color={on ? ui.c.onBrand : 'rgba(255,255,255,0.8)'} numberOfLines={1} adjustsFontSizeToFit style={styles.segText}>
                      {label}
                    </Txt>
                  </Press>
                );
              })}
            </View>
          ) : null}
        </View>
        <Dashes color="rgba(255,255,255,0.26)" />
        <View style={styles.stub}>
          {priced ? (
            <>
              <Txt color="#FFFFFF" numberOfLines={1} adjustsFontSizeToFit style={styles.price} testID="trip-fare">
                {formatAmount(fare, currency)}
              </Txt>
              <Txt color="rgba(255,255,255,0.8)" style={styles.currency}>
                {currencyLabel(currency)}
              </Txt>
            </>
          ) : c.error ? (
            <LineIcon name="alert" size={24} color="#FFB48F" />
          ) : (
            <Skeleton height={30} width={64} />
          )}
          {payLabel ? (
            <Press testID="trip-pay" onPress={() => c.setPickingPay(true)} label={ui.pick(`طريقة الدفع: ${payLabel}`, `Paiement : ${payLabel}`)} style={styles.pay}>
              <LineIcon name="cash" size={13} color="#FFFFFF" />
              <Txt color="#FFFFFF" numberOfLines={1} style={styles.payText}>
                {payLabel}
              </Txt>
            </Press>
          ) : null}
        </View>
        {/* ثلمتا التذكرة عند طرفَي الخطّ المتقطّع — بلون أرض الشاشة */}
        <View style={[styles.notch, styles.notchTop, { backgroundColor: ui.c.ground }]} pointerEvents="none" />
        <View style={[styles.notch, styles.notchBottom, { backgroundColor: ui.c.ground }]} pointerEvents="none" />
      </View>

      {/* **كم تدفع TAXO وكم يدفع هو — قبل الطلب** — وفي الطرد وبالساعة فوق الزرّ مباشرة: كتلتُهما تدفعها إلى أعلى فلا تُرى (هواوي، 2283) */}
      {!c.scheduling && !bargaining && !usingPackage && (chosen !== null || freeShown) ? (
        <View style={styles.offerBar}>
          {/* **ويبقى العرضُ ظاهراً ويُغيَّر ويُزال من هنا** */}
          {boardKey !== null || !freeShown ? (
            <OfferBar onChange={() => setPickingOffer(true)} />
          ) : (
            <OfferBar name={tr('رحلة مجانية علينا')} worth={c.freeOffer?.max_amount ? offerWords.upTo(formatMoney(c.freeOffer.max_amount, currency ?? undefined)) : undefined} onChange={() => setPickingOffer(true)} />
          )}
        </View>
      ) : null}
      {verdict && estimate && offerFare !== null ? (
        <ChosenQuote verdict={verdict} fare={offerFare} due={offerDue} currency={estimate.currency} onOther={choose} onFree={(c.shareReady ? estimate.first_ride_share : estimate.first_ride) ? () => choose(null) : undefined} />
      ) : null}
      {special ? null : freeQuote}
      <OfferPicker open={pickingOffer} onClose={() => setPickingOffer(false)} currency={currency ?? undefined} selected={boardKey ?? (freeShown ? FREE_RIDE : null)} onPick={(next) => {
          choose(next.key === FREE_RIDE ? null : next);
          if (next.key === RIDE_FOR_OTHER && c.forOther === null) setForOtherOpen(true);
        }} onNone={remove} />
      {c.error ? (
        <>
          <Txt color={ui.c.danger} style={styles.note} testID="trip-fare-error">
            {c.error}
          </Txt>
          <Button testID="trip-fare-retry" label={tr('أعد المحاولة')} kind="soft" size="md" busy={c.loading} disabled={c.loading} onPress={() => setAsked((n) => n + 1)} />
        </>
      ) : null}
      {c.walletNote ? (
        <Txt color={ui.c.warning} style={styles.note} testID="trip-wallet-note">
          {c.walletNote}
        </Txt>
      ) : null}
      {c.applied ? (
        <Txt color={ui.c.accentText} style={styles.note} testID="trip-promo-applied">
          {/* **خصمٌ يُحسم عند القبول يُقال قبله** — والسعرُ المعروضُ كاملٌ فلا يرتفع بعد الطلب */}
          {`${ui.pick(`طُبّق الرمز ${c.applied.code}`, `Code ${c.applied.code} appliqué`)}${c.applied.on_accept ? ` · ${tr('خصم')} ${formatMoney(c.applied.discount, c.applied.currency)} ${tr('عند قبول كابتنٍ مشارك')}` : ''}`}
        </Txt>
      ) : null}

      {/* ——— ما داخلَ السعر يُقال قبل الطلب ولا يُجمع إليه (§14): المطار · الطرد · الوعرة · الليلُ والذروةُ والطقس */}
      {!c.loading && estimate ? <Included estimate={estimate} airport={app.feature('airport_enabled')} parcel={c.parcelMode} fetch={c.parcelFetch} /> : null}
      {estimate?.offer_floor_note && !bargaining && c.freeOffer === null && verdict === null ? (
        <Txt color={ui.c.muted} style={styles.note} testID="trip-floor-note">
          {estimate.offer_floor_note}
        </Txt>
      ) : null}

      {/* الانطلاق — عنوانُه و«تغيير» */}
      <View style={[styles.from, { backgroundColor: ui.c.surface, elevation: elevation.card }]} testID="trip-from">
        <LineIcon name="locate" size={17} color={ui.c.accent} />
        <Txt numberOfLines={1} style={styles.fromText}>
          {`${tr('من')} · ${oneLine(pickupText) || tr('نقطة الانطلاق المحددة')}`}
        </Txt>
        <Press testID="trip-from-change" onPress={onEditPickup} label={`${tr('نقطة الانطلاق')} — ${tr('تغيير')}`} style={styles.fromChange}>
          <Txt color={ui.c.accentText} style={styles.optionText}>
            {tr('تغيير')}
          </Txt>
        </Press>
      </View>
      {/* **نقطةُ التقاطٍ أسهل** — الراكبُ يقبلها أو يُبقي دبّوسه، و«أبقِ دبّوسي» يُسكتها لذلك الدبّوس وحدَه */}
      {hint.suggestion ? (
        <View style={[styles.hint, { backgroundColor: ui.c.surface, borderColor: ui.c.line }]} accessibilityLabel={tr('نقطة التقاط أسهل')} testID="trip-pickup-hint">
          <Txt v="label" color={ui.c.text}>
            {hintName
              ? tr('نقطة التقاط أسهل: «{name}» على بُعد {m} م', { name: hintName, m: digits(hint.suggestion.distance_m) })
              : tr('يلتقي الركّابُ عادةً على بُعد {m} م من دبّوسك', { m: digits(hint.suggestion.distance_m) })}
          </Txt>
          <View style={styles.hintRow}>
            <Chip
              testID="trip-pickup-hint-use"
              label={tr('استعملها')}
              selected
              onPress={() => {
                const chosen = hint.suggestion;
                if (chosen) onDraft({ ...draft, pickup: { lat: chosen.lat, lng: chosen.lng }, pickupName: hintName ?? tr('نقطة الالتقاط المقترحة') });
              }}
            />
            <Chip testID="trip-pickup-hint-keep" label={tr('أبقِ دبّوسي')} onPress={hint.keep} />
          </View>
        </View>
      ) : null}
      {c.multiStop && !c.hourlyMode ? <StopsList c={c} stops={stops} onChange={(next) => onDraft({ ...draft, stops: next })} /> : null}
      {c.hourlyMode && c.hourly && c.setHourly ? <HourlyBlock estimate={estimate} draft={c.hourly} currency={currency} onChange={c.setHourly} /> : null}

      {c.parcelMode ? (
        <Press testID="trip-parcel" onPress={() => setParcelOpen(true)} label={c.parcelFetch ? tr('بيانات الغرض') : tr('بيانات الطرد')} style={[styles.from, styles.parcel, { backgroundColor: ui.c.surface, elevation: elevation.card }]}>
          <LineIcon name="empty" size={18} color={ui.c.accent} />
          <Txt numberOfLines={2} style={styles.fromText}>
            {c.parcel
              ? c.parcelFetch
                ? tr('من: {0} · {1}', { 0: c.parcel.recipient_name, 1: c.parcel.item ?? '' })
                : tr('إلى: {0}', { 0: c.parcel.recipient_name })
              : c.parcelFetch
                ? tr('اقرأ الشروط، واكتب الغرضَ ومن يسلّمه للكابتن.')
                : tr('اقرأ الشروط، واكتب المستلمَ ومن يدفع.')}
          </Txt>
          <LineIcon name="edit" size={17} color={ui.c.muted} />
        </Press>
      ) : null}

      {estimate?.package && !c.loading && !special && !c.scheduling && !c.forOther ? <PackageRow estimate={estimate} on={usingPackage} onChange={setPackageOn} /> : null}

      {/* ——— الخيارات: ما هو حيٌّ في سوقه وحدَه — والمطفأُ لا يُرسم */}
      {c.scheduling ? null : (
        <View style={styles.options}>
          <Press
            testID="trip-options"
            onPress={() => setOptionsOpen(true)}
            label={tr('خيارات')}
            outerStyle={styles.chipOuter}
            style={[styles.option, { backgroundColor: ui.c.surface, borderColor: chips.length > 0 ? ui.c.text : 'transparent', elevation: elevation.card }]}
          >
            <LineIcon name="plus" size={15} color={ui.c.text} />
            <Txt numberOfLines={1} style={styles.optionText}>
              {chips.length > 0 ? `${tr('خيارات')} · ${chips.join(' · ')}` : tr('خيارات')}
            </Txt>
          </Press>
          {c.multiStop && !c.hourlyMode && stops.length < MAX_STOPS ? (
            <Press
              testID="trip-add-stop"
              onPress={onAddStop}
              label={tr('إضافة محطة')}
              outerStyle={styles.chipOuter}
              style={[styles.option, { backgroundColor: ui.c.surface, borderColor: 'transparent', elevation: elevation.card }]}
            >
              <LineIcon name="pin" size={16} color={ui.c.text} />
              <Txt numberOfLines={1} style={styles.optionText}>
                {tr('إضافة محطة')}
              </Txt>
            </Press>
          ) : null}
          {c.women.available ? (
            <Press
              testID="trip-women"
              role="switch"
              checked={women}
              onPress={() => c.setPreference(women ? 'any' : 'female')}
              label={ui.pick('كابتن سيّدة', 'Conductrice')}
              outerStyle={styles.chipOuter}
              style={[styles.option, { backgroundColor: ui.c.surface, borderColor: women ? ui.c.text : 'transparent', elevation: elevation.card }]}
            >
              <Txt numberOfLines={1} style={styles.optionText}>
                {ui.pick('كابتن سيّدة', 'Conductrice')}
              </Txt>
            </Press>
          ) : null}
          {c.promoEnabled && !bargaining && c.freeOffer === null && boardKey === null ? (
            <Press
              testID="trip-offers"
              onPress={() => setPickingOffer(true)}
              label={offerWords.pickTitle()}
              outerStyle={styles.chipOuter}
              style={[styles.option, { backgroundColor: ui.c.surface, borderColor: 'transparent', elevation: elevation.card }]}
            >
              <LineIcon name="offers" size={16} color={ui.c.text} />
              <Txt numberOfLines={1} style={styles.optionText}>
                {tr('عروضي')}
              </Txt>
            </Press>
          ) : null}
          {c.promoEnabled && !bargaining && c.freeOffer === null && boardKey === null ? (
            <Press
              testID="trip-promo"
              onPress={() => c.setCouponOpen(true)}
              label={ui.pick('رمز العرض', 'Code promo')}
              outerStyle={styles.chipOuter}
              style={[styles.option, { backgroundColor: ui.c.surface, borderColor: c.applied ? ui.c.text : 'transparent', elevation: elevation.card }]}
            >
              <LineIcon name="offers" size={16} color={ui.c.text} />
              <Txt numberOfLines={1} style={styles.optionText}>
                {c.applied ? c.applied.code : ui.pick('رمز العرض', 'Code promo')}
              </Txt>
            </Press>
          ) : null}
        </View>
      )}
      {women && c.preferenceNote ? (
        <Txt color={ui.c.muted} style={styles.note} testID="trip-preference-note">
          {c.preferenceNote}
        </Txt>
      ) : null}

      {requestError ? (
        <View style={[styles.errorBox, { backgroundColor: ui.c.dangerSoft }]} testID="trip-request-error" accessibilityRole="alert">
          <Txt color={ui.c.danger} style={styles.errorText}>
            {requestError}
          </Txt>
          {blockedByPreference ? (
            <Button
              testID="trip-any-captain"
              label={ui.pick('اطلب أيَّ كابتن', 'Demander n’importe quel chauffeur')}
              kind="ghost"
              size="md"
              onPress={() => {
                c.setPreference('any');
                setRequestError(null);
                setBlockedByPreference(false);
              }}
            />
          ) : null}
          {/* ٤٠٢ `unconfirmed_payment_blocked` — نصُّ التطبيق الحاليّ وزرُّه: من مُنع يعرف ما يفعله في ضغطة */}
          {blockedByPayment ? (
            <>
              <Txt color={ui.c.muted} style={styles.note}>
                {tr('يُرفع المنعُ فورَ أن تُقِرّ بالتسليم أو تدفع أو تبدّل طريقة الدفع.')}
              </Txt>
              <Button testID="trip-open-unconfirmed" label={tr('افتح ما ينتظر تأكيدك')} kind="ghost" size="md" busy={openingDue} onPress={openDue} />
            </>
          ) : null}
        </View>
      ) : null}

      {blocked ? (
        <Txt color={ui.c.danger} style={styles.note} testID="trip-service-off">
          {c.parcelUnavailable ? (c.parcelFetch ? tr('«أحضر غرضي» غيرُ متاحةٍ في بلدك الآن.') : tr('الطرد غيرُ متاحٍ في بلدك الآن.')) : tr('الرحلةُ بالساعة غيرُ متاحةٍ في بلدك الآن.')}
        </Txt>
      ) : null}
      {c.hourlyMode ? (
        <Txt color={ui.c.muted} style={styles.note}>
          {fees
            ? tr('ما زاد على الساعات أو كيلومتراتها يُحسب في النهاية بالتعرفة العاديّة. وإلغاؤك بعد وصول الكابتن يُحتسب عليه رسمُ إلغاءٍ من سعر الساعة.')
            : ui.pick('ما زاد على الساعات أو كيلومتراتها يُحسب في النهاية بالتعرفة العاديّة.', 'Ce qui dépasse les heures ou leurs kilomètres est compté à la fin au tarif normal.')}
        </Txt>
      ) : null}

      {special && !parcelPending ? freeQuote : null}
      {/* **طردٌ بلا مستلمٍ يفتح ورقتَه** لا طلباً ترفضه الخلفية — والزرُّ يقول ذلك باسمه */}
      {parcelPending ? (
        <View style={styles.orderBar}>
          <Button testID="trip-parcel-fill" label={c.parcelFetch ? tr('أكمل بيانات الغرض') : tr('أكمل بيانات الطرد')} kind="primary" size="lg" disabled={c.parcelUnavailable} onPress={() => setParcelOpen(true)} />
        </View>
      ) : (
      <View style={styles.orderBar}>
        <OrderBar
          slideLabel={women ? ui.pick('اسحبي لطلب كابتنة', 'Glissez pour une conductrice') : special && c.freeOffer !== null && estimate ? `${serviceLabel} · ${tr('تدفع أنت')} ${formatMoney(c.freeOffer.due_amount, estimate.currency)}` : special ? serviceLabel : c.freeOffer !== null && !bargaining && estimate ? firstRideCta(c.freeOffer, estimate.currency) : ui.pick(`اسحب لطلب ${name}`, `Glissez pour ${name}`)}
          askLine={`${c.hourlyMode && c.hourly ? hoursLabel(c.hourly.hours) : name} · ${fareLine}`}
          spoken={special ? serviceLabel : ui.pick(`اطلب ${name}`, `Commander ${name}`)}
          car={car}
          disabled={!priced}
          busy={requesting}
          onOrder={order}
        />
      </View>
      )}

      <OptionsSheet
        open={optionsOpen}
        c={c}
        bargain={bargain}
        bargainOffered={bargainOffered}
        onBargain={setBargain}
        scheduling={booking}
        scheduleError={bookError}
        onSchedule={() => void book()}
        onForOther={() => {
          setOptionsOpen(false);
          setForOtherOpen(true);
        }}
        onClose={() => {
          // خرج بلا تثبيت: التذكرةُ تعود طلباً الآن
          c.setScheduling(false);
          setOptionsOpen(false);
        }}
      />
      <ForOtherSheet
        open={forOtherOpen && c.forOtherOffered}
        initial={c.forOther}
        requesterPayable={c.requesterPayable}
        onSave={(next) => {
          c.setForOther(next);
          setForOtherOpen(false);
        }}
        onClose={() => setForOtherOpen(false)}
      />
      <ParcelSheet
        open={parcelOpen && c.parcelMode}
        terms={c.loading ? null : (estimate?.parcel_terms ?? null)}
        failed={!c.loading && c.error !== null}
        initial={c.parcel}
        fetch={c.parcelFetch}
        summary={{ from: oneLine(pickupText) || tr('نقطة الانطلاق المحددة'), to: oneLine(draft.dropoffAddress ?? draft.dropoffName) || tr('الوجهة المحددة'), fare: c.shownFare === null ? null : formatMoney(c.shownFare, currency ?? undefined), payment: payLabel }}
        onSave={(next) => {
          c.setParcel?.(next);
          setParcelOpen(false);
        }}
        onClose={() => setParcelOpen(false)}
      />

      {/* ——— طريقةُ الدفع: قنواتُ دولته الحيّةُ وحدَها */}
      <Sheet open={c.pickingPay} onClose={() => c.setPickingPay(false)} title={ui.pick('طريقة الدفع', 'Mode de paiement')} testID="trip-pay-sheet">
        <View style={styles.sheetList}>
          {c.channels.map((channel) => {
            const on = channel.method === c.payMethod?.method;
            return (
              <Press
                key={channel.method}
                testID={`trip-pay-${channel.method}`}
                selected={on}
                onPress={() => {
                  c.choose(channel.method);
                  c.setPickingPay(false);
                }}
                label={PAYMENT_METHOD_LABEL[channel.method]}
                style={[styles.sheetRow, { backgroundColor: ui.c.sunken, borderColor: on ? ui.c.accent : 'transparent' }]}
              >
                <View style={styles.sheetRowText}>
                  <Txt v="title" numberOfLines={1}>
                    {PAYMENT_METHOD_LABEL[channel.method]}
                  </Txt>
                  <Txt v="label" color={ui.c.muted} numberOfLines={1}>
                    {channel.method === 'wallet' && c.balance !== null ? `${channel.hint} · ${formatMoney(c.balance, currency ?? undefined)}` : channel.hint}
                  </Txt>
                </View>
                {on ? <LineIcon name="check" size={20} color={ui.c.accent} /> : null}
              </Press>
            );
          })}
        </View>
      </Sheet>

      {/* ——— رمزُ العرض: الخادمُ يتحقّق ويحسب الخصم، والشاشةُ تعرض ما ردّه */}
      <Sheet open={c.couponOpen} onClose={() => c.setCouponOpen(false)} title={ui.pick('رمز العرض', 'Code promo')} testID="trip-promo-sheet">
        <View style={styles.sheetList}>
          <Field
            testID="trip-promo-input"
            label={ui.pick('الرمز', 'Code')}
            value={c.couponInput}
            onChangeText={c.setCouponInput}
            autoCapitalize="characters"
            autoCorrect={false}
            error={c.couponError ?? undefined}
          />
          <Button testID="trip-promo-apply" label={ui.pick('طبّق', 'Appliquer')} kind="primary" size="md" busy={c.checking} disabled={c.couponInput.trim().length === 0 || !estimate} onPress={c.apply} />
          {c.applied ? (
            <Button
              testID="trip-promo-clear"
              label={ui.pick('أزل الرمز', 'Retirer le code')}
              kind="ghost"
              size="md"
              onPress={() => {
                c.setApplied(null);
                c.setCouponOpen(false);
              }}
            />
          ) : null}
        </View>
      </Sheet>
    </View>
  );
}

/** «0.500» ⇐ «0.5» — كتابةُ الكيلومترات كما تكتبها الورقةُ الحاليّة */
function shortKm(value: string): string {
  return digits(value.includes('.') ? value.replace(/0+$/, '').replace(/\.$/, '') : value);
}

/** **ما يشمله السعرُ** بسببه ومبلغه — كما تكتبه ورقةُ الطلب الحاليّة، ولا يُجمع إليه شيء */
function Included({ estimate, airport, parcel, fetch }: { estimate: RideEstimate; airport: boolean; parcel: boolean; fetch: boolean }) {
  const ui = useUi();
  const lines: string[] = [];
  if (estimate.minimum_fare_applied) lines.push(tr('طُبِّق الحد الأدنى للأجرة'));
  if (airport && estimate.airport_fee) lines.push(`${tr('يشمل رسمَ المطار')} ${formatMoney(estimate.airport_fee, estimate.currency)} ${tr('للكابتن')}`);
  if (estimate.rugged_fee) lines.push(`${tr('يشمل تسعيرة المناطق الوعرة')} ${formatMoney(estimate.rugged_fee, estimate.currency)}`);
  if (estimate.surcharge_fee && estimate.surcharge_labels?.length) lines.push(`${tr('يشمل')} ${estimate.surcharge_labels.join(' · ')} ${formatMoney(estimate.surcharge_fee, estimate.currency)}`);
  if (parcel && estimate.parcel_fee) lines.push(`${tr('يشمل رسمَ')} ${fetch ? tr('التوصيل') : tr('الطرد')} ${formatMoney(estimate.parcel_fee, estimate.currency)} ${tr('للكابتن')}`);
  return (
    <>
      {lines.map((line) => (
        <Txt key={line} color={ui.c.muted} style={styles.note} testID="trip-included">
          {line}
        </Txt>
      ))}
    </>
  );
}

/** **«الدفع من باقة الكيلومترات»** — الخلفيةُ تقول أتصلح وكم تخصم وكم يبقى (`PackageOptionT2`) */
function PackageRow({ estimate, on, onChange }: { estimate: RideEstimate; on: boolean; onChange: (next: boolean) => void }) {
  const ui = useUi();
  const quote = estimate.package;
  if (!quote) return null;
  if (quote.eligible) {
    return (
      <View style={styles.packageRow}>
        <Check
          testID="trip-package"
          on={on}
          text={tr('الدفع من باقة الكيلومترات')}
          body={tr('تخصم {0} كم · يبقى {1} كم', { 0: shortKm(quote.km_needed), 1: shortKm(String(Math.max(0, Number(quote.km_left) - Number(quote.km_needed)))) })}
          onPress={() => onChange(!on)}
        />
      </View>
    );
  }
  const paid = formatMoney(estimate.estimated_fare, estimate.currency);
  const text =
    quote.reason === 'insufficient'
      ? `${tr('رصيدُ باقتك لا يكفي هذه الرحلة')} · ${tr('تحتاج {0} كم ومعك {1} كم.', { 0: shortKm(quote.km_needed), 1: shortKm(quote.km_left) })}`
      : quote.reason === 'too_long'
        ? tr('الباقةُ للرحلات حتى {0} كم. تُطلب هذه رحلةً عاديّةً مدفوعة · نحو {1}', { 0: shortKm(quote.max_trip_km), 1: paid })
        : null;
  return text ? (
    <Txt color={ui.c.muted} style={styles.note} testID="trip-package-note">
      {text}
    </Txt>
  ) : null;
}

const styles = StyleSheet.create({
  offerBar: { marginTop: space.lg },
  hint: { marginTop: 10, borderRadius: radius.field, borderWidth: 1, padding: space.lg, gap: space.md },
  hintRow: { flexDirection: 'row', gap: space.md },
  root: { gap: 0 },
  from: { marginTop: 10, minHeight: 46, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14 },
  fromText: { flex: 1, fontFamily: fonts.semibold, fontSize: 13, lineHeight: 19 },
  fromChange: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  parcel: { minHeight: 54 },
  packageRow: { marginTop: 10 },
  chipOuter: { flexGrow: 1, flexBasis: '46%' },
  grow: { flex: 1 },
  flip: { transform: [{ scaleX: -1 }] },
  // `.tk{border-radius:28;margin-top:20}` — السيّارةُ تعلو حافّتَه فلا يُقصّ هو؛ خلفيّتُه وحدَها تُقصّ بزاويته
  ticket: { marginTop: 20, borderRadius: 28, flexDirection: 'row' },
  ticketBack: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 28, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  // `.tkm{padding:12 14 14;gap:10}`
  main: { flex: 1, minWidth: 0, paddingTop: 12, paddingHorizontal: 14, paddingBottom: 14, gap: 10 },
  // `.tkh{gap:8;min-height:54}` و`.tkc{width:116;height:66;margin-top:-30}`
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 54 },
  carBox: { width: 116, height: 66, marginTop: -30, flexShrink: 1, minWidth: 78 },
  car: { width: '100%', height: '100%' },
  headText: { flexGrow: 1, flexShrink: 0, minWidth: 0, gap: 3 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 23 },
  // `.seat{height:20;padding:0 7;radius:10;background:rgba(255,255,255,.14);font:11/600}`
  seat: { height: 20, paddingHorizontal: 7, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.14)', flexDirection: 'row', alignItems: 'center', gap: 3 },
  seatText: { fontFamily: fonts.semibold, fontSize: 11, lineHeight: 15 },
  sub: { fontFamily: fonts.medium, fontSize: 11.5, lineHeight: 16 },
  // `.seg{gap:6;padding:4;radius:17;background:rgba(255,255,255,.1)}` و`.sg{height:36;radius:13;font:12.5/700}`
  seg: { flexDirection: 'row', gap: 6, padding: 4, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.1)' },
  segItem: { height: 36, borderRadius: 13, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  segOn: {  },
  segText: { fontFamily: fonts.bold, fontSize: 12.5, lineHeight: 18 },
  // `.stub{width:98;gap:2;padding:10 4}` · `.stp{font-size:25}` · `.stc{11.5/600}` · `.stw{margin-top:6;height:24;padding:0 9;radius:12}`
  stub: { width: 98, alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 10, paddingHorizontal: 4 },
  price: { fontFamily: fonts.num, fontSize: 25, lineHeight: 31 },
  currency: { fontFamily: fonts.semibold, fontSize: 11.5, lineHeight: 16 },
  pay: { marginTop: 6, height: 24, paddingHorizontal: 9, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.12)', flexDirection: 'row', alignItems: 'center', gap: 4 },
  payText: { fontFamily: fonts.semibold, fontSize: 11, lineHeight: 15 },
  notch: { position: 'absolute', end: 98 - 7, width: 16, height: 16, borderRadius: 8 },
  notchTop: { top: -8 },
  notchBottom: { bottom: -8 },
  note: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 17, marginTop: 8, paddingHorizontal: 4 },
  // `.ops{gap:8;margin-top:10}` و`.op{height:44;radius:15;font:12.5/600}` — المختارُ بحافّةٍ بلون النصّ (`.op.on`)
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  option: { height: 44, borderRadius: 15, borderWidth: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 8 },
  optionText: { fontFamily: fonts.semibold, fontSize: 12.5, lineHeight: 18 },
  errorBox: { marginTop: 10, borderRadius: radius.field, padding: space.lg, gap: space.md },
  errorText: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 19 },
  orderBar: { marginTop: 10 },
  sheetList: { gap: space.md, paddingBottom: space.md },
  sheetRow: { minHeight: 60, borderRadius: radius.field, borderWidth: 2, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.xl, paddingVertical: space.md },
  sheetRowText: { flex: 1, minWidth: 0 },
});
