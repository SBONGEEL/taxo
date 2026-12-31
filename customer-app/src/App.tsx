/** جذر التطبيق: المزوّدون، والمسارات، وحارسُ الجلسة.
 *
 * ترتيب المزوّدين ليس اعتباطاً: `Config` قبل `Session` لأن تسجيل الجهاز يقرأ
 * عقد FCM من الإعدادات، و`Session` قبل `Ride` لأن المقبس لا يُفتح بلا مستخدم.
 */

import { useDisplayPrefs } from "@/lib/display";
import { useNativeCrashReports } from "@/lib/native-crash";
import { ACTIVE_RIDE_STATUSES } from "@/lib/labels";
import { navBarHidden } from "@/lib/outcome";
import { TestMarketAuto } from "@/components/t2/TestMarket";
import { MotionConfig } from "framer-motion";
import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

// **`lazy` مُغلَّفٌ بإعادةٍ واحدة** (`lib/chunk-retry.ts`): حزمةٌ كسولةٌ
// باسمٍ زال بعد رفعٍ تُعيد الصفحةَ مرّةً لتجلب `index` الجديد. والتغليفُ
// هنا لا في مواضع النداء — **فما يُطبَّق في موضعٍ لا يُنسى في الثامن
// والسبعين**، وهي مواضعُ `lazy` في هذه الملفّات الثلاثة.
import { lazyChunk as lazy } from "@/lib/chunk-retry";
import {
  Navigate,
  Route,
  BrowserRouter as Router,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import type { ReactNode } from "react";

import { BottomNavT2 } from "@/components/BottomNavT2";
import { RideComms } from "@/components/ride/RideComms";
import { Welcome, type WelcomeNext } from "@/components/welcome/Welcome";
import { setWelcomeOpen, subscribeWelcome, welcomeRequests } from "@/components/welcome/gate";
import { ApiError, tokens } from "@/api/client";
import { getActiveRide, startGuest } from "@/api/endpoints";
import { pendingAddRole } from "@/lib/add-role";
import { removeBootFrame } from "@/lib/splash";
import { DemoBanner } from "@/components/DemoBanner";
import { enterDemo } from "@/demo/mode";
import { deviceId } from "@/lib/device";
import { StaleShellNotice } from "@/components/StaleShellNotice";
import { ConnectionBanner } from "@/components/ConnectionBanner";
import { WomenModeNotice } from "@/components/WomenModeNotice";
import { IphonePush } from "@/components/IphoneGuide";
import { Toasts } from "@/components/Toasts";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { RouteTransition } from "@/components/ui/Motion";
import { BrandProvider } from "@/lib/brand";
import { ConfigProvider, useConfig, useFeature } from "@/lib/config";
import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { onNotificationTap } from "@/lib/firebase";
import { routeCommsPush } from "@/lib/trip-comms";
import { UNCONFIRMED_FLAG, claimLaunchOpening, needsRider, refreshUnconfirmed } from "@/lib/payment";
import { RideProvider, isActive, useRide } from "@/lib/ride";
import { PlacesProvider } from "@/lib/places";
import { SessionProvider, useSession } from "@/lib/session";
import { SecureScreen } from "@/lib/secure-screen";
import { RestoreAccountScreen } from "@/screens/RestoreAccount";
import { showsNav } from "@/lib/tabs";
import { useNavCovered } from "@/lib/navCover";
import { isUnlocked, play, unlock } from "@/lib/sound";
import { ThemeProvider } from "@/lib/theme";
import { tr } from "@/lib/i18n";
import { UpdateGate, useUpdateBusy } from "@/lib/update-gate";
import { IconSetSwitch } from "@/lib/icon-set";
import { ToneSync } from "@/components/NotificationTones";
import { CityGate } from "@/lib/city-gate";
import { ReconsentGate } from "@/lib/reconsent-gate";
import { PayReturnLinks, PublicPayReturn, isPublicPayReturn } from "@/lib/pay-return";
import { AppTour } from "@/lib/app-tour";
import { bindHardwareBack } from "@/lib/hardware-back";
import { LoginScreen } from "@/screens/Login";

// شاشة الدخول وحدها تُحمَّل مباشرةً؛ وما عداها كسولٌ. والرئيسية أهمُّها:
// تجرّ `mapbox-gl` (نحو 1.8 ميغابايت) وهو أكبر من التطبيق كله، فتحميلُها
// مع الحزمة الأولى يعني محرّك خرائطٍ ينتظره من جاء ليسجّل دخوله فقط.
const ServiceRouteT2 = lazy(() =>
  import("@/screens/t2/ServiceRouteT2").then((m) => ({ default: m.ServiceRouteT2 })),
);
const HomeScreen = lazy(() =>
  import("@/screens/Home").then((m) => ({ default: m.HomeScreen })),
);
const RegisterScreen = lazy(() =>
  import("@/screens/Register").then((m) => ({ default: m.RegisterScreen })),
);
const LicensesT2Screen = lazy(() =>
  import("@/screens/t2/LicensesT2").then((m) => ({ default: m.LicensesT2Screen })),
);
const LegalT2Screen = lazy(() =>
  import("@/screens/t2/LegalT2").then((m) => ({ default: m.LegalT2Screen })),
);
const HelpT2Screen = lazy(() =>
  import("@/screens/t2/HelpT2").then((m) => ({ default: m.HelpT2Screen })),
);
// **«شاركنا ملاحظاتك» خلف مفتاح التقييم، و«أرسل ملاحظة» القديمةُ مطفأً** (SPEC §١٦٢/٦)
const FeedbackRouteT2 = lazy(() =>
  import("@/screens/t2/ShareFeedbackT2").then((m) => ({ default: m.FeedbackRouteT2 })),
);
const MyFeedbackT2Screen = lazy(() =>
  import("@/screens/t2/ShareFeedbackT2").then((m) => ({ default: m.MyFeedbackT2Screen })),
);
const RateRoute = lazy(() => import("@/screens/RateRoute").then((m) => ({ default: m.RateRoute })));
const RideDetailsScreen = lazy(() =>
  import("@/screens/RideDetails").then((m) => ({
    default: m.RideDetailsScreen,
  })),
);
const PaymentScreen = lazy(() =>
  import("@/screens/Payment").then((m) => ({ default: m.PaymentScreen })),
);
// **الشحنُ بطرق السوق** (SPEC §٧٣-هـ) — يُبلغ من ورقة الشحن حيث `payment_requests_enabled` مشتعلٌ وحدَه
const PayRequestT2Screen = lazy(() =>
  import("@/screens/t2/PayRequestT2").then((m) => ({
    default: m.PayRequestT2Screen,
  })),
);
// **بطاقةُ TAXO** (SPEC §٧٣-هـ المرحلة ٢) — رمزٌ يشحن مرّةً واحدة
// **العودةُ من صفحة الوسيط** (SPEC §٧٣-هـ المرحلة ٣)
const CheckoutFrameScreen = lazy(() => import("@/lib/sofizpay-cvv").then((m) => ({ default: m.CheckoutFrameScreen })));
const PayReturnT2Screen = lazy(() =>
  import("@/screens/t2/PayReturnT2").then((m) => ({
    default: m.PayReturnT2Screen,
  })),
);
const CardRedeemT2Screen = lazy(() =>
  import("@/screens/t2/CardRedeemT2").then((m) => ({
    default: m.CardRedeemT2Screen,
  })),
);
const RedeemLink = lazy(() =>
  import("@/screens/t2/CardRedeemT2").then((m) => ({
    default: m.RedeemLink,
  })),
);
const WalletTopupScreen = lazy(() =>
  import("@/screens/WalletTopup").then((m) => ({
    default: m.WalletTopupScreen,
  })),
);
const WalletTransferScreen = lazy(() =>
  import("@/screens/WalletTransfer").then((m) => ({
    default: m.WalletTransferScreen,
  })),
);
const DeleteAccountScreen = lazy(() =>
  import("@/screens/DeleteAccount").then((m) => ({
    default: m.DeleteAccountScreen,
  })),
);
const CardsScreen = lazy(() =>
  import("@/screens/Cards").then((m) => ({ default: m.CardsScreen })),
);
// **«الأذونات»** (SPEC §١٠٣ المرحلة A/28) — يُبلغ من الحساب خلف `permissions_center`
const PermissionsScreen = lazy(() =>
  import("@/screens/Permissions").then((m) => ({ default: m.PermissionsScreen })),
);
const SettingsScreen = lazy(() =>
  import("@/screens/Settings").then((m) => ({ default: m.SettingsScreen })),
);
const RatingT2Screen = lazy(() =>
  import("@/screens/t2/RatingT2").then((m) => ({ default: m.RatingT2Screen })),
);
const AccountT2Screen = lazy(() =>
  import("@/screens/t2/AccountT2").then((m) => ({ default: m.AccountT2Screen })),
);
const WalletT2Screen = lazy(() =>
  import("@/screens/t2/WalletT2").then((m) => ({ default: m.WalletT2Screen })),
);
const RidesT2Screen = lazy(() =>
  import("@/screens/t2/RidesT2").then((m) => ({ default: m.RidesT2Screen })),
);
const NotificationsT2Screen = lazy(() =>
  import("@/screens/t2/NotificationsT2").then((m) => ({
    default: m.NotificationsT2Screen,
  })),
);
const LoyaltyT2 = lazy(() => import("@/screens/t2/LoyaltyT2").then((m) => ({ default: m.LoyaltyT2 })));
const GiftPointsT2 = lazy(() => import("@/screens/t2/GiftPointsT2").then((m) => ({ default: m.GiftPointsT2 })));
const RiderOffersT2 = lazy(() => import("@/screens/t2/RiderOffersT2").then((m) => ({ default: m.RiderOffersT2 })));
const PlansT2 = lazy(() => import("@/screens/t2/PlansT2").then((m) => ({ default: m.PlansT2 })));
// **باقاتُ الكيلومترات** (SPEC §١٦٧)
const PackagesT2 = lazy(() => import("@/screens/t2/PackagesT2").then((m) => ({ default: m.PackagesT2 })));
const SupportListT2 = lazy(() => import("@/screens/t2/SupportT2").then((m) => ({ default: m.SupportListT2 })));
const SupportThreadT2 = lazy(() => import("@/screens/t2/SupportT2").then((m) => ({ default: m.SupportThreadT2 })));
const ReportRideT2 = lazy(() => import("@/screens/t2/SupportT2").then((m) => ({ default: m.ReportRideT2 })));
const ReferralsScreen = lazy(() =>
  import("@/screens/Referrals").then((m) => ({ default: m.ReferralsScreen })),
);
const BookingsScreen = lazy(() =>
  import("@/screens/Bookings").then((m) => ({ default: m.BookingsScreen })),
);
const CommutePlanT2Screen = lazy(() =>
  import("@/screens/t2/CommuteT2").then((m) => ({ default: m.CommutePlanT2Screen })),
);
const CommutesT2Screen = lazy(() =>
  import("@/screens/t2/CommuteT2").then((m) => ({ default: m.CommutesT2Screen })),
);
const IntercityT2Screen = lazy(() =>
  import("@/screens/t2/IntercityT2").then((m) => ({ default: m.IntercityT2Screen })),
);
const IntercityBookingsT2Screen = lazy(() =>
  import("@/screens/t2/IntercityT2").then((m) => ({ default: m.IntercityBookingsT2Screen })),
);
const PlacesScreen = lazy(() =>
  import("@/screens/Places").then((m) => ({ default: m.PlacesScreen })),
);
const CardReturnScreen = lazy(() =>
  import("@/screens/CardReturn").then((m) => ({ default: m.CardReturnScreen })),
);
const ProfileScreen = lazy(() =>
  import("@/screens/Profile").then((m) => ({ default: m.ProfileScreen })),
);
const WomenServiceT2Screen = lazy(() =>
  import("@/screens/t2/WomenServiceT2").then((m) => ({ default: m.WomenServiceT2Screen })),
);
const PublicTrackScreen = lazy(() =>
  import("@/screens/t2/PublicTrackT2").then((m) => ({ default: m.PublicTrackScreen })),
);
const UnconfirmedT2Screen = lazy(() =>
  import("@/screens/t2/UnconfirmedT2").then((m) => ({ default: m.UnconfirmedT2Screen })),
);

/** **رابطُ التتبّع العامّ** «/t/:token» (§٦٣-ج/١) — يفتحه **من لا حسابَ له** في متصفّحٍ عاديّ.
 *
 * **شجرةٌ وحدَها لا مسارٌ بين المسارات**: داخل الشجرة الأمّ يقف أمامه ثلاثة — `Boot` ينتظر الجلسة، **والترحيبُ يغطّي كلَّ
 * شيءٍ ثمّ يحوّل غيرَ الداخل إلى «الدخول»** (`WelcomeGate`)، و`*` يعيد كلَّ مسارٍ لا يُعرف إلى `/` المحروس. وفتحُ ثلاثتها
 * لمسارٍ واحدٍ يعني ثلاثةَ استثناءاتٍ في ثلاثة مواضع، **ويكفي أن يُنسى أحدُها ليصير الرابطُ شاشةَ دخول**.
 *
 * **فيُرسم بالسِمة والإعدادات وحدهما**: السِمةُ لألوان الهوية، و`GET /config` العامُّ لتوكن الخريطة — **ولا جلسةَ ولا مقبس
 * ولا تسجيلَ جهاز**: زائرُ رابطٍ ليس مستخدماً للتطبيق. */
function isPublicTrack(pathname: string): boolean {
  return /^\/t\/[^/]+\/?$/.test(pathname);
}

function PublicTrackApp() {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <ConfigProvider>
          <Router>
            <ErrorBoundary resetKey="public-track">
              <Suspense fallback={null}>
                <Routes>
                  <Route path="/t/:token" element={<PublicTrackScreen />} />
                </Routes>
              </Suspense>
            </ErrorBoundary>
          </Router>
        </ConfigProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}

/** يفتح الصوتَ عند أوّل إيماءةٍ ويعزف توقيعَ العلامة مرةً واحدة.
 *
 * **التوقيعُ هنا لا في الشاشة الترحيبية** (قرارُ المالك §9.2): المتصفحاتُ تمنع
 * الصوتَ قبل إيماءةٍ من المستخدم، فنغمةُ الإقلاع **لا تُسمع في أوّل فتحة** —
 * وهي الفتحةُ التي يُبنى فيها الانطباعُ الأول. فتُنقل إلى أوّل لمسةٍ **بعد
 * الدخول**: أوّلُ ما يفعله صاحبُ الحساب في جلسته يُقابَل بتوقيع العلامة.
 *
 * ومرةً واحدةً في الجلسة: توقيعٌ يتكرر مع كل لمسةٍ يصير إزعاجاً لا هوية.
 */
function useSoundUnlock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const open = () => {
      const first = !isUnlocked();
      unlock();
      // التوقيعُ بعد الفتح مباشرةً — و`isUnlocked` قبله يميّز أوّلَ لمسةٍ فعلاً
      if (first && isUnlocked()) play("signature");
    };
    // `pointerdown` لا `click`: يقع أبكر، ويكفي المتصفحَ إيماءةً
    window.addEventListener("pointerdown", open, { once: true });
    window.addEventListener("keydown", open, { once: true });
    return () => {
      window.removeEventListener("pointerdown", open);
      window.removeEventListener("keydown", open);
    };
  }, [active]);
}

/** **اكتمالُ الإقلاع**: `/config` والجلسة — وقبله لا شاشةَ تُرسم تحت الترحيب. */
function useBooted(): boolean {
  const { config } = useConfig();
  const { loading } = useSession();
  return Boolean(config) && !loading;
}

function Boot({ children }: { children: ReactNode }) {
  // **ولا شاشةَ خطأٍ ولا انتظارٍ ثانية**: الترحيبُ فوق كلِّ شيءٍ حتى يكتمل الإقلاع، **وهو الذي يرسم حالَ الشبكة وزرَّ المحاولة**
  // (`lib/splash.ts`، §٦٢/١) — وشاشةٌ تحته لا يراها أحد، وشاشتان متتاليتان تُقرآن تعثّراً (§7.5)
  if (!useBooted()) return null;
  return <>{children}</>;
}

function Guarded({ children }: { children: ReactNode }) {
  const { user } = useSession();
  // **بعد الدخول وحدَه**: التوقيعُ هويةُ من دخل، لا صوتٌ يُقابل به من يكتب كلمةَ مروره
  useSoundUnlock(Boolean(user));
  if (!user) return <Navigate to="/login" replace />;
  // **حسابٌ في مهلة الحذف يرى شاشةَ الاستعادة وحدَها** (SPEC §59-ج) — والقرارُ
  // من الجلسة نفسِها لا من نداءٍ ثانٍ. **ولا بابَ آخرَ للراكب في المهلة**:
  // الخلفيةُ تردّ الرحلةَ والجهازَ، والشاشةُ لا تَعِد بما يُردّ.
  if (user.deletion_due_at) return <RestoreAccountScreen dueAt={user.deletion_due_at} />;
  return <>{children}</>;
}

function Anonymous({ children }: { children: ReactNode }) {
  const { user } = useSession();
  return user ? <Navigate to="/" replace /> : <>{children}</>;
}

/** الشريطُ **خارج الحركة وفوقها** — وهذا شرطُ انزلاق الحبّة لا تنميق.
 *
 * كان كلُّ شاشةٍ ترسم شريطَها، فمع كلِّ تنقّلٍ يُفكَّك شريطٌ ويُركَّب آخر —
 * و`layoutId` لا يقيس بين عنصرين لم يجتمعا في لحظة، فتقفز الحبّةُ ولا تنزلق.
 * قِيس: ثلاثةُ مواضعَ في تطبيق الراكب ولا موضعَ في الكبتن.
 *
 * وهو خارج `RouteTransition` كذلك كي **لا ينزلق مع الصفحة**: شريطُ تنقّلٍ
 * يسافر مع ما ينقلك إليه يُقرأ جزءاً من الصفحة لا ثابتاً فوقها.
 */
/** زرُّ الجهاز يُربط هنا لا في `main.tsx`: القاعدةُ تقرأ تاريخَ الملاح،
 *  فلا معنى لها خارج `Router`. */
function HardwareBack() {
  useEffect(() => bindHardwareBack(), []);
  return null;
}

/** **«رحلةٌ لم يكتمل دفعها» عند كلِّ فتح** (`design/PAYMENTS-UNCONFIRMED.md` §٦، SPEC §٦٤-ز) — **بعد الترحيب مباشرةً وقبل
 *  الرئيسية**: الترحيبُ فوق المسارات كلِّها (`WelcomeGate`)، فالصفحةُ تُفتح تحته **فتظهر لحظةَ يذوب** لا بعد أن تُرسم الرئيسية.
 *
 *  **مرّةً للفتحة** (`claimLaunchOpening`) — و«لاحقاً» يعود إلى الرئيسية فلا تُفتح ثانيةً حتى الفتحةِ التالية؛ **وحين تُفتح
 *  الرئيسيةُ وحدَها**: من دخل من رابطٍ أو عاد من صفحة البطاقة يصل حيث قصد. **وبعد الدخول كذلك** — المسارُ يصير `/` فيُسأل.
 *  **ولما بيد الراكب وحدَه** (`needsRider`): «بانتظار تأكيد الكبتن» شريطٌ لا صفحة (§٦). **ومطفأً لا نداءَ أصلاً.**
 *
 *  **ولا تُفتح فوق رحلةٍ جارية** — قاعدةُ `NavBar` تحتها («لا إشعارَ فوق قرار: رحلةٌ جاريةٌ تعني ورقةَ تتبّع»)، **وأختُها عند
 *  الكبتن** (`CaptainUnconfirmedOpening`). **ووقع بلا هذا**: راكبٌ أنهى رحلةً بلا إقرارٍ وطلب أخرى في مهلة السوق ثمّ أُعيد فتحُ
 *  التطبيق — فغطّت الصفحةُ ورقةَ تتبّع رحلته الجارية. **والرحلةُ تُسأل من بابها قبل الانتقال** (`refresh`) لا من الحال وحدَها:
 *  الحالُ فارغةٌ عند الإقلاع حتى يتكلّم المقبس، فـ«لا رحلة» قبل أن يُسأل أحدٌ ليست جواباً. */
function UnconfirmedOpening() {
  const { user } = useSession();
  const { ride, refresh } = useRide();
  const enabled = useFeature(user?.country_code, UNCONFIRMED_FLAG);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const busy = isActive(ride);
  // **أين هو حين يصل الجواب** لا حين سُئل — من انتقل أو بدأت رحلتُه في أثناء النداء لا يُنتزع من حيث ذهب
  const here = useRef({ pathname, busy });
  here.current = { pathname, busy };
  const owner = user && !user.deletion_due_at ? user.id : null;
  useEffect(() => {
    if (owner === null || !enabled || busy || pathname !== "/") return;
    if (!claimLaunchOpening(owner)) return;
    refreshUnconfirmed(owner)
      .then(async (data) => {
        if (!data.items.some(needsRider)) return;
        const active = await refresh();
        if (here.current.pathname === "/" && !here.current.busy && !isActive(active)) {
          navigate("/payments/unconfirmed");
        }
      })
      .catch(() => undefined);
  }, [owner, enabled, busy, pathname, navigate, refresh]);
  return null;
}

/** **التحديثُ الإلزاميُّ لا يقطع طلباً ولا رحلةً ولا دفعَها** (الأمرُ العاشر ٢٠٢٦-١٢-٢٧) — تقول للبوّابة «مشغول» ما دامت قائمة. */
function UpdateWatch() {
  const { ride } = useRide();
  const { user } = useSession();
  const { pathname } = useLocation();
  // **ودفعُ الرحلة وتقييمُها منها** — من فتحهما يكملهما
  const settling = /^\/(rides\/[^/]+\/(pay|rate)|payments\/|wallet\/pay)/.test(pathname);
  useUpdateBusy(isActive(ride) || ride?.status === "completed" || settling, async () =>
    user ? !isActive(await getActiveRide()) : tokens.refresh() === null,
  );
  return null;
}

function NavBar() {
  const { pathname } = useLocation();
  // **ولا إشعارَ فوق قرار**: رحلةٌ جاريةٌ تعني ورقةَ تتبّعٍ فيها «إلغاء»
  // و«أرسل تفاصيل رحلتك» — وتعريفٌ بمفتاحٍ يقف فوق أحدهما يُقرأ عطباً.
  // القاعدةُ نفسُها في تطبيق الكبتن، وهناك قِيست مرتين
  const { ride } = useRide();
  // **وأطوارُ الطلب في الرئيسية** (R06) حالٌ داخل `/` لا مسار — فتقول هي ما تغطّيه (`lib/navCover`)
  const coveredByScreen = useNavCovered();
  // **ورحلةٌ انتهت لا تُخفيه** (SPEC §٧٦-س): كان يُخفى «ما دامت رحلةٌ معروضة»، فـ«لاحقاً» يطوي الخاتمةَ ويُبقي الشريطَ غائباً
  if (navBarHidden(ride?.status ?? null, false, ACTIVE_RIDE_STATUSES)) return null;
  // **وشاشاتُ TAXO 2.0 التي لا شريطَ فيها في اللوحة** (R14 · R06) تغطّيه — **في المظهرين** (§٦٢/٣)
  const coveredByT2 = T2_COVERING.includes(pathname) || coveredByScreen;
  return (
    <>
      <WomenModeNotice />
      {/* **والنسخةُ المحفوظةُ تُقال** حين عرضها العاملُ بعد مهلته (§٦٢-د/٦) */}
      <StaleShellNotice />
      <ConnectionBanner />
      {/* **وشريطُ TaxoTabs في المظهرين** — كان القائمُ يُرسم في الليليّ (`ByTheme`)، والوجهاتُ هي هي (`lib/tabs.ts`) */}
      {showsNav(pathname) && !coveredByT2 ? <BottomNavT2 /> : null}
    </>
  );
}

/** المساراتُ التي ترسمها لوحةُ TAXO 2.0 **بلا شريط تبويب** — R14 «الإشعارات». */
const T2_COVERING = ["/account/notifications"];


/** **الترحيبُ عند كلِّ فتحة — وهو شاشةُ الإقلاع نفسُها** (TAXO 2.0، البندان ١٠ و١١، و§٦٢/١ و/١٠).
 *
 * **يُركَّب من أوّل رسمٍ لا بعد الإقلاع**: كان داخل `Boot` فيُرسم بعد `/config` والجلسة — **وقبله «ترحيبيةٌ» قديمةٌ في `index.html`**،
 * فرأى المالكُ القديمَ ثمّ الجديدَ في كلِّ فتحة. **والآن يحلّ محلَّ إطار الإقلاع** (أوّلُ إطارٍ منه بعينه)، **ويبقى حتى يكتمل الإقلاع**
 * وحالُ الشبكة عليه — ثمّ: **داخلٌ ⇒ يذوب** · **غيرُ داخلٍ ⇒ «حساب جديد» أو «دخول»** إلى شاشتيهما.
 *
 * فوق المسارات لا مساراً بينها: الشاشةُ التي تحته تُرسم في الوقت نفسِه، **فلا انتظارَ بعد أن يمضي**. **وسهمُ الرجوع في الدخول
 * والتسجيل يعيده** (`gate.ts`) إلى زرّيه بلا حركة.
 */
/** **بدءُ وضع الضيف** (SPEC §٧٦-ن/١) — الخادمُ يعطي رمزَ `guest` بحدِّه، ثمّ يُعاد تحميلُ التطبيق **فيُقلع في العرض**: الإعداداتُ
 *  تُقرأ بخدمات سوق العرض، والحسابُ ضيف، والمقبسُ محاكى — **بابٌ واحدٌ للإقلاع لا اثنان**. */
async function startGuestDemo(): Promise<string | null> {
  try {
    const answer = await startGuest(deviceId());
    enterDemo(answer.token);
    tokens.save({ access_token: "demo", refresh_token: "demo" });
    window.location.replace("/");
    return null;
  } catch (error) {
    if (error instanceof ApiError) return error.message;
    return tr("تعذّر بدء التجربة — تحقّق من الاتصال وأعد المحاولة");
  }
}

function WelcomeGate() {
  const { user, biometry } = useSession();
  const { config } = useConfig();
  // **النصُّ الكبير والتباينُ العالي** (SPEC §١٠٣ C/40) — يُطبَّقان في الجذر، فيبلغان كلَّ شاشة
  useDisplayPrefs(user?.country_code);
  // **تعطّلُ أندرويد الأصليّ** (SPEC §١٠٣ C/41) — ما حُفظ عند تعطّلٍ سابقٍ يُرسل بباب التقارير القائم
  useNativeCrashReports(user?.country_code);
  // **خارج أسواقنا** (SPEC §٧٦-ن/٦): دولةُ الشبكة معروفةٌ وليست سوقاً مفتوحاً — ولا حكمَ بلا رأس
  const region = config?.network_region ?? null;
  const outside = Boolean(
    region && !config?.countries.some((c) => c.country_code === region && c.status === "open"),
  );
  const guest = { available: Boolean(config?.guest_mode?.rider), outside, start: startGuestDemo };
  const booted = useBooted();
  const navigate = useNavigate();
  // **وصاحبُ البصمة عائدٌ لا جديد**: جلستُه محفوظةٌ خلف بصمته، وشاشةُ الدخول تحمل زرَّها — فيرى ما يراه الداخلُ ويمضي إليها
  const armed = Boolean(biometry?.available && biometry.armed);
  const signedIn = Boolean(user);
  // **ومن جاء من «كن راكباً» لا يرى الترحيب** (أمرُ المالك ٢٠٢٦-١١-٠٢): رقمُه ينتظره في الدخول، والترحيبُ يغطّيه
  const [shown, setShown] = useState(() => !pendingAddRole());
  // **وإطارُ الإقلاع يُرفع هنا حين لا يُركَّب الترحيب** (قِيس على المحاكي ٢٠٢٦-١١-٠٢): `#boot` يرفعه الترحيبُ وحدَه، فبقي فوق
  // شاشة الدخول والرقمُ مكتوبٌ تحته لا يراه أحد — عائلةُ `update-gate` نفسُها. **وبعد الإقلاع لا قبله**، فلا ومضةَ فارغة
  useLayoutEffect(() => {
    if (!shown && booted) removeBootFrame();
  }, [shown, booted]);
  const [reopened, setReopened] = useState(false);
  useEffect(() => setWelcomeOpen(shown), [shown]);
  const requests = useSyncExternalStore(subscribeWelcome, welcomeRequests);
  const seen = useRef(requests);
  useEffect(() => {
    if (requests === seen.current) return;
    seen.current = requests;
    setReopened(true);
    setShown(true);
  }, [requests]);
  const done = useCallback(
    (next?: WelcomeNext) => {
      setShown(false);
      setReopened(false);
      if (signedIn) return;
      navigate(next ?? "/login", { replace: true });
    },
    [signedIn, navigate],
  );
  if (!shown) return null;
  return (
    <Welcome
      key={reopened ? `again-${requests}` : "boot"}
      booted={booted}
      signedIn={signedIn || armed}
      reopened={reopened}
      guest={guest}
      onDone={done}
    />
  );
}

/** **لمسةُ إشعار النظام تنقل التطبيقَ المفتوح إلى وجهتها** (§٦٤-ج/٤-١، `onNotificationTap`) — تحت الموجّه لأنها تنقل به. */
function NotificationTaps() {
  const navigate = useNavigate();
  useEffect(
    () =>
      onNotificationTap((path, data) => {
        // **نقرةُ رسالةٍ أو مكالمة** (§٦٦) تفتح المحادثةَ أو شاشةَ الرنين فوق ما هو أمامه — لا صفحةَ الرحلة
        if (routeCommsPush(data, "tap")) return;
        navigate(path);
      }),
    [navigate],
  );
  // **ونقرةُ حملةٍ برابط شاشة في الغلاف** (§١٤٣) — المستمعُ في الرحلة (`RideComms`) للمحادثة والمكالمة وحدَهما
  useEffect(() => {
    if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable("PushNotifications")) return;
    let handle: { remove: () => Promise<void> } | null = null;
    void PushNotifications.addListener("pushNotificationActionPerformed", (item) => {
      const data = (item.notification.data ?? {}) as Record<string, string>;
      const link = data.type === "campaign" ? data.link : undefined;
      if (link && link.startsWith("/") && !link.startsWith("//")) navigate(link);
    })
      .then((listener) => {
        handle = listener;
      })
      .catch(() => undefined);
    return () => void handle?.remove();
  }, [navigate]);
  return null;
}

/** يلفّ الشاشاتِ بحدِّ خطأ، ويصفّره عند كل تنقّل — فرسالةُ عطبٍ في شاشةٍ
 *  لا تبقى على التي بعدها. */
function BoundaryByRoute({ children }: { children: ReactNode }) {
  const location = useLocation();
  return <ErrorBoundary resetKey={location.pathname}>{children}</ErrorBoundary>;
}

export default function App() {
  // **رابطُ التتبّع العامّ قبل الإقلاع كلِّه** — شجرتُه وحدَها (`PublicTrackApp`)
  if (isPublicTrack(window.location.pathname)) return <PublicTrackApp />;
  // **صفحةُ العودة من الوسيط في متصفّحٍ بلا جلسة** (SPEC §٨٤) — زرٌّ يفتح التطبيق، لا شاشةُ دخول
  if (isPublicPayReturn("rider", window.location.pathname)) return <PublicPayReturn app="rider" />;
  // **`reducedMotion="user"` من مكانٍ واحد** (§8): كلُّ حركةِ Framer في التطبيق
  // تصير فوريةً لمن طلب تقليلَ الحركة، بلا أن يفحص مكوّنٌ واحدٌ التفضيل
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
      {/* **بوّابةُ التحديث فوق كلِّ شيءٍ إلا السِمة** (البند ٨، §43): من
          حزمتُه دون الحدِّ **لا يصل شاشةَ الدخول أصلاً**، فلا معنى لوضعها
          تحت الجلسة. وتحت السِمة لأنها ترسم شاشةً بألوان النظام */}
      <UpdateGate app="rider">
      <ConfigProvider>
        <SessionProvider>
          <IconSetSwitch />
          <ToneSync />
          {/* تحت الجلسة والإعدادات: السِمة تُقرأ من إعلان صاحبة الحساب ومن
              مفتاح دولتها، فلا معنى لها قبلهما */}
          <BrandProvider>
            <Router>
            <Boot>
              {/* تحت الجلسة: الأماكنُ والوجهاتُ الأخيرة كلاهما لحسابٍ بعينه */}
              <PlacesProvider>
              <RideProvider>
                {/* **المحادثةُ والمكالمةُ داخل الرحلة** (§٦٦) — تحت الرحلة لأنها تقرأ رحلتَها ومقبسَها، **وفوق الشاشات** لأن المكالمةَ
                    ترنّ في أيِّ شاشة، وطبقتُها مرسومةٌ داخلها (`CommsLayerT2`) */}
                <RideComms>
                  <Toasts />
                  <IphonePush />
                  {/* **سوقُ حساب التجربة من موقعه** (§٧٤-أ/١٠) — لا يفعل شيئاً لغير حساب التجربة */}
                  <TestMarketAuto />
                  <UpdateWatch />
                  <NotificationTaps />
                  {/* **الحركةُ فوق `Suspense` لا تحته** (`ui/Motion.tsx`):
                      البديلُ فوقها كان يستبدل الشجرةَ المتحركةَ كلَّها فيموت
                      الانتقال — قِيس في المتصفح. و`Routes` مُثبَّتةٌ على الموقع
                      الذي تحمله الورقةُ الخارجة، وإلا رسمت الخارجةُ الداخلةَ */}
                  {/* **حدُّ الخطأ حول الشاشات** — لا فوق المزوّدين: خطأُ
                      شاشةٍ يُستبدل بها وحدها وتبقى السِمةُ والجلسةُ والشريط.
                      و`resetKey` المسارُ نفسُه، فلا تعلق الرسالةُ بعد تنقّل */}
                  <BoundaryByRoute>
                  <RouteTransition>
                    {(animated) => (
                    <Routes location={animated}>
                      <Route
                        path="/login"
                        element={
                          <Anonymous>
                            <LoginScreen />
                          </Anonymous>
                        }
                      />
                      <Route
                        path="/register"
                        element={
                          <Anonymous>
                            <RegisterScreen />
                          </Anonymous>
                        }
                      />

                      {/* العودة من صفحة الدفع المستضافة — عنوانٌ يعرفه المزود
                      (`settings.card_return_url`)، فلا يتغير */}
                      <Route
                        path="/payments/card/return"
                        element={
                          <Guarded>
                            <CardReturnScreen />
                          </Guarded>
                        }
                      />

                      <Route
                        path="/"
                        element={
                          <Guarded>
                            <HomeScreen />
                          </Guarded>
                        }
                      />
                      <Route
                        path="/rides"
                        element={
                          <Guarded>
                            <RidesT2Screen />
                          </Guarded>
                        }
                      />
                      <Route
                        path="/rides/:rideId"
                        element={
                          <Guarded>
                            <RideDetailsScreen />
                          </Guarded>
                        }
                      />
                      <Route
                        path="/rides/:rideId/pay"
                        element={
                          <Guarded>
                            <PaymentScreen />
                          </Guarded>
                        }
                      />
                      {/* **«رحلةٌ لم يكتمل دفعها»** (R31، `design/PAYMENTS-UNCONFIRMED.md` §٦) — تفتحها الفتحةُ (`UnconfirmedOpening`)
                          وشريطُ الرئيسية ونقرةُ إشعارها ومنعُ الطلب، **وبلا شريطٍ** (`lib/tabs.ts`)؛ ومطفأً تعيد نفسَها إلى الرئيسية */}
                      <Route
                        path="/payments/unconfirmed"
                        element={
                          <Guarded>
                            <UnconfirmedT2Screen />
                          </Guarded>
                        }
                      />
                      <Route
                        path="/rides/:rideId/rate"
                        element={
                          <Guarded>
                            {/* **نهايةُ الرحلة «R10» في المظهرين** — المنطقُ واحد (`useRating`) */}
                            <RatingT2Screen />
                          </Guarded>
                        }
                      />
                      <Route
                        path="/wallet"
                        element={
                          <Guarded>
                            <WalletT2Screen />
                          </Guarded>
                        }
                      />
                      <Route
                        path="/wallet/topup"
                        element={
                          <Guarded>
                            <WalletTopupScreen />
                          </Guarded>
                        }
                      />
                      <Route
                        path="/wallet/pay/return"
                        element={
                          <Guarded>
                            <PayReturnT2Screen />
                          </Guarded>
                        }
                      />
                      <Route
                        path="/wallet/pay/frame"
                        element={
                          <Guarded>
                            <CheckoutFrameScreen />
                          </Guarded>
                        }
                      />
                      <Route path="/redeem" element={<RedeemLink />} />
                      <Route
                        path="/wallet/card"
                        element={
                          <Guarded>
                            <CardRedeemT2Screen />
                          </Guarded>
                        }
                      />
                      <Route
                        path="/wallet/pay"
                        element={
                          <Guarded>
                            <PayRequestT2Screen />
                          </Guarded>
                        }
                      />
                      <Route
                        path="/wallet/transfer"
                        element={
                          <Guarded>
                            <WalletTransferScreen />
                          </Guarded>
                        }
                      />
                      <Route
                        path="/account"
                        element={
                          <Guarded>
                            <AccountT2Screen />
                          </Guarded>
                        }
                      />
                      <Route
                        path="/account/places"
                        element={
                          <Guarded>
                            <PlacesScreen />
                          </Guarded>
                        }
                      />
                      <Route
                        path="/account/referrals"
                        element={
                          <Guarded>
                            <ReferralsScreen />
                          </Guarded>
                        }
                      />
                      <Route
                        path="/loyalty"
                        element={
                          <Guarded>
                            <LoyaltyT2 />
                          </Guarded>
                        }
                      />
                      <Route
                        path="/gift-points"
                        element={
                          <Guarded>
                            <GiftPointsT2 />
                          </Guarded>
                        }
                      />
                      <Route
                        path="/offers"
                        element={
                          <Guarded>
                            <RiderOffersT2 />
                          </Guarded>
                        }
                      />
                      <Route
                        path="/plans"
                        element={
                          <Guarded>
                            <PlansT2 />
                          </Guarded>
                        }
                      />
                      <Route
                        path="/packages"
                        element={
                          <Guarded>
                            <PackagesT2 />
                          </Guarded>
                        }
                      />
                      <Route
                        path="/support"
                        element={
                          <Guarded>
                            <SupportListT2 />
                          </Guarded>
                        }
                      />

                      <Route
                        path="/support/:ticketId"
                        element={
                          <Guarded>
                            <SupportThreadT2 />
                          </Guarded>
                        }
                      />

                      <Route
                        path="/rides/:rideId/report"
                        element={
                          <Guarded>
                            <ReportRideT2 />
                          </Guarded>
                        }
                      />
                      <Route
                        path="/account/bookings"
                        element={
                          <Guarded>
                            <BookingsScreen />
                          </Guarded>
                        }
                      />
                      {/* **المشوارُ الثابت** (§٦٣-ج/٦) — الخطّةُ خلف مفتاحها (مطفأً تعيد الشاشةُ إلى «حسابي»)، **و«اشتراكاتي» تُقرأ ولو
                          أُطفئ**؛ والشريطُ تحتهما كأخواتهما */}
                      <Route
                        path="/account/commute"
                        element={
                          <Guarded>
                            <CommutePlanT2Screen />
                          </Guarded>
                        }
                      />
                      <Route
                        path="/account/commutes"
                        element={
                          <Guarded>
                            <CommutesT2Screen />
                          </Guarded>
                        }
                      />
                      {/* **بين المدن** (§٦٣-ج/٧) — الرحلاتُ والحجزُ خلف مفتاحها (مطفأً تعيد الشاشةُ إلى «حسابي»)، **و«حجوزاتي بين المدن»
                          تُقرأ ولو أُطفئ** — المالكُ يراجع القانونَ قبل الإشعال، ومالُ القائم محفوظ */}
                      {/* **بلاطاتُ «خدماتك»** (أمرُ المالك ٢٠٢٦-١٠-١٠، SPEC §٧٢) — عنوانٌ منطقيٌّ واحدٌ في التطبيقين (`storefront.SERVICE_ROUTES`) */}
                      <Route
                        path="/services/:service"
                        element={
                          <Guarded>
                            <ServiceRouteT2 />
                          </Guarded>
                        }
                      />
                      <Route
                        path="/account/intercity"
                        element={
                          <Guarded>
                            <IntercityT2Screen />
                          </Guarded>
                        }
                      />
                      <Route
                        path="/account/intercity/bookings"
                        element={
                          <Guarded>
                            <IntercityBookingsT2Screen />
                          </Guarded>
                        }
                      />
                      <Route
                        path="/account/settings"
                        element={
                          <Guarded>
                            <SettingsScreen />
                          </Guarded>
                        }
                      />
                      <Route
                        path="/account/permissions"
                        element={
                          <Guarded>
                            <PermissionsScreen />
                          </Guarded>
                        }
                      />
                      <Route
                        path="/account/notifications"
                        element={
                          <Guarded>
                            <NotificationsT2Screen />
                          </Guarded>
                        }
                      />
                      <Route
                        path="/account/cards"
                        element={
                          <Guarded>
                            <CardsScreen />
                          </Guarded>
                        }
                      />
                      {/* **حذفُ الحساب بعد مهلة** (SPEC §59) — حلّ محلَّ «إغلاق
                          الحساب»، والبابُ `‎/account/deletion` للدورين */}
                      <Route
                        path="/account/delete"
                        element={
                          <Guarded>
                            <DeleteAccountScreen />
                          </Guarded>
                        }
                      />
                      {/* **«الشروط والخصوصية»** (§٦١-ط/٣) — صفحةٌ واحدةٌ للوجهين تتبع المظهرَ القائم */}
                      <Route
                        path="/account/legal"
                        element={
                          <Guarded>
                            <LegalT2Screen />
                          </Guarded>
                        }
                      />
                      {/* **«حول التطبيق والتراخيص»** (SPEC §١٠٥/٤) — نسبةُ بيانات الخرائط كاملة */}
                      <Route
                        path="/account/licenses"
                        element={
                          <Guarded>
                            <LicensesT2Screen />
                          </Guarded>
                        }
                      />
                      {/* **«المساعدة والدعم»** (R30، §٦٢-ج/١٦) — الأسئلةُ وبريدُ الدعم من إعدادات الموقع، **والشريطُ تحتها كأخواتها** */}
                      <Route
                        path="/account/help"
                        element={
                          <Guarded>
                            <HelpT2Screen />
                          </Guarded>
                        }
                      />
                      {/* **«أرسل ملاحظة»** (SPEC §٧٦/٤) — جوارَ المساعدة، والشريطُ تحتها كأخواتها */}
                      <Route
                        path="/account/feedback"
                        element={
                          <Guarded>
                            <FeedbackRouteT2 />
                          </Guarded>
                        }
                      />
                      <Route
                        path="/account/feedback/mine"
                        element={
                          <Guarded>
                            <MyFeedbackT2Screen />
                          </Guarded>
                        }
                      />
                      {/* **رابطُ إشعار «تقييمك يهمّنا»** (SPEC §١٦٢/٧) — بطاقةُ Google داخل التطبيق ثمّ الرئيسيّة */}
                      <Route
                        path="/rate"
                        element={
                          <Guarded>
                            <RateRoute />
                          </Guarded>
                        }
                      />
                      <Route
                        path="/account/profile"
                        element={
                          <Guarded>
                            <ProfileScreen />
                          </Guarded>
                        }
                      />
                      {/* **الخدمةُ النسائية** (RW1، §٦٢-ج/٢٣) — من بطاقتها في «حسابي»، **والشريطُ تحتها كأخواتها** */}
                      <Route
                        path="/account/women"
                        element={
                          <Guarded>
                            <WomenServiceT2Screen />
                          </Guarded>
                        }
                      />

                      <Route path="*" element={<Navigate to="/" replace />} />
                    </Routes>
                    )}
                  </RouteTransition>
                  </BoundaryByRoute>
                  <HardwareBack />
                  <SecureScreen />
                  <UnconfirmedOpening />
                  {/* **شاشةُ إعادة القبول** (SPEC §٧٦-ع/٧ البند ٣) — داخل الإقلاع وتحت الترحيب، فوق الشاشات */}
                  <ReconsentGate app="rider" />
                  {/* **لا بوّابةَ «كلمةٍ مؤقّتة»** منذ التاسع/A (SPEC §١٥٤): الدخولُ بالرمز، فلا كلمةَ تُغيَّر */}
                  {/* **مدينةُ الراكب مرّةً** (البند ١٩، §١٣١) */}
                  <CityGate />
                  {/* **العودةُ من صفحة البطاقة إلى «نتيجة الدفع» دائماً** (SPEC §٨٤) */}
                  <PayReturnLinks />
                  {/* **جولةُ التطبيق** (أمرُ المالك ٢٠٢٦-١٠-٢٧) — أوّلَ فتحةٍ بعد الدخول أو الضيافة، وتحت إعادة القبول طبقةً */}
                  <AppTour app="rider" />
                  <NavBar />
                </RideComms>
              </RideProvider>
              </PlacesProvider>
            </Boot>
            {/* **فوق `Boot` لا داخلَه**: يُرسم من أوّل إطار ويبقى حتى يكتمل الإقلاع (§٦٢/١) */}
            <WelcomeGate />
            {/* **«وضع تجريبي» فوق كلِّ شاشة** (SPEC §٧٦-ن/٢) — **خارجَ كلِّ تخطيط**: الرحلةُ الجاريةُ تُخفي شريطَ التبويب وما معه، والشريطُ لا يُخفى */}
            <DemoBanner />
            </Router>
          </BrandProvider>
        </SessionProvider>
      </ConfigProvider>
      </UpdateGate>
      </ThemeProvider>
    </MotionConfig>
  );
}
