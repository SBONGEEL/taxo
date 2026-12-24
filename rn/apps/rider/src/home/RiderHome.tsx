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

import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, RefreshControl, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { elevation, fonts, motion, radius, space } from '@taxo/core';
import {
  AdDeck,
  Button,
  type LineName,
  LineIcon,
  LiveMap,
  type MapCar,
  OfflineBanner,
  OrangeHeader,
  Press,
  SERVICE_ART,
  type ServiceArt,
  Sheet,
  Skeleton,
  Txt,
  Wordmark,
  adDeckHeight,
  carImage,
  useBarClearance,
  useUi,
} from '@taxo/ui';

import { api } from '@/api/client';
import { estimateRide, getMyKmPackages, locateCity } from '@/api/endpoints';
import type { Airport, Coordinates, PromoBanner, VehicleCategory } from '@/api/types';
import { type QuickChip, quickChips, shownCategories } from '@/lib/home-cars-core';
import { VEHICLE_LABEL } from '@/lib/labels';
import { buildOpenStyle } from '@/lib/open-map-style';
import { formatMoney } from '@/lib/utils';
import { nearestAirport } from '@/lib/widget-core';
import { carKey } from '@/taxo2/cars';

import { useAppearance } from '../appearance';
import { usePlaces } from '../places';
import { useAppState } from '../state';
import { useHome } from './useHome';

/** صورةُ إعلان المشرف من الخادم — بابُها في التطبيق الحاليّ (`/storefront/banners/{id}/image`) */
const bannerImage = (bannerId: string) => api.blob(`/storefront/banners/${bannerId}/image`);

/** ما تفتحه الرئيسيّة — الغلافُ (`Shell`) يحسم أين يذهب كلٌّ */
export type HomeTarget =
  | {
      kind: 'order';
      /** وجهةٌ معتادةٌ ضُغطت — وغيابُها «إلى أين؟»: يُفتح لوحُ البحث */
      chip?: QuickChip;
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

interface ServiceRow {
  key: ServiceKey;
  name: string;
}

const CHIP_ICON: Record<QuickChip['kind'], LineName> = { home: 'place', work: 'work', airport: 'plane', last: 'history' };

/** حدّا الخريطة والوجهات في اللوحة (`.duo{flex:1 0 138px;max-height:236px}`) وحشوةُ أعلى المحتوى */
const DUO_MIN = 138;
const DUO_MAX = 236;
const CONTENT_TOP = 10;

interface Props {
  /** تبويبُ الرئيسيّة ظاهر — ما يدور ويسأل الخادمَ يقف حين يُغطّى */
  active: boolean;
  onOpen: (target: HomeTarget) => void;
}

export function RiderHome({ active, onOpen }: Props) {
  const ui = useUi();
  const app = useAppState();
  const appearance = useAppearance();
  const clearance = useBarClearance();
  // السيّارةُ بمقاسٍ محسوبٍ من عرض الشاشة (54% من عرض المحتوى، بنسبة صورتها 1.6) — لا بنسبةٍ تُترك للتخطيط
  const contentWidth = useWindowDimensions().width - space.page * 2;
  const carWidth = Math.round(contentWidth * 0.54);
  const carHeight = Math.round(carWidth / 1.6);
  const country = app.country;
  const home = useHome(app.user?.country_code, app.feature('airport_enabled'), active);
  const { places, recents, loading: placesLoading, refresh: refreshPlaces } = usePlaces();

  // ——— الفئات: بترتيب الدولة من `/config` — والخدمةُ النسائيّة بمنطقها (`lib/women`) تُنقل مع رحلة الراكب، فلا تُعرض هنا قبله
  const categories = useMemo(() => shownCategories(country?.vehicle_categories ?? [], false), [country]);
  const [picked, setPicked] = useState<VehicleCategory | null>(null);
  const selected = picked !== null && categories.includes(picked) ? picked : (categories[0] ?? null);
  const other = selected !== null && categories.length > 1 ? categories[(categories.indexOf(selected) + 1) % categories.length] : null;
  const faceOf = (key: VehicleCategory) => country?.ride_categories.find((face) => face.key === key) ?? null;
  const selectedFace = selected !== null ? faceOf(selected) : null;
  const car = selected !== null ? carKey(selectedFace?.icon ?? '', selected) : null;
  const minutes = selected !== null ? (home.eta.minutes?.[selected] ?? null) : null;

  // السيّارةُ تدخل من جهتها عند تبديل الفئة
  const carIn = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    carIn.setValue(0);
    Animated.timing(carIn, { toValue: 1, duration: motion.slow, easing: Easing.bezier(...motion.ease), useNativeDriver: true }).start();
  }, [carIn, selected]);

  // ——— المدينة: من موضعه عبر الخادم (`/catalog/cities/locate`) — وما لم يُعرف لا تُرسم شريحتُه
  const [city, setCity] = useState<string | null>(null);
  const hereLat = home.here?.lat;
  const hereLng = home.here?.lng;
  const countryCode = app.user?.country_code;
  useEffect(() => {
    if (hereLat === undefined || hereLng === undefined || countryCode === undefined) return undefined;
    let cancelled = false;
    locateCity(countryCode, hereLat, hereLng)
      .then((found) => {
        if (cancelled || !found) return;
        setCity(ui.french ? (found.name_en ?? found.name_ar) : found.name_ar);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // خليّةُ ثلاث منازل (≈110 م): حركةٌ داخلها لا تعيد السؤال
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countryCode, hereLat?.toFixed(3), hereLng?.toFixed(3), ui.french]);

  // ——— الوجهاتُ المعتادة: أماكنُ حقيقيّةٌ وحدَها (المنطقُ المنقول `quickChips`) — وما لا وجودَ له لا سطرَ له
  const chips = useMemo(() => {
    const saved = (icon: string) => {
      const place = places.find((row) => row.icon === icon);
      return place ? { id: `place:${place.id}`, name: place.label, lat: place.lat, lng: place.lng } : null;
    };
    const airport = home.airports.length > 0 ? nearestAirport(home.airports, home.center, places) : null;
    // «آخرُ وجهة» من الوجهات الأخيرة نفسِها التي يعرضها لوحُ البحث: داخل سوقه، وليست مكاناً محفوظاً
    const last = recents[0] ?? null;
    return quickChips({
      home: saved('home'),
      work: saved('work'),
      airport,
      last: last ? { id: `recent:${last.key}`, name: last.address, lat: last.point.lat, lng: last.point.lng } : null,
      labels: { home: ui.pick('المنزل', 'Domicile'), work: ui.pick('العمل', 'Travail'), airport: ui.pick('المطار', 'Aéroport') },
    }).slice(0, 3);
  }, [places, recents, home.airports, home.center, ui]);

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
  const hasAbove = home.offline || locationOff;
  const hasBelow = home.loading || (home.storefront?.banners.length ?? 0) > 0 || services.length > 0;
  const duoHeight = useMemo(() => {
    if (viewHeight <= 0 || (hasBelow && belowHeight <= 0)) return DUO_MIN + 12;
    const above = hasAbove ? aboveHeight + space.xl : 0;
    const below = hasBelow ? belowHeight + space.xl : 0;
    return Math.round(Math.min(DUO_MAX, Math.max(DUO_MIN, viewHeight - CONTENT_TOP - above - below - clearance)));
  }, [aboveHeight, belowHeight, clearance, hasAbove, hasBelow, viewHeight]);
  const refresh = () => {
    setRefreshing(true);
    void Promise.all([home.reload(), refreshPlaces()]).finally(() => setRefreshing(false));
  };

  const initial = (app.user?.name ?? '').trim().charAt(0);
  const order = (chip?: QuickChip) => {
    if (selected !== null) onOpen({ kind: 'order', chip, category: selected, near: home.here, center: home.center, airports: home.airports });
  };
  const nearText =
    home.nearby.length === 0
      ? ui.pick('لا كباتن قريبون الآن', 'Aucun chauffeur à proximité')
      : home.nearby.length === 1
        ? ui.pick('كابتن واحد حولك', '1 chauffeur à proximité')
        : home.nearby.length === 2
          ? ui.pick('كابتنان حولك', '2 chauffeurs à proximité')
          : ui.pick(`${home.nearby.length} كباتن حولك`, `${home.nearby.length} chauffeurs à proximité`);

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="rider-home">
      <OrangeHeader testID="home-header">
        <View style={styles.top}>
          <Wordmark />
          {city ? (
            <View style={[styles.city, { backgroundColor: ui.c.headerChip }]} testID="home-city">
              <LineIcon name="pin" size={15} color={ui.c.onHeader} />
              <Txt color={ui.c.onHeader} numberOfLines={1} style={styles.cityText}>
                {city}
              </Txt>
            </View>
          ) : null}
          <View style={styles.grow} />
          {/* تبديلُ المظهر — في اللوحة وفي التطبيق الحاليّ؛ يُحفظ بمفتاحه نفسِه */}
          <Press
            testID="home-theme"
            onPress={() => appearance.setChoice(ui.scheme === 'dark' ? 'light' : 'dark')}
            label={ui.scheme === 'dark' ? ui.pick('المظهر الفاتح', 'Thème clair') : ui.pick('المظهر الداكن', 'Thème sombre')}
            style={[styles.headButton, { backgroundColor: ui.c.headerChip }]}
          >
            <LineIcon name={ui.scheme === 'dark' ? 'sun' : 'moon'} size={19} color={ui.c.onHeader} />
          </Press>
          <Press
            testID="home-bell"
            onPress={() => onOpen({ kind: 'notifications' })}
            label={home.unread > 0 ? ui.pick(`الإشعارات، ${home.unread} غير مقروءة`, `Notifications, ${home.unread} non lues`) : ui.pick('الإشعارات', 'Notifications')}
            style={[styles.headButton, { backgroundColor: ui.c.headerChip }]}
          >
            <LineIcon name="bell" size={19} color={ui.c.onHeader} />
            {home.unread > 0 ? <View style={[styles.unread, { backgroundColor: ui.c.headerInk, borderColor: ui.c.header[1] }]} testID="home-bell-dot" /> : null}
          </Press>
          <Press
            testID="home-me"
            onPress={() => onOpen({ kind: 'account' })}
            label={ui.pick('حسابي', 'Mon compte')}
            style={[styles.headButton, { backgroundColor: ui.c.headerInk, elevation: elevation.card }]}
          >
            <Txt color="#FF7A45" style={styles.initial}>
              {initial}
            </Txt>
          </Press>
        </View>

        <View style={styles.hero}>
          {selected !== null ? (
            <>
              <View style={styles.heroText}>
                <Txt color={ui.c.onHeader} numberOfLines={1} style={styles.heroName} testID="home-category">
                  {VEHICLE_LABEL[selected] ?? selectedFace?.name ?? selected}
                </Txt>
                {minutes !== null ? (
                  <View style={[styles.eta, { backgroundColor: ui.c.headerInk }]} testID="home-eta">
                    <View style={styles.etaDot} />
                    <Txt color="#FFFFFF" style={styles.etaText}>
                      {ui.pick(`يصل خلال ${minutes} د`, `Arrive dans ${minutes} min`)}
                    </Txt>
                  </View>
                ) : null}
                {other !== null ? (
                  <Press
                    testID="home-switch"
                    onPress={() => setPicked(other)}
                    label={ui.pick(`بدّل إلى ${VEHICLE_LABEL[other] ?? other}`, `Passer à ${VEHICLE_LABEL[other] ?? other}`)}
                    style={[styles.switch, { backgroundColor: ui.c.headerChip }]}
                  >
                    <LineIcon name="swap" size={15} color={ui.c.onHeader} />
                    <Txt color={ui.c.onHeader} numberOfLines={1} style={styles.cityText}>
                      {VEHICLE_LABEL[other] ?? faceOf(other)?.name ?? other}
                    </Txt>
                  </Press>
                ) : null}
              </View>
              {car !== null ? (
                <Animated.View
                  // صورةٌ للزينة: لا تأخذ لمسةً من زرٍّ تحتها (مقيسٌ على S21: غطّت الجرسَ فلم يُفتح)
                  pointerEvents="none"
                  style={[
                    styles.heroCar,
                    {
                      opacity: carIn,
                      transform: [{ translateX: carIn.interpolate({ inputRange: [0, 1], outputRange: [ui.direction === 'rtl' ? -70 : 70, 0] }) }],
                    },
                  ]}
                >
                  {/* الصورةُ تتّجه يساراً في أصلها — تُقلب في العربيّة لتواجه النصّ */}
                  <Image
                    source={carImage(car)}
                    style={[{ width: carWidth, height: carHeight }, ui.direction === 'rtl' ? styles.flip : null]}
                    resizeMode="contain"
                    accessibilityIgnoresInvertColors
                  />
                </Animated.View>
              ) : null}
            </>
          ) : (
            <Skeleton height={64} width="60%" />
          )}
        </View>
        {/* مكانُ نصف شريط «إلى أين؟» الذي يتدلّى من حافّة الرأس */}
        <View style={styles.underlap} />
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
        <View style={[styles.go, { backgroundColor: '#F05A28' }]}>
          <LineIcon name="arrow" size={22} color="#14161A" />
        </View>
      </Press>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingBottom: clearance }]}
        showsVerticalScrollIndicator={false}
        onLayout={(event) => setViewHeight(event.nativeEvent.layout.height)}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={ui.c.accent} colors={[ui.c.accent]} progressViewOffset={30} />}
      >
        {hasAbove ? (
        <View style={styles.stack} onLayout={(event) => setAboveHeight(event.nativeEvent.layout.height)}>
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
              still
            />
            <View style={[styles.mapChip, { backgroundColor: ui.c.glass }]} testID="home-nearby">
              <View style={[styles.live, { backgroundColor: home.nearby.length > 0 ? ui.c.online : ui.c.muted }]} />
              <Txt v="label" numberOfLines={1}>
                {nearText}
              </Txt>
            </View>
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
                  <View style={styles.usualIcon}>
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
        ) : home.storefront && home.storefront.banners.length > 0 ? (
          <View style={styles.block}>
            <AdDeck
              banners={home.storefront.banners}
              width={contentWidth}
              active={active}
              loadImage={bannerImage}
              onOpen={(banner) => onOpen({ kind: 'banner', banner })}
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
                    <View key={cell} style={[styles.allCell, { backgroundColor: cell === 0 ? '#F05A28' : 'rgba(255,255,255,0.92)' }]} />
                  ))}
                  <View style={[styles.count, { backgroundColor: ui.c.accent, borderColor: ui.c.bg }]}>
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
        </View>
        ) : null}
      </ScrollView>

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
  grow: { flex: 1 },
  top: { height: 44, flexDirection: 'row', alignItems: 'center', gap: space.md },
  city: { height: 36, paddingHorizontal: 11, borderRadius: 18, flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: 150 },
  // القرارُ الثامن: النصُّ الصغير فوق البرتقاليّ بحبرٍ كاملٍ وخطٍّ أثقل ليُقرأ تحت الشمس
  cityText: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18 },
  headButton: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  unread: { position: 'absolute', top: 9, end: 10, width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
  initial: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22 },
  // مقاساتُ اللوحة: الصفُّ العلويّ ٤٤ ثمّ البطلُ ١٣٢، وحافّةُ الرأس تمرّ بمنتصف شريط «إلى أين؟»
  hero: { height: 132, justifyContent: 'center' },
  heroText: { position: 'absolute', start: 2, top: 10, maxWidth: '52%', alignItems: 'flex-start', gap: 5, zIndex: 2 },
  // سطرٌ أعلى من حاجته ثمّ يُستردّ بالهامش — سطرٌ بقدر الخطّ يقصّ نقطتَي الياء (مقيسٌ على S21: «اقتصادي» بلا نقطتَيها)
  heroName: { fontFamily: fonts.bold, fontSize: 23, lineHeight: 40, marginVertical: -4 },
  eta: { height: 26, paddingHorizontal: 11, borderRadius: 13, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  etaDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#FF7A45' },
  etaText: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 17 },
  switch: { height: 32, paddingStart: 9, paddingEnd: 12, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  heroCar: { position: 'absolute', end: -6, bottom: 12 },
  flip: { transform: [{ scaleX: -1 }] },
  underlap: { height: 0 },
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
  mapChip: { position: 'absolute', bottom: 10, start: 10, height: 30, paddingHorizontal: 11, borderRadius: 15, flexDirection: 'row', alignItems: 'center', gap: space.sm, maxWidth: '92%' },
  live: { width: 8, height: 8, borderRadius: 4 },
  usual: { flex: 1, gap: space.md },
  usualOuter: { flex: 1 },
  usualRow: { flex: 1, borderRadius: radius.field, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingStart: 7, paddingEnd: 9, borderWidth: StyleSheet.hairlineWidth },
  usualIcon: { width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(240,90,40,0.14)', alignItems: 'center', justifyContent: 'center' },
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
