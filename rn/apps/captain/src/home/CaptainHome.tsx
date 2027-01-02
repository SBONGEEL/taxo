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

import { type ComponentRef, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Easing, Image, Linking, PanResponder, Platform, RefreshControl, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { elevation, fonts, motion, ownEdges, radius, space, perfMark } from '@taxo/core';
import {
  AdDeck,
  Button,
  CITY_BELOW,
  type CarKey,
  CityScene,
  Field,
  Glyph,
  LineIcon,
  LiveMap,
  OfflineBanner,
  Dashes,
  InkSurface,
  OrangeHeader,
  SceneCarButton,
  PointsPill, Press,
  SERVICE_ART,
  type ServiceArt,
  Skeleton,
  Txt,
  HomeMark,
  dismissOpening,
  adDeckHeight,
  cityTextWidth,
  useBarClearance,
  useUi,
  GameIntro,
} from '@taxo/ui';

import { api } from '@/api/client';
import type { Coordinates, PromoBanner, Ride, ServiceTile } from '@/api/types';
import { DAYS, HOURS, MINUTES, RIDES, countOf } from '@/lib/arabic-count';
import { useDemandHigh } from '@/lib/attention';
import { useDriver } from '@/lib/driver';
import { AUTO_ACCEPT_KM, autoAcceptEnabled } from '@/lib/driving-prefs';
import { linksFor, targetFor } from '@/lib/external-maps';
import { tr } from '@/lib/i18n';
import { setBubbleDemand } from '@/lib/launcher';
import { buildOpenStyle } from '@/lib/open-map-style';
import { googleReviewAvailable, rateNow } from '@/lib/rate-prompt';
import { type Offer, isActive } from '@/lib/ride';
import { CATEGORY_LABEL, METHOD_LABEL, bookedTime } from '@/lib/rideFormat';
import { currencyLabel, digits, formatAmount } from '@/lib/utils';

import { useAppearance } from '../appearance';
import { ScheduledEntries } from '../scheduled/Entries';
import { useHomeServices } from '../services/Services';
import { useAppState } from '../state';
import { hoursLabel } from '../trip/Extras';
import { useNextTurn } from '../trip/Guidance';
import { useDemandDay, useMapOverlay } from '../map-overlay';
import { TripCard, tripPhaseTitle } from '../trip/TripCard';
import { Destination } from './Destination';
import { CommitmentCard } from './Commitment';
import { LaunchPartner } from './LaunchPartner';
import { CliqAliasCard, PermissionNotice } from './Notices';
import { RateCardHost } from './RateCard';
import { GiftRoadRow } from './GiftRoadRow';
import { PlaceSuggest } from './PlaceSuggest';
import { RoadReport } from './RoadReport';
import { FAR_KM, FAR_MINUTES, type Approach, type CaptainHomeData, useCaptainHome } from './useCaptainHome';
import { useColleagues } from './useColleagues';
import { useGiftRoad } from './useGiftRoad';
import { FullMap } from './FullMap';
import { useNativeLinks } from './useNativeLinks';

/** ما تفتحه الرئيسيّة — الغلافُ (`Shell`) يحسم أين يذهب كلٌّ */
export type HomeTarget =
  | { kind: 'earnings' | 'subscription' | 'vehicle' | 'level' | 'notifications' | 'account' | 'call' | 'emergency' | 'message' | 'services' }
  | { kind: 'path'; path: string; title: string }
  | { kind: 'service'; tile: ServiceTile }
  | { kind: 'banner'; banner: PromoBanner };

const INK = '#14161A';
const GREEN = '#2BD07F';
/** مركزٌ افتراضيّ حين لا موضعَ بعد — قيمُ `lib/geocode.ts` الحاليّ حرفاً */
const DEFAULT_CENTER: Record<string, Coordinates> = {
  JO: { lat: 31.9539, lng: 35.9106 },
  LY: { lat: 32.8872, lng: 13.1913 },
  DZ: { lat: 36.7538, lng: 3.0588 },
};
const CAR_KEYS: readonly string[] = ['economy', 'comfort', 'vip', 'hatchback', 'suv', 'family', 'van', 'city_taxi', 'women'];
/** نصُّ الرأس يكبر مع خطّ الهاتف إلى هذا الحدّ — فوقه يطول الرأسُ عن «المصغَّر» الذي اختاره المالك */
const HEAD_FONT_CAP = 1.25;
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

export function CaptainHome({
  active,
  onOpen,
  onFinished,
  strip,
  unreadMessages = 0,
  canCall = false,
  onPlay,
  intro = null,
  onFullMap,
}: {
  /** «العب بسيارتك» — بطاقةُ التعريف باللعبة، و`null` حين لا تظهر */
  intro?: { onPlay: () => void; onClose: () => void } | null;
  /** الخريطةُ الكاملة فُتحت أو أُغلقت — الشريطُ السفليُّ يغيب معها */
  onFullMap?: (open: boolean) => void;
  /** سيّارةُ الرأس تفتح لعبةَ القيادة — ولا تُمرَّر حيث المفتاحُ مطفأ أو له طلبٌ أو رحلة */
  onPlay?: () => void;
  /** أيُتاح الاتّصالُ بالراكب الآن؟ */
  canCall?: boolean;
  /** رسائلُ الراكب التي لم تُقرأ في الرحلة الجارية — عدّادٌ على زرّ «رسالة» */
  unreadMessages?: number;
  active: boolean;
  onOpen: (target: HomeTarget) => void;
  onFinished: (ride: Ride) => void;
  /** سطرُ «تأكيدٌ ينتظرك» — أوّلُ ما في الصفحة، فوق زرّ الاستقبال كما في الأصل؛ ولا يُرسم بلا شيءٍ ينتظر */
  strip?: ReactNode;
}) {
  const ui = useUi();
  const app = useAppState();
  const appearance = useAppearance();
  const { profile } = useDriver();
  const home = useCaptainHome(onFinished, active);
  useEffect(() => perfMark('home'), []);
  useEffect(() => {
    if (!home.loading) perfMark('home-data');
  }, [home.loading]);
  const clearance = useBarClearance();
  const { width, fontScale } = useWindowDimensions();
  const contentWidth = width - space.page * 2;
  // **الرأسُ المصغَّر «أضواء المدينة»** (قرارُ المالك ٢٥/١٢): سطرُ العنوان وشريحتاه، ثمّ الرقم — والمشهدُ عند طرف النهاية.
  // الطولُ يُحسب من تكبير خطّ الهاتف (إلى حدّه) فلا يُقصّ الرقمُ ولا يطول الرأسُ بلا حاجة
  const headScale = Math.min(Math.max(fontScale, 1), HEAD_FONT_CAP);
  const heroLabelHeight = Math.max(22, Math.ceil(20 * headScale));
  const heroNumHeight = Math.ceil(42 * headScale);
  const heroHeight = 6 + heroLabelHeight + 2 + heroNumHeight;

  const { online, connecting, reconnecting, offer, position } = home;
  const overlay = useMapOverlay(active);
  const [heatOn, setHeatOn] = useState(false);
  // «الطلب مرتفع حولك» — من عدِّ ما طُلب حوله، ومعه حرارةُ الفقاعة خلف مفتاحها
  const demandHigh = useDemandHigh(active && online && !isActive(home.ride));
  const bubbleHeat = app.feature('bubble_demand_heat');
  useEffect(() => setBubbleDemand(bubbleHeat ? demandHigh : null), [bubbleHeat, demandHigh]);
  // **الرحلةُ الجاريةُ وحدَها بطاقة** — رحلةٌ ألغاها الراكب تبقى في المزوِّد بحالها الأخيرة (كما في التطبيق الحاليّ: `tracking =
  // isActive(ride)`)، وقِيس على S21 (2076) أنّ رسمَها بطاقةً يُبقي «الملاحة · اتصال · رسالة» لرحلةٍ انتهت بلا مخرج
  const job = isActive(home.ride) ? home.ride : null;
  // **انقطع ونعيد وصلَه**: يبقى في حال الاستقبال ليُقال له ما يجري ويستطيعَ الإيقاف — ولا تُقال «متّصل» (SPEC §١٧١)
  const live = online || connecting || reconnecting;

  // **القبولُ التلقائيُّ للطلبات القريبة** (`screens/Home` §٦١-ط/٧): مطفأٌ افتراضاً · دون كيلومترٍ إلى الراكب · والتطبيقُ في المقدّمة وحدَه ·
  // وبالباب نفسِه الذي يضغطه الكابتن — مرّةً لكلِّ عرض. ومفتاحُه في «الإعدادات».
  const autoAccepted = useRef<string | null>(null);
  const acceptOffer = home.accept;
  useEffect(() => {
    if (!offer || !autoAcceptEnabled() || AppState.currentState !== 'active') return;
    if (!(offer.distanceKm < AUTO_ACCEPT_KM) || autoAccepted.current === offer.ride.id) return;
    autoAccepted.current = offer.ride.id;
    void acceptOffer();
    // العرضُ وحدَه يطلقه
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offer]);

  // ——— خبرُ الإلغاء: سطرٌ في شريط الحالة ستَّ ثوانٍ ثمّ يعود «تستقبل الطلبات الآن»
  const last: Ride | null = home.ride;
  const endedId = job === null && last?.status === 'cancelled_by_rider' ? last.id : null;
  const [cancelledNote, setCancelledNote] = useState(false);
  useEffect(() => {
    if (endedId === null) return undefined;
    setCancelledNote(true);
    const timer = setTimeout(() => setCancelledNote(false), 6_000);
    return () => clearTimeout(timer);
  }, [endedId]);
  /** الحالاتُ الخمس — والطلبُ يعلو المتّصل، والرحلةُ تعلو الطلب */
  const phase: 'off' | 'on' | 'req' | 'acc' = job ? 'acc' : offer ? 'req' : live ? 'on' : 'off';
  const hasJob = phase === 'req' || phase === 'acc';

  // الزرُّ العائمُ والودجاتُ والبلاطةُ والاختصاراتُ وإشعارُ «متّصل» — كما تربطها الرئيسيّةُ الحاليّة
  const lastRide = useNativeLinks({
    wanting: online || connecting || reconnecting,
    online,
    reconnecting,
    job,
    earnings: home.earnings,
    // إقلاعٌ باردٌ لم يصل اشتراكُه بعد: يُنتظر، وإلا فُتحت صفحةُ الاشتراك لمن اشتراكُه سارٍ
    onStart: () => (home.subscription === null ? setStartDue(true) : void begin()),
    onStop: home.stop,
    onEarnings: () => onOpen({ kind: 'path', path: '/wallet/earnings', title: ui.pick('الأرباح', 'Gains') }),
    onCall: () => onOpen({ kind: 'call' }),
    onChat: () => onOpen({ kind: 'message' }),
    onEmergency: () => onOpen({ kind: 'emergency' }),
    onSubscribe: () => onOpen({ kind: 'subscription' }),
    onPath: (path, title) => onOpen({ kind: 'path', path, title }),
    onLocationOff: () => setGpsOff(true),
  });

  const turn = useNextTurn(home.steps, position, home.thresholdM);

  const [reporting, setReporting] = useState(false);
  // طريقُ الهدية وعدّادُه — في الرئيسيّة الهادئة وحدَها: لا مع عرضٍ ولا في رحلة
  const gift = useGiftRoad(app.user?.id, active);
  const openGifts = () => onOpen({ kind: 'path', path: '/gift-points', title: ui.pick('نقاط الهدايا', 'Cadeaux') });
  /** موضعُه لحظةَ ضغط «أضف مكاناً» — يثبت وإن تحرّكت السيّارة */
  const [suggestAt, setSuggestAt] = useState<Coordinates | null>(null);
  const [asking, setAsking] = useState(false);
  /** «ابدأ» من خارج التطبيق قبل أن يصل اشتراكُه */
  const [startDue, setStartDue] = useState(false);
  /** خطواتُ إذن الموقع على الآيفون — بعد أن رُفض */
  const [steps, setSteps] = useState(false);
  /** الموقعُ مغلقٌ في الهاتف — من الزرّ العائم */
  const [gpsOff, setGpsOff] = useState(false);
  /** الخريطةُ كاملةَ الشاشة (أمرُ المالك ٣٠/١٢) — وطلبٌ يصل يغلقها فتظهر بطاقتُه */
  const [mapOpen, setMapOpen] = useState(false);
  useEffect(() => {
    if (phase === 'req' || !active) setMapOpen(false);
  }, [phase, active]);
  useEffect(() => {
    onFullMap?.(mapOpen);
    return mapOpen ? () => onFullMap?.(false) : undefined;
  }, [mapOpen, onFullMap]);
  useEffect(() => {
    if (phase !== 'off') setAsking(false);
  }, [phase]);
  /** إعلاناتُ التقييم التي نُقرت في هذه الجلسة — تختفي فوراً، والخادمُ يحجبها بعدها */
  const [rated, setRated] = useState<string[]>([]);

  // ——— البطلُ يُطوى حين يصل طلبٌ (`.fold` في اللوحة): الطريقُ والبطاقةُ أولى بالمكان
  // **طلبٌ أو رحلةٌ ⇒ لا افتتاحيّة** — تُزال في لحظتها إن كانت تُعرض
  useEffect(() => {
    if (hasJob) dismissOpening();
  }, [hasJob]);
  const fold = useRef(new Animated.Value(hasJob ? 0 : 1)).current;
  useEffect(() => {
    Animated.timing(fold, { toValue: hasJob ? 0 : 1, duration: motion.slow, easing: Easing.bezier(...motion.ease), useNativeDriver: false }).start();
  }, [fold, hasJob]);

  const vehicle = profile?.vehicles[0] ?? null;
  const car = carOf(vehicle?.category);
  const country = app.user?.country_code;
  const center = position ?? (country ? DEFAULT_CENTER[country] : undefined) ?? DEFAULT_CENTER.JO;
  const demandDay = useDemandDay(active && heatOn && !hasJob, center);
  const heat = demandDay?.heat ?? null;
  // **«طلباتُ اليوم»** لا «الطلب»: طلباتٌ جاءت لا طلباتٌ تنتظره (أمرُ المالك ٣٠/١٢)
  const demandLabel =
    demandDay === null
      ? null
      : demandDay.heat.length === 0
        ? ui.pick('لا طلبات اليوم ولا أمس', 'Aucune demande aujourd’hui ni hier')
        : demandDay.day === 'today'
          ? ui.pick('طلبات اليوم', 'Demandes du jour')
          : ui.pick('طلبات أمس', 'Demandes d’hier');

  const earnings = home.earnings;
  const currency = earnings?.currency ?? app.country?.currency ?? null;
  const initial = (app.user?.name ?? '').trim().charAt(0);

  // ——— البلاطات: الثلاثُ الثابتة، والرابعةُ خدماتُ المشرف الحيّة (المطفأُ و«قريباً» لا يُرسمان) — وإلا مستواه حيث البرنامجُ مشتعل
  const allServices = useHomeServices(home.storefront?.tiles ?? []);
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
  // «خدماتي» دائماً: خدماتُ الكابتن (من «حسابي») ثمّ بلاطاتُ اللوحة — كانت تظهر ببلاطات اللوحة وحدَها فتغيب في سوقٍ لا بلاطةَ له
  if (allServices.length > 0) {
    const count = allServices.length;
    tiles.push({
      key: 'services',
      art: 'parcel',
      name: ui.pick('خدماتي', 'Mes services'),
      line: ui.pick(count === 1 ? 'خدمة واحدة' : count === 2 ? 'خدمتان' : count <= 10 ? `${count} خدمات` : `${count} خدمة`, `${count} service${count > 1 ? 's' : ''}`),
      // «كل الخدمات» صفحةٌ كاملة (`services/Services.tsx`): خدماتُ الكابتن ثمّ بلاطاتُ اللوحة — كانت لوحاً ببلاطات اللوحة وحدَها
      onPress: () => onOpen({ kind: 'services' }),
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
  // بعد الوصول: خطُّ الرحلة نفسُه (`/rides/{id}/route-line`) ودبّوسُ الوجهة — كما يرسم التطبيقُ الحاليّ بعد بدء الرحلة
  const colleagues = useColleagues(profile?.user.country_code, active && (phase === 'off' || phase === 'on'), position);
  const riding = phase === 'acc' && job !== null && (job.status === 'in_progress' || job.status === 'at_stop');
  const routePoints: [number, number][] | null =
    phase === 'req' ? (home.offerRoute?.points ?? null) : phase === 'acc' ? (job?.status === 'accepted' ? (home.approach?.points ?? null) : home.tripLine) : null;
  const pickup = phase === 'req' ? offer?.ride.pickup : phase === 'acc' && job !== null && !riding ? job.pickup : null;
  const dropoff = riding && job !== null ? job.dropoff : null;
  const pin = pickup
    ? { at: [pickup.lng, pickup.lat] as const, label: ui.pick('الراكب', 'Client') }
    : dropoff
      ? { at: [dropoff.lng, dropoff.lat] as const, label: ui.pick('الوجهة', 'Destination') }
      : null;

  // **متّصلٌ بلا موقعٍ لا يصله طلب** (S21 ٢٩/١٢: سُحب الإذنُ فبقيت «متّصل» خضراءَ فوق «لا تصلك طلبات الآن»). ثماني ثوانٍ تكفي الموقعَ الأوّلَ
  // عند الفتح — فلا تومض الكلمةُ في كلِّ مرّة
  const [blind, setBlind] = useState(false);
  const lost = online && position === null;
  useEffect(() => {
    if (!lost) {
      setBlind(false);
      return undefined;
    }
    const timer = setTimeout(() => setBlind(true), 8000);
    return () => clearTimeout(timer);
  }, [lost]);
  const statusLabel = reconnecting ? tr('نعيد الاتصال…') : online ? (blind ? ui.pick('بلا موقع', 'Sans position') : ui.pick('متّصل', 'En ligne')) : connecting ? ui.pick('جارٍ الاتصال…', 'Connexion…') : ui.pick('غير متّصل', 'Hors ligne');
  const liveLine =
    phase === 'acc' && job
      ? // عنوانُ الطور بلسان الكابتن («بانتظار الراكب») — قِيس على S21 (2080): `RIDE_STATUS_LABEL` قال له «الكابتن وصل»
        tripPhaseTitle(job)
      : phase === 'req'
        ? home.awaiting
          ? ui.pick('ننتظر موافقة الراكب', 'En attente de l’accord du client')
          : home.offerRoute
          ? ui.pick(`الراكب على بُعد ${countOf(home.offerRoute.minutes, MINUTES, true)}`, `Client à ${home.offerRoute.minutes} min`)
          : ui.pick('طلب جديد', 'Nouvelle demande')
        : cancelledNote
          ? ui.pick('ألغى الراكب الرحلة', 'Course annulée par le client')
          : home.preferredNearer
          ? ui.pick('اختار الراكب انتظار كابتن أقرب', 'Le client attend un capitaine plus proche')
          : reconnecting
            ? `${tr('نعيد الاتصال…')} — ${tr('لا تصلك طلبات الآن')}`
            : connecting && !online
            ? ui.pick('جارٍ الاتصال…', 'Connexion…')
            : position
              ? demandHigh
                ? tr('الطلب مرتفع حولك الآن')
                : ui.pick('تستقبل الطلبات الآن', 'Vous recevez des demandes')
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

  const loadedPlan = home.subscription !== null;
  useEffect(() => {
    if (!startDue || !loadedPlan) return;
    setStartDue(false);
    if (phase === 'off') void begin();
    // حين يصل الاشتراك مرّةً واحدة
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startDue, loadedPlan]);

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

  const closeMap = useCallback(() => setMapOpen(false), []);
  const headChip = ui.scheme === 'dark' ? 'rgba(0,0,0,0.28)' : 'rgba(20,22,26,0.14)';
  const chipInk = ui.scheme === 'dark' ? '#0E0F12' : INK;
  const duoBig = phase !== 'off';
  const showAds = phase === 'off' && (home.loading || (home.storefront?.banners.length ?? 0) > 0);

  // **زرُّ التشغيل والإيقاف في الأعلى دائماً** (أمرُ المالك ٣٠/١٢، ثالثاً) — خارجَ ما يُمرَّر، وهو نفسُه في الخريطة الكاملة
  const power = (flat: boolean) => (
    <PowerBar
      flat={flat}
      phase={phase}
      cut={phase === 'on' && !online}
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
      onStop={home.stop}
    />
  );

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} testID="captain-home">
      <OrangeHeader
        testID="home-header"
        flush
        art={
          // المشهدُ يسكن حين ينقطع الكابتنُ عن الاستقبال، وحين تُغطّى الرئيسيّة، ويغيب حين يُطوى الرأسُ لطلبٍ أو رحلة
          <CityScene testID="home-scene" lit={online} moving={active && !hasJob} car={car === 'city_taxi' ? 'taxi' : 'sedan'} opacity={fold} />
        }
      >
        <View style={styles.top}>
          <HomeMark />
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
                online ? { backgroundColor: blind ? '#F5B83D' : GREEN } : { borderWidth: 2, borderColor: ui.scheme === 'dark' ? 'rgba(255,243,234,0.8)' : 'rgba(20,22,26,0.7)' },
              ]}
            />
            <Txt color={online ? '#FFFFFF' : ui.c.onHeader} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.82} style={styles.statusText}>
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
            <Txt color={ui.c.inkAccent} style={styles.initial}>
              {initial}
            </Txt>
          </Press>
        </View>

        <Animated.View
          style={{ height: fold.interpolate({ inputRange: [0, 1], outputRange: [0, heroHeight] }), opacity: fold, overflow: 'hidden' }}
          pointerEvents={hasJob ? 'none' : 'auto'}
        >
          <View style={[styles.hero, { height: heroHeight }]}>
            {/* سطرُ العنوان فوق أعلى المشهد، فيأخذ عرضَ الرأس كلَّه */}
            <View style={[styles.heroLabelRow, { height: heroLabelHeight }]}>
              <Txt color={ui.c.onHeader} style={styles.heroLabel} numberOfLines={1} maxFontSizeMultiplier={HEAD_FONT_CAP}>
                {ui.pick('صافي اليوم', 'Net du jour')}
              </Txt>
              {earnings ? (
                <View style={styles.heroChips}>
                  <View style={[styles.heroChip, { backgroundColor: chipInk }]} testID="home-rides">
                    <Txt color="#FFFFFF" style={styles.heroChipText} numberOfLines={1} maxFontSizeMultiplier={1.15}>
                      {earnings.completed_rides === 0
                        ? ui.pick('لا رحلات بعد', 'Aucune course')
                        : ui.pick(countOf(earnings.completed_rides, RIDES), `${earnings.completed_rides} course${earnings.completed_rides > 1 ? 's' : ''}`)}
                    </Txt>
                  </View>
                  {/* ساعاتُ الاتّصال حيث يقيسها الخادم (`work_hours_enabled`) — وغيابُها «لم يُقَس» فلا يُرسم صفر */}
                  {typeof earnings.online_minutes === 'number' ? (
                    <View style={[styles.heroChip, { backgroundColor: chipInk }]} testID="home-hours">
                      <Txt color="#FFFFFF" style={styles.heroChipText} numberOfLines={1} maxFontSizeMultiplier={1.15}>
                        {ui.pick(`${hoursOf(earnings.online_minutes)} ساعة`, `${hoursOf(earnings.online_minutes)} h`)}
                      </Txt>
                    </View>
                  ) : null}
                </View>
              ) : null}
              {gift !== null ? (
                <View style={styles.giftPill}>
                  <PointsPill points={gift.points} gained={gift.gained} label={ui.pick(`نقاط الهدايا: ${gift.points}`, `Points cadeaux : ${gift.points}`)} onPress={openGifts} />
                </View>
              ) : null}
            </View>
            {/* **الرقمُ الكبير لا يلمس السيّارةَ ولا المباني** (شرطُ المالك): عرضُه ما بقي بعد منطقة المشهد، وما زاد يصغر خطُّه */}
            {earnings ? (
              <View style={[styles.heroNumber, { height: heroNumHeight, maxWidth: cityTextWidth(width) }]} testID="home-net">
                <Txt color={ui.c.onHeader} style={styles.heroNum} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} maxFontSizeMultiplier={HEAD_FONT_CAP}>
                  {formatAmount(earnings.earned, earnings.currency)}
                </Txt>
                <Txt color={ui.c.onHeader} style={styles.heroCur} numberOfLines={1} maxFontSizeMultiplier={HEAD_FONT_CAP}>
                  {currencyLabel(currency)}
                </Txt>
              </View>
            ) : (
              <View style={[styles.heroNumber, { height: heroNumHeight }]}>
                <Skeleton height={34} width={130} />
              </View>
            )}
          </View>
        </Animated.View>
        {/* تحت الرقم: خطُّ الطريق ثمّ مكانُ نصف شريط البدء الذي يتدلّى من حافّة الرأس — ويتّسع قليلاً حين يُطوى الرأس */}
        <Animated.View style={{ height: fold.interpolate({ inputRange: [0, 1], outputRange: [46, CITY_BELOW + 4] }) }} />
        {onPlay && !hasJob ? <SceneCarButton onPress={onPlay} label={ui.pick('العب لعبة القيادة', 'Jouer au jeu de conduite')} hint={intro !== null} /> : null}
      </OrangeHeader>

      {power(false)}

      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingBottom: clearance }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={ui.c.accent} colors={[ui.c.accent]} progressViewOffset={30} />}
      >
        {intro && !hasJob ? <GameIntro onPlay={intro.onPlay} onClose={intro.onClose} /> : null}
        {/* **مسافةٌ تحت زرّ الاستقبال** (أمرُ المالك ٢٨/١٢): من يسحبه لا يقع إصبعُه على الهديّة */}
        {gift !== null && (phase === 'off' || phase === 'on') ? (
          <View style={styles.giftRoad}>
            <GiftRoadRow gift={gift} onPress={openGifts} />
          </View>
        ) : null}
        {home.offline ? <OfflineBanner testID="home-offline" onRetry={home.reload} /> : null}

        {strip}
        {phase === 'off' || phase === 'on' ? <PermissionNotice country={profile?.user.country_code} /> : null}

        {home.locationDenied ? (
          <View style={[styles.notice, { backgroundColor: ui.c.warningSoft }]} testID="home-location-off">
            <LineIcon name="locate" size={20} color={ui.c.warning} />
            <Txt v="label" color={ui.c.text} style={styles.noticeText}>
              {steps
                ? ui.pick(
                    'الموقع مرفوض في الآيفون. افتح «الإعدادات»، ثم «الخصوصية والأمن»، ثم «خدمات الموقع»، ثم «مواقع Safari»، واختر «أثناء الاستخدام». ثم ارجع واضغط «اسمح بالموقع».',
                    'La position est refusée. Ouvrez Réglages, Confidentialité et sécurité, Service de localisation, Sites Safari, puis « Lorsque l’app est active ». Revenez ensuite ici.',
                  )
                : tr('بغيره لا تصلك طلبات: التوزيع يبحث عن أقرب كابتن إلى نقطة الانطلاق.')}
            </Txt>
            <Button
              testID="home-location-allow"
              size="sm"
              kind="primary"
              label={tr('اسمح بالموقع')}
              onPress={async () => {
                // يُسأل النظامُ ثانيةً؛ ومن أجاب «لا تسأل ثانية» يُفتح له إعدادُ التطبيق — لا طريقَ غيره
                const started = await home.start();
                if (started || !home.covered) return;
                // **والآيفونُ لا يفتح إعداداتِه من صفحة** (عطلُ ٢/١ عند أوّل كابتنِ آيفون: كانت الضغطةُ تسقط ولا يرى شيئاً) — فيُقال له أين
                if (Platform.OS === 'web') setSteps(true);
                else await Linking.openSettings().catch(() => undefined);
              }}
            />
          </View>
        ) : null}

        {gpsOff && phase === 'off' ? (
          <View style={[styles.notice, { backgroundColor: ui.c.warningSoft }]} testID="home-gps-off" accessibilityRole="alert">
            <LineIcon name="locate" size={20} color={ui.c.warning} />
            <Txt v="label" color={ui.c.text} style={styles.noticeText}>
              {ui.pick('الموقع مغلق في هاتفك. شغّله ثم ابدأ الاستقبال.', 'La localisation est coupée. Activez-la puis commencez.')}
            </Txt>
            <Button
              testID="home-gps-open"
              size="sm"
              kind="primary"
              label={ui.pick('شغّل الموقع', 'Activer')}
              onPress={() => {
                setGpsOff(false);
                void Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS').catch(() => undefined);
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
              cars={colleagues}
              me={position ? [position.lng, position.lat] : null}
              meCar={{ car, heading: null }}
              pulse={phase === 'on' && online}
              route={routePoints}
              pin={pin}
              overlay={{ ...overlay, heat }}
              area={demandDay?.area ?? null}
              still
            />
            {/* **لمستُها تفتحها كاملةَ الشاشة** (أمرُ المالك ٣٠/١٢، ثانياً) */}
            {phase === 'req' ? null : <Press testID="home-map-open" onPress={() => setMapOpen(true)} label={ui.pick('افتح الخريطة كاملة', 'Ouvrir la carte')} outerStyle={StyleSheet.absoluteFill} style={styles.mapOpen}><View /></Press>}
            {/* **«طلباتُ اليوم»** — والفارغُ يُقال ولا يُترك لوناً غائباً */}
            {phase === 'off' || phase === 'on' ? (
            <Press
              testID="home-heat"
              onPress={() => setHeatOn((value) => !value)}
              label={tr('خريطة الطلب')}
              selected={heatOn}
              outerStyle={styles.heat}
              style={[styles.heatChip, { backgroundColor: heatOn ? ui.c.brand : ui.c.surface, elevation: elevation.card }]}
            >
              <LineIcon name="fire" size={18} color={heatOn ? ui.c.onBrand : ui.c.accentText} />
            </Press>
            ) : null}
            {demandLabel !== null ? (
              <View style={[styles.heatNote, { backgroundColor: ui.c.surface }]} pointerEvents="none" testID="home-heat-day">
                <Txt v="caption" center>
                  {demandLabel}
                </Txt>
              </View>
            ) : null}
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

        {/* «وجهتي» — الجاريةُ بزرّ إلغائها، أو بابُ وضعها ما بقي له استعمالٌ اليوم */}
        <Destination active={active && (phase === 'off' || phase === 'on')} position={position} />

        {/* مداخلُ العمل المجدول (الحجوزُ المضمونة · المشاويرُ الثابتة · بين المدن) — في وضع الرئيسيّة وحدَه كما في الأصل، ولا مدخلَ فارغٌ يُرسم */}
        <ScheduledEntries active={active && (phase === 'off' || phase === 'on')} onOpen={(path, title) => onOpen({ kind: 'path', path, title })} />

        {showAds ? (
          home.loading ? (
            <Skeleton height={adDeckHeight(contentWidth)} round={radius.card} />
          ) : home.storefront ? (
            <AdDeck
              // إعلانُ «قيّم داخل التطبيق»: لا يُرسم حيث لا بطاقةَ Google تُفتح، ومن نقره الآن لا يراه حتى يُعاد الجلب (كما في `PromoBanners`)
              banners={home.storefront.banners.filter((banner) => banner.link_kind !== 'in_app_review' || (googleReviewAvailable() && !rated.includes(banner.id)))}
              width={contentWidth}
              active={active && phase === 'off'}
              loadImage={bannerImage}
              onOpen={(banner) => {
                // **«ابدأ الاستقبال»** — رابطُها الرئيسيّةُ وهو فيها: تسأل سؤالَ زرِّ البدء نفسَه بدل ضغطةٍ لا تفعل شيئاً
                if (banner.link_kind === 'internal' && banner.link === '/') {
                  if (phase !== 'off') return;
                  if (home.covered) setAsking(true);
                  else onOpen({ kind: 'subscription' });
                  return;
                }
                if (banner.link_kind === 'in_app_review') {
                  // بطاقةُ Google الرسميّة داخل التطبيق وحدَها — لا متجرَ ولا رابط؛ وإن لم يُظهرها Google فلا شيء
                  setRated((ids) => [...ids, banner.id]);
                  void rateNow('board');
                  return;
                }
                onOpen({ kind: 'banner', banner });
              }}
            />
          ) : null
        ) : null}

        {phase === 'off' ? <CliqAliasCard country={profile?.user.country_code} onSettings={() => onOpen({ kind: 'path', path: '/account/settings', title: tr('الإعدادات') })} /> : null}
        {phase === 'off' || phase === 'on' ? <CommitmentCard active={active} /> : null}

        {phase === 'on' && app.feature('map_road_reports') ? (
          <View style={styles.acts} testID="home-on-actions">
            {
              <Press
                testID="home-report"
                onPress={() => setReporting(true)}
                label={ui.pick('بلّغ عن الطريق', 'Signaler la route')}
                outerStyle={styles.actAlt}
                style={[styles.act, { backgroundColor: ui.c.surface, borderColor: ui.scheme === 'dark' ? ui.c.line : 'transparent', elevation: elevation.card }]}
              >
                <LineIcon name="alert" size={19} color={ui.c.accent} />
                <Txt numberOfLines={1} style={styles.actText}>
                  {ui.pick('بلّغ عن الطريق', 'Signaler')}
                </Txt>
              </Press>
            }
          </View>
        ) : null}

        {phase === 'req' && offer ? <RequestCard offer={offer} awaiting={home.awaiting} route={home.offerRoute} busy={home.busy} error={home.error} onAccept={home.accept} onDecline={home.decline} onCounter={home.counter} /> : null}

        {phase === 'acc' && job ? (
          <TripCard
            turn={turn}
            position={position}
            ride={job}
            approach={home.approach}
            car={car}
            busy={home.busy}
            error={home.error}
            errorCode={home.errorCode}
            genderPreference={profile?.driver.gender_preference ?? 'any'}
            onNavigate={() => navigate(job)}
            onCall={canCall ? () => onOpen({ kind: 'call' }) : undefined}
            onMessage={() => onOpen({ kind: 'message' })}
            unreadMessages={unreadMessages}
            onAdvance={home.advance}
            onCancel={home.cancel}
            onPause={home.pause}
            onArriveStop={home.arriveStop}
            onResumeStop={home.resumeStop}
            onRefuseParcel={home.refuse}
          />
        ) : null}
      </ScrollView>
      {/* «تقييمك يهمّنا» — في الرئيسيّة الهادئة وحدَها (لا رحلةَ ولا عرض)، ومتى تُعرض قرارُ الخادم */}
      <RoadReport
        open={reporting}
        position={position}
        onClose={() => setReporting(false)}
        onSuggest={app.feature('map_place_suggestions') && position !== null ? () => setSuggestAt({ lat: position.lat, lng: position.lng }) : undefined}
      />
      <PlaceSuggest at={suggestAt} onClose={() => setSuggestAt(null)} />
      <LaunchPartner calm={active && (phase === 'off' || phase === 'on')} />
      <RateCardHost calm={active && !mapOpen && (phase === 'off' || phase === 'on')} />
      {mapOpen && phase !== 'req' ? (
        <FullMap
          map={{
            buildStyle: buildOpenStyle,
            cars: colleagues,
            me: position ? [position.lng, position.lat] : null,
            meCar: { car, heading: null },
            pulse: phase === 'on' && online,
            route: routePoints,
            pin,
            overlay: { ...overlay, heat },
          }}
          center={[center.lng, center.lat]}
          status={statusLabel}
          live={online}
          power={power(true)}
          heat={phase === 'acc' ? null : { on: heatOn, toggle: () => setHeatOn((value) => !value), area: demandDay?.area ?? null, label: demandLabel }}
          onClose={closeMap}
        />
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------------------------- شريطُ البدء
interface PowerBarProps {
  /** فوق الخريطة الكاملة: بلا تدلٍّ من حافّة الرأس */
  flat: boolean;
  phase: 'off' | 'on' | 'req' | 'acc';
  /** انقطع ونعيد وصلَه — النقطةُ ليست خضراء */
  cut: boolean;
  asking: boolean;
  covered: boolean;
  /** وصل جوابُ الاشتراك — قبله لا يُقال «يتطلب اشتراكاً» */
  known: boolean;
  liveLine: string;
  onAsk: () => void;
  onNo: () => void;
  onYes: () => void | Promise<void>;
  onStop: () => void;
}

/** الشريطُ الأسود المتدلّي من حافّة الرأس (`.pw`): يُسحب زرُّه إلى الطرف ليبدأ الاستقبال، أو يُلمس فيسأل — وحين يتّصل يقول حالَه */
function PowerBar({ flat, phase, cut, asking, covered, known, liveLine, onAsk, onNo, onYes, onStop }: PowerBarProps) {
  const ui = useUi();
  const rtl = ui.direction === 'rtl';
  const [track, setTrack] = useState(0);
  const screen = useWindowDimensions();
  const pull = useRef(new Animated.Value(0)).current;
  const line = useRef<ComponentRef<typeof View>>(null);
  // ولو لم يصل قياسُ الشريط بعدُ: من عرض الشاشة — وإلا جمد المقبضُ والضغطُ وحدَه يعمل
  const max = Math.max(0, (track > 0 ? track : screen.width - 2 * space.page) - KNOB - 12);
  const latest = useRef({ max, rtl, onAsk, onYes, covered });
  latest.current = { max, rtl, onAsk, onYes, covered };
  // **المقبضُ في مكانه كلّما عاد الشريط**: من سحب فاتّصل يختفي الشريطُ وسطَ رجوع المقبض، فكان يبقى حيث توقّف — ويظهر بعد «أوقف الاستقبال»
  // في الوسط فوق الكلام (قِيس على S21، 2247)
  useEffect(() => {
    pull.stopAnimation();
    pull.setValue(0);
  }, [phase, pull]);

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_event, gesture) => Math.abs(gesture.dx) > 6 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
        // الشريطُ داخل قائمةٍ تُمرَّر — من بدأ السحبَ عليه يُكمله ولا تخطفه القائمة
        onPanResponderTerminationRequest: () => false,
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

  const outer = flat ? null : styles.powerOuter;
  const bar = [styles.power, { backgroundColor: ui.scheme === 'dark' ? '#1D2027' : INK, borderColor: ui.c.inkBorder, elevation: elevation.floating }];

  if (phase !== 'off') {
    return (
      <View style={outer}>
        <View style={bar} testID="home-live">
          <View style={[styles.liveRow, phase === 'on' ? styles.liveWithStop : null]} accessibilityLiveRegion="polite">
            <View style={[styles.liveDot, cut ? { borderWidth: 2, borderColor: (ui.women ? '#F3B6D6' : '#FFB48F') } : { backgroundColor: GREEN }]} />
            <Txt color="#FFFFFF" numberOfLines={cut ? 2 : 1} adjustsFontSizeToFit minimumFontScale={0.7} style={styles.liveText}>
              {liveLine}
            </Txt>
            {phase === 'on' ? (
              <Press testID="home-stop" onPress={onStop} label={ui.pick('أوقف الاستقبال', 'Arrêter la réception')} style={styles.stop}>
                <LineIcon name="power" size={18} color="#FFFFFF" />
                <Txt color="#FFFFFF" numberOfLines={1} maxFontSizeMultiplier={1.15} style={styles.stopText}>
                  {ui.pick('إيقاف', 'Arrêter')}
                </Txt>
              </Press>
            ) : null}
          </View>
        </View>
      </View>
    );
  }

  if (asking) {
    return (
      <View style={outer}>
        <View style={bar} testID="home-ask" accessibilityRole="alert">
          <View style={styles.askRow}>
            <Press testID="home-ask-no" onPress={onNo} label={ui.pick('إلغاء', 'Annuler')} style={styles.askNo}>
              <LineIcon name="close" size={20} color="#FFFFFF" />
            </Press>
            <Txt color="#FFFFFF" numberOfLines={1} adjustsFontSizeToFit style={styles.askText}>
              {ui.pick('تبدأ الاستقبال الآن؟', 'Commencer maintenant ?')}
            </Txt>
            <Press testID="home-ask-yes" onPress={onYes} label={ui.pick('نعم، ابدأ', 'Oui, commencer')} style={[styles.askYes, { backgroundColor: ui.c.brand }]}>
              <Txt color={ui.c.onBrand} numberOfLines={1} style={styles.askYesText}>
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
    <View style={outer}>
      <View
        style={bar}
        testID="home-start"
        ref={line}
        collapsable={false}
        onLayout={(event) => {
          setTrack(event.nativeEvent.layout.width);
          ownEdges(line.current);
        }}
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
          style={[[styles.knob, { backgroundColor: ui.c.brand }], { transform: [{ translateX: pull.interpolate({ inputRange: [0, Math.max(1, max)], outputRange: [0, (rtl ? -1 : 1) * Math.max(1, max)] }) }] }]}
        >
          <LineIcon name="power" size={22} color={ui.c.onBrand} />
        </Animated.View>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------- بطاقةُ الطلب
// سطحُ البطاقتَين الداكن (`.rqb`): `InkSurface` المشترك في `@taxo/ui` — تذكرةُ الراكب تستعمله نفسَه

interface RequestProps {
  offer: Offer;
  route: Approach | null;
  /** قَبِل وهو بعيد — وننتظر موافقةَ الراكب */
  awaiting: boolean;
  busy: boolean;
  onAccept: () => void | Promise<void>;
  onDecline: () => void | Promise<void>;
  /** رفضُ الخلفية لسعرك المقابل بنصّها */
  error: string | null;
  onCounter: (amount: string) => void | Promise<void>;
}

function RequestCard({ offer, awaiting, route, busy, error, onAccept, onDecline, onCounter }: RequestProps) {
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

  // **بالطريق متى وصل المسار** (أمرُ المالك ٣١/١٢): 34.7 كم بالخطّ كانت 52 كم و51 دقيقة — والخطُّ وحدَه يُقال «نحو»
  const km = digits((route ? route.km : offer.distanceKm).toFixed(1));
  const distant = (route ? route.km : offer.distanceKm) > FAR_KM || (route !== null && route.minutes > FAR_MINUTES);
  // ما يُقرأ **قبل** القبول — شاراتُ البطاقة الحاليّة بنصوصها: وصفُ الطلب لا هويّةُ صاحبه
  const stops = (ride.stops ?? []).length;
  const badges: string[] = [];
  // نسائيٌّ ما طُلبت فيه كابتنةٌ وحدَه — لا كلُّ تفضيل (من طلب كابتناً رجلاً طلبُه عاديّ)
  if (ride.gender_preference === 'female') badges.push(tr('رحلة نسائية'));
  // مدفوعةٌ مقدّماً من اشتراك راكبها — فلا نقدَ يُستلم
  if (ride.commute) badges.push(tr('مشوارٌ ثابت — مدفوعة مقدّماً'));
  if (ride.ride_type === 'parcel') badges.push(ride.parcel_fetch ? tr('أحضر غرضي') : tr('طرد'));
  if (ride.ride_type === 'hourly') badges.push(tr('بالساعة'));
  if (ride.airport) badges.push(tr('مطار'));
  if (ride.for_other) badges.push(tr('لشخص آخر'));
  if (Number(ride.share_discount_percent) > 0) badges.push(tr('مشتركة — قد ينضم راكب ثانٍ'));
  if (ride.scheduled_for) badges.push(`${tr('محجوزة —')} ${bookedTime(ride.scheduled_for)}`);
  if (stops > 0) badges.push(stops === 1 ? tr('محطة وسيطة واحدة') : tr('{0} محطات وسيطة', { 0: digits(String(stops)) }));
  if (Number(ride.carried_cancellation_fee ?? 0) > 0) {
    badges.push(`${tr('تحمل')} ${formatAmount(ride.carried_cancellation_fee ?? '0', ride.currency)} ${currencyLabel(ride.currency)} ${tr('لكابتنٍ آخر')}`);
  }
  // طريقةُ الدفع كما أرسلها الخادم مع الطلب — و`null` حين لم تُرسل: **لا تُخترع**
  const hint = ride.payment_method_hint ? METHOD_LABEL[ride.payment_method_hint] : null;
  // وما دُفع إلكترونيّاً يُقال قبل القبول — كلُّ الأجرة، أو بعضُها والباقي يُحصَّل بطريقته
  const electronic = ride.electronic_amount !== null && ride.electronic_amount !== undefined;
  const method = electronic && Number(ride.due_amount) === 0 ? METHOD_LABEL.promo : hint;
  const money = (value: string) => formatAmount(value, ride.currency);
  const unit = currencyLabel(ride.currency);
  // «تفاوض»: سعرُ الراكب هو الرقمُ الكبير وقبولُك قبولٌ به، والمقدَّرُ سطرٌ تحته
  const bargain = ride.negotiation_offer;
  const [counter, setCounter] = useState<string | null>(null);

  // ——— **ما يغيّر حسابَه يُقرأ قبل القبول** (أمرُ المالك ٢٤/١١): الخصمُ ومن يتحمّله، والإضافةُ وسببُها، وصافيه، ومن يدفع —
  // كلُّه من الخادم كما وصل مع العرض، ولا حسابَ هنا
  const facts: { key: string; text: string; warn?: boolean }[] = [];
  if (awaiting) {
    facts.push({ key: 'awaiting', warn: true, text: ui.pick('الراكب بعيد عنك. أرسلنا له مدة وصولك وننتظر موافقته، فلا تتحرك قبلها', 'Le client est loin. Nous attendons son accord, ne partez pas avant') });
  } else if (distant) {
    facts.push({ key: 'far', warn: true, text: ui.pick('بعيد عنك: يوافق الراكب على مدة وصولك قبل أن تثبت الرحلة', 'Loin de vous : le client doit accepter votre délai avant confirmation') });
  }
  // **مكافأةُ الوصول** (أمرُ المالك ٢/١/٢٠٢٧) — تُقال قبل القبول، وتدفعها TAXO لا الراكب
  if (route?.bonus) {
    facts.push({ key: 'arrival', text: ui.pick(`مكافأة وصول من TAXO: ${money(route.bonus)} ${unit}، تصل محفظتك بعد إكمال الرحلة`, `Prime d’approche TAXO : ${money(route.bonus)} ${unit}, versée après la course`) });
  }
  if (bargain) {
    facts.push({
      key: 'bargain',
      text: `${offer.countered ? tr('عرضك في التفاوض — بانتظار جواب الراكب على') : tr('عرض الراكب في التفاوض — المقدَّر')} ${money(offer.countered ? bargain : ride.current_fare)} ${unit}`,
    });
  }
  if (electronic && Number(ride.due_amount) !== 0) {
    facts.push({ key: 'electronic', text: tr('{0} إلكترونياً · {1} {2}', { 0: money(ride.electronic_amount ?? '0'), 1: money(ride.due_amount ?? '0'), 2: hint ?? METHOD_LABEL.cash }) });
  }
  if (offer.discount) {
    const { label, discount, captain_bears: mine, net_estimate: net } = offer.discount;
    facts.push({
      key: 'discount',
      warn: mine,
      text: !mine
        ? tr('{0}: خصم {1} {2} على الراكب — لا يُنقص أجرتك', { 0: label, 1: money(discount), 2: unit })
        : offer.net
          ? tr('{0}: خصم {1} {2} تتحمّله', { 0: label, 1: money(discount), 2: unit })
          : tr('{0}: خصم {1} {2} تتحمّله — صافيك تقريباً {3} {2}', { 0: label, 1: money(discount), 2: unit, 3: money(net) }),
    });
  }
  if (offer.net) {
    if (offer.net.labels.length > 0 && offer.net.surcharge) facts.push({ key: 'surcharge', text: tr('{0}: +{1} {2}', { 0: offer.net.labels.join(' · '), 1: money(offer.net.surcharge), 2: unit }) });
    facts.push({ key: 'net', text: tr('صافيك تقريباً {0} {1} بعد عمولة {2}٪', { 0: money(offer.net.net_estimate), 1: unit, 2: digits(offer.net.commission_percent) }) });
  }
  if (ride.for_other || ride.payer === 'recipient_cash') {
    facts.push(
      ride.payer === 'recipient_cash'
        ? { key: 'payer', text: tr('يدفع المستلمُ نقداً عند التسليم') }
        : ride.payer === 'requester'
          ? { key: 'payer', warn: true, text: `${tr('مدفوعة من صاحب الطلب —')} ${tr('لا تستلم شيئاً')}` }
          : { key: 'payer', text: tr('يدفع الراكبُ نقداً عند الوصول') },
    );
  }
  const prefs = ride.preferences;
  if (prefs && (prefs.items.length > 0 || prefs.note)) {
    facts.push({ key: 'prefs', text: `${tr('تفضيلاتُ الراكب')}: ${[...prefs.items.map((item) => tr(item.label)), ...(prefs.note ? [`«${prefs.note}»`] : [])].join(' · ')}` });
  }
  const hours = ride.ride_type === 'hourly' ? ride.hourly_hours : null;
  const openEnded = hours !== null && ride.dropoff.lat === ride.pickup.lat && ride.dropoff.lng === ride.pickup.lng;
  // **بُعدُ الراكب بكلمةٍ وخطٍّ يُقرأ بنظرة** (أمرُ المالك ٣٠/١٢) — النطاقُ صار إلى 35 كم، فهو أوّلُ ما يُقرَّر به القبول
  const toPickup = route
    ? ui.pick(`الراكب على ${km} كم · تصله بعد ${countOf(route.minutes, MINUTES, true)}`, `Client à ${km} km · ${route.minutes} min de route`)
    : ui.pick(`الراكب على نحو ${km} كم منك`, `Client à environ ${km} km`);
  const trip = hours !== null
    ? `${hoursLabel(hours)}${ride.hourly_included_km !== null ? tr(' · حتى {0} كم', { 0: digits(ride.hourly_included_km) }) : ''}`
    : ui.pick(
    `${digits(Number(ride.distance_km).toFixed(1))} كم · ${digits(String(Math.max(1, Math.round(Number(ride.duration_min)))))} د`,
    `${Number(ride.distance_km).toFixed(1)} km · ${Math.max(1, Math.round(Number(ride.duration_min)))} min`,
  );

  return (
    <View style={[styles.card, { elevation: elevation.raised, borderColor: ui.c.inkBorder }]} testID="home-request" accessibilityRole="alert">
      <InkSurface id="taxo-request" />
      <View style={styles.countdown}>
        <Animated.View style={[[styles.countdownFill, { backgroundColor: ui.c.brand }], { transform: [{ scaleX: left }], transformOrigin: ui.direction === 'rtl' ? 'right' : 'left' }]} />
      </View>

      <View style={styles.ticket}>
        <View style={styles.ticketMain}>
          <View style={styles.requestHead}>
            <View style={[styles.newChip, { backgroundColor: ui.c.brand }]}>
              <Txt color={ui.c.onBrand} style={styles.newText}>
                {ui.pick('طلب جديد', 'Nouvelle')}
              </Txt>
            </View>
            <Txt color="rgba(255,255,255,0.74)" numberOfLines={1} style={styles.requestMeta} testID="request-category">
              {CATEGORY_LABEL[ride.vehicle_category] ?? ride.vehicle_category}
            </Txt>
          </View>
          <View style={styles.requestRoute}>
            <View style={styles.routeRail}>
              <View style={[styles.railFrom, { backgroundColor: ui.c.brand }]} />
              <View style={styles.railLine} />
              <View style={styles.railTo} />
            </View>
            <View style={styles.routeText}>
              <View>
                <Txt color="#FFFFFF" numberOfLines={1} style={styles.routeName} testID="request-pickup">
                  {ride.pickup_address ?? tr('نقطة الانطلاق')}
                </Txt>
                <Txt color={distant ? '#FFB48F' : '#FFFFFF'} numberOfLines={2} style={styles.away} testID="request-away">
                  {toPickup}
                </Txt>
              </View>
              <View>
                <Txt color="#FFFFFF" numberOfLines={1} style={styles.routeName} testID="request-dropoff">
                  {openEnded ? tr('الوجهاتُ يقولها الراكب') : (ride.dropoff_address ?? tr('الوجهة'))}
                </Txt>
                <Txt color="rgba(255,255,255,0.72)" numberOfLines={1} style={styles.routeSub}>
                  {trip}
                </Txt>
              </View>
            </View>
          </View>
        </View>
        <Dashes color="rgba(255,255,255,0.26)" />
        <View style={styles.stub}>
          <Txt color="#FFFFFF" numberOfLines={1} adjustsFontSizeToFit style={styles.stubNum} testID="request-fare">
            {/* ما سيقبضه مقرَّباً كما يُعرض على الراكب (`current_fare`) — لا المقدَّرةُ الدقيقة */}
            {money(offer.countered ?? bargain ?? ride.current_fare)}
          </Txt>
          <Txt color="rgba(255,255,255,0.8)" style={styles.stubCur}>
            {currencyLabel(ride.currency)}
          </Txt>
          {method ? (
            <View style={styles.cash}>
              <Txt color="#FFFFFF" numberOfLines={2} style={styles.cashText}>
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

      {facts.length > 0 ? (
        <View style={styles.facts} testID="request-facts">
          {facts.map((fact) => (
            <Txt key={fact.key} color={fact.warn ? (ui.women ? '#F3B6D6' : '#FFB48F') : 'rgba(255,255,255,0.92)'} style={styles.fact} testID={`request-fact-${fact.key}`}>
              {fact.text}
            </Txt>
          ))}
        </View>
      ) : null}

      {bargain && !offer.countered && counter !== null ? (
        <View style={styles.counter} testID="request-counter">
          <View style={styles.grow}>
            <Field testID="request-counter-amount" label={tr('عرضك في التفاوض')} value={counter} onChangeText={(text) => setCounter(text.trim())} keyboardType="decimal-pad" autoFocus error={error ?? undefined} />
          </View>
          <Button testID="request-counter-send" size="md" label={tr('أرسل عرضي')} disabled={busy || counter === ''} onPress={() => void onCounter(counter)} />
        </View>
      ) : null}

      <View style={styles.requestActions}>
        <Press testID="request-decline" onPress={busy ? undefined : onDecline} disabled={busy} label={awaiting ? ui.pick('تراجع', 'Annuler') : offer.countered ? tr('اسحب عرضي') : tr('رفض')} outerStyle={offer.countered ? styles.grow : undefined} style={styles.decline}>
          <Txt color="#FFFFFF" style={styles.declineText}>
            {awaiting ? ui.pick('تراجع', 'Annuler') : offer.countered ? tr('اسحب عرضي') : ui.pick('ارفض', 'Refuser')}
          </Txt>
        </Press>
        {bargain && !offer.countered && counter === null ? (
          <Press testID="request-counter-open" onPress={() => setCounter('')} disabled={busy} label={tr('عرض آخر')} style={styles.decline}>
            <Txt color="#FFFFFF" style={styles.declineText}>
              {tr('عرض آخر')}
            </Txt>
          </Press>
        ) : null}
        {offer.countered ? null : (
          <Press testID="request-accept" onPress={busy ? undefined : onAccept} disabled={busy} label={bargain ? tr('قبول بسعره') : tr('قبول')} outerStyle={styles.grow} style={[styles.accept, { backgroundColor: ui.c.brand }]}>
            <Txt color={ui.c.onBrand} style={styles.acceptText}>
              {bargain ? tr('قبول بسعره') : ui.pick('اقبل', 'Accepter')}
            </Txt>
          </Press>
        )}
      </View>
    </View>
  );
}

// بطاقةُ «قبلت الطلب» وما بعدها (وصلتُ · ابدأ · أنهِ · الإلغاء) في `../trip/TripCard.tsx`

const styles = StyleSheet.create({
  root: { flex: 1 },
  grow: { flex: 1 },
  // **الصفُّ يسع عرضَ 360 كلَّه**: قِيس على S21 (2076) أنّ «غير متّصل» بمقاسات اللوحة (فراغ 8، أزرار 42، حشوة 12) يزيد 16 نقطةً
  // فيخرج زرُّ الحساب من حافّة الشاشة — **واللوحةُ نفسُها تقصّه**. فالفراغُ 6 والأزرارُ 40 والحبّةُ أضيقُ قليلاً، وما طال
  // بعدها («جارٍ الاتصال…») يصغر خطُّه ولا يدفع ما بعده
  top: { height: 44, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  // `.stt{height:34;radius:17;font:13/700}`
  status: { height: 34, paddingHorizontal: 10, borderRadius: 17, flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1, minWidth: 0 },
  statusDot: { width: 10, height: 10, borderRadius: 5 },
  statusText: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18, flexShrink: 1 },
  headButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  unread: { position: 'absolute', top: 9, end: 10, width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
  initial: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 32 },
  // الرأسُ المصغَّر (لوحةُ ٢٥/١٢ `.lb` `.am` `.ch`): العنوانُ وشريحتاه في سطر، والرقمُ تحته — والطولُ محسوبٌ في المكوّن
  hero: { paddingTop: 6, alignItems: 'flex-start' },
  giftRoad: { marginTop: 14 },
  giftPill: { marginStart: 'auto' },
  heroLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2, maxWidth: '100%' },
  // القرارُ الثامن: النصُّ الصغير فوق البرتقاليّ بحبرٍ كاملٍ وخطٍّ أثقل ليُقرأ تحت الشمس
  heroLabel: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 19, flexShrink: 0 },
  heroNumber: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  heroNum: { fontFamily: fonts.num, fontSize: 34, lineHeight: 42, letterSpacing: -0.6, flexShrink: 1 },
  heroCur: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 21, flexShrink: 0 },
  heroChips: { flexDirection: 'row', gap: 5, flexShrink: 1 },
  heroChip: { height: 22, paddingHorizontal: 9, borderRadius: 11, justifyContent: 'center', flexShrink: 1 },
  heroChipText: { fontFamily: fonts.semibold, fontSize: 11.5, lineHeight: 16 },
  // `.pw{margin:-30px 14px -30px;height:60;radius:30}`
  powerOuter: { marginTop: -30, marginHorizontal: space.page, zIndex: 5 },
  power: { height: 60, borderRadius: 30, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', justifyContent: 'center' },
  knob: { position: 'absolute', top: 6, start: 6, width: KNOB, height: KNOB, borderRadius: KNOB / 2, alignItems: 'center', justifyContent: 'center', elevation: 4 },
  slideText: { alignItems: 'center', justifyContent: 'center', paddingStart: 60, paddingEnd: 16 },
  slideLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  slideMain: { fontFamily: fonts.bold, fontSize: 15.5, lineHeight: 21 },
  slideSub: { fontFamily: fonts.semibold, fontSize: 11.5, lineHeight: 16 },
  askRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 6 },
  askNo: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.13)', alignItems: 'center', justifyContent: 'center' },
  askText: { flex: 1, fontFamily: fonts.bold, fontSize: 14.5, lineHeight: 20, textAlign: 'center' },
  askYes: { height: 48, paddingHorizontal: 18, borderRadius: 24, alignItems: 'center', justifyContent: 'center', elevation: 4 },
  askYesText: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 21 },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingStart: 20, paddingEnd: 14 },
  liveWithStop: { paddingEnd: 7 },
  stop: { height: 46, borderRadius: 23, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.28)' },
  stopText: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20 },
  mapOpen: { flex: 1 },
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
  heat: { position: 'absolute', top: space.md, start: space.md },
  heatChip: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  heatNote: { position: 'absolute', bottom: space.md, start: space.md, end: space.md, borderRadius: radius.field, paddingVertical: space.sm, paddingHorizontal: space.md },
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
  act: { height: 60, borderRadius: 21, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: space.md },
  actText: { fontFamily: fonts.bold, fontSize: 14.5, lineHeight: 20 },
  // `.rq{radius:30;padding:16px 14px 14px}`
  card: { borderRadius: 30, paddingTop: 16, paddingHorizontal: 14, paddingBottom: 14, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  countdown: { position: 'absolute', top: 0, left: 22, right: 22, height: 4, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, backgroundColor: 'rgba(255,255,255,0.16)', overflow: 'hidden' },
  countdownFill: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 },
  ticket: { flexDirection: 'row' },
  ticketMain: { flex: 1, minWidth: 0, gap: space.md, paddingEnd: 12 },
  requestHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  newChip: { height: 26, paddingHorizontal: 11, borderRadius: 13, justifyContent: 'center' },
  newText: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 17 },
  requestMeta: { flex: 1, fontFamily: fonts.semibold, fontSize: 12.5, lineHeight: 18 },
  requestRoute: { flexDirection: 'row', gap: 12, marginTop: 2 },
  routeRail: { alignItems: 'center', paddingVertical: 6 },
  railFrom: { width: 12, height: 12, borderRadius: 6 },
  railLine: { flex: 1, width: 2, backgroundColor: 'rgba(255,255,255,0.22)', marginVertical: 3 },
  railTo: { width: 12, height: 12, borderRadius: 3, backgroundColor: '#FFFFFF' },
  routeText: { flex: 1, minWidth: 0, gap: space.md },
  routeName: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 23 },
  routeSub: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17 },
  away: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 21 },
  // `.stub{width:92;border-inline-start:2px dashed}`
  stub: { width: 92, alignItems: 'center', justifyContent: 'center', gap: 2, paddingStart: 6 },
  stubNum: { fontFamily: fonts.num, fontSize: 24, lineHeight: 32 },
  stubCur: { fontFamily: fonts.semibold, fontSize: 11.5, lineHeight: 16 },
  cash: { minHeight: 28, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.13)', justifyContent: 'center', marginTop: 6 },
  cashText: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 17, textAlign: 'center' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  facts: { gap: 4, marginTop: 10 },
  fact: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 20 },
  counter: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md, marginTop: 10, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.08)', padding: 10 },
  badge: { height: 28, paddingHorizontal: 11, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.13)', justifyContent: 'center', maxWidth: '100%' },
  requestActions: { flexDirection: 'row', gap: space.md, marginTop: 12 },
  decline: { width: 104, height: 64, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  declineText: { fontFamily: fonts.bold, fontSize: 15.5, lineHeight: 22 },
  accept: { height: 64, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  acceptText: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 27 },
  sheetList: { gap: space.md, paddingBottom: space.md },
  sheetRow: { minHeight: 60, borderRadius: radius.field, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.xl, paddingVertical: space.md },
});
