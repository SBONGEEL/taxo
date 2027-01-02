// **غلافُ تطبيق الكابتن بعد الدخول** — الشريطُ السفليُّ العائم بتبويباته (لوحة ج: الأرباح · رحلاتي · الرئيسيّة · المستوى · حسابي)
// وما يفتحه كلٌّ منها، وفوقه بلاغاتُ المقبس. **الشريطُ ثابتٌ في مكانه، وحركتُه أهدأ والكابتنُ متّصل** (أمرُ المالك ٢٤/١٢).
//
// **ما بُني وما لم يُبنَ — مكتوبٌ على الشاشة لا مسكوتٌ عنه**: الرئيسيّةُ بحالاتها الخمس مبنيّة. وما لم تصله الدفعاتُ بعد (الأرباح،
// رحلاتي، المستوى، الاشتراك، المركبة، الإشعارات، بلاغُ الطريق، محادثةُ الرحلة ومكالمتُها) يقول ذلك بنصٍّ صريحٍ وله مخرج — **علامةُ
// نسخةٍ تجريبيّة** تُزال واحدةً واحدةً مع كلِّ دفعة، ولا يبقى منها شيءٌ قبل أن يُقال «جاهز».

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, AppState, BackHandler, Image, Linking, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IS_TRIAL, elevation, noteScreen, redeemCodeOf, space, toBackground, useLinks, useSecureScreen, useKeepApp } from '@taxo/core';
import { holdSheets, type BarTab, Button, ChatSheet, dismissOpening, DriveGame, EmailCard, FloatBar, LineIcon, type LineName, type NashmiStickerText, OrangeHeader, PageTexture, Press, Sheet, StateView, Txt, useBarClearance, useUi, WomenNotice, useGameIntro } from '@taxo/ui';

import type { Ride } from '@/api/types';
import { dismissNotice, presentNotice, useNotices } from '@/components/PushNotices';
import { reportGameProblem } from '@/lib/crash-reports';
import { claimCaptainOpening, UNCONFIRMED_FLAG, refreshCaptainUnconfirmed } from '@/lib/attention';
import { useFeature } from '@/lib/config';
import { tr } from '@/lib/i18n';
import { barOf } from '@/lib/nav-bar';
import { useDriver } from '@/lib/driver';
import { destinationFor } from '@/lib/notification-route';
import { listenToPush } from '@/lib/push';
import { RATE_FLAG, googleReviewAvailable, rateNow } from '@/lib/rate-prompt';
import { isActive, useRide } from '@/lib/ride';
import { useComms } from '@/lib/comms';
import { routeCommsPush } from '@/lib/trip-comms';

import { Account } from './account/Account';
import { type CaptainPage, PAGE_OF_PATH } from './account/pages';
import { Advances } from './account/Advances';
import { Calls, useChatShown } from './calls/Calls';
import { Cards } from './account/Cards';
import { DeleteAccount } from './account/DeleteAccount';
import { Feedback } from './account/Feedback';
import { Founder } from './account/Founder';
import { Garage } from './account/Garage';
import { SkinStore } from './account/SkinStore';
import { Licenses } from './account/Licenses';
import { Offers } from './account/Offers';
import { Permissions } from './account/Permissions';
import { Referrals } from './account/Referrals';
import { Restore } from './account/Restore';
import { Savings } from './account/Savings';
import { SellCards } from './account/SellCards';
import { Settings } from './account/Settings';
import { Subscription } from './account/Subscription';
import { WomenMode } from './account/WomenMode';
import { Vehicle } from './account/Vehicle';
import { Missions } from './missions/Missions';
import { CaptainHome, type HomeTarget } from './home/CaptainHome';
import { GiftSheets } from './home/GiftSheets';
import { CliqTransfer } from './pay/CliqTransfer';
import { WelcomeSheet } from './home/WelcomeSheet';
import { Earnings } from './earnings/Earnings';
import { Notifications } from './notifications/Notifications';
import { PhoneNotice } from './PhoneNotice';
import { useNativeCrashReports } from '@/lib/native-crash';
import { Unconfirmed, UnconfirmedNote, useCaptainWaiting } from './pay/Unconfirmed';
import { Dispute } from './rides/Dispute';
import { RideDetails } from './rides/RideDetails';
import { Rides } from './rides/Rides';
import { Commutes } from './scheduled/Commutes';
import { Guarantees } from './scheduled/Guarantees';
import { Intercity } from './scheduled/Intercity';
import { Parcels } from './services/Parcels';
import { Services, serviceTarget } from './services/Services';
import { greetOnFirstTouch } from './sound-greeting';
import { womenTheme } from './women-theme';
import { CardPass } from './wallet/CardPass';
import { CardPay, type CardPayHandoff } from './wallet/CardPay';
import { CardRedeem } from './wallet/CardRedeem';
import { PayRequest, type PayRequestHandoff } from './wallet/PayRequest';
import { PayReturn } from './wallet/PayReturn';
import { takeReturn } from './wallet/checkout';
import { GiftPoints } from './wallet/GiftPoints';
import { Debt } from './wallet/Debt';
import { Ledger, Wallet, Withdrawals } from './wallet/Wallet';
import { ReportRide, SupportList, SupportThread } from './support/Support';
import { emailDoor } from './email-door';
import { IphoneStart, useIphoneNearby } from './iphone';
import { OfferQuestion } from './offers/OfferQuestion';
import { useAppState } from './state';
import { Collect } from './trip/Collect';
import { EMERGENCY_EVENT } from './trip/Extras';
import { useTripChat } from './trip/useTripChat';
import { setTrialSpeed, useDriveGame, useMoving } from './game';
import { NearbyRequest } from './nearby/NearbyRequest';

/** ملصقاتُ الكابتن من العبارات الأربع المعتمدة — ما يقوله كابتنٌ لراكبه وهو متوقّفٌ عنده */
const CAPTAIN_STICKERS: readonly NashmiStickerText[] = ['وصلت', 'ولا يهمّك'];
const NO_STICKERS: readonly NashmiStickerText[] = [];

/** ما يفتحه رابطٌ من الخارج غيرَ صفحات `PAGE_OF_PATH` — مساراتُ `openPath` المبنيّة */
const LINKED: ReadonlySet<string> = new Set(['/support', '/wallet', '/wallet/pay', '/wallet/earnings', '/wallet/ledger', '/wallet/withdrawals', '/wallet/card', '/gift-points', '/account/debt', '/account/missions', '/payments/unconfirmed', '/card-pass', '/account', '/rides', '/notifications', '/account/notifications']);

/** أيقونةُ كلِّ قسمٍ في الشريط بمفتاحه في `lib/nav-bar.ts` — الأقسامُ العشرةُ المسموحة للكابتن */
const BAR_ICON: Record<string, LineName> = {
  home: 'home',
  earnings: 'earnings',
  rides: 'rides',
  missions: 'level',
  account: 'account',
  notifications: 'bell',
  subscription: 'card',
  garage: 'garage',
  referrals: 'group',
  support: 'help',
};

export function Shell({ onMeasure }: { onMeasure: () => void }) {
  return (
    <Calls>
      <Tabs onMeasure={onMeasure} />
    </Calls>
  );
}

function Tabs({ onMeasure }: { onMeasure: () => void }) {
  const ui = useUi();
  const app = useAppState();
  const { online, offer, ride: latest, offerPushed } = useRide();
  // **الرحلةُ المنتهيةُ أو الملغاةُ ليست رحلةً جارية** — المزوّدُ يُبقيها بحالتها الأخيرة (كما في الأصل، ورئيسيّتُه ترسمها بـ`isActive`)، فكان الغلافُ
  // بعد كلِّ إلغاءٍ يحسبه «في رحلة»: لا سؤالَ عن السبب، ولا لعبةَ، ولا صفحةَ من «حسابي» تُفتح حتى يخرج من التطبيق ويعود (S21، ١/١/٢٠٢٧)
  const ride = isActive(latest) ? latest : null;
  // **محادثةُ الرحلة وملصقاتُ نشمي** (الأمرُ الخامس ٢٥/١٢، البند ٨): اللوحُ يفتحه زرُّ «رسالة» وحدَه — **لا شيءَ يُفتح على شاشة
  // الكابتن من تلقاء نفسه**. وملصقاتُه ورسمُ نشمي **وهو متوقّفٌ عند الراكب فقط** (`arrived`)؛ وهو يقود تُقرأ العباراتُ نصّاً بلا رسم.
  const [chatOpen, setChatOpen] = useState(false);
  const chatRideId = ride?.id ?? null;
  const chat = useTripChat(chatRideId, chatOpen, 'driver');
  const nashmiStickers = app.feature('nashmi_enabled') && app.feature('nashmi_stickers_enabled') && ride?.status === 'arrived';
  useEffect(() => {
    if (chatRideId === null) setChatOpen(false);
  }, [chatRideId]);
  // **نقرةُ إشعار الرسالة تفتح المحادثة** — وكانت تُبتلع: لا طبقةَ تسمعها في هذه النسخة (`setCommsPushRoute` بلا مسجِّل). **وفي
  // الإقلاع البارد** تنتظر حتى تُقرأ الرحلةُ من الخادم. والواصلُ والمحادثةُ مفتوحةٌ لا بلاغَ له فوقها
  const [chatAsk, setChatAsk] = useState<string | null>(null);
  useEffect(() => {
    if (chatAsk === null || chatRideId !== chatAsk) return;
    setChatAsk(null);
    setChatOpen(true);
  }, [chatAsk, chatRideId]);
  // طبقةُ الرحلة (`calls/Calls.tsx`) تستلم نقرةَ إشعار الرسالة والمكالمة — وما تطلب فتحَه من محادثةٍ يُفتح هنا
  const comms = useComms();
  const chatShown = useChatShown();
  chatShown.current = chatOpen;
  const asked = comms?.chat?.rideId ?? null;
  const closeAsked = comms?.closeChat;
  useEffect(() => {
    if (asked === null) return;
    setChatAsk(asked);
    closeAsked?.();
  }, [asked, closeAsked]);
  const [tab, setTab] = useState('home');
  /** اسمُ ما ضُغط ولم يُبنَ بعد — يُقال في لوحٍ وله مخرج */
  /** رحلةٌ أُنهيت للتوّ — شاشةُ تحصيلها تعلو كلَّ شيء حتى يُغلقها */
  const [settling, setSettling] = useState<Ride | null>(null);
  /** تفاصيلُ رحلةٍ مفتوحة (من «رحلاتي») */
  const [detailsId, setDetailsId] = useState<string | null>(null);
  /** صفحةُ «فتح نزاع» فوق التفاصيل، وعدّادٌ يعيد قراءةَ التفاصيل بعد إرساله */
  const [disputing, setDisputing] = useState(false);
  const [detailsRound, setDetailsRound] = useState(0);
  /** الدعم: شكوى على رحلة ⇐ خيطُها، أو «طلباتي ومحادثات الدعم» من «حسابي» */
  const [support, setSupport] = useState<{ view: 'report'; rideId: string } | { view: 'thread'; ticketId: string; fromList?: boolean } | { view: 'list' } | null>(null);
  /** الرجوعُ من صفحة دعم: خيطٌ فُتح من «طلباتي» يعود إليها (كما في الأصل)، وغيرُه إلى ما تحته */
  const leaveSupport = useCallback(() => setSupport((now) => (now?.view === 'thread' && now.fromList ? { view: 'list' } : null)), []);
  /** «رحلاتي» فُتحت مرّةً — فتبقى مركّبةً بعدها */
  const [ridesSeen, setRidesSeen] = useState(false);
  useEffect(() => {
    if (tab === 'rides') setRidesSeen(true);
  }, [tab]);

  // **أقسامُ الشريط من إعداد الخادم** (`nav_bars.captain` لدولة الكابتن — يضبطها المشرفُ من اللوحة) بشيفرة التطبيق الحاليّ نفسِها
  // (`lib/nav-bar.ts`): ما لا يُعرف يُسقط، وما لا يصحّ يعود إلى الافتراضيّ
  const navKeys = app.country?.nav_bars?.captain;
  const bar = useMemo(() => barOf(navKeys), [navKeys]);
  /** **أقسامٌ يضعها المشرفُ في الشريط ولها صفحةٌ لا لسان** (الاشتراك · المرآب · ادعُ واربح · الإشعارات · المساعدة) — تُفتح فوقه */
  const selectTab = useCallback((key: string) => {
    if (key === 'subscription' || key === 'garage' || key === 'referrals') setPage(key);
    else if (key === 'notifications') setNotifsOpen(true);
    else if (key === 'support') setSupport({ view: 'list' });
    else setTab(key);
  }, []);
  const tabs: BarTab[] = bar.map((dest) => ({
    key: dest.key,
    label: dest.label,
    icon: BAR_ICON[dest.key] ?? 'grid',
    home: dest.key === 'home',
    badge: null,
    spoken: dest.label,
  }));

  // **الطلبُ والرحلةُ يعلوان كلَّ تبويب** — كبطاقة الطلب في التطبيق الحاليّ: تظهر فوق أيِّ شاشة
  const urgent = offer !== null || ride !== null;
  const barClearance = useBarClearance();
  const women = womenTheme.use();
  useEffect(() => {
    if (urgent) {
      setTab('home');
      setDetailsId(null);
      setDisputing(false);
      setSupport(null);
      setWaitingOpen(false);
      setNotifsOpen(false);
      Keyboard.dismiss();
    }
  }, [urgent]);
  const offered = offer !== null;
  useEffect(() => {
    holdSheets(offered);
    return () => holdSheets(false);
  }, [offered]);
  // قبِل فصار في رحلة ⇒ ما كان مفتوحاً مضى؛ ولا تعود صفحتُه بعد الإنهاء
  const riding = ride !== null;
  useEffect(() => {
    if (riding) setPage(null);
  }, [riding]);
  const detailsOpen = detailsId !== null;
  const supportOpen = support !== null;

  // **«ركّابٌ ينتظرون تأكيدك» عند كلِّ فتح** — مرّةً لفتحة التطبيق ولصاحبها (`claimCaptainOpening`، كما في `App.tsx::CaptainUnconfirmedOpening`)،
  // ولا تُفتح فوق طلبٍ واردٍ أو رحلةٍ جارية؛ و«لاحقاً» يُخفيها، وبعدها بابُها سطرُ الرئيسيّة. ومطفأً لا نداءَ أصلاً
  const waiting = useCaptainWaiting(tab === 'home' && settling === null);
  const [waitingOpen, setWaitingOpen] = useState(false);
  const owner = app.user?.id ?? null;
  // تعطّلٌ أصليٌّ وقع في فتحةٍ سابقة يُرسل الآن — خلف مفتاحه `native_crash_reports`
  useNativeCrashReports(app.user?.country_code);
  const hasWaiting = (waiting?.items ?? []).length > 0;
  useEffect(() => {
    if (owner === null || !hasWaiting || urgent || tab !== 'home' || settling !== null) return;
    if (claimCaptainOpening(owner)) setWaitingOpen(true);
  }, [owner, hasWaiting, urgent, tab, settling]);
  const closeWaiting = useCallback(() => setWaitingOpen(false), []);
  // **يختار الراكبُ طريقةَ الدفع بعد أن يغلق الكابتنُ شاشةَ التحصيل** (حجزٌ مجدول، S21 ٢٩/١٢: دفعةٌ تنتظر تأكيدَه والرئيسيّةُ لا تقول) —
  // فبعد كلِّ تحصيلٍ يُسأل الخادمُ على فتراتٍ تطول خمسَ دقائق، ثمّ يقف
  const settledOnce = useRef(false);
  const asksWaiting = app.feature(UNCONFIRMED_FLAG);
  useEffect(() => {
    if (settling !== null) {
      settledOnce.current = true;
      return undefined;
    }
    if (!settledOnce.current || owner === null || !asksWaiting) return undefined;
    const timers = [10, 25, 50, 100, 180, 300].map((seconds) => setTimeout(() => void refreshCaptainUnconfirmed(owner).catch(() => undefined), seconds * 1000));
    return () => timers.forEach(clearTimeout);
  }, [settling, owner, asksWaiting]);

  // **الإشعارات** — صفحةٌ فوق الرئيسيّة؛ وما يفتحه صفٌّ منها يعلوها، فالرجوعُ منه يعود إليها (كما في الأصل).
  // وجهةُ الصفّ مسارٌ من مسارات التطبيق الحاليّ: ما بُني يُفتح، وما لم يُبنَ يقول ذلك باسمه
  const [notifsOpen, setNotifsOpen] = useState(false);
  // **الاشتراك** — صفحةٌ فوق الشريط تُفتح من بلاطة الرئيسيّة ومن «حسابي» ومن إشعار، والرجوعُ يعيد إلى حيث كان
  const [page, setPage] = useState<CaptainPage | null>(null);
  // أين هو الآن — يُكتب في تقرير العطل إن وقع
  useEffect(() => noteScreen(page ? `/account/${page}` : `/${tab}`), [page, tab]);
  const rateOn = useFeature(app.user?.country_code, RATE_FLAG);
  // صفحةٌ فُتحت من «كل الخدمات» يعود رجوعُها إليها (كما يعود سجلُّ التنقّل في الأصل) — وغيرُها إلى حيث فُتحت
  const pageFromServices = useRef(false);
  const backPage = useCallback(() => {
    setPage(pageFromServices.current ? 'services' : null);
    pageFromServices.current = false;
  }, []);
  /** إلى الرئيسيّة مباشرةً — بعد «أكّد: في الطريق» تُفتح على الرحلة نفسِها */
  /** متجرُ الهدايا فُتح من طريق الهدية في الرئيسيّة ⇐ الرجوعُ إليها لا إلى المحفظة */
  const giftsFromHome = useRef(false);
  const goHome = useCallback(() => {
    pageFromServices.current = false;
    setPage(null);
    setTab('home');
  }, []);
  /** مطالبةُ كليك من رابطها — تُفتح في «الاشتراك» أو «المستحقّات» */
  const [claim, setClaim] = useState<{ of: 'subscription' | 'debt'; id: string } | null>(null);
  const openPath = useCallback((rawPath: string) => {
    dismissOpening();
    // `/services/<خدمة>` عنوانٌ واحدٌ في التطبيقَين — يُحوَّل هنا إلى شاشة الكابتن (`ServiceRouteT2`)
    const path = serviceTarget(rawPath) ?? rawPath;
    const ride = /^\/rides\/([^/?]+)$/.exec(path);
    const ticket = /^\/support\/([^/?]+)$/.exec(path);
    const rideAct = /^\/rides\/([^/?]+)\/(dispute|report)$/.exec(path);
    const cliq = /^\/(subscription|debt)\/cliq\/([^/?]+)$/.exec(path);
    setClaim(cliq?.[2] ? { of: cliq[1] === 'debt' ? 'debt' : 'subscription', id: cliq[2] } : null);
    if (ride?.[1]) setDetailsId(ride[1]);
    // «لم تصلني» والبلاغُ من تفاصيل الرحلة حيث تُقرأ دفعتُها أوّلاً
    else if (rideAct?.[1]) {
      setDetailsId(rideAct[1]);
      if (rideAct[2] === 'dispute') setDisputing(true);
    } else if (cliq?.[1] === 'subscription') {
      setNotifsOpen(false);
      setPage('subscription');
    } else if (cliq?.[1] === 'debt') {
      setNotifsOpen(false);
      setPage(null);
      setTab('earnings');
      setWalletPage('debt');
    }
    else if (ticket?.[1]) setSupport({ view: 'thread', ticketId: ticket[1] });
    else if (path === '/payments/unconfirmed') setWaitingOpen(true);
    else if (path === '/wallet/pay') setPay({ view: 'request', handoff: null });
    else if (path === '/card-pass' || path.startsWith('/card-pass?')) setPay({ view: 'pass', plan: /[?&]plan=([^&]+)/.exec(path)?.[1] ?? null });
    else if (path === '/' || path.startsWith('/?')) setNotifsOpen(false);
    else if (path === '/rate') {
      // **رابطُ إشعار «تقييمك يهمّنا»** (`RateRoute`): الرئيسيّةُ ثمّ بطاقةُ Google داخل التطبيق — لا صفحةَ متجرٍ أبداً؛
      // ومطفأً المفتاحُ أو لا ملحقَ ⇒ الرئيسيّةُ وحدَها، بلا شيءٍ يُفتح ولا شيءٍ يُعدّ
      setNotifsOpen(false);
      setPage(null);
      setTab('home');
      if (rateOn && googleReviewAvailable()) void rateNow('push');
    } else if (path === '/support') {
      setNotifsOpen(false);
      setSupport({ view: 'list' });
    } else if (path === '/account') {
      setNotifsOpen(false);
      setPage(null);
      setTab('account');
    } else if (path === '/account/missions') {
      setNotifsOpen(false);
      setPage(null);
      setTab('missions');
    } else if (PAGE_OF_PATH[path]) {
      setNotifsOpen(false);
      setPage(PAGE_OF_PATH[path] ?? null);
    } else if (path === '/wallet' || path.startsWith('/wallet/earnings')) {
      setNotifsOpen(false);
      setPage(null);
      setTab('earnings');
      setWalletPage(path === '/wallet' ? null : 'earnings');
    } else if (path === '/account/debt' || path === '/wallet/withdrawals' || path === '/wallet/ledger' || path === '/wallet/card' || path === '/gift-points') {
      setNotifsOpen(false);
      setPage(null);
      setTab('earnings');
      setWalletPage(path === '/account/debt' ? 'debt' : path === '/wallet/ledger' ? 'ledger' : path === '/wallet/card' ? 'card' : path === '/gift-points' ? 'gifts' : 'withdrawals');
    } else if (path === '/rides') {
      setNotifsOpen(false);
      setPage(null);
      setTab('rides');
    } else if (path === '/notifications' || path === '/account/notifications') setNotifsOpen(true);
    // **ومسارٌ لا نعرفه إلى الرئيسيّة** — كما في التطبيق السابق (`path="*"`)
    else setTab('home');
  }, [rateOn]);
  // **إشعارُ النظام** (`App.tsx::PushRouter` في التطبيق الحاليّ): الواصلُ والتطبيقُ مفتوحٌ يُرسم بلاغاً من باب المقبس نفسِه — النظامُ لا
  // يرسم شيئاً حينها — والمنقورُ يفتح وجهتَه، **ومنه الذي فتح التطبيقَ من إغلاقه** (تحفظه الوحدةُ حتى نسمع)
  const [nearbyId, setNearbyId] = useState<string | null>(null);
  useIphoneNearby(setNearbyId);
  /** خريطةُ الرئيسيّة كاملةَ الشاشة (`FullMap`) — بلا الشريط السفليّ */
  const [mapOpen, setMapOpen] = useState(false);
  // **اللعبةُ وهو متوقّفٌ وبلا طلبٍ ولا رحلة** — والطلبُ وإشعارُ الطلب القريب يغلقانها في الرسمة نفسِها
  const gameOn = app.feature('drive_game_captain_enabled');
  const canPlay = gameOn && !urgent && nearbyId === null && settling === null;
  const game = useDriveGame(canPlay);
  // **التعريفُ باللعبة** (اللوحةُ المعتمدة ٣١/١٢) — والرئيسيّةُ أمامه وحدَها، بلا طلبٍ ولا رحلة، **وسيّارتُه واقفة**
  const calm = !urgent && nearbyId === null && settling === null && app.user !== null && tab === 'home' && page === null && !waitingOpen && !notifsOpen && !supportOpen && !detailsOpen && !mapOpen && !game.playing;
  const intro = useGameIntro(canPlay && calm);
  const driving = useMoving(intro.visible);
  const { start: startGame } = game;
  const { end: endIntro } = intro;
  const play = useCallback(() => {
    endIntro();
    startGame();
  }, [endIntro, startGame]);
  const openTapped = useRef(openPath);
  openTapped.current = openPath;
  // **وكلُّ إشعارٍ يُعيد قراءةَ حال الكابتن** — قبولُ وثيقةٍ أو اعتمادٌ يظهر فوراً (في الأصل `announceAccountChanged`)
  const { refresh: refreshDriver } = useDriver();
  const reread = useRef(refreshDriver);
  reread.current = refreshDriver;
  const pushedOffer = useRef(offerPushed);
  pushedOffer.current = offerPushed;
  useEffect(() => {
    let gone = false;
    let dispose: (() => void) | null = null;
    listenToPush({
      received: (data, { title, body }) => {
        // **«طلب قريب» والتطبيقُ أمامه** — بطاقتُه مباشرةً، وتُغلق اللعبةُ في الرسمة نفسِها؛ ولا يُقبل شيءٌ بلا ضغطته
        if (data.type === 'nearby_request' && data.alert_id) {
          setNearbyId(data.alert_id);
          return;
        }
        // **طلبٌ وصل إشعاراً والتطبيقُ أمامه** ⇐ المقبسُ لم يحمله: يُعاد وصلُه فتظهر البطاقةُ وترنّ
        if (data.type === 'ride_offer') {
          pushedOffer.current(data.ride_id);
          return;
        }
        presentNotice({ title, body, data });
        reread.current().catch(() => undefined);
      },
      tapped: (data) => {
        if (data.type === 'trial_speed') {
          setTrialSpeed(data.speed);
          return;
        }
        // **«طلب قريب» وهو غيرُ متّصل** — الضغطةُ تفتح بطاقتَه ولا تقبله
        if (data.type === 'nearby_request' && data.alert_id) {
          setNearbyId(data.alert_id);
          return;
        }
        if (routeCommsPush(data, 'tap')) return;
        const to = destinationFor(data.type ?? '', data);
        if (to) openTapped.current(to);
      },
    })
      .then((off) => {
        if (gone) off();
        else dispose = off;
      })
      .catch(() => undefined);
    return () => {
      gone = true;
      dispose?.();
    };
  }, []);

  /** من «كل الخدمات»: يُفتح المقصد، وإن كان صفحةً فوق الشريط فرجوعُها إلى «كل الخدمات» */
  const openFromServices = useCallback(
    (path: string) => {
      const target = PAGE_OF_PATH[serviceTarget(path) ?? path];
      pageFromServices.current = target !== undefined && target !== 'services';
      openPath(path);
    },
    [openPath],
  );

  // **المحفظة** (تبويبُ «الأرباح»): «تفاصيل الأرباح» و«الحركات» صفحتان فوقها برجوعٍ إليها
  const [walletPage, setWalletPage] = useState<'earnings' | 'ledger' | 'withdrawals' | 'debt' | 'card' | 'gifts' | null>(null);
  const leaveWalletPage = useCallback(() => {
    if (giftsFromHome.current) setTab('home');
    giftsFromHome.current = false;
    setWalletPage(null);
  }, []);
  const [accountDebt, setAccountDebt] = useState(false);

  // **رابطٌ من خارج التطبيق** (`core/src/links.ts`): بطاقةُ TAXO تُفتح ورمزُها مكتوب (`RedeemLink`)، وما بُني يُفتح بمساره،
  // **والمسارُ المجهولُ إلى الرئيسيّة** كما في التطبيق الحاليّ (`path="*"`). ولا يُفتح شيءٌ فوق طلبٍ أو رحلة
  const [linkedCard, setLinkedCard] = useState('');
  useEffect(() => {
    if (walletPage !== 'card') setLinkedCard('');
  }, [walletPage]);
  useLinks((link) => {
    if (urgent) return;
    // ما فُتح من خارج التطبيق يعلو ما كان مفتوحاً — يُطوى أوّلاً (كما في تطبيق الراكب)
    setPage(null);
    setWalletPage(null);
    const bare = link.path.replace(/\?.*$/, '');
    if (bare === '/redeem') {
      setNotifsOpen(false);
      setPage(null);
      setTab('earnings');
      setWalletPage('card');
      setLinkedCard(redeemCodeOf(link));
    } else if (bare === '/rate' || PAGE_OF_PATH[bare] || /^\/(rides|support|services)\/[^/]+$/.test(bare) || /^\/rides\/[^/]+\/(dispute|report)$/.test(bare) || /^\/(subscription|debt)\/cliq\/[^/]+$/.test(bare) || LINKED.has(bare)) openPath(link.path);
    else goHome();
  });

  // **الدفعُ بالبطاقة ونتيجتُه** — صفحةٌ فوق ما فتحها (الاشتراكُ أو المستحقّات): «الدفع بالبطاقة المصرفية» تفتح صفحةَ الشريك في المتصفّح،
  // ومن عاد إلى التطبيق يُؤخذ إلى «نتيجة الدفع» — وهي تسأل الخادمَ عن الحقيقة. و`payRound` يعيد قراءةَ ما تحتها بعد نتيجة.
  // و«شحن الرصيد» و«دفع الاشتراك» بطرق السوق (`request`) صفحةٌ من الطبقة نفسِها: وسيطُها الآليُّ يعود إلى «نتيجة الدفع» بالطريق نفسِه.
  const [pay, setPay] = useState<
    | { view: 'card'; handoff: CardPayHandoff }
    | { view: 'request'; handoff: PayRequestHandoff | null }
    | { view: 'result'; requestId: string }
    | { view: 'pass'; plan: string | null }
    | null
  >(null);
  const payRequest = useCallback((handoff: PayRequestHandoff | null) => setPay({ view: 'request', handoff }), []);
  // **والتحديثُ المباشرُ لا يعيد التشغيلَ وهو يستقبل** — ولا وشيءٌ فوق الرئيسيّة: لا يخرج من الاستقبال ولا يضيع عليه طلب ولا دفع
  useKeepApp(online || !calm || pay !== null);
  const [payRound, setPayRound] = useState(0);
  useSecureScreen(useFeature(app.user?.country_code, 'screen_secure') && (tab === 'earnings' || (pay !== null && pay.view === 'request')));
  const showResult = useCallback((requestId: string) => setPay({ view: 'result', requestId }), []);
  const closeResult = useCallback(() => {
    setPay(null);
    setPayRound((round) => round + 1);
  }, []);
  useEffect(() => {
    const back = () => {
      const id = takeReturn();
      if (id) showResult(id);
    };
    back();
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') back();
    });
    return () => sub.remove();
  }, [showResult]);

  // زرُّ الرجوع في الهاتف: من أيِّ تبويبٍ إلى الرئيسيّة، ومنها إلى الخلفيّة — والتطبيقُ باقٍ متّصلاً
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      // من «ركّابٌ ينتظرون تأكيدك»: «لاحقاً»
      if (waitingOpen) {
        setWaitingOpen(false);
        return true;
      }
      // من الإشعارات (وما فُتح منها أُغلق قبلها بترتيب الشروط أدناه): إلى الرئيسيّة
      if (notifsOpen && !supportOpen && !detailsOpen) {
        setNotifsOpen(false);
        return true;
      }
      // من الدعم: إلى ما تحته (التفاصيلُ أو «حسابي»)
      if (supportOpen) {
        leaveSupport();
        return true;
      }
      // من «فتح نزاع»: إلى التفاصيل؛ ومن التفاصيل: إلى السجلّ
      if (detailsOpen && disputing) {
        setDisputing(false);
        return true;
      }
      if (detailsOpen) {
        setDetailsId(null);
        return true;
      }
      // من «الدفع بالبطاقة» أو «نتيجة الدفع»: إلى ما تحتها (والنتيجةُ تعيد قراءتَه)
      if (pay !== null) {
        if (pay.view === 'result') closeResult();
        else setPay(null);
        return true;
      }
      // من «الاشتراك»: إلى حيث فُتحت
      if (page !== null) {
        backPage();
        return true;
      }
      // من «تفاصيل الأرباح» أو «الحركات»: إلى المحفظة
      if (tab === 'earnings' && walletPage !== null) {
        leaveWalletPage();
        return true;
      }
      // من «المستحقّات»: إلى «حسابي»
      if (tab === 'account' && accountDebt) {
        setAccountDebt(false);
        return true;
      }
      if (tab === 'home') return toBackground();
      setTab('home');
      return true;
    });
    return () => sub.remove();
  }, [tab, detailsOpen, disputing, supportOpen, waitingOpen, notifsOpen, walletPage, accountDebt, page, leaveSupport, pay, closeResult, backPage, leaveWalletPage]);

  const open = (target: HomeTarget) => {
    switch (target.kind) {
      case 'account':
        setTab('account');
        return;
      case 'earnings':
        setTab('earnings');
        return;
      case 'level':
        setTab('missions');
        return;
      case 'subscription':
        setPage('subscription');
        return;
      case 'vehicle':
        setPage('vehicle');
        return;
      case 'notifications':
        setNotifsOpen(true);
        return;
      case 'call':
        if (comms?.canCall) comms.startCall();
        return;
      case 'emergency':
        // «طوارئ» من قائمة الزرّ العائم — صفُّها في بطاقة الرحلة
        setTab('home');
        window.dispatchEvent(new Event(EMERGENCY_EVENT));
        return;
      case 'message':
        setChatOpen(true);
        return;
      case 'services':
        pageFromServices.current = false;
        setPage('services');
        return;
      case 'path':
        pageFromServices.current = false;
        giftsFromHome.current = target.path === '/gift-points';
        openPath(target.path);
        return;
      case 'service':
        // بلاطةُ خدمةٍ تفتح مقصدَها (`/services/<خدمة>` ⇐ شاشتُها) — وبلاطةٌ بلا مقصدٍ في «كل الخدمات» حيث يُقال حالُها
        if (target.tile.destination) openPath(target.tile.destination);
        else setPage('services');
        return;
      case 'banner': {
        const { banner } = target;
        // رابطٌ خارجيّ يُفتح في متصفّح الهاتف كما في التطبيق الحاليّ — والداخليُّ يفتح شاشتَه (وما لم يُبنَ منها يقول ذلك باسمه)
        if (banner.link_kind === 'external' && banner.link) {
          void Linking.openURL(banner.link).catch(() => undefined);
          return;
        }
        if (banner.link_kind === 'internal' && banner.link) {
          pageFromServices.current = false;
          openPath(banner.link);
        }
        return;
      }
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: ui.c.bg, direction: ui.direction }]} onTouchStart={greetOnFirstTouch}>
      {/* الرئيسيّةُ تبقى حيّةً تحت التبويبات الأخرى — المقبسُ والخريطةُ لا يُعاد تحميلُهما بالعودة إليها */}
      <View style={[styles.fill, tab === 'home' ? null : styles.hidden]} pointerEvents={tab === 'home' ? 'auto' : 'none'}>
        <CaptainHome
          active={tab === 'home' && settling === null && !waitingOpen && !notifsOpen && !game.playing}
          onOpen={open}
          onFinished={setSettling}
          // **المقودُ يظهر حين تعمل الضغطةُ وحدَه** (أمرُ المالك ٣١/١٢: «لا ضغطة بلا جواب»)
          onPlay={canPlay ? play : undefined}
          intro={intro.visible && !driving ? { onPlay: play, onClose: intro.end } : null}
          onFullMap={setMapOpen}
          unreadMessages={chat.unread}
          canCall={comms?.canCall === true}
          strip={
            <>
              <PhoneNotice onOpen={() => setPage('settings')} />
              <UnconfirmedNote data={waiting} onOpen={() => setWaitingOpen(true)} />
            </>
          }
        />
      </View>
      {/* **سجل الرحلات** — يبقى حيّاً بعد أوّل فتح ويقرأ الخادمَ عند كلِّ ظهور. كلُّ بطاقةٍ تفتح تفاصيلَ رحلتها (كما في
          التطبيق الحاليّ)، وفيها تأكيدُ ما ينتظره — بابُ من أغلق التطبيقَ قبل أن يؤكّد (ظهر نقصُه في تجربة 2083) */}
      {ridesSeen ? (
        <View style={[styles.fill, tab === 'rides' ? null : styles.hidden]} pointerEvents={tab === 'rides' ? 'auto' : 'none'}>
          <Rides
            active={tab === 'rides' && settling === null && detailsId === null}
            onHome={() => setTab('home')}
            onOpenRide={(item) => setDetailsId(item.ride.id)}
          />
        </View>
      ) : null}
      {/* **تبويبُ «الأرباح» = المحفظة** (كما في التطبيق الحاليّ) — و«تفاصيل الأرباح» و«الحركات» صفحتان فوقها وفوق الشريط */}
      {tab === 'earnings' ? (
        <View style={styles.fill}>
          <Wallet
            // وصفحةُ الدفع فوقها تُسكنها — فمن عاد من «نتيجة الدفع» يجد رصيدَه مقروءاً من جديد (جُرّب 2122: بقي الرصيدُ القديم)
            active={settling === null && walletPage === null && pay === null}
            onEarnings={() => setWalletPage('earnings')}
            onLedger={() => setWalletPage('ledger')}
            onWithdrawals={() => setWalletPage('withdrawals')}
            onDebt={() => setWalletPage('debt')}
            onRides={() => setTab('rides')}
            onCard={() => setWalletPage('card')}
            onTopUp={() => payRequest(null)}
            onGifts={() => setWalletPage('gifts')}
          />
        </View>
      ) : null}
      {tab === 'account' && settling === null ? (
        <View style={styles.fill}>
          <Account onSupport={() => setSupport({ view: 'list' })} onDebt={() => setAccountDebt(true)} onPage={setPage} onMissions={() => setTab('missions')} onMeasure={onMeasure} onSignOut={app.signOut} />
        </View>
      ) : null}
      {tab === 'missions' && settling === null ? (
        <View style={styles.fill}>
          <Missions active />
        </View>
      ) : null}
      {/* «المستحقّات» من «حسابي» — فوق الشريط، والرجوعُ يعيد إلى «حسابي» */}
      {tab === 'account' && accountDebt && settling === null ? (
        <View style={[styles.fill, styles.over, { backgroundColor: ui.c.ground }]}>
          <PageTexture />
          <Debt key={`debt-${payRound}`} onBack={() => setAccountDebt(false)} onCardPay={(handoff) => setPay({ view: 'card', handoff })} onTopUp={(amount) => payRequest({ amount })} />
        </View>
      ) : null}

      {/* **حسابٌ مجدولٌ للحذف**: شاشةُ الاستعادة مكانَ كلِّ تبويبٍ إلا المحفظة — المهلةُ وقتُ سحب رصيده؛ والشريطُ فوقها */}
      {app.user?.deletion_due_at && tab !== 'earnings' && !urgent ? (
        <View style={[styles.fill, { backgroundColor: ui.c.ground }]}>
          <PageTexture />
          <Restore dueAt={app.user.deletion_due_at} bottom={barClearance} onWithdraw={() => setTab('earnings')} />
        </View>
      ) : null}

      {/* مرّةً في عمر الجهاز، **فوق زرّ الاستقبال لا عليه، ولا مع طلبٍ أو رحلة** */}
      {women.notice && tab === 'home' && !urgent ? (
        <WomenNotice text={tr('تم تفعيل الوضع النسائي — يمكنك إطفاؤه من الإعدادات')} closeLabel={tr('إغلاق')} bottom={barClearance + 86} onClose={womenTheme.dismiss} />
      ) : null}

      {/* `calm`: حركةُ الشريط أهدأ والكابتنُ متّصل (يقود) — و`lab`: زرُّ تبديل صيغ الشريط في «حسابي» وحدَه حتى يختار المالك */}
      {mapOpen && tab === 'home' ? null : <FloatBar tabs={tabs} active={tab} onSelect={selectTab} calm={online} lab={IS_TRIAL && tab === 'account'} />}

      {tab === 'earnings' && walletPage !== null && settling === null ? (
        <View style={[styles.fill, styles.over, { backgroundColor: ui.c.ground }]}>
          <PageTexture />
          {walletPage === 'earnings' ? (
            <Earnings onBack={() => setWalletPage(null)} />
          ) : walletPage === 'ledger' ? (
            <Ledger onBack={() => setWalletPage(null)} />
          ) : walletPage === 'debt' ? (
            <Debt key={`debt-${payRound}`} claim={claim?.of === 'debt' ? claim.id : null} onBack={() => setWalletPage(null)} onCardPay={(handoff) => setPay({ view: 'card', handoff })} onTopUp={(amount) => payRequest({ amount })} />
          ) : walletPage === 'card' ? (
            <CardRedeem key={linkedCard} initialCode={linkedCard} onBack={() => setWalletPage(null)} onWallet={() => setWalletPage(null)} />
          ) : walletPage === 'gifts' ? (
            // «ادعُ واربح» تُفتح فوقها، والرجوعُ منها يعود إلى النقاط
            <GiftPoints onBack={leaveWalletPage} onReferrals={() => setPage('referrals')} />
          ) : (
            <Withdrawals onBack={() => setWalletPage(null)} />
          )}
        </View>
      ) : null}

      {/* **الطلبُ يعلو كلَّ صفحة** — عيبٌ في 2292 وُجد ٢٩/١٢: كانت الصفحةُ المفتوحة (الاشتراك، الإعدادات، بين المدن…) تبقى فوق بطاقة
          الطلب فلا يراها الكابتن. تُطوى ما دام طلبٌ أو رحلة، وتعود إن مضى الطلب */}
      {page !== null && settling === null && !urgent ? (
        <View style={[styles.fill, styles.over, { backgroundColor: ui.c.ground }]}>
          <PageTexture />
          {page === 'subscription' ? (
            <Subscription
              key={`sub-${payRound}`}
              onBack={backPage}
              claim={claim?.of === 'subscription' ? claim.id : null}
              onCardPay={(handoff) => setPay({ view: 'card', handoff })}
              onPayRequest={payRequest}
              onWallet={() => {
                setPage(null);
                setWalletPage(null);
                setTab('earnings');
              }}
            />
          ) : page === 'services' ? (
            <Services onBack={() => setPage(null)} onOpen={openFromServices} />
          ) : page === 'guarantees' ? (
            <Guarantees onBack={backPage} onHome={goHome} />
          ) : page === 'commutes' ? (
            <Commutes onBack={backPage} />
          ) : page === 'intercity' ? (
            <Intercity onBack={backPage} />
          ) : page === 'parcels' ? (
            <Parcels onBack={backPage} onRide={setDetailsId} />
          ) : page === 'vehicle' ? (
            <Vehicle onBack={backPage} />
          ) : page === 'settings' ? (
            <Settings onBack={backPage} onWomen={() => setPage('women')} />
          ) : page === 'referrals' ? (
            <Referrals onBack={backPage} />
          ) : page === 'offers' ? (
            <Offers onBack={backPage} />
          ) : page === 'feedback' ? (
            <Feedback onBack={backPage} />
          ) : page === 'licenses' ? (
            <Licenses onBack={backPage} />
          ) : page === 'delete' ? (
            <DeleteAccount onBack={backPage} />
          ) : page === 'permissions' ? (
            <Permissions onBack={backPage} />
          ) : page === 'founder' ? (
            <Founder onBack={backPage} />
          ) : page === 'savings' ? (
            <Savings onBack={backPage} />
          ) : page === 'cards' ? (
            <Cards onBack={backPage} />
          ) : page === 'women' ? (
            <WomenMode onBack={() => setPage('settings')} />
          ) : page === 'advances' ? (
            <Advances onBack={backPage} />
          ) : page === 'sell-cards' ? (
            <SellCards onBack={backPage} />
          ) : page === 'store' ? (
            <SkinStore
              onBack={() => setPage('garage')}
              onGarage={() => setPage('garage')}
              onWallet={() => {
                setPage(null);
                setTab('earnings');
              }}
            />
          ) : (
            <Garage onBack={backPage} onStore={() => setPage('store')} onSubscribe={() => setPage('subscription')} />
          )}
        </View>
      ) : null}

      {/* **الدفعُ بالبطاقة ونتيجتُه** — فوق الصفحة التي فتحته */}
      {pay !== null && settling === null && !urgent ? (
        <View style={[styles.fill, styles.over, { backgroundColor: ui.c.ground }]}>
          <PageTexture />
          {pay.view === 'card' ? (
            <CardPay handoff={pay.handoff} onBack={() => setPay(null)} onResult={showResult} />
          ) : pay.view === 'pass' ? (
            <CardPass plan={pay.plan} onBack={() => setPay(null)} />
          ) : pay.view === 'request' ? (
            <PayRequest
              handoff={pay.handoff}
              onBack={() => setPay(null)}
              onWallet={() => {
                closeResult();
                setPage(null);
                setAccountDebt(false);
                setWalletPage(null);
                setTab('earnings');
              }}
              onCard={() => {
                setPay(null);
                setPage(null);
                setAccountDebt(false);
                setTab('earnings');
                setWalletPage('card');
              }}
              onSupport={() => {
                setPay(null);
                setPage('feedback');
              }}
            />
          ) : (
            <PayReturn
              requestId={pay.requestId}
              onBack={closeResult}
              onWallet={() => {
                closeResult();
                setPage(null);
                setAccountDebt(false);
                setWalletPage(null);
                setTab('earnings');
              }}
              onSubscription={() => {
                closeResult();
                setPage('subscription');
              }}
              onRetryTopup={(amount, methodId) => {
                // «حاول مرّةً أخرى»: صفحةُ الشحن بالمبلغ نفسِه وطريقتِه — وما تحتها يُقرأ من جديد
                setPayRound((round) => round + 1);
                payRequest({ amount, ...(methodId ? { methodId } : {}) });
              }}
              onSupport={() => {
                closeResult();
                setPage('feedback');
              }}
            />
          )}
        </View>
      ) : null}

      {/* **ورقةُ الترحيب** — أوّلَ فتحٍ بعد الاعتماد، مرّةً لكلِّ جهاز؛ زرُّها يقود إلى «الاشتراك» */}
      <WelcomeSheet
        hold={urgent}
        onSubscribe={() => {
          pageFromServices.current = false;
          setPage('subscription');
        }}
      />

      {/* **«طلب قريب»** — من إشعارٍ وصله وهو غيرُ متّصل؛ وطلبٌ واردٌ أو رحلةٌ يعلوانه */}
      <NearbyRequest
        alertId={urgent ? null : nearbyId}
        onClose={() => setNearbyId(null)}
        onAccepted={() => {
          setNearbyId(null);
          goHome();
          presentNotice({ title: ui.pick('الطلب لك. انطلق إلى الراكب', 'La demande est à vous. Rejoignez le passager'), data: {} });
        }}
      />

      {/* **حوالةُ كليك** — تصل من المقبس؛ «لم تصلني» تفتح صفحةَ النزاع فوق تفاصيل رحلتها */}
      <CliqTransfer
        onDispute={(rideId) => {
          setDetailsId(rideId);
          setDisputing(true);
        }}
      />

      {/* **هديّةُ أوّل اشتراكٍ وهدايا الإدارة** — في الرئيسيّة الهادئة وحدَها */}
      <GiftSheets
        active={tab === 'home' && page === null && settling === null && !urgent && !waitingOpen && !notifsOpen && !app.user?.deletion_due_at}
        onGarage={() => {
          pageFromServices.current = false;
          setPage('garage');
        }}
      />

      {/* **الإشعارات** — تحت ما يُفتح منها (التفاصيلُ والدعمُ وما ينتظر التأكيد)، وفوق الشريط */}
      {notifsOpen && settling === null ? (
        <View style={[styles.fill, styles.over, { backgroundColor: ui.c.ground }]}>
          <PageTexture />
          <Notifications onBack={() => setNotifsOpen(false)} onNavigate={openPath} />
        </View>
      ) : null}

      {/* **تفاصيلُ الرحلة** — صفحةٌ كاملةٌ فوق الشريط؛ «لم تصلني» تفتح صفحةَ «فتح نزاع»، وبعد إرساله تعود التفاصيلُ مقروءةً من جديد
          (المفتاحُ يتبدّل فتُعاد قراءةُ الدفعات — فيظهر «نزاعك مفتوح» بدل الزرّين) */}
      {detailsId !== null && settling === null && !disputing ? (
        <View style={[styles.fill, styles.over, { backgroundColor: ui.c.ground }]}>
          <PageTexture />
          <RideDetails
            key={`${detailsId}-${detailsRound}`}
            rideId={detailsId}
            onBack={() => setDetailsId(null)}
            onDispute={() => setDisputing(true)}
            onReport={(rideId) => setSupport({ view: 'report', rideId })}
          />
        </View>
      ) : null}
      {detailsId !== null && settling === null && disputing ? (
        <View style={[styles.fill, styles.over, { backgroundColor: ui.c.ground }]}>
          <PageTexture />
          <Dispute
            rideId={detailsId}
            onBack={() => setDisputing(false)}
            onSent={() => {
              setDetailsRound((round) => round + 1);
              setDisputing(false);
            }}
          />
        </View>
      ) : null}

      {/* **ركّابٌ ينتظرون تأكيدك** — صفحةٌ كاملةٌ فوق الرئيسيّة؛ تعود وحدَها حين لا يبقى ما ينتظر */}
      {waitingOpen && settling === null ? (
        <View style={[styles.fill, styles.over, { backgroundColor: ui.c.ground }]}>
          <PageTexture />
          <Unconfirmed onHome={closeWaiting} />
        </View>
      ) : null}

      {/* **الدعم** — شكوى على رحلة ⇐ خيطُها، و«طلباتي ومحادثات الدعم» من «حسابي»؛ صفحةٌ كاملةٌ فوق ما تحتها */}
      {support !== null && settling === null ? (
        <View style={[styles.fill, styles.over, { backgroundColor: ui.c.ground }]}>
          <PageTexture />
          {support.view === 'report' ? (
            <ReportRide
              rideId={support.rideId}
              kind="complaint"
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

      {/* **من أنهى رحلةً يُحصّل ثم يُقيّم قبل أن يرى الخريطة** (كما في الأصل) — فوق الشريط وكلِّ تبويب */}
      {settling ? (
        <View style={[styles.fill, styles.over, { backgroundColor: ui.c.ground }]}>
          <PageTexture />
          <Collect ride={settling} onDone={() => setSettling(null)} />
        </View>
      ) : null}

      {game.playing ? <DriveGame onClose={game.close} onProblem={reportGameProblem} captain /> : null}
      <Sheet open={game.blocked} onClose={game.unblock} title={ui.pick('اللعبة وأنت متوقف فقط', 'Le jeu, uniquement à l’arrêt')} testID="game-moving">
        <View style={styles.sheetBody}>
          <Txt v="body" color={ui.c.muted}>
            {ui.pick('السيارة تتحرك الآن. لسلامتك تفتح اللعبة حين تقف.', 'La voiture roule. Pour votre sécurité, le jeu s’ouvre à l’arrêt.')}
          </Txt>
          <Button testID="game-moving-ok" label={ui.pick('حسناً', 'D’accord')} kind="ink" size="md" onPress={game.unblock} />
        </View>
      </Sheet>

      <IphoneStart />
      <OfferQuestion calm={calm} />
      <EmailCard calm={calm} door={emailDoor} />

      <Notices />

      <ChatSheet
        testID="trip-chat"
        open={chatOpen && chatRideId !== null}
        onClose={() => setChatOpen(false)}
        title={ui.pick('الراكب', 'Client')}
        lines={chat.lines}
        loading={chat.loading}
        notice={chat.thread?.notice ?? null}
        canWrite={chat.thread?.open === true}
        closedText={ui.pick('المحادثة غير متاحة الآن', 'La conversation n’est pas disponible')}
        error={chat.error}
        maxChars={chat.thread?.max_chars ?? 300}
        stickers={nashmiStickers ? CAPTAIN_STICKERS : NO_STICKERS}
        stickerArt={nashmiStickers}
        onSend={chat.send}
        onReport={chat.report}
      />
    </View>
  );
}

/** **بلاغاتُ المقبس داخل التطبيق** (بقشيشٌ، اشتراكٌ يقارب الانتهاء، نتيجةُ وثيقة…) — مخزنُها وقواعدُها في بديل `components/PushNotices`،
 *  ومظهرُها مظهرُ بلاغ الراكب: بطاقةٌ عائمةٌ أعلى الشاشة تبقى ستَّ ثوانٍ وتُغلق بزرّها */
function Notices() {
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const notices = useNotices();
  if (notices.length === 0) return null;
  return (
    <View style={[styles.notices, { top: insets.top + space.md }]} pointerEvents="box-none" testID="notices">
      {notices.map((notice) => (
        <View
          key={notice.id}
          style={[styles.notice, { backgroundColor: ui.c.surface, borderColor: ui.c.line, elevation: elevation.floating }]}
          accessibilityRole="alert"
        >
          {notice.image ? <Image source={{ uri: notice.image }} style={styles.noticeImage} resizeMode="cover" testID="notice-image" accessibilityIgnoresInvertColors /> : <LineIcon name="bell" size={20} color={ui.c.accent} />}
          <View style={styles.noticeText}>
            <Txt v="bodyStrong" numberOfLines={2}>
              {notice.title}
            </Txt>
            {notice.body ? (
              <Txt v="label" color={ui.c.muted} numberOfLines={3}>
                {notice.body}
              </Txt>
            ) : null}
          </View>
          <Press testID="notice-close" onPress={() => dismissNotice(notice.id)} label={tr('إغلاق')} style={styles.noticeClose}>
            <LineIcon name="close" size={18} color={ui.c.muted} />
          </Press>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  fill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  hidden: { opacity: 0 },
  over: { zIndex: 50, elevation: 50 },
  sheetBody: { gap: space.xxl, paddingBottom: space.md },
  notices: { position: 'absolute', left: space.page, right: space.page, gap: space.md, zIndex: 70, elevation: 70 },
  notice: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingVertical: space.lg, paddingStart: space.xl, paddingEnd: space.md },
  noticeImage: { width: 104, height: 58, borderRadius: 12 },
  noticeText: { flex: 1, minWidth: 0 },
  noticeClose: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
