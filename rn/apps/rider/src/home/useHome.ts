// **بياناتُ الرئيسيّة** — كلُّها من خادم التجربة عبر الأبواب المنقولة؛ لا رقمَ ولا اسمَ مكتوبٌ في الشاشة.
//
// ما تسأله الرئيسيّةُ الحاليّة تسأله هذه (`screens/Home.tsx`): الواجهة (`/storefront`: إعلاناتُ المشرف)، الأماكنُ المحفوظة،
// المطاراتُ حيث مفتاحُها مشتعل، آخرُ ثلاث رحلات، المحفظة، عددُ الإشعارات غير المقروءة، السيّاراتُ القريبة، ودقائقُ أقرب كابتن.
// **وكلُّ نداءٍ يسقط وحدَه**: جرسٌ بلا نقطةٍ أهونُ من شاشة خطأ — كما في الأصل. والانقطاعُ الكامل يُقال بشريطٍ وزرِّ إعادة.
//
// **حدٌّ مُعلَن**: السيّاراتُ القريبة هنا لقطةٌ من `GET /drivers/nearby` كلَّ 15 ثانية؛ والأصلُ يأخذها حيّةً من المقبس (`lib/ride.tsx`)
// — يُنقل مع رحلة الراكب.

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState as NativeAppState, PermissionsAndroid, Platform } from 'react-native';
import { LocationManager } from '@maplibre/maplibre-react-native';

import { ApiError } from '@/api/client';
import { getAirports, getStorefront, getWallet, nearbyDrivers, unreadCount } from '@/api/endpoints';
import { readBoot, sameOr, writeBoot } from '@/lib/boot-cache';
import type { Airport, Coordinates, CountryCode, NearbyDriver, Storefront, Wallet } from '@/api/types';
import { type NearestState, useNearestEta } from '@/lib/arrival';

/** مركزٌ افتراضيّ حين لا إذنَ موقعٍ ولا رحلةَ جارية — قيمُ `lib/geocode.ts` الحاليّ حرفاً */
const DEFAULT_CENTER: Record<string, Coordinates> = {
  JO: { lat: 31.9539, lng: 35.9106 }, // عمّان
  LY: { lat: 32.8872, lng: 13.1913 }, // طرابلس
  DZ: { lat: 36.7538, lng: 3.0588 }, // الجزائر العاصمة
};

const NEARBY_EVERY_MS = 15_000;
const FIX_WAIT_MS = 9_000;
/** **آخرُ ما يعرفه الهاتف ليس مكانَه الآن** (شكوى ٣١/١٢: راكبٌ في الهاشميّ وُضع في زهران) — يُقبل فوراً إن كان طازجاً ودقيقاً وحدَه */
const FRESH_MS = 2 * 60_000;
const GOOD_METERS = 120;
/** بلا موضعٍ يُسأل من جديدٍ ما دامت الرئيسيّةُ أمامه — ومع موضعٍ يُحسَّن قليلاً ثمّ يسكن */
const RETRY_MS = 12_000;
const REFINE_MS = 20_000;
/** أقلُّ فرقٍ يستحقّ أن تتحرّك له الخريطة */
const MOVED_METERS = 60;

interface Fix {
  coords: { latitude: number; longitude: number; accuracy?: number | null };
  timestamp?: number;
}

const pointOf = (fix: Fix): Coordinates => ({ lat: fix.coords.latitude, lng: fix.coords.longitude });
const accuracyOf = (fix: Fix) => (typeof fix.coords.accuracy === 'number' && fix.coords.accuracy > 0 ? fix.coords.accuracy : GOOD_METERS);

/** أيُوثق به بلا انتظار؟ — حسابٌ وحدَه */
export function trusted(fix: Fix, now: number): boolean {
  return accuracyOf(fix) <= GOOD_METERS && (fix.timestamp === undefined || now - fix.timestamp <= FRESH_MS);
}

function metersApart(a: Coordinates, b: Coordinates): number {
  const x = ((b.lng - a.lng) * Math.PI) / 180 * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180);
  const y = ((b.lat - a.lat) * Math.PI) / 180;
  return Math.sqrt(x * x + y * y) * 6_371_000;
}

export type LocationStatus =
  /** يُسأل النظام */
  | 'checking'
  /** لم يُمنح الإذن — الزرُّ يطلبه */
  | 'denied'
  /** مُنح ولم يصل موضعٌ (الموقعُ مطفأٌ في الهاتف أو لا إشارة) */
  | 'unavailable'
  | 'ok';

export interface HomeData {
  location: LocationStatus;
  /** موضعُ المستخدم — و`null` ما لم يُعرف */
  here: Coordinates | null;
  /** وسطُ الخريطة: موضعُه، وإلا عاصمةُ دولته */
  center: Coordinates;
  askLocation: () => Promise<void>;
  nearby: NearbyDriver[];
  /** أجاب الخادمُ عن **موضعه هو** — وإلا فلا يُقال «لا كباتن قريبون» */
  nearbyKnown: boolean;
  eta: NearestState;
  storefront: Storefront | null;
  airports: Airport[];
  wallet: Wallet | null;
  unread: number;
  /** أوّلُ جلبٍ لم ينتهِ بعد */
  loading: boolean;
  /** لا شيءَ وصل من الخادم — يُعرض شريطُ الانقطاع */
  offline: boolean;
  reload: () => Promise<void>;
}

async function hasLocationPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const fine = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
  if (fine) return true;
  return PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION);
}

/** موضعٌ واحد: ما يعرفه الهاتف **إن كان طازجاً دقيقاً**، وإلا أوّلُ تحديثٍ يصل، وإن انقضت المهلةُ فأفضلُ ما كان */
function firstFix(): Promise<Coordinates | null> {
  return new Promise((resolve) => {
    let done = false;
    let kept: Coordinates | null = null;
    const finish = (point: Coordinates | null) => {
      if (done) return;
      done = true;
      LocationManager.removeListener(onUpdate);
      clearTimeout(timer);
      resolve(point);
    };
    const onUpdate = (position: Fix) => {
      if (trusted(position, Date.now())) finish(pointOf(position));
      else kept = pointOf(position);
    };
    const timer = setTimeout(() => finish(kept), FIX_WAIT_MS);
    LocationManager.addListener(onUpdate);
    void LocationManager.getCurrentPosition().then((position) => {
      if (position) onUpdate(position as Fix);
    });
  });
}

/** **موقعُ الجهاز مرّةً** لشاشةٍ غير الرئيسيّة («مشوارٌ ثابت») — بلا طلب إذن: من لم يأذن يختار بالبحث، كما في الأصل («يُطلب مرّةً ولا يُلحّ») */
export async function deviceFix(): Promise<Coordinates | null> {
  if (!(await hasLocationPermission())) return null;
  return firstFix();
}

export function useHome(country: CountryCode | undefined, airportOn: boolean, active: boolean): HomeData {
  const [location, setLocation] = useState<LocationStatus>('checking');
  const [here, setHere] = useState<Coordinates | null>(null);
  const [nearby, setNearby] = useState<NearbyDriver[]>([]);
  /** أجاب الخادمُ عمّن حوله؟ — قبلها لا يُقال «لا كباتن» */
  const [nearbyKnown, setNearbyKnown] = useState(false);
  // **آخرُ واجهةٍ عرفها الهاتف تُرسم الآن** والواصلةُ تحلّ محلَّها — كانت الخدماتُ والبطاقاتُ هياكلَ رماديّةً حتى يصل أبطأُ أربعةِ نداءات
  const [storefront, setStorefront] = useState<Storefront | null>(() => readBoot<Storefront>('storefront'));
  const [airports, setAirports] = useState<Airport[]>([]);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(storefront === null);
  const [offline, setOffline] = useState(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const locate = useCallback(async () => {
    const granted = await hasLocationPermission();
    if (!alive.current) return;
    if (!granted) {
      setLocation('denied');
      return;
    }
    const point = await firstFix();
    if (!alive.current) return;
    if (point) {
      setHere(point);
      setLocation('ok');
    } else {
      setLocation('unavailable');
    }
  }, []);

  const askLocation = useCallback(async () => {
    const granted = await LocationManager.requestPermissions();
    if (!alive.current) return;
    if (!granted) {
      setLocation('denied');
      return;
    }
    setLocation('checking');
    await locate();
  }, [locate]);

  const reload = useCallback(async () => {
    // **كلُّ جوابٍ يُرسم حين يصل** — لا ينتظر السريعُ البطيء
    const put = <T,>(asked: Promise<T>, take: (value: T) => void) =>
      asked.then((value) => {
        if (alive.current) take(value);
      });
    const results = await Promise.allSettled([
      put(getStorefront(), (value) => {
        setStorefront((before) => sameOr(before, value));
        writeBoot('storefront', value);
        setLoading(false);
      }),
      put(getWallet(), setWallet),
      put(unreadCount(), (bell) => setUnread(bell.unread)),
      airportOn ? put(getAirports(), setAirports) : Promise.resolve(setAirports([])),
    ]);
    if (!alive.current) return;
    // **انقطاع** = سقطت كلُّها بلا جوابٍ من الخادم (حالةُ 0) — لا «خطأ» لعطبٍ في بابٍ واحد
    const allDown = results.every((r) => r.status === 'rejected' && (!(r.reason instanceof ApiError) || r.reason.status === 0));
    setOffline(allDown);
    setLoading(false);
  }, [airportOn]);

  useEffect(() => {
    void locate();
    void reload();
  }, [locate, reload]);

  // **لم يُعرف مكانُه ⇐ يُسأل من جديدٍ وحدَه** — كان يُسأل مرّةً عند الفتح، فمن شغّل الموقعَ بعدها بقيت خريطتُه على وسط العاصمة
  useEffect(() => {
    if (!active || here !== null) return undefined;
    const timer = setInterval(() => {
      if (NativeAppState.currentState === 'active') void locate();
    }, RETRY_MS);
    const back = NativeAppState.addEventListener('change', (state) => {
      if (state === 'active') void locate();
    });
    return () => {
      clearInterval(timer);
      back.remove();
    };
  }, [active, here, locate]);

  // **وأوّلُ موضعٍ يُحسَّن** — الهاتفُ يبدأ بتقديرٍ من الأبراج ثمّ يدقّ بعد ثوانٍ؛ ثمّ يسكن فلا تُستنزف البطّاريّة
  const refined = useRef(false);
  useEffect(() => {
    if (!active || here === null || refined.current) return undefined;
    refined.current = true;
    let best = Number.POSITIVE_INFINITY;
    const onUpdate = (position: Fix) => {
      const accuracy = accuracyOf(position);
      if (!alive.current || accuracy > best) return;
      best = accuracy;
      const next = pointOf(position);
      setHere((before) => (before !== null && metersApart(before, next) < MOVED_METERS ? before : next));
    };
    LocationManager.addListener(onUpdate);
    const timer = setTimeout(() => LocationManager.removeListener(onUpdate), REFINE_MS);
    return () => {
      clearTimeout(timer);
      LocationManager.removeListener(onUpdate);
    };
    // يُحسَّن مرّةً بعد أوّل موضع — والموضعُ المتغيّرُ لا يعيده
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, here === null]);

  const fallback = DEFAULT_CENTER[country ?? 'JO'] ?? DEFAULT_CENTER.JO;
  const center = here ?? fallback;
  const lat = center.lat;
  const lng = center.lng;

  // السيّاراتُ القريبة: لقطةٌ عند الفتح ثمّ كلَّ 15 ثانية — **والتطبيقُ في الخلفيّة لا يسأل**
  useEffect(() => {
    if (!active) return undefined;
    let cancelled = false;
    const ask = () => {
      if (NativeAppState.currentState !== 'active') return;
      nearbyDrivers(lat, lng)
        .then((list) => {
          if (cancelled) return;
          setNearby(list);
          setNearbyKnown(true);
        })
        // لقطةٌ فاشلةٌ لا تُعلن شيئاً — التاليةُ بعد لحظة
        .catch(() => undefined);
    };
    ask();
    const timer = setInterval(ask, NEARBY_EVERY_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [active, lat, lng]);

  // **عدّادُ الجرس يُعاد حين تعود الرئيسيّةُ إلى الواجهة** — من «الإشعارات» بعد «قراءة الكل» يصير صفراً بلا إعادة فتح
  useEffect(() => {
    if (!active) return;
    unreadCount()
      .then((bell) => setUnread(bell.unread))
      .catch(() => undefined);
  }, [active]);

  // **دقائقُ أقرب كابتن من المنقول كما هو** — يسأل `GET /rides/eta` بخليّته وتوقيته، و`null` حيث المفتاحُ مطفأ
  const eta = useNearestEta(here, active && here !== null);

  return { location, here, center, askLocation, nearby, nearbyKnown: nearbyKnown && here !== null, eta, storefront, airports, wallet, unread, loading, offline, reload };
}
