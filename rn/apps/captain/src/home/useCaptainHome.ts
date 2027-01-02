// **بياناتُ رئيسيّة الكابتن وأفعالُها** — خطّافٌ رقيقٌ فوق المنقول: الرحلةُ الحيّة والمقبسُ من `useRide()`، وملفُّه من `useDriver()`،
// وكلُّ رقمٍ من خادم التجربة عبر الأبواب المنقولة. **لا رقمَ ولا اسمَ مكتوبٌ هنا.**
//
// ما تسأله الرئيسيّةُ الحاليّة تسأله هذه (`screens/Home.tsx → useHomeScreen`): الاشتراك، الواجهة (`/storefront`: إعلاناتُ المشرف
// وبلاطاتُه)، التقدّم، أرباحُ اليوم (تُعاد حين تبدأ رحلةٌ أو تنتهي)، عددُ غير المقروء، وطريقُ العرض وطريقُ الاقتراب.
// **وكلُّ نداءٍ يسقط وحدَه**: بلاطةٌ بلا سطرٍ أهونُ من شاشة خطأ — كما في الأصل.
//
// **إذنُ الموقع يُطلب عند «ابدأ الاستقبال» لا قبله** (سلوكُ `lib/location-gate` الحاليّ): المرفوضُ يرى سببَه وزرَّه، ولا يُفتح مقبسٌ
// بلا موضع — فكابتنٌ «متّصل» لا يراه التوزيعُ ينتظر طلباتٍ لن تصله.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { Geolocation } from '@capacitor/geolocation';

import { ApiError } from '@/api/client';
import {
  type ApproachRoute,
  acceptRide,
  arriveAtStop,
  arriveRide,
  beginPause,
  cancelRide,
  completeRide,
  counterFare,
  declineRide,
  getApproach,
  getEarnings,
  getMyProgress,
  getMySubscription,
  getOfferRoute,
  getRouteLine,
  getStorefront,
  getUnreadCount,
  refuseParcel,
  rerouteRide,
  resumeFromStop,
  resumePause,
  startRide,
} from '@/api/endpoints';
import { readBoot, sameOr, writeBoot } from '@/lib/boot-cache';
import type { Earnings, MyProgress, MySubscription, Ride, Storefront } from '@/api/types';
import { useFeature } from '@/lib/config';
import { OFF_ROUTE_METERS, OFF_ROUTE_STREAK, offRouteMeters } from '@/lib/eta';
import { tr } from '@/lib/i18n';
import type { RouteStep } from '@/lib/next-instruction';
import { useRide } from '@/lib/ride';
import { untilSent } from '@/lib/until-sent';

import { beforeStart, useAwake } from '../iphone';
import { type OfferWhy, answerOffer, askWhy, noteSaid, useRingProof } from '../offers/log';
import { useAppState } from '../state';

export interface Approach {
  /** [خطُّ الطول، خطُّ العرض] — كما يرسلها الخادم */
  points: [number, number][];
  minutes: number;
  km: number;
  steps: RouteStep[];
  /** مكافأةُ الوصول من TAXO بعملة الطلب — و`null` حين لا مكافأة */
  bonus: string | null;
}

/** ما فوقه يُلوَّن وتُقال موافقةُ الراكب — والحكمُ في الخادم بحدَّي اللوحة */
export const FAR_KM = 10;
export const FAR_MINUTES = 20;

/** جوابُ الخادم حين يُسأل الراكبُ أوّلاً (`far_captain.AwaitingRider`) */
const AWAITING = 'awaiting_rider';

const NO_STEPS: RouteStep[] = [];

/** رمزُ الخادم لعرضٍ انتهت مهلتُه (`RideOfferExpired`) */
const EXPIRED = 'ride_offer_expired';

function approachOf(route: ApproachRoute): Approach | null {
  const points = (route.points ?? []).filter((point) => point.length >= 2).map((point) => [point[0], point[1]] as [number, number]);
  if (points.length < 2) return null;
  return { points, minutes: Math.max(1, Math.ceil(route.duration_min)), km: route.distance_km, steps: route.steps ?? [], bonus: route.arrival_bonus ?? null };
}

/** `onFinished`: رحلةٌ أُنهيت للتوّ — الغلافُ يعرض شاشةَ تحصيلها فوق كلِّ شيء (كما في الأصل: من أنهى رحلةً يُحصّل ثم يُقيّم قبل أن
 *  يرى الخريطة) */
export function useCaptainHome(onFinished: (ride: Ride) => void, active = true) {
  const ride = useRide();
  const [subscription, setSubscription] = useState<MySubscription | null>(null);
  const [earnings, setEarnings] = useState<Earnings | null>(null);
  // آخرُ واجهةٍ عرفها الهاتف — والواصلةُ تحلّ محلَّها
  const [storefront, setStorefront] = useState<Storefront | null>(() => readBoot<Storefront>('storefront'));
  const [progress, setProgress] = useState<MyProgress | null>(null);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  /** رمزُ خطأ الفعل الأخير — خطأُ رمز الرحلة يُقال تحت خاناته */
  const [actionCode, setActionCode] = useState<string | null>(null);
  /** رُفض إذنُ الموقع عند «ابدأ الاستقبال» — تُعرض بطاقتُه */
  const [locationDenied, setLocationDenied] = useState(false);

  const load = useCallback(async () => {
    // الاشتراكُ يحكم زرَّ البدء — هو ما يُنتظر؛ والباقي يصل حين يصل
    const [sub] = await Promise.allSettled([
      getMySubscription(),
      getStorefront().then((value) => {
        setStorefront((before) => sameOr(before, value));
        writeBoot('storefront', value);
      }),
      getMyProgress().then(setProgress),
      getEarnings('today').then(setEarnings),
      getUnreadCount().then((count) => setUnread(Math.max(0, count.unread))),
    ]);
    if (sub.status === 'fulfilled') {
      setSubscription(sub.value);
      setOffline(false);
    } else {
      // رفضٌ من الخادم جوابٌ لا انقطاع؛ وما عداه شبكة
      setOffline(!(sub.reason instanceof ApiError));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // **أرباحُ اليوم وعدّادُ الجرس يُعادان حين تعود الرئيسيّةُ إلى الواجهة وحين تبدأ رحلةٌ أو تنتهي**. و`active` يُغلق ما دامت شاشةُ التحصيل
  // مفتوحة: القراءةُ لحظةَ الإنهاء تسبق «تم الاستلام»، فيبقى «صافي اليوم» بلا ما قُبض للتوّ (ظهر على S21 في 2208، والأصلُ يعيدها بعده)
  // **وحين يعود التطبيقُ من الخلفيّة**: ما قُبض أو وصل وهو خارجَه لا يعلمه إلا الخادم
  const [backs, setBacks] = useState(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') setBacks((count) => count + 1);
    });
    return () => sub.remove();
  }, []);
  const rideId = ride.ride?.id ?? null;
  useEffect(() => {
    if (!active) return;
    getEarnings('today')
      .then(setEarnings)
      .catch(() => undefined);
    getUnreadCount()
      .then((count) => setUnread(Math.max(0, count.unread)))
      .catch(() => undefined);
  }, [active, rideId, backs]);

  // **وما يدفعه الراكبُ من محفظته يصل بعد دقائق والكابتنُ على الرئيسيّة** (S21 ٢٩/١٢: دُفع الدينارُ وبقي «صافي اليوم» كما كان) —
  // فبعد كلِّ رحلةٍ تُعاد القراءةُ على فتراتٍ تطول خمسَ دقائق، ثمّ تقف: لا سؤالَ دائماً يأكل البطّارية
  const hadRide = useRef(false);
  useEffect(() => {
    if (rideId !== null) {
      hadRide.current = true;
      return undefined;
    }
    if (!active || !hadRide.current) return undefined;
    const timers = [10, 25, 50, 100, 180, 300].map((seconds) =>
      setTimeout(() => {
        if (AppState.currentState === 'active')
          getEarnings('today')
            .then(setEarnings)
            .catch(() => undefined);
      }, seconds * 1000),
    );
    return () => timers.forEach(clearTimeout);
  }, [active, rideId]);

  // ——— طريقُ العرض: «الراكب على بُعد N دقائق» والخطُّ على الخريطة — يُطلب بعد وصول البطاقة فلا تنتظره
  const offerId = ride.offer?.ride.id ?? null;
  useRingProof(offerId);
  useAwake(ride.online || ride.reconnecting);
  const [offerRoute, setOfferRoute] = useState<Approach | null>(null);
  useEffect(() => {
    setOfferRoute(null);
    if (!offerId) return undefined;
    let cancelled = false;
    getOfferRoute(offerId)
      .then((route) => {
        if (!cancelled) setOfferRoute(approachOf(route));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [offerId]);

  // ——— طريقُ الاقتراب بعد القبول — مخزَّنٌ في الخادم من لحظة القبول
  const approachingId = ride.ride?.status === 'accepted' ? ride.ride.id : null;
  const [approach, setApproach] = useState<Approach | null>(null);
  useEffect(() => {
    setApproach(null);
    if (!approachingId) return undefined;
    let cancelled = false;
    getApproach(approachingId)
      .then((route) => {
        if (!cancelled) setApproach(approachOf(route));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [approachingId]);

  // ——— خطُّ الرحلة بعد الوصول إلى الراكب — ما رسمه الخادمُ من الانطلاق إلى الوجهة. فارغٌ جوابٌ صحيح: يُرسم الدبّوسُ وحدَه
  const status = ride.ride?.status;
  const tripId = ride.ride && (status === 'arrived' || status === 'in_progress' || status === 'at_stop') ? ride.ride.id : null;
  // **والوجهةُ جزءٌ من المفتاح**: غيّرها الراكبُ أثناء الرحلة ⇐ يُجلب الخطُّ والخطواتُ الجديدة، فلا يُقاد إلى الوجهة القديمة
  const tripGoal = tripId !== null && ride.ride ? `${ride.ride.dropoff.lat},${ride.ride.dropoff.lng}` : null;
  const [tripLine, setTripLine] = useState<[number, number][] | null>(null);
  // خطواتُ الطريق وعتبةُ الانحراف من الخادم — فارغةٌ حيث المفتاحُ مطفأ
  const [tripSteps, setTripSteps] = useState<RouteStep[]>(NO_STEPS);
  const [thresholdM, setThresholdM] = useState(OFF_ROUTE_METERS);
  useEffect(() => {
    setTripLine(null);
    setTripSteps(NO_STEPS);
    if (!tripId) return undefined;
    let cancelled = false;
    getRouteLine(tripId)
      .then((line) => {
        if (cancelled) return;
        const points = line.points.filter((point) => point.length >= 2).map((point) => [point[0], point[1]] as [number, number]);
        setTripLine(points.length >= 2 ? points : null);
        setTripSteps(line.steps ?? NO_STEPS);
        if (line.deviation_threshold_m > 0) setThresholdM(line.deviation_threshold_m);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [tripGoal, tripId]);

  // **إعادةُ رسم الطريق** — خرج عن الخطّ أبعدَ من الحدّ ثلاثَ قراءاتٍ متتالية ⇐ يُطلب من الخادم خطٌّ من موضعه، بسقفٍ يحرسه
  // (`reroutes_left` يُسكت الطلبَ راحةً لا حراسة). وفشلُه صامت: الخطُّ القديم باقٍ، وكابتنٌ يقود لا يُقاطَع برسالة خطأ
  const drift = useRef(0);
  const [reroutesLeft, setReroutesLeft] = useState<number | null>(null);
  useEffect(() => {
    drift.current = 0;
    setReroutesLeft(null);
  }, [tripId]);
  const drivingAt = ride.position;
  useEffect(() => {
    if (!tripId || !drivingAt || !tripLine || reroutesLeft === 0) return;
    const away = offRouteMeters(tripLine, drivingAt);
    if (away === null || away < OFF_ROUTE_METERS) {
      drift.current = 0;
      return;
    }
    drift.current += 1;
    if (drift.current < OFF_ROUTE_STREAK) return;
    drift.current = 0;
    rerouteRide(tripId)
      .then((line) => {
        const points = line.points.filter((point) => point.length >= 2).map((point) => [point[0], point[1]] as [number, number]);
        if (points.length >= 2) setTripLine(points);
        setReroutesLeft(line.reroutes_left ?? null);
      })
      .catch(() => undefined);
  }, [drivingAt, reroutesLeft, tripId, tripLine]);

  const run = useCallback(async (action: () => Promise<unknown>) => {
    setBusy(true);
    setActionError(null);
    setActionCode(null);
    try {
      await action();
    } catch (caught) {
      setActionError(caught instanceof ApiError ? caught.message : tr('تعذّر تنفيذ الإجراء'));
      setActionCode(caught instanceof ApiError ? caught.code : null);
    } finally {
      setBusy(false);
    }
  }, []);

  // **«انتهت مهلةُ هذا الطلب» خبرٌ لا حال** — يُقرأ ويزول، فلا يبقى على الرئيسيّة وهو يستقبل غيرَه
  useEffect(() => {
    if (actionCode !== EXPIRED && actionCode !== 'captain_too_far') return undefined;
    const timer = setTimeout(() => {
      setActionError(null);
      setActionCode(null);
    }, 6_000);
    return () => clearTimeout(timer);
  }, [actionCode]);

  const covered = subscription?.is_active === true;
  const weakRetry = useFeature(useAppState().user?.country_code, 'weak_network_retry');
  const { goOnline, goOffline, clearError, setRide, dismissOffer, holdOffer, flushTrip } = ride;
  const offer = ride.offer;
  const current = ride.ride;

  // **شاشةُ التحصيل بأوّل خبرٍ يصل، مرّةً واحدة** (قِيس على S21 ٢٨/١٢، 2257): الخادمُ يبثّ «اكتملت» بعد الحفظ مباشرةً ثمّ يرسل الإشعارات ثمّ
  // يردّ على الزرّ — فكانت الرئيسيّةُ تظهر ثانيتين بين «نعم، أنهِ» والتحصيل. ولا تُفتح إلا لرحلةٍ أنهاها هذا الزرّ
  const finishing = useRef<string | null>(null);
  const finish = useCallback(
    (finished: Ride) => {
      if (finishing.current !== finished.id) return;
      finishing.current = null;
      setRide(null);
      onFinished(finished);
    },
    [onFinished, setRide],
  );
  useEffect(() => {
    if (current?.status === 'completed') finish(current);
  }, [current, finish]);

  // ——— أفعالُ الرحلة الجارية — نداءاتُ `screens/Home.tsx → advance` الحاليّة بترتيبها. **الزرُّ يسأل ولا يقرّر**: الحالةُ الجديدة من
  // ردّ الخادم.
  /** «وصلتُ إلى الراكب» ⇐ «بدء الرحلة» (ومعه رمزُ الرحلة حين يُطلب) ⇐ «إنهاء الرحلة» */
  // **والإنترنتُ الضعيف** (`lib/until-sent`): «وصلت» و«ابدأ» و«أنهِ» تُعاد حين تعود الشبكة، ويُقال له إنها بانتظارها
  const advance = useCallback(
    (code?: string) =>
      run(async () => {
        if (!current) return;
        const send = (call: () => Promise<Ride>, reached: (now: Ride) => boolean) =>
          untilSent(call, {
            enabled: weakRetry,
            rideId: current.id,
            reached,
            onWaiting: (waiting) => setActionError(waiting ? tr('بانتظار الشبكة — سيُرسل حين تعود') : null),
          });
        if (current.status === 'accepted') setRide(await send(() => arriveRide(current.id), (now) => ['arrived', 'in_progress', 'at_stop'].includes(now.status)));
        else if (current.status === 'arrived') setRide(await send(() => startRide(current.id, code), (now) => now.status === 'in_progress' || now.status === 'at_stop'));
        else if (current.status === 'in_progress' || current.status === 'at_stop') {
          // آخرُ نقاط الرحلة تُرسل أوّلاً: الأجرةُ تُقاس بما وصل الخادمَ لحظةَ الإنهاء
          await flushTrip();
          finishing.current = current.id;
          try {
            finish(await send(() => completeRide(current.id), (now) => now.status === 'completed'));
          } catch (caught) {
            // بلغنا «اكتملت» على المقبس وسقط الردُّ وحدَه ⇐ فُتح التحصيل، ولا خطأَ يُقال
            if (finishing.current === null) return;
            finishing.current = null;
            throw caught;
          }
        }
      }),
    [current, finish, flushTrip, run, setRide, weakRetry],
  );

  const cancel = useCallback(
    (reason: { label: string; code?: 'gender_mismatch'; why?: OfferWhy }) =>
      run(async () => {
        if (!current) return;
        // **قال السببَ وهو يلغي** — فلا يُسأل عنه ثانيةً (SPEC §١٩٣). ويُرسل معه لا بعده: جوابُ الإلغاء ينتظر إشعارَ الراكب، ومن أغلق قبله ضاع سببُه
        noteSaid(current.id);
        void answerOffer(current.id, reason.why ? { reason: reason.why } : {});
        setRide(await cancelRide(current.id, reason.label, reason.code));
      }),
    [current, run, setRide],
  );

  /** «ارفض الطرد» — إلغاءٌ بلا مالٍ على أحد، والسببُ يكتبه الخادم */
  const refuse = useCallback(
    () =>
      run(async () => {
        if (current) setRide(await refuseParcel(current.id));
      }),
    [current, run, setRide],
  );

  /** «نقطة توقف» ثمّ «استئناف» — بيد الكابتن وحدَه */
  const pause = useCallback(
    () =>
      run(async () => {
        if (!current) return;
        setRide(current.open_pause ? await resumePause(current.id) : await beginPause(current.id));
      }),
    [current, run, setRide],
  );

  const arriveStop = useCallback(
    (stopId: string) =>
      run(async () => {
        if (current) setRide(await arriveAtStop(current.id, stopId));
      }),
    [current, run, setRide],
  );

  const resumeStop = useCallback(
    (stopId: string) =>
      run(async () => {
        if (current) setRide(await resumeFromStop(current.id, stopId));
      }),
    [current, run, setRide],
  );

  /** «ابدأ الاستقبال» — الإذنُ أوّلاً، ثمّ المقبس. يعيد `false` حين لم يبدأ (بلا اشتراكٍ أو بلا إذن) */
  const start = useCallback(async (): Promise<boolean> => {
    clearError();
    setActionError(null);
    if (!covered) return false;
    if (!(await beforeStart())) return false;
    let status = await Geolocation.checkPermissions();
    if (status.location !== 'granted' && status.coarseLocation !== 'granted') status = await Geolocation.requestPermissions();
    if (status.location !== 'granted' && status.coarseLocation !== 'granted') {
      setLocationDenied(true);
      return false;
    }
    setLocationDenied(false);
    goOnline();
    return true;
  }, [clearError, covered, goOnline]);

  const stop = useCallback(() => {
    clearError();
    goOffline();
  }, [clearError, goOffline]);

  /** **ينتظر موافقةَ الراكب** (أمرُ المالك ٣١/١٢، البند ٤) — قَبِل وهو بعيد: البطاقةُ تبقى بمهلة جواب الراكب بلا زرّ قبول */
  const [awaiting, setAwaiting] = useState<string | null>(null);
  const [preferredNearer, setPreferredNearer] = useState(false);
  const accept = useCallback(
    () =>
      run(async () => {
        if (!offer) return;
        try {
          setRide(await acceptRide(offer.ride.id));
        } catch (caught) {
          if (!(caught instanceof ApiError && caught.code === AWAITING)) throw caught;
          setAwaiting(offer.ride.id);
          holdOffer(offer.ride.current_fare, Number(caught.extra.expires_in_seconds) || 45);
          return;
        }
        dismissOffer();
      }),
    [dismissOffer, holdOffer, offer, run, setRide],
  );
  // **قَبِل من النافذة العائمة** (الحزمةُ الأصليّة تخاطب الخادمَ وحدَها) — فالبطاقةُ تسأل عن انتظارها ما دام الراكبُ بعيداً، وإلا بقي زرُّ «اقبل»
  const farAway = offerRoute !== null && (offerRoute.km > FAR_KM || offerRoute.minutes > FAR_MINUTES);
  const askable = farAway && offerId !== null && awaiting !== offerId;
  const fare = offer?.ride.current_fare ?? '0';
  useEffect(() => {
    if (!askable || offerId === null) return undefined;
    let live = true;
    const timer = setInterval(() => {
      getOfferRoute(offerId)
        .then((route) => {
          const left = (route as { awaiting_seconds?: number | null }).awaiting_seconds ?? 0;
          if (!live || left <= 0) return;
          setAwaiting(offerId);
          holdOffer(fare, left);
        })
        .catch(() => undefined);
    }, 2_000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [askable, fare, holdOffer, offerId]);
  // **طُويت بطاقتُه وهو ينتظر ولا رحلةَ له** ⇐ اختار الراكبُ أقرب — يُقال ثوانيَ ولا يُترك يخمّن
  const takenId = ride.ride?.id ?? null;
  useEffect(() => {
    if (awaiting === null || offerId === awaiting) return undefined;
    setAwaiting(null);
    if (takenId === awaiting) return undefined;
    setPreferredNearer(true);
    return undefined;
  }, [awaiting, offerId, takenId]);
  useEffect(() => {
    if (!preferredNearer) return undefined;
    const timer = setTimeout(() => setPreferredNearer(false), 7_000);
    return () => clearTimeout(timer);
  }, [preferredNearer]);

  const decline = useCallback(
    () =>
      run(async () => {
        if (!offer) return;
        try {
          await declineRide(offer.ride.id);
        } catch (caught) {
          // **رفضٌ فاتت مهلتُه رفضٌ**: ما أراده وقع — ولا يُقال له خطأ (بقي أحمرَ على رئيسيّته دقائق، S21 ٢٧/١٢)
          if (!(caught instanceof ApiError && caught.code === EXPIRED)) throw caught;
        }
        dismissOffer();
        askWhy({ kind: 'reason', rideId: offer.ride.id, cancelled: false });
      }),
    [dismissOffer, offer, run],
  );

  /** **«سعر آخر»** — يُرسل كما كُتب، والبطاقةُ تبقى بمهلة جواب الراكب؛ ورفضُه يصل بنصّ الخلفية (`error`) */
  const counter = useCallback(
    (amount: string) =>
      run(async () => {
        if (!offer) return;
        const sent = await counterFare(offer.ride.id, amount);
        holdOffer(sent.amount, sent.expires_in_seconds);
      }),
    [holdOffer, offer, run],
  );

  return useMemo(
    () => ({
      ...ride,
      counter,
      awaiting: awaiting !== null && awaiting === offerId,
      preferredNearer,
      subscription,
      covered,
      earnings,
      storefront,
      progress,
      unread,
      loading,
      offline,
      busy,
      error: ride.error ?? actionError,
      errorCode: actionCode,
      advance,
      refuse,
      cancel,
      pause,
      arriveStop,
      resumeStop,
      locationDenied,
      dismissLocation: () => setLocationDenied(false),
      offerRoute,
      approach,
      tripLine,
      steps: approach?.steps ?? tripSteps,
      thresholdM,
      reload: load,
      start,
      stop,
      accept,
      decline,
    }),
    [awaiting, offerId, preferredNearer, ride, subscription, covered, earnings, storefront, progress, unread, loading, offline, busy, actionError, actionCode, advance, refuse, cancel, pause, arriveStop, resumeStop, locationDenied, offerRoute, approach, tripLine, tripSteps, thresholdM, load, start, stop, accept, decline, counter],
  );
}

export type CaptainHomeData = ReturnType<typeof useCaptainHome>;
