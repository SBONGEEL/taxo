/** الشاشة الرئيسية: خريطةٌ ملء الشاشة وورقةٌ سفلية (SPEC القسم 11.2–11.4).
 *
 * شاشةٌ واحدة بأربعة أطوار لا أربع شاشات: الخريطة هي نفسها في كل طور، وتبديلُ
 * المسار بينها يعيد بناء الخريطة ويُفقد التوسيط والسيارات المتحركة.
 *
 * | الطور | الورقة السفلية |
 * |---|---|
 * | `idle` | «إلى أين؟» + سيارات الكباتن القريبين تتحرك |
 * | `pick-dropoff` / `pick-pickup` | دبوسٌ ثابت في مركز الشاشة والخريطة تتحرك تحته |
 * | `confirm` | الفئة والسعر المقدّر وزر الطلب |
 * | رحلةٌ جارية | بطاقة التتبع (`TrackingSheet`) |
 *
 * والرحلة الجارية تسبق كل شيء: من فتح التطبيق ورحلتُه جارية يرى رحلته لا
 * حقلَ «إلى أين؟» — وهي تصل من `GET /rides/me/active` عند كل اتصالٍ بالمقبس.
 */

import { useWidgetFeed } from "@/lib/widget-feed";
import { nearestAirport } from "@/lib/widget-core";
import { isFirstRide, nothingDue, useFirstRide } from "@/lib/first-ride";
import { isOutcomeClosed, outcomeDecision } from "@/lib/outcome";
import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { ApiError } from "@/api/client";
import {
  createBooking,
  getAirports,
  getMyReferrals,
  getRouteLine,
  getStorefront,
  getWallet,
  listMyRides,
  estimateRide,
  requestRide,
  unreadCount,
  updateMe,
  getRidePayments,
} from "@/api/endpoints";
import type {
  Airport,
  Coordinates,
  GenderPreference,
  MyReferrals,
  Ride,
  RideForOther,
  RideHourly,
  RideParcel,
  Storefront,
  VehicleCategory,
  Wallet,
  RidePayments,
} from "@/api/types";
import { DestinationSearch } from "@/components/home/DestinationSearch";
import { RateCardHost } from "@/components/RateCard";
import type { RiderHomeProps } from "@/screens/t2/RiderHomeT2";
import type { ConfirmRideProps } from "@/components/home/useConfirmRide";
import { MapView, type MapHandle } from "@/components/map/MapView";
import type { DraftStop } from "@/components/home/StopsEditor";
import { useCountryConfig, useFeature, useMapboxToken } from "@/lib/config";
import { useRiderLauncher } from "@/lib/launcher";
import { useRiderBubbleBridge } from "@/lib/rider-bubble";
import { useBubbleAction } from "@/lib/bubble-actions";
import { useHaptics } from "@/lib/haptics";
import { useNativeFlags } from "@/lib/native-flags";
import { useRideLive } from "@/lib/ride-live";
import { useVolumeEmergency } from "@/lib/volume-emergency";
import { UNCONFIRMED_FLAG, useUnconfirmed, type PayableMethod } from "@/lib/payment";
import { useApproachMinutes, useNearestEta } from "@/lib/arrival";
import { usePickupSuggestion } from "@/lib/pickup-suggestion";
import { maybeAskForReview, noteCompletedRide } from "@/lib/in-app-review";
import { useBackLayer } from "@/lib/back-layers";
import { SEARCH_V2_FLAG } from "@/lib/place-search";
import { DEFAULT_CENTER, currentFix, currentPosition, reverseArea, reverseGeocode, type Place, type PositionFix } from "@/lib/geocode";
import { movedEnough, pickupLine as pickupConfirmLine, refreshOnResume, snapToRoad, type LocationState, type PickupSource } from "@/lib/pickup-confirm";
import {
  centerAvailable as permissionsCenterAvailable,
  openLocationServices,
  openPermission,
  readLocationSignals,
} from "@/lib/permissions-center";
import { actionFor, locationCause, messageFor, type LocationCause } from "@/lib/location-help";
import { noDestination } from "@/lib/hourly";
import { clearPendingRide, readPendingRide, savePendingRide } from "@/lib/ride-topup";
import { isActive, useRide } from "@/lib/ride";
import { useCoverNav } from "@/lib/navCover";
import { usePlaces } from "@/lib/places";
import { useSession } from "@/lib/session";
import { useTheme } from "@/lib/theme";
import { RiderHomeT2 } from "@/screens/t2/RiderHomeT2";
import { useRecordDestination, useSmartDestination } from "@/lib/smart-destination";
import { ConfirmRideT2 } from "@/screens/t2/ConfirmRideT2";
import {
  LocateButtonT2,
  MapHeaderT2,
  PickingSheetT2,
  PinT2,
  WhereToSheetT2,
} from "@/screens/t2/HomeMapT2";
import { ApproachChipT2, ThemeButtonT2, TrackingSheetT2, TripCardT2, useJustFound } from "@/screens/t2/TrackingT2";
import { OutcomeSheetT2 } from "@/screens/t2/OutcomeT2";
import { SheetModalT2 } from "@/screens/t2/MoneyT2"; import { language, tr } from "@/lib/i18n";
import { useOpenFlags } from "@/lib/open-layers";
import { useWomenService } from "@/lib/women";
import { quickChips, readNextCategory, shownCategories, writeNextCategory } from "@/screens/t2/HomeCarsT2";
import { PlaceSuggestSheet, type SuggestTarget } from "@/components/map/PlaceSuggestSheet";

type Phase = "idle" | "pick-pickup" | "pick-dropoff" | "pick-stop" | "confirm";

/** **أوّلُ ما تبدأ به ورقةُ الساعات** (§٦٣-ج/٥) — ساعةٌ واحدة (أدنى ما يُقبل في كلِّ سوق، فلا يتجاوز سقفاً لم يُقرأ بعد) **من المحفظة**:
 *  الخيارُ الذي لا يحتاج الكبتنُ معه شيئاً بيده؛ والراكبُ يبدّلهما في الورقة. */
const HOURLY_START: RideHourly = { hours: 1, prepay: "wallet" };

/** ما يحمله «أعد الطلب» — نقطتان وعنواناهما، **بلا محطاتٍ ولا سعر**. */
interface AgainState {
  pickup: Coordinates;
  pickupAddress: string | null;
  dropoff: Coordinates;
  dropoffAddress: string | null;
}

/** **سببُ غياب الموقع** (§١٠٩-ج) — رمزُ المتصفّح مع ما يقوله الغلاف (إذنُ التطبيق وزرُّ GPS) */
async function diagnoseFix(fix: Exclude<PositionFix, { kind: "fix" }>): Promise<LocationCause> {
  const signals = await readLocationSignals();
  return locationCause({ errorCode: fix.code ?? null, ...signals });
}

/** **الوجهاتُ الأخيرةُ للودجة** (SPEC §١١٠) — من رحلاته المنتهية، بلا تكرارٍ وبعنوانٍ مكتوب، ثلاثٌ على الأكثر. */
function recentDestinations(rides: Ride[]): Place[] {
  const seen = new Set<string>();
  const out: Place[] = [];
  for (const row of rides) {
    const name = row.dropoff_address?.trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    out.push({ id: `recent:${row.id}`, name, address: name, coordinates: { lat: row.dropoff.lat, lng: row.dropoff.lng } });
    if (out.length === 3) break;
  }
  return out;
}

export function HomeScreen() {
  const navigate = useNavigate();
  // مبدّلُ السِمة في رأس الخريطة (قرار 25) — **إضافةً** إلى صفِّ الإعدادات لا
  // بدلاً منه: من يبدّلها لأن الشمس على الشاشة يبدّلها وهو ينظر إلى الخريطة
  const { dark, setChoice } = useTheme();
  // **عنوانُ الدبوس يُقرأ أثناء التحريك** (تصميمُ `pgPinMap`): بغيره تؤكّد
  // نقطةً لا تعرف أين هي — والخريطةُ وحدها لا تقول «الجبيهة» ولا «شارع كذا».
  // **ومهلةٌ بعد سكون الحركة لا نداءٌ لكل إطار**: `onMoveEnd` يقع مرةً لكل
  // سحبة، لكن سحبتين متتاليتين ندءان، فيُلغى الأولُ بعلَمِ إبطال
  const [pinAddress, setPinAddress] = useState<string | null>(null);
  const [pinLoading, setPinLoading] = useState(false);
  const { user, refreshUser } = useSession();
  const { places } = usePlaces();
  const location = useLocation();
  const { ride, drivers, driverPing, setViewport, refresh, setRide } = useRide();
  const token = useMapboxToken();
  const countryConfig = useCountryConfig(user?.country_code);
  const map = useRef<MapHandle>(null);

  const fallback = DEFAULT_CENTER[user?.country_code ?? "JO"];
  const [center, setCenter] = useState<Coordinates>(fallback);
  const [phase, setPhase] = useState<Phase>("idle");
  const [searchOpen, setSearchOpen] = useState(false);
  // **عمّا تسأل قائمةُ البحث** (SPEC §١٠٤/١٦) — الوجهةُ كما كانت، **والانطلاقُ والمحطاتُ بالقائمة نفسِها حين `places_search_v2` مشتعل**
  const searchV2 = useFeature(user?.country_code, SEARCH_V2_FLAG);
  const [searchFor, setSearchFor] = useState<"dropoff" | "pickup" | "stop">("dropoff");
  const openSearch = (target: "dropoff" | "pickup" | "stop") => {
    setSearchFor(target);
    setSearchOpen(true);
  };
  /** **مطاراتُ السوق صفوفاً أولى في البحث** — من بلاطة «المطار» وحدَها، و`undefined` لكلِّ بابٍ غيرِه. */
  const [airportPicks, setAirportPicks] = useState<Place[] | undefined>(undefined);
  const [pickup, setPickup] = useState<Coordinates | null>(null);
  const [pickupAddress, setPickupAddress] = useState<string | null>(null);
  // **نقطةُ الانطلاق = الموقعُ الحاليّ** (أمرُ المالك ٢٠٢٦-١١-١٩): آخرُ نقطةٍ وضعها التطبيقُ نفسُه من GPS (أو ألصقها بالطريق) ودقّتُها.
  // **ومصدرُ الانطلاق مشتقٌّ لا مخزَّن**: يساويها ⇐ «gps»، وإلا فقد وضعه الراكبُ بيده (دبّوس، بحث، محفوظ، أخير، اقتراح) — فلا
  // يحتاج كلُّ بابٍ يضع الانطلاقَ أن يتذكّر وسمَه، وما لم يُوسَم لا يُقرأ «موقعك الحالي» خطأً.
  const [autoPickup, setAutoPickup] = useState<{ point: Coordinates; accuracy_m: number | null } | null>(null);
  const [locationState, setLocationState] = useState<LocationState>("unknown");
  // **«لم نتمكن من تحديد موقعك»** (أمرُ المالك ٢٠٢٦-١١-٢٠، SPEC §١٠٩-ج) — السببُ حين لا قراءة، و`null` حين وُجد الموقع؛
  // و«تحديث الموقع الحالي» طلبٌ واحدٌ في كلِّ مرّة (`locatingRef`) لا طلباتٌ تتراكم بالنقر
  const [locationHelp, setLocationHelp] = useState<LocationCause | null>(null);
  const [locating, setLocating] = useState(false);
  const locatingRef = useRef(false);
  const pickupSource: PickupSource =
    pickup && autoPickup && pickup.lat === autoPickup.point.lat && pickup.lng === autoPickup.point.lng ? "gps" : "manual";
  const [dropoff, setDropoff] = useState<Coordinates | null>(null);
  const [dropoffAddress, setDropoffAddress] = useState<string | null>(null);
  // المحطاتُ الوسيطة **بترتيبها** — تُرتَّب وتُحذف هنا قبل التأكيد، فلا
  // مسارَ لتعديلها على رحلةٍ قائمة (SPEC القسم 5.10)
  const [stops, setStops] = useState<DraftStop[]>([]);
  // ارتدّ الطلبُ بسبب تفضيلٍ لا تستطيع تغييره — فيُفتح لها الباب
  const [blockedByPreference, setBlockedByPreference] = useState(false);
  // **ارتدّ بـ٤٠٢ لدفعِ رحلةٍ سابقة** (`design/PAYMENTS-UNCONFIRMED.md` §٧) — ويُفتح له بابُ «رحلةٌ لم يكتمل دفعها»
  const [blockedByPayment, setBlockedByPayment] = useState(false);
  // **المدفوعاتُ غيرُ المؤكَّدة** (SPEC §٦٤-ز): مفتاحُ السوق يحكم أتُرسل الطريقةُ مع الطلب وأيُرسم شريطُ «تأكيدٌ ينتظرك»
  const unconfirmedOn = useFeature(user?.country_code, UNCONFIRMED_FLAG);
  const unconfirmed = useUnconfirmed(unconfirmedOn);
  const [requesting, setRequesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // **«طُويت» في السياق لا هنا** (SPEC §٧٦-س): حالٌ داخل الرئيسية كانت تُنسى حين تُفكّ — والذهابُ إلى الدفع يفكّها
  const { closeOutcome } = useRide();
  /** **جوابُ الخادم عن دفع الخاتمة المعروضة** — `undefined` لم يُسأل بعد، و`null` تعذّر السؤال */
  const [outcomeCheck, setOutcomeCheck] = useState<{ id: string; payments: RidePayments | null } | null>(null);
  // **قراءةٌ واحدةٌ عند فتح الرئيسية** لا استفتاءٌ دوريّ: ما يصل والتطبيقُ مفتوح
  // يصل على المقبس (`Toasts`)، وما فاتها يُقرأ حين تعود — فاستفتاءٌ كلَّ ثوانٍ
  // يسأل عن جوابٍ لا يتغيّر إلا بحدثٍ نراه أصلاً
  const [unreadNotifications, setUnreadNotifications] = useState(false);
  // **أبوابُ الرئيسيةِ الجديدة** (تصميمُ `home Rider`): الرصيدُ، والبلاطاتُ
  // واللافتاتُ معاً في نداءٍ واحد، وجائزةُ الإحالة، وآخرُ رحلاته.
  //
  // **وكلُّها `null` حتى تصل** — **ولا يُرسم صفرٌ مكانَ «لم يُعرف بعد»**، ولا
  // عنوانٌ فوق قائمةٍ فارغة.
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [storefront, setStorefront] = useState<Storefront | null>(null);
  const [referrals, setReferrals] = useState<MyReferrals | null>(null);
  const [recent, setRecent] = useState<Ride[]>([]);
  useEffect(() => {
    let cancelled = false;
    unreadCount()
      .then((body) => !cancelled && setUnreadNotifications(body.unread > 0))
      .catch(() => undefined); // جرسٌ بلا نقطةٍ أهونُ من شاشةِ خطأ
    getWallet()
      .then((body) => !cancelled && setWallet(body))
      .catch(() => undefined);
    getStorefront()
      .then((body) => !cancelled && setStorefront(body))
      .catch(() => undefined);
    getMyReferrals()
      .then((body) => !cancelled && setReferrals(body))
      .catch(() => undefined);
    // **ثلاثٌ لا عشرون**: الشريطُ أفقيٌّ وثلاثُ بطاقاتٍ تملؤه، **وزرُّ «الكل»
    // هو البابُ إلى الباقي** — فقراءةُ عشرين لعرض ثلاثٍ حملٌ بلا قارئ
    listMyRides(3, 0)
      .then(
        (body) =>
          !cancelled &&
          // **الغلافُ لا الرحلة**: `RideListItem` يحمل معها النزاعَ والمدفوع
          setRecent(body.map((row) => row.ride).filter((row) => !isActive(row))),
      )
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const tracking = isActive(ride);

  // **شارةُ الموقع في رأس رئيسية TAXO 2.0** (§٦١-د): اسمُ منطقة نقطة الانطلاق — **من Mapbox لا تخميناً**، ونقطتُها هي هي
  // (موقعُ الجهاز أو ما وضعه بالدبوس). **وبلا نقطةٍ أو بلا جوابٍ لا شارة.**
  const [area, setArea] = useState<string | null>(null);
  // **ومن النداء نفسِه عنوانُها كاملاً** — سطرُ «من» في «R06» حين لا عنوانَ غيرُه (موقعُ الجهاز لا يُسمّى)، **للنهاريّ وحدَه**:
  // الورقةُ القائمةُ تقرأ `pickupAddress` كما كانت
  const [pickupLine, setPickupLine] = useState<string | null>(null);
  useEffect(() => {
    if (!token || !pickup) return;
    const controller = new AbortController();
    void reverseArea(token, pickup, controller.signal).then((reading) => {
      if (controller.signal.aborted) return;
      setArea(reading.area);
      setPickupLine(reading.address);
    });
    return () => controller.abort();
    // النقطةُ بإحداثيّتيها لا بهويّة الكائن: كائنٌ جديدٌ للنقطة نفسِها لا يعيد السؤال
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, pickup?.lat, pickup?.lng]);

  // **«نسائية» تبدأ هذا الطلبَ بـ«كبتنة فقط»** (§٦١-د/ج) — والراكبةُ تغيّره بنفسها في ورقة الطلب، ولا شيءَ آليّ
  const [presetPreference, setPresetPreference] = useState<GenderPreference | undefined>();
  // **و«جدولي الرحلة لوقت لاحق» (RW3، §٦٢-ج/٢٣) تفتحها بفئة تلك الرحلة ومنتقي الموعد مفتوحاً** — `null` في كلِّ طلبٍ غيرِه
  const [presetSchedule, setPresetSchedule] = useState<VehicleCategory | null>(null);
  // **سياراتُ الرئيسيّة** (SPEC §١١١): الفئةُ التي لمسها في صفِّ الرئيسيّة تُختار للطلب التالي — في هذا الهاتف وحدَه، ولا تُرسل شيئاً
  const homeCarsOn = useFeature(user?.country_code, "home_cars");
  const homeWomen = useWomenService();
  const [nextCategory, setNextCategory] = useState<VehicleCategory | null>(() => readNextCategory());
  // **شريحةُ «المطار» تحت «إلى أين؟»** (أمرُ المالك ٢١/١١ الثاني، الجزء ٢/٢): أقربُ مطارٍ **حقيقيٍّ** من مطارات السوق (`GET /airports`) —
  // تُقرأ مرّةً حيث الرئيسيّةُ الجديدةُ والمطارُ مشتعلان، وبلا مطارٍ قريبٍ لا شريحة
  const homeAirportOn = useFeature(user?.country_code, "airport_enabled");
  const [homeAirports, setHomeAirports] = useState<Airport[] | null>(null);
  useEffect(() => {
    if (!homeCarsOn || !homeAirportOn || !user) return;
    let alive = true;
    getAirports()
      .then((list) => {
        if (alive) setHomeAirports(list);
      })
      .catch(() => {
        if (alive) setHomeAirports([]);
      });
    return () => {
      alive = false;
    };
  }, [homeCarsOn, homeAirportOn, user]);
  // **«ارفع سعرك»** (§٩٢-أ/٧) — سعرُ الطلب السابق يُفتح به التفاوضُ في الورقة؛ ويُمحى مع كلِّ ما يُمحى معه الحجز
  const [presetOffer, setPresetOffer] = useState<string | null>(null);
  // **وبلاطةُ «طرد» تبدأه طلبَ طرد** (§٦٣-ج/٤): الوجهةُ ثمّ ورقتُه. **ومسوّدتُه هنا لا في ورقة الطلب** — إضافةُ محطةٍ تطوي الورقةَ
  // ثمّ تعيدها، فمسوّدةٌ فيها تضيع ويُعاد إقرارُ الشروط والمستلمُ من أوّله
  const [parcelMode, setParcelMode] = useState(false);
  const [parcelDraft, setParcelDraft] = useState<RideParcel | null>(null);
  // **«أحضر غرضي»** (§٧٢-ج/١، لوحتُه R3): طردٌ معكوس — **أوّلُ ما يُختار مكانُ الغرض فيصير انطلاقاً، وموقعُه الحاليُّ وجهةً**؛
  // و`fetchPlaced` يقول إن مكانَ الغرض اختير — فما يُختار بعده وجهةٌ كأيِّ طلب («أو عنوانٌ يختاره»)
  const [parcelFetch, setParcelFetch] = useState(false);
  const [fetchPlaced, setFetchPlaced] = useState(false);
  const endParcel = () => {
    setParcelMode(false);
    setParcelDraft(null);
    setParcelFetch(false);
    setFetchPlaced(false);
  };
  const fetchItemStage = parcelMode && parcelFetch && !fetchPlaced;
  // **وبلاطةُ «بالساعة» تبدأ طلبَ ساعات** (§٦٣-ج/٥): الوجهةُ اختياريّةٌ («بلا وجهة» في منتقيها)، ثمّ ورقةُ الطلب بكتلة الساعات.
  // **ومسوّدتُها هنا كمسوّدة الطرد** — الساعاتُ ومن أين يُدفع محجوزُها تبقى إن طُويت الورقةُ لتعديل الوجهة. **ووجهةٌ لم تُختر
  // تبقى `null` هنا** (فلا يُرسم دبوسُها) **وتُرسل نقطةُ الانطلاق مكانَها** بعقد الخلفية (`target` أدناه)
  const [hourlyMode, setHourlyMode] = useState(false);
  // **مكانٌ لُمس على الخريطة** (أمرُ المالك ١٨/١١ الثاني §٣/٣) — يُعرض اسمُه وخياران، ولا يُختار شيءٌ قبل أن يضغط
  const [tappedPlace, setTappedPlace] = useState<{ name: string; lat: number; lng: number; kind?: string } | null>(null);
  // **الخريطةُ المفتوحة** (أمرُ المالك ١٨/١١ السابع): مفاتيحُ السوق، وطبقةُ الازدحام باختيار الراكب (تُحفظ في جهازه)، وورقةُ الاقتراح
  const openFlags = useOpenFlags();
  const [liveTraffic, setLiveTraffic] = useState(() => {
    try {
      return localStorage.getItem("taxo.map.traffic") === "1";
    } catch {
      return false;
    }
  });
  const [suggestTarget, setSuggestTarget] = useState<SuggestTarget | null>(null);
  function toggleTraffic() {
    setLiveTraffic((on) => {
      try {
        localStorage.setItem("taxo.map.traffic", on ? "0" : "1");
      } catch {
        // تخزينٌ محجوب — يبقى الاختيارُ لهذه الجلسة
      }
      return !on;
    });
  }
  const [hourlyDraft, setHourlyDraft] = useState<RideHourly>(HOURLY_START);
  const endHourly = () => {
    setHourlyMode(false);
    setHourlyDraft(HOURLY_START);
  };

  // **مسارُ الرحلة على الطرق** (البند ٨): يُقرأ **مرةً لكل رحلة** بعد القبول —
  // الخلفيةُ جمّدته على الرحلة لحظتَها، فقراءةٌ ثانية تعيد الشيءَ نفسَه.
  // ويُصفَّر بتبدّل الرحلة كي لا يبقى خطُّ رحلةٍ انتهت على خريطة التالية
  const [routeLine, setRouteLine] = useState<number[][] | null>(null);
  /** **مسارُ الأجرة قبل الطلب** (SPEC §١٠٢) — تضعه ورقةُ الطلب الجديدة وحدَها، ومطفأةً لا يُكتب أبداً */
  const [previewLine, setPreviewLine] = useState<number[][] | null>(null);
  // **ومفتاحُه الرحلةُ ووجهتُها** — «تعديل الوجهة» (SPEC §١٠٩-أ/٥) يمحو الخطَّ في الخلفيّة فيُجلب إلى الوجهة الجديدة
  const drawableRide = ride && tracking && ride.status !== "searching" && ride.driver
    ? ride.id
    : null;
  const routeKey = drawableRide ? `${drawableRide}:${ride!.dropoff.lat},${ride!.dropoff.lng}` : null;
  useEffect(() => {
    if (!drawableRide) {
      setRouteLine(null);
      return;
    }
    let cancelled = false;
    getRouteLine(drawableRide)
      .then((line) => {
        // قائمةٌ فارغةٌ جوابٌ صحيح: تُرسم الدبابيسُ وحدها بلا خطأ يُعرض
        if (!cancelled) setRouteLine(line.points.length >= 2 ? line.points : null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey]);

  // رحلةٌ انتهت أو أُلغيت تبقى على الشاشة حتى يراها صاحبها: شاشة الدفع تلي
  // `completed` مباشرةً في تدفّق القسم 5، و«لم نجد كبتناً» خبرٌ يُقرأ لا حالةٌ
  // تختفي. ويطويها المستخدم بيده
  // **«رحلتك الأولى علينا»** (`lib/first-ride`) — تُسأل ثانيةً مع كلِّ حالٍ للرحلة؛ و`quoteTurn` يبني ورقةَ التأكيد من جديد إن لم تعد له
  const first = useFirstRide(user !== null && user !== undefined, ride ? `${ride.id}:${ride.status}` : null);
  const [quoteTurn, setQuoteTurn] = useState(0);
  // **ولا تُفتح نافذةُ الدفع إلا لما يقول الخادمُ الآن إنه مستحقّ** (SPEC §٧٦-س، `lib/outcome`): رحلةٌ دُفعت لا تعيدها عودةٌ إلى هنا
  const finished = ride && !tracking ? ride : null;
  const checked = finished && outcomeCheck?.id === finished.id ? outcomeCheck.payments : undefined;
  const decision = finished ? outcomeDecision(finished.status, isOutcomeClosed(finished.id), checked) : "forget";
  useEffect(() => {
    if (!finished || finished.status !== "completed" || isOutcomeClosed(finished.id)) return;
    let cancelled = false;
    getRidePayments(finished.id)
      .then((payments) => !cancelled && setOutcomeCheck({ id: finished.id, payments }))
      .catch(() => !cancelled && setOutcomeCheck({ id: finished.id, payments: null }));
    return () => {
      cancelled = true;
    };
  }, [finished?.id, finished?.status]);
  useEffect(() => {
    if (!finished || decision !== "forget") return;
    // **رحلةٌ أولى دُفعت كلُّها** لا شاشةَ دفعٍ توصل إلى التقييم — فيُفتح مباشرةً، مرّةً واحدة
    const rate = finished.status === "completed" && isFirstRide(finished) && nothingDue(finished.due_amount) && !isOutcomeClosed(finished.id);
    closeOutcome(finished.id);
    if (rate) navigate(`/rides/${finished.id}/rate`);
  }, [finished, decision, closeOutcome]);
  const outcome = finished && decision === "show" ? finished : null;
  // **الورقةُ تغطّي الشريطَ ما دامت مفتوحة**، وتكشفه حين تُطوى — لا «ما دامت رحلةٌ معروضة» (`navBarHidden`)
  useCoverNav(outcome !== null);

  // أول رسمة: موقع الجهاز إن سُمح، وإلا مركزُ الدولة (SPEC القسم 11.3) — **والانطلاقُ هو الموقعُ الحاليّ تلقائيّاً** (أمرُ المالك
  // ٢٠٢٦-١١-١٩/١): لا شيءَ يسأل عنه قبل الوجهة. **وما وُضع قبله بيدٍ أو بـ«أعد الطلب» يبقى** (`current ?? …`).
  useEffect(() => {
    let cancelled = false;
    currentFix().then((fix) => {
      if (cancelled) return;
      if (fix.kind !== "fix") {
        // **مهلةٌ بلا جوابٍ ليست رفضاً** — لا يُقال للراكب «مطفأ» وهو ليس كذلك
        if (fix.kind === "denied") setLocationState("denied");
        void diagnoseFix(fix).then((cause) => {
          if (!cancelled) setLocationHelp(cause);
        });
        return;
      }
      setLocationHelp(null);
      setLocationState("granted");
      setCenter(fix.point);
      setPickup((current) => current ?? fix.point);
      setAutoPickup((current) => current ?? { point: fix.point, accuracy_m: fix.accuracy_m });
      map.current?.flyTo(fix.point, 15);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // **يُحدَّث الموقعُ الحاليّ عند العودة من الخلفيّة** (٥/الأخير) — **إلا إن غيّر الراكبُ الانطلاقَ بيده**، ولا وسطَ رحلة. والقيمُ من
  // مرجعٍ يُحدَّث كلَّ رسمة: المستمعُ يُسجَّل مرّةً ويقرأ آخرَ حال
  const resumeState = useRef({ pickupSource, tracking, auto: autoPickup });
  resumeState.current = { pickupSource, tracking, auto: autoPickup };
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      const { pickupSource: source, tracking: busy, auto } = resumeState.current;
      if (!refreshOnResume(source, busy)) return;
      void currentFix().then((fix) => {
        if (fix.kind === "denied") setLocationState("denied");
        if (fix.kind !== "fix") return;
        setLocationState("granted");
        const latest = resumeState.current;
        if (!refreshOnResume(latest.pickupSource, latest.tracking)) return;
        if (!movedEnough(auto?.point ?? null, fix.point)) {
          // **لم يتحرّك**: الدقّةُ وحدَها تُحدَّث (قد تتحسّن بعد العودة) والنقطةُ كما هي
          setAutoPickup((current) => (current ? { ...current, accuracy_m: fix.accuracy_m } : current));
          return;
        }
        setPickup(fix.point);
        setPickupAddress(null);
        setAutoPickup({ point: fix.point, accuracy_m: fix.accuracy_m });
      });
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  /** **«تحديث الموقع الحالي»** (§١٠٩-ج) — طلبٌ واحدٌ في كلِّ مرّة؛ وُجد ⇐ تختفي الرسالةُ وتنتقل الخريطةُ إليه، وإلا يُقال السببُ الجديد */
  async function refreshLocation() {
    if (locatingRef.current) return;
    locatingRef.current = true;
    setLocating(true);
    try {
      const fix = await currentFix();
      if (fix.kind !== "fix") {
        if (fix.kind === "denied") setLocationState("denied");
        setLocationHelp(await diagnoseFix(fix));
        return;
      }
      setLocationHelp(null);
      setLocationState("granted");
      setCenter(fix.point);
      setPickup((current) => current ?? fix.point);
      setAutoPickup((current) => current ?? { point: fix.point, accuracy_m: fix.accuracy_m });
      map.current?.flyTo(fix.point, 15);
    } finally {
      locatingRef.current = false;
      setLocating(false);
    }
  }
  const refreshLocationRef = useRef(refreshLocation);
  refreshLocationRef.current = refreshLocation;

  // **إعادةُ المحاولة تلقائيّاً عند العودة من الإعدادات** (§١٠٩-ج) — والمستمعُ قائمٌ ما دامت الرسالةُ معروضةً وحدَها
  useEffect(() => {
    if (!locationHelp) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") void refreshLocationRef.current();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [locationHelp]);

  // **«أعد الطلب»**: يصل بنقطتَي رحلةٍ مضت في حالة التنقّل، فتُفتح شاشةُ
  // التأكيد بهما مباشرةً (`FUTURE-FEATURES` بند 3). و`replace` بعدها: رجوعٌ
  // إلى الخلف ثم تقدّمٌ لا يجوز أن يعيد فتحها من جديد
  useEffect(() => {
    const again = (location.state as { again?: AgainState } | null)?.again;
    if (!again) return;
    setPickup(again.pickup);
    setPickupAddress(again.pickupAddress);
    setDropoff(again.dropoff);
    setDropoffAddress(again.dropoffAddress);
    // **«أعد الطلب» رحلةٌ لا طرد** — وطردٌ بدأته البلاطةُ قبلها لا يلحقها. **ولا ساعات** (§٦٣-ج/٥) كذلك
    setParcelMode(false);
    setParcelDraft(null);
    setHourlyMode(false);
    setHourlyDraft(HOURLY_START);
    setPhase("confirm");
    window.history.replaceState({}, "");
  }, [location.state]);

  // مركز الخريطة يذهب للخلفية فترسل السيارات حوله — لا سياراتَ بلا مركز
  useEffect(() => {
    if (!tracking) setViewport(center);
  }, [center, tracking, setViewport]);

  /** **سياراتٌ حولك أثناء البحث** (R07، §٦٢-ج/٢٧) — والمقبسُ يبثّها أصلاً ما لم يُسنَد كبتن (`ws/routes.py`: «أثناء الرحلة يرى
   *  الراكب كبتنه وحده»)، **وكانت الخريطةُ ترمي ما يصل**. **ولا تُرسم سيارةٌ لن تأتي**: ما يُرسم من صنف الرحلة وحدَه كما يوزّع
   *  التوزيعُ (`presence.vehicle_category == ride.vehicle_category`). **والطلبُ المفتوحُ وحدَه** («أي كبتن» في الرحلة وفي الملفّ):
   *  الخلفيةُ ترشّح القائمةَ بتفضيل الملفّ لا الرحلة (`drivers.nearby_available`)، **وعدُّ الكبتنات المتاحات بندٌ غيرُه** (§٦٢-ج/٢٨،
   *  مطفأٌ يتبع الخدمةَ النسائية) — فطلبُ «كبتنة فقط» يبقى بالرادار وحده كما كان. **و`null` = لا شيءَ يُرسم ولا يُعدّ**. */
  const searchingNow = ride?.status === "searching" || ride?.status === "requested";
  // **«تم العثور على كبتن» يُحسب هنا لا في الورقة** — الورقةُ تُركَّب من جديدٍ مع كلِّ حال (`key` أدناه) فلا تعرف ما قبلها
  const justFound = useJustFound(ride ?? null);
  const carsWhileSearching =
    ride && searchingNow && ride.gender_preference === "any" && (user?.ride_gender_preference ?? "any") === "any"
      ? drivers.filter((driver) => driver.vehicle_category === ride.vehicle_category)
      : null;
  // **والبحثُ يسأل حول نقطة انطلاقه** لا حول آخر ما كانت عليه الكاميرا قبل الطلب — منها يقع التوزيع ومنها يتّسع الرادار
  const searchFrom = carsWhileSearching !== null && ride ? ride.pickup : null;
  useEffect(() => {
    if (searchFrom) setViewport(searchFrom);
    // النقطةُ بإحداثيّتيها لا بهويّة الكائن — كلُّ إطارٍ يحمل رحلةً بكائنٍ جديد
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchFrom?.lat, searchFrom?.lng, setViewport]);

  // **أثناء الرحلة يؤطّر مراقبُ الورقة الملتصقة** (R07–R09، أدناه) — فوقها لا تحتها، **في المظهرين** (§٦٢/٣ و/٨). وكان هنا إطارٌ
  // ثانٍ بالحشو الثابت لليليّ وحدَه، حين كان الليليُّ يرسم الشاشةَ القديمة

  const describe = useCallback(
    async (point: Coordinates, target: "pickup" | "dropoff") => {
      if (!token) return;
      const address = await reverseGeocode(token, point);
      if (target === "pickup") setPickupAddress(address);
      else setDropoffAddress(address);
    },
    [token],
  );

  /** **مكانُ الغرض انطلاقاً، وموقعُه الحاليُّ وجهةً** (§٧٢-ج/١) — وبلا موقعٍ معروفٍ تُختار الوجهةُ بالدبوس بعده. */
  function placeItem(point: Coordinates, address: string | null) {
    const here = pickup;
    setFetchPlaced(true);
    setPickup(point);
    setPickupAddress(address);
    if (!here) {
      setPhase("pick-dropoff");
      return;
    }
    setDropoff(here);
    setDropoffAddress(pickupAddress ?? pickupLine ?? tr("موقعي الحالي"));
    setPhase("confirm");
    map.current?.fitBounds(point, here);
  }

  /** **انطلاقٌ من قائمة البحث** (§١٠٤/١٦) — نقطتُه إحداثيّاتُ النتيجة كما وصلت، **كما يضعها الدبوسُ تماماً** (`confirmPin`) */
  function pickPickup(place: Place) {
    setPickup(place.coordinates);
    setPickupAddress(place.address || place.name);
    setPhase(dropoff || hourlyMode ? "confirm" : "idle");
    if (dropoff) map.current?.fitBounds(place.coordinates, dropoff);
    else map.current?.flyTo(place.coordinates, 15);
  }

  /** **محطةٌ من قائمة البحث** — تُضاف كما يضيفها الدبوس، بعنوانها من النتيجة */
  function pickStop(place: Place) {
    setStops((current) => [...current, { ...place.coordinates, address: place.address || place.name }]);
    setPhase("confirm");
  }

  /** **«موقعي الحالي» انطلاقاً** — وبلا إذن موقعٍ يُختار بالدبوس */
  function pickHere() {
    void currentPosition().then((position) => {
      if (!position) {
        setPhase("pick-pickup");
        return;
      }
      setCenter(position);
      setPickup(position);
      // **«موقعي الحالي» يعيد الانطلاقَ إلى GPS** — فيُقال «موقعك الحالي» ويُحدَّث عند العودة كما في أوّل فتح
      setAutoPickup({ point: position, accuracy_m: null });
      setLocationState("granted");
      void describe(position, "pickup");
      setPhase(dropoff || hourlyMode ? "confirm" : "idle");
      map.current?.flyTo(position, 15);
    });
  }

  /** **المكانُ الملموسُ انطلاقاً أو وجهة** — الوجهةُ بالباب نفسِه الذي يختار منه البحثُ (`pickPlace`)، والانطلاقُ كما يثبّته الدبوس */
  function choosePlaceAs(role: "pickup" | "dropoff") {
    const place = tappedPlace;
    setTappedPlace(null);
    if (!place) return;
    const point = { lat: place.lat, lng: place.lng };
    if (role === "dropoff") {
      pickPlace({ id: `map:${place.lat},${place.lng}`, name: place.name, address: place.name, coordinates: point });
      return;
    }
    setPickup(point);
    setPickupAddress(place.name);
    setCenter(point);
    setPhase(dropoff || hourlyMode ? "confirm" : "idle");
  }

  function pickPlace(place: Place) {
    if (fetchItemStage) {
      placeItem(place.coordinates, place.address || place.name);
      return;
    }
    setDropoff(place.coordinates);
    setDropoffAddress(place.address || place.name);
    // **بلا انطلاقٍ معروفٍ يُختار بالدبّوس أوّلاً** (اختبارُ طلب الرحلة ٢٠٢٦-١١-١٩، الإذنُ مرفوض): كانت الورقةُ تُطلب ولا تُبنى بلا انطلاق،
    // فعادت قائمةُ البحث تقول «موقعي الحالي» عن موقعٍ لا يُعرف — و`confirmPin` يفتح الورقةَ بعده لأن الوجهةَ قائمة
    setPhase(pickup ? "confirm" : "pick-pickup");
    if (pickup) map.current?.fitBounds(pickup, place.coordinates);
  }

  /** **«أعِد الرحلة»** (تصميمُ `home Rider`) — **وجهةُ رحلةٍ ماضيةٍ في ورقة
   *  التأكيد**، لا طلبٌ يُرسل بلمسة.
   *
   *  **وثلاثةٌ لا تُنسخ من الرحلة القديمة**:
   *  1. **نقطةُ الانطلاق**: أين هو **الآن** لا أين كان — ونسخُها تضع كبتناً
   *     على رصيفٍ غادره الراكبُ منذ يومين.
   *  2. **الأجرة**: تُحسب في الخلفية لحظتَها (§14)، **والقديمةُ تعريفةُ يومها**.
   *  3. **المحطاتُ الوسيطة**: مسارٌ يُعاد بمحطاتٍ لم يطلبها **أغلى بلا إذنه**.
   *
   *  **فالمنسوخُ الوجهةُ وحدَها** — ومنها إلى الورقة التي يراجعها ويضغط. */
  function repeatRide(past: Ride) {
    pickPlace({
      id: `ride:${past.id}`,
      name: past.dropoff_address ?? tr("الوجهة"),
      address: past.dropoff_address ?? "",
      coordinates: past.dropoff,
    });
  }

  /** **ضبطُ الانطلاق بالدبّوس يبدأ من الانطلاق نفسِه** — قِيس في اختبار طلب الرحلة ٢٠٢٦-١١-١٩: «تغيير» من الورقة فتح الدبّوسَ حيث وقفت
   *  الخريطةُ آخرَ مرّة (على الوجهة)، **فمن ضغط «تأكيد» بلا تحريكٍ جعل الوجهةَ انطلاقاً**. */
  function adjustPickup() {
    if (pickup) map.current?.flyTo(pickup, 17);
    setPhase("pick-pickup");
  }

  function confirmPin() {
    const point = map.current?.center() ?? center;
    if (phase === "pick-pickup") {
      setPickup(point);
      void describe(point, "pickup");
      // **والساعاتُ بلا وجهةٍ ورقتُها بعد الانطلاق مباشرةً** (§٦٣-ج/٥) — الوجهةُ اختياريّة فلا يُعاد إلى «إلى أين؟»
      setPhase(dropoff || hourlyMode ? "confirm" : "idle");
      return;
    }
    if (phase === "pick-stop") {
      // العنوانُ يُطلب بعد الإضافة فيظهر السطر فوراً ثم يُستبدل باسمه
      setStops((current) => [...current, { ...point, address: null }]);
      setPhase("confirm");
      if (token) {
        const index = stops.length;
        void reverseGeocode(token, point).then((address) =>
          setStops((current) =>
            current.map((stop, at) => (at === index ? { ...stop, address } : stop)),
          ),
        );
      }
      return;
    }
    // **ومكانُ الغرض بالدبوس انطلاقٌ** (§٧٢-ج/١) — وعنوانُه يُسأل بعده كعنوان كلِّ انطلاق
    if (fetchItemStage) {
      placeItem(point, null);
      void describe(point, "pickup");
      return;
    }
    setDropoff(point);
    void describe(point, "dropoff");
    // **وبالدبّوس كذلك** — بلا انطلاقٍ معروفٍ يُختار هو قبل الورقة
    setPhase(pickup ? "confirm" : "pick-pickup");
    if (pickup) map.current?.fitBounds(pickup, point);
  }

  /** **«بلا وجهة»** (§٦٣-ج/٥) — الرحلةُ بالساعة بنقطة انطلاقها وحدَها: ورقةُ الطلب بلا وجهة (ووجهةٌ اختيرت قبلها تُمحى — هذا
   *  اختيارُه الآن). **وبلا انطلاقٍ معروفٍ** (موقعٌ لم يُسمح به) **يُختار أوّلاً بالدبوس**، ثمّ تُفتح الورقةُ من `confirmPin`. */
  function skipDestination() {
    setDropoff(null);
    setDropoffAddress(null);
    setStops([]);
    setPhase(pickup ? "confirm" : "pick-pickup");
  }

  /** حجزٌ لموعد (12-ط) — **لا يُنشئ رحلةً ولا يغيّر شاشة**: الحجزُ ليس رحلة،
   * فتبقى الرئيسيةُ كما هي ويُذهب به إلى «رحلاتي المجدولة» ليراه مكتوباً. */
  async function schedule(
    category: VehicleCategory,
    preference: GenderPreference,
    when: string,
    guaranteed: boolean,
    firstRide?: boolean,
  ) {
    if (!pickup || !dropoff) return;
    setRequesting(true);
    setError(null);
    try {
      await createBooking({
        pickup,
        dropoff,
        vehicle_category: category,
        // **الانطلاقُ الآليُّ يُرسل باسمه المعروض** (اختبارُ طلب الرحلة ٢٠٢٦-١١-١٩: رحلةٌ من موقع GPS أُنشئت بلا `pickup_address`، فقرأ الراكبُ
        // «نقطة الانطلاق» مكانَ الاسم وقرأ الكبتنُ ما يحسبه جهازُه) — `pickupLine` يُسأل لإحداثيّتي الانطلاق نفسِهما
        pickup_address: pickupAddress ?? pickupLine,
        dropoff_address: dropoffAddress,
        gender_preference: preference,
        // **بمنطقةٍ زمنية**: `datetime-local` يعطي وقتاً محلياً بلا منطقة،
        // و`new Date(value)` يقرؤه بمنطقة الجهاز — فيصل الموعدُ كما رآه صاحبُه
        scheduled_at: new Date(when).toISOString(),
        // **الحجزُ المضمون يُرسل حين اختير وحدَه** (§٦٣-ج/٣) — فحمولةُ الحجز العاديّ هي هي كما كانت. ورفضُه
        // (رصيدٌ لا يكفي الرسم · موعدٌ أقربُ من ساعتين · خدمةٌ مطفأة) يرفض الحجزَ كلَّه ويُقال نصُّه تحت الزرّ
        guaranteed: guaranteed || undefined,
        // **العرضُ يُحجز لهذا الموعد** — حين رأى التذكرةَ وما يدفعه وحدَه
        first_ride: firstRide ? true : undefined,
      });
      setPhase("idle");
      setDropoff(null);
      setDropoffAddress(null);
      setPresetSchedule(null);
      setPresetOffer(null);
      navigate("/account/bookings");
    } catch (caught) {
      setError(
        caught instanceof ApiError ? caught.message : tr("تعذّر تثبيت الحجز"),
      );
    } finally {
      setRequesting(false);
    }
  }

  /** **حمولةُ الطلب من اختيارات الورقة** — بابٌ واحدٌ يبني بها الطلبُ و«اشحن مبلغ الرحلة الآن» (§٨٨/١)، فلا يفترقان. */
  function payloadFor(
    category: VehicleCategory,
    preference: GenderPreference,
    promoCode?: string,
    sharing?: { share: boolean; shareGenderConfirmed: boolean },
    forOther?: RideForOther,
    parcel?: RideParcel,
    hourly?: RideHourly,
    paymentMethod?: PayableMethod,
    negotiationOffer?: string,
    usePackage?: boolean,
    firstRide?: boolean,
  ) {
    // **ساعاتٌ بلا وجهةٍ تُرسل نقطةَ الانطلاق وجهةً** (§٦٣-ج/٥، عقدُ `HourlyIn`) — وكلُّ طلبٍ غيرِها بوجهته كما كان
    const target = dropoff ?? (hourly ? pickup : null);
    if (!pickup || !target) return null;
    return {
      pickup,
      dropoff: target,
      vehicle_category: category,
      // **الانطلاقُ الآليُّ يُرسل باسمه المعروض** (اختبارُ طلب الرحلة ٢٠٢٦-١١-١٩: رحلةٌ من موقع GPS أُنشئت بلا `pickup_address`، فقرأ الراكبُ
      // «نقطة الانطلاق» مكانَ الاسم وقرأ الكبتنُ ما يحسبه جهازُه) — `pickupLine` يُسأل لإحداثيّتي الانطلاق نفسِهما
      pickup_address: pickupAddress ?? pickupLine,
      dropoff_address: dropoffAddress,
      gender_preference: preference,
      // **الرمزُ يُرسل مع الطلب** (12-ز): الخلفيةُ تُجمّد قاعدتَه على الرحلة،
      // ورمزٌ خاطئ يرفض الطلبَ كلَّه بدل أن يمرّ بلا خصمٍ في صمت
      promo_code: promoCode,
      // **المشاركةُ حقلان لا واحد** (12-ي): الثاني موافقةٌ صريحةٌ على أن
      // تشاركها راكبةٌ أخرى، والخلفيةُ **ترفض** طلباً مجنَّساً بلا موافقة ولا
      // تُسقطها بصمت — فالتطبيقُ يرسل ما اختارته لا ما يُريحه
      share: sharing?.share,
      share_gender_confirmed: sharing?.shareGenderConfirmed,
      // **رحلةٌ لشخصٍ آخر** (§٦٣-ج/١): الراكبُ الفعليُّ ومن يدفع — والخلفيةُ تطبّع الرقمَ وتفحص المفتاحَ عند الإنشاء
      for_other: forOther,
      // **الطرد** (§٦٣-ج/٤): المستلمُ ومن يدفع وإقرارُ الشروط — والفئةُ الاقتصاديُّ من الورقة؛ والخلفيةُ تفحص المفتاحَ والرسمَ
      // والإقرارَ عند الإنشاء
      parcel,
      // **بالساعة** (§٦٣-ج/٥): الساعاتُ ومن أين يُدفع محجوزُها — والفئةُ الاقتصاديُّ من الورقة؛ والخلفيةُ تفحص المفتاحَ والسعرَ
      // والسقفَ والجمعَ عند الإنشاء
      hourly,
      // **طريقةُ الدفع تُرسل مع الطلب** (`design/PAYMENTS-UNCONFIRMED.md` §٢-١، SPEC §٦٤-ز) — **حيث المفتاحُ مشتعلٌ وحدَه**: مطفأً
      // حمولةُ الطلب هي هي حرفاً. ومنها يولد صفُّ الكاش وكليك عند الإنهاء ويراها الكبتنُ على بطاقة العرض
      payment_method: unconfirmedOn ? paymentMethod : undefined,
      // **«تفاوض»** (SPEC §٩٢) — السعرُ كما كتبه، وغيابُه السعرُ العاديّ
      negotiation: negotiationOffer ? { offer: negotiationOffer } : undefined,
      // **الدفعُ من باقة الكيلومترات** (SPEC §١٦٧) — يُرسل حين اختاره وحدَه، فطلبٌ بلا باقةٍ حمولتُه هي هي حرفاً
      use_package: usePackage ? true : undefined,
      // **«رحلتك الأولى علينا»** — يُرسل حين رأى التذكرةَ وما يدفعه وحدَه
      first_ride: firstRide ? true : undefined,
      stops: stops.map((stop) => ({
        lat: stop.lat,
        lng: stop.lng,
        address: stop.address,
      })),
    };
  }

  async function submit(
    category: VehicleCategory,
    preference: GenderPreference,
    promoCode?: string,
    sharing?: { share: boolean; shareGenderConfirmed: boolean },
    forOther?: RideForOther,
    parcel?: RideParcel,
    hourly?: RideHourly,
    paymentMethod?: PayableMethod,
    negotiationOffer?: string,
    usePackage?: boolean,
    firstRide?: boolean,
  ) {
    const payload = payloadFor(
      category,
      preference,
      promoCode,
      sharing,
      forOther,
      parcel,
      hourly,
      paymentMethod,
      negotiationOffer,
      usePackage,
      firstRide,
    );
    if (!payload) return;
    setRequesting(true);
    setError(null);
    setBlockedByPayment(false);
    try {
      const created = await requestRide(payload);
      // الرحلة تعود `requested`؛ انتقالها إلى `searching` يصل عبر المقبس
      setRide(created);
      setPhase("idle");
      setDropoff(null);
      setDropoffAddress(null);
      setPresetPreference(undefined);
      setPresetSchedule(null);
      setPresetOffer(null);
      endParcel();
      endHourly();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr("تعذّر إرسال الطلب"));
      // **رفضٌ بلا مخرجٍ ليس رفضاً**: تفضيلٌ نسائيٌّ بقي في ملفها من سوقٍ
      // الخدمةُ فيه مشتعلة يجعل كلَّ طلبٍ يرتدّ، والمفتاحُ لا يظهر لتغيّره
      // (لأن الخدمة مطفأة). فيُعرض هنا زرٌّ يعيده إلى `any` — والسببُ مكتوب
      setBlockedByPreference(
        caught instanceof ApiError &&
          caught.code === "women_service_unavailable",
      );
      // **ومنعُ الدفع السابق رفضٌ له مخرج** (§٧) — النصُّ من الخلفية أعلاه، والزرُّ إلى البطاقة في الورقة
      setBlockedByPayment(caught instanceof ApiError && caught.code === "unconfirmed_payment_blocked");
      // **عرضُ الرحلة الأولى لم يعد له** — تُبنى الورقةُ من جديد بسعرها الكامل، فلا يطلب على رقمٍ لا يقع
      if (caught instanceof ApiError && caught.code === "first_ride_unavailable") {
        setQuoteTurn((turn) => turn + 1);
        first.reload();
      }
    } finally {
      setRequesting(false);
    }
  }

  /** **«اشحن مبلغ الرحلة الآن»** (§٨٨/١) — يثبّت الخلفيةُ السعرَ عشرَ دقائق وتقول ما ينقص المحفظة، **فيُحفظ الطلبُ نفسُه** وتُفتح صفحةُ
   * الشحن بالمبلغ الناقص. **ويكمل الطلبُ وحدَه** حين يغطّي الرصيدُ الأجرة (الأثرُ أدناه). */
  async function topUpForRide(...args: Parameters<typeof payloadFor>) {
    const payload = payloadFor(...args);
    if (!payload) return;
    setError(null);
    try {
      const locked = await estimateRide({
        pickup: payload.pickup,
        dropoff: payload.dropoff,
        vehicle_category: payload.vehicle_category,
        stops: payload.stops,
        is_parcel: payload.parcel !== undefined,
        parcel_fetch: payload.parcel?.fetch === true,
        hourly_hours: payload.hourly?.hours,
        lock_price: true,
      });
      if (!locked.quote_id || !locked.locked_until) throw new Error(tr("تعذّر تثبيتُ السعر"));
      savePendingRide({ payload, quoteId: locked.quote_id, until: locked.locked_until, fare: locked.estimated_fare });
      navigate("/wallet/pay", { state: { amount: locked.wallet_shortfall ?? undefined, forRide: true } });
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr("تعذّر تثبيتُ السعر"));
    }
  }

  // **الطلبُ يكمل وحدَه بعد الشحن** (§٨٨/١): طلبٌ محفوظٌ في مهلته، ولا رحلةَ جارية، **والرصيدُ يغطّي الأجرةَ المعروضة** (مقارنةٌ لا حساب)
  // ⇐ يُرسل بمعرّف سعره؛ **وما زال الشحنُ يُراجَع** ⇐ ينتظر حتى المهلة ثمّ يُنسى
  const resumingRide = useRef(false);
  useEffect(() => {
    const pending = readPendingRide();
    if (!pending || !wallet || ride || resumingRide.current) return;
    if (Number(wallet.balance) < Number(pending.fare)) return;
    resumingRide.current = true;
    setRequesting(true);
    requestRide({ ...pending.payload, quote_id: pending.quoteId })
      .then((created) => {
        clearPendingRide();
        setRide(created);
        setPhase("idle");
        setDropoff(null);
        setDropoffAddress(null);
      })
      .catch((caught: unknown) => {
        clearPendingRide();
        setError(caught instanceof ApiError ? caught.message : tr("تعذّر إرسال الطلب"));
      })
      .finally(() => {
        resumingRide.current = false;
        setRequesting(false);
      });
  }, [wallet, ride]);

  /** يعيد التفضيل المخزَّن إلى «أي كبتن» ثم يفتح الطريق للطلب من جديد.
   *
   * ويكتب في الملف لا في هذه الشاشة وحدها: التفضيلُ عمودٌ على الحساب، وقيمةٌ
   * تُتجاوَز محلياً تعود بأول شاشةٍ أخرى تقرؤها.
   */
  async function clearGenderPreference() {
    setError(null);
    try {
      await updateMe({ ride_gender_preference: "any" });
      await refreshUser();
      setBlockedByPreference(false);
    } catch (caught) {
      setError(
        caught instanceof ApiError ? caught.message : tr("تعذّر تعديل التفضيل"),
      );
    }
  }

  /** «أقبل أي كبتن» — **طلبٌ جديد بنفس النقطتين لا توسيعُ بحثٍ منتهٍ**.
   *
   * `no_driver_found` حالةٌ نهائية في الخلفية (القسم 4)، فلا شيء يُستأنف؛
   * والسعرُ يُعاد حسابه لأن الرحلة الجديدة رحلةٌ جديدة — وذلك أصدق من إيهامها
   * أن الطلب الأول ما زال حياً.
   */
  async function acceptAnyDriver(previous: Ride) {
    setError(null);
    // **طردٌ لم يجد كبتناً لا يُعاد بنقطتيه وحدهما** (§٦٣-ج/٤): المستلمُ لا يُنشر بعد الانتهاء والإقرارُ لا يُنسخ — **وطلبٌ بلا
    // أحدهما رحلةٌ عاديّةٌ صامتة**. فتُفتح ورقةُ الطرد بالنقطتين و«أي كبتن»، ويُكتب المستلمُ ويُقرّ بالشروط من جديد
    if (previous.ride_type === "parcel") {
      setPickup(previous.pickup);
      setPickupAddress(previous.pickup_address);
      setDropoff(previous.dropoff);
      setDropoffAddress(previous.dropoff_address);
      setStops([]);
      setPresetPreference("any");
      setPresetSchedule(null);
      setPresetOffer(null);
      setParcelMode(true);
      setParcelDraft(null);
      // **و«أحضر غرضي» يعود «أحضر غرضي»** بنقطتيه — مكانُ الغرض اختير
      setParcelFetch(previous.parcel_fetch);
      setFetchPlaced(previous.parcel_fetch);
      endHourly();
      closeOutcome(previous.id);
      setPhase("confirm");
      return;
    }
    // **ورحلةُ ساعاتٍ لم تجد كبتناً كذلك** (§٦٣-ج/٥): طلبٌ بنقطتيه وحدهما رحلةٌ عاديّةٌ صامتةٌ بسعر طريقٍ لا ساعات. فتُفتح ورقتُها
    // بساعاتها ومن أين يُدفع محجوزُها كما طُلبت، و«أي كبتن» — **وبلا وجهةٍ إن لم تكن لها**؛ والسعرُ يُسأل من جديد
    if (previous.ride_type === "hourly") {
      const none = noDestination(previous);
      setPickup(previous.pickup);
      setPickupAddress(previous.pickup_address);
      setDropoff(none ? null : previous.dropoff);
      setDropoffAddress(none ? null : previous.dropoff_address);
      setStops([]);
      setPresetPreference("any");
      setPresetSchedule(null);
      setPresetOffer(null);
      endParcel();
      setHourlyMode(true);
      setHourlyDraft({
        hours: previous.hourly_hours ?? HOURLY_START.hours,
        prepay: previous.hourly_prepay_method ?? HOURLY_START.prepay,
      });
      closeOutcome(previous.id);
      setPhase("confirm");
      return;
    }
    try {
      const created = await requestRide({
        pickup: previous.pickup,
        dropoff: previous.dropoff,
        vehicle_category: previous.vehicle_category,
        pickup_address: previous.pickup_address,
        dropoff_address: previous.dropoff_address,
        gender_preference: "any",
        // **بالطريقة التي أُرسلت مع الأولى** (§٢-١) — ما اختاره قبل دقائق لا يُسأل عنه ثانيةً، ومطفأً لا شيء
        payment_method: unconfirmedOn ? (previous.payment_method_hint ?? undefined) : undefined,
      });
      closeOutcome(previous.id);
      setRide(created);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr("تعذّر إرسال الطلب"));
    }
  }

  /** **الرحلةُ الأولى من جديد** — الطلبُ نفسُه بنقطتيه ومحطاته وتفضيله: بالعرض، أو مدفوعاً **والعرضُ باقٍ** (تكتبه الخلفية). */
  async function repeatFirstRide(previous: Ride, free: boolean) {
    setError(null);
    try {
      const created = await requestRide({
        pickup: previous.pickup,
        dropoff: previous.dropoff,
        vehicle_category: previous.vehicle_category,
        pickup_address: previous.pickup_address,
        dropoff_address: previous.dropoff_address,
        gender_preference: previous.gender_preference,
        stops: previous.stops.map((stop) => ({ lat: stop.lat, lng: stop.lng, address: stop.address })),
        payment_method: unconfirmedOn ? (previous.payment_method_hint ?? undefined) : undefined,
        first_ride: free ? true : undefined,
      });
      closeOutcome(previous.id);
      setRide(created);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr("تعذّر إرسال الطلب"));
    }
  }

  /** **«انتظري، نوسّع البحث»** (RW3، §٦٤-ج/٤-٣) — **طلبٌ جديدٌ بالرحلة نفسِها لا استئنافُ بحثٍ منتهٍ** (علّةُ `acceptAnyDriver`):
   *  النقطتان وعنواناهما والفئةُ **وتفضيلُها هي** كما طُلبت، والمحطاتُ بترتيبها — **و`widen_search`**: دائرةٌ أوسع بين الكبتنات
   *  وحدهنّ لدقائق أخرى. **والسعرُ يُعاد حسابُه** كأيِّ طلبٍ جديد، ويُقرأ في شاشة البحث.
   *
   *  **ولا مشاركةَ تُحمل إلى طلبٍ لم تضع عليه علامتَها** (§٦٤-ج، `sharing.guard_gender_choice`): طلبٌ بتفضيلٍ نسائيٍّ لا يُشارَك
   *  إلا باختيارها الصريح، و«كانت ستوافق لو سُئلت» ليست موافقة — **وموافقةٌ تُستنتج من نسبة خصمٍ هي تلك بعينها**، ونسبةُ صفرٍ
   *  مضبوطةٌ كانت ستُعيدها منفردةً صامتة. فالمشتركةُ لا يُعرض لها الخيارُ أصلاً (المستدعي)، **ومن أرادتها مشتركةً فطريقُها ورقةُ
   *  التأكيد حيث تضع العلامةَ بيدها**. **ولا يُعرض لما لا يُعاد بنفسه** (المستدعي). */
  async function widenSearch(previous: Ride) {
    setError(null);
    try {
      const created = await requestRide({
        pickup: previous.pickup,
        dropoff: previous.dropoff,
        vehicle_category: previous.vehicle_category,
        pickup_address: previous.pickup_address,
        dropoff_address: previous.dropoff_address,
        gender_preference: previous.gender_preference,
        stops: previous.stops.map((stop) => ({ lat: stop.lat, lng: stop.lng, address: stop.address })),
        widen_search: true,
      });
      closeOutcome(previous.id);
      setRide(created);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : tr("تعذّر إرسال الطلب"));
    }
  }

  /** **«جدولي الرحلة لوقت لاحق»** (RW3، §٦٢-ج/٢٣) — **ورقةُ الطلب نفسُها لا بابٌ ثانٍ**: نقطتا الرحلة التي لم تجد كبتنة وعنواناهما،
   *  **وتفضيلُها هي** (لا يُبدَّل) **وفئتُها**، ومنتقي الموعد مفتوحاً — **والحجزُ يمرّ بـ`schedule` القائم** بموعده وفحوصه. **ولا محطات**:
   *  الحجزُ لا يحملها (`createBooking`). وتُطوى الخاتمة؛ فمن عادت بالسهم عادت إلى الرئيسية. */
  function scheduleAgain(previous: Ride) {
    setPickup(previous.pickup);
    setPickupAddress(previous.pickup_address);
    setDropoff(previous.dropoff);
    setDropoffAddress(previous.dropoff_address);
    setStops([]);
    setPresetPreference(previous.gender_preference);
    setPresetSchedule(previous.vehicle_category);
    endParcel();
    endHourly();
    setError(null);
    closeOutcome(previous.id);
    setPhase("confirm");
  }

  /** **«ارفع سعرك أو اطلب بالسعر العاديّ»** (SPEC §٩٢-أ/٧) — ورقةُ الطلب نفسُها بنقطتي الرحلة وفئتها، **والتفاوضُ مشتعلٌ بالسعر
   *  السابق** يرفعه بيده أو يطفئه؛ والسعرُ يُسأل من جديد كأيِّ طلب. ولا محطات: الطلبُ الأوّلُ يُعاد بنقطتيه كـ«جدولي». */
  function negotiateAgain(previous: Ride) {
    setPickup(previous.pickup);
    setPickupAddress(previous.pickup_address);
    setDropoff(previous.dropoff);
    setDropoffAddress(previous.dropoff_address);
    setStops([]);
    setPresetPreference(previous.gender_preference);
    setPresetSchedule(null);
    setPresetOffer(previous.negotiation_offer);
    endParcel();
    endHourly();
    setError(null);
    closeOutcome(previous.id);
    setPhase("confirm");
  }

  const picking =
    phase === "pick-pickup" || phase === "pick-dropoff" || phase === "pick-stop";

  /** **الرئيسيةُ صفحةٌ لا خريطة** (تصميمُ `home Rider`) — **وطورُ الطلب لا
   *  يتغيّر**: من ضغط «إلى أين؟» عاد إلى الخريطة ملءَ الشاشة كما كانت.
   *
   *  **والشرطُ يجمع الأطوارَ الأربعةَ صراحةً** — لا `phase === "idle"` وحدَه:
   *  رحلةٌ جاريةٌ أو خاتمةٌ تُنتظر تسبقان الصفحةَ كلَّها، **وطورٌ رابعٌ
   *  يُضاف غداً يقع في الفرع الصحيح لأن الشرطَ يسمّي ما يقبله لا ما يرفضه**. */
  const browsing = !tracking && outcome === null && phase === "idle";

  /** ارتفاعُ الورقة الملتصقة في أطوار الطلب نهاراً — شعارُ الخريطة ونسبتُها فوقها (`controlsInset`). */
  const [sheetInset, setSheetInset] = useState(0);

  const mapNode = (
    <MapView
        ref={map}
        token={token}
        center={center}
        // أثناء الرحلة يرى الراكب كبتنه وحده (SPEC القسم 10) — **وقبل أن يُسنَد يرى ما حوله** ممّا قد يأتيه (R07)
        drivers={tracking ? carsWhileSearching ?? [] : drivers}
        // **ونهارُ TAXO 2.0 في الرئيسية يرسم «أنت هنا» وحدَها** (R05) — نقطةُ الانطلاق هي هي، فدبوسُها فوقها نقطتان لشيءٍ واحد
        pickup={tracking ? ride!.pickup : browsing ? null : pickup}
        dropoff={tracking ? ride!.dropoff : dropoff}
        driverLocation={driverPing}
        // **مركبةُ الكبتن بعد القبول وحدَه** — وقبله لا تتغيّر الخريطةُ في
        // شيء: `ride` نفسُه لا يوجد، والكباتنُ القريبون يظلّون كما هم
        driverSkin={
          ride?.driver?.skin
            ? {
                ...ride.driver.skin,
                // **رقمُ المؤسِّس بجانب سيارة المؤسِّس وحدَها** (أمرُ المالك ٢٠٢٦-١٢-١٦ الثاني) — من بطاقة الكبتن نفسِها
                founder_badge:
                  // وتأثيراتُ المؤسِّس الثلاثة لسيارته وحدَها (أمرُ ١٦/١٢ الرابع) — فأيُّها رُكِّب حمل رقمَه
                  (ride.driver.skin.effect === "founder" || ride.driver.skin.effect === "crest" || ride.driver.skin.effect === "dawn") &&
                  ride.driver.founder_number
                    ? `#${String(ride.driver.founder_number).padStart(3, "0")}`
                    : null,
              }
            : null
        }
        // **مسارُ الرحلة على الطرق بعد القبول** (البند ٨) — ويتقلّص خلف الكبتن
        routePoints={routeLine ?? (phase === "confirm" ? previewLine : null)}
        routeGlow={!routeLine && phase === "confirm" && previewLine !== null}
        trimAt={driverPing}
        // **نبضةُ الموقع الحالي** — لونُها `--brand` فتتبع الوضعَ والسِمة.
        // وتختفي أثناء الرحلة: الانتباهُ حينها لسيارة الكبتن لا لموقعي
        // **وفي ورقة الطلب نهاراً دائرةُ الانطلاق ومربّعُ الوجهة وحدهما** (R06) — بلا هالةٍ فوق الدائرة
        showMyLocation={tracking || picking || !browsing ? null : pickup}
        // **ونبضةٌ حول الانطلاق ما دام البحثُ جارياً** — تتوقف عند القبول،
        // فنبضٌ يبقى بعد الإسناد يقول «ما زلنا نبحث» وقد وُجد
        searching={ride?.status === "searching" || ride?.status === "requested"}
        // **شعارُ Mapbox ونسبتُه فوق الورقة الملتصقة لا عليها** — شرطُ الرخصة يبقى مرئيّاً على الخريطة
        controlsInset={sheetInset}
        onPlaceTap={tracking || picking ? undefined : setTappedPlace}
        liveTraffic={openFlags.traffic && liveTraffic}
        onMoveEnd={(point) => {
          setCenter(point);
          // بلا رمزٍ لا نداء — كما في `describe` بالضبط
          if (!picking || !token) return;
          setPinLoading(true);
          setPinAddress(null);
          void reverseGeocode(token, point)
            .then((address) => setPinAddress(address))
            .catch(() => setPinAddress(null))
            .finally(() => setPinLoading(false));
        }}
    />
  );

  /** **ما يُمرَّر للصفحة — كائنٌ واحدٌ للوجهين**: صفحةُ TAXO 2.0 «R05» في النهاريّ المرسوم، والقائمةُ في الليليّ
   *  (§61-ب). فلا يفترق ما تقرؤه الصفحتان ولا أين يذهب زرٌّ فيهما. */
  // **زمنُ الوصول** (§٦٢-ج/١٠): قبل الطلب ما دامت الرئيسيةُ أو ورقةُ الطلب مفتوحة، وفي الطريق إليها من مسار الاقتراب — ومطفأً لا رقم
  const nearestEta = useNearestEta(pickup ?? center, browsing || phase === "confirm");
  const approachMinutes = useApproachMinutes(tracking ? ride : null, driverPing);
  // **ودجاتُ الأمر الثامن** (٢٠/١١): أقربُ كبتنٍ متاحٍ من نقطة الرئيسيّة بأقلِّ دقائق فئاتها — ولا رقمَ حيث لا جواب
  const nearestValues = Object.values(nearestEta.minutes ?? {}).filter((value): value is number => typeof value === "number");
  useWidgetFeed(user?.country_code, user !== null && user !== undefined, nearestValues.length ? Math.min(...nearestValues) : null, pickup ?? center, places);

  // **اختصارا الأيقونة** (SPEC §١٠٣/10): «البيت» يمرّ بـ`pickPlace` نفسِه، وبلا بيتٍ محفوظٍ ⇐ «أماكني» ليضيفه
  // **الاهتزازُ الخفيف** (SPEC §١٠٣/11) — مستمعٌ واحدٌ على الأزرار الرئيسيّة، خلف `haptics`
  useHaptics(user?.country_code);
  // **«يوجد تحديث» من Play وتقييمُ المتجر** (SPEC §١٠٣ A/8، A/9) — مفتاحاهما لدولته
  useNativeFlags(user?.country_code);
  // **إشعارُ التتبّع الحيّ** (SPEC §١٠٣ B/19) — خلف مفتاحه
  useRideLive(user?.country_code, tracking ? ride : null, approachMinutes);
  // **زرُّ الصوت ثلاثاً للطوارئ** (SPEC §١٠٣ B/22) — يشعله الراكبُ من «الإعدادات»، ويُسلَّح في الرحلة الجارية وحدَها
  useVolumeEmergency(user?.country_code, tracking ? ride : null);
  useRiderLauncher(user?.country_code, (action) => {
    if (action === "wallet") return navigate("/wallet");
    // **ودجاتُ الأمر الثامن** (٢٠/١١) — شاشاتٌ تُفتح، والطلبُ نفسُه يبقى في ورقة الطلب بتأكيد الراكب
    if (action === "topup") return navigate("/wallet/topup");
    if (action === "bookings") return navigate("/account/bookings");
    if (action === "loyalty") return navigate("/loyalty");
    if (action === "rides") return navigate("/rides");
    if (action.startsWith("go:")) return navigate(action.slice(3));
    // **«المطار» من ودجة المفضّلة** (٢١/١١) — المطارُ نفسُه الذي كتبته الخلاصة، **يُحسب من جديدٍ من مطارات السوق** ويمرّ بـ`pickPlace`
    // كأيِّ وجهة؛ ولا مطارَ قريباً بعدُ ⇐ البحثُ مفتوحاً على الوجهة — **لا مكانَ يُخترع**
    if (action === "ride_airport") {
      getAirports()
        .catch(() => [])
        .then((list) => {
          const airport = nearestAirport(list, pickup ?? center, places);
          if (!airport) return openSearch("dropoff");
          pickPlace({ id: airport.id, name: airport.name, address: "", coordinates: { lat: airport.lat, lng: airport.lng } });
        });
      return;
    }
    // **«البيت» أو «العمل»** (§١٠٣/10 و B/20) — المكانُ المحفوظ، وبلاه «أماكني» ليضيفه
    const icon = action === "ride_work" ? "work" : "home";
    const place = places.find((saved) => saved.icon === icon);
    if (!place) return navigate("/account/places");
    pickPlace({
      id: `place:${place.id}`,
      name: place.label,
      address: place.address ?? "",
      coordinates: { lat: place.lat, lng: place.lng },
    });
  });

  // **فقاعةُ الراكب وودجته** (أمرُ المالك ٢٠/١١ الرابع، SPEC §١١٠) — الوجهاتُ الأخيرةُ بأسمائها، **وكلُّها تفتح ورقةَ الطلب للتأكيد**
  const recentPlaces = recentDestinations(recent);
  useRiderBubbleBridge({
    country: user?.country_code,
    ride: tracking ? ride : null,
    approachMinutes,
    places,
    recent: recentPlaces.map((place) => place.name),
    routePoints: routeLine,
  });
  useBubbleAction("where_to", () => openSearch("dropoff"), !tracking);
  const pickRecent = (index: number) => {
    const place = recentPlaces[index];
    if (place) pickPlace(place);
  };
  useBubbleAction("recent_0", () => pickRecent(0), !tracking);
  useBubbleAction("recent_1", () => pickRecent(1), !tracking);
  useBubbleAction("recent_2", () => pickRecent(2), !tracking);

  // **اقتراحُ الوجهة الذكيّ** (SPEC §١٠٣ C/35) — يُسجَّل في الهاتف عند كلِّ طلب، ويُقترح من سجلّه وحدَه
  useRecordDestination(user?.country_code, user?.id, ride);
  const smart = useSmartDestination(user?.country_code, user?.id, pickup ?? center);

  const homeProps: RiderHomeProps = {
    name: user?.name ?? tr("بك"),
    // **عنوانُ موقعه حين يُعرف** — ولا مدينةَ تُخمَّن من إحداثيّة
    place: pickupAddress,
    unread: unreadNotifications,
    wallet,
    currency: countryConfig?.currency ?? "",
    nearby: drivers.length,
    eta: nearestEta.minutes,
    firstRide: first.offer,
    homeCars: homeCarsOn
      ? (() => {
          const categories = shownCategories(countryConfig?.vehicle_categories ?? ["economy"], homeWomen.available);
          const selected = nextCategory && categories.includes(nextCategory) ? nextCategory : categories[0] ?? "economy";
          // **مقاعدُ الفئة من صفّها** (`ride_categories`) — وما لم يصل لا يُكتب
          const seats: Partial<Record<VehicleCategory, number>> = {};
          for (const face of countryConfig?.ride_categories ?? []) seats[face.key as VehicleCategory] = face.seats;
          const saved = (icon: string) => {
            const place = places.find((row) => row.icon === icon);
            return place ? { id: `place:${place.id}`, name: place.label, lat: place.lat, lng: place.lng } : null;
          };
          const airport = homeAirports ? nearestAirport(homeAirports, pickup ?? center, places) : null;
          const last = recentPlaces[0];
          const chips = quickChips({
            home: saved("home"),
            work: saved("work"),
            airport,
            last: last ? { id: last.id, name: last.name, lat: last.coordinates.lat, lng: last.coordinates.lng } : null,
            labels: { home: tr("المنزل"), work: tr("العمل"), airport: tr("المطار") },
          });
          return {
            categories,
            selected,
            seats,
            chips,
            // **الشريحةُ وجهةٌ كما يختارها «أماكني»** — ورقةُ الطلب تفتح للتأكيد، ولا طلبَ يُرسل بلمسة
            onChip: (chip) =>
              pickPlace({
                id: chip.place.id,
                name: chip.place.name,
                address: chip.kind === "last" ? chip.place.name : "",
                coordinates: { lat: chip.place.lat, lng: chip.place.lng },
              }),
            onPick: (category: VehicleCategory) => {
              setNextCategory(category);
              writeNextCategory(category);
            },
          };
        })()
      : null,
    onOpenNotifications: () => navigate("/account/notifications"),
    onOpenWallet: () => navigate("/wallet"),
    onOpenAccount: () => navigate("/account"),
    suggestion: smart
      ? {
          address: smart.address,
          onPick: () =>
            pickPlace({
              id: `smart:${smart.lat},${smart.lng}`,
              name: smart.address,
              address: smart.address,
              coordinates: { lat: smart.lat, lng: smart.lng },
            }),
        }
      : null,
    onAskDestination: () => {
      setPresetPreference(undefined);
      setPresetSchedule(null);
      setPresetOffer(null);
      endParcel();
      endHourly();
      setAirportPicks(undefined);
      openSearch("dropoff");
    },
    // **«إلى أين؟» دبوسٌ على الخريطة** (أمرُ المالك ٢٠٢٦-١١-٠٢، SPEC §٩٣-أ) — بتصفير ما يصفّره البحثُ نفسُه، والبحثُ رابطٌ في ورقة الدبوس
    onPickOnMap: () => {
      setPresetPreference(undefined);
      setPresetSchedule(null);
      setPresetOffer(null);
      endParcel();
      endHourly();
      setAirportPicks(undefined);
      setPhase("pick-dropoff");
    },
    // **«المطار»** (§٦٣-ج/٢) — طلبُ رحلةٍ كأيِّ رحلة، **ومطاراتُ السوق صفوفٌ أولى في البحث** (`GET /airports`)؛ والرسمُ وقصرُ العرض على من أشعل «طلبات المطار»
    // يقعان في الخلفية حين تقع الوجهةُ في مضلّع المرفق. **والبلاطةُ لا تناديه إلا حيث المفتاحُ مشتعل** (`RiderHomeT2`)
    onAirport: () => {
      setPresetPreference(undefined);
      setPresetSchedule(null);
      setPresetOffer(null);
      endParcel();
      endHourly();
      openSearch("dropoff");
      getAirports()
        .then((list) =>
          setAirportPicks(
            list.map((airport) => ({
              id: `airport:${airport.id}`,
              name: airport.name,
              address: "",
              coordinates: { lat: airport.lat, lng: airport.lng },
            })),
          ),
        )
        .catch(() => setAirportPicks([]));
    },
    places,
    onPickPlace: (saved) =>
      pickPlace({
        id: `place:${saved.id}`,
        name: saved.label,
        address: saved.address ?? "",
        coordinates: { lat: saved.lat, lng: saved.lng },
      }),
    tiles: storefront?.tiles ?? [],
    banners: storefront?.banners ?? [],
    referrals,
    onOpenReferrals: () => navigate("/account/referrals"),
    recent,
    onOpenRides: () => navigate("/rides"),
    onRepeat: repeatRide,
    map: mapNode,
    mapTools:
      openFlags.traffic || openFlags.suggestions ? (
        <>
          {openFlags.traffic ? (
            <button type="button" className={liveTraffic ? "t2-map-tool on" : "t2-map-tool"} aria-pressed={liveTraffic} onClick={toggleTraffic}>
              {tr("الازدحام")}
            </button>
          ) : null}
          {openFlags.suggestions && center ? (
            <button type="button" className="t2-map-tool" onClick={() => setSuggestTarget({ kind: "add", lat: center.lat, lng: center.lng })}>
              {tr("أضف مكاناً")}
            </button>
          ) : null}
        </>
      ) : null,
    area,
    // **الإذنُ مرفوضٌ أو GPS مطفأ** (٥): رسالةٌ قصيرةٌ بزرٍّ يفتح إعدادَ الموقع (في الغلاف)، والانطلاقُ على الخريطة في الأثناء
    // **«لم نتمكن من تحديد موقعك»** (§١٠٩-ج) — بنصّ المالك، و«تحديث الموقع الحالي»، والزرُّ الثاني بحسب السبب (في الغلاف وحدَه:
    // المتصفّحُ لا يفتح إعداداتِ الهاتف)، و«اختر على الخريطة» باقٍ دائماً
    locationOff:
      locationHelp && !pickup
        ? {
            message: messageFor(locationHelp),
            action: (() => {
              const action = actionFor(locationHelp);
              if (!action || !permissionsCenterAvailable()) return null;
              return {
                label: action.label,
                onPress: () =>
                  void (action.key === "location_services" ? openLocationServices() : openPermission("location")),
              };
            })(),
            refreshing: locating,
            onRefresh: () => void refreshLocation(),
            onPickOnMap: () => setPhase("pick-pickup"),
          }
        : null,
    onChangePickup: () => (searchV2 ? openSearch("pickup") : adjustPickup()),
    onWomenRide: () => {
      setPresetPreference("female");
      setAirportPicks(undefined);
      endParcel();
      endHourly();
      openSearch("dropoff");
    },
    // **«طرد»** (§٦٣-ج/٤) — منتقي الوجهة كما للرحلة، ثمّ ورقةُ الطلب بفئة الاقتصادي وورقةُ الطرد مفتوحة. **والبلاطةُ لا تناديه
    // إلا حيث المفتاحُ مشتعل** (`RiderHomeT2`)
    onParcel: () => {
      setPresetPreference(undefined);
      setAirportPicks(undefined);
      setPresetSchedule(null);
      setPresetOffer(null);
      setParcelDraft(null);
      setParcelFetch(false);
      setFetchPlaced(false);
      setParcelMode(true);
      endHourly();
      openSearch("dropoff");
    },
    // **«أحضر غرضي»** (§٧٢-ج/١) — «أين غرضك؟» أوّلاً فيصير انطلاقاً وموقعُه وجهةً، ثمّ ورقةُ الطلب بالاقتصادي وورقتُه مفتوحة.
    // **والبلاطةُ لا تناديه إلا حيث مفتاحُه مشتعل** (`RiderHomeT2`)
    onFetch: () => {
      setPresetPreference(undefined);
      setAirportPicks(undefined);
      setPresetSchedule(null);
      setPresetOffer(null);
      setParcelDraft(null);
      setParcelFetch(true);
      setFetchPlaced(false);
      setParcelMode(true);
      endHourly();
      openSearch("dropoff");
    },
    // **«بالساعة»** (§٦٣-ج/٥) — منتقي الوجهة **بصفِّ «بلا وجهة»** (`skipDestination`)، ثمّ ورقةُ الطلب بكتلة الساعات. والانطلاقُ
    // موقعُ الجهاز أو ما وُضع بالدبوس كأيِّ رحلة. **والبلاطةُ لا تناديه إلا حيث المفتاحُ مشتعل** (`RiderHomeT2`)
    onHourly: () => {
      setPresetPreference(undefined);
      setAirportPicks(undefined);
      setPresetSchedule(null);
      setPresetOffer(null);
      endParcel();
      setHourlyDraft(HOURLY_START);
      setHourlyMode(true);
      openSearch("dropoff");
    },
    // **شريطُ «تأكيدٌ ينتظرك» أعلى الرئيسية** (`design/PAYMENTS-UNCONFIRMED.md` §٦) — `null` حيث المفتاحُ مطفأ
    unconfirmed,
    onOpenUnconfirmed: () => navigate("/payments/unconfirmed"),
  };

  // **بلاطةُ خدمةٍ من «خدماتك» أو رابطٌ إليها** (`/services/<خدمة>` ⇐ هنا بـ`state.start`، أمرُ المالك ٢٠٢٦-١٠-١٠): تبدأ الطلبَ كما
  // تبدؤه بلاطةُ الرئيسية حرفاً. **والشرطُ في المسار قبلها** (`ServiceRouteT2`): مطفأً لا `start` فلا يبدأ شيء. و`replace` كـ«أعد الطلب»
  useEffect(() => {
    const start = (location.state as { start?: string } | null)?.start;
    if (!start) return;
    window.history.replaceState({}, "");
    if (start === "airport") homeProps.onAirport?.();
    else if (start === "parcel") homeProps.onParcel?.();
    else if (start === "hourly") homeProps.onHourly?.();
    else if (start === "fetch") homeProps.onFetch?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state]);

  // «رجوع» (الحزمة ب): يترك التخطيطَ كلَّه ويعود إلى «إلى أين؟».
  // ويمسح الوجهةَ لأن بقاءها يترك الشاشةَ في حالٍ لا زرَّ يعيدها
  // منه إلى ورقة التأكيد — أما المحطاتُ فمعها، إذ لا معنى
  // لمحطاتٍ بلا وجهة. **وفعلٌ واحدٌ للوجهين**: زرُّ الورقة القائمة وسهمُ الخريطة في TAXO 2.0
  const leaveConfirm = () => {
    setBlockedByPayment(false);
    setPhase("idle");
    setDropoff(null);
    setDropoffAddress(null);
    setStops([]);
    setPresetPreference(undefined);
    setPresetSchedule(null);
    setPresetOffer(null);
    endParcel();
    endHourly();
  };

  const locateMe = async () => {
    const position = await currentPosition();
    if (position) map.current?.flyTo(position, 15);
  };

  /** **ورقةُ التأكيد — خصائصُ واحدةٌ للوجهين** (القائمُ في الليليّ، و«R06» في النهاريّ المرسوم). **ووجهةُ الساعات اختياريّة**
   *  (§٦٣-ج/٥): بلاها تُسعَّر الورقةُ وتُطلب بنقطة الانطلاق وجهةً — بعقد الخلفية — **ولا يُرسم لها دبوس**. */
  const target = dropoff ?? (hourlyMode ? pickup : null);
  // **نقطةُ التقاطٍ مقترحة** (البند ١١) — في ورقة التأكيد وحدَها
  const pickupHint = usePickupSuggestion(pickup, phase === "confirm");
  // **الدبّوسُ على الطريق لا داخل مبنى** (٥): أوّلُ نقطةٍ في مسار التقدير هي حيث يقف الكبتن — والانطلاقُ الآليُّ وحدَه يُنقل إليها
  useEffect(() => {
    if (phase !== "confirm" || !pickup) return;
    const snapped = snapToRoad(pickupSource, pickup, previewLine);
    if (!snapped) return;
    setPickup(snapped);
    setAutoPickup((current) => ({ point: snapped, accuracy_m: current?.accuracy_m ?? null }));
    // المسارُ وحدَه يحرّكه — والنقطةُ تُقرأ داخله
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewLine, phase]);
  // **سطرُ الانطلاق في رأس ورقة الطلب** (٣) — والورقةُ لا تُبنى إلا بوجهة، فلا يظهر قبلها
  const confirmLine = pickupConfirmLine(
    { source: pickupSource, accuracy_m: autoPickup?.accuracy_m ?? null, address: pickupAddress ?? pickupLine },
    tr,
  );
  const confirmProps: ConfirmRideProps | null =
    pickup && target
      ? {
          pickup,
          pickupAddress,
          onRoutePreview: setPreviewLine,
          dropoff: target,
          dropoffAddress,
          categories: countryConfig?.vehicle_categories ?? ["economy"],
          eta: nearestEta.minutes,
          available: nearestEta.available,
          onEditDestination: () => openSearch("dropoff"),
          onRequest: submit,
          onTopUpForRide: topUpForRide,
          onSchedule: schedule,
          requesting,
          requestError: error,
          stops,
          onStopsChange: setStops,
          onAddStop: () => (searchV2 ? openSearch("stop") : setPhase("pick-stop")),
          blockedByPreference,
          onClearPreference: () => void clearGenderPreference(),
          blockedByPayment,
          onOpenUnconfirmed: () => navigate("/payments/unconfirmed"),
          countryConfig,
          onBack: leaveConfirm,
          initialPreference: presetPreference,
          initialCategory: presetSchedule ?? (homeCarsOn && nextCategory ? nextCategory : undefined),
          initialScheduling: presetSchedule !== null,
          initialOffer: presetOffer ?? undefined,
          pickupLine,
          pickupConfirm: {
            line: confirmLine,
            // **«تغيير»**: البحثُ بمحفوظه وأخيره و«على الخريطة» — **والتقريبيُّ يفتح الدبّوسَ للضبط مباشرةً**؛ والتسعيرُ والمسارُ يُعادان
            // لأيِّ انطلاقٍ جديد (`useConfirmRide`)
            onChange: () => (confirmLine.adjust || !searchV2 ? adjustPickup() : openSearch("pickup")),
          },
          pickupSuggestion: pickupHint.suggestion
            ? {
                name: (language === "fr" ? pickupHint.suggestion.name_en : null) ?? pickupHint.suggestion.name_ar,
                distance_m: pickupHint.suggestion.distance_m,
                onUse: () => {
                  const chosen = pickupHint.suggestion!;
                  setPickup({ lat: chosen.lat, lng: chosen.lng });
                  setPickupAddress(
                    (language === "fr" ? chosen.name_en : null) ?? chosen.name_ar ?? tr("نقطة الالتقاط المقترحة"),
                  );
                },
                onKeep: pickupHint.keep,
              }
            : null,
          // **طلبُ طردٍ ومسوّدتُه** (§٦٣-ج/٤) — وغيابُه رحلةٌ عاديّة
          parcel: parcelMode ? { draft: parcelDraft, onChange: setParcelDraft, fetch: parcelFetch } : undefined,
          // **طلبُ ساعاتٍ ومسوّدتُه** (§٦٣-ج/٥) — و`destination` أاختيرت وجهة؛ وغيابُه رحلةٌ عاديّة
          hourly: hourlyMode
            ? { draft: hourlyDraft, onChange: setHourlyDraft, destination: dropoff !== null }
            : undefined,
        }
      : null;

  /** **ورقةُ التأكيد كما رسمتها «R06»** — ورقةُ الطلب نفسُها لا «إلى أين؟» بلا انطلاق. */
  const confirming = phase === "confirm" && confirmProps !== null;

  // **زرُّ الرجوع يعود خطوةً في التخطيط لا يخرج منه** (أمرُ المالك ٢٠٢٦-١١-٠٢، SPEC §٩٣-ب) — والخطوةُ ما يفعله زرُّ الشاشة
  // نفسُه: الدبوسُ «إلغاء»، وورقةُ الطلب السهمُ (`leaveConfirm`)، و«طردٌ/أغراضي/بالساعة» بلا ورقةٍ مفتوحةٍ يُترك طورُه.
  // **وورقةُ البحث مفتوحةً تُسحب هذه كلُّها** — لا «سُجّل بعدها فيُغلق قبلها»: البلاطةُ تفتح الورقةَ وتغيّر الطورَ في نقرةٍ
  // واحدة، وأثرُ الابن (الورقة) يجري قبل أثر الأب، فكانت طبقةُ الطور تعلوها ويُترك الطورُ والورقةُ مفتوحة
  const planning = !requesting && !searchOpen;
  useBackLayer(picking && planning, () => setPhase(dropoff || (hourlyMode && pickup) ? "confirm" : "idle"));
  useBackLayer(phase === "confirm" && planning, leaveConfirm);
  useBackLayer(phase === "idle" && (parcelMode || hourlyMode) && planning, () => {
    endParcel();
    endHourly();
  });
  /** **أطوارُ الطلب بلا شريط تبويب** كما رُسمت (R06، §٦١-د) — الدبوسُ وورقةُ التأكيد، **ولكلٍّ منهما مخرجُه إلى الرئيسية
   *  وشريطِها** (السهمُ و«إلغاء»). **و«إلى أين؟» بلا انطلاقٍ يُبقيه**: لا سهمَ فيها يعيد. **وفي المظهرين** (§٦٢/٣) — كان
   *  الليليُّ يرسم الشريطَ والورقةَ القديمين. */
  const requestT2 = !tracking && outcome === null && (picking || confirming);
  useCoverNav(requestT2);
  /** **والتتبّعُ «R07–R09»** — بلا شريطٍ أصلاً (الرحلةُ الجاريةُ تخفيه، `App.tsx::NavBar`) والورقةُ ملتصقةٌ كما رُسمت. */
  const trackingT2 = tracking;
  /** **وخاتمةُ الرحلة «R29» ملتصقةٌ كذلك** — لا شريطَ تحتها أصلاً (`NavBar` يُخفيه ما دامت رحلةٌ معروضة)، وكانت ورقتُها القديمةُ
   *  تطفو فوق مكانه فارغاً. */
  const sheetAttached = requestT2 || trackingT2 || outcome !== null;

  // آخرُ ما يُؤطَّر به — يُقرأ داخل المراقب بلا أن يعيد كلُّ بثٍّ إنشاءَه
  const rideNow = useRef(ride);
  rideNow.current = ride;
  const pingNow = useRef(driverPing);
  pingNow.current = driverPing;

  /** **إطارُ «R06–R09» فوق ورقته** — الحشوُ الثابتُ (٣٢٠) لورقةٍ فوق الشريط، والملتصقةُ أطولُ منه فيغيب الطريقُ تحتها.
   *  فيُقاس ارتفاعُها ويُعاد الإطارُ حين يتغيّر بما يُرى (يصل السعرُ · يُفتح الكوبون · تتبدّل الحال)، والرأسُ فوقه محفوظ.
   *  **والارتفاعُ نفسُه يرفع شعارَ الخريطة** في الأطوار كلِّها (الدبوسُ أيضاً). */
  const sheetBox = useRef<HTMLDivElement>(null);
  /** **إطارُ المسار المرسوم لا إطارُ النقطتين** — طريقٌ يلتفّ يخرج من مربّع طرفيه */
  const previewBox = useRef<[Coordinates, Coordinates, number] | null>(null);
  useEffect(() => {
    if (!confirming || !previewLine || previewLine.length < 2) {
      previewBox.current = null;
      return;
    }
    const lngs = previewLine.map((point) => point[0]);
    const lats = previewLine.map((point) => point[1]);
    previewBox.current = [
      { lat: Math.min(...lats), lng: Math.min(...lngs) },
      { lat: Math.max(...lats), lng: Math.max(...lngs) },
      120,
    ];
    const [a, b, top] = previewBox.current;
    map.current?.fitBounds(a, b, { top, bottom: (sheetBox.current?.getBoundingClientRect().height ?? 320) + 56 });
  }, [confirming, previewLine]);
  useEffect(() => {
    const box = sheetBox.current;
    if (!sheetAttached || !box) {
      setSheetInset(0);
      return;
    }
    const frame = (): [Coordinates, Coordinates, number] | null => {
      if (confirming && pickup && dropoff) return previewBox.current ?? [pickup, dropoff, 120];
      // **ساعاتٌ بلا وجهة** (§٦٣-ج/٥): مربّعٌ صغيرٌ حول الانطلاق — كما يُؤطَّر البحث
      if (confirming && pickup) {
        return [
          { lat: pickup.lat - 0.004, lng: pickup.lng - 0.004 },
          { lat: pickup.lat + 0.004, lng: pickup.lng + 0.004 },
          120,
        ];
      }
      const current = rideNow.current;
      if (!trackingT2 || !current) return null;
      const riding = current.status === "in_progress" || current.status === "at_stop";
      const target = riding ? current.dropoff : current.pickup;
      // **وبطاقةُ الطريق في R09 أطولُ من حبّة R08** — فالإطارُ يبدأ تحتها
      const top = riding ? 170 : 120;
      const ping = pingNow.current;
      if (ping) return [{ lat: ping.lat, lng: ping.lng }, target, top];
      // **بلا موقعٍ للكبتن** (البحث): مربّعٌ صغيرٌ حول النقطة — فتُؤطَّر فوق الورقة لا تحتها
      return [
        { lat: target.lat - 0.004, lng: target.lng - 0.004 },
        { lat: target.lat + 0.004, lng: target.lng + 0.004 },
        top,
      ];
    };
    let last = 0;
    const observer = new ResizeObserver(() => {
      const height = Math.round(box.getBoundingClientRect().height);
      setSheetInset(height);
      if (Math.abs(height - last) < 24) return;
      last = height;
      const view = frame();
      if (view) map.current?.fitBounds(view[0], view[1], { top: view[2], bottom: height + 40 });
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [sheetAttached, trackingT2, confirming, pickup, dropoff, ride?.status]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-bg">
      {/* **«تقييمك يهمّنا»** (SPEC §١٦٢) — في اللحظة الهادئة وحدَها: لا رحلة ولا نتيجة ولا طلبٌ يُرسم ولا ورقةٌ مفتوحة */}
      <RateCardHost calm={browsing && !searchOpen && !suggestTarget && !tappedPlace} />
      {suggestTarget ? <PlaceSuggestSheet target={suggestTarget} onClose={() => setSuggestTarget(null)} /> : null}
      {tappedPlace ? (
        <SheetModalT2 onClose={() => setTappedPlace(null)}>
          <div className="t2-picker-title">{tappedPlace.name}</div>
          {tappedPlace.kind ? <div className="t2-place-kind">{tr(tappedPlace.kind)}</div> : null}
          <button type="button" className="t2-button primary" onClick={() => choosePlaceAs("dropoff")}>
            {tr("اذهب إلى هنا")}
          </button>
          <button type="button" className="t2-button secondary" onClick={() => choosePlaceAs("pickup")}>
            {tr("انطلق من هنا")}
          </button>
          {openFlags.suggestions ? (
            <button
              type="button"
              className="t2-button secondary"
              onClick={() => {
                setSuggestTarget({ kind: "fix", lat: tappedPlace.lat, lng: tappedPlace.lng, currentName: tappedPlace.name });
                setTappedPlace(null);
              }}
            >
              {tr("اقترح تصحيحاً")}
            </button>
          ) : null}
        </SheetModalT2>
      ) : null}
      {browsing ? (
        <RiderHomeT2 {...homeProps} />
      ) : (
        <>
      {mapNode}

      {/* **ما فوق الخريطة — TAXO 2.0 في المظهرين** (§٦٢/٣): كان الليليُّ يرسم الرأسَ والدبوسَ القديمين، بالأفعال نفسِها */}
      {trackingT2 ? (
        // **التتبّعُ كما رُسم** (R07–R09): لا رأسَ ولا «موقعي» — «الكبتن على بعد…» أو بطاقةُ الطريق، **ومبدّلُ السِمة باقٍ**
        // (قرارُ المالك ٢٥ — وفي الرحلة لا شريطَ ولا «إعدادات» يُبلغان)
        <>
          {ride!.status === "in_progress" || ride!.status === "at_stop" ? (
            <TripCardT2 ride={ride!} driverPing={driverPing} routePoints={routeLine} />
          ) : (
            <ApproachChipT2 ride={ride!} driverPing={driverPing} minutes={approachMinutes} />
          )}
          <ThemeButtonT2
            dark={dark}
            low={ride!.status === "in_progress" || ride!.status === "at_stop"}
            onToggle={() => setChoice(dark ? "light" : "dark")}
          />
        </>
      ) : (
        <>
          {picking ? <PinT2 target={phase === "pick-pickup" ? "pickup" : "dropoff"} /> : null}
          <MapHeaderT2
            initial={user?.name.slice(0, 1) ?? tr("؟")}
            unread={unreadNotifications}
            dark={dark}
            onBack={confirming ? leaveConfirm : null}
            onOpenAccount={() => navigate("/account")}
            onOpenNotifications={() => navigate("/account/notifications")}
            onToggleTheme={() => setChoice(dark ? "light" : "dark")}
          />
          {/* **ولا زرَّ «موقعي» في ورقة الطلب** كما رُسمت — النقطتان محدّدتان، والدبوسُ وحدَه يحتاجه */}
          {confirming ? null : <LocateButtonT2 onLocate={() => void locateMe()} />}
        </>
      )}

      {/* **الأوراقُ تنتهي فوق الشريط** (`bottom:66px` في النموذج): ورقةٌ تلتصق
          بأسفل الشاشة تحت شريطٍ ثابتٍ تُخفي سطرَها الأخير — وهو زرُّ الطلب */}
      {/* **وفي أطوار الطلب نهاراً لا شريطَ** (`requestT2`) — فالورقةُ ملتصقةٌ بأسفل الشاشة كما رُسمت */}
      <div
        ref={sheetBox}
        className={`pointer-events-none absolute inset-x-0 ${sheetAttached ? "bottom-0" : "bottom-nav"} mx-auto max-w-lg`}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={tracking || outcome ? `ride-${ride!.status}` : phase}
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: "spring", stiffness: 340, damping: 32 }}
            className="pointer-events-auto"
          >
            {tracking ? (
              <TrackingSheetT2
                ride={ride!}
                onChanged={() => void refresh()}
                driverPing={driverPing}
                routePoints={routeLine}
                nearby={carsWhileSearching === null ? null : carsWhileSearching.length}
                justFound={justFound}
                pickupLine={
                  pickup && pickup.lat === ride!.pickup.lat && pickup.lng === ride!.pickup.lng ? pickupLine : null
                }
              />
            ) : outcome ? (
              <OutcomeSheetT2
                ride={outcome}
                onDismiss={() => {
                  closeOutcome(outcome.id);
                  // **تقييمُ المتجر** (البند ٦) — بعد الثانية المكتملة، والورقةُ أُغلقت بعد التقييم
                  if (outcome.status === "completed") {
                    noteCompletedRide(outcome.id);
                    maybeAskForReview();
                  }
                }}
                onAcceptAnyDriver={() => acceptAnyDriver(outcome)}
                // **ولا «جدولي» لطرد** (§٦٣-ج/٤) **ولا لساعات** (§٦٣-ج/٥) — الحجزُ لا يحملهما، وحجزٌ بنقطتيه وحدهما رحلةٌ عاديّة
                onScheduleAgain={outcome.ride_type === "standard" ? () => scheduleAgain(outcome) : undefined}
                // **و«نوسّع البحث» للرحلة التي تُعاد بنفسها وحدَها** (§٦٤-ج/٤-٣): لا طرد (المستلمُ لا يُنشر بعد الانتهاء) ولا ساعات
                // (سعرُها يُسأل في ورقتها) **ولا لشخصٍ آخر** (اسمُه ورقمُه لا يُنشران بعد الانتهاء — وطلبٌ بلاهما رحلةٌ لها هي صامتةً)،
                // **ولا مرّةً ثانية**: الدائرةُ الموسَّعةُ ثابتةٌ في الخلفية، فـ«دائرةٍ أوسع» تكذب على بحثٍ وُسِّع. **ولا لمشتركة**:
                // موافقتُها على المشاركة تُعطى بيدها في ورقة التأكيد لا تُنسخ إلى طلبٍ جديد — والسؤالان معاً لأن نسبةَ صفرٍ مضبوطةٌ
                // تُخفي المشاركةَ عن الأوّل
                onWidenSearch={
                  outcome.ride_type === "standard" &&
                  !outcome.for_other &&
                  !outcome.search_widened &&
                  !(Number(outcome.share_discount_percent) > 0 || outcome.share_group_id)
                    ? () => widenSearch(outcome)
                    : undefined
                }
                onNegotiateAgain={outcome.negotiation_offer ? () => negotiateAgain(outcome) : undefined}
                firstRide={{
                  message: first.offer?.busy_message ?? null,
                  onRetry: () => repeatFirstRide(outcome, true),
                  onPay: () => repeatFirstRide(outcome, false),
                }}
                error={error}
              />
            ) : picking ? (
              <PickingSheetT2
                targetLabel={phase === "pick-pickup" ? tr("نقطة الانطلاق") : tr("وجهتك")}
                address={pinAddress}
                loading={pinLoading}
                onConfirm={confirmPin}
                // **والساعاتُ تعود إلى ورقتها ولو بلا وجهة** (§٦٣-ج/٥) — ما دام انطلاقُها معروفاً
                onCancel={() => setPhase(dropoff || (hourlyMode && pickup) ? "confirm" : "idle")}
                onSearch={
                  phase === "pick-dropoff"
                    ? () => openSearch("dropoff")
                    : searchV2 && phase === "pick-pickup"
                      ? () => openSearch("pickup")
                      : searchV2 && phase === "pick-stop"
                        ? () => openSearch("stop")
                        : undefined
                }
              />
            ) : phase === "confirm" && confirmProps ? (
              <ConfirmRideT2 key={quoteTurn} {...confirmProps} />
            ) : (
              <WhereToSheetT2
                places={places}
                pickupLabel={pickupAddress ?? (pickup ? (pickupLine ?? tr("الموقع المحدد")) : locationState === "denied" ? tr("حدّد نقطة الانطلاق") : tr("موقعي الحالي"))}
                onSearch={() => openSearch("dropoff")}
                onPickPlace={(place) =>
                  pickPlace({
                    id: `place:${place.id}`,
                    name: place.label,
                    address: place.address ?? "",
                    coordinates: { lat: place.lat, lng: place.lng },
                  })
                }
                onChangePickup={() => (searchV2 ? openSearch("pickup") : adjustPickup())}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>

        </>
      )}

      <DestinationSearch
        open={searchOpen}
        onOpenChange={setSearchOpen}
        token={token}
        country={user?.country_code ?? "JO"}
        near={pickup ?? center}
        onPick={searchFor === "pickup" ? pickPickup : searchFor === "stop" ? pickStop : pickPlace}
        onPickOnMap={() => (searchFor === "pickup" ? adjustPickup() : setPhase(searchFor === "stop" ? "pick-stop" : "pick-dropoff"))}
        // **«بلا وجهة» للساعات وحدَها** (§٦٣-ج/٥) — وكلُّ طلبٍ غيرِها بلا صفِّه كما كان
        onSkip={hourlyMode && searchFor === "dropoff" ? skipDestination : undefined}
        onHere={searchFor === "pickup" ? pickHere : undefined}
        airports={searchFor === "dropoff" ? airportPicks : undefined}
        // **«أحضر غرضي»** (§٧٢-ج/١): السؤالُ الأوّلُ عن مكان الغرض، وما بعده عن مكان التسليم
        title={
          searchFor === "pickup"
            ? tr("من أين تنطلق؟")
            : searchFor === "stop"
              ? tr("أضف محطة")
              : fetchItemStage
                ? tr("أين غرضك؟")
                : parcelMode && parcelFetch
                  ? tr("إلى أين يصلك؟")
                  : undefined
        }
      />

    </div>
  );
}
