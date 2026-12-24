// **بياناتُ رئيسيّة الكابتن وأفعالُها** — خطّافٌ رقيقٌ فوق المنقول: الرحلةُ الحيّة والمقبسُ من `useRide()`، وملفُّه من `useDriver()`،
// وكلُّ رقمٍ من خادم التجربة عبر الأبواب المنقولة. **لا رقمَ ولا اسمَ مكتوبٌ هنا.**
//
// ما تسأله الرئيسيّةُ الحاليّة تسأله هذه (`screens/Home.tsx → useHomeScreen`): الاشتراك، الواجهة (`/storefront`: إعلاناتُ المشرف
// وبلاطاتُه)، التقدّم، أرباحُ اليوم (تُعاد حين تبدأ رحلةٌ أو تنتهي)، عددُ غير المقروء، وطريقُ العرض وطريقُ الاقتراب.
// **وكلُّ نداءٍ يسقط وحدَه**: بلاطةٌ بلا سطرٍ أهونُ من شاشة خطأ — كما في الأصل.
//
// **إذنُ الموقع يُطلب عند «ابدأ الاستقبال» لا قبله** (سلوكُ `lib/location-gate` الحاليّ): المرفوضُ يرى سببَه وزرَّه، ولا يُفتح مقبسٌ
// بلا موضع — فكابتنٌ «متّصل» لا يراه التوزيعُ ينتظر طلباتٍ لن تصله.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Geolocation } from '@capacitor/geolocation';

import { ApiError } from '@/api/client';
import {
  type ApproachRoute,
  acceptRide,
  declineRide,
  getApproach,
  getEarnings,
  getMyProgress,
  getMySubscription,
  getOfferRoute,
  getStorefront,
  getUnreadCount,
} from '@/api/endpoints';
import type { Earnings, MyProgress, MySubscription, Storefront } from '@/api/types';
import { tr } from '@/lib/i18n';
import { useRide } from '@/lib/ride';

export interface Approach {
  /** [خطُّ الطول، خطُّ العرض] — كما يرسلها الخادم */
  points: [number, number][];
  minutes: number;
  km: number;
}

function approachOf(route: ApproachRoute): Approach | null {
  const points = (route.points ?? []).filter((point) => point.length >= 2).map((point) => [point[0], point[1]] as [number, number]);
  if (points.length < 2) return null;
  return { points, minutes: Math.max(1, Math.ceil(route.duration_min)), km: route.distance_km };
}

export function useCaptainHome() {
  const ride = useRide();
  const [subscription, setSubscription] = useState<MySubscription | null>(null);
  const [earnings, setEarnings] = useState<Earnings | null>(null);
  const [storefront, setStorefront] = useState<Storefront | null>(null);
  const [progress, setProgress] = useState<MyProgress | null>(null);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  /** رُفض إذنُ الموقع عند «ابدأ الاستقبال» — تُعرض بطاقتُه */
  const [locationDenied, setLocationDenied] = useState(false);

  const load = useCallback(async () => {
    // الاشتراكُ يحكم زرَّ البدء — هو ما يُنتظر؛ والباقي يصل حين يصل
    const [sub] = await Promise.allSettled([
      getMySubscription(),
      getStorefront().then(setStorefront),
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

  // **أرباحُ اليوم تُعاد حين تبدأ رحلةٌ أو تنتهي** — كما في الأصل: الرقمُ في الرأس يتبع ما قُبض للتوّ
  const rideId = ride.ride?.id ?? null;
  useEffect(() => {
    getEarnings('today')
      .then(setEarnings)
      .catch(() => undefined);
    getUnreadCount()
      .then((count) => setUnread(Math.max(0, count.unread)))
      .catch(() => undefined);
  }, [rideId]);

  // ——— طريقُ العرض: «الراكب على بُعد N دقائق» والخطُّ على الخريطة — يُطلب بعد وصول البطاقة فلا تنتظره
  const offerId = ride.offer?.ride.id ?? null;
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

  const run = useCallback(async (action: () => Promise<unknown>) => {
    setBusy(true);
    setActionError(null);
    try {
      await action();
    } catch (caught) {
      setActionError(caught instanceof ApiError ? caught.message : tr('تعذّر تنفيذ الإجراء'));
    } finally {
      setBusy(false);
    }
  }, []);

  const covered = subscription?.is_active === true;
  const { goOnline, goOffline, clearError, setRide, dismissOffer } = ride;
  const offer = ride.offer;

  /** «ابدأ الاستقبال» — الإذنُ أوّلاً، ثمّ المقبس. يعيد `false` حين لم يبدأ (بلا اشتراكٍ أو بلا إذن) */
  const start = useCallback(async (): Promise<boolean> => {
    clearError();
    setActionError(null);
    if (!covered) return false;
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

  const accept = useCallback(
    () =>
      run(async () => {
        if (!offer) return;
        setRide(await acceptRide(offer.ride.id));
        dismissOffer();
      }),
    [dismissOffer, offer, run, setRide],
  );

  const decline = useCallback(
    () =>
      run(async () => {
        if (!offer) return;
        await declineRide(offer.ride.id);
        dismissOffer();
      }),
    [dismissOffer, offer, run],
  );

  return useMemo(
    () => ({
      ...ride,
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
      locationDenied,
      dismissLocation: () => setLocationDenied(false),
      offerRoute,
      approach,
      reload: load,
      start,
      stop,
      accept,
      decline,
    }),
    [ride, subscription, covered, earnings, storefront, progress, unread, loading, offline, busy, actionError, locationDenied, offerRoute, approach, load, start, stop, accept, decline],
  );
}

export type CaptainHomeData = ReturnType<typeof useCaptainHome>;
