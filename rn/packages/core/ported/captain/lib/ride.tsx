/** حالةُ العمل: الاتصال، والعرض الوارد، والرحلة الجارية.
 *
 * **مصدرٌ واحد لحالة الكبتن أثناء العمل**، فوق الشاشات لا داخل واحدة: بطاقةُ
 * الطلب تصل على المقبس وقد يكون الكبتن في أي شاشة، والرحلة الجارية تسبق كل
 * شيء عند فتح التطبيق.
 *
 * ثلاث قواعد من SPEC القسم 10 تسكن هنا:
 *
 * - **الاسترجاع عبر REST عند كل اتصال**: رسالة `connected` تحمل الرحلة
 *   الجارية، فانقطاعٌ وعودة لا يتركان الشاشة على حالةٍ قديمة.
 * - **مهلةُ العرض عشرون ثانية**، ومصدرُها الخلفية (`expires_in_seconds`) لا
 *   رقمٌ مكتوبٌ هنا — القيمة قاعدةٌ في `services/dispatch.py` والاختبارات
 *   تضغطها، فرقمٌ ثابتٌ في الواجهة يفترق عنها.
 * - **العرض يسقط بانقضاء مهلته** بلا انتظار حدث: `offer_expired` قد لا يصل
 *   إن كان المقبس منقطعاً في تلك اللحظة بالضبط.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import {
  hideOfferAlert,
  maybeAskForOverlay,
  showOfferAlert,
  setOfferLabels,
} from "@/lib/offer-alert";
import { onlineService } from "@/lib/online-service";
import { digits, formatAmount } from "@/lib/utils";
import { CATEGORY_LABEL, CURRENCY_LABEL } from "@/lib/rideFormat";
import { offerLoopToken, play, startOfferLoop, stopOfferLoop } from "@/lib/sound";
import { heardFromSystem } from "@/lib/push";
import { dispatchTripComms } from "@/lib/trip-comms";
import { presentNotice } from "@/components/PushNotices";

import { getActiveRide, goOfflineOverRest, goOnlineOverRest } from "@/api/endpoints";
import { rememberOnline, wantsOnline } from "@/lib/online-intent";
import type { Coordinates, OfferDiscount, OfferNet, Ride } from "@/api/types";
import type { CliqTransfer } from "@/components/CliqTransferSheet";
import { useRideActivity } from "@/lib/native-ios";
import { MissedOffers } from "@/lib/missed-offer";
import { type BroadcastMode, DriverSocket, type DriverSocketEvent } from "@/lib/socket";
import { useSession } from "@/lib/session"; import { tr } from "@/lib/i18n";

/** حالاتُ الرحلة التي تعني «الكبتن مشغول الآن» — مرآةُ `ACTIVE_DRIVER_STATUSES`. */
const ACTIVE: ReadonlySet<string> = new Set([
  "accepted",
  "arrived",
  "in_progress",
  // الوقوفُ عند محطةٍ رحلةٌ جارية (المرحلة 12-ب) — ونقصُها هنا كان يُسقط
  // الرحلةَ من الشاشة فيعود الكبتن إلى «ابدأ الاستقبال» وهو واقفٌ بالراكب
  "at_stop",
]);


export function isActive(ride: Ride | null): ride is Ride {
  return ride !== null && ACTIVE.has(ride.status);
}

export interface Offer {
  ride: Ride;
  distanceKm: number;
  /** لحظةُ انتهاء المهلة — منها يُحسب العدّاد، فلا ينجرف مع إعادة الرسم. */
  expiresAt: number;
  totalSeconds: number;
  /** **سعرُك المقابل** (§٩٢-أ/٣) بعد «سعر آخر» — والبطاقةُ تبقى بمهلة جواب الراكب بانتظاره */
  countered?: string;
  /** **خصمُ عرض الراكب** (§١١٤-د) — يُقرأ قبل القبول */
  discount?: OfferDiscount;
  /** **صافيك وأسبابُ الإضافة** (§١٤٥/٥) — يُقرأ قبل القبول */
  net?: OfferNet;
}

interface RideState {
  /** **الخادمُ قبله والمقبسُ حيّ** — لا «ضغط الزرّ» ولا «المقبسُ مفتوح» (`socket-liveness.ts`) */
  online: boolean;
  connecting: boolean;
  /** **كان مستقبِلاً وانقطع، ونعيد وصلَه** — لا تصله طلباتٌ الآن، ولم يُطفئ هو شيئاً */
  reconnecting: boolean;
  ride: Ride | null;
  offer: Offer | null;
  /** حوالةُ كليك أدخل الراكب مرجعها وتنتظر قولَ الكبتن (القسم 6.2). */
  transfer: CliqTransfer | null;
  position: Coordinates | null;
  error: string | null;
  goOnline: () => void;
  /** وصل طلبٌ إشعاراً والتطبيقُ أمامه — وإن لم تكن بطاقتُه على الشاشة يُعاد وصلُ المقبس فتعود */
  offerPushed: (rideId: string | undefined) => void;
  goOffline: () => void;
  /** **آخرُ نقاط الرحلة تُرسل قبل إنهائها** (§٧٥-ج) — فلا تقصر مسافةُ الأجرة بآخر دفعة */
  flushTrip: () => Promise<void>;
  setRide: (ride: Ride | null) => void;
  dismissOffer: () => void;
  /** **«سعر آخر» أُرسل** — تبقى البطاقةُ بمهلة جواب الراكب، وتسكت نغمتُها */
  holdOffer: (amount: string, seconds: number) => void;
  dismissTransfer: () => void;
  clearError: () => void;
}

const RideContext = createContext<RideState>({
  online: false,
  connecting: false,
  reconnecting: false,
  ride: null,
  offer: null,
  transfer: null,
  position: null,
  error: null,
  goOnline: () => undefined,
  goOffline: () => undefined,
  flushTrip: () => Promise.resolve(),
  setRide: () => undefined,
  dismissOffer: () => undefined,
  holdOffer: () => undefined,
  dismissTransfer: () => undefined,
  clearError: () => undefined,
  offerPushed: () => undefined,
});

export function RideProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const [online, setOnline] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [ride, setRide] = useState<Ride | null>(null);
  const [offer, setOffer] = useState<Offer | null>(null);
  const [transfer, setTransfer] = useState<CliqTransfer | null>(null);
  const [position, setPosition] = useState<Coordinates | null>(null);
  const [error, setError] = useState<string | null>(null);
  const socket = useRef<DriverSocket | null>(null);
  /** نداءُ «خرجتُ» الذي لم يصل جوابُه — **ومن بدأ ثانيةً ينتظره**: وصولُه بعد الوصل الجديد يُخرجه عند الخادم والشاشةُ تقول «متصل» */
  const leaving = useRef<Promise<unknown> | null>(null);
  const missed = useRef(new MissedOffers());
  /** ما فات والتطبيقُ خلف الشاشة — يُقال حين يعود صاحبُه إليها لا قبلها */
  const untold = useRef<string[]>([]);

  /** **«فاتك طلب»** — مرّةً، بلطف (`lib/missed-offer.ts`) */
  const tellMissed = useCallback((rideIds: readonly string[]) => {
    untold.current = [...new Set([...untold.current, ...rideIds])];
    if (document.hidden || untold.current.length === 0) return;
    const ids = untold.current;
    untold.current = [];
    const fresh = missed.current.toTell(ids, Date.now());
    if (fresh.length > 0) {
      presentNotice(
        fresh.length === 1
          ? { title: tr("فاتك طلب"), body: tr("انقطع الاتصال فانتهى وقته قبل أن تردّ عليه.") }
          : { title: tr("فاتتك طلبات"), body: tr("انقطع الاتصال فانتهى وقتها قبل أن تردّ عليها.") },
      );
    }
    socket.current?.acknowledgeMissed(ids);
  }, []);
  useEffect(() => {
    const back = () => tellMissed([]);
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [tellMissed]);

  const handle = useCallback((event: DriverSocketEvent) => {
    switch (event.type) {
      case "connected":
        setRide(isActive(event.active_ride ?? null) ? event.active_ride : null);
        if (event.missed_offers?.length) tellMissed(event.missed_offers);
        break;
      case "ride_offer":
        missed.current.shown(event.ride.id, Date.now());
        setOffer({
          ride: event.ride,
          distanceKm: event.distance_to_pickup_km,
          expiresAt: Date.now() + event.expires_in_seconds * 1_000,
          totalSeconds: event.expires_in_seconds,
          discount: event.offer_discount,
          net: event.offer_net,
        });
        // **النغمةُ تُكرَّر حتى ينتهي العدّاد** (§9.1) — **ولم تكن تُنادى من
        // أيِّ موضع** (قِيس 2026-08-30): الجدولُ مبنيٌّ منذ المرحلة ١٠
        // **ولا سلكَ إليه**، فكانت البطاقةُ تصل صامتةً.
        if (!document.hidden) startOfferLoop();

        // **الأولويةُ كما رسمها التصميم**: بطاقةٌ داخل التطبيق ← ورقةٌ سفليّة
        // ← فقاعةٌ عائمة ← إشعارُ ملء الشاشة. **أوّلُ متاحٍ يُستعمل والبقيّةُ
        // تُلغى**، فلا يستقبل الكبتنُ البلاغَ نفسَه مرّتين.
        //
        // **وهذا الشرطُ يفصل الأولى عمّا بعدها وحدَه**: من ينظر إلى الشاشة
        // يرى البطاقةَ فيها، **وورقةٌ فوقها تغطّي ما جاءت تعرضه**. والاختيارُ
        // بين الثلاث الباقيات في `OfferAlert` — لأنه يقرأ القفلَ والإذن.
        //
        // **والنغمةُ في الخلفية لمن يرنّ أوّلاً** (§٦١-ل/٥): حزمةُ الدمج ترنّ
        // بنفسها بصوت الطلب على مجرى المنبّه — **فلا ترنّ نغمةُ الويب فوقها**؛
        // والأقدمُ لا تقول شيئاً **فترنّ نغمةُ الويب كما كانت**. **ورفضٌ أو
        // انقضاءٌ أثناء السؤال يُبقيها صامتة** (`offerLoopToken`).
        if (document.hidden) {
          stopOfferLoop();
          const since = offerLoopToken();
          void showOfferAlert({
            rideId: event.ride.id,
            fare: formatAmount(event.ride.current_fare, event.ride.currency),
            currency: CURRENCY_LABEL[event.ride.currency],
            // **فارغةٌ اليومَ عن قصد**: طريقةُ الدفع يختارها الراكبُ في شاشة
            // الدفع بعد الرحلة (§6)، **فلا تُعرف لحظةَ العرض** — والتصميمُ
            // يرسم «كاش» هنا. **ولا تُخترع**: كاشٌ يعني مالاً في يده وعمولةً
            // عليه، وكتابتُها ظنّاً تغيّر ما يقرّر به.
            method: "",
            category: CATEGORY_LABEL[event.ride.vehicle_category],
            distance: tr("{0} كم", { 0: digits(String(event.distance_to_pickup_km)) }),
            pickup: event.ride.pickup_address ?? "",
            drop: event.ride.dropoff_address ?? "",
            seconds: event.expires_in_seconds,
          }).then((sounding) => {
            if (!sounding) startOfferLoop(since);
          });
        }
        break;
      case "offer_expired":
        setOffer(null);
        stopOfferLoop();
        play("offerExpired");
        void hideOfferAlert();
        if (event.missed) tellMissed([event.ride_id]);
        break;
      case "driver_assigned":
        setOffer(null);
        stopOfferLoop();
        void hideOfferAlert();
        setRide(event.ride);
        break;
      // **نغمةُ الوصول هادئةٌ عمداً**: تقع والكبتنُ يقود
      case "driver_arrived":
        setOffer(null);
        stopOfferLoop();
        play("driverArrived");
        void hideOfferAlert();
        setRide(event.ride);
        break;
      case "ride_started":
        setOffer(null);
        stopOfferLoop();
        play("rideStarted");
        void hideOfferAlert();
        setRide(event.ride);
        break;
      // **الإنهاءُ غيرُ التحصيل**: هذه لانتهاء العمل، و`collected` لوصول
      // المال — **ونغمةٌ واحدةٌ لحدثين تجعله يظنّ أنه قبض ولم يقبض**
      //
      // **وهذان لهما إشعارٌ أيضاً** — والغائبُ عن التطبيق يصله الإشعارُ بصوت
      // قناته (§٦١-ل/٣)، **فلا تُسمع نغمةُ الويب فوقه** (`heardFromSystem`)
      case "ride_completed":
        setOffer(null);
        stopOfferLoop();
        if (!heardFromSystem()) play("rideCompleted");
        void hideOfferAlert();
        setRide(event.ride);
        break;
      // **والإلغاءُ بلا نغمةِ فرح**: `notify` خبرٌ محايد
      case "ride_cancelled":
        setOffer(null);
        stopOfferLoop();
        if (!heardFromSystem()) play("notify");
        void hideOfferAlert();
        setRide(event.ride);
        break;
      // **«غيّر الراكبُ الوجهة»** (SPEC §١٠٩-أ/٥) — الرحلةُ تُستبدل بقيمها الجديدة (الوجهةُ والأجرة)، والمسارُ يُعاد جلبُه لأن مفتاحَه
      // الوجهةُ (`Home.tsx`)؛ **والبلاغُ «غيّر الراكبُ الوجهة — …» يصل `notice` بنصّه وصوته** فلا نغمةَ ثانيةً هنا
      case "ride_destination_changed":
        setRide(event.ride);
        break;
      // **بلاغُ ما لا يُرسم من حدثٍ له** (§٦١-ل/٣) — اشتراكٌ، وثيقةٌ، بقشيش
      case "notice":
        presentNotice(event);
        break;
      // **محادثةُ الرحلة ومكالمتُها على المقبس نفسِه** (§٦٦) — تُمرَّر إلى طبقتها (`lib/comms.tsx`) ولا تمسّ حالَ الرحلة
      case "chat_message":
      case "chat_read":
      case "incoming_call":
      case "call_answered":
      case "call_ended":
      case "call_signal":
        dispatchTripComms(event);
        break;
      case "cliq_transfer_submitted":
        setTransfer({
          rideId: event.ride_id,
          paymentId: event.payment_id,
          amount: event.amount,
          currency: event.currency,
          transferReference: event.transfer_reference,
          expiresAt: event.expires_at,
        });
        break;
      default:
        break;
    }
  }, [tellMissed]);

  const goOnline = useCallback(() => {
    if (socket.current || !user) return;
    rememberOnline(true);
    setError(null);
    setConnecting(true);
    const client = new DriverSocket({
      onEvent: handle,
      onOpen: () => {
        setConnecting(false);
        setReconnecting(false);
        setOnline(true);
        // **الخدمةُ تبدأ مع الاستقبال لا مع فتح التطبيق** (شرطُ المالك): لا
        // إشعارَ دائمٌ لكبتنٍ غيرِ عامل
        onlineService.start();
        // **تسمياتُ ما ترسمه الحزمةُ من الإشعار وحدَه** (أمرُ المالك ٢٠٢٦-١١-٢٦) — العملاتُ والفئاتُ و«كم» بلغة التطبيق
        setOfferLabels({
          ...Object.fromEntries((["JOD", "LYD", "DZD"] as const).map((code) => [`currency.${code}`, CURRENCY_LABEL[code]])),
          ...Object.fromEntries(Object.keys(CATEGORY_LABEL).map((key) => [`category.${key}`, CATEGORY_LABEL[key as keyof typeof CATEGORY_LABEL]])),
          km: tr("كم"),
        });
        // **وإذنُ النافذة العائمة يُطلب هنا لا عند الباب** (قرارُ المالك
        // 2026-08-30): «تُطلب عند أول استقبال طلبات، وبسطرٍ يقول ما تفعله».
        // **ومرّةً واحدةً لا في كلِّ اتصال**: من رفضه لا يُساق إلى إعدادات
        // النظام كلَّ صباح — وطلبٌ يتكرّر يُطفأ ومعه ما يحمله.
        void maybeAskForOverlay();
        // الاسترجاع عبر REST عند كل اتصال (القسم 10) — ورسالةُ `connected`
        // تحمل نفس اللقطة، فأيّهما وصل أولاً يصحّح الآخر
        getActiveRide()
          .then((active) => setRide(isActive(active) ? active : null))
          .catch(() => undefined);
      },
      onClose: (permanent) => {
        setOnline(false);
        // **والإشعارُ يقول أيَّ الحالين**: انقطاعٌ يُعاد وصلُه، أو انتهاءٌ.
        // **وصمتٌ هنا يترك كبتناً يظنّ نفسه مستقبِلاً وليس كذلك** — وهو
        // أخطرُ من ألّا يتصل أصلاً، لأنه يعدّ الصمتَ «لا طلبات اليوم»
        setConnecting(false);
        // **«نعيد الاتصال» لا «غير متصل»** (أمرُ المالك ٢٠٢٦-١٢-٢٦ الثامن ٢/٢): كان الزرُّ يعود إلى «ابدأ الاستقبال» في كلِّ انقطاع —
        // **وضغطُه لا يفعل شيئاً** لأن المقبسَ قائمٌ يحاول. والآن يُقال ما يجري، وضغطُه يوقف
        setReconnecting(!permanent);
        if (permanent) {
          socket.current = null;
          onlineService.stop();
          // **وانتهاءٌ يُنهي الحضورَ صراحةً** — فمقبسٌ أُغلق يترك
          // `drivers.is_online = true` وقد قِيس ذلك على الإنتاج: صفوفٌ تقول
          // «متصل» ولا مفتاحَ حضورٍ في Redis. **والعمودُ الذي يقول ما ليس
          // كذلك يُضلّل تقريراً يوماً ما.**
          void goOfflineOverRest().catch(() => undefined);
        } else {
          onlineService.degraded();
          // **بديلُ REST في اللحظة التي وُجد لها** (SPEC §10): المقبسُ سقط
          // وسيُعاد وصلُه، **والكبتنُ في هذه الأثناء غيرُ مرئيٍّ للتوزيع** —
          // فلا تصله رحلةٌ ويحسب الصمتَ «لا طلبات».
          //
          // **وكان مبنيّاً في الخلفية ومختبَراً ولا ينادِيه أحد** — بابٌ بلا
          // زرٍّ في أخطر موضع، ووصلُه هنا هو ما كان ناقصاً. **ولا يُفشِل
          // شيئاً**: فشلُه يعني أن الشبكةَ ساقطةٌ أصلاً، وإعادةُ الوصل هي
          // المخرجُ لا رسالةُ خطأٍ لمن لا يستطيع فعل شيء.
          void goOnlineOverRest().catch(() => undefined);
        }
      },
      onRejected: (reason) => {
        setError(reason);
        setConnecting(false);
      },
    });
    socket.current = client;
    // أوقف وبدأ بين انتظارين — فلا يُفتح مقبسٌ تركه صاحبُه
    const open = () => {
      if (socket.current === client) client.open();
    };
    if (leaving.current) void leaving.current.finally(open);
    else open();
  }, [handle, user]);

  /** ما وصلت بطاقتُه إلى الشاشة — يبقى بعد قبولها أو رفضها، فلا يُعاد الوصلُ لطلبٍ رآه وأجابه */
  const arrived = useRef<string[]>([]);
  useEffect(() => {
    if (offer) arrived.current = [offer.ride.id, ...arrived.current.filter((id) => id !== offer.ride.id)].slice(0, 10);
  }, [offer]);
  const offerPushed = useCallback((rideId: string | undefined) => {
    // **والطريقان يخرجان معاً** — الإشعارُ قد يسبق المقبسَ بلحظة، فيُنتظر قبل أن يُحكم عليه بالموت (ظهر على الهاتف الافتراضيّ: قُطع مقبسٌ حيٌّ وسطَ القبول)
    if (!rideId) return;
    window.setTimeout(() => {
      if (!document.hidden && !arrived.current.includes(rideId)) socket.current?.renew();
    }, 1_500);
  }, []);

  const goOffline = useCallback(() => {
    // **خرج بيده** (أو خرج من حسابه) — فلا يُعاد وصلُه عند الفتح التالي (البند ٢٠)
    rememberOnline(false);
    if (socket.current) {
      socket.current.close();
      socket.current = null;
      // **والخروجُ يُقال للخادم من هنا** لا من بلاغ إغلاق المقبس: من أوقف وهو منقطعٌ لا مقبسَ له يُغلَق، **فكان يبقى عند الخادم متّصلاً**
      const left = goOfflineOverRest()
        .catch(() => undefined)
        .finally(() => {
          if (leaving.current === left) leaving.current = null;
        });
      leaving.current = left;
    }
    onlineService.stop();
    setOnline(false);
    setConnecting(false);
    setReconnecting(false);
    // **والنغمةُ مع البطاقة** — من خرج من الاستقبال وبطاقتُه قائمةٌ لا يبقى هاتفُه يرنّ
    stopOfferLoop();
    setOffer(null);
  }, []);

  // **الرحلة الجارية تُقرأ عند فتح التطبيق، لا عند فتح المقبس وحده.**
  //
  // كان الاسترجاع معلّقاً بـ`goOnline().onOpen` فقط، فكبتنٌ أُغلق تطبيقه وسط
  // رحلة يعود إلى شاشةٍ تعرض عليه «ابدأ الاستقبال» — كأنه فارغ — وراكبُه في
  // سيارته. ولا يستعيد رحلته إلا إن ضغط زرَّ الاستقبال، وهو آخرُ ما يخطر لمن
  // يظن أنه فقدها. وهذا ما كان سطرُ الوصف أعلى الملف يعِد به («والرحلة
  // الجارية تسبق كل شيء عند فتح التطبيق») ولا ينفّذه أحد.
  //
  // والنداءان لا يتعارضان: كلاهما يكتب نفس القيمة من نفس المصدر، وأيُّهما
  // وصل ثانياً كتب الأحدث.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    getActiveRide()
      .then((active) => {
        if (!cancelled) setRide(isActive(active) ? active : null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [user]);

  // **يعود متّصلاً عند الفتح إن لم يخرج بيده** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٢٠، SPEC §١٣٣): أندرويد يقتل التطبيقَ أو ينقطع
  // الاتصال فيُخرجه الخادمُ بعد المهلة — **وكان يفتح التطبيقَ فيجده «غير متّصل» ولا يدري**، فيعدّ الصمتَ «لا طلبات»
  useEffect(() => {
    if (user && wantsOnline() && !socket.current) goOnline();
  }, [user, goOnline]);

  // الخروج من الحساب يغلق المقبس: مقبسٌ حيٌّ بعد الخروج يبقي الكبتن في
  // التوزيع وقد أغلق تطبيقه
  useEffect(() => {
    if (!user) goOffline();
  }, [user, goOffline]);

  useEffect(() => () => socket.current?.close(), []);

  // **حالُ البثّ من الرحلة** (§٧٥-ج): في الطريق إلى الراكب كلَّ ١٠ ثوانٍ، وفي الرحلة نقاطٌ تُرسل دفعات، وما سواهما متاحٌ ينتظر
  const broadcastMode: BroadcastMode =
    ride?.status === "in_progress" || ride?.status === "at_stop"
      ? "trip"
      : ride?.status === "accepted" || ride?.status === "arrived"
        ? "heading"
        : "available";
  useEffect(() => {
    socket.current?.setMode(broadcastMode);
  }, [broadcastMode, online]);

  // **ما يتراكم يُقرأ وهو يتراكم** (§٦٢-ج/٤٢): رسمُ الانتظار والوقفة وعدّادُ الأجرة مبالغُ يحسبها الخادمُ لحظةَ القراءة —
  // وبلا إطارٍ جديدٍ تقف حيث قُرئت والدقائقُ تمشي («وقد يتأخّر دقائق» — `useElapsedMinutes`). **فما دام انتظارٌ أو وقفةٌ
  // مفتوحاً تُقرأ الرحلةُ كلَّ نصف دقيقة**، وحين يُغلق يكفّ: لا نداءَ على رحلةٍ لا يتراكم فيها شيء
  const accruing =
    ride !== null &&
    (ride.open_pause !== null || ride.stops.some((stop) => stop.arrived_at !== null && stop.resumed_at === null));
  useEffect(() => {
    if (!accruing) return;
    const timer = window.setInterval(() => {
      getActiveRide()
        .then((active) => setRide(isActive(active) ? active : null))
        .catch(() => undefined);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [accruing]);

  // **رحلةٌ جاريةٌ بلا مقبس تُقرأ كلَّ ربع دقيقة** (قِيس ٢٠٢٦-١١-٢٠): التطبيقُ يسترجع الرحلةَ عند فتحه عبر REST، **والمقبسُ لا يُفتح
  // إلا بزرّ الاستقبال** — فكبتنٌ أُعيد فتحُ تطبيقه وسط رحلةٍ يبقى بلا أحداثها، **وتعديلُ الوجهة (§١٠٩-أ/٥) لا يصله فيقود إلى
  // الوجهة القديمة بالأجرة القديمة**. القراءةُ لا تمسّ الحضورَ ولا التوزيع، وتكفّ لحظةَ يعود المقبسُ أو تنتهي الرحلة
  const rideId = ride?.id ?? null;
  useEffect(() => {
    if (!rideId || online) return;
    const timer = window.setInterval(() => {
      getActiveRide()
        .then((active) => setRide(isActive(active) ? active : null))
        .catch(() => undefined);
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [rideId, online]);

  // **وغيرُ المتّصل يرى موضعَه لا عمّان** (قِيس على S21، ٢٠٢٦-١١-٢٠): قراءةٌ واحدةٌ **إن كان الإذنُ ممنوحاً سلفاً** — لا طلبَ إذنٍ
  // من الرئيسيّة (الطلبُ عند «ابدأ الاستقبال»، `location-gate.ts`)، ولا مراقبةَ مستمرّة؛ والمتّصلُ يُقرأ من المقبس كما كان
  const located = position !== null;
  useEffect(() => {
    if (online || located) return;
    let live = true;
    void (async () => {
      try {
        const state = await navigator.permissions?.query({ name: "geolocation" as PermissionName });
        if (state?.state !== "granted") return;
        navigator.geolocation.getCurrentPosition(
          (fix) => {
            if (live) setPosition({ lat: fix.coords.latitude, lng: fix.coords.longitude });
          },
          () => undefined,
          { timeout: 8000, maximumAge: 120_000 },
        );
      } catch {
        // لا Permissions API ⇐ لا قراءة؛ والمركزُ مركزُ الدولة (`countryCenter`)
      }
    })();
    return () => {
      live = false;
    };
  }, [online, located]);

  // موقعُ الجهاز للخريطة — يُقرأ من المقبس نفسه فلا يُفتح مُراقبان
  useEffect(() => {
    if (!online) return;
    const timer = window.setInterval(() => {
      const fix = socket.current?.position();
      if (fix) {
        setPosition({ lat: fix.coords.latitude, lng: fix.coords.longitude });
      }
    }, 2_000);
    return () => window.clearInterval(timer);
  }, [online]);

  // العرض يسقط بانقضاء مهلته بلا انتظار حدث
  useEffect(() => {
    if (!offer) return;
    const remaining = offer.expiresAt - Date.now();
    if (remaining <= 0) {
      stopOfferLoop();
      setOffer(null);
      return;
    }
    const timer = window.setTimeout(() => {
      stopOfferLoop();
      setOffer(null);
    }, remaining);
    return () => window.clearTimeout(timer);
  }, [offer]);

  // **iOS: الرحلةُ على شاشة القفل وفي Dynamic Island** — صامتٌ على أندرويد والويب (`lib/native-ios.ts`)
  useRideActivity(ride, "driver");

  const value = useMemo<RideState>(
    () => ({
      online,
      connecting,
      reconnecting,
      ride,
      offer,
      transfer,
      position,
      error,
      goOnline,
      offerPushed,
      goOffline,
      flushTrip: () => socket.current?.flushTrip() ?? Promise.resolve(),
      setRide,
      // **طيُّ البطاقة يطوي نغمتَها** (قِيس ٢٠٢٦-١٠-٠٤): كانت الحلقةُ لا يوقفها إلا حدثٌ من المقبس، **والرافضُ لا يصله
      // حدث** (الخادمُ يُسقطه من الجولة بصمت) — فبقيت النغمةُ تتكرّر كلَّ ٢٫٣ ثانية بعد أن اختفت البطاقة
      dismissOffer: () => {
        stopOfferLoop();
        setOffer(null);
      },
      holdOffer: (amount: string, seconds: number) => {
        stopOfferLoop();
        setOffer((current) =>
          current ? { ...current, countered: amount, expiresAt: Date.now() + seconds * 1_000, totalSeconds: seconds } : current,
        );
      },
      dismissTransfer: () => setTransfer(null),
      clearError: () => setError(null),
    }),
    [
      online,
      connecting,
      reconnecting,
      ride,
      offer,
      transfer,
      position,
      error,
      goOnline,
      offerPushed,
      goOffline,
    ],
  );

  return <RideContext.Provider value={value}>{children}</RideContext.Provider>;
}

export function useRide() {
  return useContext(RideContext);
}
