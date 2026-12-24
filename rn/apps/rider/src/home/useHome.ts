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
import { getAirports, getStorefront, getWallet, listMyRides, listPlaces, nearbyDrivers, unreadCount } from '@/api/endpoints';
import type { Airport, Coordinates, CountryCode, NearbyDriver, Ride, SavedPlace, Storefront, Wallet } from '@/api/types';
import { type NearestState, useNearestEta } from '@/lib/arrival';

/** مركزٌ افتراضيّ حين لا إذنَ موقعٍ ولا رحلةَ جارية — قيمُ `lib/geocode.ts` الحاليّ حرفاً */
const DEFAULT_CENTER: Record<string, Coordinates> = {
  JO: { lat: 31.9539, lng: 35.9106 }, // عمّان
  LY: { lat: 32.8872, lng: 13.1913 }, // طرابلس
  DZ: { lat: 36.7538, lng: 3.0588 }, // الجزائر العاصمة
};

const NEARBY_EVERY_MS = 15_000;
const FIX_WAIT_MS = 9_000;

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
  eta: NearestState;
  storefront: Storefront | null;
  places: SavedPlace[];
  airports: Airport[];
  /** آخرُ رحلاته المنتهية — للوجهة الأخيرة */
  recent: Ride[];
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

/** موضعٌ واحد: آخرُ ما يعرفه الهاتف، وإلا أوّلُ تحديثٍ يصل قبل انقضاء المهلة */
function firstFix(): Promise<Coordinates | null> {
  return new Promise((resolve) => {
    let done = false;
    const finish = (point: Coordinates | null) => {
      if (done) return;
      done = true;
      LocationManager.removeListener(onUpdate);
      clearTimeout(timer);
      resolve(point);
    };
    const onUpdate = (position: { coords: { latitude: number; longitude: number } }) =>
      finish({ lat: position.coords.latitude, lng: position.coords.longitude });
    const timer = setTimeout(() => finish(null), FIX_WAIT_MS);
    LocationManager.addListener(onUpdate);
    void LocationManager.getCurrentPosition().then((position) => {
      if (position) finish({ lat: position.coords.latitude, lng: position.coords.longitude });
    });
  });
}

export function useHome(country: CountryCode | undefined, airportOn: boolean, active: boolean): HomeData {
  const [location, setLocation] = useState<LocationStatus>('checking');
  const [here, setHere] = useState<Coordinates | null>(null);
  const [nearby, setNearby] = useState<NearbyDriver[]>([]);
  const [storefront, setStorefront] = useState<Storefront | null>(null);
  const [places, setPlaces] = useState<SavedPlace[]>([]);
  const [airports, setAirports] = useState<Airport[]>([]);
  const [recent, setRecent] = useState<Ride[]>([]);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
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
    const results = await Promise.allSettled([
      getStorefront(),
      listPlaces(),
      listMyRides(3, 0),
      getWallet(),
      unreadCount(),
      airportOn ? getAirports() : Promise.resolve([] as Airport[]),
    ]);
    if (!alive.current) return;
    const [front, saved, rides, money, bell, ports] = results;
    if (front.status === 'fulfilled') setStorefront(front.value);
    if (saved.status === 'fulfilled') setPlaces(saved.value);
    if (rides.status === 'fulfilled') {
      // **الغلافُ لا الرحلة**: `RideListItem` يحمل معها النزاعَ والمدفوع — والمنتهيةُ وحدَها وجهةٌ سابقة
      setRecent(rides.value.map((row) => row.ride).filter((ride) => ride.status === 'completed'));
    }
    if (money.status === 'fulfilled') setWallet(money.value);
    if (bell.status === 'fulfilled') setUnread(bell.value.unread);
    if (ports.status === 'fulfilled') setAirports(ports.value);
    // **انقطاع** = سقطت كلُّها بلا جوابٍ من الخادم (حالةُ 0) — لا «خطأ» لعطبٍ في بابٍ واحد
    const allDown = results.every((r) => r.status === 'rejected' && (!(r.reason instanceof ApiError) || r.reason.status === 0));
    setOffline(allDown);
    setLoading(false);
  }, [airportOn]);

  useEffect(() => {
    void locate();
    void reload();
  }, [locate, reload]);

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
          if (!cancelled) setNearby(list);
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

  // **دقائقُ أقرب كابتن من المنقول كما هو** — يسأل `GET /rides/eta` بخليّته وتوقيته، و`null` حيث المفتاحُ مطفأ
  const eta = useNearestEta(here, active && here !== null);

  return { location, here, center, askLocation, nearby, eta, storefront, places, airports, recent, wallet, unread, loading, offline, reload };
}
