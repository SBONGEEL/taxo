/** حالة الرحلة الجارية والسيارات القريبة — مصدرٌ واحد للشاشتين.
 *
 * الشاشة الرئيسية وشاشة التتبع تقرآن نفس الرحلة ونفس المقبس؛ ومقبسان لحسابٍ
 * واحد يعنيان بثَّ جيرانٍ مضاعفاً وأثرَي حضورٍ متضاربين في Redis. فالمقبس
 * يُفتح هنا مرةً ويعيش ما دام المستخدم داخلاً.
 *
 * و**الاسترجاع بعد الانقطاع عبر REST** كما ينص القسم 10: كل اتصالٍ ناجح يتبعه
 * `GET /rides/me/active` — لأن ما فات أثناء الانقطاع لا يُبثّ ثانيةً.
 */

import { isFirstRide, nothingDue } from "@/lib/first-ride";
import { rememberClosedOutcome } from "@/lib/outcome";
import { Capacitor } from "@capacitor/core";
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

import { getActiveRide, getRide, nearbyDrivers } from "@/api/endpoints";
import type { Coordinates, NearbyDriver, Ride } from "@/api/types";
import { firebaseConfigOf, useConfig } from "@/lib/config";
import { onForegroundMessage } from "@/lib/firebase";
import { heardFromSystem, listenToPush } from "@/lib/push";
import { firstSighting } from "@/lib/notice";
import { ACTIVE_RIDE_STATUSES } from "@/lib/labels";
import { useSession } from "@/lib/session";
import { RiderSocket, type SocketEvent } from "@/lib/socket";
import { play, type Cue } from "@/lib/sound";
import { useRideActivity } from "@/lib/native-ios";
import { dispatchTripComms, isTripCommsEvent, routeCommsPush } from "@/lib/trip-comms";
import { FARE_COUNTER_EVENT } from "@/screens/t2/NegotiationT2"; import { tr } from "@/lib/i18n";

export interface DriverPing {
  lat: number;
  lng: number;
  heading: number | null;
  /** **نقاطُ دفعة الرحلة** (§٧٥-ج): `[lat, lng, heading, ms_before_last]` بترتيبها — تعيدها الخريطةُ على المسار بنعومة */
  path?: [number, number, number | null, number][];
}

/** ما يصل والتطبيق مفتوح: لا يعرضه المتصفح، فيُعرض داخل الشاشة. */
export interface Toast {
  id: number;
  title: string;
  body?: string;
}

interface RideState {
  ride: Ride | null;
  drivers: NearbyDriver[];
  driverPing: DriverPing | null;
  connected: boolean;
  toasts: Toast[];
  dismissToast: (id: number) => void;
  notify: (title: string, body?: string) => void;
  setViewport: (center: Coordinates) => void;
  /** يعيد قراءة الرحلة الجارية من REST — بعد طلبٍ أو إلغاءٍ أو دفع. */
  refresh: () => Promise<Ride | null>;
  /** يثبّت رحلةً عرفتها الشاشة قبل أن يصل بثُّها. */
  setRide: (ride: Ride | null) => void;
  /** **تُطوى خاتمةُ رحلةٍ وتُنسى** (SPEC §٧٦-س): «لاحقاً» أو دفعٌ اكتمل — تُذكر خارج الرئيسية (`lib/outcome`) فلا تعود بعودتها،
   *  **وتُرفع الرحلةُ المنتهيةُ من السياق** فيعود شريطُ التنقّل. */
  closeOutcome: (rideId: string) => void;
}

const RideContext = createContext<RideState>({
  ride: null,
  drivers: [],
  driverPing: null,
  connected: false,
  toasts: [],
  dismissToast: () => undefined,
  notify: () => undefined,
  setViewport: () => undefined,
  refresh: async () => null,
  setRide: () => undefined,
  closeOutcome: () => undefined,
});

const TERMINAL_EVENTS = new Set([
  "ride_completed",
  "ride_cancelled",
  "no_driver_found",
]);

/** حالاتُ الرحلة التي لا تعود منها — **وما بلغها يبقى معروضاً حتى يطويه صاحبُه** (شاشةُ الدفع والتقييم أو «لم نجد كبتناً»). */
const TERMINAL_STATUSES = new Set<Ride["status"]>([
  "completed",
  "cancelled_by_rider",
  "cancelled_by_driver",
  "no_driver_found",
]);

const EVENT_TOAST: Record<string, { title: string; body?: string }> = {
  driver_assigned: { title: tr("قَبِل كابتنٌ رحلتك"), body: tr("هو الآن في طريقه إليك") },
  // **«الكبتن يقترب»** (§61-ي/١١) — مرّةً لكلِّ رحلة، وصوتُه في `EVENT_SOUND`
  driver_approaching: { title: tr("كابتنُك يقترب"), body: tr("على وشك الوصول إلى نقطة الانطلاق — استعدّ.") },
  driver_arrived: { title: tr("وصل الكابتن"), body: tr("الكابتن بانتظارك في نقطة الانطلاق") },
  ride_started: { title: tr("بدأت الرحلة"), body: tr("رحلة موفقة") },
  ride_completed: { title: tr("انتهت الرحلة"), body: tr("شاشة الدفع بانتظارك") },
  ride_cancelled: { title: tr("أُلغيت الرحلة") },
  no_driver_found: {
    title: tr("لم نجد كابتناً متاحاً"),
    body: tr("لم يقبل أي كابتن الطلب — حاول مرة أخرى"),
  },
  driver_connection_lost: {
    title: tr("انقطع اتصال الكابتن"),
    body: tr("الرحلة مستمرة — نحاول استعادة موقعه"),
  },
  driver_reconnected: { title: tr("عاد اتصال الكابتن") },
};

/** **«أحضر غرضي»** (§٧٢-ج/١) — الراكبُ ليس عند نقطة الانطلاق: **الاستلامُ بدءُ الرحلة والتسليمُ انتهاؤها**، ونصُّها نصُّ إشعار
 *  الخلفية نفسُه (`notifications.FETCH_EVENT_TEXT`) — وما ليس هنا يُقال بنصّ الرحلة. */
const FETCH_TOAST: Record<string, { title: string; body?: string }> = {
  driver_assigned: { title: tr("قَبِل كابتنٌ طلبك"), body: tr("في طريقه إلى مكان غرضك") },
  driver_approaching: { title: tr("الكابتن يقترب من مكان غرضك"), body: tr("نبّه من سيسلّمه الغرض.") },
  driver_arrived: { title: tr("وصل الكابتن إلى مكان غرضك"), body: tr("بانتظار من يسلّمه الغرض") },
  ride_started: { title: tr("استلم الكابتن غرضك"), body: tr("في الطريق إليك") },
  ride_completed: { title: tr("وصل غرضك"), body: tr("شاشة الدفع بانتظارك") },
};

/** **أصواتُ الراكب** (§٦١-ي/١٠) — وكانت في الجدول منذ المرحلة ٩ **ولا سلكَ إليها**،
 *  وشاشةُ الإعدادات تَعِد بها («عند قبول الكبتن ووصوله»). **تحت «أصوات التطبيق»
 *  القائم** (`play` يسأله)، **ومع الحدث الذي يُرسم له بلاغُه**: صوتٌ بلا بلاغٍ يُرى
 *  أو بلاغٌ بلا صوتٍ يُسمع لحدثٍ واحدٍ يُقرآن حدثين. والإلغاءُ وما يشبهه بلا صوت —
 *  كما كانت. */
const EVENT_SOUND: Partial<Record<string, Cue>> = {
  driver_assigned: "accepted",
  driver_approaching: "approaching",
  driver_arrived: "arrived",
  ride_started: "started",
  ride_completed: "ended",
};

export function RideProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const { config } = useConfig();
  const [ride, setRide] = useState<Ride | null>(null);
  /** المعروضُ الآن — يقرؤه `adopt` بلا أن يصير تبعيّةً تعيد بناءَ المقبس. */
  const shown = useRef<Ride | null>(null);
  shown.current = ride;
  const [drivers, setDrivers] = useState<NearbyDriver[]>([]);
  const [driverPing, setDriverPing] = useState<DriverPing | null>(null);
  const [connected, setConnected] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const socket = useRef<RiderSocket | null>(null);
  const toastId = useRef(0);
  /** كم إطارَ `nearby_drivers` وصل — صفرٌ يعني أن المقبس لم يتكلّم بعد. */
  const framesSeen = useRef(0);
  /** لقطةٌ في الطريق — الخريطةُ تُحرَّك كثيراً قبل أن يفتح المقبس، وبلا هذا
   *  الحارس يُطلق كلُّ تحريكٍ نداءً ثانياً لا يضيف شيئاً (قِيس: نداءان في
   *  ثانيةٍ واحدةٍ على أوّل رسمة). */
  const snapshotting = useRef(false);

  const notify = useCallback((title: string, body?: string) => {
    const id = ++toastId.current;
    setToasts((current) => [...current, { id, title, body }]);
    window.setTimeout(
      () => setToasts((current) => current.filter((toast) => toast.id !== id)),
      6_000,
    );
  }, []);

  const dismissToast = useCallback(
    (id: number) => setToasts((current) => current.filter((toast) => toast.id !== id)),
    [],
  );

  /** **البابُ الواحدُ للبلاغ بصوته** (§٦١-ل/٣) — من إشعارٍ والتطبيقُ أمامَ صاحبه
   *  (النظامُ لا يرسمه حينها)، **ومن بلاغ المقبس** لما لا يُرسم من حدثٍ له: دفعٌ
   *  تأكّد، إكراميةٌ، تعويضُ إلغاء. **وكانا يصلان صامتين**: الخلفيةُ تحجب الإشعارَ
   *  عن مقبسٍ حيّ، والمقبسُ لا يحمل لهما حدثاً.
   *
   *  **والغائبُ لا يُرسم له شيء** — الإشعارُ نفسُه يصله من النظام بصوت قناته.
   *  **وما رُسم من الطريقين معاً يُرسم مرّة** (`firstSighting`). وصوتُ الحدث إن
   *  كان حدثَ رحلة، **وإلا «الإشعار» تحت مفتاحه** («صوت الإشعارات» يَعِد بها). */
  const presentNotice = useCallback(
    (payload: { title?: string; body?: string; data?: Record<string, string> }) => {
      if (!payload.title || document.hidden) return;
      // **إشعارُ المحادثة والمكالمة لا يُرسم بلاغاً عامّاً** (§٦٦): رسالةٌ تُعدّ في شارتها، ومكالمةٌ ترنّ على شاشتها
      if (routeCommsPush(payload.data, "received")) return;
      if (!firstSighting(payload.title, payload.body)) return;
      notify(payload.title, payload.body);
      play(EVENT_SOUND[payload.data?.type ?? ""] ?? "notify");
    },
    [notify],
  );

  /** **«لا رحلةَ جارية» لا تعني «لا شيءَ يُعرض»** (قِيس على S21 ٢٠٢٦-١٠-٠٨): رحلةٌ اكتملت والتطبيقُ في الجيب — مُجمَّداً
   *  أو بلا شبكة — يفوته حدثُ النهاية، ثمّ يعود المقبسُ بـ`active_ride: null` (المكتملةُ ليست جارية) **فكانت تُمسح، ويعود
   *  الراكبُ إلى الرئيسية بلا شاشة الدفع ولا التقييم** — والتعليقُ أدناه يقول إن الحدثَ النهائيَّ يتركها معروضةً لهذا بعينه.
   *  فالنهائيّةُ المعروضةُ تبقى، **والجاريةُ المعروضةُ تُسأل عن مآلها** (`getRide`): انتهت ⇒ تُعرض نهايتُها، وإلا تُطوى. */
  const adopt = useCallback(async (active: Ride | null): Promise<Ride | null> => {
    if (active) {
      setRide(active);
      return active;
    }
    const before = shown.current;
    if (before && TERMINAL_STATUSES.has(before.status)) return before;
    if (!before) {
      setRide(null);
      return null;
    }
    const latest = await getRide(before.id).catch(() => null);
    const ended = latest && TERMINAL_STATUSES.has(latest.status) ? latest : null;
    setRide(ended);
    return ended;
  }, []);

  const refresh = useCallback(async () => {
    const active = await getActiveRide().catch(() => null);
    const settled = await adopt(active);
    if (!settled?.driver || TERMINAL_STATUSES.has(settled.status)) setDriverPing(null);
    return settled;
  }, [adopt]);

  const onEvent = useCallback(
    (event: SocketEvent) => {
      switch (event.type) {
        case "connected":
          void adopt((event as { active_ride: Ride | null }).active_ride);
          return;

        case "nearby_drivers":
          // العدّادُ يفصل «وصل إطارٌ» عن «لم يصل بعد»: اللقطةُ من REST تُطبَّق
          // ما دام صفراً، ولا تدهس إطاراً وصل أثناء انتظارها (`setViewport`)
          framesSeen.current += 1;
          setDrivers((event as { drivers: NearbyDriver[] }).drivers);
          return;

        case "driver_location": {
          const ping = event as unknown as DriverPing;
          setDriverPing({ lat: ping.lat, lng: ping.lng, heading: ping.heading, path: ping.path });
          return;
        }

        case "error":
          return;

        case "notice":
          presentNotice(event as { title?: string; body?: string; data?: Record<string, string> });
          return;

        default: {
          // **محادثةُ الرحلة ومكالمتُها على المقبس نفسِه** (§٦٦) — تُمرَّر إلى طبقتها (`lib/comms.tsx`) ولا تمرّ بأحداث الرحلة
          if (isTripCommsEvent(event)) {
            dispatchTripComms(event);
            return;
          }
          // **العرضُ المقابلُ وانقضاؤه** (§٩٢) — بلا رحلةٍ في الحمولة؛ يُمرَّر إلى ورقة البحث فتسأل حالَها فوراً
          if (event.type === "fare_counter" || event.type === "fare_counter_expired") {
            window.dispatchEvent(new CustomEvent(FARE_COUNTER_EVENT));
            if (event.type === "fare_counter" && !heardFromSystem()) play("notify");
            return;
          }
          const withRide = event as { ride?: Ride };
          if (withRide.ride) {
            // الحدث النهائي يترك الرحلة معروضةً: شاشة الدفع والتقييم تبنيان
            // عليها، وتنظيفُها من هنا يمسح ما جاء المستخدم لأجله
            setRide(withRide.ride);
          }
          if (TERMINAL_EVENTS.has(event.type)) setDriverPing(null);

          const toast = (withRide.ride?.parcel_fetch ? FETCH_TOAST[event.type] : undefined) ?? EVENT_TOAST[event.type];
          if (toast) {
            // «لم نجد كبتناً» على طلبٍ نسائي يحتاج سببَه: نصٌّ عامّ يقول
            // «لم يقبل أحد» يُقرأ رفضاً شخصياً، والصحيحُ أن المتاحات كنّ
            // بعيداتٍ أو مشغولات — ومعه المخرجُ الفعلي (المرحلة 10-ج)
            const preference = withRide.ride?.gender_preference ?? "any";
            if (event.type === "no_driver_found" && preference === "female") {
              notify(
                tr("لم نجد كابتنة متاحة"),
                tr("لا كابتنة قريبة الآن. جرّبي بعد قليل، أو اطلبي أي كابتن."),
              );
            } else if (event.type === "no_driver_found" && preference === "male") {
              // **و«ذكور» ليس طلبَ كبتنة** (§٦٢-ب/٤٧) — ويختاره الرجلُ في ملفّه أيضاً، فلا يُخاطَب بالمؤنّث
              notify(
                tr("لم نجد كابتناً من الذكور"),
                tr("لا كابتن من الذكور قريبٌ الآن — يمكنك المحاولة بعد قليل، أو طلب أي كابتن."),
              );
            } else if (event.type === "ride_completed" && isFirstRide(withRide.ride) && nothingDue(withRide.ride?.due_amount)) {
              // **رحلةٌ لا شيءَ عليه فيها لا تُنتظر لها شاشةُ دفع** (وُجد في تجربة الهاتفين ٢٨/١٢)
              notify(toast.title, tr("لا شيء عليك في هذه الرحلة"));
            } else {
              notify(toast.title, toast.body);
            }
          }
          // **والغائبُ يسمع إشعارَه من النظام بصوت قناته** (§٦١-ل/٣) — فلا تُعزف
          // نغمةُ الويب فوقه؛ **ومن لا رمزَ له تبقى له كما كانت** (`heardFromSystem`)
          const cue = EVENT_SOUND[event.type];
          if (cue && !heardFromSystem()) play(cue);
        }
      }
    },
    [adopt, notify, presentNotice],
  );

  useEffect(() => {
    if (!user) {
      socket.current?.close();
      socket.current = null;
      setRide(null);
      setDrivers([]);
      setDriverPing(null);
      setConnected(false);
      return;
    }

    const instance = new RiderSocket({
      onEvent,
      onOpen: () => {
        setConnected(true);
        // ما فات أثناء الانقطاع لا يُبثّ ثانيةً (SPEC القسم 10)
        void refresh();
      },
      onClose: () => {
        setConnected(false);
        // **وبانقطاعه تعود اللقطةُ باباً**: القسم 10 يجعل REST مصدرَ أوّل رسمة
        // **وما بعد الانقطاع** — فبلا هذا التصفير تبقى الخريطة على آخر إطارٍ
        // وصل، أي على سياراتٍ قد لا تكون هناك
        framesSeen.current = 0;
      },
    });
    instance.open();
    socket.current = instance;

    return () => {
      instance.close();
      socket.current = null;
    };
  }, [user, onEvent, refresh]);

  // إشعارٌ يصل والتطبيق مفتوح لا يعرضه المتصفح (SPEC القسم 10) — فيُعرض هنا.
  // **وعلى الجهاز من الملحق الأصليّ** (٢٠٢٦-٠٩-٢٩): النظامُ لا يرسم إشعاراً
  // والتطبيقُ في المقدّمة، و`firebase/messaging` لا يعمل داخل WebView.
  useEffect(() => {
    if (!user) return;

    let unsubscribe: (() => void) | null = null;
    // **والبلاغُ بصوته من البابِ الواحد** (`presentNotice`، §٦١-ل/٣)

    if (Capacitor.isNativePlatform()) {
      listenToPush(presentNotice)
        .then((off) => (unsubscribe = off))
        .catch(() => undefined);
      return () => unsubscribe?.();
    }

    const fcm = firebaseConfigOf(config?.providers.fcm);
    if (!fcm) return;
    onForegroundMessage(fcm, presentNotice)
      .then((off) => (unsubscribe = off))
      .catch(() => undefined);

    return () => unsubscribe?.();
  }, [user, config, presentNotice]);

  /** يحرك المنظور، **ويملأ أوّلَ رسمةٍ من REST بدل انتظار المقبس**.
   *
   * قِيس (2026-08-14، البند ٧): كبتنٌ يبثّ فعلاً من وسط عمّان، وأوّلُ سيارةٍ
   * تظهر على خريطة الراكب بعد **٣٦٣٤ms** — كلُّها انتظارُ إقلاعٍ ثم اتصالِ
   * مقبسٍ ثم ذهابِ المنظور وعودةِ أوّل إطار. وذلك على المحليّ؛ وعبر النفق على
   * الهاتف أطولُ بكثير، **وبلا نهايةٍ إن لم يفتح المقبسُ أصلاً** — وهي الحالُ
   * التي رآها المالك: «السائقون لا يظهرون».
   *
   * **والمنفذُ موجودٌ منذ المرحلة 4 ولا يستدعيه أحد**: `GET /drivers/nearby`
   * مكتوبٌ في وثيقته أنه «لأول رسمة وبعد انقطاع المقبس (SPEC القسم 10)»،
   * ومعلنٌ في `api/endpoints.ts`، وليس له نداءٌ واحد في التطبيق. قاعدةٌ بلا باب.
   *
   * **ولا تدهس اللقطةُ إطاراً أحدثَ منها**: الردُّ قد يصل بعد أوّل إطارِ مقبس،
   * فيُختم رقمُ الإطارات قبل النداء ولا يُطبَّق الردُّ إن تغيّر بعده. وأمّا
   * اختلافُ `ref` بين اللقطة والإطار فمقصودٌ في الخلفية (مِلحٌ جديدٌ لكل طلب،
   * فلا يُربط كبتنٌ بين لقطتين) — وثمنُه أن تُعاد العلّامةُ بناءً مرةً واحدة.
   */
  const setViewport = useCallback((center: Coordinates) => {
    socket.current?.setViewport(center);
    if (framesSeen.current > 0 || snapshotting.current) return;

    const at = framesSeen.current;
    snapshotting.current = true;
    nearbyDrivers(center.lat, center.lng)
      .then((snapshot) => {
        if (framesSeen.current === at) setDrivers(snapshot);
      })
      // لقطةٌ فاشلة لا تُعلن شيئاً: المقبسُ هو المصدرُ الدائم وهذه تسبقه
      .catch(() => undefined)
      .finally(() => {
        snapshotting.current = false;
      });
  }, []);

  const closeOutcome = useCallback((rideId: string) => {
    rememberClosedOutcome(rideId);
    setRide((current) =>
      current && current.id === rideId && TERMINAL_STATUSES.has(current.status) ? null : current,
    );
  }, []);

  // **iOS: الرحلةُ على شاشة القفل وفي Dynamic Island** — صامتٌ على أندرويد والويب (`lib/native-ios.ts`)
  useRideActivity(ride, "rider");

  const value = useMemo<RideState>(
    () => ({
      ride,
      drivers,
      driverPing,
      connected,
      toasts,
      dismissToast,
      notify,
      setViewport,
      refresh,
      setRide,
      closeOutcome,
    }),
    [ride, drivers, driverPing, connected, toasts, dismissToast, notify, setViewport, refresh, closeOutcome],
  );

  return <RideContext.Provider value={value}>{children}</RideContext.Provider>;
}

export function useRide() {
  return useContext(RideContext);
}

export function isActive(ride: Ride | null): boolean {
  return ride !== null && ACTIVE_RIDE_STATUSES.includes(ride.status);
}
