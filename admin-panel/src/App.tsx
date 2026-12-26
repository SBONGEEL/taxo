/** جذر اللوحة: المزوّدون، والمسارات، وحارسُ الجلسة.
 *
 * **وأقسامُ المرحلة 11 كلُّها مبنيّةٌ الآن**: الدخول، ونظرةٌ عامة، والخريطة
 * الحيّة، وسجل الرحلات، والسائقون والوثائق، والركّاب، والنزاعات، والمالية،
 * والاشتراكات والباقات، والتسعيرة، والتقارير، والإشعارات الجماعية،
 * والمستخدمون والصلاحيات، وسجل التدقيق، والإعدادات، وعقود المزوّدين.
 * وآليةُ «قريباً» في `components/Shell.tsx` باقيةٌ لأقسام المرحلة 12.
 *
 * والدولةُ الافتراضية من `/config` لا مكتوبةً هنا، فمزوّدُها تحت `Boot`.
 */

import { Suspense, useEffect, useState } from "react";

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

import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { Welcome } from "@/components/welcome/Welcome";
import { ErrorNote, Spinner } from "@/components/ui/Feedback";
import { ConfigProvider, useConfig } from "@/lib/config";
import { CountriesProvider } from "@/lib/countries";
import { CountryProvider } from "@/lib/country";
import { listenToNativeAlertTaps } from "@/lib/alert-push";
import { DAILY_SHORTCUTS, listenToOpenPath, syncDeviceSession } from "@/lib/admin-device";
import { useNavAccess } from "@/components/Shell";
import { AlertFeedProvider, recordPath } from "@/lib/alerts";
import { clearReturn, peekReturn, rememberReturn } from "@/lib/return-to";
import { listenToPushTaps } from "@/lib/push";
import { SessionProvider, useSession } from "@/lib/session";
import { ThemeProvider, useTheme } from "@/lib/theme";
import { UpdateGate } from "@/lib/update-gate";
import { IconSetSwitch } from "@/lib/icon-set";
import { bindHardwareBack } from "@/lib/hardware-back";
import { LoginScreen } from "@/screens/Login";
import { SplashDoor } from "@/components/SplashDoor";

const OverviewScreen = lazy(() =>
  import("@/screens/Overview").then((m) => ({ default: m.OverviewScreen })),
);
const PromoCodesScreen = lazy(() =>
  import("@/screens/Incentives").then((m) => ({ default: m.PromoCodesScreen })),
);
const ReferralsScreen = lazy(() =>
  import("@/screens/Incentives").then((m) => ({ default: m.ReferralsScreen })),
);
const FirstRideScreen = lazy(() =>
  import("@/screens/Incentives").then((m) => ({ default: m.FirstRideScreen })),
);
const CaptainInvitesScreen = lazy(() =>
  import("@/screens/Incentives").then((m) => ({ default: m.CaptainInvitesScreen })),
);
const LevelsScreen = lazy(() =>
  import("@/screens/Incentives").then((m) => ({ default: m.LevelsScreen })),
);
const GoalsScreen = lazy(() =>
  import("@/screens/Incentives").then((m) => ({ default: m.GoalsScreen })),
);
const PointsScreen = lazy(() =>
  import("@/screens/Incentives").then((m) => ({ default: m.PointsScreen })),
);
const GiftPointsScreen = lazy(() =>
  import("@/screens/Incentives").then((m) => ({ default: m.GiftPointsScreen })),
);
// **«حاسبة الهدايا»** (أمرُ المالك ١٩/١٢ §٤) — للمالك، محاكاةٌ في المتصفّح بلا بابِ كتابة
const GiftCalculatorScreen = lazy(() =>
  import("@/screens/GiftCalculator").then((m) => ({ default: m.GiftCalculatorScreen })),
);
// **«العمولة والإطلاق»** (أمرُ المالك ٢١/١٢ الثاني، البند ٢) — للمالك، لكلِّ دولةٍ في مكانٍ واحد، والحفظُ بعد المعاينة
const CommissionLaunchScreen = lazy(() =>
  import("@/screens/CommissionLaunch").then((m) => ({ default: m.CommissionLaunchScreen })),
);
// **الرئيسيّة** (البند ٣-أ، ٢٠٢٦-١٢-٠٧) — على `/overview` نفسِه: الإشاراتُ المحفوظةُ وكلُّ «*» تقع عليها
const HomeScreen = lazy(() =>
  import("@/screens/Home").then((m) => ({ default: m.HomeScreen })),
);
// **إشعاراتُ المالك** (SPEC §٨١) — القائمةُ والإعدادُ والمعاينة
const AlertsScreen = lazy(() => import("@/screens/Alerts").then((m) => ({ default: m.AlertsScreen })));
const AlertSettingsScreen = lazy(() =>
  import("@/screens/AlertSettings").then((m) => ({ default: m.AlertSettingsScreen })),
);
const AlertPreviewScreen = lazy(() =>
  import("@/screens/AlertPreview").then((m) => ({ default: m.AlertPreviewScreen })),
);
const LiveMapScreen = lazy(() =>
  import("@/screens/LiveMap").then((m) => ({ default: m.LiveMapScreen })),
);
const CampaignsScreen = lazy(() =>
  import("@/screens/Campaigns").then((m) => ({ default: m.CampaignsScreen })),
);
const NotificationTemplatesScreen = lazy(() =>
  import("@/screens/NotificationTemplates").then((m) => ({ default: m.NotificationTemplatesScreen })),
);
const CaptainsScreen = lazy(() =>
  import("@/screens/Captains").then((m) => ({ default: m.CaptainsScreen })),
);
const OfferBoardScreen = lazy(() => import("@/screens/OfferBoard").then((m) => ({ default: m.OfferBoardScreen })));
const MarketingBannersScreen = lazy(() =>
  import("@/screens/Marketing").then((m) => ({ default: m.MarketingBannersScreen })),
);
const SurchargesScreen = lazy(() =>
  import("@/screens/Surcharges").then((m) => ({ default: m.SurchargesScreen })),
);
const FoundersScreen = lazy(() =>
  import("@/screens/Founders").then((m) => ({ default: m.FoundersScreen })),
);
const SavingsScreen = lazy(() =>
  import("@/screens/Savings").then((m) => ({ default: m.SavingsScreen })),
);
const MarketingResultsScreen = lazy(() =>
  import("@/screens/Marketing").then((m) => ({ default: m.MarketingResultsScreen })),
);
const CaptainCampaignsScreen = lazy(() =>
  import("@/screens/CaptainCampaigns").then((m) => ({ default: m.CaptainCampaignsScreen })),
);
const MobilePaymentsScreen = lazy(() =>
  import("@/screens/MobilePayments").then((m) => ({
    default: m.MobilePayments,
  })),
);
const FinanceScreen = lazy(() =>
  import("@/screens/Finance").then((m) => ({ default: m.FinanceScreen })),
);
// **الملخّصاتُ المالية** (A37–A39، SPEC §٦٥-د) — صفحةُ قراءةٍ بصلاحيةٍ مستقلّة
const FinanceSummaryScreen = lazy(() =>
  import("@/screens/FinanceSummary").then((m) => ({ default: m.FinanceSummaryScreen })),
);
// **«المالية العامة» و«مالية الدولة»** (SPEC §٧٤-أ/٩)
const FinanceOverviewScreen = lazy(() =>
  import("@/screens/FinanceOverview").then((m) => ({ default: m.FinanceOverviewScreen })),
);
const FinanceCountryScreen = lazy(() =>
  import("@/screens/FinanceSummary").then((m) => ({ default: m.FinanceCountryScreen })),
);
const PaymentsScreen = lazy(() =>
  import("@/screens/Payments").then((m) => ({ default: m.PaymentsScreen })),
);
const DisputesScreen = lazy(() =>
  import("@/screens/Disputes").then((m) => ({ default: m.DisputesScreen })),
);
// **نظامُ الدفع الجديد** (SPEC §٧٣-هـ المرحلة ١)
// **بطاقاتُ TAXO** (SPEC §٧٣-هـ المرحلة ٢)
const CardBatchesScreen = lazy(() =>
  import("@/screens/TaxoCards").then((m) => ({ default: m.CardBatchesScreen })),
);
const CardSellScreen = lazy(() =>
  import("@/screens/CardSell").then((m) => ({ default: m.CardSellScreen })),
);
const CrossTransferScreen = lazy(() =>
  import("@/screens/CrossTransfer").then((m) => ({ default: m.CrossTransferScreen })),
);
const TaxoCardsScreen = lazy(() =>
  import("@/screens/TaxoCards").then((m) => ({ default: m.TaxoCardsScreen })),
);
const PaymentSystemScreen = lazy(() =>
  import("@/screens/PaymentSystem").then((m) => ({ default: m.PaymentSystemScreen })),
);
const UnconfirmedPaymentsScreen = lazy(() =>
  import("@/screens/UnconfirmedPayments").then((m) => ({ default: m.UnconfirmedPaymentsScreen })),
);
const NavBarsScreen = lazy(() =>
  import("@/screens/NavBarsScreen").then((m) => ({ default: m.NavBarsScreen })),
);
// **التوصيل** (أمرُ المالك ٢٦/١٢) — شاشاتُه من اللوحة المعتمدة، والتوصيلُ مطفأٌ في كلِّ دولةٍ حتى يفتحه المالك
const DeliveryNowScreen = lazy(() => import("@/screens/delivery/Now").then((m) => ({ default: m.DeliveryNowScreen })));
const StoresScreen = lazy(() => import("@/screens/delivery/Stores").then((m) => ({ default: m.StoresScreen })));
const StoreScreen = lazy(() => import("@/screens/delivery/Stores").then((m) => ({ default: m.StoreScreen })));
const DeliveryDecisionsScreen = lazy(() => import("@/screens/delivery/Decisions").then((m) => ({ default: m.DeliveryDecisionsScreen })));
const DeliveryDisputeScreen = lazy(() => import("@/screens/delivery/Decisions").then((m) => ({ default: m.DeliveryDisputeScreen })));
const DeliveryShortageScreen = lazy(() => import("@/screens/delivery/Shortages").then((m) => ({ default: m.DeliveryShortageScreen })));
const DeliveryReportScreen = lazy(() => import("@/screens/delivery/Decisions").then((m) => ({ default: m.DeliveryReportScreen })));
const StoreSettlementsScreen = lazy(() => import("@/screens/delivery/Money").then((m) => ({ default: m.StoreSettlementsScreen })));
const StoreSettlementScreen = lazy(() => import("@/screens/delivery/Money").then((m) => ({ default: m.StoreSettlementScreen })));
const CustomerTopupsScreen = lazy(() => import("@/screens/delivery/Money").then((m) => ({ default: m.CustomerTopupsScreen })));
const CashierDevicesScreen = lazy(() => import("@/screens/delivery/Devices").then((m) => ({ default: m.CashierDevicesScreen })));
const DeliveryStatsScreen = lazy(() => import("@/screens/delivery/Stats").then((m) => ({ default: m.DeliveryStatsScreen })));
const DeliverySettingsScreen = lazy(() => import("@/screens/delivery/Settings").then((m) => ({ default: m.DeliverySettingsScreen })));
const SeasonalScreen = lazy(() =>
  import("@/screens/SeasonalScreen").then((m) => ({ default: m.SeasonalScreen })),
);
const AppRatingScreen = lazy(() =>
  import("@/screens/AppRating").then((m) => ({ default: m.AppRatingScreen })),
);
const SocialLinksScreen = lazy(() =>
  import("@/screens/SocialLinks").then((m) => ({ default: m.SocialLinksScreen })),
);
const OtpChannelsScreen = lazy(() =>
  import("@/screens/OtpChannelsScreen").then((m) => ({ default: m.OtpChannelsScreen })),
);
const OtpTemplatesScreen = lazy(() =>
  import("@/screens/OtpTemplatesScreen").then((m) => ({
    default: m.OtpTemplatesScreen,
  })),
);
const SettingsScreen = lazy(() =>
  import("@/screens/Settings").then((m) => ({ default: m.SettingsScreen })),
);
// **المرافقُ الحيويّة** (§٦٣-ج/٢) — حزمةٌ كسولةٌ بخريطتها: `mapbox-gl` لا يُحمَّل لمن لم يفتحها
const FacilitiesScreen = lazy(() =>
  import("@/screens/Facilities").then((m) => ({ default: m.FacilitiesScreen })),
);
// **الأماكن** (§٧١-د/١٤) — حزمةٌ كسولةٌ كأختها
const DocumentRequirementsScreen = lazy(() =>
  import("@/screens/DocumentRequirements").then((m) => ({ default: m.DocumentRequirementsScreen })),
);
const CreateAccountScreen = lazy(() =>
  import("@/screens/CreateAccount").then((m) => ({ default: m.CreateAccountScreen })),
);
const DriverReviewScreen = lazy(() => import("@/screens/DriverReview").then((m) => ({ default: m.DriverReviewScreen })));
const CaptainsMapScreen = lazy(() => import("@/screens/CaptainsMap").then((m) => ({ default: m.CaptainsMapScreen })));
const TripInvoicesScreen = lazy(() => import("@/screens/TripInvoices").then((m) => ({ default: m.TripInvoicesScreen })));
const DemandStatsScreen = lazy(() => import("@/screens/DemandStats").then((m) => ({ default: m.DemandStatsScreen })));
const AudienceScreen = lazy(() => import("@/screens/Audience").then((m) => ({ default: m.AudienceScreen })));
const CatalogScreen = lazy(() =>
  import("@/screens/Catalog").then((m) => ({ default: m.CatalogScreen })),
);
const MapNamesScreen = lazy(() =>
  import("@/screens/MapNames").then((m) => ({ default: m.MapNamesScreen })),
);
const PlacesScreen = lazy(() =>
  import("@/screens/Places").then((m) => ({ default: m.PlacesScreen })),
);
const MapReviewScreen = lazy(() =>
  import("@/screens/MapReview").then((m) => ({ default: m.MapReviewScreen })),
);
const FareRoundingScreen = lazy(() =>
  import("@/screens/FareRounding").then((m) => ({ default: m.FareRoundingScreen })),
);
// **مساراتُ بين المدن** (§٦٣-ج/٧) — حزمةٌ كسولةٌ كأختها
const IntercityScreen = lazy(() =>
  import("@/screens/Intercity").then((m) => ({ default: m.IntercityScreen })),
);
const ProvidersScreen = lazy(() =>
  import("@/screens/Providers").then((m) => ({ default: m.ProvidersScreen })),
);
// **«مناطق التسعير»** (SPEC §٧٤-أ/٥) — حزمةٌ كسولةٌ بخريطتها
const CityBoundariesScreen = lazy(() =>
  import("@/screens/CityBoundaries").then((m) => ({ default: m.CityBoundariesScreen })),
);
const PricingZonesScreen = lazy(() =>
  import("@/screens/PricingZones").then((m) => ({ default: m.PricingZonesScreen })),
);
// **«الدول» والحدود** (SPEC §٧٤-أ/٢–٣)
const MarketsScreen = lazy(() =>
  import("@/screens/Markets").then((m) => ({ default: m.MarketsScreen })),
);
const SiteStatsScreen = lazy(() =>
  import("@/screens/SiteStats").then((m) => ({ default: m.SiteStatsScreen })),
);
const FacebookScreen = lazy(() =>
  import("@/screens/Facebook").then((m) => ({ default: m.FacebookScreen })),
);
const ReleasesScreen = lazy(() =>
  import("@/screens/Releases").then((m) => ({ default: m.ReleasesScreen })),
);
const PoliciesScreen = lazy(() =>
  import("@/screens/Policies").then((m) => ({ default: m.PoliciesScreen })),
);
const SiteScreen = lazy(() =>
  import("@/screens/Site").then((m) => ({ default: m.SiteScreen })),
);
const RidesScreen = lazy(() =>
  import("@/screens/Rides").then((m) => ({ default: m.RidesScreen })),
);
const RidersScreen = lazy(() =>
  import("@/screens/Riders").then((m) => ({ default: m.RidersScreen })),
);
const PhotoReportsScreen = lazy(() =>
  import("@/screens/PhotoReports").then((m) => ({ default: m.PhotoReports })),
);
const EmergenciesScreen = lazy(() =>
  import("@/screens/Emergencies").then((m) => ({ default: m.EmergenciesScreen })),
);
// **الدفعُ بالبطاقة عبر Whop** (٢٠٢٦-١١-١٣) — الكباتنُ والركّابُ في الأردن
const WhopPayScreen = lazy(() =>
  import("@/screens/WhopPay").then((m) => ({ default: m.WhopPayScreen })),
);
const CardPayScreen = lazy(() =>
  import("@/screens/CardPay").then((m) => ({ default: m.CardPayScreen })),
);
const NewFeaturesScreen = lazy(() =>
  import("@/screens/NewFeatures").then((m) => ({ default: m.NewFeaturesScreen })),
);
const EtaAccuracyScreen = lazy(() =>
  import("@/screens/EtaAccuracy").then((m) => ({ default: m.EtaAccuracyScreen })),
);
const SupportTicketsScreen = lazy(() =>
  import("@/screens/SupportTickets").then((m) => ({ default: m.SupportTicketsScreen })),
);
const FeedbackScreen = lazy(() =>
  import("@/screens/Feedback").then((m) => ({ default: m.FeedbackScreen })),
);
// **الرسائلُ المبلَّغُ عنها** (A30، §٦٦-ب/١٣) — بصلاحية `trip_chats.read`، والشاشةُ تقول المنعَ لمن لا يملكها
const ChatRoomsScreen = lazy(() =>
  import("@/screens/ChatRooms").then((m) => ({ default: m.ChatRoomsScreen })),
);
const ChatReportsScreen = lazy(() =>
  import("@/screens/ChatReports").then((m) => ({ default: m.ChatReportsScreen })),
);
const OffersScreen = lazy(() =>
  import("@/screens/Offers").then((m) => ({ default: m.OffersScreen })),
);
const SubscriptionsScreen = lazy(() =>
  import("@/screens/Subscriptions").then((m) => ({
    default: m.SubscriptionsScreen,
  })),
);
const AmbassadorsScreen = lazy(() =>
  import("@/screens/Ambassadors").then((m) => ({ default: m.AmbassadorsScreen })),
);
// **«الفئات والتسعيرة»** (أمرُ المالك ١٩/١٢) — بدل «التسعيرة» (SPEC §4) و«فئات الرحلة» (A40، §٦٧)
const CategoriesPricingScreen = lazy(() =>
  import("@/screens/CategoriesPricing").then((m) => ({ default: m.CategoriesPricingScreen })),
);
// **تفضيلاتُ الرحلة** (SPEC §١٦٦)
const TripPreferencesScreen = lazy(() =>
  import("@/screens/TripPreferences").then((m) => ({ default: m.TripPreferencesScreen })),
);
// **باقاتُ الركّاب والحسابات** (SPEC §١٦٧)
const RiderPackagesScreen = lazy(() =>
  import("@/screens/RiderPackages").then((m) => ({ default: m.RiderPackagesScreen })),
);
const AccountsScreen = lazy(() => import("@/screens/Accounts").then((m) => ({ default: m.AccountsScreen })));
const ReportsScreen = lazy(() =>
  import("@/screens/Reports").then((m) => ({ default: m.ReportsScreen })),
);
const UsersScreen = lazy(() =>
  import("@/screens/Users").then((m) => ({ default: m.UsersScreen })),
);
const AdminAppScreen = lazy(() =>
  import("@/screens/AdminApp").then((m) => ({ default: m.AdminAppScreen })),
);
const StaffDevicesScreen = lazy(() =>
  import("@/screens/StaffDevices").then((m) => ({ default: m.StaffDevicesScreen })),
);
const OtpLocksScreen = lazy(() =>
  import("@/screens/OtpLocks").then((m) => ({ default: m.OtpLocksScreen })),
);
const AuditScreen = lazy(() =>
  import("@/screens/Audit").then((m) => ({ default: m.AuditScreen })),
);
const ErrorsScreen = lazy(() =>
  import("@/screens/Errors").then((m) => ({ default: m.ErrorsScreen })),
);
const VehicleSkinsScreen = lazy(() =>
  import("@/screens/VehicleSkins").then((m) => ({
    default: m.VehicleSkinsScreen,
  })),
);
const SkinPurchasesScreen = lazy(() =>
  import("@/screens/SkinPurchases").then((m) => ({
    default: m.SkinPurchasesScreen,
  })),
);
const ChangePasswordScreen = lazy(() =>
  import("@/screens/ChangePassword").then((m) => ({ default: m.ChangePasswordScreen })),
);
// **مراجعةُ تحويلات BaridiMob** (SPEC §٨٢-ب) — صفحةُ المراجع وحدُها، ويفتحها المالك
const PaymentProtectionScreen = lazy(() =>
  import("@/screens/PaymentProtection").then((m) => ({ default: m.PaymentProtectionScreen })),
);
const TransfersScreen = lazy(() =>
  import("@/screens/Transfers").then((m) => ({ default: m.TransfersScreen })),
);
// **دفعاتُ كليك في الأردن** و**«المالية»** (أمرُ المالك ١٨/١٢ وإضافتُه)
const CliqPayScreen = lazy(() => import("@/screens/CliqPay").then((m) => ({ default: m.CliqPayScreen })));
const FinanceInboxScreen = lazy(() => import("@/screens/FinanceInbox").then((m) => ({ default: m.FinanceInboxScreen })));
const SecurityScreen = lazy(() =>
  import("@/screens/Security").then((m) => ({ default: m.SecurityScreen })),
);

function Centered({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-16 bg-bg px-24 text-center">
      {children}
    </div>
  );
}

function Boot({ children }: { children: ReactNode }) {
  const { config, error, reload } = useConfig();
  const { loading, user, enrollmentRequired, passwordChangeRequired } = useSession();

  if (!config && error) {
    return (
      <Centered>
        <div className="text-30 font-bold tracking-wordmark text-ink">TAXO</div>
        <ErrorNote message={error} />
        <SplashDoor />
        <button
          type="button"
          onClick={reload}
          className="text-13 font-semibold text-ink underline"
        >
          إعادة المحاولة
        </button>
      </Centered>
    );
  }

  if (!config || loading) {
    return (
      <Centered>
        <div className="text-30 font-bold tracking-wordmark text-ink">TAXO</div>
        <Spinner />
      </Centered>
    );
  }

  return (
    // **الأسواقُ تُسأل بعد الدخول وحده**: البابُ `StaffUser`، وشاشةُ الدخول
    // تقرأ بادئةَ الهاتف من `/config` كما كانت. **ولا قبل أن تُفتح الأبواب** (قِيس على الإنتاج 2026-10-22): المالكُ دخل
    // أوّلَ مرّةٍ فردّ `/admin/countries` بـ403 `password_change_required`، وغيّر كلمتَه، **ولم تُسأل الأسواقُ ثانيةً** — فبقي
    // المبدّلُ «JO» وحده بلا ليبيا ولا الجزائر. **فزوالُ العلَم هو ما يُعيد السؤال**
    <CountriesProvider
      enabled={Boolean(user) && !enrollmentRequired && !passwordChangeRequired && !isReviewerOnly(user?.roles) && !isSellerOnly(user?.roles)}
    >
      <CountryProvider fallback={config.default_country_code}>
        {/* **بابُ الافتتاحيّة** حين يكتمل الإقلاع (قرارُ المالك ٢٠٢٦-١٢-١٠) */}
        <SplashDoor />
        <IconSetSwitch />
        {children}
      </CountryProvider>
    </CountriesProvider>
  );
}

/** **مراجعُ التحويلات وحدَه** (SPEC §٨٢-ب/٥) — لا يحمل `admin`، فكلُّ صفحةٍ غيرُ صفحته مغلقةٌ في الخادم؛ والشاشةُ تقوده إليها */
export function isReviewerOnly(roles: readonly string[] | undefined): boolean {
  return Boolean(roles?.includes("payment_reviewer") && !roles.includes("admin"));
}

/** **بائعُ البطاقات وحدَه** (SPEC §١٠٠-ب/٥) — صفحةُ البيع وحدَها، والخادمُ يردّه عن كلِّ بابٍ غيرِ بابه */
export function isSellerOnly(roles: readonly string[] | undefined): boolean {
  return Boolean(roles?.includes("card_seller") && !roles.includes("admin"));
}

/** **بلا جلسة ⇐ «الدخول»، والصفحةُ المطلوبة تُحفظ** (البند ٢، ٢٠٢٦-١٢-٠٧) — فيكمل الدخولُ إليها لا إلى الافتراضيّ */
function ToLogin() {
  const { pathname, search } = useLocation();
  rememberReturn(pathname + search);
  return <Navigate to="/login" replace />;
}

function Guarded({ children }: { children: ReactNode }) {
  const { user, enrollmentRequired, passwordChangeRequired } = useSession();
  const { pathname } = useLocation();
  // **وصل الداخلُ صفحةً محروسة ⇐ الوجهةُ المحفوظةُ استُهلكت** — فلا تعود في دخولٍ لاحق
  useEffect(() => {
    if (user) clearReturn();
  }, [user]);
  if (!user) return <ToLogin />;
  // **بوابةُ الإلزام** (12-د): الخلفيةُ ردّت `totp_enrollment_required`، فكلُّ
  // مسارٍ إداريٍّ مغلقٌ حتى يُسجّل عاملَه. وقيادتُه إلى الشاشة التي تفتح البابَ
  // أصدقُ من ترك كل شاشةٍ ترسم خطأً أحمر لا مخرجَ منه
  if (enrollmentRequired) return <Navigate to="/security" replace />;
  // **وبوّابةُ الكلمة بعدها** (SPEC §٧٦-م/٢): العاملُ أوّلاً — بابُ التغيير محروسٌ به — ثمّ الكلمة
  if (passwordChangeRequired) return <Navigate to="/account/password" replace />;
  if (isReviewerOnly(user.roles) && pathname !== "/transfers") return <Navigate to="/transfers" replace />;
  if (isSellerOnly(user.roles) && pathname !== "/sell") return <Navigate to="/sell" replace />;
  return <>{children}</>;
}

/** **شاشةُ تغيير الكلمة لا تخضع لبوّابة الكلمة** — وإلا صارت حلقةً مغلقة؛ **وتخضع لبوّابة العامل** كما يخضع بابُها في الخلفية. */
function AccountGuarded({ children }: { children: ReactNode }) {
  const { user, enrollmentRequired } = useSession();
  if (!user) return <ToLogin />;
  if (enrollmentRequired) return <Navigate to="/security" replace />;
  return <>{children}</>;
}

/** شاشةُ الأمان وحدها لا تخضع لبوابة الإلزام — وإلا صارت الحلقةُ مغلقة:
 *  «سجّل عاملاً» على بابٍ لا يُفتح قبل تسجيل عامل. */
function SecurityGuarded({ children }: { children: ReactNode }) {
  const { user, enrollmentRequired, passwordChangeRequired } = useSession();
  if (!user) return <ToLogin />;
  // **من سجّل عاملَه ولم يغيّر كلمتَه** يمضي إلى التغيير — شاشةُ الأمان تبقى له ما دام العاملُ ناقصاً
  if (passwordChangeRequired && !enrollmentRequired) return <Navigate to="/account/password" replace />;
  return <>{children}</>;
}

/** نقرةُ الإشعار تفتح وجهتَها — **داخل `Router` لأن `useNavigate` يحتاجه**.
 *
 * **ولا تُرسم شيئاً**: مستمعٌ يعيش ما عاش التطبيق، ويُفكّ عند التفكيك. وفي
 * المتصفح `listenToPushTaps` يعيد دالّةً فارغةً بلا نداءٍ ولا خطأ.
 *
 * **ولمَ لا يُعلَّق داخل الجلسة؟** لأن `SessionProvider` **خارج** `Router`،
 * ومستمعٌ يقود إلى مسارٍ لا يملك مُوجِّهاً يحتاج `window.location` — فيُعيد
 * تحميلَ الصفحة كاملةً ويُسقط الجلسةَ من الذاكرة.
 */
function PushTaps() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user } = useSession();
  // **الوجهةُ تنتظر حتى تستقرّ البداية** (§٨١، قِيس على المحاكي ٢٠٢٦-١٠-٢١): نقرةٌ تُقلع التطبيقَ المقتولَ تصل قبل أن تُعرف الجلسة
  // **وقبل أن يحوّل الجذرُ إلى «نظرة عامة»** — فكان التحويلُ يقع بعدها ويمحوها. فتُحفظ، وتُنفَّذ حين يُعرف الداخلُ ويُغادَر «/»
  const [pending, setPending] = useState<string | null>(null);
  useEffect(() => {
    if (pending && user && pathname !== "/") {
      setPending(null);
      if (pathname + window.location.search !== pending) navigate(pending);
    }
  }, [pending, user, pathname, navigate]);
  useEffect(() => {
    let unlisten: (() => void) | null = null;
    let dropped = false;
    // **وعبر `pending` لا `navigate` مباشرةً** (البند ٢): نقرةٌ تُقلع التطبيقَ تصل قبل الجلسة فكان التحويلُ يمحوها — كأختها تحتها
    void listenToPushTaps((path) => setPending(path)).then((off) => {
      if (dropped) off();
      else unlisten = off;
    });
    // **إشعارُ المالك يرسمه الملحقُ الأصليّ** (§٨١) — نقرتُه تفتح سجلَّه، والمسارُ يُشتقّ هنا لا يُقرأ منه
    let unlistenNative: (() => void) | null = null;
    void listenToNativeAlertTaps((alert) => setPending(recordPath(alert))).then((off) => {
      if (dropped) off();
      else unlistenNative = off;
    });
    // **واختصارُ الضغط المطوّل والودجة** (تطبيقُ المشرف ٠٧/١٢، البند ٣) — كالإشعار: عبر `pending` فلا يمحوه تحويلُ البداية
    let unlistenPath: (() => void) | null = null;
    void listenToOpenPath((path) => setPending(path)).then((off) => {
      if (dropped) off();
      else unlistenPath = off;
    });
    // **ومن عامل المتصفّح** (`public/alerts-sw.js`): «افتح» واللوحةُ مفتوحةٌ في لسانٍ آخر — تنتقل بلا إعادة تحميل
    const onWorker = (event: MessageEvent) => {
      const message = event.data as { type?: string; target?: string } | null;
      if (message?.type === "taxo:admin-alert-open" && typeof message.target === "string" && message.target.startsWith("/")) {
        setPending(message.target);
      }
    };
    navigator.serviceWorker?.addEventListener("message", onWorker);
    return () => {
      dropped = true;
      unlisten?.();
      unlistenNative?.();
      unlistenPath?.();
      navigator.serviceWorker?.removeEventListener("message", onWorker);
    };
  }, [navigate]);
  return null;
}

/** **الجلسةُ على الهاتف** (تطبيقُ المشرف ٠٧/١٢، البند ٣): دخولٌ يُسلِّح قفلَ البصمة ويضع اختصاراتِ ما تملكه الجلسةُ وحدَه،
 *  وخروجٌ يمحوهما مع الودجة. لا يُرسم شيئاً، وفي المتصفّح لا يفعل شيئاً. */
function DeviceSession() {
  const { user } = useSession();
  const can = useNavAccess();
  const allowed = DAILY_SHORTCUTS.filter((item) => can(item.path));
  const key = user ? `${user.id}:${allowed.map((item) => item.path).join(",")}` : "";
  useEffect(() => {
    void syncDeviceSession(Boolean(user), allowed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return null;
}

/** **الترحيبُ عند كلِّ فتحة** — للوحة وتطبيقِ المشرف معاً (قرارُ المالك ٢٠٢٦-١٠-٠٤، §61-٥).
 *
 * **ولا يأخذان غيرَه** حتى يُصمَّما: تكوُّنُ الـX ثمّ يمضي — الداخلُ إلى حيث كان، وغيرُ الداخل إلى
 * شاشة الدخول القائمة **التي تحته أصلاً** (`Guarded`)، فلا تنقّلَ هنا ولا نداء. والسِمةُ سِمةُ
 * اللوحة لحظةَ الفتح (ليليٌّ افتراضاً)، **والشعارُ يُحتوى على الحاسوب** (`welcome.css`).
 */
function WelcomeGate() {
  const { dark } = useTheme();
  const [shown, setShown] = useState(true);
  if (!shown) return null;
  return <Welcome dark={dark} onDone={() => setShown(false)} />;
}

function Anonymous({ children }: { children: ReactNode }) {
  const { user } = useSession();
  // **الداخلُ يكمل إلى ما طلبه قبل الدخول** (إشعارٌ فُتح بلا جلسة)، وإلا فالصفحةُ الرئيسيّة
  return user ? <Navigate to={peekReturn() ?? "/overview"} replace /> : <>{children}</>;
}

export default function App() {
  // **زرُّ الجهاز** (§١٥٠، قِيس على S21): الطبقةُ العليا ثمّ التاريخ ثمّ الخروجُ بضغطتين
  useEffect(() => bindHardwareBack(), []);
  return (
    <ThemeProvider>
      {/* **بوّابةُ التحديث فوق كلِّ شيءٍ إلا السِمة** (البند ٨، §43). **ولا
          تعمل في متصفّح**: لا حزمةَ في متصفّحٍ لتُحدَّث — فهي لغلاف المشرف
          على الهاتف وحدَه */}
      <UpdateGate app="panel">
      <ConfigProvider>
        <SessionProvider>
          <Boot>
            <Router>
              <PushTaps />
              <DeviceSession />
              <Suspense
                fallback={
                  <Centered>
                    <Spinner />
                  </Centered>
                }
              >
                <ErrorBoundary>
                <AlertFeedProvider>
                <Routes>
                  <Route
                    path="/login"
                    element={
                      <Anonymous>
                        <LoginScreen />
                      </Anonymous>
                    }
                  />
                  <Route
                    path="/alerts"
                    element={
                      <Guarded>
                        <AlertsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/alerts/settings"
                    element={
                      <Guarded>
                        <AlertSettingsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/alerts/preview"
                    element={
                      <Guarded>
                        <AlertPreviewScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/payment-protection"
                    element={
                      <Guarded>
                        <PaymentProtectionScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/transfers"
                    element={
                      <Guarded>
                        <TransfersScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/cliq"
                    element={
                      <Guarded>
                        <CliqPayScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/finance/inbox"
                    element={
                      <Guarded>
                        <FinanceInboxScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/promo-codes"
                    element={
                      <Guarded>
                        <PromoCodesScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/referrals"
                    element={
                      <Guarded>
                        <ReferralsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/first-ride"
                    element={
                      <Guarded>
                        <FirstRideScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/invites"
                    element={
                      <Guarded>
                        <CaptainInvitesScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/levels"
                    element={
                      <Guarded>
                        <LevelsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/driver-goals"
                    element={
                      <Guarded>
                        <GoalsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/points"
                    element={
                      <Guarded>
                        <PointsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/gift-points"
                    element={
                      <Guarded>
                        <GiftPointsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/gift-calculator"
                    element={
                      <Guarded>
                        <GiftCalculatorScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/commission-launch"
                    element={
                      <Guarded>
                        <CommissionLaunchScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/campaigns"
                    element={
                      <Guarded>
                        <CampaignsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/notification-templates"
                    element={
                      <Guarded>
                        <NotificationTemplatesScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/overview"
                    element={
                      <Guarded>
                        <HomeScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/numbers"
                    element={
                      <Guarded>
                        <OverviewScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/live-map"
                    element={
                      <Guarded>
                        <LiveMapScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/drivers"
                    element={
                      <Guarded>
                        <CaptainsScreen />
                      </Guarded>
                    }
                  />
                  {/* **مساراتُ الهاتف** — بتخطيطٍ ثانٍ بلا غلاف اللوحة،
                      وتقرأ المسارات نفسَها. **ولا مشروعٌ رابع**: ما ينسخه
                      المشروعُ الرابع (الجلسة والصلاحيات وعقد الأخطاء
                      والسلّم) هو بعينه ما يفترق. */}
                  <Route
                    path="/m/payments"
                    element={
                      <Guarded>
                        <MobilePaymentsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/finance"
                    element={
                      <Guarded>
                        <FinanceScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/trip-invoices"
                    element={
                      <Guarded>
                        <TripInvoicesScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/payments"
                    element={
                      <Guarded>
                        <PaymentsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/disputes"
                    element={
                      <Guarded>
                        <DisputesScreen />
                      </Guarded>
                    }
                  />
                  {/* **«المدفوعات غير المؤكدة»** (A10، `design/PAYMENTS-UNCONFIRMED.md` §٥، SPEC §٦٤-ز) — الأقدمُ أوّلاً وأفعالُه
                      الأربعة، كلٌّ بسببٍ مكتوب */}
                  <Route
                    path="/card-batches"
                    element={
                      <Guarded>
                        <CardBatchesScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/sell"
                    element={
                      <Guarded>
                        <CardSellScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/cross-transfer"
                    element={
                      <Guarded>
                        <CrossTransferScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/taxo-cards"
                    element={
                      <Guarded>
                        <TaxoCardsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/whop-pay"
                    element={
                      <Guarded>
                        <WhopPayScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/card-pay"
                    element={
                      <Guarded>
                        <CardPayScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/payment-system"
                    element={
                      <Guarded>
                        <PaymentSystemScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/payments/unconfirmed"
                    element={
                      <Guarded>
                        <UnconfirmedPaymentsScreen />
                      </Guarded>
                    }
                  />
                  {/* **الملخّصاتُ المالية** (A37–A39، SPEC §٦٥-د) — **والمنعُ من الخادم** (٤٠٣ ⇒ صفحةُ «تحتاج الصلاحية»)، لا من الدور */}
                  <Route
                    path="/finance/summary"
                    element={
                      <Guarded>
                        <FinanceSummaryScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/finance/overview"
                    element={
                      <Guarded>
                        <FinanceOverviewScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/finance/country/:code"
                    element={
                      <Guarded>
                        <FinanceCountryScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/nav-bars"
                    element={
                      <Guarded>
                        <NavBarsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/delivery"
                    element={
                      <Guarded>
                        <DeliveryNowScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/delivery/stores"
                    element={
                      <Guarded>
                        <StoresScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/delivery/stores/:id"
                    element={
                      <Guarded>
                        <StoreScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/delivery/reports"
                    element={
                      <Guarded>
                        <DeliveryDecisionsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/delivery/reports/undelivered/:id"
                    element={
                      <Guarded>
                        <DeliveryDisputeScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/delivery/reports/short/:id"
                    element={
                      <Guarded>
                        <DeliveryShortageScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/delivery/reports/:id"
                    element={
                      <Guarded>
                        <DeliveryReportScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/delivery/settlements"
                    element={
                      <Guarded>
                        <StoreSettlementsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/delivery/settlements/:id"
                    element={
                      <Guarded>
                        <StoreSettlementScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/delivery/topups"
                    element={
                      <Guarded>
                        <CustomerTopupsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/delivery/devices"
                    element={
                      <Guarded>
                        <CashierDevicesScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/delivery/stats"
                    element={
                      <Guarded>
                        <DeliveryStatsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/delivery/settings"
                    element={
                      <Guarded>
                        <DeliverySettingsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/seasonal"
                    element={
                      <Guarded>
                        <SeasonalScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/app-rating"
                    element={
                      <Guarded>
                        <AppRatingScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/social-links"
                    element={
                      <Guarded>
                        <SocialLinksScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/otp-channels"
                    element={
                      <Guarded>
                        <OtpChannelsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/otp-templates"
                    element={
                      <Guarded>
                        <OtpTemplatesScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/pricing/surcharges"
                    element={
                      <Guarded>
                        <SurchargesScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/pricing-zones"
                    element={
                      <Guarded>
                        <PricingZonesScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/city-boundaries"
                    element={
                      <Guarded>
                        <CityBoundariesScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/markets"
                    element={
                      <Guarded>
                        <MarketsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/stats"
                    element={
                      <Guarded>
                        <SiteStatsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/facebook"
                    element={
                      <Guarded>
                        <FacebookScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/releases"
                    element={
                      <Guarded>
                        <ReleasesScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/policies"
                    element={
                      <Guarded>
                        <PoliciesScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/site"
                    element={
                      <Guarded>
                        <SiteScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/settings"
                    element={
                      <Guarded>
                        <SettingsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/places"
                    element={
                      <Guarded>
                        <PlacesScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/document-requirements"
                    element={
                      <Guarded>
                        <DocumentRequirementsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/accounts/new"
                    element={
                      <Guarded>
                        <CreateAccountScreen />
                      </Guarded>
                    }
                  />
                  {/* **«مراجعة الكباتن» صارت لساناً** في صفحة «الكباتن» الواحدة (أمرُ ٢٠٢٦-١٢-٠٨، البند ٧) — والروابطُ القديمةُ تصل إليه */}
                  <Route path="/drivers/review" element={<Navigate to="/drivers?tab=review" replace />} />
                  {/* **قسمُ «التسويق»** (البند ١٢) — يبدأ بلسانه الأوّل */}
                  <Route path="/marketing" element={<Navigate to="/campaigns" replace />} />
                  {/* **«العروض»** — لوحةُ عروض الركّاب والكباتن (أمرُ المالك ٢٠٢٦-١٢-١٢ الثالث) */}
                  <Route
                    path="/marketing/offers"
                    element={
                      <Guarded>
                        <OfferBoardScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/marketing/banners"
                    element={
                      <Guarded>
                        <MarketingBannersScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/founders"
                    element={
                      <Guarded>
                        <FoundersScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/savings"
                    element={
                      <Guarded>
                        <SavingsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/marketing/results"
                    element={
                      <Guarded>
                        <MarketingResultsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/marketing/captain-campaigns"
                    element={
                      <Guarded>
                        <CaptainCampaignsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/drivers/:id/review"
                    element={
                      <Guarded>
                        <DriverReviewScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/captains-map"
                    element={
                      <Guarded>
                        <CaptainsMapScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/demand-stats"
                    element={
                      <Guarded>
                        <DemandStatsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/audience"
                    element={
                      <Guarded>
                        <AudienceScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/catalog"
                    element={
                      <Guarded>
                        <CatalogScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/map-names"
                    element={
                      <Guarded>
                        <MapNamesScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/map-review"
                    element={
                      <Guarded>
                        <MapReviewScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/fare-rounding"
                    element={
                      <Guarded>
                        <FareRoundingScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/facilities"
                    element={
                      <Guarded>
                        <FacilitiesScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/intercity"
                    element={
                      <Guarded>
                        <IntercityScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/providers"
                    element={
                      <Guarded>
                        <ProvidersScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/rides"
                    element={
                      <Guarded>
                        <RidesScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/riders"
                    element={
                      <Guarded>
                        <RidersScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/subscriptions"
                    element={
                      <Guarded>
                        <SubscriptionsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/subscriptions/gifts"
                    element={
                      <Guarded>
                        <AmbassadorsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/photo-reports"
                    element={
                      <Guarded>
                        <PhotoReportsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/new-features"
                    element={
                      <Guarded>
                        <NewFeaturesScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/eta-accuracy"
                    element={
                      <Guarded>
                        <EtaAccuracyScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/emergencies"
                    element={
                      <Guarded>
                        <EmergenciesScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/support"
                    element={
                      <Guarded>
                        <SupportTicketsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/feedback"
                    element={
                      <Guarded>
                        <FeedbackScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/chat-rooms"
                    element={
                      <Guarded>
                        <ChatRoomsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/chat-reports"
                    element={
                      <Guarded>
                        <ChatReportsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/offers"
                    element={
                      <Guarded>
                        <OffersScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/vehicle-skins"
                    element={
                      <Guarded>
                        <VehicleSkinsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/vehicle-skins/purchases"
                    element={
                      <Guarded>
                        <SkinPurchasesScreen />
                      </Guarded>
                    }
                  />
                  {/* **«الفئات والتسعيرة» صفحةٌ واحدة** (أمرُ المالك ١٩/١٢) — والرابطان القديمان يحوّلان إليها */}
                  <Route
                    path="/categories-pricing"
                    element={
                      <Guarded>
                        <CategoriesPricingScreen />
                      </Guarded>
                    }
                  />
                  <Route path="/pricing" element={<Navigate to="/categories-pricing" replace />} />
                  <Route path="/ride-categories" element={<Navigate to="/categories-pricing" replace />} />
                  <Route
                    path="/trip-preferences"
                    element={
                      <Guarded>
                        <TripPreferencesScreen />
                      </Guarded>
                    }
                  />
                  {/* **باقاتُ الركّاب والحسابات** (SPEC §١٦٧) — والمنعُ من الخادم (صلاحيّةُ «finance.summary») */}
                  <Route
                    path="/rider-packages"
                    element={
                      <Guarded>
                        <RiderPackagesScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/accounts"
                    element={
                      <Guarded>
                        <AccountsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/reports"
                    element={
                      <Guarded>
                        <ReportsScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/users"
                    element={
                      <Guarded>
                        <UsersScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/admin-app"
                    element={
                      <Guarded>
                        <AdminAppScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/staff-devices"
                    element={
                      <Guarded>
                        <StaffDevicesScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/otp-locks"
                    element={
                      <Guarded>
                        <OtpLocksScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/audit"
                    element={
                      <Guarded>
                        <AuditScreen />
                      </Guarded>
                    }
                  />
                  <Route
                    path="/errors"
                    element={
                      <Guarded>
                        <ErrorsScreen />
                      </Guarded>
                    }
                  />
                  {/* **«غيّر كلمة مروري»** (SPEC §٧٦-م/٢) — لكلِّ مشرفٍ داخلٍ لا لمن يملك «الأمان» وحدَه، **وهي بوّابةُ أوّل دخول** */}
                  <Route
                    path="/account/password"
                    element={
                      <AccountGuarded>
                        <ChangePasswordScreen />
                      </AccountGuarded>
                    }
                  />
                  <Route
                    path="/security"
                    element={
                      <SecurityGuarded>
                        <SecurityScreen />
                      </SecurityGuarded>
                    }
                  />
                  <Route
                    path="*"
                    element={<Navigate to="/overview" replace />}
                  />
                </Routes>
                </AlertFeedProvider>
                </ErrorBoundary>
              </Suspense>
              <WelcomeGate />
            </Router>
          </Boot>
        </SessionProvider>
      </ConfigProvider>
      </UpdateGate>
    </ThemeProvider>
  );
}
