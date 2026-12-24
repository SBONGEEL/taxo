// **رئيسيّةُ الكابتن — النسخةُ ج المعتمدة** (`design/rn-home-direction-2026-12-23/canvas-7/project/Captain-V3.dc.html`) بحالاتها الخمس:
//
//   · **غير متّصل**: الرأسُ البرتقاليّ بصافي اليوم وسيّارته، شريطُ «اسحب لتبدأ الاستقبال» الأسود يتدلّى من حافّته، ثمّ الخريطةُ
//     بجانب بلاطاته الأربع، فرزمةُ إعلانات المشرف.
//   · **يسأل**: اللمسةُ على الشريط تفتح سؤالَ تأكيدٍ بزرَّين (القرارُ الثامن: السحبُ لا ينفَّذ بلمسة) — وهو طريقُ من لا يسحب ومن
//     يستعمل قارئَ الشاشة.
//   · **متّصل**: «تستقبل الطلبات الآن»، الخريطةُ كبيرةٌ بسيّارته وحلقةٍ حولها، وزرّا «بلّغ عن الطريق» و«أوقف الاستقبال».
//   · **طلب**: البطلُ يُطوى، «الراكب على بُعد N دقائق»، الخريطةُ بطريقه إلى الراكب، وبطاقةُ الطلب بعدّادها و«ارفض»/«اقبل».
//   · **مقبول**: «في الطريق إلى الراكب»، بطاقةُ «قبلت الطلب» بدقائقها وتقدّمها، و«الملاحة»/«اتصال»/«رسالة».
//
// **كلُّ ما يُقرأ هنا من خادم التجربة**: صافي اليوم وعددُ رحلاته من `/drivers/me/earnings`، الاشتراكُ من `/subscriptions/me`، المركبةُ من
// ملفّه، الإعلاناتُ والخدماتُ من `/storefront`، الطلبُ من المقبس، وطريقُه ودقائقُه من `/rides/{id}/offer-route` و`/approach`.
// **ولا يُذكر للكابتن عرضُ الرحلة الأولى في أيِّ موضع** (أمرُ المالك)، ولا تُخترع طريقةُ دفعٍ لم يرسلها الخادم.

import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Linking, PanResponder, RefreshControl, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { elevation, fonts, motion, radius, space } from '@taxo/core';
import {
  AdDeck,
  Button,
  type CarKey,
  Glyph,
  LineIcon,
  LiveMap,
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
import type { Coordinates, PromoBanner, Ride, ServiceTile } from '@/api/types';
import { DAYS, HOURS, MINUTES, RIDES, countOf } from '@/lib/arabic-count';
import { useDriver } from '@/lib/driver';
import { linksFor, targetFor } from '@/lib/external-maps';
import { tr } from '@/lib/i18n';
import { buildOpenStyle } from '@/lib/open-map-style';
import type { Offer } from '@/lib/ride';
import { CATEGORY_LABEL, METHOD_LABEL, RIDE_STATUS_LABEL, bookedTime } from '@/lib/rideFormat';
import { currencyLabel, digits, formatAmount } from '@/lib/utils';

import { useAppearance } from '../appearance';
import { useAppState } from '../state';
import { type Approach, type CaptainHomeData, useCaptainHome } from './useCaptainHome';

/** ما تفتحه الرئيسيّة — الغلافُ (`Shell`) يحسم أين يذهب كلٌّ */
export type HomeTarget =
  | { kind: 'earnings' | 'subscription' | 'vehicle' | 'level' | 'notifications' | 'account' | 'report' | 'call' | 'message' }
  | { kind: 'service'; tile: ServiceTile }
  | { kind: 'banner'; banner: PromoBanner };

const INK = '#14161A';
const ORANGE = '#F05A28';
const GREEN = '#2BD07F';
/** مركزٌ افتراضيّ حين لا موضعَ بعد — قيمُ `lib/geocode.ts` الحاليّ حرفاً */
const DEFAULT_CENTER: Record<string, Coordinates> = {
  JO: { lat: 31.9539, lng: 35.9106 },
  LY: { lat: 32.8872, lng: 13.1913 },
  DZ: { lat: 36.7538, lng: 3.0588 },
};
const CAR_KEYS: readonly string[] = ['economy', 'comfort', 'vip', 'hatchback', 'suv', 'family', 'van', 'city_taxi', 'women'];
const HERO = 132;
const KNOB = 48;

/** صورةُ إعلان المشرف من الخادم — بابُها في التطبيق الحاليّ */
const bannerImage = (bannerId: string) => api.blob(`/storefront/banners/${bannerId}/image`);

function carOf(category: string | undefined): CarKey {
  return (category !== undefined && CAR_KEYS.includes(category) ? category : 'comfort') as CarKey;
}

/** ساعاتُ الاتّصال برقمٍ عشريٍّ واحد — «4.5» */
function hoursOf(minutes: number): string {
  const hours = Math.round((minutes / 60) * 10) / 10;
  return digits(Number.isInteger(hours) ? String(hours) : hours.toFixed(1));
}

export function CaptainHome({ active, onOpen }: { active: boolean; onOpen: (target: HomeTarget) => void }) {
  const ui = useUi();
  const app = useAppState();
  const appearance = useAppearance();
  const { profile } = useDriver();
  const home = useCaptainHome();
  const clearance = useBarClearance();
  const { width } = useWindowDimensions();
  const contentWidth = width - space.page * 2;

  const { online, connecting, offer, position } = home;
  const job = home.ride;
  const live = online || connecting;
  /** الحالاتُ الخمس — والطلبُ يعلو المتّصل، والرحلةُ تعلو الطلب */
  const phase: 'off' | 'on' | 'req' | 'acc' = job ? 'acc' : offer ? 'req' : live ? 'on' : 'off';
  const hasJob = phase === 'req' || phase === 'acc';

  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (phase !== 'off') setAsking(false);
  }, [phase]);

  // ——— البطلُ يُطوى حين يصل طلبٌ (`.fold` في اللوحة): الطريقُ والبطاقةُ أولى بالمكان
  const fold = useRef(new Animated.Value(hasJob ? 0 : 1)).current;
  useEffect(() => {
    Animated.timing(fold, { toValue: hasJob ? 0 : 1, duration: motion.slow, easing: Easing.bezier(...motion.ease), useNativeDriver: false }).start();
  }, [fold, hasJob]);

  // ——— السيّارةُ تدخل من طرفها مرّةً (`k1in`)
  const carIn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(carIn, { toValue: 1, duration: 900, easing: Easing.bezier(...motion.ease), useNativeDriver: true }).start();
  }, [carIn]);

  const vehicle = profile?.vehicles[0] ?? null;
  const car = carOf(vehicle?.category);
  const country = app.user?.country_code;
  const center = position ?? (country ? DEFAULT_CENTER[country] : undefined) ?? DEFAULT_CENTER.JO;

  const earnings = home.earnings;
  const currency = earnings?.currency ?? app.country?.currency ?? null;
  const initial = (app.user?.name ?? '').trim().charAt(0);

  // ——— البلاطات: الثلاثُ الثابتة، والرابعةُ خدماتُ المشرف الحيّة (المطفأُ و«قريباً» لا يُرسمان) — وإلا مستواه حيث البرنامجُ مشتعل
  const services = useMemo(() => (home.storefront?.tiles ?? []).filter((tile) => tile.status === 'active'), [home.storefront]);
  const [allServices, setAllServices] = useState(false);
  const subscription = home.subscription;
  const subscriptionLine = !subscription
    ? null
    : subscription.ambassador
      ? ui.pick('دائم', 'Permanent')
      : home.covered
        ? ui.pick(`يتبقّى ${countOf(subscription.days_remaining, DAYS)}`, `${subscription.days_remaining} j restants`)
        : ui.pick('غير مشترك', 'Sans abonnement');
  // صورُ البلاطات المجسّمةُ التي في اللوحة: الأرباح · الاشتراك (بطاقات) · المركبة · خدماتي (صندوق)
  const tiles: { key: string; art: ServiceArt | null; name: string; line: string | null; onPress: () => void }[] = [
    {
      key: 'earnings',
      art: 'earnings',
      name: ui.pick('الأرباح', 'Gains'),
      line: earnings ? ui.pick(`محصّل نقداً ${formatAmount(earnings.directly_collected, earnings.currency)}`, `Espèces ${formatAmount(earnings.directly_collected, earnings.currency)}`) : null,
      onPress: () => onOpen({ kind: 'earnings' }),
    },
    {
      key: 'subscription',
      art: 'packages',
      name: ui.pick('الاشتراك', 'Abonnement'),
      line: subscriptionLine,
      onPress: () => onOpen({ kind: 'subscription' }),
    },
    {
      key: 'vehicle',
      art: 'vehicle',
      name: ui.pick('المركبة', 'Véhicule'),
      line: vehicle ? `${CATEGORY_LABEL[vehicle.category] ?? vehicle.category} · ${vehicle.color}` : null,
      onPress: () => onOpen({ kind: 'vehicle' }),
    },
  ];
  if (services.length > 0) {
    tiles.push({
      key: 'services',
      art: 'parcel',
      name: ui.pick('خدماتي', 'Mes services'),
      line: ui.pick(services.length === 1 ? 'خدمة واحدة' : services.length === 2 ? 'خدمتان' : `${services.length} خدمات`, `${services.length} service${services.length > 1 ? 's' : ''}`),
      onPress: () => setAllServices(true),
    });
  } else if (home.progress?.enabled) {
    tiles.push({
      key: 'level',
      art: null,
      name: ui.pick('المستوى', 'Niveau'),
      line: ui.pick(`المستوى ${home.progress.level}`, `Niveau ${home.progress.level}`),
      onPress: () => onOpen({ kind: 'level' }),
    });
  }

  // ——— ما يُرسم على الخريطة: طريقُ العرض ثمّ طريقُ الاقتراب، ودبّوسُ الراكب
  const route: Approach | null = phase === 'req' ? home.offerRoute : phase === 'acc' ? home.approach : null;
  const pickup = phase === 'req' ? offer?.ride.pickup : phase === 'acc' && job?.status === 'accepted' ? job.pickup : null;
  const pin = pickup ? { at: [pickup.lng, pickup.lat] as const, label: ui.pick('الراكب', 'Client') } : null;

  const statusLabel = online ? ui.pick('متّصل', 'En ligne') : connecting ? ui.pick('جارٍ الاتصال…', 'Connexion…') : ui.pick('غير متّصل', 'Hors ligne');
  const liveLine =
    phase === 'acc' && job
      ? job.status === 'accepted'
        ? ui.pick('في الطريق إلى الراكب', 'En route vers le client')
        : RIDE_STATUS_LABEL[job.status]
      : phase === 'req'
        ? home.offerRoute
          ? ui.pick(`الراكب على بُعد ${countOf(home.offerRoute.minutes, MINUTES, true)}`, `Client à ${home.offerRoute.minutes} min`)
          : ui.pick('طلب جديد', 'Nouvelle demande')
        : connecting && !online
          ? ui.pick('جارٍ الاتصال…', 'Connexion…')
          : position
            ? ui.pick('تستقبل الطلبات الآن', 'Vous recevez des demandes')
            : ui.pick('بانتظار إشارة الموقع…', 'En attente du GPS…');

  const [refreshing, setRefreshing] = useState(false);
  const refresh = () => {
    setRefreshing(true);
    void home.reload().finally(() => setRefreshing(false));
  };

  const begin = async () => {
    setAsking(false);
    if (!home.covered) {
      onOpen({ kind: 'subscription' });
      return;
    }
    await home.start();
  };

  const navigate = (ride: Ride) => {
    const target = targetFor(ride);
    if (!target) return;
    // الروابطُ بترتيب التطبيق الحاليّ (`lib/external-maps`): تطبيقُ الملاحة المختار، ثمّ خرائطُ الويب
    const links = linksFor(target);
    void (async () => {
      for (const url of links) {
        try {
          await Linking.openURL(url);
          return;
        } catch {
          // لا تطبيقَ يفتحه — يُجرَّب التالي
        }
      }
    })();
  };

  const headChip = ui.scheme === 'dark' ? 'rgba(0,0,0,0.28)' : 'rgba(20,22,26,0.14)';
  const chipInk = ui.scheme === 'dark' ? '#0E0F12' : INK;
  const duoBig = phase !== 'off';
  const showAds = phase === 'off' && (home.loading || (home.storefront?.banners.length ?? 0) > 0);

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-home">
      <OrangeHeader testID="home-header">
        <View style={styles.top}>
          <Wordmark />
          <View
            style={[
              styles.status,
              online
                ? { backgroundColor: chipInk, elevation: elevation.card }
                : { backgroundColor: ui.scheme === 'dark' ? 'rgba(0,0,0,0.2)' : 'rgba(20,22,26,0.08)', borderWidth: 1.5, borderColor: ui.scheme === 'dark' ? 'rgba(255,243,234,0.5)' : 'rgba(20,22,26,0.5)' },
            ]}
            accessibilityRole="text"
            testID="home-status"
          >
            {/* القرارُ الثامن: «متّصل» حبّةٌ سوداءُ مصمتةٌ بنقطةٍ خضراء، و«غير متّصل» حبّةٌ مفرَّغةٌ بحلقةٍ فارغة — يُرى الفرقُ من نظرة */}
            <View
              style={[
                styles.statusDot,
                online ? { backgroundColor: GREEN } : { borderWidth: 2, borderColor: ui.scheme === 'dark' ? 'rgba(255,243,234,0.8)' : 'rgba(20,22,26,0.7)' },
              ]}
            />
            <Txt color={online ? '#FFFFFF' : ui.c.onHeader} numberOfLines={1} style={styles.statusText}>
              {statusLabel}
            </Txt>
          </View>
          <View style={styles.grow} />
          <Press
            testID="home-theme"
            onPress={appearance.toggle}
            label={appearance.dark ? ui.pick('المظهر الفاتح', 'Thème clair') : ui.pick('المظهر الداكن', 'Thème sombre')}
            style={[styles.headButton, { backgroundColor: headChip }]}
          >
            <LineIcon name={appearance.dark ? 'sun' : 'moon'} size={19} color={ui.c.onHeader} />
          </Press>
          <Press
            testID="home-bell"
            onPress={() => onOpen({ kind: 'notifications' })}
            label={home.unread > 0 ? ui.pick(`الإشعارات، ${home.unread} غير مقروءة`, `Notifications, ${home.unread} non lues`) : ui.pick('الإشعارات', 'Notifications')}
            style={[styles.headButton, { backgroundColor: headChip }]}
          >
            <LineIcon name="bell" size={19} color={ui.c.onHeader} />
            {home.unread > 0 ? <View style={[styles.unread, { backgroundColor: ui.c.headerInk, borderColor: ui.c.header[1] }]} testID="home-bell-dot" /> : null}
          </Press>
          <Press
            testID="home-me"
            onPress={() => onOpen({ kind: 'account' })}
            label={ui.pick('حسابي', 'Mon compte')}
            style={[styles.headButton, { backgroundColor: chipInk, elevation: elevation.card }]}
          >
            <Txt color="#FF7A45" style={styles.initial}>
              {initial}
            </Txt>
          </Press>
        </View>

        <Animated.View
          style={{ height: fold.interpolate({ inputRange: [0, 1], outputRange: [0, HERO] }), opacity: fold, overflow: 'hidden' }}
          pointerEvents={hasJob ? 'none' : 'auto'}
        >
          <View style={styles.hero}>
            <View style={styles.heroText}>
              <Txt color={ui.c.onHeader} style={styles.heroLabel}>
                {ui.pick('صافي اليوم', 'Net du jour')}
              </Txt>
              {earnings ? (
                <View style={styles.heroNumber} testID="home-net">
                  <Txt color={ui.c.onHeader} style={styles.heroNum} numberOfLines={1} adjustsFontSizeToFit>
                    {formatAmount(earnings.earned, earnings.currency)}
                  </Txt>
                  <Txt color={ui.c.onHeader} style={styles.heroCur}>
                    {currencyLabel(currency)}
                  </Txt>
                </View>
              ) : (
                <Skeleton height={44} width={150} />
              )}
              {earnings ? (
                <View style={styles.heroChips}>
                  <View style={[styles.heroChip, { backgroundColor: chipInk }]} testID="home-rides">
                    <Txt color="#FFFFFF" style={styles.heroChipText}>
                      {earnings.completed_rides === 0
                        ? ui.pick('لا رحلات بعد', 'Aucune course')
                        : ui.pick(countOf(earnings.completed_rides, RIDES), `${earnings.completed_rides} course${earnings.completed_rides > 1 ? 's' : ''}`)}
                    </Txt>
                  </View>
                  {/* ساعاتُ الاتّصال حيث يقيسها الخادم (`work_hours_enabled`) — وغيابُها «لم يُقَس» فلا يُرسم صفر */}
                  {typeof earnings.online_minutes === 'number' ? (
                    <View style={[styles.heroChip, { backgroundColor: chipInk }]} testID="home-hours">
                      <Txt color="#FFFFFF" style={styles.heroChipText}>
                        {ui.pick(`${hoursOf(earnings.online_minutes)} ساعة`, `${hoursOf(earnings.online_minutes)} h`)}
                      </Txt>
                    </View>
                  ) : null}
                </View>
              ) : null}
            </View>
            <Animated.View
              // صورةٌ للزينة: لا تأخذ لمسةً من زرٍّ تحتها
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
                style={[styles.carImage, ui.direction === 'rtl' ? styles.flip : null]}
                resizeMode="contain"
                accessibilityIgnoresInvertColors
              />
            </Animated.View>
          </View>
        </Animated.View>
        {/* مكانُ نصف شريط البدء الذي يتدلّى من حافّة الرأس */}
        <View style={styles.underlap} />
      </OrangeHeader>

      <PowerBar
        phase={phase}
        asking={asking}
        covered={home.covered}
        known={home.subscription !== null}
        liveLine={liveLine}
        onAsk={() => {
          if (!home.covered) onOpen({ kind: 'subscription' });
          else setAsking(true);
        }}
        onNo={() => setAsking(false)}
        onYes={begin}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingBottom: clearance }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={ui.c.accent} colors={[ui.c.accent]} progressViewOffset={30} />}
      >
        {home.offline ? <OfflineBanner testID="home-offline" onRetry={home.reload} /> : null}

        {home.locationDenied ? (
          <View style={[styles.notice, { backgroundColor: ui.c.warningSoft }]} testID="home-location-off">
            <LineIcon name="locate" size={20} color={ui.c.warning} />
            <Txt v="label" color={ui.c.text} style={styles.noticeText}>
              {tr('بغيره لا تصلك طلبات: التوزيع يبحث عن أقرب كابتن إلى نقطة الانطلاق.')}
            </Txt>
            <Button
              testID="home-location-allow"
              size="sm"
              kind="primary"
              label={tr('اسمح بالموقع')}
              onPress={async () => {
                // يُسأل النظامُ ثانيةً؛ ومن أجاب «لا تسأل ثانية» يُفتح له إعدادُ التطبيق — لا طريقَ غيره
                const started = await home.start();
                if (!started && home.covered) await Linking.openSettings().catch(() => undefined);
              }}
            />
          </View>
        ) : null}

        {home.error ? (
          <View style={[styles.notice, { backgroundColor: ui.c.dangerSoft }]} testID="home-error" accessibilityRole="alert">
            <LineIcon name="alert" size={20} color={ui.c.danger} />
            <Txt v="label" color={ui.c.text} style={styles.noticeText}>
              {home.error}
            </Txt>
          </View>
        ) : null}

        <View style={[styles.duo, duoBig ? styles.duoBig : null]}>
          <View style={[styles.mapCard, { backgroundColor: ui.c.sunken, elevation: elevation.card }]} testID="home-map">
            <LiveMap
              buildStyle={buildOpenStyle}
              center={[center.lng, center.lat]}
              cars={[]}
              me={position ? [position.lng, position.lat] : null}
              meCar={{ car, heading: null }}
              pulse={phase === 'on' && online}
              route={route?.points ?? null}
              pin={pin}
              still
            />
          </View>
          {!duoBig ? (
            <View style={styles.tiles} testID="home-tiles">
              {tiles.map((tile) => (
                <Press
                  key={tile.key}
                  testID={`home-tile-${tile.key}`}
                  onPress={tile.onPress}
                  label={tile.line ? `${tile.name}، ${tile.line}` : tile.name}
                  outerStyle={styles.tileOuter}
                  style={[styles.tile, { backgroundColor: ui.c.surface, borderColor: ui.scheme === 'dark' ? ui.c.line : 'transparent', elevation: elevation.card }]}
                >
                  {tile.art ? <Image source={SERVICE_ART[tile.art]} style={styles.tileArt} resizeMode="contain" accessibilityIgnoresInvertColors /> : <Glyph name="star" size={34} />}
                  <View style={styles.tileText}>
                    <Txt numberOfLines={1} style={styles.tileName}>
                      {tile.name}
                    </Txt>
                    {tile.line ? (
                      <Txt color={ui.c.muted} numberOfLines={1} style={styles.tileLine}>
                        {tile.line}
                      </Txt>
                    ) : home.loading ? (
                      <Skeleton height={11} width="70%" />
                    ) : null}
                  </View>
                </Press>
              ))}
            </View>
          ) : null}
        </View>

        {showAds ? (
          home.loading ? (
            <Skeleton height={adDeckHeight(contentWidth)} round={radius.card} />
          ) : home.storefront ? (
            <AdDeck
              banners={home.storefront.banners}
              width={contentWidth}
              active={active && phase === 'off'}
              loadImage={bannerImage}
              onOpen={(banner) => onOpen({ kind: 'banner', banner })}
            />
          ) : null
        ) : null}

        {phase === 'on' ? (
          <View style={styles.acts} testID="home-on-actions">
            {app.feature('map_road_reports') ? (
              <Press
                testID="home-report"
                onPress={() => onOpen({ kind: 'report' })}
                label={ui.pick('بلّغ عن الطريق', 'Signaler la route')}
                outerStyle={styles.actAlt}
                style={[styles.act, { backgroundColor: ui.c.surface, borderColor: ui.scheme === 'dark' ? ui.c.line : 'transparent', elevation: elevation.card }]}
              >
                <LineIcon name="alert" size={19} color={ui.c.accent} />
                <Txt numberOfLines={1} style={styles.actText}>
                  {ui.pick('بلّغ عن الطريق', 'Signaler')}
                </Txt>
              </Press>
            ) : null}
            {/* القرارُ الثامن: لا سطحَ أبيضَ ساطعاً أمام الكابتن ليلاً — زرُّ الإيقاف في الداكن سطحٌ مرفوعٌ بحلقةٍ فاتحة */}
            <Press
              testID="home-stop"
              onPress={home.stop}
              label={ui.pick('أوقف الاستقبال', 'Arrêter')}
              outerStyle={styles.actPri}
              style={[
                styles.act,
                ui.scheme === 'dark'
                  ? { backgroundColor: '#2B2E35', borderColor: 'rgba(255,255,255,0.24)', borderWidth: 1.5 }
                  : { backgroundColor: ui.c.text, borderColor: 'transparent', elevation: elevation.raised },
              ]}
            >
              <LineIcon name="power" size={19} color={ui.scheme === 'dark' ? '#FFFFFF' : ui.c.bg} />
              <Txt color={ui.scheme === 'dark' ? '#FFFFFF' : ui.c.bg} numberOfLines={1} style={styles.actText}>
                {ui.pick('أوقف الاستقبال', 'Arrêter la réception')}
              </Txt>
            </Press>
          </View>
        ) : null}

        {phase === 'req' && offer ? <RequestCard offer={offer} route={home.offerRoute} busy={home.busy} onAccept={home.accept} onDecline={home.decline} /> : null}

        {phase === 'acc' && job ? (
          <AcceptedCard
            ride={job}
            approach={home.approach}
            onNavigate={() => navigate(job)}
            onCall={() => onOpen({ kind: 'call' })}
            onMessage={() => onOpen({ kind: 'message' })}
          />
        ) : null}
      </ScrollView>

      <Sheet open={allServices} onClose={() => setAllServices(false)} title={ui.pick('خدماتي', 'Mes services')} testID="home-services-sheet">
        <View style={styles.sheetList}>
          {services.map((tile) => (
            <Press
              key={tile.id}
              testID={`sheet-service-${tile.key}`}
              onPress={() => {
                setAllServices(false);
                onOpen({ kind: 'service', tile });
              }}
              label={tile.subtitle ? `${tile.title}، ${tile.subtitle}` : tile.title}
              style={[styles.sheetRow, { backgroundColor: ui.c.sunken }]}
            >
              <View style={styles.tileText}>
                <Txt v="bodyStrong" numberOfLines={1}>
                  {tile.title}
                </Txt>
                {tile.subtitle ? (
                  <Txt v="label" color={ui.c.muted} numberOfLines={2}>
                    {tile.subtitle}
                  </Txt>
                ) : null}
              </View>
              <LineIcon name="forward" size={18} color={ui.c.muted} />
            </Press>
          ))}
        </View>
      </Sheet>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------- شريطُ البدء
interface PowerBarProps {
  phase: 'off' | 'on' | 'req' | 'acc';
  asking: boolean;
  covered: boolean;
  /** وصل جوابُ الاشتراك — قبله لا يُقال «يتطلب اشتراكاً» */
  known: boolean;
  liveLine: string;
  onAsk: () => void;
  onNo: () => void;
  onYes: () => void | Promise<void>;
}

/** الشريطُ الأسود المتدلّي من حافّة الرأس (`.pw`): يُسحب زرُّه إلى الطرف ليبدأ الاستقبال، أو يُلمس فيسأل — وحين يتّصل يقول حالَه */
function PowerBar({ phase, asking, covered, known, liveLine, onAsk, onNo, onYes }: PowerBarProps) {
  const ui = useUi();
  const rtl = ui.direction === 'rtl';
  const [track, setTrack] = useState(0);
  const pull = useRef(new Animated.Value(0)).current;
  const max = Math.max(0, track - KNOB - 12);
  const latest = useRef({ max, rtl, onAsk, onYes, covered });
  latest.current = { max, rtl, onAsk, onYes, covered };

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_event, gesture) => Math.abs(gesture.dx) > 6 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
        onPanResponderMove: (_event, gesture) => {
          const now = latest.current;
          const along = (now.rtl ? -1 : 1) * gesture.dx;
          pull.setValue(Math.min(now.max, Math.max(0, along)));
        },
        onPanResponderRelease: (_event, gesture) => {
          const now = latest.current;
          const along = (now.rtl ? -1 : 1) * gesture.dx;
          const back = () => Animated.timing(pull, { toValue: 0, duration: 400, easing: Easing.bezier(...motion.ease), useNativeDriver: true }).start();
          // لمسةٌ بلا سحب ⇒ سؤالُ التأكيد؛ وسحبٌ بلغ ثلاثةَ أرباع المسار ⇒ يبدأ
          if (Math.abs(gesture.dx) < 6 && Math.abs(gesture.dy) < 6) {
            back();
            now.onAsk();
            return;
          }
          if (now.covered && now.max > 0 && along >= now.max * 0.75) {
            Animated.timing(pull, { toValue: now.max, duration: 160, useNativeDriver: true }).start(() => {
              void Promise.resolve(now.onYes()).finally(back);
            });
            return;
          }
          back();
        },
        onPanResponderTerminate: () => {
          Animated.timing(pull, { toValue: 0, duration: 300, useNativeDriver: true }).start();
        },
      }),
    [pull],
  );

  const bar = [styles.power, { backgroundColor: ui.scheme === 'dark' ? '#1D2027' : INK, borderColor: ui.c.inkBorder, elevation: elevation.floating }];

  if (phase !== 'off') {
    return (
      <View style={styles.powerOuter}>
        <View style={bar} testID="home-live" accessibilityRole="text" accessibilityLiveRegion="polite">
          <View style={styles.liveRow}>
            <View style={[styles.liveDot, { backgroundColor: GREEN }]} />
            <Txt color="#FFFFFF" numberOfLines={1} style={styles.liveText}>
              {liveLine}
            </Txt>
          </View>
        </View>
      </View>
    );
  }

  if (asking) {
    return (
      <View style={styles.powerOuter}>
        <View style={bar} testID="home-ask" accessibilityRole="alert">
          <View style={styles.askRow}>
            <Press testID="home-ask-no" onPress={onNo} label={ui.pick('إلغاء', 'Annuler')} style={styles.askNo}>
              <LineIcon name="close" size={20} color="#FFFFFF" />
            </Press>
            <Txt color="#FFFFFF" numberOfLines={1} adjustsFontSizeToFit style={styles.askText}>
              {ui.pick('تبدأ الاستقبال الآن؟', 'Commencer maintenant ?')}
            </Txt>
            <Press testID="home-ask-yes" onPress={onYes} label={ui.pick('نعم، ابدأ', 'Oui, commencer')} style={styles.askYes}>
              <Txt color={INK} numberOfLines={1} style={styles.askYesText}>
                {ui.pick('نعم، ابدأ', 'Oui')}
              </Txt>
            </Press>
          </View>
        </View>
      </View>
    );
  }

  const blocked = known && !covered;
  return (
    <View style={styles.powerOuter}>
      <View
        style={bar}
        testID="home-start"
        onLayout={(event) => setTrack(event.nativeEvent.layout.width)}
        accessible
        accessibilityRole="button"
        accessibilityLabel={blocked ? tr('ابدأ الاستقبال — يتطلب اشتراكاً سارياً') : ui.pick('ابدأ الاستقبال', 'Commencer la réception')}
        accessibilityHint={blocked ? undefined : ui.pick('اضغط ثمّ أكّد', 'Appuyez puis confirmez')}
        onAccessibilityTap={onAsk}
        {...responder.panHandlers}
      >
        <View style={styles.slideText} pointerEvents="none">
          {blocked ? (
            <Txt color="#FFFFFF" numberOfLines={1} adjustsFontSizeToFit style={styles.slideMain}>
              {tr('ابدأ الاستقبال — يتطلب اشتراكاً سارياً')}
            </Txt>
          ) : (
            <>
              <View style={styles.slideLine}>
                <Txt color="#FFFFFF" numberOfLines={1} style={styles.slideMain}>
                  {ui.pick('اسحب لتبدأ الاستقبال', 'Glissez pour commencer')}
                </Txt>
                <LineIcon name="chevrons" size={18} color="rgba(255,255,255,0.6)" />
              </View>
              <Txt color="rgba(255,255,255,0.74)" numberOfLines={1} style={styles.slideSub}>
                {ui.pick('أو اضغط ثمّ أكّد', 'ou appuyez puis confirmez')}
              </Txt>
            </>
          )}
        </View>
        <Animated.View
          pointerEvents="none"
          style={[styles.knob, { transform: [{ translateX: pull.interpolate({ inputRange: [0, Math.max(1, max)], outputRange: [0, (rtl ? -1 : 1) * Math.max(1, max)] }) }] }]}
        >
          <LineIcon name="power" size={22} color={INK} />
        </Animated.View>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------- بطاقةُ الطلب
/** سطحُ البطاقتَين الداكن: تدرّجُ الحبر وتوهّجٌ برتقاليٌّ عند طرفه (`.rqb`) */
function InkSurface({ id }: { id: string }) {
  const ui = useUi();
  return (
    <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 100 100">
      <Defs>
        <LinearGradient id={`${id}-ink`} x1="0.15" y1="0" x2="0.85" y2="1">
          <Stop offset="0" stopColor={ui.c.ink} />
          <Stop offset="1" stopColor={ui.c.inkDeep} />
        </LinearGradient>
        <RadialGradient id={`${id}-glow`} cx={ui.direction === 'rtl' ? 8 : 92} cy={30} rx={46} ry={80} fx={ui.direction === 'rtl' ? 8 : 92} fy={30} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={ORANGE} stopOpacity="0.5" />
          <Stop offset="1" stopColor={ORANGE} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width="100" height="100" fill={`url(#${id}-ink)`} />
      <Rect x="0" y="0" width="100" height="100" fill={`url(#${id}-glow)`} />
    </Svg>
  );
}

interface RequestProps {
  offer: Offer;
  route: Approach | null;
  busy: boolean;
  onAccept: () => void | Promise<void>;
  onDecline: () => void | Promise<void>;
}

function RequestCard({ offer, route, busy, onAccept, onDecline }: RequestProps) {
  const ui = useUi();
  const { ride } = offer;

  // ——— عدّادُ المهلة: شريطٌ ينكمش من لحظة الوصول إلى `expiresAt` — منها يُحسب فلا ينجرف مع إعادة الرسم
  const left = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const remaining = Math.max(0, offer.expiresAt - Date.now());
    const total = Math.max(1, offer.totalSeconds * 1000);
    left.setValue(Math.min(1, remaining / total));
    const run = Animated.timing(left, { toValue: 0, duration: remaining, easing: Easing.linear, useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [left, offer.expiresAt, offer.totalSeconds]);

  const km = digits(offer.distanceKm.toFixed(1));
  // ما يُقرأ **قبل** القبول — شاراتُ البطاقة الحاليّة بنصوصها: وصفُ الطلب لا هويّةُ صاحبه
  const stops = (ride.stops ?? []).length;
  const badges: string[] = [];
  if (ride.gender_preference !== 'any') badges.push(tr('طلب نسائي'));
  if (Number(ride.share_discount_percent) > 0) badges.push(tr('مشتركة — قد ينضم راكب ثانٍ'));
  if (ride.scheduled_for) badges.push(`${tr('محجوزة —')} ${bookedTime(ride.scheduled_for)}`);
  if (stops > 0) badges.push(stops === 1 ? tr('محطة وسيطة واحدة') : tr('{0} محطات وسيطة', { 0: digits(String(stops)) }));
  if (Number(ride.carried_cancellation_fee ?? 0) > 0) {
    badges.push(`${tr('تحمل')} ${formatAmount(ride.carried_cancellation_fee ?? '0', ride.currency)} ${currencyLabel(ride.currency)} ${tr('لكابتنٍ آخر')}`);
  }
  // طريقةُ الدفع كما أرسلها الخادم مع الطلب — و`null` حين لم تُرسل: **لا تُخترع**
  const method = ride.payment_method_hint ? METHOD_LABEL[ride.payment_method_hint] : null;
  const toPickup = route
    ? ui.pick(`${digits(String(route.minutes))} د · ${km} كم إليك`, `${route.minutes} min · ${km} km`)
    : ui.pick(`${km} كم إليك`, `à ${km} km`);
  const trip = ui.pick(
    `${digits(Number(ride.distance_km).toFixed(1))} كم · ${digits(String(Math.max(1, Math.round(Number(ride.duration_min)))))} د`,
    `${Number(ride.distance_km).toFixed(1)} km · ${Math.max(1, Math.round(Number(ride.duration_min)))} min`,
  );

  return (
    <View style={[styles.card, { elevation: elevation.raised, borderColor: ui.c.inkBorder }]} testID="home-request" accessibilityRole="alert">
      <InkSurface id="taxo-request" />
      <View style={styles.countdown}>
        <Animated.View style={[styles.countdownFill, { transform: [{ scaleX: left }], transformOrigin: ui.direction === 'rtl' ? 'right' : 'left' }]} />
      </View>

      <View style={styles.ticket}>
        <View style={styles.ticketMain}>
          <View style={styles.requestHead}>
            <View style={styles.newChip}>
              <Txt color={INK} style={styles.newText}>
                {ui.pick('طلب جديد', 'Nouvelle')}
              </Txt>
            </View>
            <Txt color="rgba(255,255,255,0.74)" numberOfLines={1} style={styles.requestMeta} testID="request-category">
              {CATEGORY_LABEL[ride.vehicle_category] ?? ride.vehicle_category}
            </Txt>
          </View>
          <View style={styles.requestRoute}>
            <View style={styles.routeRail}>
              <View style={styles.railFrom} />
              <View style={styles.railLine} />
              <View style={styles.railTo} />
            </View>
            <View style={styles.routeText}>
              <View>
                <Txt color="#FFFFFF" numberOfLines={1} style={styles.routeName} testID="request-pickup">
                  {ride.pickup_address ?? tr('نقطة الانطلاق')}
                </Txt>
                <Txt color="rgba(255,255,255,0.72)" numberOfLines={1} style={styles.routeSub}>
                  {toPickup}
                </Txt>
              </View>
              <View>
                <Txt color="#FFFFFF" numberOfLines={1} style={styles.routeName} testID="request-dropoff">
                  {ride.dropoff_address ?? tr('الوجهة')}
                </Txt>
                <Txt color="rgba(255,255,255,0.72)" numberOfLines={1} style={styles.routeSub}>
                  {trip}
                </Txt>
              </View>
            </View>
          </View>
        </View>
        <View style={styles.stub}>
          <Txt color="#FFFFFF" numberOfLines={1} adjustsFontSizeToFit style={styles.stubNum} testID="request-fare">
            {formatAmount(ride.estimated_fare, ride.currency)}
          </Txt>
          <Txt color="rgba(255,255,255,0.8)" style={styles.stubCur}>
            {currencyLabel(ride.currency)}
          </Txt>
          {method ? (
            <View style={styles.cash}>
              <Txt color="#FFFFFF" numberOfLines={1} style={styles.cashText}>
                {method}
              </Txt>
            </View>
          ) : null}
        </View>
      </View>

      {badges.length > 0 ? (
        <View style={styles.badges} testID="request-badges">
          {badges.map((badge) => (
            <View key={badge} style={styles.badge}>
              <Txt color="#FFFFFF" numberOfLines={1} style={styles.cashText}>
                {badge}
              </Txt>
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.requestActions}>
        <Press testID="request-decline" onPress={busy ? undefined : onDecline} disabled={busy} label={tr('رفض')} style={styles.decline}>
          <Txt color="#FFFFFF" style={styles.declineText}>
            {ui.pick('ارفض', 'Refuser')}
          </Txt>
        </Press>
        <Press testID="request-accept" onPress={busy ? undefined : onAccept} disabled={busy} label={tr('قبول')} outerStyle={styles.grow} style={styles.accept}>
          <Txt color={INK} style={styles.acceptText}>
            {ui.pick('اقبل', 'Accepter')}
          </Txt>
        </Press>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------- بطاقةُ «قبلت الطلب»
interface AcceptedProps {
  ride: Ride;
  approach: Approach | null;
  onNavigate: () => void;
  onCall: () => void;
  onMessage: () => void;
}

function AcceptedCard({ ride, approach, onNavigate, onCall, onMessage }: AcceptedProps) {
  const ui = useUi();
  const heading = ride.status === 'accepted';
  const title = heading ? (ride.pickup_address ?? tr('نقطة الانطلاق')) : (ride.dropoff_address ?? tr('الوجهة'));
  const sub = heading && approach ? ui.pick(`${digits(approach.km.toFixed(1))} كم إليه`, `à ${approach.km.toFixed(1)} km`) : null;

  // ——— شريطُ التقدّم: يمتلئ بقدر ما مضى من دقائق الطريق المقدَّرة — تقديرٌ بصريٌّ لا قياس، ويقف عند أربعة أخماسه حتى يصل
  const progress = useRef(new Animated.Value(0)).current;
  const minutes = approach?.minutes ?? null;
  useEffect(() => {
    if (!heading || minutes === null) return undefined;
    progress.setValue(0);
    const run = Animated.timing(progress, { toValue: 0.8, duration: minutes * 60_000, easing: Easing.linear, useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [heading, minutes, progress, ride.id]);

  return (
    <View style={[styles.card, { elevation: elevation.raised, borderColor: ui.c.inkBorder }]} testID="home-accepted">
      <InkSurface id="taxo-accepted" />
      <View style={styles.acceptedHead}>
        <View style={styles.acceptedText}>
          <Txt color="#FF8A5C" numberOfLines={1} style={styles.acceptedLabel}>
            {heading ? ui.pick('قبلت الطلب', 'Demande acceptée') : RIDE_STATUS_LABEL[ride.status]}
          </Txt>
          <Txt color="#FFFFFF" numberOfLines={1} style={styles.acceptedTitle} testID="accepted-address">
            {title}
          </Txt>
          {sub ? (
            <Txt color="rgba(255,255,255,0.72)" numberOfLines={1} style={styles.routeSub}>
              {sub}
            </Txt>
          ) : null}
        </View>
        {heading && minutes !== null ? (
          <View style={styles.eta} testID="accepted-eta">
            <Txt color={INK} style={styles.etaNum}>
              {digits(String(minutes))}
            </Txt>
            <Txt color={INK} style={styles.etaUnit}>
              {ui.pick(minutes > 10 ? 'دقيقة' : 'دقائق', 'min')}
            </Txt>
          </View>
        ) : null}
      </View>

      {heading && minutes !== null ? (
        <View style={styles.trackWrap}>
          <View style={styles.track}>
            <Animated.View style={[styles.trackFill, { transform: [{ scaleX: progress }], transformOrigin: ui.direction === 'rtl' ? 'right' : 'left' }]} />
          </View>
          <View style={styles.trackEnd} />
        </View>
      ) : null}

      <View style={styles.three}>
        <Press testID="accepted-nav" onPress={onNavigate} label={ui.pick('الملاحة', 'Navigation')} outerStyle={styles.grow} style={[styles.threeButton, { backgroundColor: ORANGE }]}>
          <LineIcon name="nav" size={17} color={INK} />
          <Txt color={INK} numberOfLines={1} style={styles.threeText}>
            {ui.pick('الملاحة', 'Naviguer')}
          </Txt>
        </Press>
        <Press testID="accepted-call" onPress={onCall} label={ui.pick('اتصال', 'Appeler')} outerStyle={styles.grow} style={styles.threeButton}>
          <Txt color="#FFFFFF" numberOfLines={1} style={styles.threeText}>
            {ui.pick('اتصال', 'Appeler')}
          </Txt>
        </Press>
        <Press testID="accepted-message" onPress={onMessage} label={ui.pick('رسالة', 'Message')} outerStyle={styles.grow} style={styles.threeButton}>
          <Txt color="#FFFFFF" numberOfLines={1} style={styles.threeText}>
            {ui.pick('رسالة', 'Message')}
          </Txt>
        </Press>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1 },
  flip: { transform: [{ scaleX: -1 }] },
  top: { height: 44, flexDirection: 'row', alignItems: 'center', gap: space.md },
  // `.stt{height:34;radius:17;font:13/700}`
  status: { height: 34, paddingHorizontal: 12, borderRadius: 17, flexDirection: 'row', alignItems: 'center', gap: 7 },
  statusDot: { width: 10, height: 10, borderRadius: 5 },
  statusText: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18 },
  headButton: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  unread: { position: 'absolute', top: 9, end: 10, width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
  initial: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22 },
  hero: { height: HERO, justifyContent: 'center' },
  heroText: { maxWidth: '58%', alignItems: 'flex-start', zIndex: 2 },
  // القرارُ الثامن: النصُّ الصغير فوق البرتقاليّ بحبرٍ كاملٍ وخطٍّ أثقل ليُقرأ تحت الشمس
  heroLabel: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 19 },
  heroNumber: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  heroNum: { fontFamily: fonts.num, fontSize: 36, lineHeight: 46, letterSpacing: -0.3 },
  heroCur: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20 },
  heroChips: { flexDirection: 'row', gap: 6, marginTop: 6 },
  heroChip: { height: 26, paddingHorizontal: 10, borderRadius: 13, justifyContent: 'center' },
  heroChipText: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 17 },
  heroCar: { position: 'absolute', end: -6, bottom: 14, width: '50%' },
  carImage: { width: '100%', height: 96 },
  underlap: { height: 30 },
  // `.pw{margin:-30px 14px -30px;height:60;radius:30}`
  powerOuter: { marginTop: -30, marginHorizontal: space.page, zIndex: 5 },
  power: { height: 60, borderRadius: 30, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', justifyContent: 'center' },
  knob: { position: 'absolute', top: 6, start: 6, width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: ORANGE, alignItems: 'center', justifyContent: 'center', elevation: 4 },
  slideText: { alignItems: 'center', justifyContent: 'center', paddingStart: 60, paddingEnd: 16 },
  slideLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  slideMain: { fontFamily: fonts.bold, fontSize: 15.5, lineHeight: 21 },
  slideSub: { fontFamily: fonts.semibold, fontSize: 11.5, lineHeight: 16 },
  askRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 6 },
  askNo: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.13)', alignItems: 'center', justifyContent: 'center' },
  askText: { flex: 1, fontFamily: fonts.bold, fontSize: 14.5, lineHeight: 20, textAlign: 'center' },
  askYes: { height: 48, paddingHorizontal: 18, borderRadius: 24, backgroundColor: ORANGE, alignItems: 'center', justifyContent: 'center', elevation: 4 },
  askYesText: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 21 },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingStart: 20, paddingEnd: 14 },
  liveDot: { width: 10, height: 10, borderRadius: 5 },
  liveText: { flex: 1, fontFamily: fonts.bold, fontSize: 15, lineHeight: 21 },
  scroll: { flex: 1 },
  // **الشاشةُ تملأ طولَها كاللوحة** (`.sc` عمودٌ مرن): الخريطةُ تأخذ ما يفضل، ولا تمريرَ حيث يتّسع
  // قِيس على S21 (2075): `30 + 12` ترك فراغاً ٤٢ تحت شريط البدء، وفي اللوحة ١٦ — الشريطُ خارج هذا الصندوق فلا يُحسب تدلّيه هنا
  content: { flexGrow: 1, paddingHorizontal: space.page, paddingTop: 16, gap: space.lg },
  notice: { borderRadius: radius.field, padding: space.lg, flexDirection: 'row', alignItems: 'center', gap: space.md },
  noticeText: { flex: 1 },
  // `.duo{flex:1 0 120px;grid:1fr 1fr;gap:10}` — وفي الحالات الحيّة الخريطةُ وحدَها
  duo: { flexGrow: 1, flexBasis: 236, minHeight: 200, flexDirection: 'row', gap: 10 },
  duoBig: { flexBasis: 150, minHeight: 138 },
  mapCard: { flex: 1, borderRadius: radius.card, overflow: 'hidden' },
  tiles: { flex: 1, gap: space.md },
  tileOuter: { flex: 1 },
  // `.ur{radius:20;gap:8;padding-inline:8px 10px}`
  tile: { flex: 1, borderRadius: 20, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingStart: 8, paddingEnd: 10, borderWidth: StyleSheet.hairlineWidth },
  // `.ur img{width:38;height:38}`
  tileArt: { width: 38, height: 38 },
  tileText: { flex: 1, minWidth: 0 },
  tileName: { fontFamily: fonts.bold, fontSize: 13.5, lineHeight: 19 },
  tileLine: { fontFamily: fonts.semibold, fontSize: 11, lineHeight: 16 },
  // `.acts{grid:1fr 1.25fr;gap:8}` و`.b2{height:60;radius:21;font:14.5/700}`
  acts: { flexDirection: 'row', gap: space.md },
  actAlt: { flex: 1 },
  actPri: { flex: 1.25 },
  act: { height: 60, borderRadius: 21, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: space.md },
  actText: { fontFamily: fonts.bold, fontSize: 14.5, lineHeight: 20 },
  // `.rq{radius:30;padding:16px 14px 14px}`
  card: { borderRadius: 30, paddingTop: 16, paddingHorizontal: 14, paddingBottom: 14, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  countdown: { position: 'absolute', top: 0, left: 22, right: 22, height: 4, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, backgroundColor: 'rgba(255,255,255,0.16)', overflow: 'hidden' },
  countdownFill: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: ORANGE },
  ticket: { flexDirection: 'row' },
  ticketMain: { flex: 1, minWidth: 0, gap: space.md, paddingEnd: 12 },
  requestHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  newChip: { height: 26, paddingHorizontal: 11, borderRadius: 13, backgroundColor: ORANGE, justifyContent: 'center' },
  newText: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 17 },
  requestMeta: { flex: 1, fontFamily: fonts.semibold, fontSize: 12.5, lineHeight: 18 },
  requestRoute: { flexDirection: 'row', gap: 12, marginTop: 2 },
  routeRail: { alignItems: 'center', paddingVertical: 6 },
  railFrom: { width: 12, height: 12, borderRadius: 6, backgroundColor: ORANGE },
  railLine: { flex: 1, width: 2, backgroundColor: 'rgba(255,255,255,0.22)', marginVertical: 3 },
  railTo: { width: 12, height: 12, borderRadius: 3, backgroundColor: '#FFFFFF' },
  routeText: { flex: 1, minWidth: 0, gap: space.md },
  routeName: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 23 },
  routeSub: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17 },
  // `.stub{width:92;border-inline-start:2px dashed}`
  stub: { width: 92, alignItems: 'center', justifyContent: 'center', gap: 2, borderStartWidth: 2, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.26)', paddingStart: 6 },
  stubNum: { fontFamily: fonts.num, fontSize: 24, lineHeight: 32 },
  stubCur: { fontFamily: fonts.semibold, fontSize: 11.5, lineHeight: 16 },
  cash: { height: 28, paddingHorizontal: 11, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.13)', justifyContent: 'center', marginTop: 6 },
  cashText: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 17 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  badge: { height: 28, paddingHorizontal: 11, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.13)', justifyContent: 'center', maxWidth: '100%' },
  requestActions: { flexDirection: 'row', gap: space.md, marginTop: 12 },
  decline: { width: 104, height: 64, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  declineText: { fontFamily: fonts.bold, fontSize: 15.5, lineHeight: 22 },
  accept: { height: 64, borderRadius: 22, backgroundColor: ORANGE, alignItems: 'center', justifyContent: 'center' },
  acceptText: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 27 },
  acceptedHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  acceptedText: { flex: 1, minWidth: 0 },
  acceptedLabel: { fontFamily: fonts.bold, fontSize: 12.5, lineHeight: 18 },
  acceptedTitle: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 27 },
  // `.eta{66×62;radius:20}`
  eta: { width: 66, height: 62, borderRadius: 20, backgroundColor: ORANGE, alignItems: 'center', justifyContent: 'center', elevation: 4 },
  etaNum: { fontFamily: fonts.num, fontSize: 22, lineHeight: 28 },
  etaUnit: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 15 },
  trackWrap: { height: 30, marginTop: 10, justifyContent: 'center' },
  track: { marginHorizontal: 8, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' },
  trackFill: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: ORANGE },
  trackEnd: { position: 'absolute', end: 2, top: 8, width: 14, height: 14, borderRadius: 7, backgroundColor: '#FFFFFF', borderWidth: 3, borderColor: 'rgba(255,255,255,0.4)' },
  // `.b3{grid:3;gap:8}` و`.bt{height:54;radius:19}`
  three: { flexDirection: 'row', gap: space.md, marginTop: 12 },
  threeButton: { height: 54, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.12)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  threeText: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20 },
  sheetList: { gap: space.md, paddingBottom: space.md },
  sheetRow: { minHeight: 60, borderRadius: radius.field, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.xl, paddingVertical: space.md },
});
