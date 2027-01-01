// **غلافُ التطبيق بعد الدخول** — الشريطُ السفليُّ العائم بتبويباته الخمسة (لوحة ج: رحلاتي · المحفظة · الرئيسيّة · عروضي · حسابي)
// وما يفتحه كلٌّ منها. **الشريطُ ثابتٌ في مكانه** (شرطُ المالك).
//
// **ما بُني وما لم يُبنَ — مكتوبٌ على الشاشة لا مسكوتٌ عنه**: الرئيسيّةُ ولوحُ البحث عن الوجهة والرحلةُ (التذكرة ⇐ البحث ⇐ الكابتن ⇐ الخاتمة) مبنيّة. وما لم تصله الدفعاتُ بعدُ
// (تذكرةُ الطلب، الخدمات، الإشعارات، وبقيّةُ التبويبات) يقول ذلك بنصٍّ صريحٍ وله مخرج — **علامةُ نسخةٍ تجريبيّةٍ لا «قريباً» في المنتج**:
// تُزال واحدةً واحدةً مع كلِّ دفعة، ولا يبقى منها شيءٌ قبل أن يُقال «جاهز» (أمرُ المالك ٢٤/١٢ البندان ٦ و٨).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, BackHandler, Linking, StyleSheet, View } from 'react-native';
import { IS_TRIAL, noteScreen, redeemCodeOf, space, toBackground, useLinks, useSecureScreen, useKeepApp } from '@taxo/core';
import { type BarTab, Button, ChatSheet, dismissOpening, DriveGame, EmailCard, FloatBar, type LineName, type NashmiStickerText, OrangeHeader, PageTexture, Sheet, StateView, Txt, useBarClearance, useUi, WomenNotice, useGameIntro } from '@taxo/ui';

import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';

import { getActiveRide, getMyRiderOffers, unreadCount, getRide } from '@/api/endpoints';
import type { Airport, Coordinates, VehicleCategory } from '@/api/types';
import { reportGameProblem } from '@/lib/crash-reports';
import { useApproachMinutes } from '@/lib/arrival';
import { useBubbleAction } from '@/lib/bubble-actions';
import type { Place } from '@/lib/geocode';
import { tr } from '@/lib/i18n';
import { useRiderLauncher } from '@/lib/launcher';
import { RATE_FLAG, googleReviewAvailable, rateNow } from '@/lib/rate-prompt';
import { barOf } from '@/lib/nav-bar';
import { needsRider } from '@/lib/payment';
import { isActive, useRide } from '@/lib/ride';
import { useRideLive } from '@/lib/ride-live';
import { useRiderBubbleBridge } from '@/lib/rider-bubble';
import { useComms } from '@/lib/comms';
import { routeCommsPush } from '@/lib/trip-comms';
import { VOICE_FLAG, VOICE_PHRASE_FLAG } from '@/lib/voice-input';

import { Account } from './account/Account';
import { Bookings } from './account/Bookings';
import { Calls, useChatShown } from './calls/Calls';
import { CommutePlanScreen, CommutesScreen } from './account/Commute';
import { IntercityBookingsScreen, IntercityScreen } from './account/Intercity';
import { WomenServiceScreen } from './account/Women';
import { Cards } from './account/Cards';
import { DeleteAccount } from './account/DeleteAccount';
import { Feedback } from './account/Feedback';
import { Help } from './account/Help';
import { Legal } from './account/Legal';
import { Licenses } from './account/Licenses';
import { PAGE_OF_PATH, type RiderPage } from './account/pages';
import { Permissions } from './account/Permissions';
import { PlaceCards } from './account/PlaceCards';
import { Places } from './account/Places';
import { Profile } from './account/Profile';
import { Referrals } from './account/Referrals';
import { Settings } from './account/Settings';
import { type HomeShortcut, type HomeTarget, RiderHome } from './home/RiderHome';
import { Notifications } from './notifications/Notifications';
import { PhoneNotice } from './PhoneNotice';
import { useNativeCrashReports } from '@/lib/native-crash';
import { MapPick } from './order/MapPick';
import { useRecordDestination } from '@/lib/smart-destination';
import { useVolumeEmergency } from './trip/VolumeEmergency';
import { Unconfirmed, UnconfirmedStrip, useRiderUnconfirmed } from './pay/Unconfirmed';
import { useDriveGame } from './game';
import { ChosenOfferProvider, INVITE_FRIEND, OfferBar, type Chosen, chosenOf, orderable, useChosenOffer } from './offers/chosen';
import { PlaceSearch } from './order/PlaceSearch';
import { PlacesProvider, usePlaces } from './places';
import { RideDetails } from './rides/RideDetails';
import { CardRedeem } from './wallet/CardRedeem';
import { takeReturn } from './wallet/checkout';
import { GiftPoints } from './wallet/GiftPoints';
import { Loyalty } from './wallet/Loyalty';
import { Packages } from './wallet/Packages';
import { PayRequest, type PayRequestHandoff } from './wallet/PayRequest';
import { PayReturn } from './wallet/PayReturn';
import { Plans } from './wallet/Plans';
import { Transfer } from './wallet/Transfer';
import { Wallet } from './wallet/Wallet';
import { type TopupHandoff, WalletTopup } from './wallet/WalletTopup';
import { Rides } from './rides/Rides';
import { greetOnFirstTouch } from './sound-greeting';
import { womenTheme } from './women-theme';
import { ReportRide, SupportList, SupportThread } from './support/Support';
import { InviteGoalPage, InviteGoalSheet, useInviteGoals } from './offers/InviteGoal';
import { Offers } from './offers/Offers';
import { emailDoor } from './email-door';
import { useAppState } from './state';
import { Pay } from './trip/Pay';
import { Rate } from './trip/Rate';
import { type RideName, RiderTrip } from './trip/RiderTrip';
import { useTripChat } from './trip/useTripChat';
import { useNashmi } from './nashmi';

/** ملصقاتُ الراكب من العبارات الأربع المعتمدة — ما يقوله راكبٌ لكابتنه («وصلت» للكابتن) */
const RIDER_STICKERS: readonly NashmiStickerText[] = ['دقيقة وبنزل', 'ولا يهمّك', 'يا نشمي!'];
const NO_STICKERS: readonly NashmiStickerText[] = [];
import { HOURLY_START, type OrderService, type TripDraft, draftOfRide } from './trip/types';

/** ما يفتحه رابطٌ من الخارج غيرَ صفحات `PAGE_OF_PATH` — مساراتُ `openPath` المبنيّة */
const LINKED: ReadonlySet<string> = new Set(['/support', '/account', '/account/notifications', '/notifications', '/wallet', '/wallet/pay', '/wallet/topup', '/payments/unconfirmed', '/offers', '/rides']);

/** رحلةٌ انتهت بأيِّ نهاية — لا شيءَ منها يجري */
const ENDED: ReadonlySet<string> = new Set(['completed', 'cancelled_by_rider', 'cancelled_by_driver', 'no_driver_found']);

/** أيقونةُ كلِّ قسمٍ في الشريط بمفتاحه في `lib/nav-bar.ts` — الأقسامُ العشرةُ المسموحة للراكب */
const BAR_ICON: Record<string, LineName> = {
  home: 'home',
  rides: 'rides',
  wallet: 'wallet',
  offers: 'offers',
  account: 'account',
  loyalty: 'star',
  notifications: 'bell',
  places: 'pin',
  referrals: 'group',
  support: 'help',
};

/** خدماتٌ لها صفحة — بلاطتُها تفتحها */
const SERVICE_PAGE: Partial<Record<string, RiderPage>> = {
  scheduled: 'bookings',
  intercity: 'intercity',
  packages: 'packages',
  gift: 'gift-points',
};

/** ما عرفته الرئيسيّةُ حين بدأ الطلب، والخدمةُ التي بدأته، واسمُ الانطلاق إن اختاره هو */
type Ordering = Searching & { category: VehicleCategory; service?: OrderService; nearName?: string | null };

interface Target {
  name: string;
  address: string | null;
  lat: number;
  lng: number;
}

export function Shell({ onMeasure }: { onMeasure: () => void }) {
  return (
    <PlacesProvider>
      <ChosenOfferProvider>
        <Calls>
          <Tabs onMeasure={onMeasure} />
        </Calls>
      </ChosenOfferProvider>
    </PlacesProvider>
  );
}

/** ما يبدأ من الرئيسيّة بلوح البحث — كما تبدؤه بلاطتُه في `Home.tsx` الحاليّة */
const SERVICE_START: Partial<Record<string, { flag: string; service?: OrderService }>> = {
  airport: { flag: 'airport_enabled' },
  parcel: { flag: 'parcel_enabled', service: 'parcel' },
  fetch: { flag: 'parcel_fetch_enabled', service: 'fetch' },
  hourly: { flag: 'hourly_enabled', service: 'hourly' },
};

/** عمّا يسأل لوحُ البحث الآن: الوجهة · الانطلاق · محطةٌ في الطريق · مكانُ الغرض (يصير انطلاقاً) */
type Purpose = 'dropoff' | 'pickup' | 'stop' | 'item';

interface Searching {
  purpose?: Purpose;
  near: Coordinates | null;
  /** وسطُ خريطة الرئيسيّة (موضعُه، وإلا عاصمةُ دولته) — منه تبدأ «حدّد على الخريطة» */
  center: Coordinates;
  airports: readonly Airport[];
}

function Tabs({ onMeasure }: { onMeasure: () => void }) {
  const ui = useUi();
  const app = useAppState();
  const { places, recents, refresh: refreshPlaces } = usePlaces();
  const [tab, setTab] = useState('home');
  /** اسمُ ما ضُغط ولم يُبنَ بعد — يُقال في لوحٍ وله مخرج */
  /** لوحُ البحث عن الوجهة مفتوح — بما عرفته الرئيسيّةُ من موضعٍ ومطارات */
  const [searching, setSearching] = useState<Searching | null>(null);
  /** «حدّد على الخريطة» مفتوحة — بما كان في لوح البحث حين ضُغطت */
  const [mapPick, setMapPick] = useState<Searching | null>(null);
  const [unread, setUnread] = useState(0);
  /** ما عرفته الرئيسيّةُ حين بدأ الطلب: الفئةُ المختارة وموضعُه — منهما تُبنى مسوّدةُ الرحلة حين تُختار الوجهة */
  const [ordering, setOrdering] = useState<Ordering | null>(null);
  /** بلاطةُ خدمةٍ ضُغطت — تنتظر الرئيسيّةَ لتعرف الموضعَ والفئة ثمّ يُفتح لوحُ البحث */
  const startingService = useRef<OrderService | null>(null);
  /** وجهةٌ اختيرت ولا موضعَ معروف — تنتظر أن يختار الانطلاقَ على الخريطة */
  const [awaitingPickup, setAwaitingPickup] = useState<Target | null>(null);
  /** مسوّدةُ الرحلة — وجهةٌ اختيرت ولم يُطلب بعد (التذكرة) */
  const [draft, setDraft] = useState<TripDraft | null>(null);
  /** خبرٌ قصيرٌ له مخرج — غيرُ «لم يُبنَ» */
  const [notice, setNotice] = useState<string | null>(null);
  /** اسمُ وجهة الرحلة المطلوبة كما اختارها — المسوّدةُ تنتهي بالطلب، واسمُها يبقى عنواناً */
  const [rideName, setRideName] = useState<RideName | null>(null);
  /** تذكرةٌ تُفتح من غير لمسِ الرئيسيّة (اختصارٌ أو ودجةٌ أو بلاطةُ خدمة) */
  const [shortcut, setShortcut] = useState<HomeShortcut | null>(null);
  /** ما بعد الرحلة: الدفعُ ثمّ التقييم — شاشتان فوق كلِّ شيء، برقم رحلتهما (الرحلةُ نفسُها تُطوى حين يكتمل دفعُها) */
  const [after, setAfter] = useState<{ rideId: string; step: 'pay' | 'rate' } | null>(null);
  // الرحلةُ القائمة (أو خاتمتُها التي لم تُطوَ) — من الخادم والقناة الحيّة (`lib/ride` المنقول)
  const { ride, closeOutcome, driverPing, refresh } = useRide();
  // زرُّ الصوت ثلاثاً للطوارئ، وسجلُّ الوجهات لاقتراحها — كلٌّ خلف مفتاحه
  useVolumeEmergency(ride);
  useRecordDestination(app.user?.country_code, app.user?.id, ride);
  // تعطّلٌ أصليٌّ وقع في فتحةٍ سابقة يُرسل الآن — خلف مفتاحه `native_crash_reports`
  useNativeCrashReports(app.user?.country_code);
  // **محادثةُ الرحلة وملصقاتُ نشمي** (الأمرُ الخامس ٢٥/١٢، البند ٨) — لوحٌ يفتحه زرُّ «رسالة للكابتن» وحدَه، ويُغلق مع انتهاء الرحلة
  const [chatOpen, setChatOpen] = useState(false);
  const chatRideId = ride?.id ?? null;
  const chat = useTripChat(chatRideId, chatOpen, 'rider');
  const nashmi = useNashmi(app.country);
  useEffect(() => {
    if (chatRideId === null) setChatOpen(false);
  }, [chatRideId]);
  const inTrip = ride !== null || draft !== null;
  const women = womenTheme.use();
  const noticeAt = useBarClearance();
  useEffect(() => {
    if (inTrip) dismissOpening();
  }, [inTrip]);
  // **«رحلةٌ لم يكتمل دفعها»** — صفحتُها تُفتح مرّةً عند فتح التطبيق إن كان بيده ما يفعله (موضعُها قبل الرئيسيّة في التطبيق الحاليّ:
  // `App.tsx::UnconfirmedOpening`)، و«لاحقاً» يُخفيها لهذه الفتحة وحدَها؛ وبعدها بابُها شريطُ الرئيسيّة
  const unconfirmed = useRiderUnconfirmed();
  const [unconfirmedOpen, setUnconfirmedOpen] = useState(false);
  const unconfirmedShown = useRef(false);
  const hasWaiting = (unconfirmed?.items ?? []).some(needsRider);
  useEffect(() => {
    if (!hasWaiting || unconfirmedShown.current || inTrip) return;
    unconfirmedShown.current = true;
    setUnconfirmedOpen(true);
  }, [hasWaiting, inTrip]);
  const closeUnconfirmed = useCallback(() => setUnconfirmedOpen(false), []);
  /** صفحاتُ الدعم: بلاغٌ على رحلة، خيطُ طلب، أو قائمةُ «طلباتي» */
  const [support, setSupport] = useState<
    { view: 'report'; rideId: string; kind: 'lost_item' | 'complaint' } | { view: 'thread'; ticketId: string; fromList?: boolean } | { view: 'list' } | null
  >(null);
  /** الرجوعُ من صفحة دعم: خيطٌ فُتح من «طلباتي» يعود إليها (كما في الأصل — ظهر نقصُه في تجربة 2088)، وغيرُه إلى ما تحته */
  const leaveSupport = useCallback(() => setSupport((now) => (now?.view === 'thread' && now.fromList ? { view: 'list' } : null)), []);
  /** تفاصيلُ رحلةٍ مفتوحة (من «رحلاتي») */
  const [detailsId, setDetailsId] = useState<string | null>(null);

  // **الإشعارات** — صفحةٌ فوق الرئيسيّة؛ وما يفتحه صفٌّ منها يعلوها، فالرجوعُ منه يعود إليها (كما في الأصل).
  // وجهةُ الصفّ مسارٌ من مسارات التطبيق الحاليّ: ما بُني يُفتح، وما لم يُبنَ يقول ذلك باسمه
  const [notifsOpen, setNotifsOpen] = useState(false);
  /** صفحةٌ من صفحات «حسابي» مفتوحةٌ فوق الشريط */
  const [page, setPage] = useState<RiderPage | null>(null);
  const gameOn = app.feature('drive_game_rider_enabled');
  const game = useDriveGame(gameOn, ride, after !== null);
  // **التعريفُ باللعبة** (اللوحةُ المعتمدة ٣١/١٢) — والرئيسيّةُ أمامه وحدَها: لا طلبَ ولا رحلةَ ولا صفحةَ ولا لوحَ فوقها
  const calm = app.user !== null && tab === 'home' && !inTrip && ride === null && after === null && page === null && searching === null && mapPick === null && !unconfirmedOpen && !notifsOpen && support === null && detailsId === null && !game.playing;
  const intro = useGameIntro(gameOn && calm);
  // بطاقةُ الفتح لعرضٍ واحد: الأوّلُ الذي ما زال مفتوحاً
  const inviteGoals = useInviteGoals(calm);
  const inviteGoal = inviteGoals.find((goal) => goal.state === 'open') ?? null;
  const { start: startGame } = game;
  const { end: endIntro } = intro;
  const play = useCallback(() => {
    endIntro();
    startGame();
  }, [endIntro, startGame]);
  // أين هو الآن — يُكتب في تقرير العطل إن وقع
  useEffect(() => noteScreen(page ? `/account/${page}` : inTrip ? '/trip' : `/${tab}`), [page, tab, inTrip]);
  /** يزيد بعد كلِّ فعلٍ يغيّر الرصيد (بطاقةٌ شُحنت، تحويلٌ أُرسل) — فتقرأ «المحفظة» الخادمَ من جديد */
  const [walletStamp, setWalletStamp] = useState(0);
  const toWallet = useCallback(() => {
    setPage(null);
    setNotifsOpen(false);
    setTab('wallet');
    setWalletStamp((stamp) => stamp + 1);
  }, []);
  /** الرجوعُ من صفحةٍ مالُها في المحفظة: إلى المحفظة إن فُتحت منها، وإلا إلى حيث فُتحت (الرئيسيّة أو «حسابي») */
  const fromWallet = useCallback(() => (tab === 'wallet' ? toWallet() : setPage(null)), [tab, toWallet]);
  /** **«شحن الرصيد» بطرق السوق ونتيجتُه** — صفحتان فوق ما فتحهما. وصفحةُ المزوّد تُفتح في متصفّح الهاتف: حين يعود صاحبُها إلى
   *  التطبيق بأيِّ طريقٍ يُؤخذ إلى «نتيجة الدفع»، وهي تسأل الخادمَ عن الحال الحقيقيّة (العودةُ ليست تأكيداً) */
  // **رحلتُه تأتي إليه** (أمرُ الجودة ٢٩/١٢): حجزٌ مجدولٌ قبله كابتنٌ وصاحبُه على «رحلاتي المجدولة» — مرّت الرحلةُ كلُّها ودفعُها وهو على الصفحة،
  // ولم يُفتح له شيء (هاتفان، 2353). فعند القبول وعند الانتهاء تُطوى الصفحةُ إلى الرحلة — **إلا ما يكتب فيه أو يدفع**: لا يُقطع
  const brought = useRef('');
  const payOpenNow = useRef(false);
  const rideStep = ride !== null && (ride.status === 'accepted' || ride.status === 'completed') ? `${ride.id}:${ride.status}` : '';
  useEffect(() => {
    if (rideStep === '' || brought.current === rideStep) return;
    brought.current = rideStep;
    if (searching !== null || mapPick !== null || support !== null || payOpenNow.current || after !== null) return;
    setPage(null);
    setNotifsOpen(false);
    setDetailsId(null);
    setTab('home');
    // الحكمُ لحظةَ تبدّل الرحلة وحدَها — لا كلّما فُتح شيءٌ وأُغلق
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rideStep]);
  const [pay, setPay] = useState<{ view: 'request'; handoff: PayRequestHandoff | null; round: number } | { view: 'result'; requestId: string } | null>(null);
  payOpenNow.current = pay !== null;
  const payRound = useRef(0);
  const payRequest = useCallback((handoff: PayRequestHandoff | null) => {
    payRound.current += 1;
    setPay({ view: 'request', handoff, round: payRound.current });
  }, []);
  useEffect(() => {
    const back = () => {
      const id = takeReturn();
      if (id) setPay({ view: 'result', requestId: id });
    };
    back();
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') back();
    });
    return () => sub.remove();
  }, []);
  /** من صفحة الدفع أو نتيجته إلى «المحفظة» — وتُقرأ من الخادم ثانيةً */
  /** «اشحن الفرق» من «باقاتي»: إلى المحفظة، وورقةُ «شحن الرصيد» تُفتح بالمبلغ مكتوباً */
  const [topupAsk, setTopupAsk] = useState<{ amount?: string; round: number } | null>(null);
  const topupRound = useRef(0);
  const topupWith = useCallback(
    (amount?: string) => {
      topupRound.current += 1;
      setTopupAsk({ amount, round: topupRound.current });
      toWallet();
    },
    [toWallet],
  );
  const payToWallet = useCallback(() => {
    setPay(null);
    toWallet();
  }, [toWallet]);
  /** بلاطةُ خدمةٍ أو رابطٌ إليها (`ServiceRouteT2`): ما يبدأ طلباً يفتح لوحَ بحثه حيث مفتاحُه مشتعل، وغيرُه صفحتَه؛ والمجهولُ الرئيسيّة */
  const startService = useCallback(
    (key: string) => {
      const built = SERVICE_PAGE[key];
      if (built) {
        setPage(built);
        return;
      }
      setPage(null);
      setNotifsOpen(false);
      setTab('home');
      const start = SERVICE_START[key];
      if (!start || !app.feature(start.flag)) return;
      startingService.current = start.service ?? null;
      setShortcut('search');
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [app.country],
  );
  const rateOn = app.feature(RATE_FLAG);
  /** صفحةُ القنوات القديمة (`/wallet/topup`) — وحيث نظامُ الدفع الموحّد مشتعلٌ تُفتح صفحتُه بالمبلغ نفسِه */
  const [channelAsk, setChannelAsk] = useState<TopupHandoff | null>(null);
  const channelTopup = useCallback(
    (handoff: TopupHandoff | null) => {
      if (app.feature('payment_requests_enabled')) {
        payRequest(handoff?.amount ? { amount: handoff.amount } : null);
        return;
      }
      setChannelAsk(handoff);
      setPage('wallet-topup');
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [app.country, payRequest],
  );
  // **العرضُ يفتح الطلبَ وهو معه** (أمرُ المالك ٢٩/١٢): «إلى أين؟» مباشرةً — ومن كانت تذكرتُه مفتوحةً يعود إليها والعرضُ عليها
  const { chosen, choose, askForOther, askLater } = useChosenOffer();
  const draftOpen = draft !== null;
  const startOrder = useCallback(() => {
    setPage(null);
    setNotifsOpen(false);
    setTab('home');
    if (!draftOpen) setShortcut('search');
  }, [draftOpen]);
  const takeOffer = useCallback(
    (next: Chosen) => {
      choose(next);
      startOrder();
    },
    [choose, startOrder],
  );
  const currencyNow = app.country?.currency ?? undefined;
  const openPath = useCallback((path: string) => {
    dismissOpening();
    // **رابطٌ يسمّي عرضَه** (`/offers?use=quiet_hours`) يفتح الطلبَ به — وما لم يعد متاحاً يفتح «عروضي»
    const wanted = /^\/offers\?use=([a-z_]+)$/.exec(path)?.[1];
    if (wanted) {
      getMyRiderOffers()
        .then((data) => {
          const offer = data.offers.find((row) => row.key === wanted);
          if (offer && orderable(offer)) takeOffer(chosenOf(offer, currencyNow));
          else if (wanted === INVITE_FRIEND) setPage('referrals');
          else setTab('offers');
        })
        .catch(() => setTab('offers'));
      return;
    }
    // «احجز مشوار لغيرك» — التذكرةُ ومعها ورقةُ «لشخص آخر»
    if (path === '/?for=other') {
      askForOther(true);
      startOrder();
      return;
    }
    // «احجز لموعد» — الوجهةُ ثمّ التذكرةُ واليومُ والساعةُ مفتوحان
    if (path === '/?when=later') {
      askLater(true);
      startOrder();
      return;
    }
    const serviceAt = /^\/services\/([^/?]+)$/.exec(path);
    if (serviceAt?.[1]) {
      startService(serviceAt[1]);
      return;
    }
    const rideAt = /^\/rides\/([^/?]+)$/.exec(path);
    const ticket = /^\/support\/([^/?]+)$/.exec(path);
    const accountPage = PAGE_OF_PATH[path];
    const afterAt = /^\/rides\/([^/?]+)\/(pay|rate|report)$/.exec(path);
    if (rideAt?.[1]) setDetailsId(rideAt[1]);
    // «ادفع» و«قيّم» لرحلةٍ بعينها — والبلاغُ من تفاصيلها حيث يُختار نوعُه
    else if (afterAt?.[1]) {
      if (afterAt[2] === 'report') setDetailsId(afterAt[1]);
      else setAfter({ rideId: afterAt[1], step: afterAt[2] === 'pay' ? 'pay' : 'rate' });
    }
    else if (ticket?.[1]) setSupport({ view: 'thread', ticketId: ticket[1] });
    else if (path === '/support') setSupport({ view: 'list' });
    else if (path === '/payments/unconfirmed') setUnconfirmedOpen(true);
    else if (path === '/wallet/pay') payRequest(null);
    // سوقٌ بنظام الدفع الموحّد يُحوَّل إلى صفحته، وغيرُه إلى القنوات القديمة — كما في الأصل
    else if (path === '/wallet/topup') channelTopup(null);
    else if (path === '/') setNotifsOpen(false);
    else if (path === '/account') {
      setNotifsOpen(false);
      setTab('account');
    } else if (path === '/wallet') {
      setNotifsOpen(false);
      setTab('wallet');
    } else if (path === '/offers' || path === '/rides') {
      // **«عروضي» و«رحلاتي» لسانان لا صفحتان** — وكانت سبعُ بطاقاتٍ حيّةٍ تفتح `/offers` فتقول «لم تُبنَ بعد» (وُجد على هواوي ٢٨/١٢، وهو
      // في المنشور 2247)
      setNotifsOpen(false);
      setPage(null);
      setTab(path === '/offers' ? 'offers' : 'rides');
    } else if (path === '/notifications' || path === '/account/notifications') setNotifsOpen(true);
    else if (path === '/rate') {
      if (rateOn && googleReviewAvailable()) void rateNow('push');
    } else if (accountPage) setPage(accountPage);
    // **ومسارٌ لا نعرفه إلى الرئيسيّة** كما في التطبيق الحاليّ (`path="*"`)
    else setTab('home');
  }, [channelTopup, payRequest, rateOn, startService, takeOffer, startOrder, askForOther, askLater, currencyNow]);
  // **رابطٌ من خارج التطبيق** (`core/src/links.ts`): بطاقةُ TAXO تُفتح ورمزُها مكتوب (`RedeemLink`)، وما بُني يُفتح بمساره، **والمسارُ
  // المجهولُ إلى الرئيسيّة** كما في التطبيق الحاليّ (`path="*"`). ولا يُفتح شيءٌ فوق رحلةٍ أو تذكرتها
  const [linkedCard, setLinkedCard] = useState('');
  useEffect(() => {
    if (page !== 'wallet-card') setLinkedCard('');
  }, [page]);
  // **وما فُتح من خارج التطبيق يعلو ما كان مفتوحاً** — يُطوى أوّلاً (رُئي على S21 في 2186: رابطُ «المحفظة» فُتح تحت صفحة البطاقة)
  const foldPages = () => {
    setPage(null);
    setDetailsId(null);
    setSupport(null);
    setUnconfirmedOpen(false);
  };
  const foldLatest = useRef(foldPages);
  foldLatest.current = foldPages;
  useLinks((link) => {
    if (inTrip) return;
    foldPages();
    const bare = link.path.replace(/\?.*$/, '');
    if (bare === '/redeem') {
      setNotifsOpen(false);
      setPage('wallet-card');
      setLinkedCard(redeemCodeOf(link));
    } else if (PAGE_OF_PATH[bare] || /^\/(rides|support|services)\/[^/]+$/.test(bare) || /^\/rides\/[^/]+\/(pay|rate|report)$/.test(bare) || LINKED.has(bare)) openPath(bare);
    else {
      setPage(null);
      setNotifsOpen(false);
      setTab('home');
      // **رابطُ «تقييمك يهمّنا»** (`RateRoute`): الرئيسيّةُ ثمّ بطاقةُ Google داخل التطبيق — ومطفأً المفتاحُ أو لا ملحقَ ⇒ الرئيسيّةُ وحدَها
      if (bare === '/rate' && app.feature(RATE_FLAG) && googleReviewAvailable()) void rateNow('push');
    }
  });

  // **اختصاراتُ الأيقونة والودجاتُ وزرّا إشعار الكابتن الغنيّ** (`lib/launcher` المنقول، وطرفُه الأصليُّ `modules/taxo-rider-native`):
  // شاشاتٌ تُفتح لا أفعالٌ تُنفَّذ — والرحلةُ تبقى بتأكيد الراكب في تذكرتها. وأثناء رحلةٍ لا تُفتح تذكرةٌ فوقها
  const shortcutDone = useCallback(() => setShortcut(null), []);
  /** تذكرةٌ تُفتح من خارج التطبيق: الرئيسيّةُ أوّلاً، وهي تفتحها حين تعرف الموضعَ والفئة */
  const fromOutside = (next: HomeShortcut) => {
    foldPages();
    // **وتذكرةٌ لم تُرسل أو بحثٌ مفتوحٌ لا يحجبان ما طلبه الآن** — كانت الودجةُ تُلمس ولا يحدث شيء (Note 20، ٣٠/١٢)
    setDraft(null);
    setSearching(null);
    setMapPick(null);
    setNotifsOpen(false);
    setTab('home');
    setShortcut(next);
  };
  useRiderLauncher(app.user?.country_code, (action) => {
    foldPages();
    if (action === 'topup') topupWith();
    else if (action === 'rides') {
      setPage(null);
      setNotifsOpen(false);
      setTab('rides');
    } else if (action === 'wallet' || action === 'loyalty') openPath(`/${action}`);
    else if (action === 'bookings') openPath('/account/bookings');
    else if (action.startsWith('go:')) openPath(action.slice(3));
    else if (ride === null) {
      const kind = action === 'ride_airport' ? 'airport' : action === 'ride_work' ? 'work' : 'home';
      // بلا بيتٍ أو عملٍ محفوظ ⇐ «أماكني» ليضيفه
      if (kind !== 'airport' && !places.some((place) => place.icon === kind)) {
        setPage('places');
        return;
      }
      fromOutside(kind);
    }
  });

  // **نقرةُ إشعار النظام** (`NotificationTaps` و`RideComms` في التطبيق الحاليّ): رسالةُ الكابتن تفتح المحادثة، وحملةٌ برابطٍ تفتح
  // شاشتَها، وما عداهما يفتح التطبيقَ على رحلته كما هو. **والإقلاعُ البارد**: تُحفظ النقرةُ حتى تُقرأ الرحلةُ من الخادم
  const [chatAsk, setChatAsk] = useState<string | null>(null);
  useEffect(() => {
    if (chatAsk === null || chatRideId !== chatAsk) return;
    setChatAsk(null);
    setTab('home');
    foldLatest.current();
    setChatOpen(true);
  }, [chatAsk, chatRideId]);
  const tapped = useRef<(link: string) => void>(() => undefined);
  tapped.current = (link) => {
    foldPages();
    openPath(link);
  };
  // **«وجدنا لك كابتناً»** (أمرُ المالك ٣١/١٢ الثاني) — بعد بحثٍ انتهى بلا أحد: ضغطتُه تفتح تأكيدَ الرحلة نفسِها جاهزاً، **ولا تطلبها وحدَها**
  const readyAgain = useRef<(rideId: string) => void>(() => undefined);
  readyAgain.current = (rideId) => {
    if (ride !== null && !ENDED.has(ride.status)) return;
    getRide(rideId)
      .then((last) => {
        foldPages();
        setTab('home');
        setDraft(draftOfRide(last, last.dropoff_address ?? tr('نقطة على الخريطة')));
      })
      .catch(() => undefined);
  };
  // **طبقةُ الرحلة** (`calls/Calls.tsx`) تستلم نقرةَ إشعار الرسالة والمكالمة: المكالمةُ شاشتُها فيها، والمحادثةُ لوحُها هنا — فما
  // تطلب فتحَه (نقرةٌ أو «راسِله بدلاً من ذلك») يُفتح من هنا
  const comms = useComms();
  const calling = comms?.call != null;
  const chatShown = useChatShown();
  chatShown.current = chatOpen;
  const asked = comms?.chat?.rideId ?? null;
  const closeAsked = comms?.closeChat;
  useEffect(() => {
    if (asked === null) return;
    setChatAsk(asked);
    closeAsked?.();
  }, [asked, closeAsked]);
  useEffect(() => {
    let handle: { remove: () => Promise<void> } | null = null;
    let gone = false;
    if (Capacitor.isPluginAvailable('PushNotifications')) {
      void PushNotifications.addListener('pushNotificationActionPerformed', (item) => {
        const data = (item.notification.data ?? {}) as Record<string, string>;
        if (routeCommsPush(data, 'tap')) return;
        if (data.type === 'captain_ready' && data.ride_id) {
          readyAgain.current(data.ride_id);
          return;
        }
        const link = data.type === 'campaign' ? data.link : data.type === 'invite_reward' ? '/offers/invite-goal' : undefined;
        if (link && link.startsWith('/') && !link.startsWith('//')) tapped.current(link);
      })
        .then((listener) => {
          if (gone) void listener.remove();
          else handle = listener;
        })
        .catch(() => undefined);
    }
    return () => {
      gone = true;
      void handle?.remove();
    };
    // المسجِّلُ واحدٌ ما دام الغلافُ مركّباً — وما يتبدّل يُقرأ من مراجعه
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // **الإشعارُ الحيّ وفقاعةُ الرحلة وودجاتُها** (`lib/ride-live` · `lib/rider-bubble` المنقولان): خلف مفاتيحها، والفقاعةُ باختيار
  // صاحبها من «الإعدادات». ما يُكتب للهاتف حالُ الرحلة وأسماءُ الأماكن وحدَها
  const tracking = isActive(ride) ? ride : null;
  // **أثناء الرحلة وحدَها تُقرأ حالُها كلَّ 25 ثانية** فوق القناة الحيّة (قِيس على S21 في 2190): قناةٌ ماتت بلا إغلاقٍ لا تقول شيئاً،
  // ولا سؤالَ يفشل فيظهر شريطُ الاتصال — دقيقتان منقطعتان والشاشةُ تعرض حالاً قديمة بلا خبر
  // **ولا يُحدَّث إلا بجوابٍ وصل**: `refresh` المنقولُ يقرأ الفشلَ «لا رحلة»، فيُسأل هنا أوّلاً — وسقوطُ السؤال هو ما يُظهر الشريط
  const onTrip = tracking !== null;
  const shownStatus = useRef(tracking?.status);
  shownStatus.current = tracking?.status;
  useEffect(() => {
    if (!onTrip) return undefined;
    const timer = setInterval(() => {
      getActiveRide()
        .then((now) => (now?.status === shownStatus.current ? null : refresh()))
        .catch(() => undefined);
    }, 25_000);
    return () => clearInterval(timer);
  }, [onTrip, refresh]);
  const approach = useApproachMinutes(tracking, driverPing);
  useRideLive(app.user?.country_code, tracking, approach);
  useRiderBubbleBridge({ country: app.user?.country_code, ride: tracking, approachMinutes: approach, places, recent: recents.map((row) => row.address) });
  useBubbleAction('where_to', () => fromOutside('search'), ride === null);
  const recentAt = (index: number) => {
    const row = recents[index];
    if (row) fromOutside({ kind: 'last', label: row.address, place: { id: `recent:${row.key}`, name: row.address, lat: row.point.lat, lng: row.point.lng } });
  };
  useBubbleAction('recent_0', () => recentAt(0), ride === null);
  useBubbleAction('recent_1', () => recentAt(1), ride === null);
  useBubbleAction('recent_2', () => recentAt(2), ride === null);

  /** «رحلاتي» فُتحت مرّةً — فتبقى مركّبةً بعدها */
  const [ridesSeen, setRidesSeen] = useState(false);
  useEffect(() => {
    if (tab === 'rides') setRidesSeen(true);
  }, [tab]);

  // **أقسامُ الشريط من إعداد الخادم** (`nav_bars.rider` لدولة الراكب — يضبطها المشرفُ من اللوحة) بشيفرة التطبيق الحاليّ نفسِها
  // (`lib/nav-bar.ts`): ما لا يُعرف يُسقط، وما لا يصحّ يعود إلى الافتراضيّ (رحلاتي · المحفظة · الرئيسيّة · عروضي · حسابي)
  const navKeys = app.country?.nav_bars?.rider;
  const bar = useMemo(() => barOf(navKeys), [navKeys]);
  /** **أقسامٌ يضعها المشرفُ في الشريط ولها صفحةٌ لا لسان** (نقاطي · أماكني · الدعوات · الإشعارات · المساعدة) — تُفتح فوقه، والرجوعُ إلى ما كان */
  const selectTab = useCallback((key: string) => {
    if (key === 'loyalty' || key === 'places' || key === 'referrals') setPage(key);
    else if (key === 'notifications') setNotifsOpen(true);
    else if (key === 'support') setSupport({ view: 'list' });
    else setTab(key);
  }, []);

  // **قراءةٌ عند كلِّ تنقّل** لا استفتاءٌ دوريّ — كالشريط الحاليّ؛ وشريطٌ بلا شارةٍ أهونُ من خطأ
  useEffect(() => {
    let live = true;
    unreadCount()
      .then((body) => {
        if (live) setUnread(Math.max(0, body.unread));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [tab]);

  const badge = unread > 99 ? '99+' : String(unread);
  const tabs: BarTab[] = bar.map((dest) => {
    const withBadge = dest.key === 'account' && unread > 0;
    return {
      key: dest.key,
      // قاموسُ الفرنسيّة بلا «عروضي» — كانت تبقى عربيّةً وحدَها بين أخواتها (هواوي، 2266)
      label: dest.key === 'offers' ? ui.pick(dest.label, 'Offres') : dest.label,
      icon: BAR_ICON[dest.key] ?? 'grid',
      home: dest.key === 'home',
      badge: withBadge ? badge : null,
      spoken: withBadge ? `${dest.label}، ${tr('إشعارات غير مقروءة')}: ${badge}` : dest.label,
    };
  });

  // زرُّ الرجوع في الهاتف: من أيِّ تبويبٍ إلى الرئيسيّة، ومن التذكرة إلى الرئيسيّة (الرحلةُ المطلوبة لا تُترك به — تُلغى
  // بزرّها)، ومن الرئيسيّة يخرج التطبيقُ كعادته
  useSecureScreen(app.feature('screen_secure') && (tab === 'wallet' || pay !== null || page?.startsWith('wallet') === true));
  const drafting = draft !== null && ride === null;
  const afterRide = after?.rideId ?? null;
  const detailsOpen = detailsId !== null;
  const supportOpen = support !== null;
  const pageOpen = page !== null;
  const payOpen = pay !== null;
  // **والتحديثُ المباشرُ لا يعيد التشغيلَ إلا والرئيسيّةُ وحدَها أمامه** — لا دفعَ ينتظر عودتَه ولا صفحةَ يكتب فيها
  useKeepApp(!calm || payOpen);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      // من صفحة الدفع أو نتيجته: إلى ما تحتها (والمحفظةُ تقرأ الخادمَ ثانيةً)
      if (payOpen && afterRide === null) {
        setPay(null);
        setWalletStamp((stamp) => stamp + 1);
        return true;
      }
      // من الدفع أو التقييم: إلى الرئيسيّة (كما في التطبيق الحاليّ — لا رجوعَ إلى رحلةٍ انتهت)
      if (afterRide !== null) {
        closeOutcome(afterRide);
        setAfter(null);
        setDetailsId(null);
        setNotifsOpen(false);
        setTab('home');
        return true;
      }
      // من البلاغ أو خيطه: إلى ما تحته
      if (supportOpen) {
        leaveSupport();
        return true;
      }
      // من تفاصيل الرحلة: إلى «رحلاتي»
      if (detailsOpen) {
        setDetailsId(null);
        return true;
      }
      // من «رحلةٌ لم يكتمل دفعها»: إلى الرئيسيّة — كـ«لاحقاً»
      if (unconfirmedOpen) {
        setUnconfirmedOpen(false);
        return true;
      }
      // من صفحةٍ من صفحات «حسابي»: إلى ما تحتها
      if (pageOpen) {
        setPage(null);
        return true;
      }
      // من الإشعارات (وما فُتح منها أُغلق قبلها): إلى الرئيسيّة
      if (notifsOpen) {
        setNotifsOpen(false);
        return true;
      }
      if (tab !== 'home') {
        setTab('home');
        return true;
      }
      if (drafting) {
        setDraft(null);
        return true;
      }
      return toBackground();
    });
    return () => sub.remove();
  }, [tab, drafting, afterRide, closeOutcome, unconfirmedOpen, notifsOpen, detailsOpen, supportOpen, leaveSupport, pageOpen, payOpen]);

  /** من الدفع أو التقييم إلى الرئيسيّة — والخاتمةُ تُطوى فلا تعود نافذتُها */
  const leaveAfter = () => {
    if (after !== null) closeOutcome(after.rideId);
    setAfter(null);
    setDetailsId(null);
    setNotifsOpen(false);
    setTab('home');
  };

  /** وجهةٌ اختيرت ⇒ التذكرة: من موضعه الآن إليها، بالفئة التي كانت مختارةً في الرئيسيّة */
  const destinationPicked = (from: Ordering | null, to: Target) => {
    setTab('home');
    const dropoff = { lat: to.lat, lng: to.lng };
    // تعديلُ الوجهة من التذكرة: الانطلاقُ والفئةُ والمحطّاتُ وبياناتُ الخدمة كما هي
    if (draft !== null) {
      setDraft({ ...draft, dropoff, dropoffName: to.name, dropoffAddress: to.address, noDestination: false });
      return;
    }
    if (from === null) return;
    if (from.near === null) {
      // لا موضعَ معروف ⇐ يختار الانطلاقَ بالدبّوس (`pick-pickup` في التطبيق الحاليّ)
      setAwaitingPickup(to);
      setMapPick({ near: null, center: from.center, airports: from.airports, purpose: 'pickup' });
      return;
    }
    setDraft({ pickup: from.near, pickupName: from.nearName ?? null, dropoff, dropoffName: to.name, dropoffAddress: to.address, category: from.category, service: from.service });
  };

  /** ما اختير من لوح البحث أو الخريطة — بحسب ما كان يُسأل عنه */
  const placePicked = (purpose: Purpose, place: Place) => {
    const { coordinates } = place;
    const address = place.address.trim() ? place.address : place.name;
    if (purpose === 'stop') {
      if (draft !== null) setDraft({ ...draft, stops: [...(draft.stops ?? []), { ...coordinates, address }] });
      return;
    }
    if (purpose === 'pickup') {
      if (draft !== null) {
        // ساعاتٌ بلا وجهة: وجهتُها نقطةُ انطلاقها
        setDraft({ ...draft, pickup: coordinates, pickupName: address, dropoff: draft.noDestination ? coordinates : draft.dropoff });
      } else if (ordering !== null && awaitingPickup !== null) {
        destinationPicked({ ...ordering, near: coordinates, nearName: address }, awaitingPickup);
      }
      setAwaitingPickup(null);
      return;
    }
    if (purpose === 'item') {
      // **مكانُ الغرض انطلاقاً وموضعُه الآن وجهةً** — وبلا موضعٍ معروفٍ يُسأل إلى أين يصله
      if (ordering === null) return;
      const from: Ordering = { ...ordering, near: coordinates, nearName: address };
      setOrdering(from);
      if (ordering.near !== null) destinationPicked(from, { name: tr('موقعي الحالي'), address: null, ...ordering.near });
      else setSearching({ near: null, center: ordering.center, airports: [], purpose: 'dropoff' });
      return;
    }
    destinationPicked(ordering, { name: place.name, address, lat: coordinates.lat, lng: coordinates.lng });
  };

  /** «بلا وجهة» — ساعاتٌ تُقال وجهاتُها للكابتن؛ تُرسل نقطةُ الانطلاق مكانَها */
  const skipDestination = () => {
    const pickup = draft?.pickup ?? ordering?.near ?? null;
    const category = draft?.category ?? ordering?.category ?? null;
    if (pickup === null || category === null) {
      setNotice(ui.pick('لم نعرف موقعك بعد. فعّل خدمةَ الموقع في الهاتف لنأخذك من مكانك، ثمّ اختر الوجهة.', 'Position inconnue. Activez la localisation pour que nous venions vous chercher, puis choisissez la destination.'));
      return;
    }
    setTab('home');
    setDraft({ hourly: HOURLY_START, ...draft, pickup, pickupName: draft?.pickupName ?? ordering?.nearName ?? null, dropoff: pickup, dropoffName: tr('بلا وجهة'), dropoffAddress: null, category, service: 'hourly', noDestination: true });
  };

  const askPlace = (purpose: Purpose) => {
    if (draft !== null) setSearching({ near: ordering?.near ?? draft.pickup, center: draft.pickup, airports: purpose === 'dropoff' ? (ordering?.airports ?? []) : [], purpose });
  };
  const service = draft?.service ?? ordering?.service;
  const searchTitle = (purpose: Purpose | undefined) =>
    purpose === 'pickup' ? tr('من أين تنطلق؟') : purpose === 'stop' ? tr('أضف محطة') : purpose === 'item' ? tr('أين غرضك؟') : service === 'fetch' ? tr('إلى أين يصلك؟') : service === 'parcel' ? ui.pick('إلى أين نوصل الطرد؟', 'Où livrer le colis ?') : service === 'hourly' ? ui.pick('سيارة بالساعة: إلى أين؟', 'À l’heure : où allez-vous ?') : undefined;

  const open = (target: HomeTarget) => {
    if (target.kind === 'account') {
      setTab('account');
      return;
    }
    if (target.kind === 'banner') {
      const { banner } = target;
      // رابطٌ خارجيّ يُفتح في متصفّح الهاتف كما في التطبيق الحاليّ — والداخليُّ يفتح شاشتَه
      if (banner.link_kind === 'external' && banner.link) {
        void Linking.openURL(banner.link).catch(() => undefined);
        return;
      }
      // **«اطلب الآن» و«اعرف السعر»** — رابطُها الرئيسيّةُ وهو فيها: تُفتح «إلى أين؟» بدل ضغطةٍ لا تفعل شيئاً
      if (banner.link_kind === 'internal' && banner.link === '/') setShortcut('search');
      else if (banner.link_kind === 'internal' && banner.link) openPath(banner.link);
      // بطاقةُ Google الرسميّة داخل التطبيق وحدَها — لا متجرَ ولا رابط، وإن لم يُظهرها Google فلا شيء
      else if (banner.link_kind === 'in_app_review') void rateNow('board');
      return;
    }
    if (target.kind === 'service') {
      // **بلاطةُ خدمةٍ تفتح ما يفعله الراكبُ بها** (`t2/ServiceRouteT2.tsx`): المجدولةُ ⇐ حجوزي · بين المدن ⇐ رحلاتُها · باقاتي · نقاطُ
      // الهدايا. وما يبدأ طلباً من الرئيسيّة (المطار · الطرد · بالساعة · «أغراضي») يفتح لوحَ البحث ثمّ تذكرتَه
      startService(target.key);
      return;
    }
    if (target.kind === 'notifications') {
      setNotifsOpen(true);
      return;
    }
    const started = target.chip ? undefined : (startingService.current ?? undefined);
    startingService.current = null;
    const from: Ordering = { near: target.near, center: target.center, airports: target.airports, category: target.category, service: started };
    setOrdering(from);
    if (target.chip) {
      const { place } = target.chip;
      // خانةُ «إلى العمل؟» سؤالٌ لا اسم — الوجهةُ باسم مكانها
      destinationPicked(from, { name: target.chip.kind === 'last' ? place.name : target.chip.label, address: place.name, lat: place.lat, lng: place.lng });
      return;
    }
    if (target.onMap && started === undefined) {
      setMapPick({ ...from, purpose: 'dropoff' });
      return;
    }
    setSearching({ ...from, purpose: started === 'fetch' ? 'item' : 'dropoff' });
  };

  const airportPicks = useMemo<Place[]>(
    () =>
      (searching?.airports ?? []).map((airport) => ({
        id: `airport:${airport.id}`,
        name: airport.name,
        address: '',
        coordinates: { lat: airport.lat, lng: airport.lng },
      })),
    [searching],
  );

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} onTouchStart={greetOnFirstTouch}>
      {/* الرئيسيّةُ تبقى حيّةً تحت التبويبات الأخرى — العودةُ إليها بلا إعادة تحميل، ولا تسأل الخادمَ وهي مغطّاة */}
      <View style={[styles.fill, tab === 'home' && !inTrip ? null : styles.hidden]} pointerEvents={tab === 'home' && !inTrip ? 'auto' : 'none'}>
        <RiderHome
          active={tab === 'home' && page === null && !inTrip && searching === null && mapPick === null && !unconfirmedOpen && !notifsOpen && !game.playing}
          onOpen={open}
          shortcut={shortcut}
          onShortcutDone={shortcutDone}
          // **المقودُ يظهر حين تعمل الضغطةُ وحدَه** (أمرُ المالك ٣١/١٢: «لا ضغطة بلا جواب»)
          onPlay={gameOn && after === null ? play : undefined}
          intro={intro.visible ? { onPlay: play, onClose: intro.end } : null}
          strip={
            (unconfirmed !== null && unconfirmed.items.length > 0) || app.user?.suspension || app.user?.phone_pending || chosen !== null ? (
              <>
                <OfferBar />
                <PhoneNotice onOpen={() => setPage('profile')} />
                <UnconfirmedStrip data={unconfirmed} onOpen={() => setUnconfirmedOpen(true)} />
              </>
            ) : null
          }
        />
      </View>
      {/* **الرحلة** مكانَ الرئيسيّة: من التذكرة حتى تُطوى الخاتمة — والشريطُ السفليُّ فوقها كما في اللوحة */}
      {inTrip ? (
        <View style={[styles.fill, tab === 'home' ? null : styles.hidden]} pointerEvents={tab === 'home' ? 'auto' : 'none'}>
          <RiderTrip
            draft={draft}
            ride={ride}
            rideName={rideName}
            unread={unread}
            onRequested={(name) => {
              setRideName(name);
              setDraft(null);
            }}
            onPay={(rideId) => setAfter({ rideId, step: 'pay' })}
            onRate={(rideId) => setAfter({ rideId, step: 'rate' })}
            onBack={() => setDraft(null)}
            onEdit={() => askPlace('dropoff')}
            onDraft={setDraft}
            onAddStop={() => askPlace('stop')}
            onEditPickup={() => askPlace('pickup')}
            onBooked={() => {
              setDraft(null);
              setPage('bookings');
            }}
            onRetry={setDraft}
            onClosed={() => setDraft(null)}
            onPlay={gameOn ? play : undefined}
            onBell={() => setNotifsOpen(true)}
            onMe={() => setTab('account')}
            onCall={comms?.canCall ? comms.startCall : undefined}
            onMessage={() => setChatOpen(true)}
            unreadMessages={chat.unread}
          />
        </View>
      ) : null}
      {/* **رحلاتي** — تبقى حيّةً تحت غيرها بعد أوّل فتح (مرشّحُها وما حُمّل منها)، وتقرأ الخادمَ عند كلِّ ظهور */}
      {ridesSeen ? (
        <View style={[styles.fill, tab === 'rides' ? null : styles.hidden]} pointerEvents={tab === 'rides' ? 'auto' : 'none'}>
          <Rides
            active={tab === 'rides' && after === null}
            onHome={() => setTab('home')}
            onBookings={() => setPage('bookings')}
            // كلُّ بطاقةٍ تفتح تفاصيلَ رحلتها (كما في التطبيق الحاليّ) — ومنها «إكمال الدفع» لمن انتهت رحلتُه وهو خارج التطبيق
            onOpenRide={(item) => setDetailsId(item.ride.id)}
          />
        </View>
      ) : null}
      {/* **حسابي** — صفوفُه تفتح صفحاتِها فوق الشريط */}
      {tab === 'account' ? (
        <View style={styles.fill}>
          <Account onPage={setPage} onNotifications={() => setNotifsOpen(true)} onMeasure={onMeasure} />
        </View>
      ) : null}
      {/* **المحفظة** — القراءةُ كاملةً، وأبوابُها تفتح صفحاتِها */}
      {tab === 'wallet' ? (
        <View style={styles.fill}>
          <Wallet stamp={walletStamp} onPath={openPath} onChannel={(amount, channel) => channelTopup({ amount, channel })} onPay={payRequest} topupAsk={topupAsk} onTopupAskTaken={() => setTopupAsk(null)} />
        </View>
      ) : null}
      {/* **عروضي** — زرُّ كلِّ عرضٍ إلى حيث يُستعمل: الرئيسيّةُ لطلب مشوار، وصفحةُ الدعوة */}
      {tab === 'offers' ? (
        <View style={styles.fill}>
          <Offers onPath={openPath} onUse={takeOffer} onInviteGoal={(offer) => setPage(offer === 'big' ? 'invite-goal' : 'invite-goal-small')} />
        </View>
      ) : null}

      {/* مرّةً في عمر الجهاز، **وعلى الرئيسيّة وحدَها ولا رحلة** — لا يغطّي طلباً ولا ورقة */}
      {women.notice && tab === 'home' && !inTrip ? (
        <WomenNotice text={tr('تم تفعيل الوضع النسائي — يمكنك إطفاؤه من الإعدادات')} closeLabel={tr('إغلاق')} bottom={noticeAt + 6} onClose={womenTheme.dismiss} />
      ) : null}

      {/* `lab`: زرُّ تبديل صيغ الشريط — في النسخة التجريبيّة وحدَها حتى يختار المالك (أمرُ ٢٤/١٢ البند ٣).
          **في «حسابي» وحدَه**: قِيس على S21 (2072) أنه فوق الرئيسيّة يغطّي صفَّ الخدمات */}
      <FloatBar tabs={tabs} active={tab} onSelect={selectTab} lab={IS_TRIAL && tab === 'account'} />

      {app.user ? (
        <PlaceSearch
          open={searching !== null}
          onClose={() => setSearching(null)}
          country={app.user.country_code}
          userId={app.user.id}
          near={searching?.near ?? null}
          mapToken={app.config?.providers.mapbox?.public_token ?? null}
          ownPlaces={app.feature('map_places_enabled')}
          voice={app.feature(VOICE_FLAG)}
          voicePhrase={app.feature(VOICE_PHRASE_FLAG)}
          places={places}
          recents={recents}
          title={searchTitle(searching?.purpose)}
          airports={airportPicks}
          onPick={(place) => placePicked(searching?.purpose ?? 'dropoff', place)}
          onSkip={service === 'hourly' && (searching?.purpose ?? 'dropoff') === 'dropoff' ? skipDestination : undefined}
          onHere={
            searching?.purpose === 'pickup' && ordering?.near && draft !== null
              ? () => setDraft({ ...draft, pickup: ordering.near ?? draft.pickup, pickupName: null, dropoff: draft.noDestination ? (ordering.near ?? draft.pickup) : draft.dropoff })
              : undefined
          }
          // لوحُ البحث يُغلق نفسَه ثمّ ينادي هذا — فما كان فيه (الموضعُ والوسط) يُحمل إلى الخريطة
          onPickOnMap={() => setMapPick(searching)}
          onPlacesChanged={refreshPlaces}
        />
      ) : null}

      {mapPick !== null ? (
        <MapPick
          open
          onClose={() => {
            setMapPick(null);
            setAwaitingPickup(null);
          }}
          target={
            mapPick.purpose === 'pickup'
              ? tr('نقطة الانطلاق')
              : mapPick.purpose === 'item'
                ? ui.pick('مكان غرضك', 'l’endroit de votre objet')
                : mapPick.purpose === 'stop'
                  ? ui.pick('المحطة', 'l’arrêt')
                  : undefined
          }
          start={mapPick.near ?? mapPick.center}
          here={mapPick.near}
          startUnknown={mapPick.near === null && mapPick.purpose === 'pickup' && draft === null}
          mapToken={app.config?.providers.mapbox?.public_token ?? null}
          onPick={(place) => {
            setMapPick(null);
            placePicked(mapPick.purpose ?? 'dropoff', place);
          }}
          // **«انطلق من هنا»** على مكانٍ لُمس (كما في التطبيق القديم) — ثمّ يُسأل عن الوجهة إن لم تُختر بعد
          onPickup={
            (mapPick.purpose ?? 'dropoff') === 'dropoff' && ordering !== null && ordering.service === undefined
              ? ({ coordinates, name }) => {
                  setMapPick(null);
                  if (draft !== null) {
                    setDraft({ ...draft, pickup: coordinates, pickupName: name });
                    return;
                  }
                  setOrdering({ ...ordering, near: coordinates, nearName: name });
                  setSearching({ near: coordinates, center: coordinates, airports: ordering.airports, purpose: 'dropoff' });
                }
              : undefined
          }
          onSearch={() => {
            const from = mapPick;
            setMapPick(null);
            setSearching(from);
          }}
        />
      ) : null}

      {/* **الإشعارات** — تحت ما يُفتح منها (ما لم يكتمل دفعُه والتفاصيلُ والدعم)، وفوق الشريط */}
      {notifsOpen && after === null ? (
        <View style={[styles.fill, styles.over, { backgroundColor: ui.c.ground }]}>
          <PageTexture />
          <Notifications onBack={() => setNotifsOpen(false)} onNavigate={openPath} />
        </View>
      ) : null}

      {/* **صفحاتُ «حسابي»** — فوق الشريط والإشعارات، وتحت الدعم (فـ«طلباتي» تُفتح من المساعدة فوقها) */}
      {page !== null && after === null ? (
        <View style={[styles.fill, styles.over, { backgroundColor: ui.c.ground }]}>
          <PageTexture />
          {page === 'profile' ? (
            <Profile onBack={() => setPage(null)} />
          ) : page === 'help' ? (
            <Help onBack={() => setPage(null)} onSupport={() => setSupport({ view: 'list' })} />
          ) : page === 'legal' ? (
            <Legal onBack={() => setPage(null)} />
          ) : page === 'cards' ? (
            <Cards onBack={() => setPage(null)} />
          ) : page === 'delete' ? (
            <DeleteAccount onBack={() => setPage(null)} onTransfer={() => setPage('wallet-transfer')} />
          ) : page === 'settings' ? (
            <Settings onBack={() => setPage(null)} />
          ) : page === 'permissions' ? (
            <Permissions onBack={() => setPage(null)} />
          ) : page === 'places' ? (
            <Places onBack={() => setPage(null)} />
          ) : page === 'referrals' ? (
            <Referrals onBack={() => setPage(null)} />
          ) : page === 'invite-goal' || page === 'invite-goal-small' ? (
            <InviteGoalPage
              offer={page === 'invite-goal' ? 'big' : 'small'}
              onBack={() => setPage(null)}
              onRide={() => {
                setPage(null);
                setTab('home');
              }}
            />
          ) : page === 'bookings' ? (
            <Bookings
              onBack={() => setPage(null)}
              onOpenRide={setDetailsId}
              onAgain={(booking) => {
                setPage(null);
                setTab('home');
                setDraft({
                  pickup: { lat: booking.pickup_lat, lng: booking.pickup_lng },
                  pickupName: booking.pickup_address,
                  dropoff: { lat: booking.dropoff_lat, lng: booking.dropoff_lng },
                  dropoffName: booking.dropoff_address ?? tr('نقطة على الخريطة'),
                  dropoffAddress: booking.dropoff_address,
                  category: booking.vehicle_category,
                });
              }}
            />
          ) : page === 'commute' ? (
            <CommutePlanScreen onBack={() => setPage(null)} onCommutes={() => setPage('commutes')} onTopup={() => topupWith()} />
          ) : page === 'commutes' ? (
            <CommutesScreen onBack={() => setPage(null)} onNew={() => setPage('commute')} />
          ) : page === 'intercity' ? (
            <IntercityScreen onBack={() => setPage(null)} onBookings={() => setPage('intercity-bookings')} onTopup={() => topupWith()} />
          ) : page === 'intercity-bookings' ? (
            <IntercityBookingsScreen onBack={() => setPage(null)} onTrips={() => setPage('intercity')} />
          ) : page === 'women' ? (
            <WomenServiceScreen onBack={() => setPage(null)} />
          ) : page === 'wallet-card' ? (
            <CardRedeem key={linkedCard} initialCode={linkedCard} onBack={toWallet} onWallet={toWallet} />
          ) : page === 'wallet-topup' ? (
            <WalletTopup handoff={channelAsk} onBack={fromWallet} onWallet={toWallet} />
          ) : page === 'wallet-transfer' ? (
            <Transfer onBack={toWallet} onWallet={toWallet} />
          ) : page === 'place-cards' ? (
            <PlaceCards onBack={() => setPage(null)} />
          ) : page === 'loyalty' ? (
            <Loyalty onBack={fromWallet} />
          ) : page === 'plans' ? (
            <Plans onBack={fromWallet} />
          ) : page === 'packages' ? (
            <Packages
              onBack={fromWallet}
              onHome={() => {
                setPage(null);
                setTab('home');
              }}
              onTopup={topupWith}
              onPay={payRequest}
              onCard={() => setPage('wallet-card')}
            />
          ) : page === 'gift-points' ? (
            // الرجوعُ إلى حيث فُتحت: من طريق الهدية في الرئيسيّة إلى الرئيسيّة (كان يذهب إلى المحفظة — هواوي، 2260)
            <GiftPoints onBack={fromWallet} onReferrals={() => setPage('referrals')} />
          ) : page === 'feedback' || page === 'feedback-mine' ? (
            <Feedback key={page} mine={page === 'feedback-mine'} onBack={() => setPage(null)} />
          ) : (
            <Licenses onBack={() => setPage(null)} />
          )}
        </View>
      ) : null}

      {/* **«شحن الرصيد» بطرق السوق و«نتيجة الدفع»** — فوق المحفظة وصفحات «حسابي»، وتحت الدعم وما بعد الرحلة */}
      {pay !== null && after === null ? (
        <View style={[styles.fill, styles.over, { backgroundColor: ui.c.ground }]}>
          <PageTexture />
          {pay.view === 'request' ? (
            <PayRequest
              key={pay.round}
              handoff={pay.handoff}
              onBack={payToWallet}
              onWallet={payToWallet}
              onSupport={() => {
                setPay(null);
                setPage('help');
              }}
            />
          ) : (
            <PayReturn
              key={pay.requestId}
              requestId={pay.requestId}
              onBack={payToWallet}
              onWallet={payToWallet}
              // «حاول مرّةً أخرى»: صفحةُ الشحن بالمبلغ نفسِه وطريقتِه
              onRetry={(amount, methodId) => payRequest({ amount, ...(methodId ? { methodId } : {}) })}
              onSupport={() => {
                setPay(null);
                setPage('help');
              }}
            />
          )}
        </View>
      ) : null}

      {/* **«رحلةٌ لم يكتمل دفعها»** — صفحةٌ كاملةٌ فوق الشريط؛ «ادفع الآن» يفتح شاشةَ الدفع فوقها برقم رحلتها */}
      {unconfirmedOpen && after === null ? (
        <View style={[styles.fill, styles.over, { backgroundColor: ui.c.ground }]}>
          <PageTexture />
          <Unconfirmed onHome={closeUnconfirmed} onPay={(rideId) => setAfter({ rideId, step: 'pay' })} />
        </View>
      ) : null}

      {/* **تفاصيلُ الرحلة** — صفحةٌ كاملةٌ فوق الشريط؛ «إكمال الدفع» و«قيّم هذه الرحلة» يفتحان شاشتَيهما فوقها */}
      {detailsId !== null && after === null ? (
        <View style={[styles.fill, styles.over, { backgroundColor: ui.c.ground }]}>
          <PageTexture />
          <RideDetails
            rideId={detailsId}
            onBack={() => setDetailsId(null)}
            onPay={(rideId) => setAfter({ rideId, step: 'pay' })}
            onRate={(rideId) => setAfter({ rideId, step: 'rate' })}
            onReport={(rideId, kind) => setSupport({ view: 'report', rideId, kind })}
            onAgain={(old) => {
              // «أعد الطلب»: النقطتان وعنوانُ الوجهة وحدَها (المحطّاتُ لا تُنسخ) — والتذكرةُ تسعّر من جديد
              setDetailsId(null);
              setNotifsOpen(false);
              setTab('home');
              setDraft({
                pickup: old.pickup,
                dropoff: old.dropoff,
                dropoffName: old.dropoff_address ?? tr('نقطة على الخريطة'),
                dropoffAddress: old.dropoff_address,
                category: old.vehicle_category,
              });
            }}
          />
        </View>
      ) : null}

      {/* **البلاغُ وخيطُه وطلباتي** — صفحاتٌ كاملةٌ فوق تفاصيل الرحلة؛ البلاغُ المرسَل يحلّ محلَّه خيطُه (كما في الأصل) */}
      {support !== null && after === null ? (
        <View style={[styles.fill, styles.over, { backgroundColor: ui.c.ground }]}>
          <PageTexture />
          {support.view === 'report' ? (
            <ReportRide
              rideId={support.rideId}
              kind={support.kind}
              onBack={() => setSupport(null)}
              onOpened={(ticketId) => setSupport({ view: 'thread', ticketId })}
            />
          ) : support.view === 'thread' ? (
            <SupportThread ticketId={support.ticketId} onBack={leaveSupport} />
          ) : (
            <SupportList onBack={() => setSupport(null)} onOpen={(ticketId) => setSupport({ view: 'thread', ticketId, fromList: true })} />
          )}
        </View>
      ) : null}

      {/* **ما بعد الرحلة** — الدفعُ ثمّ التقييم: شاشتان تملآن الشاشة فوق الشريط (كما في التطبيق الحاليّ: بلا شريط) */}
      {after !== null ? (
        <View style={[styles.fill, styles.over, { backgroundColor: ui.c.ground }]}>
          <PageTexture />
          {after.step === 'pay' ? (
            <Pay rideId={after.rideId} onHome={leaveAfter} onRate={() => setAfter({ rideId: after.rideId, step: 'rate' })} />
          ) : (
            <Rate rideId={after.rideId} onHome={leaveAfter} />
          )}
        </View>
      ) : null}

      {/* **لعبةُ القيادة** — تحت المكالمة والبلاغات، والقبولُ والوصولُ بطاقةٌ فوقها */}
      {game.playing ? <DriveGame onClose={game.close} interrupt={game.interrupt} hold={calling} onProblem={reportGameProblem} /> : null}

      <Sheet open={notice !== null} onClose={() => setNotice(null)} title={ui.pick('موقعك', 'Votre position')} testID="notice-sheet">
        <View style={styles.sheetBody}>
          <Txt v="body" color={ui.c.muted} testID="notice-text">
            {notice ?? ''}
          </Txt>
          <Button testID="notice-ok" label={ui.pick('حسناً', 'D’accord')} kind="ink" size="md" onPress={() => setNotice(null)} />
        </View>
      </Sheet>

      {/* **بطاقةٌ واحدةٌ عند الفتح** — لا فوق تعريف اللعبة ولا ورقةٍ أخرى، ولا أثناء طلبٍ أو رحلة (`calm`) */}
      <EmailCard calm={calm && notice === null} door={emailDoor} />
      <InviteGoalSheet goal={inviteGoal} calm={calm && !intro.visible && notice === null} onOpen={() => setPage(inviteGoal?.offer === 'small' ? 'invite-goal-small' : 'invite-goal')} />

      <ChatSheet
        testID="trip-chat"
        open={chatOpen && chatRideId !== null}
        onClose={() => setChatOpen(false)}
        title={ride?.driver?.name ?? ui.pick('الكابتن', 'Chauffeur')}
        lines={chat.lines}
        loading={chat.loading}
        notice={chat.thread?.notice ?? null}
        canWrite={chat.thread?.open === true}
        closedText={ui.pick('المحادثة غير متاحة الآن', 'La conversation n’est pas disponible')}
        error={chat.error}
        maxChars={chat.thread?.max_chars ?? 300}
        stickers={nashmi.stickers ? RIDER_STICKERS : NO_STICKERS}
        stickerArt={nashmi.stickers}
        onSend={chat.send}
        onReport={chat.report}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  fill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  hidden: { opacity: 0 },
  // فوق الشريط العائم (الشريطُ مرفوعٌ بظلّه) — الدفعُ والتقييمُ بلا شريط
  over: { zIndex: 50, elevation: 50 },
  sheetBody: { gap: space.xxl, paddingBottom: space.md },
});
