/** **الرئيسيةُ ورحلتُها في TAXO 2.0** — C04 الرئيسية · C05 طلبٌ وارد · C06 الطريقُ إلى الراكب · C07 أثناء الرحلة ·
 * C08 التحصيل (الليليُّ المرسوم وحدَه — §٦١-د؛ والفاتحُ بالشاشة القائمة كما هي، `ByTheme` في `App.tsx`).
 *
 * **المنطقُ كلُّه من `useHomeScreen`** (`screens/Home.tsx`): المقبسُ والعرضُ والرحلةُ وانتقالاتُها وخطُّها وتعليمتُها
 * ووصولُها المتوقَّع وما بعد الإنهاء — **فلا يقرّر هذا الملفُّ شيئاً ولا يكتب حالاً**؛ يرسم. **والأفعالُ نداءاتُ الشاشة
 * القائمة بحرفها** (القبولُ والرفضُ والانتقالاتُ والوقفةُ والمحطةُ والإلغاء) — منسوخةً من سطور JSX هناك لأنها مكتوبةٌ فيها.
 *
 * **والخريطةُ عقدةٌ واحدةٌ في الأطوار كلِّها** — بطاقةً في الخمول وإطاراً أعلى الشاشة في الطلب والرحلة: **موضعُها في الشجرة
 * ثابتٌ ويتبدّل صنفُها** (قاعدةُ `MapCard`)، فلا يُبنى `mapbox-gl` من جديدٍ بين الرئيسية والرحلة.
 *
 * ## C04 — ما رسمته اللوحةُ ولا مصدرَ له لا يُرسم مكانَه شيء (§٦١-د/د)
 *
 * - **«6:20 ساعة» بُنيت** (§٦٢-ج/٣٧، ٢٠٢٦-١٠-٠٧): `earnings.online_minutes` لليوم، **ولا تُرسم حيث مفتاحُها مطفأ**. («9 رحلات» و«4.92»:
 *   `completed_rides` · `rating_avg`.)
 * - **«خريطة الطلب» ومناطقُها** («عبدون ×1.4» · «الأقرب لك: عبدون ×1.4 · 2.3 كم»): لا خريطةَ طلبٍ ولا مضاعِفَ سعرٍ في النظام
 *   (التسعيرُ المتحرّك «لا يُبنى الآن»). **وموضعُ الشارة صار «توسيع»** — ميزةُ البطاقة القائمة (قرارُ المالك 2026-08-30) بلغة الشارة.
 *   **وفي موضع «الأقرب لك» تحت «متصل» سطرُ «الطلب مرتفع حولك الآن»** (§٦٢-ج/٤٣) — من عدِّ ما طُلب حوله لا من خريطة (`useDemandHigh`).
 * - **«الكل» ونقطةُ «الوثائق» بُنيتا** (§٦٢-ج/٤٣، `ServicesT2`): ستُّ بلاطاتٍ هنا ما يعمل منها أوّلاً، و«الكل» حين تزيد؛ والنقطةُ على
 *   بلاطة المركبة ووثائقها حين تحتاج وثائقُه فعلاً. **وأيقوناتُ البلاطات الستّ المرسومة صارت في قائمة اللوحة** والجسرِ والخطّ.
 * - **«أرباح اليوم»** ⇐ **«صافي اليوم»**: الرقمُ صافي ما دخل المحفظة (`earnings.net`) — الكاشُ وكليك خارجه، كما قيل في C09.
 *
 * ## وما في الرئيسية القائمة ولم يُرسم — باقٍ بلغة اللوحة
 *
 * تفضيلُ جنس الركّاب · تحذيرُ الأذونات · الخطأ · «رقمُك قيد التحقق» · اللافتاتُ وعرضُ الاشتراك · سطرُ الاشتراك و«جدّد» ·
 * المركبةُ وبابُها · **«توسيع» الخريطة** · حالُ الاتصال بأطواره («جارٍ الاتصال…» · «بانتظار إشارة الموقع» · «نفتح الطلب…»).
 * **ومبدّلُ السِمة في «الإعدادات» الليلية** (C15 · «المظهر») و**نسبةُ العمولة في «الأرباح»** (C09) — نُزعا من الرأس ولم يضيعا.
 *
 * ## CW2 · CW3 — الوضعُ النسائيّ والطلبُ النسائيّ (§٦٢-ج/٢٣ — `WomenRideT2.tsx`، وما لم يُبنَ منهما بعلّته هناك)
 *
 * كبتنةٌ اختارت «الراكبات فقط»: «وضع نسائي» في الرأس، والحرفُ بالبرقوق، و«متصلة — طلبات الراكبات فقط» في الحبّة **مكانَ** شريط
 * التفضيل — **والاستقبالُ هو هو**.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { RateCardHost } from "@/components/RateCard";
import { FounderGiftCard } from "@/components/skins/FounderGiftCard";
import { GiftShortcut } from "@/components/GiftShortcut";
import { countryCenter } from "@/lib/country-center";
import type { NavigateFunction } from "react-router-dom";

import {
  acceptRide,
  arriveAtStop,
  beginPause,
  cancelRide,
  counterFare,
  declineRide,
  refuseParcel,
  resumeFromStop,
  resumePause,
} from "@/api/endpoints";
import type { Coordinates, Currency, MyProgress, MySubscription, ServiceTile } from "@/api/types";
import { CliqTransferSheet } from "@/components/CliqTransferSheet";
import { useMapExpand } from "@/components/home/MapCard";
import { PromoBanners } from "@/components/home/PromoBanners";
import { AD_BOARD_SKIN } from "@/components/home/AdBoard";
import { MapView } from "@/components/map/MapView";
import { PermissionNotice } from "@/components/PermissionNotice";
import { LocationHelpNotice } from "@/components/LocationHelpNotice";
import { useLocationGate } from "@/lib/location-gate";
import { BecomeRiderButton } from "@/components/t2/BecomeButton";
import { PhonePendingNotice } from "@/components/PhonePendingNotice";
import {
  UNCONFIRMED_FLAG,
  useCaptainUnconfirmed,
  useDemandHigh,
  useDocumentsAttention,
} from "@/lib/attention";
import { useFeature } from "@/lib/config";
import { essentialsOff, readPermissions, type PermissionKey } from "@/lib/permissions-center";
import { AddWidgetCard } from "@/components/t2/AddWidgetCard";
import { CliqAliasCard } from "@/components/t2/CliqAliasCard";
import { useDriver } from "@/lib/driver";
import { MyAvatarFace } from "@/lib/my-photo";
import { useDriverLauncher, setRideActive, setRideLine, setBubbleDemand } from "@/lib/launcher";
import { rideNoticeLine } from "@/lib/ride-notice";
import { useHaptics } from "@/lib/haptics";
import { useNativeFlags } from "@/lib/native-flags";
import { useDeviceSignals } from "@/lib/device-signals";
import { useKeepAwake } from "@/lib/secure-screen";
import { setTrafficLayer, trafficLayer } from "@/lib/driving-prefs";
import type { HeatPoint } from "@/lib/heat-layer";
import { clearDestination, getDestination, getHeatmap, setDestination, type DriverDestination } from "@/api/endpoints";
import { SEARCH_V2_FLAG } from "@/lib/place-search";
import { DestinationSearchT2 } from "@/screens/t2/DestinationSearchT2";
import { metersBetween } from "@/lib/eta";
import { openIn } from "@/lib/external-maps";
import { reversePlace, type PlaceReading } from "@/lib/geocode";
import {
  useCommuteEntry,
  useGuaranteeEntry,
  useIntercityEntry,
  type CommuteEntry,
  type GuaranteeEntry,
  type IntercityEntry,
} from "@/lib/guarantees";
import { isActive } from "@/lib/ride";
import { useTheme } from "@/lib/theme";
import { CATEGORY_LABEL, CURRENCY_LABEL, PREFERENCE_LABEL } from "@/lib/rideFormat";
import { DISPLAY_LOCALE, digits, formatAmount, isZeroAmount, ratedAverage } from "@/lib/utils";
import { useHomeScreen } from "@/screens/Home";
import { LEVEL_LABEL } from "@/screens/Missions";
import { CollectT2Screen } from "@/screens/t2/CollectT2";
import { OfferT2 } from "@/screens/t2/OfferT2";
import { RideT2 } from "@/screens/t2/RideT2";
import { HOME_TILES, ServiceGrid, homeTiles, useHomeServices } from "@/screens/t2/ServicesT2";
import { readUsage } from "@/lib/service-usage";
import { UnconfirmedHomeNoteT2 } from "@/screens/t2/UnconfirmedT2";
import { WomenModeChipT2, isWomenMode, womenGoText } from "@/screens/t2/WomenRideT2";
import { useRide } from "@/lib/ride";
import { Icon, Wordmark } from "@/taxo2";
import { YourCarT2 } from "@/screens/t2/YourCarT2";
import { CommitmentCardT2, useCommitment } from "@/screens/t2/CommitmentT2";
import { LaunchCampaignT2 } from "@/screens/t2/LaunchT2";
import { SubscriptionCardT2 } from "@/screens/t2/SubscriptionCardT2";
import { RoadReportButton } from "@/components/map/RoadReportButton";

import { countBookings, countCommutes, countRides, hoursClock } from "./count";

import "./t2.css";
import "./ride.css";
import "./guarantees.css"; import { tr } from "@/lib/i18n";
import { useBackLayer } from "@/lib/back-layers";
import { useBubbleBridge } from "@/lib/bubble-bridge";
import { useComms } from "@/lib/comms";
import { openEmergency } from "@/components/ride/EmergencyT2";
import { maybeAskForReview, noteCompletedRide } from "@/lib/in-app-review";


/** **الإذنان الحرجان للاتصال** (§١٥٠) */
const CRITICAL_ONLINE: readonly PermissionKey[] = ["location", "notifications"];

export function HomeT2Screen() {
  const { holdOffer, reconnecting } = useRide();
  const {
    navigate,
    user,
    womenService,
    profile,
    activeSkin,
    activeEffect,
    preference,
    token,
    online,
    connecting,
    ride,
    offer,
    transfer,
    position,
    error,
    goOnline,
    goOffline,
    setRide,
    dismissOffer,
    dismissTransfer,
    clearError,
    awaitedOffer,
    settling,
    setSettling,
    subscription,
    earnings,
    storefront,
    progress,
    busy,
    unread,
    actionError,
    actionErrorCode,
    currency,
    colleagues,
    routeLine,
    steps,
    thresholdM,
    eta,
    approachNow,
    offerMinutes,
    instruction,
    covered,
    run,
    advance,
    goLabel,
    subscriptionLine,
    vehicleLine,
    vehicleNote,
    level,
  } = useHomeScreen();
  // **يُشتقّ هنا** كما في الشاشة القائمة — به يعرف `tsc` أنّ `ride` رحلةٌ في فرع التتبّع
  const tracking = isActive(ride);
  const { open, setOpen } = useMapExpand();
  // **طبقةُ الزحام وبطاقةُ النقر** (§٦٢-ج/٤٨): التفضيلُ على الجهاز ويتبعه في خرائطه كلِّها، **والنقرُ في الخريطة الموسَّعة وحدَها**
  // — الصغيرةُ بطاقةٌ تُلمس للتوسيع، والرحلةُ خريطةُ قيادةٍ لا تُسأل
  const [traffic, setTraffic] = useState(trafficLayer);
  const toggleTraffic = () => {
    const next = !traffic;
    setTrafficLayer(next);
    setTraffic(next);
  };
  // **خريطةُ الطلب** (البند ١٨، ٢٠٢٦-١١-١٠) — زرٌّ في الخريطة الموسَّعة؛ مشتعلاً تُجلب كلَّ دقيقة، ومطفأً لا نداء
  const [heatOn, setHeatOn] = useState(false);
  const [heat, setHeat] = useState<HeatPoint[] | null>(null);
  const toggleHeat = () => setHeatOn(!heatOn);
  useEffect(() => {
    if (!heatOn) {
      setHeat(null);
      return;
    }
    let alive = true;
    const load = () =>
      getHeatmap()
        .then((cells) => {
          if (alive) setHeat(cells.map((cell) => ({ lat: cell.lat, lng: cell.lng, weight: cell.level / 3 })));
        })
        .catch(() => undefined);
    void load();
    const timer = window.setInterval(load, 60_000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [heatOn]);
  const [tapped, setTapped] = useState<Tapped | null>(null);
  const reading = useRef<AbortController | null>(null);
  const tapAt = useCallback(
    (at: Coordinates) => {
      reading.current?.abort();
      const controller = new AbortController();
      reading.current = controller;
      setTapped({ at, place: null, reading: true });
      void reversePlace(token ?? "", at, controller.signal).then((place) => {
        if (!controller.signal.aborted) setTapped({ at, place, reading: false });
      });
    },
    [token],
  );
  // **البطاقةُ تُغلق مع الخريطة** — ولا تبقى نقطةٌ منقورةٌ في خريطةٍ أُغلقت
  useEffect(() => {
    if (open) return;
    reading.current?.abort();
    setTapped(null);
  }, [open]);
  const [sheetRef, sheetHeight] = useMeasuredHeight();
  const mode = tracking ? "ride" : offer ? "offer" : "home";
  // **«وجهتي»** (البند ١٥، ٢٠٢٦-١١-١٠) — تُقرأ في الرئيسة، وتُوضع من بطاقة النقر في الخريطة الموسَّعة
  const [dest, setDest] = useState<DriverDestination | null>(null);
  const [destError, setDestError] = useState<string | null>(null);
  useEffect(() => {
    if (mode !== "home") return;
    getDestination()
      .then(setDest)
      .catch(() => undefined);
  }, [mode]);
  // **«وجهتي» بالبحث** (SPEC §١٠٤/١٦) — قائمةُ البحث الجديدة خلف `places_search_v2`، ومطفأً النقرُ في الخريطة وحدَه كما كان
  const destSearchOn = useFeature(user?.country_code, SEARCH_V2_FLAG);
  const [destSearch, setDestSearch] = useState(false);
  const chooseDestination = (at: Coordinates, label: string) => {
    setDestError(null);
    setDestination({ lat: at.lat, lng: at.lng, label })
      .then((next) => {
        setDest(next);
        setTapped(null);
        setDestSearch(false);
        setOpen(false);
      })
      .catch((caught: unknown) => setDestError(caught instanceof Error ? caught.message : tr("تعذّر الحفظ")));
  };
  const dropDestination = () => {
    clearDestination()
      .then(() => getDestination().then(setDest))
      .catch(() => undefined);
  };
  // **ما يحتاج انتباهَه** (§٦٢-ج/٤٣): نقطةُ «الوثائق»، و«الطلب مرتفع» ما دام متصلاً في الرئيسية وحدَها
  const documentsAttention = useDocumentsAttention();
  const demandHigh = useDemandHigh(online && mode === "home");
  // **حرارةُ الطلب في الفقاعة العائمة** (SPEC §١٠٣ C/29، خلف `bubble_demand_heat`) — من جواب الطلب نفسِه الذي يلوّن زرَّ الاستقبال
  const bubbleHeat = useFeature(user?.country_code, "bubble_demand_heat");
  useEffect(() => setBubbleDemand(bubbleHeat ? demandHigh : null), [bubbleHeat, demandHigh]);
  // **الحجوزُ المضمونة** (§٦٣-ج/٣) — تُقرأ في الرئيسية وحدَها، وتُعاد كلَّما عاد إليها من رحلةٍ أو طلب
  const guarantee = useGuaranteeEntry(mode === "home");
  // **والمشاويرُ الثابتة** (§٦٣-ج/٦) بالحكم نفسِه — **وما اعتمده يُقرأ ولو أُطفئت الخدمة**
  const commute = useCommuteEntry(mode === "home");
  // **وبين المدن** (§٦٣-ج/٧) بالحكم نفسِه — **ورحلةٌ أعلنها ولم تنتهِ تُرى ولو أُطفئت الخدمة**
  const intercity = useIntercityEntry(mode === "home");
  // **وما ينتظر تأكيدَه** (`design/PAYMENTS-UNCONFIRMED.md` §٦/§٧، SPEC §٦٤-ز) — يُسأل كلَّما عاد إلى رئيسيته، **ومطفأً لا نداء**؛
  // وحجبُه «لا تصلك طلباتٌ جديدة…» يُقال فوق زرِّ الاستقبال بسببه
  const unconfirmedOn = useFeature(user?.country_code, UNCONFIRMED_FLAG);
  const unconfirmed = useCaptainUnconfirmed(unconfirmedOn, mode === "home");
  // **الطلبُ والرحلةُ يبدآن من أعلى الصفحة**: طبقاتُ الإطار مطلقةُ الموضع داخل جذرٍ يتمرّر، **ورئيسيةٌ مُمرَّرةٌ ثمّ طلبٌ وارد
  // كانت تُزيح البطاقةَ والورقةَ بمقدار التمرير**
  const root = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    if (mode !== "home" && root.current) root.current.scrollTop = 0;
  }, [mode]);

  // **كلُّ هوكٍ فوق `if (settling) return`** (عطبٌ مقيسٌ ٢٠٢٦-١١-١٨): هوكاتُ §١٠٣ وُضعت تحته فكان كلُّ إنهاءِ رحلةٍ يُنقص عددَها —
  // و«Rendered fewer hooks than expected» يُسقط الرئيسيّةَ لحظةَ التحصيل. `useTheme` وحده كان هناك قبلها ولا يحجز خانةً فلم يظهر
  const riding = tracking && (ride.status === "in_progress" || ride.status === "at_stop");
  // **لا استقبالَ بلا موقع** (§١٠٩-ج) — يُسأل الجهازُ قبل الاتصال، وما لم يُوجد يُقال سببُه فوق الزرّ ويُعاد السؤالُ عند العودة
  // من الإعدادات؛ وُجد ⇐ يكتمل الاتصالُ الذي طلبه
  const locationGate = useLocationGate(goOnline);
  // **ولا اتصالَ وإذنٌ حرجٌ مطفأ** (أمرُ المالك ٢٠٢٦-١٢-٠٨ الثامن/ج ٨، §١٥٠): الموقعُ والإشعاراتُ — بغيرهما لا يصل طلب؛ **فالزرُّ يأخذه
  // إلى «جاهزية التطبيق» مباشرةً**. خلف `permissions_center` لدولته، **والغلافُ الأقدمُ لا يقرأ فلا يُمنع** (`readPermissions` فارغة)
  const permissionsGateOn = useFeature(user?.country_code, "permissions_center");
  const attemptOnline = async () => {
    if (permissionsGateOn) {
      const off = essentialsOff(await readPermissions(), "driver").filter((key) => CRITICAL_ONLINE.includes(key));
      if (off.length > 0) {
        navigate("/account/permissions");
        return;
      }
    }
    void locationGate.attempt();
  };
  // **زرُّ الاستقبال نفسُه** — سطرُ `onToggleOnline` في الشاشة القائمة بحرفه، **والاتصالُ يمرّ ببوّابة الموقع**
  const toggleOnline = () => {
    clearError();
    if (!covered) navigate("/subscription");
    else if (online) {
      goOffline();
      maybeAskForReview();
    }
    // **من انقطع ونعيد وصلَه يستطيع أن يوقف** — لم يُطفئ شيئاً، والمقبسُ يحاول
    else if (reconnecting) goOffline();
    else void attemptOnline();
  };
  // **المُطلِق** (SPEC §١٠٣ المرحلة A/4–6، 10): البلاطةُ والأداةُ والاختصاراتُ وإشعارُ ما بعد الإقلاع تحمل فعلاً — **وهنا يُنفَّذ بزرِّ
  // الاستقبال نفسِه** (`toggleOnline`)، فلا بابَ ثانياً يتجاوز الاشتراكَ والأذونات. ونصُّ الأداة نصُّ «أرباح اليوم» أدناه بحرفه
  // **الاهتزازُ الخفيف** (SPEC §١٠٣/11) — مستمعٌ واحدٌ على الأزرار الرئيسيّة، خلف `haptics`
  useHaptics(user?.country_code);
  // **«يوجد تحديث» من Play وتقييمُ المتجر** (SPEC §١٠٣ A/8، A/9) — مفتاحاهما لدولته
  useNativeFlags(user?.country_code);
  // **إشاراتُ الجهاز للمشرف** (SPEC §١٠٣ B/17 و25) — بلاغٌ لا حجب، كلٌّ خلف مفتاحه
  // **ونقاطُ الالتزام تشترط الإشارات** (§١١٤-ب) — فتُرسل حين تكون مفعّلةً في بلده ولو أُطفئ مفتاحا البلاغ
  const [commitment, reloadCommitment] = useCommitment();
  useDeviceSignals(user?.country_code, commitment?.enabled === true);
  // **الشاشةُ مضاءةٌ أثناء الرحلة** (SPEC §١٠٣ B/16) — من القبول حتى الإنهاء، خلف مفتاحه
  useKeepAwake(useFeature(user?.country_code, "auto_night_keep_awake") && tracking);
  // **«في رحلة» للخدمة الأصليّة** (SPEC §١٠٣ B/15) — لا تقليلَ للإرسال أثناءها
  useEffect(() => setRideActive(tracking), [tracking]);
  // **«آخر رحلة»** (SPEC §١٠٣ C/30، خلف `last_ride_mode`) — تنتهي الجاريةُ (إنهاءً أو إلغاءً) ⇐ خروجٌ من الاستقبال بالباب نفسِه
  // (`goOffline`)، فلا يصله عرضٌ بعدها. **ولا يمسّ الرحلةَ ولا التحصيل**: التحصيلُ نداءاتُ REST لا تحتاج الاستقبال
  const lastRideOn = useFeature(user?.country_code, "last_ride_mode");
  const widgetsPlus = useFeature(user?.country_code, "driver_widgets_plus");
  // **بطاقةُ «أضف عنوان كليك»** (أمرُ المالك ٢٣/١١) — حيث كليك مشتعل، والملفُّ مقروءٌ بلا عنوان
  const cliqOn = useFeature(user?.country_code, "cliq_enabled");
  const { profile: driverProfile } = useDriver();
  const needsCliq = cliqOn && driverProfile !== null && !(driverProfile.driver.cliq_alias ?? "").trim();
  // **مؤقّتُ الانتظار عند نقطة الالتقاط** (SPEC §١٠٣ C/32) — عرضٌ وحدَه
  const pickupTimerOn = useFeature(user?.country_code, "pickup_wait_timer");
  // **سياراتُ الرئيسيّة** (SPEC §١١١) — «سيارتك» ومدخلُ المتجر؛ ومطفأً تبقى الرئيسيّةُ كما كانت حرفاً
  const homeCarsOn = useFeature(user?.country_code, "home_cars");
  const skinsOn = useFeature(user?.country_code, "vehicle_skins_enabled");
  const [lastRide, setLastRide] = useState(false);
  const hadRide = useRef(false);
  useEffect(() => {
    if (ride) {
      hadRide.current = true;
      return;
    }
    if (hadRide.current && lastRide && online) {
      goOffline();
      setLastRide(false);
    }
    hadRide.current = false;
  }, [ride, lastRide, online, goOffline]);
  // **سطرُ الرحلة في إشعار «متّصل»** (SPEC §١٠٣ B/18) — بحالها، ويُمحى حين تنتهي
  const rideStatus = tracking ? ride.status : null;
  useEffect(() => setRideLine(rideNoticeLine(rideStatus)), [rideStatus]);
  // **الفقاعةُ الجديدة والقائمةُ الدائريّة والودجة** (أمرُ المالك ٢٠/١١ الرابع، SPEC §١١٠) — المفاتيحُ والحالُ للطرف الأصليّ
  useBubbleBridge({
    country: user?.country_code,
    ride: tracking ? ride : null,
    currencyLabel: currency ?? null,
    breakUntil: profile?.driver.break_until ?? null,
  });
  const comms = useComms();
  useDriverLauncher({
    country: user?.country_code,
    // **يريد الاستقبال، لا «المقبسُ حيٌّ الآن»** (قِيس على S21 ٢٠٢٦-١٢-٢٦ والهاتفُ مقفل): الهاتفُ يرمي الطلبَ الواصلَ إشعاراً حين
    // يقرأ هنا `false` («push skipped: offline»)، والصفحةُ تُوقَف بعد الانقطاع فلا تكتب `true` ثانيةً — فيعيده الخادمُ متّصلاً
    // بموقع الخدمة وطلباتُه تُرمى بصمت. فلا يُطفأ إلا بيده أو برفضٍ نهائيّ
    online: online || reconnecting,
    earningsText: earnings ? `${formatAmount(earnings.earned, earnings.currency)} ${CURRENCY_LABEL[earnings.currency]}` : null,
    ridesToday: earnings ? earnings.completed_rides : null,
    onAction: (action) => {
      // **«اتصل الآن» ونحن نعيد وصلَه**: ما طلبه جارٍ — والزرُّ حينها يوقف، فلا يُنادى
      if (action === "go_online" && reconnecting) return;
      if (action === "go_online" || action === "go_offline") toggleOnline();
      else if (action === "earnings") navigate("/wallet/earnings");
      // **بمسار الشاشة نفسِه** — المكالمةُ بأرقامٍ مخفيّة، والدردشةُ كما تُفتح من زرّها
      else if (action === "call" && comms?.canCall) comms.startCall();
      else if (action === "chat" && comms?.canMessage) comms.openChat();
      else if (action === "last_ride" && lastRideOn) setLastRide(true);
      else if (action === "emergency") openEmergency();
    },
  });
  // **التقييمُ كما يصل** (`rating_avg` بمنزلتين — «4.92» كما رُسم)؛ والشاشةُ القائمةُ تقرّبه إلى منزلة
  // **ولا شارةَ «★ 0.00» لمن لم يُقيَّم بعد** (§٦٢-ب/٤٩) — كما لا تُرسم «0 رحلة» رقماً
  const rating = profile ? ratedAverage(profile.driver.rating_avg) : null;
  // **CW2 — الوضعُ النسائيّ** (§٦٢-ج/٢٣): كبتنةٌ اختارت «الراكبات فقط» حيث الخدمةُ مشتعلة
  const womenMode = isWomenMode(womenService, preference, user?.gender);
  const theme = useTheme();

  // **التحصيلُ يسبق كلَّ شيء** كما في الشاشة القائمة — **والتقييمُ فيه** (C08)، فلا شاشةَ تقييمٍ بعده
  if (settling) {
    return (
      <CollectT2Screen
        ride={settling}
        currencyLabel={currency}
        onDone={() => {
          // **تقييمُ المتجر** (البند ٦) — تُعدّ الرحلةُ هنا، ويُسأل حين يتوقّف عن الاستقبال لا فوق عرضٍ قادم
          if (settling.status === "completed") noteCompletedRide(settling.id);
          setSettling(null);
        }}
      />
    );
  }


  return (
    <div
      ref={root}
      className={`t2 t2-hm ${mode}`}
      style={mode === "ride" && sheetHeight ? ({ "--t2-sheet-h": `${sheetHeight}px` } as CSSProperties) : undefined}
    >
      {mode === "home" ? (
        <div className="t2-hm-head">
          <Wordmark size={19} />
          {level !== null ? (
            <span className="t2-hm-level">
              <Icon name="workspace_premium" fill />
              {LEVEL_LABEL[level] ?? tr("المستوى {0}", { 0: digits(String(level)) })}
            </span>
          ) : null}
          {womenMode ? <WomenModeChipT2 onOpen={() => navigate("/account/settings/women")} /> : null}
          <span className="t2-hm-gap" />
          {/* **النهاريُّ والليليُّ بلمسة** (أمرُ المالك ٢٠٢٦-١١-٠٢، SPEC §٩٣-ج) — الاختيارُ نفسُه الذي في «حسابي ← الإعدادات»،
              فيُحفظ ويُرى هناك؛ ووجهُه وجهُ الجرس بجانبه */}
          <button
            type="button"
            className="t2-hm-bell t2-hm-theme"
            onClick={theme.toggle}
            aria-label={theme.dark ? tr("الوضع النهاري") : tr("الوضع الليلي")}
          >
            <Icon name={theme.dark ? "light_mode" : "dark_mode"} />
          </button>
          <button
            type="button"
            className="t2-hm-bell"
            onClick={() => navigate("/notifications")}
            aria-label={tr("الإشعارات")}
          >
            <Icon name="notifications" />
            {unread > 0 ? <span className="t2-hm-bell-dot" /> : null}
          </button>
          <div className={womenMode ? "t2-hm-avatar women" : "t2-hm-avatar"} aria-hidden="true">
            {/* **صورتُه كما يراها الركّاب، وإلا الحرف** (أمرُ المالك ١٦/١٢ الثاني) */}
            <MyAvatarFace initial={(user?.name ?? tr("كابتن")).slice(0, 1)} />
          </div>
        </div>
      ) : null}

      {mode === "home" ? (
        <div className="t2-hm-earn">
          {/* **«صافي اليوم» لا «أرباح اليوم»** — الرقمُ صافي ما دخل المحفظة، **ولا يُرسم صفرٌ مكانَ «لم يُعرف بعد»** */}
          {/* **«صافي المحفظة اليوم»** (أمرُ المالك ٢٠٢٦-١١-٠٦): الرقمُ ما دخل المحفظةَ وما خرج منها — **والكاشُ في جيبه خارجه** — فرحلةُ كاشٍ
              تُريه سالباً (عمولتُها) و«صافي اليوم» وحدَه يُقرأ دخلاً ضاع. الاسمُ يقول أين الرقم، والكاشُ المقبوضُ شارةٌ بجانبه */}
          {/* **ثمّ «صافي اليوم» = ما كسبه فعلاً** (أمرُ المالك ٢٠٢٦-١١-٠٦، الثاني): المحصَّلُ كلُّه ناقصاً العمولةَ — `earned` من الخلفية،
              **بخانات الدولة** (`formatAmount`: الجزائرُ بلا كسور والأردنُّ ثلاث). وشارةُ «مُحصَّل مباشرة» باقيةٌ كما هي، والرصيدُ في المحفظة */}
          {/* **وزرُّ «نقاط الهدايا» في طرفه الآخر** (إضافةُ المالك ١٨/١٢) — بعيداً عن الخريطة وعن «ابدأ الاستقبال» */}
          <div className="gsc-earn-top">
            <div className="gsc-earn-main">
              <div className="t2-hm-earn-label">{tr("صافي اليوم")}</div>
              <div className="t2-hm-earn-row">
                <span className="t2-hm-earn-num" dir="ltr">
                  {earnings ? formatAmount(earnings.earned, earnings.currency) : "—"}
                </span>
                {earnings ? <span className="t2-hm-earn-cur">{CURRENCY_LABEL[earnings.currency]}</span> : null}
              </div>
              <div className="t2-hm-earn-hint">{tr("المحصَّل − العمولة")}</div>
            </div>
            <GiftShortcut />
          </div>
          {/* **حركةُ المحفظة سطراً صغيراً لا رقماً كبيراً** (أمرُ المالك ٢٠٢٦-١١-٠٦): −٠٫٠٩٠ رقماً كبيراً قرأه الكبتنُ خسارةً — وهو
              عمولةٌ خرجت من رصيده. **ويُرسم حين تحرّكت وحدَه**، بخانات الدولة */}
          {earnings && !isZeroAmount(earnings.net) ? (
            <div className="t2-hm-earn-hint">
              {tr("حركة المحفظة:")}{" "}
              <span dir="ltr">{formatAmount(earnings.net, earnings.currency)}</span>
            </div>
          ) : null}
          <div className="t2-hm-chips">
            {earnings ? (
              <span className="t2-hm-chip">
                <Icon name="local_taxi" />
                <RideCount n={earnings.completed_rides} />
              </span>
            ) : null}
            {earnings && Number(earnings.directly_collected) > 0 ? (
              <span className="t2-hm-chip">
                <Icon name="payments" />
                {tr("مُحصَّل مباشرة")}{" "}
                <span className="t2-hm-chip-num" dir="ltr">
                  {formatAmount(earnings.directly_collected, earnings.currency)}
                </span>
              </span>
            ) : null}
            {earnings?.online_minutes != null ? (
              <span className="t2-hm-chip">
                <Icon name="schedule" />
                <span className="t2-hm-chip-num" dir="ltr">
                  {hoursClock(earnings.online_minutes)}
                </span>
                {tr("ساعة")}
              </span>
            ) : null}
            {rating ? (
              <span className="t2-hm-chip">
                <Icon name="star" fill />
                <span className="t2-hm-chip-num" dir="ltr">
                  {digits(rating)}
                </span>
              </span>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* **فوق زرِّ الاستقبال لا تحته** (الرئيسيةُ القائمة): من ضيّق ركّابه، ومن رفض إذناً، ومن رُدّ اتصالُه — يقرأ ذلك وهو يقرّر
          أن يعمل. **ولا يظهر شيءٌ هنا إلا حين يكون** — والفارغُ يختفي فتبقى البطاقةُ في موضعها المرسوم */}
      {mode === "home" ? (
        <div className="t2-hm-notes t2-legacy">
          {/* **«لا تصلك طلباتٌ جديدةٌ حتى تؤكّد ما سبق»** (§٦/§٧) أوّلاً — هو ما يجعل زرَّ الاستقبال بلا طلبات، **أو «تأكيدٌ ينتظرك»**
              يفتح الصفحةَ التي أخفاها «لاحقاً». ولا شيءَ يُرسم بلا شيءٍ ينتظر */}
          <UnconfirmedHomeNoteT2 data={unconfirmed} onOpen={() => navigate("/payments/unconfirmed")} />
          {/* **وفي الوضع النسائيّ تقوله الحبّةُ والشارة** (CW2) — فلا شريطَ ثانٍ بالشيء نفسِه */}
          {womenService && preference !== "any" && !womenMode ? (
            <button type="button" className="t2-hm-pref" onClick={() => navigate("/account/settings")}>
              <span className="t2-hm-pref-text">{tr("أستقبل ركاباً:")}{" "}{PREFERENCE_LABEL[preference]}</span>
              <span className="t2-hm-pref-go">{tr("تغيير")}</span>
            </button>
          ) : null}
          <PermissionNotice country={user?.country_code} />
          {locationGate.help && !online ? (
            <LocationHelpNotice
              cause={locationGate.help}
              locating={locationGate.locating}
              onRefresh={() => void locationGate.attempt()}
            />
          ) : null}
          {error || actionError ? (
            <p className="t2-note danger">
              <Icon name="error" fill />
              {error ?? actionError}
            </p>
          ) : null}
        </div>
      ) : null}

      {/* **الخريطة — عقدةٌ واحدةٌ في موضعٍ ثابتٍ من الشجرة** (الطفلُ الرابعُ دائماً)؛ يتبدّل صنفُ الجذر وصنفُها */}
      <div className={`t2-hm-map${mode === "home" && open ? " open" : ""}`}>
        <MapView
          token={token}
          center={position ?? countryCenter(user?.country_code)}
          selfSkin={activeSkin}
          selfEffect={activeEffect?.map_effect ?? null}
          subscribed={covered}
          colleagues={colleagues}
          pickup={tracking ? ride.pickup : offer ? offer.ride.pickup : null}
          dropoff={tracking ? ride.dropoff : offer ? offer.ride.dropoff : null}
          fit={tracking || offer !== null}
          routePoints={routeLine}
          trimAt={position}
          etaMinutes={eta}
          t2
          routeTraveled={riding}
          // **والكبتنُ يرى الازدحامَ أثناء الرحلة** (أمرُ المالك ١٨/١١ السابع ٣-٢) — وفي الرئيسيّة بزرّه كما كان
          traffic={traffic || mode === "ride"}
          heat={mode === "home" && open ? heat : null}
          onTap={mode === "home" && open ? tapAt : null}
          tapPin={mode === "home" && open ? (tapped?.at ?? null) : null}
        />
        {(mode === "home" && open) || mode === "ride" ? <RoadReportButton position={position} /> : null}
        {mode === "home" ? (
          <>
            <div className="t2-hm-shade" />
            <button
              type="button"
              className="t2-hm-mapchip"
              onClick={() => setOpen(!open)}
              aria-label={open ? tr("إغلاق الخريطة") : undefined}
            >
              <Icon name={open ? "close" : "open_in_full"} />
              {open ? null : tr("توسيع")}
            </button>
            {open ? (
              <button
                type="button"
                className={traffic ? "t2-hm-traffic on" : "t2-hm-traffic"}
                onClick={toggleTraffic}
                aria-pressed={traffic}
                aria-label={tr("طبقة الزحام")}
                title={tr("طبقة الزحام")}
              >
                <Icon name="traffic" />
              </button>
            ) : null}
            {open ? (
              <button
                type="button"
                className={heatOn ? "t2-hm-traffic t2-hm-heat on" : "t2-hm-traffic t2-hm-heat"}
                onClick={toggleHeat}
                aria-pressed={heatOn}
                aria-label={tr("خريطة الطلب")}
                title={tr("خريطة الطلب")}
              >
                <Icon name="local_fire_department" />
              </button>
            ) : null}
            {open && heatOn && heat !== null && heat.length === 0 ? (
              <p className="t2-hm-heat-note">{tr("لا طلبَ مرتفعاً في مدينتك الآن")}</p>
            ) : null}
            {open && destSearchOn && dest && dest.daily_uses > 0 && dest.uses_left > 0 ? (
              <button type="button" className="t2-hm-search" onClick={() => setDestSearch(true)}>
                <Icon name="search" />
                <span>{tr("ابحث عن وجهتك")}</span>
              </button>
            ) : null}
            {open && destSearch ? (
              <DestinationSearchT2
                userId={user?.id ?? null}
                position={position}
                onChoose={chooseDestination}
                onPickOnMap={() => setDestSearch(false)}
                onClose={() => setDestSearch(false)}
                error={destError}
              />
            ) : null}
            {open && tapped ? (
              <TapCard
                tapped={tapped}
                position={position}
                onClose={() => setTapped(null)}
                onDestination={dest && dest.daily_uses > 0 && dest.uses_left > 0 ? chooseDestination : null}
                error={destError}
              />
            ) : null}
            <GoPill
              online={online}
              connecting={connecting}
              reconnecting={reconnecting}
              locating={locationGate.locating && !online && !reconnecting}
              located={position !== null}
              awaitedOffer={awaitedOffer}
              goLabel={goLabel}
              demandHigh={demandHigh}
              onToggle={toggleOnline}
              women={womenMode}
            />
          </>
        ) : null}
      </div>

      {mode === "home" ? (
        <div className="t2-hm-notes t2-legacy">
          {/* **فوق البلاطات لا تحتها** — الحسابُ المحدود يُمنع من أوّلِ ما تفتحه البلاطات (الرئيسيةُ القائمة) */}
          <PhonePendingNotice />
        </div>
      ) : null}

      {/* **«لك اليوم» مكانَ «سيارتك»** (أمرُ المالك ١٨/١٢، لوحةُ https://claude.ai/artifact/RawzDnri29cPCACYFM4m2Z) — أوّلُ ما تحت
          الخريطة وزرِّ الاستقبال، و«سيارتك» نزلت إلى آخر الصفحة. وفارغاً يختفي الصندوقُ كلُّه (`PromoBanners`) فتصعد البطاقاتُ مكانَه */}
      {mode === "home" ? (
        <div className="t2-legacy t2-hm-ads">
          <PromoBanners banners={storefront?.banners ?? []} offer={storefront?.offer ?? null} skin={AD_BOARD_SKIN} />
        </div>
      ) : null}

      {/* **بطاقةُ الاشتراك مكانَ لافتة «سجّل قبل الإطلاق»** (أمرُ المالك ١٦/١٢، ٢) — تحت «لك اليوم» وفوق الخدمات؛ والبطاقةُ كلُّها تفتح الخطط.
          ونافذةُ «شريك الإطلاق» باقيةٌ (`LaunchCampaignT2` بلا لافتة)، ونقاطُ الالتزام كما هي */}
      {mode === "home" ? <SubscriptionCardT2 subscription={subscription} onOpen={() => navigate("/subscription")} /> : null}
      {mode === "home" ? <LaunchCampaignT2 /> : null}
      {mode === "home" ? <CommitmentCardT2 data={commitment} onChanged={reloadCommitment} /> : null}

      {/* **الحجوزُ المضمونة** (§٦٣-ج/٣) — فوق الخدمات حين يكون فيها شيءٌ وحدَه: عرضٌ ينتظر، أو حجزٌ قبله، **أو سؤالُ «هل أنت
          في الطريق؟»** وهو أوّلُها لأن الحجزَ يُسحب بعده بلا ردّ. ومطفأً أو فارغاً لا صفّ */}
      {mode === "home" && dest && dest.lat !== null ? <DestinationRow dest={dest} onClear={dropDestination} /> : null}
      {mode === "home" && guarantee ? <GuaranteeEntryRow entry={guarantee} onOpen={() => navigate("/guarantees")} /> : null}

      {/* **المشاويرُ الثابتة** (§٦٣-ج/٦) — تحت أختها وبصفّها: عرضٌ ينتظر كبتناً، أو مشوارٌ اعتمده. وفارغاً لا صفّ */}
      {mode === "home" && commute ? <CommuteEntryRow entry={commute} onOpen={() => navigate("/commutes")} /> : null}

      {/* **بين المدن** (§٦٣-ج/٧) — تحت أخويه وبصفّهما: دعوةٌ إلى الإعلان حيث الخدمةُ مشتعلة، أو رحلاتٌ له لم تنتهِ */}
      {mode === "home" && intercity ? <IntercityEntryRow entry={intercity} onOpen={() => navigate("/intercity")} /> : null}

      {mode === "home" ? (
        <Services
          tiles={storefront?.tiles ?? []}
          subscription={subscription}
          progress={progress}
          attention={documentsAttention}
          covered={covered}
          navigate={navigate}
        />
      ) : null}

      {mode === "home" ? (
        <div className="t2-hm-more">
          {/* **«كن راكباً» شريطاً** (أمرُ المالك ٢٠٢٦-١١-٠٢، الثاني) — تحت زرِّ الاستقبال والخدمات لا فوقهما، والعريضُ أعلى «حسابي» */}
          {/* **«أضف ودجت TAXO لشاشتك»** (أمرُ المالك ٢١/١١ الثالث، البند ٣) — خلف `driver_widgets_plus` (يشتعل مع إصداره العلنيّ) */}
          <CliqAliasCard show={needsCliq} />
          <AddWidgetCard kind="status" enabled={widgetsPlus} body={tr("حالتك واشتراكك على الشاشة الرئيسيّة بلمسة.")} variant="card" />
          <BecomeRiderButton compact />
          {subscriptionLine ? (
            <button type="button" className="t2-hm-row" onClick={() => navigate("/subscription")}>
              <Icon name="workspace_premium" fill />
              <span className="t2-hm-row-main">
                <span className="t2-hm-row-title">{subscriptionLine}</span>
              </span>
              <span className="t2-hm-row-go">{tr("جدّد")}</span>
            </button>
          ) : null}
          {vehicleLine && !homeCarsOn ? (
            <button type="button" className="t2-hm-row" onClick={() => navigate("/account/vehicle")}>
              <span className="t2-hm-row-main">
                <span className="t2-hm-row-title">{vehicleLine}</span>
                {vehicleNote ? <div className="t2-hm-row-sub">{vehicleNote}</div> : null}
              </span>
              <Icon name="chevron_left" className="go" />
            </button>
          ) : null}
        </div>
      ) : null}

      {/* **«سيارتك» آخرَ الرئيسيّة** (أمرُ المالك ١٨/١٢) — كما هي بطاقةً ومدخلَ متجر، تحت كلِّ ما سبق وفوق الشريط العائم */}
      {mode === "home" && homeCarsOn ? (
        <YourCarT2
          vehicle={profile?.vehicles[0] ?? null}
          skin={activeSkin}
          covered={covered}
          daysRemaining={subscription ? subscription.days_remaining : null}
          ambassador={subscription?.ambassador === true}
          level={level}
          storeOn={skinsOn}
          onOpenVehicle={() => navigate("/account/vehicle")}
          onOpenStore={() => navigate("/account/garage/store")}
        />
      ) : null}

      {/* **«تقييمك يهمّنا»** (SPEC §١٦٢) — في الرئيسيّة بلا رحلةٍ ولا عرض، وتُغلق فوراً إن وصل عرض */}
      <RateCardHost calm={mode === "home"} />

      {/* **هديّةُ سيارة المؤسِّس** (أمرُ المالك ٢٠٢٦-١٢-١٦ الثاني) — في الرئيسيّة الهادئة وحدَها، والخادمُ يقرّر لمن */}
      <FounderGiftCard calm={mode === "home" && !offer} />

      {offer ? (
        <OfferT2
          offer={offer}
          minutes={offerMinutes}
          currencyLabel={currency}
          categoryLabel={CATEGORY_LABEL[offer.ride.vehicle_category]}
          busy={busy}
          over={tracking}
          onAccept={() =>
            void run(async () => {
              setRide(await acceptRide(offer.ride.id));
              dismissOffer();
            })
          }
          onDecline={() =>
            void run(async () => {
              await declineRide(offer.ride.id);
              dismissOffer();
            })
          }
          // **«سعر آخر»** (§٩٢-أ/٣) — يُرسل كما كُتب، والبطاقةُ تبقى بمهلة جواب الراكب؛ ورفضُه يصل بنصّ الخلفية
          onCounter={(amount) =>
            run(async () => {
              const sent = await counterFare(offer.ride.id, amount);
              holdOffer(sent.amount, sent.expires_in_seconds);
            })
          }
          counterError={actionError}
        />
      ) : null}

      {tracking ? (
        <RideT2
          ride={ride}
          currencyLabel={currency}
          busy={busy}
          error={actionError}
          instruction={instruction}
          steps={steps}
          thresholdM={thresholdM}
          position={position}
          routeLine={routeLine}
          eta={eta}
          approachNow={approachNow}
          genderPreference={profile?.driver.gender_preference ?? "any"}
          sheetRef={sheetRef}
          onAdvance={(code) => void advance(code)}
          errorCode={actionErrorCode}
          onPause={() => void run(async () => setRide(await beginPause(ride.id)))}
          onResume={() => void run(async () => setRide(await resumePause(ride.id)))}
          onArriveStop={(stopId) => void run(async () => setRide(await arriveAtStop(ride.id, stopId)))}
          onResumeStop={(stopId) => void run(async () => setRide(await resumeFromStop(ride.id, stopId)))}
          onCancel={(reason) => void run(async () => setRide(await cancelRide(ride.id, reason.label, reason.code)))}
          // **«ارفض الطرد»** (§٦٣-ج/٤) — بابُه وحدَه، والرحلةُ تعود ملغاةً كما يعيدها الإلغاء
          onRefuseParcel={() => void run(async () => setRide(await refuseParcel(ride.id)))}
          lastRide={lastRideOn && online ? { on: lastRide, toggle: () => setLastRide((value) => !value) } : null}
          pickupTimer={pickupTimerOn}
        />
      ) : null}

      {/* بطاقةُ حوالة كليك — تصل من المقبس في أي وقت (القسم 6.2)، **والورقةُ القائمةُ نفسُها** بألوان الهوية */}
      {transfer ? (
        <div className="t2-legacy">
          <CliqTransferSheet
            transfer={transfer}
            currencyLabel={CURRENCY_LABEL[transfer.currency as Currency]}
            onConfirmed={dismissTransfer}
            onDispute={() => {
              const rideId = transfer.rideId;
              dismissTransfer();
              navigate(`/rides/${rideId}/dispute`);
            }}
            onDismiss={dismissTransfer}
          />
        </div>
      ) : null}
    </div>
  );
}

/** **مقاسُ الورقة يُقاس** — فتنتهي الخريطةُ تحت حافّتها بخمسين كما رُسمت، ويبقى زرُّ الموقع ونسبةُ Mapbox فوقها. */
function useMeasuredHeight(): [(element: HTMLElement | null) => void, number | null] {
  const [height, setHeight] = useState<number | null>(null);
  const observer = useRef<ResizeObserver | null>(null);
  const ref = useCallback((element: HTMLElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!element) {
      setHeight(null);
      return;
    }
    const watch = new ResizeObserver(() => setHeight(element.offsetHeight));
    watch.observe(element);
    observer.current = watch;
    setHeight(element.offsetHeight);
  }, []);
  return [ref, height];
}

/** «9 رحلات» كما رُسمت: **الرقمُ بخطّ الأرقام والتمييزُ بالنصّ** — وصيغُ العدد من بيتها (`count.ts`: «رحلة واحدة» · «رحلتان»). */
function RideCount({ n }: { n: number }) {
  if (n < 3) return <>{n === 0 ? tr("لا رحلات") : n === 1 ? tr("رحلة واحدة") : tr("رحلتان")}</>;
  return (
    <>
      <span className="t2-hm-chip-num" dir="ltr">
        {digits(String(n))}
      </span>
      {n <= 10 ? tr("رحلات") : tr("رحلة")}
    </>
  );
}

/** النقطةُ المنقورةُ في الخريطة الموسَّعة — وعنوانُها حين يُقرأ (`null` إن لم يُعرف). */
interface Tapped {
  at: Coordinates;
  place: PlaceReading | null;
  reading: boolean;
}

/** **بطاقةُ النقر** (§٦٢-ج/٤٨، `FUTURE-FEATURES` الخرائط #٣): اسمُ النقطة وعنوانُها وبُعدُها، **و«افتح في الملاحة»** إلى تطبيق خرائطه
 *  المختار (`openIn` — بابُ «فتح في الملاحة» نفسُه). **ولا عنوانَ يُخترع**: ما لم يُقرأ يُقال «نقطة على الخريطة». */
function TapCard({
  tapped,
  position,
  onClose,
  onDestination,
  error,
}: {
  tapped: Tapped;
  position: Coordinates | null;
  onClose: () => void;
  /** **«اجعلها وجهتي»** (البند ١٥) — و`null` حيث الميزةُ مطفأةٌ أو نفدت مرّاتُ اليوم */
  onDestination: ((at: Coordinates, label: string) => void) | null;
  error: string | null;
}) {
  const title = tapped.place?.name ?? (tapped.reading ? tr("جارٍ قراءة العنوان…") : tr("نقطة على الخريطة"));
  const km = position ? metersBetween(position, tapped.at) / 1000 : null;
  const sub = [km !== null ? tr("على بعد {0} كم", { 0: digits(km.toFixed(1)) }) : null, tapped.place?.address ?? null]
    .filter(Boolean)
    .join(" · ");
  // **وزرُّ الرجوع يغلقها** (SPEC §٩٣-ب)
  useBackLayer(true, onClose);
  return (
    <div className="t2-hm-tapcard" role="dialog" aria-label={tr("نقطة على الخريطة")}>
      <div className="t2-hm-tapcard-text">
        <span className="t2-hm-tapcard-name">{title}</span>
        {sub ? <span className="t2-hm-tapcard-sub">{sub}</span> : null}
      </div>
      <button
        type="button"
        className="t2-button action t2-hm-tapcard-go"
        onClick={() =>
          openIn({
            lat: tapped.at.lat,
            lng: tapped.at.lng,
            label: tapped.place?.name ?? tr("نقطة على الخريطة"),
            cta: tr("افتح في الملاحة"),
          })
        }
      >
        <Icon name="navigation" />
        {tr("افتح في الملاحة")}
      </button>
      {onDestination ? (
        <button
          type="button"
          className="t2-button t2-hm-tapcard-go"
          onClick={() => onDestination(tapped.at, tapped.place?.name ?? tr("نقطة على الخريطة"))}
        >
          <Icon name="flag" />
          {tr("اجعلها وجهتي")}
        </button>
      ) : null}
      {error ? <span className="t2-hm-tapcard-sub" role="alert">{error}</span> : null}
      <button type="button" className="t2-hm-tapcard-close" aria-label={tr("إغلاق")} onClick={onClose}>
        <Icon name="close" />
      </button>
    </div>
  );
}

/** **حبّةُ الاستقبال** في قاع البطاقة — متصلٌ بالجمر ونبضُه، وغيرُ متصلٍ بالسطح وزرُّ التشغيل بالجمر. **والحالُ بأطوارها
 *  القائمة**: «بانتظار إشارة الموقع» قبل أوّل بثّ (لا يُدخل الكبتنَ التوزيعَ غيرُه)، و«نفتح الطلب…» لمن نقر إشعارَ طلب. */
function GoPill({
  online,
  connecting: connectingSocket,
  reconnecting,
  locating = false,
  located,
  awaitedOffer,
  goLabel,
  demandHigh,
  onToggle,
  women = false,
}: {
  online: boolean;
  connecting: boolean;
  /** **انقطع ونعيد وصلَه** (أمرُ المالك ٢٠٢٦-١٢-٢٦) — يُقال ما يجري وما يعنيه، والضغطُ يوقف */
  reconnecting: boolean;
  /** **سؤالُ الموقع قبل الاتصال** (`useLocationGate`) — أثرٌ فوريٌّ على الزرّ من أوّل لمسة (أمرُ المالك ١٨/١٢: كانت النقرةُ تنتظر
   *  عشرَ ثوانٍ والزرُّ كما هو، فتُقرأ «لم يحدث شيء» ويُنقر ثانيةً). */
  locating?: boolean;
  located: boolean;
  awaitedOffer: boolean;
  goLabel: string;
  /** «الطلب مرتفع حولك الآن» تحت «متصل» — في موضع «الأقرب لك» المرسوم (§٦٢-ج/٤٣). */
  demandHigh: boolean;
  onToggle: () => void;
  /** **CW2 — الوضعُ النسائيّ** (§٦٢-ج/٢٣): نصّاها مؤنّثين و«طلبات الراكبات فقط»، والحبّةُ برقوقاً (`WomenRideT2`). */
  women?: boolean;
}) {
  const connecting = connectingSocket || locating;
  // **«نعيد الاتصال» نصٌّ واحدٌ للوضعين** — لا تذكيرَ فيه ولا تأنيث
  const shown = reconnecting
    ? { title: tr("نعيد الاتصال…"), sub: tr("لا تصلك طلبات الآن") }
    : women
      ? womenGoText({ online, connecting, located, awaitedOffer, goLabel })
      : null;
  const title = locating && !connectingSocket
    ? tr("نحدّد موقعك…")
    : shown
    ? shown.title
    : online
      ? tr("متصل — {0}", { 0: awaitedOffer ? tr("نفتح الطلب…") : located ? tr("بانتظار الطلبات") : tr("بانتظار إشارة الموقع") })
      : connecting
        ? goLabel
        : tr("غير متصل");
  // **«الطلب مرتفع» لغير الوضع النسائيّ** (§٦٢-ج/٤٣): العدُّ لكلِّ الطلبات، ومن لا تصلها إلا طلباتُ الراكبات يقرؤه وعداً لا يقع —
  // وسطرُها («يمكنك تغيير ذلك من الإعدادات») باقٍ في موضعه
  const demand = !women && online && demandHigh ? tr("الطلب مرتفع حولك الآن") : null;
  const sub = shown ? shown.sub : online ? demand : connecting ? null : goLabel;
  return (
    <button
      type="button"
      className={`t2-hm-go ${online ? "on" : "off"}${women ? " women" : ""}`}
      onClick={onToggle}
      disabled={connecting}
      // **الفعلُ يُقال لقارئ الشاشة مع الحال** — الحبّةُ تقول «متصل»، والضغطةُ «إيقاف الاستقبال»
      aria-label={
        online || reconnecting
          ? tr("{0}{1}، {2}", { 0: title, 1: online ? (demand ? tr("، {0}", { 0: demand }) : "") : tr("، {0}", { 0: sub }), 2: goLabel })
          : undefined
      }
    >
      <span className="t2-hm-go-dot" aria-hidden="true">
        {online ? <i className="pulse" /> : null}
        <i />
      </span>
      <span className="t2-hm-go-text">
        <span className="t2-hm-go-title">{title}</span>
        {sub ? (
          <span className="t2-hm-go-sub">
            {demand ? <Icon name="local_fire_department" fill /> : null}
            {sub}
          </span>
        ) : null}
      </span>
      <span className="t2-hm-go-power" aria-hidden="true">
        <Icon name="power_settings_new" />
      </span>
    </button>
  );
}

/** **مدخلُ المشاوير الثابتة** (§٦٣-ج/٦) — صفُّ مدخل الحجوز نفسُه. **والعرضُ يسبق ما اعتمده**: العرضُ يأخذه غيرُه إن انتظر، وما
 *  اعتمده تصله رحلاتُه وحدَها. **والعددُ بالعربية** (`countCommutes`). */
function CommuteEntryRow({ entry, onOpen }: { entry: CommuteEntry; onOpen: () => void }) {
  const title = entry.offers > 0 ? tr("مشاويرُ ثابتةٌ تنتظر كابتناً") : tr("مشاويرُك الثابتة");
  const sub =
    entry.offers > 0
      ? tr("{0} في سوقك — مدفوعةٌ مقدّماً لشهر", { 0: countCommutes(entry.offers) })
      : tr("لك {0} — تصلك رحلاتُها قبل موعدها", { 0: countCommutes(entry.mine) });
  return (
    <div className="t2-gu-home">
      <button type="button" className="t2-hm-row t2-gu-entry" onClick={onOpen}>
        <Icon name="event_repeat" fill />
        <span className="t2-hm-row-main">
          <span className="t2-hm-row-title">{title}</span>
          <div className="t2-hm-row-sub">{sub}</div>
        </span>
        <Icon name="chevron_left" className="go" />
      </button>
    </div>
  );
}

/** **مدخلُ «بين المدن»** (§٦٣-ج/٧) — صفُّ أخويه نفسُه. **ورحلاتُه القائمةُ تسبق الدعوة**: ركّابٌ حجزوا ينتظرونه، والإعلانُ ينتظره
 *  هو. **والعددُ بالعربية** (`countRides`). */
function IntercityEntryRow({ entry, onOpen }: { entry: IntercityEntry; onOpen: () => void }) {
  const sub =
    entry.live > 0 ? tr("لك {0} لم تنتهِ — ركّابُها ينتظرونك", { 0: countRides(entry.live) }) : tr("أعلن رحلتك بين مدينتين — بتصريحٍ بعد فحص مركبتك");
  return (
    <div className="t2-gu-home">
      <button type="button" className="t2-hm-row t2-gu-entry" onClick={onOpen}>
        <Icon name="route" fill />
        <span className="t2-hm-row-main">
          <span className="t2-hm-row-title">{tr("بين المدن")}</span>
          <div className="t2-hm-row-sub">{sub}</div>
        </span>
        <Icon name="chevron_left" className="go" />
      </button>
    </div>
  );
}

/** **مدخلُ الحجوز المضمونة** (§٦٣-ج/٣) — صفُّ «جدّد» نفسُه بالجمر. **والسؤالُ يسبق العرض**: حجزٌ يُسأل عنه الآن يُسحب بلا ردّ،
 *  والعروضُ تنتظر. **والعددُ بالعربية** (`countBookings`) لا «2 حجز». */
/** **«وجهتي» جارية** (البند ١٥) — صفٌّ في الرئيسة يقول إلى أين ومتى تنتهي، وزرُّ إلغاءٍ يعيده إلى كلِّ الطلبات. */
function DestinationRow({ dest, onClear }: { dest: DriverDestination; onClear: () => void }) {
  const until = dest.expires_at
    ? digits(new Date(dest.expires_at).toLocaleTimeString(DISPLAY_LOCALE, { hour: "2-digit", minute: "2-digit" }))
    : null;
  return (
    <div className="t2-gu-home">
      <div className="t2-hm-row t2-gu-entry">
        <Icon name="flag" fill />
        <span className="t2-hm-row-main">
          <span className="t2-hm-row-title">{tr("وجهتي: {0}", { 0: dest.label ?? "" })}</span>
          <div className="t2-hm-row-sub">
            {until
              ? tr("تصلك الطلبات في اتّجاهها وحدها حتى {0}", { 0: until })
              : tr("تصلك الطلبات في اتّجاهها وحدها")}
          </div>
        </span>
        <button type="button" className="t2-hm-tapcard-close" aria-label={tr("إلغاء وجهتي")} onClick={onClear}>
          <Icon name="close" />
        </button>
      </div>
    </div>
  );
}

function GuaranteeEntryRow({ entry, onOpen }: { entry: GuaranteeEntry; onOpen: () => void }) {
  const title = entry.asking ? tr("هل أنت في الطريق؟") : entry.offers > 0 ? tr("عروضٌ تنتظرك") : tr("حجوزُك المضمونة القادمة");
  const sub = entry.asking
    ? tr("حجزُك المضمون قريب — أكّده الآن، وإلا عاد لغيرك")
    : entry.offers > 0
      ? tr("{0} في فئة مركبتك — ورسمُ الضمان لك كاملاً", { 0: countBookings(entry.offers) })
      : tr("لك {0} — نسألك قبل الموعد بساعة", { 0: countBookings(entry.upcoming) });
  return (
    <div className="t2-gu-home">
      <button type="button" className={entry.asking ? "t2-hm-row t2-gu-entry asking" : "t2-hm-row t2-gu-entry"} onClick={onOpen}>
        <Icon name={entry.asking ? "schedule" : "event_upcoming"} fill />
        <span className="t2-hm-row-main">
          <span className="t2-hm-row-title">{title}</span>
          <div className="t2-hm-row-sub">{sub}</div>
        </span>
        <Icon name="chevron_left" className="go" />
      </button>
    </div>
  );
}

/** **خدماتك** — ستُّ بلاطاتٍ بلغة C04 (`homeTiles`: ما يعمل أوّلاً)، **و«الكل» حين تزيد** (§٦٢-ج/٤٣) — والشبكةُ وشاراتُها ونقطتُها
 *  من بيتها (`ServiceGrid`) فلا تفترق عن صفحة «الكل». */
function Services({
  tiles,
  subscription,
  progress,
  covered,
  attention,
  navigate,
}: {
  tiles: ServiceTile[];
  subscription: MySubscription | null;
  progress: MyProgress | null;
  covered: boolean;
  attention: boolean;
  navigate: NavigateFunction;
}) {
  // **الأكثرُ استعمالاً أوّلاً، والمطفأُ لدولته لا يظهر** (§١٠٩-د) — العدُّ يُقرأ مع كلِّ عودةٍ إلى الرئيسيّة (الشاشةُ تُركَّب من جديد)
  const [usage] = useState(readUsage);
  // **خدماتُ «حسابي» ثمّ بلاطاتُ اللوحة** — كانت بلاطاتِ اللوحة وحدَها فخلت رئيسيّةُ ليبيا (لا بلاطةَ لها) — `lib/captain-services.ts`
  const open = useHomeServices(tiles);
  if (open.length === 0) return null;
  return (
    <>
      <div className="t2-hm-svc-head">
        <span className="t2-hm-svc-title">{tr("خدماتك")}</span>
        {open.length > HOME_TILES ? (
          <button type="button" className="t2-hm-svc-all" onClick={() => navigate("/services")}>
            {tr("كل الخدمات")}
          </button>
        ) : null}
      </div>
      <ServiceGrid
        tiles={homeTiles(open, usage)}
        subscription={subscription}
        progress={progress}
        covered={covered}
        attention={attention}
        navigate={navigate}
      />
    </>
  );
}

