// **رئيسيّةُ الراكب — النسخةُ ج المعتمدة** (`design/rn-home-direction-2026-12-23/canvas-7/project/Rider-V3.dc.html`).
//
// من الأعلى: الرأسُ البرتقاليّ (العلامة، المدينة، الجرس، صاحبُ الحساب، ثمّ الفئةُ وسيّارتُها ودقائقُ أقرب كابتن)،
// شريطُ «إلى أين؟» الأسود يتدلّى من حافّته، ثمّ الخريطةُ الحيّة ووجهاتُه المعتادة، فرزمةُ الإعلانات، فصفُّ الخدمات و«كلّ الخدمات».
//
// **كلُّ ما يُقرأ هنا من خادم التجربة**: الفئاتُ وأسماؤها ومقاعدُها من `/config`، والدقائقُ من `/rides/eta`، والسيّاراتُ من
// `/drivers/nearby`، والوجهاتُ من أماكنه المحفوظة ومطارات السوق وآخر رحلاته، والإعلاناتُ من `/storefront`، والخدماتُ بمفاتيح
// لوحة الإدارة — **المطفأُ لا يُرسم، ولا «قريباً»** (أمرُ المالك ٢٤/١٢ البند ٦).
//
// **إصلاحاتُ ج في هذه الشاشة**: برتقاليُّ الرأس أخفتُ ليلاً والنصُّ فوقه يُقرأ (الرموز)، «كلّ الخدمات» بابٌ واحدٌ واضحٌ لكلِّ خدمة،
// أسماءُ الخريطة تذوب عند الحافّة ولا تُبتر (`LiveMap`)، والنصُّ الصغير فوق البرتقاليّ بحبرٍ كاملٍ وخطٍّ أثقل.

import { type ReactElement, useEffect, useMemo, useRef, useState } from 'react';
import { Image, RefreshControl, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { elevation, fonts, radius, space, perfMark } from '@taxo/core';
import {
  AdDeck,
  Button,
  CITY_BELOW,
  CityScene,
  type LineName,
  LineIcon,
  LiveMap,
  type MapCar,
  OfflineBanner,
  OrangeHeader,
  SceneCarButton,
  Press,
  SERVICE_ART,
  type ServiceArt,
  Sheet,
  Skeleton,
  Txt,
  adDeckHeight,
  cityTextWidth,
  useBarClearance,
  useUi,
  GameIntro,
} from '@taxo/ui';

import { api } from '@/api/client';
import { estimateRide, getMyKmPackages } from '@/api/endpoints';
import type { Airport, Coordinates, PromoBanner, VehicleCategory } from '@/api/types';
import { type QuickChip, quickChips, shownCategories } from '@/lib/home-cars-core';
import { tr } from '@/lib/i18n';
import { googleReviewAvailable } from '@/lib/rate-prompt';
import { VEHICLE_LABEL } from '@/lib/labels';
import { buildOpenStyle } from '@/lib/open-map-style';
import { useSmartDestination } from '@/lib/smart-destination';
import { metersApart } from '@/lib/smart-destination-core';
import { formatMoney } from '@/lib/utils';
import { nearestAirport } from '@/lib/widget-core';
import { useWidgetFeed } from '@/lib/widget-feed';
import { carKey } from '@/taxo2/cars';

import { useFirstRide } from '@/lib/first-ride';
import { useRide } from '@/lib/ride';

import { useMapOverlay } from '../map-overlay';
import { captainsBusy } from '../owner-texts';
import { usePlaces } from '../places';
import { useAppState } from '../state';
import { FirstRideTicket } from '../trip/FirstRide';
import { CashbackChip } from './Cashback';
import { RateCardHost } from './RateCard';
import { GiftRoadRow } from './GiftRoadRow';
import { HeadRow } from './HeadRow';
import { useCity } from './useCity';
import { useHome } from './useHome';
import { useGiftRoad } from './useGiftRoad';
import { useChosenOffer } from '../offers/chosen';

/** صورةُ إعلان المشرف من الخادم — بابُها في التطبيق الحاليّ (`/storefront/banners/{id}/image`) */
const bannerImage = (bannerId: string) => api.blob(`/storefront/banners/${bannerId}/image`);

/** ما تفتحه الرئيسيّة — الغلافُ (`Shell`) يحسم أين يذهب كلٌّ */
export type HomeTarget =
  | {
      kind: 'order';
      /** وجهةٌ معتادةٌ ضُغطت — وغيابُها «إلى أين؟»: يُفتح لوحُ البحث */
      chip?: QuickChip;
      /** ضُغطت **خريطةُ الرئيسيّة** ⇐ الدبّوسُ على خريطةٍ كاملة من موضعه، لا لوحُ البحث (الأمرُ الثاني عشر، ١) */
      onMap?: boolean;
      category: VehicleCategory;
      /** موضعُ الراكب إن عُرف — تُرتَّب به نتائجُ البحث وتُحسب المسافات */
      near: Coordinates | null;
      /** وسطُ خريطة الرئيسيّة — موضعُه، وإلا عاصمةُ دولته */
      center: Coordinates;
      airports: readonly Airport[];
    }
  | { kind: 'service'; key: ServiceKey }
  | { kind: 'banner'; banner: PromoBanner }
  | { kind: 'notifications' }
  | { kind: 'account' };

export type ServiceKey = ServiceArt;

/** ما يُطلب من خارج التطبيق: وجهةٌ معتادةٌ بنوعها، أو وجهةٌ بعينها (من الأخيرة)، أو لوحُ البحث */
export type HomeShortcut = QuickChip['kind'] | 'search' | QuickChip;

interface ServiceRow {
  key: ServiceKey;
  name: string;
}

const CHIP_ICON: Record<QuickChip['kind'], LineName> = { home: 'place', work: 'work', airport: 'plane', last: 'history' };

/** حدّا الخريطة والوجهات في اللوحة (`.duo{flex:1 0 138px;max-height:236px}`) وحشوةُ أعلى المحتوى */
const DUO_MIN = 138;
const DUO_MAX = 236;
const CONTENT_TOP = 10;
/** نصُّ الرأس يكبر مع خطّ الهاتف إلى هذا الحدّ — فوقه يطول الرأسُ عن «المصغَّر» الذي اختاره المالك */
const HEAD_FONT_CAP = 1.25;

interface Props {
  /** تبويبُ الرئيسيّة ظاهر — ما يدور ويسأل الخادمَ يقف حين يُغطّى */
  active: boolean;
  onOpen: (target: HomeTarget) => void;
  /** شريطُ «رحلةٌ لم يكتمل دفعها» — في أعلى الرئيسيّة كما في التطبيق الحاليّ؛ `null` حين لا شيءَ ينتظر */
  strip?: ReactElement | null;
  /** وجهةٌ معتادةٌ طُلبت من خارج التطبيق (اختصارُ الأيقونة أو ودجة) — تُفتح تذكرتُها كلمسِ خانتها، **ولا رحلةَ تُطلب بلا تأكيده** */
  shortcut?: HomeShortcut | null;
  onShortcutDone?: () => void;
  /** سيّارةُ الرأس تفتح لعبةَ القيادة — ولا تُمرَّر حيث المفتاحُ مطفأ */
  onPlay?: () => void;
  /** «العب بسيارتك» — بطاقةُ التعريف باللعبة، و`null` حين لا تظهر */
  intro?: { onPlay: () => void; onClose: () => void } | null;
}

export function RiderHome({ active, onOpen, strip = null, shortcut = null, onShortcutDone, onPlay, intro = null }: Props) {
  const { choose } = useChosenOffer();
  const ui = useUi();
  const app = useAppState();
  const clearance = useBarClearance();
  const { width: windowWidth, fontScale } = useWindowDimensions();
  const contentWidth = windowWidth - space.page * 2;
  // **الرأسُ المصغَّر «أضواء المدينة»** (قرارُ المالك ٢٥/١٢): اسمُ الفئة ودقائقُها في سطر، وتبديلُ الفئة تحته — والمشهدُ عند
  // طرف النهاية. الطولُ يُحسب من تكبير خطّ الهاتف (إلى حدّه) فلا يُقصّ الاسمُ ولا يطول الرأسُ بلا حاجة
  const headScale = Math.min(Math.max(fontScale, 1), HEAD_FONT_CAP);
  // سطرُ الاسم بارتفاعه كاملاً (40) والمسافتان داخله — كان السطرُ يفيض عن صفّه فيُقصّ ذيلُ الحاء في «مريح» على أندرويد 10 (هواوي، ٢٧/١٢)
  const heroNameHeight = Math.ceil(40 * headScale);
  const heroHeight = heroNameHeight + 32;
  const country = app.country;
  const home = useHome(app.user?.country_code, app.feature('airport_enabled'), active);
  useEffect(() => perfMark('home'), []);
  useEffect(() => {
    if (!home.loading) perfMark('home-data');
  }, [home.loading]);
  const { places, recents, loading: placesLoading, refresh: refreshPlaces } = usePlaces();
  // **«رحلتك الأولى علينا»** — يُسأل ثانيةً مع كلِّ حالٍ للرحلة: ما أُخذ لا يبقى على الرئيسيّة، وما أُلغي يعود
  // **ومع كلِّ عودةٍ إليها**: حجزٌ لموعدٍ يأخذه وإلغاؤه يعيده، ولا رحلةَ تتغيّر بهما (هواوي، ٢٨/١٢)
  const { ride: lastRide } = useRide();
  const first = useFirstRide(app.user !== null, `${lastRide ? `${lastRide.id}:${lastRide.status}` : ''}:${active ? 'on' : 'off'}`).offer;

  // ——— ودجاتُ الراكب (`lib/widget-feed` المنقول): ما تعرضه يُكتب من أبوابه الحقيقيّة حين يُفتح التطبيقُ ويعود، خلف مفتاحها
  useWidgetFeed(app.user?.country_code, app.user !== null, ui.women, lastRide ? `${lastRide.id}:${lastRide.status}` : '');

  // ——— الفئات: بترتيب الدولة من `/config` — والخدمةُ النسائيّة بمنطقها (`lib/women`) تُنقل مع رحلة الراكب، فلا تُعرض هنا قبله
  const categories = useMemo(() => shownCategories(country?.vehicle_categories ?? [], false), [country]);
  const [picked, setPicked] = useState<VehicleCategory | null>(null);
  const selected = picked !== null && categories.includes(picked) ? picked : (categories[0] ?? null);
  const other = selected !== null && categories.length > 1 ? categories[(categories.indexOf(selected) + 1) % categories.length] : null;
  const faceOf = (key: VehicleCategory) => country?.ride_categories.find((face) => face.key === key) ?? null;
  const selectedFace = selected !== null ? faceOf(selected) : null;
  const car = selected !== null ? carKey(selectedFace?.icon ?? '', selected) : null;
  const minutes = selected !== null ? (home.eta.minutes?.[selected] ?? null) : null;

  // ——— المدينة: من موضعه عبر الخادم (`useCity`) — وما لم يُعرف لا تُرسم شريحتُه
  const city = useCity(app.user?.country_code, home.here, ui.french);
  const hereLat = home.here?.lat;
  const hereLng = home.here?.lng;

  // ——— الوجهاتُ المعتادة: أماكنُ حقيقيّةٌ وحدَها (المنطقُ المنقول `quickChips`) — وما لا وجودَ له لا سطرَ له
  // **واقتراحُ الوجهة** (`lib/smart-destination` المنقول، خلف مفتاحه): مكانٌ يذهب إليه في هذا الوقت من يومه — سجلُّه على هاتفه وحدَه. يتقدّم
  // الخاناتِ سؤالاً («إلى …؟») ولا يُكرَّر معه المكانُ نفسُه
  const overlay = useMapOverlay(active);
  const smart = useSmartDestination(app.user?.country_code, app.user?.id, home.here ?? home.center);
  const chips = useMemo(() => {
    const saved = (icon: string) => {
      const place = places.find((row) => row.icon === icon);
      return place ? { id: `place:${place.id}`, name: place.label, lat: place.lat, lng: place.lng } : null;
    };
    const airport = home.airports.length > 0 ? nearestAirport(home.airports, home.center, places) : null;
    // «آخرُ وجهة» من الوجهات الأخيرة نفسِها التي يعرضها لوحُ البحث: داخل سوقه، وليست مكاناً محفوظاً
    const last = recents[0] ?? null;
    const usual = quickChips({
      home: saved('home'),
      work: saved('work'),
      airport,
      last: last ? { id: `recent:${last.key}`, name: last.address, lat: last.point.lat, lng: last.point.lng } : null,
      labels: { home: ui.pick('المنزل', 'Domicile'), work: ui.pick('العمل', 'Travail'), airport: ui.pick('المطار', 'Aéroport') },
    });
    const asked: QuickChip[] = smart ? [{ kind: 'last', label: tr('إلى {0}؟', { 0: smart.address }), place: { id: `smart:${smart.lat},${smart.lng}`, name: smart.address, lat: smart.lat, lng: smart.lng } }] : [];
    return [...asked, ...usual.filter((chip) => !smart || metersApart(chip.place, smart) > 150)].slice(0, 3);
    // الاقتراحُ يعود كائناً جديداً مع كلِّ رسم — الحكمُ بنقطته
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [places, recents, home.airports, home.center, ui, smart?.lat, smart?.lng]);

  // ——— سعرُ كلِّ وجهةٍ معتادة: **من الخادم** (`POST /rides/estimate` — تقديرٌ بلا تثبيتٍ ولا كتابة) من موضعه إليها بالفئة المختارة.
  // **لا يُحسب هنا رقم**: ما لم يُجب الخادم (خارج السوق، بلا موضع، انقطاع) لا سعرَ على الخانة. والسؤالُ مرّةً لكلِّ
  // (خليّةِ موضعٍ ≈110 م × فئةٍ × وجهة) — العودةُ إلى الرئيسيّة وتبديلُ الفئة ذهاباً وإياباً لا يعيدانه.
  const fareCache = useRef(new Map<string, string | null>()).current;
  const [fares, setFares] = useState<Record<string, string>>({});
  const fareCell = hereLat !== undefined && hereLng !== undefined ? `${hereLat.toFixed(3)},${hereLng.toFixed(3)}` : null;
  const chipPoints = chips.map((chip) => `${chip.place.id}@${chip.place.lat.toFixed(5)},${chip.place.lng.toFixed(5)}`).join('|');
  useEffect(() => {
    if (!active || fareCell === null || selected === null || hereLat === undefined || hereLng === undefined) return undefined;
    let cancelled = false;
    const show = () => {
      const next: Record<string, string> = {};
      for (const chip of chips) {
        const known = fareCache.get(`${fareCell}:${selected}:${chip.place.id}`);
        if (known) next[chip.place.id] = known;
      }
      if (!cancelled) setFares(next);
    };
    show();
    void (async () => {
      // واحدةً واحدة: ثلاثةُ أسئلةٍ معاً عند كلِّ فتحٍ حملٌ على الخادم بلا حاجة
      for (const chip of chips) {
        const key = `${fareCell}:${selected}:${chip.place.id}`;
        if (cancelled || fareCache.has(key)) continue;
        try {
          const quote = await estimateRide({
            pickup: { lat: hereLat, lng: hereLng },
            dropoff: { lat: chip.place.lat, lng: chip.place.lng },
            vehicle_category: selected,
          });
          fareCache.set(key, formatMoney(quote.estimated_fare, quote.currency));
        } catch {
          // لا سعرَ لهذه الوجهة الآن — تبقى الخانةُ باسمها، ويُسأل من جديد عند الفتح التالي
          continue;
        }
        show();
      }
    })();
    return () => {
      cancelled = true;
    };
    // `chips` يتبدّل كائنُه مع كلِّ رسم — الحكمُ بنقاطه
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, fareCell, selected, chipPoints]);

  // ——— الخدمات: الحيّةُ وحدَها، كلٌّ بمفتاحه في لوحة الإدارة (المفاتيحُ نفسُها التي يقرؤها التطبيقُ الحاليّ)
  const [packagesOn, setPackagesOn] = useState(false);
  useEffect(() => {
    let cancelled = false;
    // «باقاتي» تُرسم حيث الباقاتُ مشتعلةٌ أو له باقة — كما في `PackagesShortcut` الحاليّ
    getMyKmPackages()
      .then((mine) => {
        if (!cancelled) setPackagesOn(mine.enabled || mine.packages.length > 0);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const services = useMemo<ServiceRow[]>(() => {
    const rows: ServiceRow[] = [];
    if (app.feature('airport_enabled')) rows.push({ key: 'airport', name: ui.pick('المطار', 'Aéroport') });
    if (app.feature('scheduled_rides_enabled')) rows.push({ key: 'scheduled', name: ui.pick('مجدولة', 'Planifiée') });
    if (app.feature('hourly_enabled')) rows.push({ key: 'hourly', name: ui.pick('بالساعة', 'À l’heure') });
    if (app.feature('parcel_enabled')) rows.push({ key: 'parcel', name: ui.pick('طرد', 'Colis') });
    if (app.feature('parcel_fetch_enabled')) rows.push({ key: 'fetch', name: ui.pick('أغراضي', 'Coursier') });
    if (app.feature('intercity_enabled')) rows.push({ key: 'intercity', name: ui.pick('بين المدن', 'Interurbain') });
    if (packagesOn) rows.push({ key: 'packages', name: ui.pick('باقاتي', 'Forfaits') });
    if (app.feature('gift_points_enabled')) rows.push({ key: 'gift', name: ui.pick('نقاط الهدايا', 'Cadeaux') });
    return rows;
  }, [app, packagesOn, ui]);
  const [allServices, setAllServices] = useState(false);
  // أربعُ خاناتٍ في الصفّ: إن زادت الخدماتُ عليها صارت الرابعةُ «كلّ الخدمات» بعددها
  const overflow = services.length > 4;
  const topServices = overflow ? services.slice(0, 3) : services;

  const mapCars = useMemo<MapCar[]>(
    () =>
      home.nearby.map((driver) => ({
        id: driver.ref,
        lat: driver.lat,
        lng: driver.lng,
        heading: driver.heading,
        car: carKey(country?.ride_categories.find((face) => face.key === driver.vehicle_category)?.icon ?? '', driver.vehicle_category),
      })),
    [home.nearby, country],
  );

  const [refreshing, setRefreshing] = useState(false);

  // ——— الخريطةُ تأخذ ما يفضل من طول الشاشة (`.duo{flex:1 0 138px;max-height:236px}` في اللوحة) — **يُحسب هنا لا يُترك للتخطيط**:
  // محتوى صفحةٍ تتمرّر لا طولَ له، فالتمدّدُ فيه يُهمَل (مقيسٌ على S21، 2069: الخريطةُ أخذت طولَ محتواها ٢٠٥ فنزلت الخدماتُ تحت الشريط).
  // فيُقاس طولُ النافذة وما فوق الخريطة وما تحتها، والباقي لها بين حدَّيها.
  const [viewHeight, setViewHeight] = useState(0);
  const [aboveHeight, setAboveHeight] = useState(0);
  const [belowHeight, setBelowHeight] = useState(0);
  const locationOff = home.location === 'denied' || home.location === 'unavailable';
  const gift = useGiftRoad(app.user?.id, active);
  const openGifts = () => onOpen({ kind: 'service', key: 'gift' });
  const hasAbove = first !== null || gift !== null || home.offline || locationOff || strip !== null;
  const [rated, setRated] = useState<readonly string[]>([]);
  const banners = useMemo(
    () => (home.storefront?.banners ?? []).filter((banner) => banner.link_kind !== 'in_app_review' || (googleReviewAvailable() && !rated.includes(banner.id))),
    [home.storefront, rated],
  );
  const hasBelow = home.loading || banners.length > 0 || services.length > 0;
  const duoHeight = useMemo(() => {
    if (viewHeight <= 0 || (hasBelow && belowHeight <= 0)) return DUO_MIN + 12;
    const above = hasAbove ? aboveHeight + space.xl : 0;
    const below = hasBelow ? belowHeight + space.xl : 0;
    return Math.round(Math.min(DUO_MAX, Math.max(DUO_MIN, viewHeight - CONTENT_TOP - above - below - clearance)));
  }, [aboveHeight, belowHeight, clearance, hasAbove, hasBelow, viewHeight]);
  const refresh = () => {
    setRefreshing(true);
    gift?.reload();
    void Promise.all([home.reload(), refreshPlaces()]).finally(() => setRefreshing(false));
  };

  const order = (chip?: QuickChip, onMap?: boolean) => {
    if (selected !== null) onOpen({ kind: 'order', chip, onMap, category: selected, near: home.here, center: home.center, airports: home.airports });
  };
  // **من اختصار الأيقونة أو الودجة**: تنتظر الموضعَ والفئةَ والأماكنَ (إقلاعٌ بارد) ثمّ تُفتح كلمسِ الخانة. والبيتُ أو العملُ غيرُ
  // محفوظٍ يحسمه الغلافُ قبلها («أماكني»)؛ ومطارٌ غيرُ قريبٍ أو موضعٌ مرفوضٌ ⇐ لوحُ البحث — لا مكانَ يُخترع
  const located = home.here !== null || locationOff;
  const orderRef = useRef(order);
  orderRef.current = order;
  useEffect(() => {
    if (shortcut === null || !active || selected === null || !located || placesLoading || home.loading) return;
    const chip = typeof shortcut === 'object' ? shortcut : chips.find((row) => row.kind === shortcut);
    orderRef.current(locationOff ? undefined : chip);
    onShortcutDone?.();
  }, [shortcut, active, selected, located, locationOff, placesLoading, home.loading, chips, onShortcutDone]);
  const nearText =
    !home.nearbyKnown
      ? ui.pick('حدّد على الخريطة', 'Choisir sur la carte')
      : home.nearby.length === 0
      ? captainsBusy.line()
      : home.nearby.length === 1
        ? ui.pick('كابتن واحد حولك', '1 chauffeur à proximité')
        : home.nearby.length === 2
          ? ui.pick('كابتنان حولك', '2 chauffeurs à proximité')
          : ui.pick(home.nearby.length > 10 ? `${home.nearby.length} كابتناً حولك` : `${home.nearby.length} كباتن حولك`, `${home.nearby.length} chauffeurs à proximité`);

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-home">
      <OrangeHeader
        testID="home-header"
        flush
        art={
          // المشهدُ يتحرّك والرئيسيّةُ ظاهرةٌ وحدَها — يقف حين تُغطّى (بحثٌ، رحلةٌ، تبويبٌ آخر)
          <CityScene testID="home-scene" lit moving={active} car={car === 'city_taxi' ? 'taxi' : 'sedan'} />
        }
      >
        <HeadRow city={city} unread={home.unread} gift={gift} onGifts={openGifts} onBell={() => onOpen({ kind: 'notifications' })} onMe={() => onOpen({ kind: 'account' })} />

        {/* **النصُّ لا يلمس السيّارةَ ولا المباني** (شرطُ المالك): عرضُه ما بقي بعد منطقة المشهد */}
        <View style={[styles.hero, { height: heroHeight, maxWidth: cityTextWidth(windowWidth) }]}>
          {selected !== null ? (
            <>
              <View style={[styles.heroLine, { height: heroNameHeight }]}>
                <Txt color={ui.c.onHeader} numberOfLines={1} maxFontSizeMultiplier={HEAD_FONT_CAP} style={styles.heroName} testID="home-category">
                  {VEHICLE_LABEL[selected] ?? selectedFace?.name ?? selected}
                </Txt>
                {minutes !== null ? (
                  <View
                    style={[styles.eta, { backgroundColor: ui.c.headerInk }]}
                    accessible
                    accessibilityLabel={ui.pick(`يصل خلال ${minutes} د`, `Arrive dans ${minutes} min`)}
                    testID="home-eta"
                  >
                    <View style={[styles.etaDot, { backgroundColor: ui.c.inkAccent }]} />
                    <Txt color="#FFFFFF" numberOfLines={1} maxFontSizeMultiplier={1.15} style={styles.etaText}>
                      {ui.pick(`${minutes} د`, `${minutes} min`)}
                    </Txt>
                  </View>
                ) : null}
              </View>
              {other !== null ? (
                <Press
                  testID="home-switch"
                  onPress={() => setPicked(other)}
                  label={ui.pick(`بدّل إلى ${VEHICLE_LABEL[other] ?? other}`, `Passer à ${VEHICLE_LABEL[other] ?? other}`)}
                  style={[styles.switch, { backgroundColor: ui.c.headerChip }]}
                >
                  <LineIcon name="swap" size={15} color={ui.c.onHeader} />
                  <Txt color={ui.c.onHeader} numberOfLines={1} maxFontSizeMultiplier={1.15} style={styles.cityText}>
                    {VEHICLE_LABEL[other] ?? faceOf(other)?.name ?? other}
                  </Txt>
                </Press>
              ) : null}
            </>
          ) : (
            <Skeleton height={56} width="90%" />
          )}
        </View>
        {/* تحت النصّ: خطُّ الطريق ثمّ مكانُ نصف شريط «إلى أين؟» الذي يتدلّى من حافّة الرأس */}
        <View style={styles.underlap} />
        {onPlay ? <SceneCarButton onPress={onPlay} label={ui.pick('العب لعبة القيادة', 'Jouer au jeu de conduite')} hint={intro !== null} /> : null}
      </OrangeHeader>

      <Press
        testID="home-where"
        onPress={() => order()}
        label={ui.pick('إلى أين؟', 'Où allez-vous ?')}
        outerStyle={styles.whereOuter}
        style={[styles.where, { backgroundColor: ui.scheme === 'dark' ? '#1D2027' : '#14161A', borderColor: ui.c.inkBorder, elevation: elevation.floating }]}
      >
        <LineIcon name="search" size={22} color="rgba(255,255,255,0.7)" />
        <Txt color="#FFFFFF" numberOfLines={1} style={styles.whereText}>
          {ui.pick('إلى أين؟', 'Où allez-vous ?')}
        </Txt>
        <View style={[styles.go, { backgroundColor: ui.c.brand }]}>
          <LineIcon name="arrow" size={22} color={ui.c.onBrand} />
        </View>
      </Press>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingBottom: clearance }]}
        showsVerticalScrollIndicator={false}
        onLayout={(event) => setViewHeight(event.nativeEvent.layout.height)}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={ui.c.accent} colors={[ui.c.accent]} progressViewOffset={30} />}
      >
        {intro ? <GameIntro onPlay={intro.onPlay} onClose={intro.onClose} /> : null}
        {hasAbove ? (
        <View style={styles.stack} onLayout={(event) => setAboveHeight(event.nativeEvent.layout.height)}>
        {first !== null && selected !== null ? <FirstRideTicket offer={first} icon={selectedFace?.icon ?? ''} category={selected} onPress={() => {
          // **ضغط المجّانيّة فهي عرضُه** — ولو كان قبلها غيرُها
          choose(null);
          order();
        }} /> : null}
        {gift !== null ? <GiftRoadRow gift={gift} onPress={openGifts} /> : null}
        {strip}
        {home.offline ? <OfflineBanner testID="home-offline" onRetry={home.reload} /> : null}

        {locationOff ? (
          <View style={[styles.notice, { backgroundColor: ui.c.warningSoft }]} testID="home-location-off">
            <LineIcon name="locate" size={20} color={ui.c.warning} />
            <Txt v="label" color={ui.c.text} style={styles.noticeText}>
              {home.location === 'denied'
                ? ui.pick('اسمح بالموقع لنعرف من أين نأخذك ونريك الكباتن حولك.', 'Autorisez la position pour voir les chauffeurs autour de vous.')
                : ui.pick('لم نصل إلى موقعك. شغّل الموقع في الهاتف ثمّ أعد المحاولة.', 'Position introuvable. Activez la localisation puis réessayez.')}
            </Txt>
            <Button
              testID="home-location-allow"
              size="sm"
              kind="primary"
              label={home.location === 'denied' ? ui.pick('اسمح', 'Autoriser') : ui.pick('أعد المحاولة', 'Réessayer')}
              onPress={home.askLocation}
            />
          </View>
        ) : null}
        </View>
        ) : null}

        <View style={[styles.duo, { height: duoHeight }]}>
          <View style={[styles.mapCard, { backgroundColor: ui.c.sunken, elevation: elevation.card }]} testID="home-map">
            <LiveMap
              buildStyle={buildOpenStyle}
              center={[home.center.lng, home.center.lat]}
              cars={mapCars}
              me={home.here ? [home.here.lng, home.here.lat] : null}
              overlay={overlay}
              creditAt={styles.credit}
              still
            />
            <View style={[styles.mapChip, { backgroundColor: ui.c.glass }]} testID="home-nearby">
              <View style={[styles.live, { backgroundColor: home.nearby.length > 0 ? ui.c.online : ui.c.muted }]} />
              <Txt v="label" numberOfLines={1} maxFontSizeMultiplier={1.15} adjustsFontSizeToFit minimumFontScale={0.75}>
                {nearText}
              </Txt>
            </View>
            {/* **الخريطةُ كلُّها زرّ** — طبقةٌ فوقها، فالخريطةُ نفسُها ساكنةٌ لا تلمس */}
            <Press
              testID="home-map-open"
              onPress={() => order(undefined, true)}
              label={ui.pick('حدّد وجهتك على الخريطة', 'Choisir la destination sur la carte')}
              outerStyle={StyleSheet.absoluteFill}
              style={styles.mapHit}
            >
              {null}
            </Press>
          </View>

          {placesLoading && places.length === 0 && recents.length === 0 ? (
            <View style={styles.usual}>
              <Skeleton height={52} round={radius.field} />
              <Skeleton height={52} round={radius.field} />
              <Skeleton height={52} round={radius.field} />
            </View>
          ) : chips.length > 0 ? (
            <View style={styles.usual} testID="home-usual">
              {chips.map((chip) => (
                <Press
                  key={chip.place.id}
                  testID={`home-chip-${chip.kind}`}
                  onPress={() => order(chip)}
                  label={chip.label}
                  outerStyle={styles.usualOuter}
                  style={[styles.usualRow, { backgroundColor: ui.c.surface, borderColor: ui.scheme === 'dark' ? ui.c.line : 'transparent', elevation: elevation.card }]}
                >
                  <View style={[styles.usualIcon, { backgroundColor: ui.c.brandSoft }]}>
                    <LineIcon name={CHIP_ICON[chip.kind]} size={15} color={ui.c.accent} />
                  </View>
                  <Txt numberOfLines={1} style={styles.usualName}>
                    {chip.label}
                  </Txt>
                  {fares[chip.place.id] ? (
                    <Txt color={ui.c.accentText} numberOfLines={1} style={styles.usualFare} testID={`home-chip-fare-${chip.kind}`}>
                      {fares[chip.place.id]}
                    </Txt>
                  ) : null}
                </Press>
              ))}
              {/* ثلاثُ خاناتٍ دائماً كاللوحة — فالحبّةُ الواحدة لا تتمدّد بطاقةً بطول الخريطة */}
              {Array.from({ length: 3 - chips.length }, (_, i) => (
                <View key={`gap-${i}`} style={styles.usualOuter} />
              ))}
            </View>
          ) : null}
        </View>

        {hasBelow ? (
        <View style={styles.below} onLayout={(event) => setBelowHeight(event.nativeEvent.layout.height)}>
        {home.loading ? (
          <Skeleton height={adDeckHeight(contentWidth)} round={radius.card} style={styles.block} />
        ) : banners.length > 0 ? (
          <View style={styles.block}>
            <AdDeck
              // إعلانُ «قيّم داخل التطبيق» لا يُرسم حيث لا بطاقةَ Google تُفتح، ومن نقره الآن لا يراه حتى يُعاد الجلب
              banners={banners}
              width={contentWidth}
              active={active}
              loadImage={bannerImage}
              onOpen={(banner) => {
                if (banner.link_kind === 'in_app_review') setRated((ids) => [...ids, banner.id]);
                onOpen({ kind: 'banner', banner });
              }}
            />
          </View>
        ) : null}

        {services.length > 0 ? (
          <View style={styles.services} testID="home-services">
            {topServices.map((service) => (
              <ServiceTile key={service.key} service={service} onPress={() => onOpen({ kind: 'service', key: service.key })} />
            ))}
            {overflow ? (
              <Press
                testID="home-service-all"
                onPress={() => setAllServices(true)}
                label={ui.pick(`كلّ الخدمات، ${services.length}`, `Tous les services, ${services.length}`)}
                outerStyle={styles.serviceOuter}
                style={styles.service}
              >
                {/* مربّعاتُ اللوحة الأربعة (الأوّلُ برتقاليّ) على حبرٍ داكن — `.svi.all` */}
                <View style={[styles.serviceArt, styles.allArt, { backgroundColor: ui.scheme === 'dark' ? ui.c.sunken : '#14161A', borderColor: ui.scheme === 'dark' ? ui.c.line : 'transparent', elevation: elevation.card }]}>
                  {[0, 1, 2, 3].map((cell) => (
                    <View key={cell} style={[styles.allCell, { backgroundColor: cell === 0 ? ui.c.brand : 'rgba(255,255,255,0.92)' }]} />
                  ))}
                  <View style={[styles.count, { backgroundColor: ui.c.accent, borderColor: ui.c.ground }]}>
                    <Txt color={ui.c.onAccent} style={styles.countText}>
                      {services.length}
                    </Txt>
                  </View>
                </View>
                <Txt numberOfLines={1} style={styles.serviceName}>
                  {ui.pick('كلّ الخدمات', 'Tout voir')}
                </Txt>
              </Press>
            ) : null}
          </View>
        ) : null}
        <CashbackChip />
        </View>
        ) : null}
      </ScrollView>
      <RateCardHost calm={active && !allServices} />

      <Sheet open={allServices} onClose={() => setAllServices(false)} title={ui.pick('كلّ الخدمات', 'Tous les services')} testID="home-services-sheet">
        <View style={styles.grid}>
          {services.map((service) => (
            <View key={service.key} style={styles.gridCell}>
              <ServiceTile
                service={service}
                inSheet
                onPress={() => {
                  setAllServices(false);
                  onOpen({ kind: 'service', key: service.key });
                }}
              />
            </View>
          ))}
        </View>
      </Sheet>
    </View>
  );
}

function ServiceTile({ service, onPress, inSheet }: { service: ServiceRow; onPress: () => void; inSheet?: boolean }) {
  const ui = useUi();
  return (
    <Press
      testID={`${inSheet ? 'sheet' : 'home'}-service-${service.key}`}
      onPress={onPress}
      label={service.name}
      outerStyle={inSheet ? undefined : styles.serviceOuter}
      style={styles.service}
    >
      <View
        style={[
          styles.serviceArt,
          { backgroundColor: inSheet ? ui.c.sunken : ui.c.surface, borderColor: ui.scheme === 'dark' ? ui.c.line : 'transparent' },
          inSheet ? null : { elevation: elevation.card },
        ]}
      >
        <Image source={SERVICE_ART[service.key]} style={styles.serviceImage} resizeMode="contain" accessibilityIgnoresInvertColors />
      </View>
      <Txt numberOfLines={1} style={styles.serviceName}>
        {service.name}
      </Txt>
    </Press>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  // الصفُّ العلويّ (العلامة والمدينة والأزرار) في `HeadRow` — مشتركٌ مع شاشات الرحلة
  // القرارُ الثامن: النصُّ الصغير فوق البرتقاليّ بحبرٍ كاملٍ وخطٍّ أثقل ليُقرأ تحت الشمس
  cityText: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18 },
  // الرأسُ المصغَّر (لوحةُ ٢٥/١٢ `.svn` `.sw`): الصفُّ العلويّ ٤٤، ثمّ اسمُ الفئة ودقائقُها في سطر وتبديلُ الفئة تحته — والطولُ
  // محسوبٌ في المكوّن. وحافّةُ الرأس تمرّ بمنتصف شريط «إلى أين؟»
  hero: { alignItems: 'flex-start' },
  heroLine: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: '100%' },
  // سطرٌ أعلى من حاجته ثمّ يُستردّ بالهامش — سطرٌ بقدر الخطّ يقصّ نقطتَي الياء (مقيسٌ على S21: «اقتصادي» بلا نقطتَيها)
  heroName: { fontFamily: fonts.bold, fontSize: 23, lineHeight: 40, flexShrink: 1 },
  // دقائقُ أقرب كابتن بجوار اسم الفئة — رقماً قصيراً («3 د») ليسعه السطر، ونصُّه الكاملُ لقارئ الشاشة
  eta: { height: 24, paddingHorizontal: 9, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 0 },
  etaDot: { width: 7, height: 7, borderRadius: 4 },
  etaText: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 17 },
  switch: { height: 32, paddingStart: 9, paddingEnd: 12, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: space.sm, maxWidth: '100%' },
  underlap: { height: CITY_BELOW + 4 },
  whereOuter: { marginTop: -30, marginHorizontal: space.page, zIndex: 5 },
  where: { height: 60, borderRadius: 30, flexDirection: 'row', alignItems: 'center', gap: 10, paddingStart: 20, paddingEnd: 6, borderWidth: StyleSheet.hairlineWidth },
  whereText: { flex: 1, fontFamily: fonts.bold, fontSize: 20, lineHeight: 28 },
  go: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  // القائمةُ تبدأ تحت شريط «إلى أين؟» — فلا يمرّ المحتوى خلفه عند التمرير
  scroll: { flex: 1 },
  // **الشاشةُ تملأ طولَها كاللوحة**: الخريطةُ تأخذ ما يفضل (`duoHeight` المحسوب) — فلا فراغَ ولا تمريرَ حيث يتّسع
  content: { paddingHorizontal: space.page, paddingTop: CONTENT_TOP, gap: space.xl },
  stack: { gap: space.xl },
  // الإعلاناتُ ثمّ الخدمات — بينهما ما في اللوحة (١٤) لا فاصلُ الأقسام
  below: { gap: 14 },
  notice: { borderRadius: radius.field, padding: space.lg, flexDirection: 'row', alignItems: 'center', gap: space.md },
  noticeText: { flex: 1 },
  duo: { flexDirection: 'row', gap: 10 },
  mapCard: { flex: 1, borderRadius: radius.card, overflow: 'hidden' },
  mapHit: { flex: 1 },
  // الشارةُ في أسفل البطاقة، فنسبةُ المصادر في أعلاها
  credit: { top: 5, bottom: undefined },
  mapChip: { position: 'absolute', bottom: 10, start: 10, height: 30, paddingHorizontal: 11, borderRadius: 15, flexDirection: 'row', alignItems: 'center', gap: space.sm, maxWidth: '92%' },
  live: { width: 8, height: 8, borderRadius: 4 },
  usual: { flex: 1, gap: space.md },
  usualOuter: { flex: 1 },
  usualRow: { flex: 1, borderRadius: radius.field, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingStart: 7, paddingEnd: 9, borderWidth: StyleSheet.hairlineWidth },
  usualIcon: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  usualName: { flex: 1, fontFamily: fonts.bold, fontSize: 12.5, lineHeight: 18 },
  // `.uf` في اللوحة: السعرُ بخطّ الأرقام وبلون العلامة عند طرف الخانة
  usualFare: { fontFamily: fonts.num, fontSize: 11, lineHeight: 16, flexShrink: 0 },
  block: { marginTop: space.sm },
  services: { flexDirection: 'row', gap: space.md },
  serviceOuter: { flex: 1 },
  service: { alignItems: 'center', gap: space.sm },
  // `.svi{58×58;radius:21}` وصورتُه ٤٦
  serviceArt: { width: 58, height: 58, borderRadius: 21, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  serviceImage: { width: 46, height: 46 },
  allArt: { flexDirection: 'row', flexWrap: 'wrap', alignContent: 'center', gap: 5, paddingHorizontal: 13 },
  allCell: { width: 13, height: 13, borderRadius: 4.5 },
  serviceName: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 17, textAlign: 'center' },
  // العددُ بطوقٍ من لون الصفحة (`box-shadow:0 0 0 3px var(--bg)`)
  count: { position: 'absolute', top: -9, end: -9, minWidth: 28, height: 28, borderRadius: 14, borderWidth: 3, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  countText: { fontFamily: fonts.num, fontSize: 11, lineHeight: 15 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.xxl, paddingBottom: space.md },
  gridCell: { width: '25%', paddingHorizontal: space.xs },
});
