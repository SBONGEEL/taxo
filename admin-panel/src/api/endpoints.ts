/** كلُّ نداءٍ للخلفية باسمه ومساره — لا سلسلةَ مسارٍ في شاشة.
 *
 * تُضاف المسارات هنا مع الشاشة التي تحتاجها لا قبلها: قائمةٌ من نداءاتٍ لا
 * يستدعيها أحد تُصدّق نفسها ثم تُكتشف خاطئةً حين تُستعمل أول مرة.
 */

import type {
  AdminAppInfo,
  LaunchGift,
  BoardOffer, CaptainInvitesRow, OfferLogRow, OffersBoard, WomenServiceState,
  StaffDevice, CommitmentRule, CommitmentReportRow, DutyDayAdmin, LaunchCampaignAdmin, LaunchAlignPlan, LaunchGrantRow, RiderPerks, PartnerCoupon, CaptainDiscounts,
  LiveHeatCell,
  LiveHeatLayer,
  LiveHeatPeriod,
} from "@/api/types";
export type { CommitmentRule, CommitmentReportRow, DutyDayAdmin, LaunchCampaignAdmin, LaunchAlignPlan, LaunchGrantRow, RiderPerks, PartnerCoupon, CaptainDiscounts };
import { API_PREFIX, API_URL, api, tokens, upload } from "@/api/client";
import type { UploadOptions } from "@/api/client";
import type {
  QuickReplySettings,
  MapNameFix,
  MissingArabicPage,
  LoyaltyRule,
  RiderPlan,
  PriceExperiment,
  DriverGoal, FacebookPost, FacebookPostRequest, FacebookReport, SiteStatsReport } from "@/api/types";
import type { CategoryBoard, CategoryChange, PendingGroup, RetireImpact, UndoImpact } from "@/api/types";
import type { AcceptAllResult, DocumentSettings, DocumentSettingsInput, DriverExceptional, ExpiringDocumentRow } from "@/api/types";
import type { EmergencyRow, SupportContacts } from "@/api/types";
import type { DriverQuality, QualitySetting } from "@/api/types";
import type { AdminTicketDetail, AdminTicketPage, TicketStats } from "@/api/types";
import type { CardPayLimits, CardPayLive, CardPayOverview, WhopLive, WhopMethod, WhopOverview } from "@/api/types";
import type { MapSuggestion, RoadReportRow } from "@/api/types";
import type { CliqPayment, CliqSettings, FinanceHome, FinancePageSummary, FinanceWaiting } from "@/api/types";
import type { AmbassadorRevoked, GiftRow, SubscriptionPreview } from "@/api/types";
import type { CrossLimit, FxRate } from "@/api/types";
import type {
  CaptainDeliveryRules, CaptainRulesPatch, CashierDevice, CashierDeviceCode, CashierTermsPatch, CustomerTopup, DebtPaid, DeliveryAttention,
  DeliveryDecideBody, DeliveryDispute, DeliveryOrderDetail, DeliveryOrderRow, DeliveryReport, DeliveryReportQuote, DeliverySettings, DeliveryShortage, DeliveryStats,
  DisputeChoice, SettlementTotals, StoreDocumentType, StoreFile, StoreList, StoreMenu, StoreSettlement, StoreSettlementDetail, StoreTermsPatch,
} from "@/api/delivery-types";
import type { CaptainInvitesBoard, FirstRidePage, FirstRidePreview, FirstRideValues } from "@/api/types";
import type {
  GiftCategory, GiftCategoryIn, GiftOrder, GiftPointsAlert, GiftPointsReport, GiftPointsSettings, GiftPointsSettingsHistory, GiftPointsSettingsIn, GiftProduct, GiftProductIn,
  GiftProductImage, CosmeticGift, CosmeticGiftAudience, CosmeticGiftIn, CosmeticGiftList, CosmeticGiftPreview,
} from "@/api/types";
import type {
  AlertCatalog,
  AlertCategory,
  AlertPage,
  AlertSample,
  AlertSettings,
  AlertSummary,
  AlertTestResult,
} from "@/api/types";
import type {
  Currency,
  ExchangeRates,
  FinanceOverview,
  FinanceOverviewQuery,
  Markets,
  PricingZones,
  CityBoundaries,
  SignupCountryRow,
  SignupDisplay,
  TestAccounts,
  BroadcastSettings,
} from "@/api/types";
import type {
  AdminPayMethod,
  AdminPayMethodInput,
  AdminPaymentRequest,
  AdminTransfer,
  TransferReviewer,
  TransferSettings,
  CardBatch,
  BatchCards,
  CardKindReport,
  InvoiceSettings,
  CardSeller,
  GiftChannel,
  GiftCreated,
  GiftDesign,
  GiftLink,
  PosSettings,
  CaptainDiscount,
  CaptainSellerReport,
  ResellerMe,
  ResellerSale,
  ResellerSaleRow,
  CardBatchCreated,
  CardDenomination,
  CardGuessAlert,
  CardShop,
  CardShopInput,
  CardShopReport,
  TaxoCardLimits,
  TaxoCardState,
  TaxoCardRow,
  PaymentProviderKind,
  PaymentRequestStatus,
} from "@/api/types";
import type {
  AdminCall,
  MapPlace,
  MapPlaceCategory,
  PanelPlaceSearch,
  AdminChatReport,
  AdminChatRoom,
  AdminChatThread,
  ChatReportStatus,
  DriverActivity,
  ErrorGroupRow,
  ErrorGroupDetail,
  ErrorEventRow,
  ErrorSummary,
  ErrorTrend,
  ErrorStatus,
  ErrorSort,
  ErrorReportBody,
  AdminSkin,
  BundledSkinAsset,
  SkinArtworkPreview,
  SkinPurchases,
  WalletOwnerType,
  SkinStats,
  MapSetting,
  PhotoReport,
  AdminFeedback,
  GuestMode,
  AdminFeedbackPage,
  Capacity,
  AdminAccount,
  AdminDriverRow,
  AdminPermissions,
  AdminReferralRow,
  AdminRideDetail,
  AdminRideRow,
  AdvanceRow,
  AdvanceSetting,
  AppConfig,
  AppRelease,
  AppVersion,
  ClientApp,
  ReleasePlatform,
  OrgProfile,
  PolicyApp,
  PolicyDocType,
  PolicyVersion,
  AuditAction,
  AuditLog,
  AuthResponse,
  BackupRow,
  BackupSettings,
  BackupState,
  Badge,
  CancellationPlan,
  Campaign,
  CampaignActivity,
  CampaignStats,
  CampaignAudience,
  CancellationChargeRow,
  CancellationChargeStatus,
  CancellationSetting,
  ServiceSetting,
  CommissionAppliesTo,
  CommissionSetting,
  CountryCode,
  CountryFeatureFlags,
  CountryRow,
  DeactivationRequestRow,
  PendingDeletionRow,
  Delivery,
  DisputeResolution,
  DriverDocument,
  DriverDocuments,
  DriverLiveRide,
  DriverStatus,
  FeatureKey,
  Gender,
  LevelOverview,
  LevelSetting,
  LiveMap,
  AdminHeatCell,
  EtaAccuracy,
  LoginResponse,
  Mission,
  NotificationSetting,
  OfferGrant,
  OtpExhausted,
  OtpLock,
  OtpLocks,
  OtpSetting,
  OtpTemplate,
  OtpTemplates,
  Overview,
  Payment,
  PaymentMethod,
  PaymentSetting,
  PaymentStatus,
  UnconfirmedActionResult,
  UnconfirmedQueueRow,
  PricingRule,
  PricingExample,
  DisplayDecimals,
  FareRounding,
  FareRoundingInput,
  FareRoundingPreview,
  PromoCode,
  PromoKind,
  ProviderCatalog,
  ProviderCredential,
  ProviderKey,
  ProviderTestResult,
  ReferralSetting,
  ReferralSummary,
  Reports,
  RideSharingSetting,
  RideStatus,
  PaymentOrderKey,
  RoundingMode,
  SearchHits,
  SecurityPolicy,
  StatsPeriod,
  Subscription,
  SubscriptionDurationType,
  SubscriptionOffer,
  SubscriptionPlan,
  SubscriptionStatus,
  TopupRequest,
  TopupStatus,
  TotpConfirmation,
  TotpEnrollment,
  TotpStatus,
  User,
  UserRole,
  Vehicle,
  VehicleBodyType,
  VehicleCategory,
  VehicleFuel,
  RideCategory,
  CategoryAccess,
  CategoryReviewRow,
  DocumentType,
  CategorySuggestion,
  Wallet,
  WalletSetting,
  WalletTransaction,
  OtpChannelRow,
  OtpChannels,
  WhatsAppSession,
  Withdrawal,
  WithdrawalStatus,
  CliqClaim,
  DebtClaimRow,
  DispatchSetting,
  NegotiationSetting,
  DriverDebtRow,
  PromoBannerRow,
  ServiceTileRow,
  Facility,
  IntercityPermit,
  IntercityRoute,
  LngLat,
  VerificationCampaignRow,
  SiteSettings,
  SiteUpdate,
  FinanceQuery,
  FinanceGateways,
  FinanceSummary,
  FinanceTransactionsPage,
  FinanceUsersPage,
  FinanceView,
  GatewayLedger,
  GatewayLedgerBalance,
  GatewayReconciliation,
  PaymentHealth,
} from "@/api/types";

// ------------------------------------------------------ الكوبونات (12-ز)

// ------------------------------------------- عروضُ الاشتراكات (البند ٥٤)

export const listSubscriptionOffers = (country: CountryCode) =>
  api.get<SubscriptionOffer[]>("/admin/subscription-offers", {
    query: { country_code: country },
  });

export const createSubscriptionOffer = (
  country: CountryCode,
  payload: {
    name: string;
    discount_value: string;
    max_discount?: string | null;
    audience: SubscriptionOffer["audience"];
    lapsed_days?: number | null;
    max_uses_per_driver: number;
    commission_percent?: string | null;
    total_budget?: string | null;
    ends_at?: string | null;
    /** الخطّةُ التي يغطّيها — **وهي مدّةُ العرض**. و`null` تعني كلَّ الخطط. */
    plan_id?: string | null;
  },
) =>
  api.post<SubscriptionOffer>("/admin/subscription-offers", payload, {
    query: { country_code: country },
  });

/** تعديلٌ جزئي — **والإطفاءُ منه** (`is_active: false`) لا حذف. */
export const updateSubscriptionOffer = (
  offerId: string,
  payload: Partial<{
    name: string;
    discount_value: string;
    max_discount: string | null;
    max_uses_per_driver: number;
    commission_percent?: string | null;
    total_budget: string | null;
    ends_at: string | null;
    /** **مدّةُ العرض تُبدَّل** — كانت في الإنشاء وحدَها فلا تتغيّر أبداً. */
    plan_id: string | null;
    is_active: boolean;
  }>,
) =>
  api.patch<SubscriptionOffer>(
    `/admin/subscription-offers/${offerId}`,
    payload,
  );

export const listOfferGrants = (offerId: string) =>
  api.get<OfferGrant[]>(`/admin/subscription-offers/${offerId}/grants`);

/** حذفُ عرضٍ **لم يُستعمل** (§39٫٤) — و`RESTRICT` في القاعدة يمنعه أصلاً،
 *  لكنّ الخادمَ يجيب بالعربية ويقول كم اشتراكاً استعمله. */
export const deleteOffer = (offerId: string) =>
  api.del<void>(`/admin/subscription-offers/${offerId}`);

export const grantSubscriptionOffer = (
  offerId: string,
  payload: { driver_id: string; note?: string | null },
) =>
  api.post<OfferGrant>(
    `/admin/subscription-offers/${offerId}/grants`,
    payload,
  );

export const listPromoCodes = (country?: CountryCode) =>
  api.get<PromoCode[]>("/admin/promo-codes", { query: { country_code: country } });

export const createPromoCode = (payload: {
  code: string;
  country_code: CountryCode;
  discount_type: "percent" | "fixed";
  discount_value: string;
  max_discount?: string | null;
  budget_total: string;
  per_user_limit?: number;
  total_usage_limit?: number | null;
  valid_from?: string | null;
  valid_until?: string | null;
  is_public?: boolean;
  kind?: PromoKind;
  bearer_after_free?: "company" | "captain";
  points_per_ride?: number | null;
}) => api.post<PromoCode>("/admin/promo-codes", payload);

/** **ولا `code` فيه**: رحلاتٌ تشير إليه بمعرّفه، وتغييرُ نصِّه يجعل ملصقاً في
 *  الشارع يشير إلى عرضٍ آخر. والرمزُ الخاطئ يُطفأ ويُنشأ غيرُه. */
export const updatePromoCode = (
  id: string,
  payload: { is_active?: boolean; budget_total?: string; bearer_after_free?: "company" | "captain"; points_per_ride?: number },
) => api.patch<PromoCode>(`/admin/promo-codes/${id}`, payload);

export const deletePromoCode = (id: string) =>
  api.del<void>(`/admin/promo-codes/${id}`);

// ------------------------------------------------------------ الإعدادات

export const getConfig = () =>
  api.get<AppConfig>("/config", { anonymous: true });

// ------------------------------------------------------------ المصادقة

/** الدخول برقم الهاتف وكلمة المرور — **لا بريد**.
 *
 * النموذج يكتب «استخدم بريد العمل الخاص بك»، والهوية في هذا النظام رقمُ
 * هاتفٍ بصيغة E.164 لكل الأدوار (`DESIGN-DECISIONS.md` بند 3).
 */
/** **التطبيقُ يُعلن نفسَه في كل بابٍ يُصدر جلسة** (`core/app_scope.py`).
 *
 * قرارُ المالك 2026-08-15: كلُّ تطبيقٍ لدوره وحدَه، و`admin`/`support` لا
 * يدخلان تطبيقَي الراكب والكبتن. والرفضُ في الخلفية — وهذا الحقلُ هو ما
 * يجعلها تعرف من يسأل. **ودعوى تضييقٍ لا توسيع**: من ادّعى تطبيقاً ليس دورَه
 * مَنَع نفسَه ولم ينل شيئاً.
 */
export const CLIENT_APP = "panel";

/** دخولُ اللوحة — **باسمِ مستخدمٍ أو برقم**، وأحدُهما لا كلاهما.
 *
 * **والخلفيةُ تقبل الاثنين منذ `e2cbd7b`** (`bool(phone) == bool(username)` —
 * أحدُهما مطلوب)، **واللوحةُ كانت ترسل الرقمَ وحدَه**. وثمنُ ذلك مقيسٌ لا
 * مفترض: `scripts/bootstrap_admins.py` يُنشئ حسابَي الإنتاج بـ`phone=None`،
 * فالحسابان اللذان يُدار بهما النظامُ **لم يكن لهما حقلٌ يُكتبان فيه**.
 * بابٌ في الخلفية بلا زرٍّ في الشاشة — وهو شكلُ هذا المشروع المتكرّر، مقلوباً.
 */
export const login = (
  identity: { username: string } | { phone: string },
  password: string,
  country?: CountryCode,
) =>
  api.post<LoginResponse>(
    "/auth/login",
    { ...identity, password, country_code: country, app: CLIENT_APP },
    { anonymous: true },
  );

/** الخطوةُ الثانية — وهنا وحدها تُصدر التوكنات (SPEC §14.1، المرحلة 12-د).
 *
 * `code` رمزُ اللحظة و`recovery_code` رمزُ الاسترداد، وأحدُهما لا كلاهما: من
 * فقد هاتفه لا يملك الأول، والرموزُ وُجدت لهذه اللحظة بعينها.
 */
export const loginWithTotp = (
  challenge_token: string,
  proof: { code?: string; recovery_code?: string },
) =>
  api.post<AuthResponse>(
    "/auth/login/totp",
    { challenge_token, ...proof, app: CLIENT_APP },
    { anonymous: true },
  );

export const getMe = () => api.get<User>("/auth/me");

// ------------------------------------------------------------ الأجهزة
//
// **بابان قائمان منذ المرحلة 9-ب** — لا جديدَ في الخلفية: `PUT /me/devices`
// و`DELETE /me/devices/{id}` يخدمان أيَّ صاحبِ جلسة، والمشرفُ صاحبُ جلسة.
// **وغلافُ المشرف هو ما كان ناقصاً** — والباب بلا زرٍّ منذ ذلك اليوم.

export const registerDevice = (payload: {
  device_id: string;
  token: string;
  platform: string;
  /** **قنواتُ الإدارة وخدمتُها على الهاتف** (§٨١) — من الملحق الأصليّ لا افتراضاً */
  push_channels?: number;
}) => api.put<void>("/me/devices", payload);

export const unregisterDevice = (deviceId: string) =>
  api.del<void>(`/me/devices/${encodeURIComponent(deviceId)}`);

// ------------------------------------------- التحقق الثنائي (المرحلة 12-د)

export const getMyTotp = () => api.get<TotpStatus>("/auth/me/totp");

export const enrollTotp = () => api.post<TotpEnrollment>("/auth/me/totp/enroll");

export const confirmTotp = (code: string) =>
  api.post<TotpConfirmation>("/auth/me/totp/confirm", { code });

export const verifyRecoveryCode = (recovery_code: string) =>
  api.post<TotpStatus>("/auth/me/totp/recovery/verify", { recovery_code });

export const disableTotp = (proof: { password: string; code?: string; recovery_code?: string }) =>
  api.del<void>("/auth/me/totp", { body: proof });

/** **هديةُ حملة الإطلاق من حساب الكبتن** (تطبيقُ المشرف ٠٧/١٢، الأمرُ الثاني/٢) */
export const readLaunchGift = (driverId: string) => api.get<LaunchGift>(`/admin/drivers/${driverId}/launch-gift`);
export const grantLaunchGift = (driverId: string, body: { reason: string | null }) =>
  api.post<LaunchGift>(`/admin/drivers/${driverId}/launch-gift`, body);
export const undoLaunchGift = (driverId: string, body: { reason: string | null }) =>
  api.post<LaunchGift>(`/admin/drivers/${driverId}/launch-gift/undo`, body);

/** **تطبيقُ المشرف — التنزيلُ المحميّ** (تطبيقُ المشرف ٠٧/١٢، البند ٤): معلوماتُ الحزمة، والحزمةُ نفسُها بالجلسة إلى `blob:` */
export const getAdminApp = () => api.get<AdminAppInfo>("/admin/admin-app");
/** **بايتاتُ الحزمة** لتنبيه التحديث داخل التطبيق (البند ١، ٠٨/١٢) — البابُ نفسُه، فالتنزيلُ مدقَّقٌ باسم الموظّف كما هو */
export async function adminAppApkBytes(): Promise<ArrayBuffer> {
  const answer = await fetch(`${API_URL}/admin/admin-app/apk`, {
    headers: { Authorization: `Bearer ${tokens.access() ?? ""}` },
  });
  if (!answer.ok) throw new Error("تعذّر تنزيل الحزمة");
  return answer.arrayBuffer();
}

export async function adminAppApkBlob(): Promise<string> {
  const answer = await fetch(`${API_URL}/admin/admin-app/apk`, {
    headers: { Authorization: `Bearer ${tokens.access() ?? ""}` },
  });
  if (!answer.ok) throw new Error("تعذّر تنزيل الحزمة");
  return URL.createObjectURL(await answer.blob());
}

/** **أجهزةُ الموظّفين** (تطبيقُ المشرف ٠٧/١٢، البند ٥) — الجلساتُ الحيّةُ للطاقم، وإلغاءُ واحدةٍ يُخرج جهازَها في لحظته */
export const listStaffDevices = () => api.get<StaffDevice[]>("/admin/staff-devices");
export const revokeStaffDevice = (id: string) => api.post<void>(`/admin/staff-devices/${id}/revoke`);

export const getSecurityPolicy = () => api.get<SecurityPolicy>("/admin/security");

// **ولا مهلةَ خمولٍ في الجسم** (SPEC §60): خرجت من الخلفية والشاشة معاً
export const updateSecurityPolicy = (body: { admin_totp_required?: boolean }) =>
  api.put<SecurityPolicy>("/admin/security", body);

export const logout = (refreshToken: string) =>
  api.post<void>("/auth/logout", { refresh_token: refreshToken });

/** **إنهاءُ كلِّ الجلسات** (SPEC §60-ب/١) — كلُّ أجهزة الحساب، وهذا منها. */
export const revokeAllSessions = () => api.post<void>("/auth/sessions/revoke-all");

// ------------------------------------------------------------ الحملات

export const listCampaigns = (status?: string, q?: string) =>
  api.get<Campaign[]>("/admin/campaigns", { query: { status, q } });

export const createCampaign = (payload: {
  title: string;
  body: string;
  audience: CampaignAudience;
  country_code?: CountryCode | null;
  scheduled_at?: string | null;
  zone_id?: string | null;
  activity?: CampaignActivity | null;
  /** **من «إرسال إشعار» في الرئيسيّة** (§١٤٣) */
  audience_filter?: import("@/api/types").QuickFilter | null;
  link?: string | null;
  /** **صورةُ الإشعار** (ب/٦) — من `uploadNotificationImage` */
  image_id?: string | null;
}) => api.post<Campaign>("/admin/campaigns", payload);

/** **صورةُ الإشعار** (أمرُ المالك ١٠/١٢ الثالث/ب/٦) — تُضغط في الخادم (JPEG ≤ ٣٠٠ ك.ب، ≤ ١٢٠٠ بكسل) وتعود برابطها العامّ */
export const uploadNotificationImage = (file: File, options?: UploadOptions) =>
  upload<import("@/api/types").NotificationImage>("/admin/campaigns/images", file, options);

// ── **قوالبُ الإشعارات** (أمرُ المالك ١٠/١٢ الثالث/ب/٥) — وكلُّ تغييرٍ مُدقَّقٌ في الخادم
type TemplateTopic = import("@/api/types").NotificationTemplateTopic;
type TemplateRow = import("@/api/types").NotificationTemplate;
export const listNotificationTemplates = (country: CountryCode) =>
  api.get<TemplateTopic[]>("/admin/notification-templates", { query: { country } });
export const addTemplateTopic = (country: CountryCode, nameAr: string) =>
  api.post<TemplateTopic>("/admin/notification-templates/topics", { country_code: country, name_ar: nameAr });
export const editTemplateTopic = (id: string, patch: { name_ar?: string; hidden?: boolean }) =>
  api.patch<TemplateTopic>(`/admin/notification-templates/topics/${id}`, patch);
export const removeTemplateTopic = (id: string) => api.del<void>(`/admin/notification-templates/topics/${id}`);
export const orderTemplateTopics = (country: CountryCode, ids: string[]) =>
  api.put<void>("/admin/notification-templates/topics/order", { country_code: country, ids });
export const addNotificationTemplate = (payload: {
  topic_id: string;
  role: import("@/api/types").TemplateRole;
  title: string;
  body: string;
  link?: string | null;
}) => api.post<TemplateRow>("/admin/notification-templates", payload);
export const editNotificationTemplate = (
  id: string,
  patch: Partial<Pick<TemplateRow, "topic_id" | "role" | "title" | "body" | "link" | "hidden">>,
) => api.patch<TemplateRow>(`/admin/notification-templates/${id}`, patch);
export const removeNotificationTemplate = (id: string) => api.del<void>(`/admin/notification-templates/${id}`);
export const orderNotificationTemplates = (topicId: string, ids: string[]) =>
  api.put<void>("/admin/notification-templates/order", { topic_id: topicId, ids });

/** **كم ستصل؟** (§١٤٣) — عددٌ لا أسماء، بشروط الإرسال نفسِها */
export const audienceCount = (payload: {
  audience: CampaignAudience;
  country_code: CountryCode | null;
  audience_filter: import("@/api/types").QuickFilter | null;
}) => api.post<{ count: number }>("/admin/campaigns/audience-count", payload);

export const updateCampaign = (
  id: string,
  payload: Partial<{
    title: string;
    body: string;
    audience: CampaignAudience;
    country_code: CountryCode | null;
    scheduled_at: string | null;
    zone_id: string | null;
    activity: CampaignActivity | null;
  }>,
) => api.patch<Campaign>(`/admin/campaigns/${id}`, payload);

/** **إحصاءُ الحملة** (البند ١٩). */
export const getCampaignStats = (id: string) => api.get<CampaignStats>(`/admin/campaigns/${id}/stats`);

export const cancelCampaign = (id: string) =>
  api.post<Campaign>(`/admin/campaigns/${id}/cancel`);

/** سجلُّ من وصله ومن تُخطّي — **وهو ما يجعل احترام الإطفاء مُثبَتاً**. */
export const listDeliveries = (id: string, limit = 50, offset = 0) =>
  api.get<Delivery[]>(`/admin/campaigns/${id}/deliveries`, {
    query: { limit, offset },
  });

// ------------------------------------------------------ ساعات الهدوء

export const getQuietHours = (country: CountryCode) =>
  api.get<NotificationSetting>(`/admin/campaigns/settings/${country}`);

export const setQuietHours = (
  country: CountryCode,
  payload: {
    quiet_hours_start: string;
    quiet_hours_end: string;
    timezone: string;
    approach_notice_meters?: number;
    weekly_marketing_cap?: number;
  },
) =>
  api.put<NotificationSetting>(`/admin/campaigns/settings/${country}`, payload);

// -------------------------------------------------- البحثُ العامُّ في الرأس

/** بحثٌ واحدٌ يجمع أربعةَ أصناف — **ويقفز، ولا يفتح صفحةَ نتائج** (§39٫١٢٫٤).
 *
 * **والحدُّ خمسةٌ لكلِّ صنفٍ في الخلفية لا هنا**: قصُّ القائمة في المتصفح
 * يعني أنها حُمِّلت كلُّها أوّلاً.
 */
export const globalSearch = (q: string) =>
  api.get<SearchHits>("/admin/search", { query: { q } });

// ------------------------------------------------------------ الكباتن

export const listDrivers = (
  params: import("@/api/types").DriverListFilter & {
    /** **كابتنٌ واحد** — لصفحة «مراجعة الكابتن» (البند ٧) */
    driver_id?: string;
    limit?: number;
    offset?: number;
  } = {},
) => api.get<AdminDriverRow[]>("/admin/drivers", { query: params });

/** **أعدادُ ألسنة «الكباتن»** (أمرُ ٢٠٢٦-١٢-٠٨، البند ٤) */
export const driverTabCounts = (params: import("@/api/types").DriverListFilter) =>
  api.get<import("@/api/types").DriverTabCounts>("/admin/drivers/counts", { query: params });

/** **«تذكير بالوثائق الناقصة»** (البند ٨) — للمحدَّدين أو `all_matching` لكلِّ نتائج الترشيح */
export const remindMissingDocuments = (payload: {
  driver_ids?: string[];
  all_matching?: boolean;
  filter?: import("@/api/types").DriverListFilter;
}) => api.post<{ sent: number; skipped: number }>("/admin/drivers/document-reminders", payload);

export const getReminderSettings = (country: CountryCode) =>
  api.get<import("@/api/types").ReminderSettings>(`/admin/document-reminders/${country}`);
export const saveReminderSettings = (
  country: CountryCode,
  body: Omit<import("@/api/types").ReminderSettings, "country_code" | "last_run_on">,
) => api.put<import("@/api/types").ReminderSettings>(`/admin/document-reminders/${country}`, body);
/** **روابطُ التتبّع ونتائجُ كلِّ مصدر** (§١٤١) — بصلاحيّة «التسويق» */
export const getAttribution = (country?: CountryCode | null) =>
  api.get<import("@/api/types").Attribution>("/admin/marketing/attribution", { query: { country_code: country ?? undefined } });

export const createTrackingLink = (payload: {
  label?: string;
  app?: "rider" | "captain";
  country_code?: CountryCode | null;
  campaign_id?: string;
  promo_code_id?: string;
}) => api.post<import("@/api/types").TrackingLink>("/admin/marketing/links", payload);

export const getReminderSummary = (country: CountryCode) =>
  api.get<import("@/api/types").ReminderSummary>(`/admin/document-reminders/${country}/summary`);

/** مركباتُ الكبتن — **قسمُ المركبة في الملفِّ الشخصيّ** (§37).
 *
 * **ولم يكن للوحة بابٌ يقرأ مركبةَ كبتنٍ قبل اليوم**: `AdminDriverRow` لا
 * يحملها، **فكان المشرفُ يبتّ في «رخصة المركبة» ولا يرى لوحتَها ولا سنتَها**.
 */
export const listDriverVehicles = (driverId: string) =>
  api.get<Vehicle[]>(`/admin/drivers/${driverId}/vehicles`);

export const getDriverDocuments = (driverId: string) =>
  api.get<DriverDocuments>(`/admin/drivers/${driverId}/documents`);

/** قبولٌ أو رفضٌ **بسبب** — والسببُ يصل صاحبَه في الإشعار (القسم 13/2). */
export const reviewDocument = (
  driverId: string,
  documentId: string,
  approved: boolean,
  note?: string,
  /** تصحيحُ تاريخ الانتهاء — **يُرسَل حين يُعطى وحدَه** (البند ب): غيابُ الحقل
   *  يعني «لا تُغيّره»، وإرسالُه فارغاً يعني «امْحُه». */
  expiresOn?: string,
) =>
  api.post<DriverDocument>(
    `/admin/drivers/${driverId}/documents/${documentId}/review`,
    {
      approved,
      note: note ?? null,
      ...(expiresOn === undefined ? {} : { expires_on: expiresOn || null }),
    },
  );

export const approveDriver = (driverId: string) =>
  api.post<{ id: string; status: DriverStatus }>(
    `/admin/drivers/${driverId}/approve`,
  );

/** **والسببُ يُرسل** (أمرُ ١٢/١٢، البند ٥د) — كان الحقلُ يُملأ ولا يصل */
export const rejectDriver = (driverId: string, reason: string) =>
  api.post<{ id: string; status: DriverStatus }>(
    `/admin/drivers/${driverId}/reject`,
    { reason },
  );

export const suspendDriver = (driverId: string, reason: string) =>
  api.post<{ id: string; status: DriverStatus }>(
    `/admin/drivers/${driverId}/suspend`,
    { reason },
  );

// ------------------------------------------------- الاعتمادُ الاستثنائيّ (البند ١) — بصلاحيّة `drivers.exceptional`
export const getDriverExceptional = (driverId: string) =>
  api.get<DriverExceptional>(`/admin/drivers/${driverId}/exceptional`);

/** **أيُّ حسابٍ بأيِّ حال** — مؤقّتاً حتى `until` (تاريخ `YYYY-MM-DD`) أو دائماً (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٥) */
export const approveDriverExceptional = (
  driverId: string,
  reason: string,
  mode: { until?: string | null; permanent?: boolean } = {},
) =>
  api.post<DriverExceptional>(`/admin/drivers/${driverId}/approve-exceptional`, {
    reason,
    until: mode.until || null,
    permanent: Boolean(mode.permanent),
  });

/** **«اعتماد كامل»** (أمرُ المالك الحادي عشر) — يزيل «معتمد دون وثائق» ومهلتَه وتذكيراته؛ يشترط قبولَ المطلوب كلِّه */
export const completeDriverApproval = (driverId: string) =>
  api.post<DriverExceptional>(`/admin/drivers/${driverId}/complete-approval`, {});

/** **«قبول جميع الوثائق»** — يقبل ما عُرض في التأكيد وحدَه، **ولا يعتمد الحساب** */
export const acceptAllDriverDocuments = (driverId: string, documentIds: string[], expires: Record<string, string>) =>
  api.post<AcceptAllResult>(`/admin/drivers/${driverId}/documents/accept-all`, { document_ids: documentIds, expires });

export const freezeDriver = (driverId: string, reason: string) =>
  api.post<DriverExceptional>(`/admin/drivers/${driverId}/freeze`, { reason });

export const unfreezeDriver = (driverId: string, reason: string) =>
  api.post<DriverExceptional>(`/admin/drivers/${driverId}/unfreeze`, { reason });

export const setDocumentFollowup = (driverId: string, body: { reminders?: boolean; extend_days?: number }) =>
  api.put<DriverExceptional>(`/admin/drivers/${driverId}/document-followup`, body);

export const requestDriverDocuments = (body: { driver_ids?: string[]; all_flagged?: boolean; country_code?: CountryCode }) =>
  api.post<{ sent: number }>("/admin/drivers/request-documents", body);

export const listExpiringDocuments = (country: CountryCode, days = 30) =>
  api.get<ExpiringDocumentRow[]>("/admin/documents/expiring", { query: { country_code: country, days } });

export const getDocumentSettings = (country: CountryCode) =>
  api.get<DocumentSettings>(`/admin/document-settings/${country}`);

export const saveDocumentSettings = (country: CountryCode, body: DocumentSettingsInput) =>
  api.put<DocumentSettings>(`/admin/document-settings/${country}`, body);

export const activateDriver = (driverId: string) =>
  api.post<{ id: string; status: DriverStatus }>(
    `/admin/drivers/${driverId}/activate`,
    {},
  );

/** يثبّت المشرفُ جنسَ الكبتن من هويته المرفوعة — `admin` حصراً، بقيدِ تدقيق.
 *
 * **والردُّ `DriverOut` لا يحمل الجنس** لأنه عمودٌ على `users` لا على
 * `drivers`؛ فالشاشة تعيد قراءة القائمة بعد الحفظ ولا تخمّن الحالة الجديدة
 * من ردٍّ لا تحملها. ولا يعيد هذا المسارُ دورةَ اعتماد: الهوية مراجَعةٌ
 * أصلاً، وإرجاعُ معتمدٍ إلى الطابور لأجل حقلٍ واحد يجعل تفريغ المتراكم
 * مستحيلاً — وهو المتراكم الذي يبقى `women_service_enabled` مطفأً حتى يُفرَّغ.
 */
// **فحصُ المركبة** (§61-ط/٥) — ثلاثةُ أبوابٍ مدقَّقة، **ولا يقرؤها الاعتماد**
export const scheduleDriverInspection = (driverId: string, at: string, place: string) =>
  api.put<{ id: string }>(`/admin/drivers/${driverId}/inspection`, { at, place });
export const passDriverInspection = (driverId: string) =>
  api.post<{ id: string }>(`/admin/drivers/${driverId}/inspection/pass`);
export const clearDriverInspection = (driverId: string) =>
  api.del<{ id: string }>(`/admin/drivers/${driverId}/inspection`);

/** **و`reason` حين يعود الجنسُ من «أنثى»** — الخادمُ يشترطه (قرارُ ٢٠٢٦-٠٨-١٣، إلغاءُ الوضع النسائيّ)، **وكانت اللوحةُ لا ترسله
 *  فيُردّ الطلبُ ولا يعود «ذكر»** (أمرُ ٢٠٢٦-١٢-٠٧، البند ١٢). */
export const setDriverGender = (driverId: string, gender: Gender, reason?: string) =>
  api.put<{ id: string; status: DriverStatus }>(
    `/admin/drivers/${driverId}/gender`,
    reason ? { gender, reason } : { gender },
  );

// ------------------------------------------------------------ المالية

export const listTopups = (status?: TopupStatus, q?: string) =>
  api.get<TopupRequest[]>("/admin/topups", { query: { status, q } });

/** **المبلغُ مبلغُ المشرف** — ما وصل الحسابَ فعلاً، لا ما ادّعاه المستخدم.
 *  و`undefined` تعني «بمبلغه كما هو» لمن طابق ما وصل. */
export const confirmTopup = (id: string, amount?: string) =>
  api.post<TopupRequest>(`/admin/topups/${id}/confirm`, {
    amount: amount ?? null,
  });

export const rejectTopup = (id: string, note?: string) =>
  api.post<TopupRequest>(`/admin/topups/${id}/reject`, { note: note ?? null });

export const listWithdrawals = (status?: WithdrawalStatus, q?: string) =>
  api.get<Withdrawal[]>("/admin/withdrawals", { query: { status, q } });

export const approveWithdrawal = (id: string) =>
  api.post<Withdrawal>(`/admin/withdrawals/${id}/approve`, {});

export const rejectWithdrawal = (id: string, note?: string) =>
  api.post<Withdrawal>(`/admin/withdrawals/${id}/reject`, {
    note: note ?? null,
  });

/** «حوّلتُ يدوياً» — يكتب المرجع ويقيّد السحب في الدفتر (`paid`). */
export const markWithdrawalPaid = (id: string, reference: string) =>
  api.post<Withdrawal>(`/admin/withdrawals/${id}/paid`, { reference });

// ------------------------------------------------------------ النزاعات

export const listPayments = (
  status?: PaymentStatus,
  country?: CountryCode,
  q?: string,
) =>
  api.get<Payment[]>("/admin/payments", {
    query: { status, country_code: country, q },
  });

/** فصلُ النزاع: `paid` وصل المال فتصير `confirmed`، و`unpaid` فتصير `failed`. */
export const resolveDispute = (
  paymentId: string,
  resolution: DisputeResolution,
  note?: string,
) =>
  api.post<Payment>(`/admin/payments/${paymentId}/resolve`, {
    resolution,
    note: note ?? null,
  });

// ------------------------- المدفوعاتُ غيرُ المؤكَّدة (`design/PAYMENTS-UNCONFIRMED.md` §٥، SPEC §٦٤-ز)

/** **«المدفوعات غير المؤكدة»** — الأقدمُ أوّلاً، لأسواقٍ اشتعل فيها المفتاح (والاعتراضاتُ المفتوحةُ أيّاً كان). */
export const listUnconfirmedPayments = (country?: CountryCode, limit = 50, offset = 0) =>
  api.get<UnconfirmedQueueRow[]>("/admin/payments/unconfirmed", {
    query: { country_code: country, limit, offset },
  });

/** **«أرسل تذكيراً الآن»** للطرف المنتظَر — بسببٍ ٨ أحرفٍ يدخل التدقيق، **ولا يمسّ مواعيدَ الجدول**. */
export const remindUnconfirmed = (paymentId: string, reason: string) =>
  api.post<{ sent_to: ("captain" | "rider")[] }>(`/admin/payments/unconfirmed/${paymentId}/remind`, { reason });

/** **«احسم: مدفوع» / «احسم: غيرُ مدفوع»** — الواقعةُ لا الحالة، بسببٍ ٨ أحرف. و«غيرُ مدفوع» على إتمامٍ آليٍّ معترَضٍ عليه
 *  **يُردّ ٥٠١ `objection_counter_entry_pending`**: قيدُه المقابلُ لم يُبنَ — ويُقال نصُّه كما وصل. */
export const resolveUnconfirmed = (paymentId: string, outcome: DisputeResolution, reason: string) =>
  api.post<UnconfirmedActionResult>(`/admin/payments/unconfirmed/${paymentId}/resolve`, { outcome, reason });

/** **«حوّل إلى نزاع»** — `disputed` ويُسأل الطرفان بنصّهما، بسببٍ ٨ أحرف. لا قيد. */
export const disputeUnconfirmedPayment = (paymentId: string, reason: string) =>
  api.post<UnconfirmedActionResult>(`/admin/payments/unconfirmed/${paymentId}/dispute`, { reason });

// ------------------------------------------------------------ الإعدادات

export const listFeatureFlags = () =>
  api.get<CountryFeatureFlags[]>("/admin/settings/feature-flags");

/** `reason` إلزاميٌّ لإطفاء مفتاحٍ حارس — والخلفية ترفض بدونه. */
export const setFeatureFlag = (payload: {
  country_code: CountryCode;
  feature_key: FeatureKey;
  enabled: boolean;
  reason?: string;
}) => api.put<CountryFeatureFlags>("/admin/settings/feature-flags", payload);

export const listCommission = () =>
  api.get<CommissionSetting[]>("/admin/settings/commission");

export const updateCommission = (
  country: CountryCode,
  payload: Partial<{
    commission_enabled: boolean;
    commission_percent: string;
    applies_to: CommissionAppliesTo;
  }>,
) =>
  api.patch<CommissionSetting>(
    `/admin/settings/commission/${country}`,
    payload,
  );

export const listWalletSettings = () =>
  api.get<WalletSetting[]>("/admin/settings/wallet");

export const updateWalletSettings = (
  country: CountryCode,
  payload: Partial<{
    transfer_daily_limit: string;
    transfer_monthly_limit: string;
    min_withdrawal_amount: string;
    withdrawal_reserve_amount: string;
    earnings_hold_days: number;
    topup_choices: string[];
  }>,
) => api.patch<WalletSetting>(`/admin/settings/wallet/${country}`, payload);

export const listPaymentSettings = () =>
  api.get<PaymentSetting[]>("/admin/settings/payments");

/** سياساتُ الدفع — والحقولُ اختياريةٌ كلُّها فيُرسل ما تغيّر وحده (12-و). */
export const updatePaymentSettings = (
  country: CountryCode,
  payload: {
    cliq_confirmation_hours?: number;
    /** **الحساب المستقبِل** — وسلسلةٌ فارغةٌ تعني «انزعه» فتُخفى القناة. */
    cliq_alias?: string;
    /** **المدّة الموعودة** — تُحقن في جملة «خلال {min} إلى {max} دقائق». */
    cliq_review_min_minutes?: number;
    cliq_review_max_minutes?: number;
    driver_debt_ceiling?: string | null;
    tip_preset_small?: string;
    tip_preset_medium?: string;
    tip_max?: string;
    /** **عتباتُ المدفوعات غير المؤكَّدة** (§٩، SPEC §٦٤-ز) — والمواعيدُ أربعةٌ متصاعدةٌ أو تُردّ ٤٢٢ برسالتها. */
    payment_reminder_minutes?: number[];
    cash_auto_confirm_hours?: number;
    cash_auto_confirm_max_amount?: string;
    cliq_reference_minutes?: number;
    driver_unconfirmed_block_count?: number;
    driver_unconfirmed_block_hours?: number;
    rider_unconfirmed_block_minutes?: number;
    rider_unpaid_rulings_cash_off?: number;
    rider_unpaid_rulings_window_days?: number;
    dispute_window_hours?: number;
    finance_stale_hours?: number;
    /** **التقريب** (SPEC §٧٠-ج/٢) — والإشعالُ تختم الخلفيةُ لحظتَه (`rounding_enabled_at`) وتدقّقه قبلاً وبعداً */
    rounding_enabled?: boolean;
    rounding_unit?: string;
    rounding_mode?: RoundingMode;
    /** **ترتيبُ طرق الدفع** (أمرُ المالك ٢٠٢٦-١١-١٣) — كلُّ طريقةٍ مرّة، والقائمةُ الفارغةُ تعيد «كما كان» */
    payment_method_order?: PaymentOrderKey[];
  },
) => api.patch<PaymentSetting>(`/admin/settings/payments/${country}`, payload);

/** **صورةُ الباركود تُرفع ولا تُولَّد** — معيارُ كليك يحمل حقولاً لا تُشتقّ
 *  من الحساب، **وباركودٌ لا يعمل أسوأُ من غيابه**. */
export const uploadCliqQr = (country: CountryCode, file: File) =>
  // **و`upload` تُرسل `PUT` دائماً** — لا خيارَ `method` فيها (صُحِّح
  // 2026-08-30: كان مُمرَّراً ولا يقبله العقد، فسقط `tsc`)
  upload<PaymentSetting>(`/admin/settings/payments/${country}/cliq-qr`, file);

// ------------------------------------------------- إحالةُ السائقات (12-ح)

export const getReferralSettings = (country: CountryCode, type: string) =>
  api.get<ReferralSetting>(
    `/admin/referrals/settings?country_code=${country}&referral_type=${type}`,
  );

export const updateReferralSettings = (
  country: CountryCode,
  type: string,
  payload: {
    reward_amount?: string;
    required_rides?: number;
    female_bonus_amount?: string;
    monthly_cap?: number;
    clear_monthly_cap?: boolean;
    referred_promo_code_id?: string;
    clear_referred_promo?: boolean;
  },
) =>
  api.put<ReferralSetting>(
    `/admin/referrals/settings?country_code=${country}&referral_type=${type}`,
    payload,
  );

// ------------------------------------------- مشاركةُ الرحلة (12-ي)

export const getSharingSettings = (country: CountryCode) =>
  api.get<RideSharingSetting>(`/admin/sharing/settings?country_code=${country}`);

export const updateSharingSettings = (
  country: CountryCode,
  payload: {
    discount_percent?: string;
    corridor_km?: string;
    max_detour_minutes?: number;
    partner_wait_seconds?: number;
  },
) =>
  api.put<RideSharingSetting>(
    `/admin/sharing/settings?country_code=${country}`,
    payload,
  );

export const getReferralSummary = (country: CountryCode) =>
  api.get<ReferralSummary>(`/admin/referrals/summary?country_code=${country}`);

/** جدولُ الإحالات — و**دولةُ المُحيلة** هي مقياسُ الفرز: مالُ المكافأة يخرج
 *  من ميزانية سوقه ويدخل محفظته بعملته. */
export const listReferrals = (
  country: CountryCode,
  rewarded?: boolean,
  q?: string,
) =>
  api.get<AdminReferralRow[]>("/admin/referrals", {
    query: { country_code: country, rewarded, q },
  });

/** **«عرض الراكب الجديد»** (أمرُ المالك ٢٣/١٢) — ولا حفظَ قبل معاينة، والتراجعُ بالطريق نفسِه. */
export const getFirstRideOffer = (country: CountryCode) => api.get<FirstRidePage>(`/admin/first-ride/${country}`);
export const previewFirstRide = (country: CountryCode, values: FirstRideValues) =>
  api.post<FirstRidePreview>(`/admin/first-ride/${country}/preview`, values);
export const saveFirstRide = (country: CountryCode, values: FirstRideValues) =>
  api.put<FirstRidePage>(`/admin/first-ride/${country}`, values);
export const previewFirstRideUndo = (country: CountryCode, entryId: string) =>
  api.post<FirstRidePreview>(`/admin/first-ride/${country}/changes/${entryId}/undo/preview`);
export const undoFirstRide = (country: CountryCode, entryId: string) =>
  api.post<FirstRidePage>(`/admin/first-ride/${country}/changes/${entryId}/undo`);

/** **«الدعوات» — ترتيبُ الكباتن دعوةً للركّاب** (أمرُ المالك ٢٠٢٦-١٢-٢٢ البند ٣). المجموعُ في القاعدة، وبلا حسابات التجربة افتراضاً. */
export const getRiderInvitesBoard = (
  country: CountryCode,
  options: { cityId?: string | null; period?: "month" | "all"; includeTest?: boolean } = {},
) =>
  api.get<CaptainInvitesBoard>("/admin/referrals/captains", {
    query: {
      country_code: country,
      city_id: options.cityId ?? undefined,
      period: options.period ?? "month",
      include_test: options.includeTest ? true : undefined,
    },
  });

/** **ملصقاتُ الكباتن المعتمدين PDF** — صفحةٌ لكلِّ كابتن، أو كابتنٌ واحدٌ بـ`driverId` (البند ٢). */
export async function captainStickersPdf(
  country: CountryCode,
  options: { cityId?: string | null; driverId?: string | null; theme?: "light" | "dark" } = {},
): Promise<Blob> {
  const query = new URLSearchParams({ country_code: country, theme: options.theme ?? "light" });
  if (options.cityId) query.set("city_id", options.cityId);
  if (options.driverId) query.set("driver_id", options.driverId);
  const answer = await fetch(`${API_URL}/admin/referrals/captains/stickers.pdf?${query.toString()}`, {
    headers: { Authorization: `Bearer ${tokens.access() ?? ""}` },
  });
  if (!answer.ok) {
    const body = (await answer.json().catch(() => null)) as { detail?: unknown } | null;
    throw new Error(typeof body?.detail === "string" ? body.detail : "تعذّر تنزيل الملصقات");
  }
  return answer.blob();
}

// ------------------------------------------------------------ العقود

export const getProviderCatalog = () =>
  api.get<ProviderCatalog>("/admin/providers");

/** الحقلُ السرّي يعود مقنّعاً (`****`)؛ إعادتُه كما هو تُبقي المخزَّن. */
export const saveProviderCredential = (
  providerKey: ProviderKey,
  payload: {
    country_code?: CountryCode | null;
    values: Record<string, string | boolean | null>;
    is_active?: boolean;
  },
) => api.put<ProviderCredential>(`/admin/providers/${providerKey}`, payload);

/** اختبارٌ لا يترك أثراً — ويعود 200 حتى عند الفشل، فالسبب هو الفائدة. */
export const testProviderCredential = (id: string, testPhone?: string) =>
  api.post<ProviderTestResult>(`/admin/providers/${id}/test`, {
    test_phone: testPhone ?? null,
  });

export const activateProvider = (id: string) =>
  api.post<ProviderCredential>(`/admin/providers/${id}/activate`, {});

export const deactivateProvider = (id: string) =>
  api.post<ProviderCredential>(`/admin/providers/${id}/deactivate`, {});

// ------------------------------------------------------------ الإحصاءات

export const getOverview = (country: CountryCode, period: StatsPeriod) =>
  api.get<Overview>("/admin/stats/overview", {
    query: { country_code: country, period },
  });

// ------------------------------------------------------------ الخريطة الحيّة

/** لـ`admin` وحده، ويُسجَّل من فتحها (القسم 13/1) — والخلفية هي من يفرض ذلك. */
/** **دقّةُ وقت الوصول** (البند ١٢). */
export const getEtaAccuracy = (country: CountryCode, days: number) =>
  api.get<EtaAccuracy>("/admin/eta/accuracy", { query: { country_code: country, days } });

/** **خريطةُ الطلب** (البند ١٨) — العددُ و«غيرُ المخدوم» لكلِّ خلية. */
export const getAdminHeatmap = (country: CountryCode) =>
  api.get<AdminHeatCell[]>("/admin/heatmap", { query: { country_code: country } });

export const getLiveMap = (country: CountryCode) =>
  api.get<LiveMap>("/admin/live/map", { query: { country_code: country } });

/** **الخريطةُ الحراريّة في الخريطة الحيّة** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً الثالث/٢) — طبقةٌ ومدّة، ومخبوءةٌ دقيقةً في الخادم */
export const getLiveHeat = (country: CountryCode, layer: LiveHeatLayer, period: LiveHeatPeriod) =>
  api.get<LiveHeatCell[]>("/admin/live/heat", { query: { country_code: country, layer, period } });

/** رحلةُ الكبتن الجارية ومسارُها وموضعُه الحيّ — البند ٦ (§39٫٦).
 *
 * **`null` تعني لا رحلةَ جارية**، فيصمت القسمُ في ملفّه بدل خريطةٍ فارغة.
 * **والبابُ لـ`admin` وحدَه** كالخريطة الحيّة: كلاهما يقرن هويةً بموقع.
 */
export const getDriverLiveRide = (driverId: string) =>
  api.get<DriverLiveRide | null>(`/admin/live/drivers/${driverId}/ride`);

/** تقاريرُ الفترة (القسم 13/5) — نِسَبٌ ومتوسطاتٌ محسوبةٌ في الخلفية. */
export const getReports = (country: CountryCode, period: StatsPeriod) =>
  api.get<Reports>("/admin/stats/reports", {
    query: { country_code: country, period },
  });

// ------------------------------------------------------------ سجل الرحلات

export const listRides = (
  params: {
    country_code?: CountryCode;
    ride_status?: RideStatus;
    driver_id?: string;
    rider_id?: string;
    q?: string;
    limit?: number;
    offset?: number;
  } = {},
) => api.get<AdminRideRow[]>("/admin/rides", { query: params });

/** التفاصيلُ ومعها **المسار الفعلي** — دليلُ النزاع (القسم 5.7/13.4). */
export const getRide = (rideId: string) =>
  api.get<AdminRideDetail>(`/admin/rides/${rideId}`);

// ------------------------------------------------------------ الحسابات

export const listUsers = (
  params: {
    role?: UserRole;
    country_code?: CountryCode;
    phone_verified?: boolean;
    is_blocked?: boolean;
    q?: string;
    /** مع حسابات التجربة / حساباتُ التجربة وحدَها — **للمالك ونظيره الكامل**، والخادمُ يتجاهلها لغيرهما (أمرُ المالك ١٦/١٢، ٣ب) */
    include_test?: boolean;
    test_only?: boolean;
    limit?: number;
    offset?: number;
  } = {},
) => api.get<User[]>("/admin/users", { query: params });

/** حسابٌ واحدٌ بحاله — **قسمُ «الحساب» في الملفِّ الشخصيّ** (§37).
 *
 * **وصفُّ الكبتن لا يحمله**: `AdminDriverRow` بلا `is_blocked` ولا بريدٍ ولا
 * أدوار، **فكان درجُ كبتنٍ موقوفِ الحساب لا يقول ذلك** — يُقرأ «معتمد»
 * ويُسأل لماذا لا تصله رحلات.
 */
export const getUser = (userId: string) =>
  api.get<User>(`/admin/users/${userId}`);

/** مصفوفةُ الصلاحيات — **تُقرأ من الحارس نفسِه** (§39٫٥). */
export const listAdminPermissions = () =>
  api.get<AdminPermissions[]>("/admin/permissions");

/** **استبدالٌ لا إضافة** — فالنزعُ ممكن، وثلاثةُ حرّاسٍ في الخلفية. */
export const setAdminPermissions = (userId: string, permissions: string[]) =>
  api.put<AdminPermissions>(`/admin/permissions/${userId}`, { permissions });

/** **إيقافُ موظّفٍ أو إعادتُه — للمالك وحدَه** (جردُ اللوحة البند ٤)، **بسببٍ إلزاميٍّ** يدخل التدقيق. */
export const suspendStaff = (userId: string, reason: string) =>
  api.post<AdminPermissions>(`/admin/staff/${userId}/suspend`, { reason });

export const unsuspendStaff = (userId: string, reason: string) =>
  api.post<AdminPermissions>(`/admin/staff/${userId}/unsuspend`, { reason });

/** الحظرُ **بسببٍ إلزامي** يدخل سجل التدقيق ولا يصل صاحب الحساب. */
/** تعديلُ اسمِ حسابٍ وبريدِه من ملفّه — **البند ١١**.
 *
 * **وحقلان لا أكثر**: الهاتفُ مُعرِّفُ دخول، والسوقُ يُختم على كلِّ رحلة،
 * والأدوارُ والحظرُ والجنسُ لكلٍّ بابُه. **وكتابةُ بريدٍ تُسقط إثباتَه** —
 * فبريدٌ يكتبه مشرفٌ ويبقى مُثبَتاً بابُ استيلاءٍ على حساب.
 */
export const updateUserProfile = (
  userId: string,
  body: { name?: string; email?: string | null },
) => api.patch<User>(`/admin/users/${userId}`, body);

/** رسالةٌ فرديةٌ إلى صاحب حساب — **بمسار FCM القائم**، ونصُّها في التدقيق. */
export const notifyUser = (
  userId: string,
  body: { title: string; body: string },
) => api.post<void>(`/admin/users/${userId}/notify`, body);

export const blockUser = (userId: string, reason: string) =>
  api.post<User>(`/admin/users/${userId}/block`, { reason });

export const unblockUser = (userId: string, reason?: string) =>
  api.post<User>(`/admin/users/${userId}/unblock`, { reason: reason ?? null });

/** **«أخرِجه من كلِّ أجهزته»** (أمرُ المالك ٢٠٢٦-١٢-٠٩ التاسع/C ١١، SPEC §١٥٣) — جلساتُه ورموزُ إشعاره، بقيد تدقيق؛ ويدخل من جديدٍ بعدها. */
export const signOutEverywhere = (userId: string, reason?: string) =>
  api.post<{ sessions_revoked: number }>(`/admin/users/${userId}/sign-out-everywhere`, { reason: reason ?? null });

/** **حظرُ دور الراكب وحدَه** (SPEC §21.6، `0134`) — لمن يحمل الدورين: يبقى كبتناً يعمل. وحظرُ الكبتن وحدَه إيقافُ صفِّه، وحظرُ الشخص كلِّه `blockUser`. */
export const blockRiderRole = (userId: string, reason: string) =>
  api.post<User>(`/admin/users/${userId}/rider-block`, { reason });

export const unblockRiderRole = (userId: string) =>
  api.post<User>(`/admin/users/${userId}/rider-unblock`, { reason: null });

// ---------------------------------------------------- محفظةُ حسابٍ بعينه

/** **والجانبُ يُعلَن** (§46٫٦): حسابٌ يحمل الدورين يرتدّ
 *  `409 wallet_owner_undecided` بلا إعلان، **وتبقى البطاقةُ على دوّارةٍ
 *  أبداً**. و`undefined` تعني «لا إعلان» — وهو النداءُ القديمُ حرفاً. */
export const getWallet = (userId: string, wallet?: WalletOwnerType) =>
  api.get<Wallet>(`/admin/wallets/${userId}`, { query: { wallet } });

export const listWalletTransactions = (
  userId: string,
  limit = 20,
  wallet?: WalletOwnerType,
) =>
  api.get<WalletTransaction[]>(`/admin/wallets/${userId}/transactions`, {
    query: { limit, wallet },
  });

/** تجميدٌ يوقف حركة المحفظة **ويبقي صاحبها راكباً يدفع نقداً** (القسم 13/3).
 *
 * والسببُ اختياريٌّ في الخلفية، ويُرسل حين يكتبه المشرف: قيدُ تدقيقٍ يقول
 * «جُمّدت» بلا «لماذا» نصفُ قيد.
 *
 * **و`wallet` يقول أيَّ محفظةٍ تُجمَّد** (1-أ/6): التجميدُ صار صفةَ محفظةٍ لا
 * صفةَ حساب، فحاملُ الدورين تُجمَّد محفظتُه المشبوهةُ وحدَها. **وبلا هذا
 * المُعامِل يرتدّ البابُ ٤٠٩ لحاملِ الدورين** — فلا يستطيع مشرفُ المال تجميدَ
 * شيءٍ أصلاً، وهو بابٌ بلا زرّ. والسكوتُ كما كان لصاحب الدور الواحد.
 */
export const freezeWallet = (
  userId: string,
  reason?: string,
  wallet?: WalletOwnerType,
) =>
  api.post<Wallet>(
    `/admin/wallets/${userId}/freeze`,
    { reason: reason ?? null },
    { query: { wallet } },
  );

export const unfreezeWallet = (
  userId: string,
  reason?: string,
  wallet?: WalletOwnerType,
) =>
  api.post<Wallet>(
    `/admin/wallets/${userId}/unfreeze`,
    { reason: reason ?? null },
    { query: { wallet } },
  );

// ------------------------------------------------------ الاشتراكات والباقات

export const listSubscriptions = (
  params: {
    subscription_status?: SubscriptionStatus;
    driver_id?: string;
    country_code?: CountryCode;
    q?: string;
    limit?: number;
    offset?: number;
  } = {},
) => api.get<Subscription[]>("/admin/subscriptions", { query: params });

/** تسجيلُ اشتراكٍ **قُبض** كاشاً أو كليكاً — بعد وصول المال لا قبله. */
export const recordSubscription = (payload: {
  driver_id: string;
  plan_id: string;
  method: PaymentMethod;
  amount_paid?: string | null;
  reference?: string | null;
  /** **«عدد أيام»** بدل مدّة الباقة (١–٣٦٥) — والمبلغُ معه إلزاميٌّ صراحةً (صفرٌ للهديّة). */
  days?: number | null;
  /** **«سفير TAXO»** — للمالك وحدَه. */
  permanent?: boolean;
  /** **«بلا عمولة»** للمنحة بمبلغ صفر (البند ١٥، §١٣٢). */
  zero_commission?: boolean;
}) => api.post<Subscription>("/admin/subscriptions", payload);

// ── **أيّامٌ مجّانيّةٌ جماعيّة** (البند ١٦، SPEC §١٣٢)
export interface BulkDaysRow {
  driver_id: string;
  name: string;
  current_until: string | null;
  new_until: string;
}
export interface BulkDaysBatch {
  id: string;
  days: number;
  reason: string;
  zero_commission: boolean;
  count: number;
  created_at: string;
  undone_at: string | null;
}
export const previewBulkDays = (payload: { country_code: CountryCode; driver_ids: string[]; days: number }) =>
  api.post<{ count: number; rows: BulkDaysRow[] }>("/admin/subscriptions/bulk-days/preview", payload);
export const grantBulkDays = (payload: {
  country_code: CountryCode;
  driver_ids: string[];
  days: number;
  plan_id: string;
  reason: string;
  zero_commission: boolean;
  notify: boolean;
}) => api.post<BulkDaysBatch>("/admin/subscriptions/bulk-days", payload);
export const listBulkDays = (country: CountryCode) =>
  api.get<BulkDaysBatch[]>("/admin/subscriptions/bulk-days", { query: { country_code: country } });
export const undoBulkDays = (batchId: string, reason: string) =>
  api.post<BulkDaysBatch>(`/admin/subscriptions/bulk-days/${batchId}/undo`, { reason });

/** **ما سيُكتب قبل أن يُكتب** (SPEC §١١١-د/٤): من متى إلى متى، والمقترَحُ تلميحاً — قراءةٌ بلا أثر. */
export const previewSubscription = (payload: {
  driver_id: string;
  plan_id: string;
  days?: number | null;
  permanent?: boolean;
}) => api.post<SubscriptionPreview>("/admin/subscriptions/preview", payload);

/** «السفراء والمميّزون» — كلُّ دائمٍ ساري وكلُّ «عدد أيام» لم ينقضِ. */
export const listGiftSubscriptions = (
  params: { country_code?: CountryCode; q?: string; limit?: number; offset?: number } = {},
) => api.get<GiftRow[]>("/admin/subscriptions/gifts", { query: params });

/** **نزعُ «سفير TAXO»** — بسببٍ إلزاميٍّ وللمالك وحدَه؛ يُلغى الصفُّ الدائمُ وحدَه ويبقى ما دُفع. */
export const revokeAmbassador = (driverId: string, reason: string) =>
  api.post<AmbassadorRevoked>(`/admin/subscriptions/ambassadors/${driverId}/revoke`, { reason });

/** **ما سيقع قبل أن يقع** (§38): عددُ ما سيُلغى وقيمةُ الردّ الكلّية.
 *
 * **يُقرأ قبل الضغط لا بعده** (شرطُ المالك) — والخلفيةُ تحسبه بالدالّة التي
 * ينفّذ بها الإلغاءُ نفسُه، فلا رقمَ معروضٌ يخالف ما يقع.
 */
export const previewSubscriptionCancellation = (subscriptionId: string) =>
  api.get<CancellationPlan>(
    `/admin/subscriptions/${subscriptionId}/cancellation-preview`,
  );

/** إلغاءُ تغطية الكبتن كلِّها وردُّ ما لم يُستعمل — **بسببٍ إلزاميّ** (§38).
 *
 * **ويُلغى كلُّ ما لم ينقضِ لا الصفُّ المضغوط وحدَه**: التجديدُ المبكر يكدّس
 * صفّاً يبدأ بعد الحالي، **وزرٌّ يُبقي اشتراكاً قادماً بعد الإلغاء يكذب**.
 */
export const cancelSubscription = (subscriptionId: string, reason: string) =>
  api.post<CancellationPlan>(
    `/admin/subscriptions/${subscriptionId}/cancel`,
    { reason },
  );

export const listPlans = () =>
  api.get<SubscriptionPlan[]>("/admin/settings/subscription-plans");

export const createPlan = (payload: {
  country_code: CountryCode;
  name: string;
  duration_type: SubscriptionDurationType;
  price: string;
  is_active: boolean;
}) =>
  api.post<SubscriptionPlan>("/admin/settings/subscription-plans", payload);

export const updatePlan = (
  id: string,
  payload: Partial<{
    name: string;
    duration_type: SubscriptionDurationType;
    price: string;
    is_active: boolean;
  }>,
) =>
  api.patch<SubscriptionPlan>(
    `/admin/settings/subscription-plans/${id}`,
    payload,
  );

export const deletePlan = (id: string) =>
  api.del<void>(`/admin/settings/subscription-plans/${id}`);

// ------------------------------------------------------------ التسعيرة

export const listPricing = (country?: CountryCode) =>
  api.get<PricingRule[]>("/admin/settings/pricing", {
    query: { country_code: country },
  });

export const createPricing = (payload: {
  country_code: CountryCode;
  vehicle_category: VehicleCategory;
  base_fare: string;
  price_per_km: string;
  price_per_min: string;
  minimum_fare: string;
  cancellation_fee: string;
  stop_fee: string;
  stop_free_minutes: number;
  stop_price_per_min: string;
  stop_max_wait_minutes: number;
}) => api.post<PricingRule>("/admin/settings/pricing", payload);

export const updatePricing = (
  id: string,
  payload: Partial<{
    base_fare: string;
    price_per_km: string;
    price_per_min: string;
    minimum_fare: string;
    cancellation_fee: string;
    stop_fee: string;
    stop_free_minutes: number;
    stop_price_per_min: string;
    stop_max_wait_minutes: number;
    night_start: string | null;
    night_end: string | null;
    night_base_fare: string | null;
    night_price_per_km: string | null;
    night_price_per_min: string | null;
    night_minimum_fare: string | null;
    night_wait_price_per_min: string | null;
    economy_premium_percent: string | null;
  }>,
) => api.patch<PricingRule>(`/admin/settings/pricing/${id}`, payload);

export const deletePricing = (id: string) =>
  api.del<void>(`/admin/settings/pricing/${id}`);

/** **مثالُ أجرةٍ مفصَّل** — قراءةٌ لا تكتب، و`draft` قيمٌ لم تُحفظ بعد تُقرأ مكانَ المحفوظة. */
export const pricingExample = (payload: {
  country_code: CountryCode;
  vehicle_category: VehicleCategory;
  distance_km: string;
  duration_min: string;
  stops?: number;
  wait_minutes_per_stop?: string;
  pause_minutes?: string;
  arrival_wait_minutes?: string;
  draft?: Record<string, string | number>;
}) => api.post<PricingExample>("/admin/settings/pricing/example", payload);

export const getDisplayDecimals = (country: CountryCode) =>
  api.get<DisplayDecimals>(`/admin/settings/display-decimals/${country}`);

export const setDisplayDecimals = (country: CountryCode, decimals: number) =>
  api.put<DisplayDecimals>(`/admin/settings/display-decimals/${country}`, { decimals });

// ------------------------------------------------------------ تقريبُ الأسعار وعرضُها (أمرُ المالك ٢٠٢٦-١١-١٩)

export const getFareRounding = (country: CountryCode) =>
  api.get<FareRounding>(`/admin/settings/fare-rounding/${country}`);

export const previewFareRounding = (country: CountryCode, payload: FareRoundingInput & { amount: string | null }) =>
  api.post<FareRoundingPreview>(`/admin/settings/fare-rounding/${country}/preview`, payload);

export const saveFareRounding = (country: CountryCode, payload: FareRoundingInput) =>
  api.put<FareRounding>(`/admin/settings/fare-rounding/${country}`, payload);

// ------------------------------------------------------------ سجل التدقيق

export const listAuditLogs = (
  params: {
    entity_type?: string;
    action?: AuditAction;
    actor_id?: string;
    entity_id?: string;
    q?: string;
    limit?: number;
    offset?: number;
  } = {},
) => api.get<AuditLog[]>("/admin/settings/audit-logs", { query: params });

/** طلباتُ إلغاء التفعيل — والمعلّقةُ أولاً بحكم ترتيب الخلفية (البند ١٣). */
/** **الحساباتُ في مهلة الحذف** (SPEC §59) — قراءةٌ لا قرار. */
export const listPendingDeletions = () =>
  api.get<PendingDeletionRow[]>("/admin/deletions");

export const listDeactivations = (status?: string) =>
  api.get<DeactivationRequestRow[]>(
    "/admin/deactivations" + (status ? `?status=${status}` : ""),
  );

export const decideDeactivation = (
  id: string,
  payload: { approved: boolean; note?: string },
) => api.patch<DeactivationRequestRow>(`/admin/deactivations/${id}`, payload);

// ------------------------------------------------------ السلف (البند ١٥)

/** سياسةُ السلف لكل دولة — والقائمةُ لأن الجدولَ صغيرٌ ودولتان لا أكثر. */
export const listAdvanceSettings = () =>
  api.get<AdvanceSetting[]>("/admin/settings/advances");

export const updateAdvanceSettings = (
  country: CountryCode,
  payload: Partial<Omit<AdvanceSetting, "country_code">>,
) => api.patch<AdvanceSetting>(`/admin/settings/advances/${country}`, payload);

/** جلسةُ بوابة واتساب الذاتية — الحالُ ورمزُ الربط في نداءٍ واحد. */
export const getWhatsAppSession = () =>
  api.get<WhatsAppSession>("/admin/providers/whatsapp/session");

/** فصلٌ ومحوٌ لربط رقمٍ آخر — **يوقف الإرسالَ حتى يُمسح رمزٌ جديد**. */
export const logoutWhatsAppSession = () =>
  api.post<WhatsAppSession>("/admin/providers/whatsapp/session/logout");

/** يبدّل مكتبةَ واتساب — **ولا يفصل ربطَ غيرها**: لكلِّ محرّكٍ جلستُه. */
export const setWhatsAppEngine = (engine: string) =>
  api.post<WhatsAppSession>("/admin/providers/whatsapp/session/engine", { engine });

// ── قنواتُ رمز التحقّق لكلِّ دولة ومكتباتُ واتساب (أمرُ المالك ٢٠٢٦-١٢-٠٧، SPEC §١٣٧)
export const getOtpChannels = (country: CountryCode) =>
  api.get<OtpChannels>(`/admin/providers/otp-channels/${country}`);

export const saveOtpChannels = (country: CountryCode, channels: OtpChannelRow[]) =>
  api.put<OtpChannels>(`/admin/providers/otp-channels/${country}`, { channels });

export const toggleWhatsAppEngine = (engine: string, enabled: boolean) =>
  api.post<WhatsAppSession>(`/admin/providers/whatsapp/engines/${engine}`, { enabled });

export const getWhatsAppEngineQr = (engine: string) =>
  api.get<{ engine: string; qr: string | null }>(`/admin/providers/whatsapp/engines/${engine}/qr`);

export const restartWhatsAppEngine = (engine: string) =>
  api.post<WhatsAppSession>(`/admin/providers/whatsapp/engines/${engine}/restart`);

export const logoutWhatsAppEngine = (engine: string) =>
  api.post<WhatsAppSession>(`/admin/providers/whatsapp/engines/${engine}/logout`);

/** سقوفُ طلب رمز التحقق — **لكل القنوات لا لواتساب وحدها**. */
export const listOtpSettings = () =>
  api.get<OtpSetting[]>("/admin/settings/otp");

export const updateOtpSettings = (
  country: CountryCode,
  payload: Partial<Omit<OtpSetting, "country_code">>,
) => api.patch<OtpSetting>(`/admin/settings/otp/${country}`, payload);

/** من استنفد اليوم — قائمةٌ تُقرأ ولا يُبنى عليها منع. */
/** **«الأرقام المقفلة»** (أمرُ المالك ١٣/١٢) — المقفلةُ الآن وآخرَ ٢٤ ساعة، بنطاق دول الموظّف */
export const listOtpLocks = () => api.get<OtpLocks>("/admin/settings/otp/locks");

/** **«فكّ القفل»** — صلاحيّةٌ وتأكيدٌ صريحٌ وقيدٌ في سجلّ التدقيق */
export const unlockOtpLock = (id: string) =>
  api.post<OtpLock>(`/admin/settings/otp/locks/${encodeURIComponent(id)}/unlock`, { confirm: true });

export const listOtpExhausted = () =>
  api.get<OtpExhausted>("/admin/settings/otp/exhausted");

/** سياسةُ رسم الإلغاء (`design/CANCELLATION-FEE.md`). */
export const listCancellationSettings = () =>
  api.get<CancellationSetting[]>("/admin/settings/cancellation");

export const updateCancellationSettings = (
  country: CountryCode,
  payload: Partial<Omit<CancellationSetting, "country_code">>,
) =>
  api.patch<CancellationSetting>(
    `/admin/settings/cancellation/${country}`,
    payload,
  );

// ── الخدماتُ الجديدة (§٦٣) — **صفٌّ لكلِّ سوق** ولو لم يُضبط بعد (بافتراضاته)

export const listServiceSettings = () =>
  api.get<ServiceSetting[]>("/admin/settings/services");

/** **ما تغيّر وحدَه** — أيُّ جزءٍ من الحقول، والخلفيةُ تكتب الصفَّ بأوّل حفظ. */
export const updateServiceSettings = (
  country: CountryCode,
  payload: Partial<Omit<ServiceSetting, "country_code">>,
) =>
  api.patch<ServiceSetting>(`/admin/settings/services/${country}`, payload);

/** رسومُ الإلغاء بطرفَيها — والدولةُ تُقرأ من الرحلة لا من عمودٍ على الصف. */
export const listCancellationCharges = (
  country: CountryCode,
  status?: CancellationChargeStatus,
  q?: string,
  /** **رسومُ شخصٍ بعينه** — راكباً كان أو كبتناً (§37). والكبتنُ يُبلَغ عبر
   *  `drivers.user_id` في الخلفية، **لا بمقارنة معرِّف مستخدمٍ بـ`rides.driver_id`**
   *  الذي هو `drivers.id`. */
  userId?: string,
) =>
  api.get<CancellationChargeRow[]>("/admin/cancellation-charges", {
    query: { country_code: country, status, q, user_id: userId },
  });

/** الإعفاء — **بابُ الاعتراض بعد الحدث**، وسببُه مطلوبٌ لا اختياري. */
export const waiveCancellationCharge = (id: string, reason: string) =>
  api.post<CancellationChargeRow>(
    `/admin/cancellation-charges/${id}/waive`,
    { reason },
  );

/** الشطب (§10) — اعترافٌ بالخسارة باسم من قرّرها، ولا قيدَ له في الدفتر. */
export const writeOffCancellationCharge = (id: string, reason: string) =>
  api.post<CancellationChargeRow>(
    `/admin/cancellation-charges/${id}/write-off`,
    { reason },
  );

/** السلفُ بمتبقّيها — **مطروحاً في الخلفية** لا في المتصفح.
 *
 * **و`driver_id` مرشِّحٌ يقرأ به الملفُّ الشخصيُّ سلفَ صاحبه** (§37) — من
 * البابِ نفسِه لا من بابٍ يُبنى له، و**بمعرِّفٍ لا باسم** كي لا يخلط ملفٌّ
 * صفوفَ متشابهَي الاسم.
 */
export const listAdvances = (
  status?: string,
  q?: string,
  driverId?: string,
) =>
  api.get<AdvanceRow[]>("/admin/drivers/advances", {
    query: { status, q, driver_id: driverId },
  });

/** صرفٌ بموافقة مشرف — البابُ الوحيد لما يتجاوز سقفَ الكبتن. */
export const disburseAdvance = (payload: { driver_id: string; amount: string }) =>
  api.post<AdvanceRow>("/admin/drivers/advances", payload);

/** شطبُ دَينٍ بقرارٍ مسجَّل — والسببُ مطلوبٌ لا اختياري. */
export const writeOffAdvance = (id: string, reason: string) =>
  api.patch<AdvanceRow>(`/admin/drivers/advances/${id}/writeoff`, { reason });

/** سقفُ كبتنٍ بعينه — `null` لا تخصيص، وصفرٌ منعٌ من السلف. */
export const setAdvanceCap = (
  driverId: string,
  payload: { cap: string | null; reason: string },
) => api.put(`/admin/drivers/${driverId}/advance-cap`, payload);

// ------------------------------------------- المهامُّ والمستويات (البند ٥٣)

export const listMissions = (country: CountryCode, month?: string) =>
  api.get<Mission[]>(
    `/admin/missions?country_code=${country}${month ? `&month=${month}` : ""}`,
  );

export const createMission = (
  country: CountryCode,
  payload: {
    month: string;
    title: string;
    description?: string | null;
    metric: string;
    target: string;
  },
) => api.post<Mission>(`/admin/missions?country_code=${country}`, payload);

export const updateMission = (
  id: string,
  payload: { title?: string; target?: string; is_active?: boolean },
) => api.patch<Mission>(`/admin/missions/${id}`, payload);

export const getLevelOverview = (country: CountryCode) =>
  api.get<LevelOverview>(`/admin/levels?country_code=${country}`);

/** **والحدُّ ١٠٠م يحرسه ثلاثةٌ**: هذا النموذج، والخدمة، والقاعدة. */
export const setLevelEffect = (
  country: CountryCode,
  level: number,
  meters: number,
) =>
  api.put<LevelSetting>(`/admin/levels/${level}?country_code=${country}`, {
    discount_meters: meters,
  });

export const listBadges = () => api.get<Badge[]>("/admin/badges");

/** حذفُ شارةٍ **لم تُمنح لأحد** (§39٫٤) — والخادمُ يرفض ويقول العدد. */
export const deleteBadge = (badgeId: string) =>
  api.del<void>(`/admin/badges/${badgeId}`);

/** حذفُ مهمّةٍ **لم يبدأ شهرُها** (§39٫٤). */
export const deleteMission = (missionId: string) =>
  api.del<void>(`/admin/missions/${missionId}`);

export const createBadge = (payload: {
  key: string;
  label: string;
  description?: string | null;
}) => api.post<Badge>("/admin/badges", payload);

// ------------------------------------------- النسخُ الاحتياطي (خطةُ النسخ)

export const getBackupState = () => api.get<BackupState>("/admin/backups");

export const runBackupNow = () => api.post<BackupRow>("/admin/backups/run", {});

export const updateBackupSettings = (payload: Partial<BackupSettings>) =>
  api.put<BackupSettings>("/admin/backups/settings", payload);

/** **كلمةُ المرور تُعاد قبل توليد الرابط** — ملفٌ واحدٌ فيه كلُّ شيء. */
export const backupDownloadToken = (
  name: string,
  password: string,
  file: string,
) =>
  api.post<{ token: string; expires_in: number }>(
    `/admin/backups/${name}/download-token`,
    { password, file },
  );

/** قوالبُ رسالة الرمز — **بابٌ لكل غرض، فحفظُ أحدهما لا يمسّ الآخر**. */
export const listOtpTemplates = () =>
  api.get<OtpTemplates>("/admin/otp-templates");

export const saveOtpTemplate = (purpose: string, body: string) =>
  api.put<OtpTemplate>(`/admin/otp-templates/${purpose}`, { body });

/** الأسواقُ كلُّها بحالها — **ولا تُقرأ من `/config`** (SPEC §24).
 *
 * `/config` مصفّىً بمفتاح الظهور، فقراءةُ اللوحة منه تُخفي عنها ما جاءت
 * لتشعله. وهذا البابُ يعيد الظاهرَ والمخفيَّ ومعهما وصفُهما كاملاً.
 */
export const getCountries = () =>
  api.get<{ countries: CountryRow[] }>("/admin/countries");

/** **ردُّ دفعةٍ مرَّ مالُها بالمنصّة** — والكاشُ وكليك خارجَه: قبضهما الكبتنُ بيده.
 *
 * والسببُ إلزاميٌّ في الخلفية (٣ أحرف على الأقل) لأن الردَّ حركةُ مالٍ يقرّرها
 * إنسان: صفُّ تدقيقٍ يقول «رُدَّت» بلا «لماذا» نصفُ صفّ.
 */
export const refundPayment = (paymentId: string, reason: string) =>
  api.post<Payment>(`/admin/payments/${paymentId}/refund`, { reason });

/** **قيدُ تصحيحٍ في دفترٍ لا يُعدَّل ولا يُحذف منه** — موجبٌ أو سالب.
 *
 * وهو المخرجُ الوحيد: `wallet_transactions` عليها مُطلِقٌ يرفض التعديلَ والحذف
 * (هجرة `0006`)، فتصحيحُ خطأٍ سابقٍ **قيدٌ مضادٌّ لا محوٌ للتاريخ**.
 */
export const createWalletAdjustment = (
  userId: string,
  payload: { amount: string; reason: string; wallet?: WalletOwnerType },
) => api.post<WalletTransaction>(`/admin/wallets/${userId}/adjustments`, payload);

/** شحنٌ إداريٌّ من نقطةٍ معتمدة — يُنشأ ويُؤكَّد معاً، فالمالُ قُبض بيدٍ سلفاً. */
export const createStaffTopup = (
  userId: string,
  payload: { amount: string; reference: string },
) =>
  api.post<TopupRequest>(`/admin/wallets/${userId}/topups`, {
    method: "cash",
    ...payload,
  });

/** **صورةُ الوثيقة** — والمشرفُ كان يعتمد رخصةً لا يراها (قرارُ المالك 2026-08-19).
 *
 * ولا تُوضع في `<img src>` مباشرةً: المسارُ يتحقق من الدور بترويسة `Authorization`،
 * و`<img>` لا يحمل ترويسة. فتُجلب بالمفتاح ثم تُعرض من `blob:` — **ومن يفتحها
 * يغلقها** (`URL.revokeObjectURL`)، وإلا بقيت الوثائقُ في ذاكرة التبويب.
 *
 * والخلفيةُ ترد `private, no-store` و`nosniff`، فلا تُخزَّن في وسيطٍ ولا تُفسَّر
 * صفحةً — وهذا ما يجعل العرضَ مقبولاً أصلاً.
 */
/** **صورةُ الراكب في ملفّه** (أمرُ المالك ١٦/١٢ الثاني) — `GET /admin/users/{id}/photo`، و`null` بلا صورة (يرسم الحرف). يُغلقها مَن طلبها. */
export async function userPhotoBlob(userId: string): Promise<string | null> {
  const answer = await fetch(`${API_URL}/admin/users/${userId}/photo`, {
    headers: { Authorization: `Bearer ${tokens.access() ?? ""}` },
  });
  if (!answer.ok) return null;
  const blob = await answer.blob();
  return blob.type.startsWith("image/") ? URL.createObjectURL(blob) : null;
}

export async function driverDocumentBlob(
  driverId: string,
  documentId: string,
): Promise<{ url: string; type: string }> {
  // **ومعها نوعُها** (البند ٠): العارضُ يرسم الصورةَ صورةً والـPDF ملفّاً — والرابطُ وحدَه لا يقول أيّهما.
  // **و`purpose=thumb`** (أمرُ ١٢/١٢، البند ٧): الجلبُ يُسجَّل في السجلّ مصغّرةً، **وفتحُ العارض يُسجَّل وحدَه** (`markDocumentViewed`)
  const answer = await fetch(
    `${API_URL}/admin/drivers/${driverId}/documents/${documentId}/file?purpose=thumb`,
    { headers: { Authorization: `Bearer ${tokens.access() ?? ""}` } },
  );
  if (!answer.ok) throw new Error("تعذّر فتح الوثيقة");
  const blob = await answer.blob();
  return { url: URL.createObjectURL(blob), type: blob.type };
}

/** **فتحُ الوثيقة في العارض قيدٌ في السجلّ** (أمرُ ١٢/١٢، البند ٧) — ولا يوقف العرضَ إن تعذّر. */
export async function markDocumentViewed(driverId: string, documentId: string): Promise<void> {
  await api.post<void>(`/admin/drivers/${driverId}/documents/${documentId}/viewed`).catch(() => undefined);
}

/** **تنزيلُ الوثيقة بملفّها الأصليّ واسمِها** (أمرُ ١٢/١٢، البند ٧) — من الخادم مسجَّلاً، لا من نسخة العرض. */
export async function driverDocumentDownload(
  driverId: string,
  documentId: string,
): Promise<{ blob: Blob; fileName: string }> {
  const answer = await fetch(`${API_URL}/admin/drivers/${driverId}/documents/${documentId}/download`, {
    headers: { Authorization: `Bearer ${tokens.access() ?? ""}` },
  });
  if (answer.status === 403) throw new Error("التنزيلُ لمن يراجع الوثائق وحدَه");
  if (!answer.ok) throw new Error("تعذّر تنزيل الوثيقة");
  const named = /filename="([^"]+)"/.exec(answer.headers.get("content-disposition") ?? "");
  return { blob: await answer.blob(), fileName: named?.[1] ?? `TAXO-${documentId.slice(0, 8)}` };
}

// ------------------------------------------- حسابُ المشرف نفسِه (SPEC §25.9)

/** **بابُ صاحبِ الحساب لا بابُ إدارةٍ لغيره** — كلُّه يعمل على الجلسة الحالية. */
export const getAdminAccount = () =>
  api.get<AdminAccount>("/admin/account");

/** تغييرُ الاسم — **يُسجَّل في التدقيق بالقديم والجديد**. */
export const changeAdminUsername = (username: string) =>
  api.put<AdminAccount>("/admin/account/username", { username });

/** تغييرُ الكلمة — **بالحالية**، ويُبطل بقيةَ الجلسات لا هذه. */
export const changeAdminPassword = (payload: {
  current_password: string;
  new_password: string;
}) => api.put<void>("/admin/account/password", payload);


// ------------------------------------------- وضعُ الضيف (SPEC §٧٦-ن/٤)

export const getGuestMode = () => api.get<GuestMode>("/admin/guest-mode");

/** **تشغيلٌ وإطفاءٌ لكلِّ تطبيق** — ويُسجَّل في التدقيق بأسماء ما تغيّر. */
export const setGuestMode = (payload: Partial<GuestMode>) =>
  api.put<GuestMode>("/admin/guest-mode", payload);

// ---------------------------------------------- بلاغاتُ صور الركاب (2026-08-22)

export const listPhotoReports = () =>
  api.get<PhotoReport[]>("/admin/photo-reports");

export const resolvePhotoReport = (reportId: string, remove: boolean) =>
  api.post<void>(`/admin/photo-reports/${reportId}/resolve`, undefined, {
    query: { remove },
  });


// ---------------------------------------------- ملاحظاتُ المستخدمين (SPEC §٧٦/٤)

/** «أرسل ملاحظة» — الأحدثُ أوّلاً، ومعها عددُ الجديدة. */
export const listFeedback = (filters: {
  status?: "all" | "new" | "handled" | "in_progress" | "replied";
  app?: "rider" | "driver";
  limit?: number;
  offset?: number;
}) => api.get<AdminFeedbackPage>("/admin/feedback", { query: filters });

/** «عولجت» أو إعادتُها جديدة — **ويُدقَّق** كأيِّ قرارِ موظّف. */
export const markFeedback = (feedbackId: string, handled: boolean) =>
  api.patch<AdminFeedback>(`/admin/feedback/${feedbackId}`, { handled });

/** «قيد المتابعة» (SPEC §١٦٢/٦) — يراها المرسلُ في «ملاحظاتي». */
export const feedbackInProgress = (feedbackId: string) =>
  api.post<AdminFeedback>(`/admin/feedback/${feedbackId}/in-progress`);

/** **ردُّ الدعم** — يراه المرسلُ وحدَه في «ملاحظاتي» بحال «تمّ الرد». */
export const replyFeedback = (feedbackId: string, reply: string) =>
  api.post<AdminFeedback>(`/admin/feedback/${feedbackId}/reply`, { reply });

// ---------------------------------------------- «التقييم داخل التطبيق» (SPEC §١٦٢/٨)

export const getAppRatingSettings = () =>
  api.get<import("@/api/types").AppRatingSettings>("/admin/app-rating/settings");

export const saveAppRatingSettings = (body: { interval_days: number; after_signup: boolean }) =>
  api.put<import("@/api/types").AppRatingSettings>("/admin/app-rating/settings", body);

export const getAppRatingStats = (filters: { app?: "rider" | "driver"; days?: number }) =>
  api.get<import("@/api/types").AppRatingStats>("/admin/app-rating/stats", { query: filters });

/** صورةُ شاشةِ ملاحظة — **بابٌ مُعلَنٌ لا مسارٌ تكتبه شاشة** (درسُ `photoReportBlob`): `<img src>` لا يحمل تفويضاً، فتُجلب إلى
 *  `blob:` بالجلسة. **ومن يفتحها يغلقها.** */
export async function feedbackScreenshotBlob(feedbackId: string): Promise<string> {
  const answer = await fetch(`${API_URL}/admin/feedback/${feedbackId}/screenshot`, {
    headers: { Authorization: `Bearer ${tokens.access() ?? ""}` },
  });
  if (!answer.ok) throw new Error("تعذّر فتح صورة الشاشة");
  return URL.createObjectURL(await answer.blob());
}


// ---------------------------------------------- حدودُ خريطة الراكب (2026-08-22)

export const listMapSettings = () =>
  api.get<MapSetting[]>("/admin/settings/map");

export const updateMapSettings = (
  country: CountryCode,
  payload: { nearby_radius_km?: number; nearby_max_count?: number; pickup_suggest_enabled?: boolean },
) => api.patch<MapSetting>(`/admin/settings/map/${country}`, payload);


// ───────────────────────────────── مركباتُ الكراج والمتجر (2026-08-22)

/** حذفُ مركبةٍ **لا يملكها أحد** (§39٫٤) — ومنهم من دفع ثمنَها. */
export const deleteVehicleSkin = (skinId: string) =>
  api.del<void>(`/admin/vehicle-skins/${skinId}`);

export const listVehicleSkins = () =>
  api.get<AdminSkin[]>("/admin/vehicle-skins");

/** الرسوماتُ المشحونةُ مع الخلفية — **منتقٍ بدل رفعٍ يدويّ**. */
export const listSkinAssets = () =>
  api.get<BundledSkinAsset[]>("/admin/vehicle-skins/assets");

/** **مجموعٌ في الخلفية** (§14): جمعُ صفحةٍ مقصوصةٍ في المتصفح يُخرج رقماً
 *  عنوانُه «الإيرادُ الكلي» وقيمتُه «إيرادُ ما ظهر». */
export const getSkinStats = () =>
  api.get<SkinStats>("/admin/vehicle-skins/stats");

/** سجلُّ مشتريات المركبات — **مجاميعُه محسوبةٌ في الخلفية** ولا تُجمع هنا. */
export const listSkinPurchases = (params: {
  limit?: number;
  offset?: number;
  skin_id?: string;
  q?: string;
  country_code?: CountryCode;
}) =>
  api.get<SkinPurchases>(
    `/admin/vehicle-skins/purchases?${new URLSearchParams(
      Object.entries(params).flatMap(([key, value]) =>
        value === undefined ? [] : [[key, String(value)]],
      ),
    ).toString()}`,
  );

export const createVehicleSkin = (payload: Record<string, unknown>) =>
  api.post<AdminSkin>("/admin/vehicle-skins", payload);

export const updateVehicleSkin = (
  skinId: string,
  payload: Record<string, unknown>,
) => api.patch<AdminSkin>(`/admin/vehicle-skins/${skinId}`, payload);

/** **سعرُ مجموعةٍ كاملةٍ دفعةً واحدة، أو إخفاؤها وإظهارُها** (ملاحظةُ المالك ١٧/١٢، البند ٥) — دولةٌ واحدةٌ والدولُ الأخرى لا تُمسّ */
export const bulkVehicleSkins = (payload: {
  skin_ids: string[];
  country_code?: string;
  price?: string;
  clear_price?: boolean;
  retired_from_store?: boolean;
}) => api.post<{ updated: number }>("/admin/vehicle-skins/bulk", payload);

/** **تجربةٌ جافّةٌ بنفس السلسلة** — تُعالَج الرسمةُ ولا يُكتب صفٌّ ولا ملفّ.
 *
 * ولا تحتاج مُعرَّفَ مركبة، فتُعاين **قبل** أن تُنشأ.
 */
export const previewSkinArtwork = (file: File, options?: UploadOptions) =>
  upload<SkinArtworkPreview>(
    "/admin/vehicle-skins/artwork/preview",
    file,
    options,
  );

/** `PUT` لأن العمليةَ **إحلال** — والخانةُ صريحةٌ لأن للمركبة **شكلين**.
 *
 * **وهذا السطرُ كان يقول عكسَ ما يقول اليوم** (صُحّح 2026-08-23): كان مكتوباً
 * «للمركبة رسمةٌ واحدة لا رسمتان»، **وكان صحيحاً ثم صار خطأً** — قرارُ §28
 * جعل لكلِّ مركبةٍ مجسّماً للمتجر وعلويّةً للخريطة، والخلفيةُ نقلت البابَ إلى
 * `…/artwork/{slot}`. **وظلَّ النداءُ على المسار القديم فكان يردّ ٤٠٤** —
 * أمسكه `check:contract` وأوقف بناءَ اللوحة.
 *
 * **ونصفُ قرار المالك (أ) وحدَه هو المبنيُّ هنا**: النداءُ صار صحيحاً.
 * **ولم تُبنَ حالةُ «خانةٌ فارغة» صريحةً** — فمن رفع للمتجر تبقى علويّتُه
 * فارغةً بلا سطرٍ يقولها، وهو بندٌ مسجَّلٌ لا منجَز. */
export const uploadSkinArtwork = (
  skinId: string,
  slot: "store" | "map",
  file: File,
  options?: UploadOptions,
) =>
  upload<AdminSkin>(
    `/admin/vehicle-skins/${skinId}/artwork/${slot}`,
    file,
    options,
  );

export const attachSkinAsset = (skinId: string, assetKey: string) =>
  api.put<AdminSkin>(`/admin/vehicle-skins/${skinId}/asset/${assetKey}`);

// ── هدايا التأثيرات والسيارات (أمرُ المالك ١٧/١٢ «ثالثاً») — بصلاحيّة `cosmetic_gifts.grant`، بلا مال ──

/** كم كابتناً تصله الهديّةُ قبل الضغط — والمجموعاتُ تستثني حساباتِ التجربة */
export const previewCosmeticGift = (payload: CosmeticGiftAudience, skinId?: string) =>
  api.post<CosmeticGiftPreview>("/admin/cosmetic-gifts/preview", payload, { query: { skin_id: skinId } });
export const createCosmeticGift = (payload: CosmeticGiftIn) => api.post<CosmeticGift>("/admin/cosmetic-gifts", payload);
export const listCosmeticGifts = () => api.get<CosmeticGiftList>("/admin/cosmetic-gifts", { query: { limit: 50 } });

/** رسمةُ المركبة — **بمفتاح الجلسة ثم `blob:`**، كصورةِ الوثيقة بالضبط.
 *
 * و`<img src>` لا يحمل ترويسةَ `Authorization`، والبابُ إداريٌّ يتحقّق من
 * الدور. **ومن يفتحها يغلقها** (`URL.revokeObjectURL`).
 */
export async function skinArtworkBlob(
  skinId: string,
  slot: "store" | "map",
): Promise<string> {
  const answer = await fetch(
    `${API_URL}/admin/vehicle-skins/${skinId}/artwork/${slot}`,
    { headers: { Authorization: `Bearer ${tokens.access() ?? ""}` } },
  );
  if (!answer.ok) throw new Error("تعذّر فتح رسمة المركبة");
  return URL.createObjectURL(await answer.blob());
}

/** صورةُ بلاغٍ عن راكب — **بابٌ مُعلَنٌ لا مسارٌ تكتبه شاشة** (2026-08-23).
 *
 * كان `PhotoReports.tsx` يبني `${API_URL}/admin/photo-reports/…` بيده ويطرقه
 * بـ`fetch` — **فيقفز فوق `check:contract`**: الحارسُ يقرأ `api.*` و`upload`،
 * ومن كتب مسارَه بيده لا يراه. **والحارسُ يحرس البابَ ولا يرى من قفز السور.**
 *
 * و`<img src>` لا يحمل `Authorization` والبابُ إداريّ، فالجلبُ إلى `blob`
 * ضرورةٌ لا اختيار — **وموضعُها هنا لا في شاشة**. **ومن يفتحها يغلقها.**
 */
export async function photoReportBlob(reportId: string): Promise<string> {
  const answer = await fetch(`${API_URL}/admin/photo-reports/${reportId}/photo`, {
    headers: { Authorization: `Bearer ${tokens.access() ?? ""}` },
  });
  if (!answer.ok) throw new Error("تعذّر فتح الصورة المُبلَّغ عنها");
  return URL.createObjectURL(await answer.blob());
}

// ---------------------------------------------- محادثاتُ الرحلات ومكالماتُها (SPEC §٦٦)

/** **محادثةُ رحلة** — بصلاحية `trip_chats.read` وحدَها، **وكلُّ فتحٍ سطرٌ في التدقيق باسم من فتح** — فلا تُطلب إلا حين يُفتح
 *  تبويبُها، ولا تُعلَّم مقروءةً لطرفيها. */
export const getRideChat = (rideId: string) => api.get<AdminChatThread>(`/admin/rides/${rideId}/chat`);

/** **«غرفُ المحادثة»** (بندُ اللوحة ٧) — ما فيه بلاغٌ مفتوحٌ أوّلاً ثمّ الأحدث، بلا نصوص، وكلُّ فتحٍ يُدقَّق في الخادم. */
export const listChatRooms = (filters: {
  country_code?: CountryCode;
  q?: string;
  only_reported?: boolean;
  limit?: number;
  offset?: number;
}) => api.get<AdminChatRoom[]>("/admin/chat-rooms", { query: filters });

/** «الرسائلُ المبلَّغُ عنها» — المفتوحُ أوّلاً، **وفتحُ القائمة يُدقَّق** (فيها نصوصُ محادثات). */
export const listChatReports = (filters: {
  status?: ChatReportStatus;
  country_code?: CountryCode;
  limit?: number;
  offset?: number;
}) => api.get<AdminChatReport[]>("/admin/chat-reports", { query: filters });

/** «عولج» بسطرٍ اختياريّ — مرّةً واحدة، **ومعه يبدأ عدّادُ حذف المحادثة**. */
export const handleChatReport = (reportId: string, note: string) =>
  api.post<AdminChatReport>(`/admin/chat-reports/${reportId}/handle`, { note });

/** سجلُّ مكالمات رحلةٍ — بياناتٌ وصفيّةٌ بقراءة القوائم، **ولا صوتَ فيه**. */
export const listRideCalls = (rideId: string) => api.get<AdminCall[]>(`/admin/rides/${rideId}/calls`);

/** **الاستماعُ إلى تسجيل مكالمة** — بصلاحية `call_recordings.listen` وحدَها، **والسطرُ في التدقيق يُكتب قبل أن يُبثّ الملف**.
 *
 *  و`<audio src>` لا يحمل `Authorization` والبابُ إداريّ، **فالجلبُ إلى `blob` ضرورةٌ لا اختيار** — كصور الوثائق. **ومن يفتحها
 *  يغلقها** (`URL.revokeObjectURL`). **ونصُّ رفض الخادم يُعاد كما هو** — «لا صلاحية» غيرُ «انتهت مدّةُ التسجيل». */
export async function callRecordingBlob(callId: string): Promise<string> {
  const answer = await fetch(`${API_URL}/admin/calls/${callId}/recording`, {
    headers: { Authorization: `Bearer ${tokens.access() ?? ""}` },
  });
  if (!answer.ok) {
    const body = (await answer.json().catch(() => ({}))) as { message?: unknown };
    throw new Error(typeof body.message === "string" ? body.message : "تعذّر فتح التسجيل");
  }
  return URL.createObjectURL(await answer.blob());
}

/** **حذفُ تسجيل مكالمةٍ قبل موعده** — بصلاحية الاستماع نفسِها **وسببٍ مكتوب** يُحفظ في سطر التدقيق (SPEC §٧١-ب/٧).
 *  والملفُّ يُمحى من القرص، **وسطرُ المكالمة يبقى**. */
export const eraseCallRecording = (callId: string, reason: string) =>
  api.post<void>(`/admin/calls/${callId}/recording/erase`, { reason });

/** عنوانُ تنزيل نسخةٍ احتياطية — **يُبنى هنا ويُفتح هناك**.
 *
 * التنزيلُ ملاحةُ متصفّحٍ لا نداءُ `api` (المتصفّحُ هو من يحفظ الملفّ)، فلا
 * سبيلَ إلى `api.get`. **لكنّ المسارَ يبقى مُعلَناً في هذه الطبقة** كي يراه
 * `check:contract` — فالفرقُ بين «لا يمرّ بـ`api`» و«لا يُعرَف أنه موجود».
 */
export const backupDownloadUrl = (token: string) =>
  `${API_URL}/admin/backups/download/${token}`;

// ------------------------------- مطالباتُ كليك اليدوية (اشتراكات الكباتن)
//
// **التحصيلُ خطوةٌ واحدةٌ يقرأها الاشتراك**: «تأكيد الدفع» يملؤها المشرفُ اليوم
// بيده، ويملؤها القابضُ غداً بإشعاره — **وما بعدها لا يعرف مَن ملأها**.

export const listCliqClaims = (country?: CountryCode) =>
  api.get<CliqClaim[]>("/admin/cliq-claims", { query: { country } });

/** **المبلغُ مبلغُ المشرف** — ودونَ الثمن **لا تفعيل**، والمطالبةُ تبقى بفرقها. */
export const confirmCliqClaim = (id: string, amount: string) =>
  api.post<CliqClaim>(`/admin/cliq-claims/${id}/confirm`, { amount });

/** **من ضغط «تمّ الدفع» وينتظر** — صفحةُ المدفوعات تقرأ هذا الباب.
 *
 * **وهي غيرُ `listCliqClaims`**: تلك تعرض **كلَّ من فتح الشاشة**، وهذه **من
 * قال إنه حوّل**. ومن فتح ونسي لا ينتظر شيئاً.
 */
export const listDeclaredClaims = (country?: CountryCode) =>
  api.get<CliqClaim[]>("/admin/cliq-claims/declared", { query: { country } });

/** **رفضٌ بسببٍ مكتوبٍ يُعرض على صاحبه** — و«مرفوض» وحدَها تُنتج مكالمةَ دعم. */
export const rejectCliqClaim = (id: string, reason: string) =>
  api.post<CliqClaim>(`/admin/cliq-claims/${id}/reject`, { reason });

/** مستحقّاتُ الكباتن — **والمتبقّي `amount - collected` يُقرأ من العمودين**.
 *
 * **و`driver_id` للملفِّ الشخصيّ** (§37) — كالسلف.
 */
export const listDriverDebts = (
  status?: string,
  q?: string,
  driverId?: string,
) =>
  api.get<DriverDebtRow[]>("/admin/drivers/debts", {
    query: { status, q, driver_id: driverId },
  });

/** مطالباتُ السداد المعلّقة — ما ينتظر عينَ مشرف. */
export const listDebtClaims = () =>
  api.get<DebtClaimRow[]>("/admin/drivers/debts/claims");

/** **ما وصل فعلاً** لا ما فُتحت به المطالبة — والناقصُ يُقبل ويُنقص. */
export const confirmDebtClaim = (id: string, credited: string) =>
  api.post<DebtClaimRow>(`/admin/drivers/debts/claims/${id}/confirm`, {
    credited,
  });

/** شطبُ مستحقٍّ بقرارٍ مسجَّل — والسببُ مطلوبٌ لا اختياري. */
export const writeOffDebt = (id: string, reason: string) =>
  api.post<DriverDebtRow>(`/admin/drivers/debts/${id}/writeoff`, { reason });

/** **«تفاوض» لكلِّ سوق** (SPEC §٩٢-ب) — **والغائبُ مطفأ** ولا صفَّ له. */
export const listNegotiationSettings = () => api.get<NegotiationSetting[]>("/admin/settings/negotiation");

/** **يسري على الطلب التالي** — رحلةٌ في بحثها تُكمل بما بدأت به. والفئاتُ بمفاتيحها في السوق، و`null` يُفرغ الاختياريَّ وحدَه. */
export const updateNegotiationSettings = (
  country: CountryCode,
  payload: Partial<Omit<NegotiationSetting, "country_code">>,
) => api.patch<NegotiationSetting>(`/admin/settings/negotiation/${country}`, payload);

/** قواعدُ التوزيع لكل سوق — **والغائبُ يعمل بالافتراضيّ ولا صفَّ له**. */
export const listDispatchSettings = () =>
  api.get<DispatchSetting[]>("/admin/settings/dispatch");

/** **ولا تمسّ رحلةً جارية**: القواعدُ تُقرأ مرّةً عند بدء توزيعها. */
export const updateDispatchSettings = (
  country: CountryCode,
  payload: Partial<Omit<DispatchSetting, "country_code">>,
) => api.patch<DispatchSetting>(`/admin/settings/dispatch/${country}`, payload);

/** **إعداداتُ بثّ موقع الكبتن** (§٧٥-ج) — عامّةٌ لكلِّ الدول، ومعها ما يعمل الآن وسجلُّ التغييرات. */
export const getBroadcastSettings = () => api.get<BroadcastSettings>("/admin/settings/broadcast");

export const updateBroadcastSettings = (payload: Partial<Omit<BroadcastSettings, "live" | "changes" | "updated_at">>) =>
  api.patch<BroadcastSettings>("/admin/settings/broadcast", payload);

/** **المتّصلون الآن في كلِّ الدول، وعتبتا الإنذار** (§٧٦/٢) — ما تعرضه «نظرة عامة». */
export const getCapacity = () => api.get<Capacity>("/admin/stats/capacity");

// ── بلاطاتُ الخدمات واللافتات — **تُدار من هنا بلا نشر** (الترحيلة `0063`)

export const listServiceTiles = (country?: CountryCode) =>
  api.get<ServiceTileRow[]>("/admin/settings/service-tiles", {
    query: { country },
  });

export const createServiceTile = (payload: Partial<ServiceTileRow>) =>
  api.post<ServiceTileRow>("/admin/settings/service-tiles", payload);

export const updateServiceTile = (
  id: string,
  payload: Partial<ServiceTileRow>,
) => api.patch<ServiceTileRow>(`/admin/settings/service-tiles/${id}`, payload);

export const listPromoBanners = (country?: CountryCode) =>
  api.get<PromoBannerRow[]>("/admin/settings/promo-banners", {
    query: { country },
  });

export const createPromoBanner = (payload: Partial<PromoBannerRow>) =>
  api.post<PromoBannerRow>("/admin/settings/promo-banners", payload);

export const updatePromoBanner = (
  id: string,
  payload: Partial<PromoBannerRow>,
) => api.patch<PromoBannerRow>(`/admin/settings/promo-banners/${id}`, payload);

/** **قائمةُ الأيقونات المقرَّرة — تُقرأ ولا تُنسخ** (قرارُ المالك 2026-08-31).
 *
 * **ولا نسخةٌ ثانيةٌ تُكتب هنا**: نسختان تفترقان بحرفٍ يوماً، **فيعرض
 * المنتقي ما يرفضه الباب** — والمشرفُ يختار من قائمةٍ ثم يُمنع ولا يفهم لمَ.
 */
export const listServiceIcons = () =>
  api.get<string[]>("/admin/settings/service-icons");

/** **المقاصدُ المبنيّةُ ومن يراها** — والأدوارُ جزءُ الجواب لا زينة.
 *
 * `/account/bookings` مبنيٌّ **عند الراكب وحدَه**، **وبلاطةُ كبتنٍ تشير إليه
 * تقع على `path="*"`** — فاللوحةُ تعرض لكلِّ جمهورٍ ما يصلح له، **ولا تكتب
 * القائمةَ بيدها**.
 */
export const listServiceDestinations = () =>
  api.get<Record<string, string[]>>("/admin/settings/service-destinations");

/** **المسوّدةُ وحدَها تُحذف** — وما عُرض مرّةً يُخفى.
 *
 * **والزرُّ يُرسم معطَّلاً بعلّته** لا يُرسم ثم يرتدّ: زرٌّ يعمل ثم يرتدّ
 * يعلّم المشرفَ أن يعيد المحاولة، ومعطَّلٌ يقول لمَ يعلّمه أن يُخفي بدلَه.
 */
export const deleteServiceTile = (id: string) =>
  api.del<void>(`/admin/settings/service-tiles/${id}`);

export const deletePromoBanner = (id: string) =>
  api.del<void>(`/admin/settings/promo-banners/${id}`);

// ── المرافقُ الحيويّة ورسمُ المطار (§٦٣-ج/٢) — **ولا بابَ حذفٍ لها بقصد**: المرفقُ يُطفأ ولا يُمحى

/** مرافقُ السوق **بما فيها المطفأة** — فالمشرفُ يرى ما أطفأه. */
/** **أماكنُ السوق بما فيها المخفيّة** — فالمشرفُ يرى ما أخفاه (SPEC §٧١-د/١٤). */
export const listMapPlaces = (country: CountryCode) =>
  api.get<MapPlace[]>("/admin/map-places", { query: { country } });

/** **بحثُ اللوحة بالخدمة التي يبحث بها الراكب** (أماكنُ TAXO ثمّ البياناتُ المفتوحة ثمّ Mapbox) — بدولة الشاشة. يملأ موقعَ مكانٍ جديد. */
export const searchPanelPlaces = (country: CountryCode, q: string) =>
  api.get<PanelPlaceSearch>("/admin/map-places/search", { query: { country, q } });

export const createMapPlace = (payload: {
  country_code: CountryCode;
  name_ar: string;
  name_en: string | null;
  category: MapPlaceCategory;
  lat: number;
  lng: number;
  is_hidden: boolean;
  aliases?: string[];
}) => api.post<MapPlace>("/admin/map-places", payload);

/** **ما تغيّر وحدَه** — والتدقيقُ يقول ما تغيّر قبلاً وبعداً. */
export const updateMapPlace = (
  placeId: string,
  payload: Partial<{
    name_ar: string;
    name_en: string | null;
    category: MapPlaceCategory;
    lat: number;
    lng: number;
    is_hidden: boolean;
    aliases: string[];
  }>,
) => api.patch<MapPlace>(`/admin/map-places/${placeId}`, payload);

// ── «أماكن بلا اسم عربي» (SPEC §١٠٩-ب) — القائمةُ من بناء الخريطة، والاسمُ يكتبه المشرف ويُختم في التدقيق

export const listMissingArabicPlaces = (country: CountryCode, city: string, offset: number, limit: number, cat = "") =>
  api.get<MissingArabicPage>("/admin/map-names/missing", { query: { country, city, cat, offset, limit } });

export const listMapNameFixes = (country: CountryCode) =>
  api.get<MapNameFix[]>("/admin/map-names/fixes", { query: { country } });

export const putMapName = (
  okey: string,
  payload: { country_code: CountryCode; name_ar: string; original_name: string; city: string },
) => api.put<MapNameFix>(`/admin/map-names/${encodeURIComponent(okey)}`, payload);

export const deleteMapName = (okey: string) => api.del<void>(`/admin/map-names/${encodeURIComponent(okey)}`);

export const listFacilities = (country: CountryCode) =>
  api.get<Facility[]>("/admin/facilities", { query: { country } });

/** **المضلّعُ بلا إغلاق**: ثلاثُ نقاطٍ فأكثر بترتيب GeoJSON، **والخلفيةُ تُغلق الحلقة** وترفض المتقاطعَ باسمه. */
export const createFacility = (payload: {
  country_code: CountryCode;
  name: string;
  area: LngLat[];
  /** نصُّ مالٍ كما كُتب — لا `Number` (§14) */
  fee: string;
  is_active: boolean;
}) => api.post<Facility>("/admin/facilities", payload);

/** تعديلٌ جزئيّ — **ما تغيّر وحدَه**، والإطفاءُ منه (`is_active: false`) لا حذف. */
export const updateFacility = (
  facilityId: string,
  payload: Partial<{
    name: string;
    area: LngLat[];
    fee: string;
    is_active: boolean;
  }>,
) => api.patch<Facility>(`/admin/facilities/${facilityId}`, payload);

// ── بين المدن (§٦٣-ج/٧) — المساراتُ وتصاريحُ الكباتن. **ولا بابَ حذفٍ لأيٍّ منهما بقصد**: المسارُ يُطفأ، والتصريحُ يُسحب

/** مساراتُ السوق **بما فيها المطفأة** — فالمشرفُ يرى ما أطفأه. */
export const listIntercityRoutes = (country: CountryCode) =>
  api.get<IntercityRoute[]>("/admin/intercity/routes", { query: { country } });

/** **مسارٌ جديد** — المدينتان ونقطتا التجمّع بإحداثيّاتهما، **والسعران نصّاً كما كُتبا** (§14). ورفضُ الحدود ٤٢٢ بنصّه. */
export const createIntercityRoute = (payload: {
  country_code: CountryCode;
  from_city: string;
  to_city: string;
  from_lat: number;
  from_lng: number;
  from_point: string;
  to_lat: number;
  to_lng: number;
  to_point: string;
  price_car: string;
  price_seat: string;
  is_active: boolean;
}) => api.post<IntercityRoute>("/admin/intercity/routes", payload);

/** تعديلٌ جزئيّ — **ما تغيّر وحدَه**: اسما النقطتين والسعران والإطفاء (`RoutePatch`). **والمدينتان والإحداثيّاتُ لا تُعدَّل**: مسارٌ
 *  آخرُ يُضاف، فلا تُقرأ رحلاتٌ أُعلنت عليه أمسِ رحلاتٍ إلى مدينةٍ أخرى. */
export const updateIntercityRoute = (
  routeId: string,
  payload: Partial<{
    from_point: string;
    to_point: string;
    price_car: string;
    price_seat: string;
    is_active: boolean;
  }>,
) => api.patch<IntercityRoute>(`/admin/intercity/routes/${routeId}`, payload);

/** **ساعاتُ عمل الكبتن** (§٦٢-ج/٣٧) — ثلاثون يوماً وما جُمع شهرياً، **والمجاميعُ من الخلفية**. ولا موقع. */
export const getDriverActivity = (driverId: string) =>
  api.get<DriverActivity>(`/admin/drivers/${driverId}/activity`);

/** **تصاريحُ كبتن** — السارية والمسحوبة والمنتهية، الأحدثُ أوّلاً. */
export const listIntercityPermits = (driverId: string) =>
  api.get<IntercityPermit[]>("/admin/intercity/permits", { query: { driver_id: driverId } });

/** **منحُ التصريح بعد فحص المركبة** — **والشروطُ تُفحص هناك لا هنا**: مركبةٌ ٢٠١٥ فأحدث، أربعةُ مقاعدَ على الأقل، تأمينٌ سارٍ —
 *  ورفضُها ٤٢٢ بنصّها يُقال كما هو. */
export const grantIntercityPermit = (
  driverId: string,
  payload: { vehicle_id: string; seats: number; insurance_expires_on: string },
) => api.post<IntercityPermit>(`/admin/intercity/drivers/${driverId}/permit`, payload);

/** **سحبُ التصريح** — يُختم وقتُه ولا يُحذف الصفّ؛ ورحلاتُه المعلَنةُ قبله قائمة. */
export const revokeIntercityPermit = (permitId: string) =>
  api.post<IntercityPermit>(`/admin/intercity/permits/${permitId}/revoke`);

/** **صورةُ اللافتة — تُرفع وتُخزَّن ويخدمها باب** (الترحيلة `0064`).
 *
 * **والأربعةُ تُبنى معاً**: العمودُ والرفعُ والبابُ والعرض — **وواحدٌ ناقصاً
 * يعيد عطبَ الصورة المكسورة** الذي نُزع له العمودُ في 2026-08-30.
 */
export const uploadBannerImage = (id: string, file: File) =>
  upload<PromoBannerRow>(`/admin/settings/promo-banners/${id}/image`, file);

export const deleteBannerImage = (id: string) =>
  api.del<PromoBannerRow>(`/admin/settings/promo-banners/${id}/image`);

/** **بايتاتٌ أو ٤٠٤** — ولا حقلَ يقول «لها صورة».
 *
 * `<img>` لا يحمل ترويسةً، فتُجلب بالمفتاح وتُعرض من `blob:` — **ومن يفتحها
 * يغلقها**. وهي نسخةُ `driverDocumentBlob` على بابٍ آخر.
 *
 * **وبابُ اللوحة لا بابُ التطبيق**: الثاني يشترط سوقَ صاحبِ الحساب،
 * **والمشرفُ يهيّئ سوقاً قبل أن يُفتح** فيقرأ سوقاً ليس سوقَه.
 */
export async function bannerImageBlob(id: string): Promise<string> {
  const answer = await fetch(
    `${API_URL}/admin/settings/promo-banners/${id}/image`,
    { headers: { Authorization: `Bearer ${tokens.access() ?? ""}` } },
  );
  if (!answer.ok) throw new Error("لا صورة");
  return URL.createObjectURL(await answer.blob());
}


// ── حملةُ تأكيد الأرقام — **تُبنى ولا تُطلق** (قرارُ المالك 2026-08-31)
//
// **ولا بابَ تجميدٍ ولا فكّ**: التجمّدُ والاستئنافُ آليّان حين تسقط قناةُ
// السوق وتعود، **وفكُّ إيقافِ الحساب بتأكيد الرقم وحدَه** — وزرٌّ يفكّ بلا
// تأكيدٍ يُفرِّغ الحملةَ من معناها.

export const listVerificationCampaigns = () =>
  api.get<VerificationCampaignRow[]>("/admin/verification-campaigns");

export const createVerificationCampaign = (
  payload: { country_code: CountryCode; deadline_days: number },
) => api.post<VerificationCampaignRow>("/admin/verification-campaigns", payload);

/** **الإطلاقُ ضغطةُ المالك** — ولا تُرسل رسالةٌ واحدةٌ قبلها. */
export const startVerificationCampaign = (id: string) =>
  api.post<VerificationCampaignRow>(
    `/admin/verification-campaigns/${id}/start`,
  );

export const cancelVerificationCampaign = (id: string) =>
  api.post<VerificationCampaignRow>(
    `/admin/verification-campaigns/${id}/cancel`,
  );

// ------------------------------------------------------- سجلُّ الإصدارات

/** سجلُّ الإصدارات — **والحاكمُ منها مُعلَّمٌ من الخلفية** (البند ٨، §43). */
export const listReleases = (app?: ClientApp) =>
  api.get<AppRelease[]>("/admin/releases", {
    query: app ? { app } : undefined,
  });

/** **و`confirm_min_supported_build` هو الإذنُ الثاني** — يُرسل حين يرتفع
 *  الحدُّ، والخلفيةُ ترفض بدونه. وورقةُ الشاشة هي الأولى. */
export const createRelease = (body: {
  app: ClientApp;
  platform: ReleasePlatform;
  build: number;
  min_supported_build: number;
  download_url: string;
  release_notes: string;
  reminder_hours: number;
  open_map_min_build: number | null;
  confirm_min_supported_build?: number;
  country_min_builds?: Record<string, number>;
  confirm_country_min_builds?: Record<string, number>;
}) => api.post<AppRelease>("/admin/releases", body);

export const updateRelease = (
  releaseId: string,
  body: {
    app: ClientApp;
    platform: ReleasePlatform;
    build: number;
    min_supported_build: number;
    download_url: string;
    release_notes: string;
    reminder_hours: number;
    open_map_min_build: number | null;
    confirm_min_supported_build?: number;
    country_min_builds?: Record<string, number>;
    confirm_country_min_builds?: Record<string, number>;
  },
) => api.put<AppRelease>(`/admin/releases/${releaseId}`, body);

export const deleteRelease = (releaseId: string) =>
  api.del<void>(`/admin/releases/${releaseId}`);

// ------------------------------------------------- بوّابةُ التحديث (البند ٨)

/** ماذا يفعل التطبيقُ عند الإقلاع — **بابٌ عامٌّ بلا جلسة** (§43).
 *
 * **و`anonymous`ٌ بقصد**: يُسأل **قبل الدخول**، ومن حزمتُه دون الحدِّ لا يصل
 * شاشةَ الدخول أصلاً. **ولا يقرأ شيئاً عن شخص**: تطبيقٌ ورقمُ حزمة.
 *
 * **و`build` تُحذف حين لا تُعرف** — ولا يُقفل من لا نعرف نسختَه.
 */
export const getAppVersion = (
  app: "rider" | "driver" | "panel",
  build: number | null,
  platform: "android" | "ios",
  /** **المتجرُ الذي ثبّت الحزمة** (٢٠/١١ السابع) — `null` لـPlay والموقع وكلِّ غلافٍ قديم: **فلا يُرسل، والسؤالُ ما كان حرفاً**. */
  source: string | null = null,
  /** **آخرُ سوقٍ عرفه التطبيق** (SPEC §43، ٢٠٢٦-١١-٢٦) — يختار حدَّ تلك الدولة في اللوحة؛ `null` = الحدُّ العامّ. */
  country: string | null = null,
) =>
  api.get<AppVersion>("/public/app-version", {
    anonymous: true,
    query: {
      ...(build === null ? { app, platform } : { app, build, platform }),
      ...(source === null ? {} : { source }),
      ...(country === null ? {} : { country }),
    },
  });

// ------------------------------------------------ السياساتُ والشروط (البند ١٠)

export const listPolicies = (params: {
  country_code?: CountryCode;
  doc_type?: PolicyDocType;
  app?: PolicyApp;
}) => api.get<PolicyVersion[]>("/admin/policies", { query: params });

/** **نسخةٌ جديدةٌ تولد مسوّدة** — والنشرُ فعلٌ ثانٍ، فحفظٌ ينشر يجعل كلَّ
 *  تصحيحٍ إعلاناً. ولا بابَ تعديلٍ: من أراد تصحيحَ حرفٍ كتب نسخة. */
export const createPolicyVersion = (body: {
  country_code: CountryCode;
  doc_type: PolicyDocType;
  app: PolicyApp;
  body_ar: string;
  body_en?: string | null;
  body_fr?: string | null;
  requires_reconsent: boolean;
}) => api.post<PolicyVersion>("/admin/policies", body);

export const publishPolicy = (policyId: string) =>
  api.post<PolicyVersion>(`/admin/policies/${policyId}/publish`);

/** **سحبُ النشر** — فيعود السوقُ بلا وثيقةٍ قائمة، **ولا يُمحى شيء**.
 *  وحالٌ تُدخَل ولا يُخرج منها «بابٌ بلا زرّ في اتجاهٍ واحد». */
export const withdrawPolicy = (policyId: string) =>
  api.post<PolicyVersion>(`/admin/policies/${policyId}/withdraw`);

export const deletePolicyDraft = (policyId: string) =>
  api.del<void>(`/admin/policies/${policyId}`);

export const getOrgProfile = () => api.get<OrgProfile>("/admin/policies/org");

export const saveOrgProfile = (body: OrgProfile) =>
  api.put<OrgProfile>("/admin/policies/org", body);

// ------------------------------------------------------------ الموقع (§49)
//
// **بابُ كتابةٍ واحدٌ لكلِّ الحقول**: حقولُ الصفحة تُقرأ معاً وتُكتب معاً،
// **وبابٌ لكلِّ مجموعةٍ يجعل «ما الذي تغيّر؟» جواباً يُجمع من ثلاثة سجلّات**.

export const readSite = () => api.get<SiteSettings>("/admin/site");

/** **ما لم يُرسَل لا يُمسّ** — والخلفيةُ تقرأ `exclude_unset`. */
export const updateSite = (body: SiteUpdate) =>
  api.patch<SiteSettings>("/admin/site", body);

// ------------------------------------------------- تقاريرُ الأعطال (2026-09-20)

/** **بلا جلسة بقصد**: الشاشةُ التي تسقط أكثرَ من غيرها هي شاشةُ الدخول. */
export const postErrorReport = (body: ErrorReportBody) =>
  api.post<{ accepted: boolean }>("/telemetry/errors", body, {
    anonymous: true,
  });


// ------------------------------------------------ شاشةُ الأعطال (2026-09-20)

export const listErrorGroups = (
  params: {
    app?: ClientApp;
    status?: ErrorStatus;
    release?: string;
    q?: string;
    sort?: ErrorSort;
    hours?: number;
    limit?: number;
    offset?: number;
  } = {},
) => api.get<ErrorGroupRow[]>("/admin/errors", { query: params });

/** أرقامُ اللمحة — **مجموعةٌ في الخلفية**، فلا تخالف القاعدةَ عند قصِّ صفحة. */
export const getErrorSummary = () =>
  api.get<ErrorSummary>("/admin/errors/summary");

/** منحنى ما تعرضه الصفحةُ وحدَه — لا كلُّ المجموعات. */
export const getErrorTrend = (ids: string[], hours = 24) =>
  ids.length
    ? api.get<ErrorTrend[]>("/admin/errors/trend", {
        query: { ids: ids.join(","), hours },
      })
    : Promise.resolve([] as ErrorTrend[]);

/** حسمٌ جماعيّ — **وقيدُ تدقيقٍ لكلِّ مجموعةٍ لا قيدٌ للدفعة**. */
export const bulkResolveErrors = (ids: string[]) =>
  api.post<ErrorGroupRow[]>("/admin/errors/bulk/resolve", { ids });

export const bulkIgnoreErrors = (ids: string[]) =>
  api.post<ErrorGroupRow[]>("/admin/errors/bulk/ignore", { ids });

export const getErrorGroup = (id: string) =>
  api.get<ErrorGroupDetail>(`/admin/errors/${id}`);

/** `reported_only` تُظهر ما كتبه الناسُ وحدَه — وهي القراءةُ التي تستحقّ وقتاً. */
export const listErrorEvents = (id: string, reportedOnly = false) =>
  api.get<ErrorEventRow[]>(`/admin/errors/${id}/events`, {
    query: { reported_only: reportedOnly },
  });

export const resolveErrorGroup = (id: string) =>
  api.post<ErrorGroupRow>(`/admin/errors/${id}/resolve`);

export const ignoreErrorGroup = (id: string) =>
  api.post<ErrorGroupRow>(`/admin/errors/${id}/ignore`);

/** **البابُ في اتجاهه الثاني** — ولولاه لكان حسمٌ بالخطأ نهائيّاً. */
export const reopenErrorGroup = (id: string) =>
  api.post<ErrorGroupRow>(`/admin/errors/${id}/reopen`);

// ------------------------------------------- الملخّصاتُ المالية (SPEC §٦٥-د)
//
// **قراءةٌ وحدَها بصلاحيةٍ مستقلّة** (`finance.summary`) — **وكلُّ نداءٍ هنا سطرٌ في التدقيق باسم المشرف**، العرضُ والتصدير.
// **والسوقُ إلزاميٌّ في كلِّ نداء**: لا رقمَ يجمع ديناراً أردنيّاً إلى ليبيّ.

/** **المرشِّحاتُ كما يقرؤها الخادم** — والفارغُ لا يُرسل (`buildUrl` يُسقطه)، فـ«الكلّ» غيابُ المرشِّح لا قيمةٌ له. */
function financeQuery(query: FinanceQuery): Record<string, string | undefined> {
  return {
    country_code: query.country_code,
    period: query.period,
    from_date: query.period === "custom" ? query.from_date : undefined,
    to_date: query.period === "custom" ? query.to_date : undefined,
    user_type: query.user_type,
    method: query.method,
    status: query.status,
  };
}

export const getFinanceSummary = (query: FinanceQuery) =>
  api.get<FinanceSummary>("/admin/finance/summary", { query: financeQuery(query) });

/** **ما بقي لـTAXO عند وسيط البطاقات** (SPEC §٧٤-ي/٧) — ما دخل عبره، وما يقول الوسيطُ إنه عنده الآن بساعته ووضع عقده. */
export const getFinanceGateways = (country: CountryCode) =>
  api.get<FinanceGateways>("/admin/finance/summary/gateways", { query: { country_code: country } });

/** **«المستخدمون»** وراء مجموع — مرتَّبين من الأكبر، مرقَّمين بـ`limit`/`offset`. */
export const getFinanceUsers = (metric: string, query: FinanceQuery, limit: number, offset: number) =>
  api.get<FinanceUsersPage>(`/admin/finance/summary/${encodeURIComponent(metric)}/users`, {
    query: { ...financeQuery(query), limit, offset },
  });

/** **«المعاملات»** وراء مجموع — الأكبرُ قيمةً أوّلاً. */
export const getFinanceTransactions = (metric: string, query: FinanceQuery, limit: number, offset: number) =>
  api.get<FinanceTransactionsPage>(`/admin/finance/summary/${encodeURIComponent(metric)}/transactions`, {
    query: { ...financeQuery(query), limit, offset },
  });

/** **تصديرُ العرض إلى Excel** — ملفٌّ يُجلب بالمفتاح ثمّ يُحفظ (`<a download>` لا يحمل ترويسةً، كصورة الوثيقة).
 *
 * **والخطأُ بنصِّ الخادم** لا «تعذّر» عامّة: ٤٠٣ يقول أيَّ صلاحيةٍ تنقص. **والملفُّ يُحرَّر من الذاكرة بعد حفظه.** */
export async function exportFinance(query: FinanceQuery, view: FinanceView, metric?: string): Promise<void> {
  const url = new URL(`${API_URL}/admin/finance/summary/export`);
  for (const [key, value] of Object.entries({ ...financeQuery(query), view, metric })) {
    if (value !== undefined && value !== "") url.searchParams.set(key, value);
  }
  const answer = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${tokens.access() ?? ""}` },
  });
  if (!answer.ok) {
    let message = "تعذّر تصديرُ الملفّ";
    try {
      message = ((await answer.json()) as { message?: string }).message ?? message;
    } catch {
      /* ردٌّ غيرُ مقروء — الرسالةُ العامّةُ تكفي */
    }
    throw new Error(message);
  }
  const named = /filename="([^"]+)"/.exec(answer.headers.get("content-disposition") ?? "");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(await answer.blob());
  link.download = named?.[1] ?? "taxo-finance.xlsx";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);
}

// ------------------------------------------------------------ فئاتُ الرحلة (SPEC §٦٧)

export const listRideCategories = (country: CountryCode) =>
  api.get<RideCategory[]>("/admin/settings/ride-categories", { query: { country_code: country } });

export const createRideCategory = (payload: {
  country_code: CountryCode;
  key: string;
  name: string;
  icon: string;
  description: string | null;
  seats: number;
  allowed_body_types: VehicleBodyType[];
  allowed_fuels: VehicleFuel[];
  min_year: number | null;
  min_seats: number | null;
  name_fr: string | null;
  name_en: string | null;
  guidance: string | null;
  suggest_models: string[];
  serves_lower: boolean;
  required_document: DocumentType | null;
}) => api.post<RideCategory>("/admin/settings/ride-categories", payload);

export const updateRideCategory = (
  id: string,
  payload: Partial<{
    name: string;
    icon: string;
    description: string | null;
    seats: number;
    sort_order: number;
    is_active: boolean;
    allowed_body_types: VehicleBodyType[];
    allowed_fuels: VehicleFuel[];
    min_year: number | null;
    min_seats: number | null;
    name_fr: string | null;
    name_en: string | null;
    guidance: string | null;
    suggest_models: string[];
    serves_lower: boolean;
    required_document: DocumentType | null;
  }>,
) => api.patch<RideCategory>(`/admin/settings/ride-categories/${id}`, payload);

// ------------------------------------------------------------ «الفئات والتسعيرة» (أمرُ المالك ١٩/١٢)

export const getCategoryBoard = (country: CountryCode) =>
  api.get<CategoryBoard>("/admin/category-board", { query: { country_code: country } });

export const getCategoryLog = (country: CountryCode, key: string) =>
  api.get<CategoryChange[]>(`/admin/category-board/${country}/${encodeURIComponent(key)}/log`);

export const getRetireImpact = (country: CountryCode, key: string, moveTo?: string | null) =>
  api.get<RetireImpact>(`/admin/category-board/${country}/${encodeURIComponent(key)}/retire-impact`, {
    query: moveTo ? { move_to: moveTo } : {},
  });

export const retireCategory = (country: CountryCode, key: string, moveTo: string | null) =>
  api.post<CategoryChange>(`/admin/category-board/${country}/${encodeURIComponent(key)}/retire`, { move_to: moveTo });

export const restoreCategory = (country: CountryCode, key: string) =>
  api.post<CategoryChange>(`/admin/category-board/${country}/${encodeURIComponent(key)}/restore`, {});

export const getUndoImpact = (changeId: string) =>
  api.get<UndoImpact>(`/admin/category-board/changes/${changeId}/undo-impact`);

export const undoCategoryChange = (changeId: string) =>
  api.post<CategoryChange>(`/admin/category-board/changes/${changeId}/undo`, {});

export const listPendingGroups = (country: CountryCode, includeTest: boolean) =>
  api.get<PendingGroup[]>(`/admin/category-board/${country}/pending`, {
    query: includeTest ? { include_test: "true" } : {},
  });

export const decidePendingGroup = (
  country: CountryCode,
  payload: { make: string; model: string; year: number; category: string; include_test: boolean },
) => api.post<CategoryChange>(`/admin/category-board/${country}/pending/decide`, payload);

export const listCategoryAccess = (id: string) =>
  api.get<CategoryAccess[]>(`/admin/settings/ride-categories/${id}/access`);

export const setCategoryAccess = (id: string, payload: { driver_id: string; granted: boolean | null; reason: string }) =>
  api.put<CategoryAccess[]>(`/admin/settings/ride-categories/${id}/access`, payload);

export const setVehicleAttributes = (
  driverId: string,
  vehicleId: string,
  payload: { body_type: VehicleBodyType | null; fuel: VehicleFuel | null; seats: number | null },
) => api.patch<Vehicle>(`/admin/drivers/${driverId}/vehicles/${vehicleId}/attributes`, payload);

/** **قائمةُ السيّارات كما يراها التسجيل** — الظاهرةُ وحدَها (SPEC §١٤٢: «نفسُ قائمة التسجيل»). */
export const signupVehicleCatalog = () => api.get<import("@/api/types").CatalogMake[]>("/catalog/vehicles", { anonymous: true });

/** **تصحيحُ هويّة المركبة** (SPEC §١٤٢) — `dryRun` يعاين ولا يكتب؛ **والفئةُ لا تتغيّر من هنا** (تحذيرٌ وحدَه). */
export const correctVehicleIdentity = (
  driverId: string,
  vehicleId: string,
  payload: { make: string; model: string; year: number; reason?: string | null },
  dryRun = false,
) =>
  api.put<import("@/api/types").VehicleIdentityResult>(
    `/admin/drivers/${driverId}/vehicles/${vehicleId}/identity${dryRun ? "?dry_run=true" : ""}`,
    payload,
  );

/** **«تسجيل المركبة»** (SPEC §١٤٢-أ) — «حفظ» أو «حفظ واعتماد» (`approve`)؛ `vehicle_id` فارغٌ ينشئ مركبة، و`category` فارغةٌ لا تمسّها. */
export const registerDriverVehicle = (
  driverId: string,
  payload: {
    vehicle_id: string | null;
    make: string;
    model: string;
    year: number;
    color: string;
    plate_number: string;
    category: import("@/api/types").VehicleCategory | null;
    approve: boolean;
    reason?: string | null;
  },
) => api.put<import("@/api/types").VehicleRegistrationResult>(`/admin/drivers/${driverId}/vehicle-registration`, payload);

/** **«اطلب صورةً أوضح»** — إشعارٌ يسمّي الوثائقَ وزرُّه يفتح شاشةَ الرفع؛ لا يغيّر حالَ وثيقة. */
export const requestClearDocuments = (driverId: string, docTypes: import("@/api/types").DocumentType[]) =>
  api.post<{ sent: boolean; doc_types: import("@/api/types").DocumentType[] }>(`/admin/drivers/${driverId}/documents/request-clear`, {
    doc_types: docTypes,
  });

/** **الفئةُ المقترحة** من الطراز والسنة وإرشادِ الفئتين (§٩١-ب/٥) — اقتراحٌ يؤكّده المشرف. */
export const getCategorySuggestion = (driverId: string, vehicleId: string) =>
  api.get<CategorySuggestion>(`/admin/drivers/${driverId}/vehicles/${vehicleId}/category-suggestion`);

/** **المشرفُ يعيّن فئةَ المركبة ويؤكّدها** — والكبتنُ يراها قراءةً؛ ويسري على التوزيع من اتصاله التالي. */
export const setVehicleCategory = (
  driverId: string,
  vehicleId: string,
  payload: { category: VehicleCategory; reason: string | null; apply_to_model?: boolean },
) => api.put<Vehicle>(`/admin/drivers/${driverId}/vehicles/${vehicleId}/category`, payload);

/** **«بحاجة لمراجعة الفئة»** — كلُّ مركبةٍ فئتُها مؤقّتة في السوق. */
export const listCategoryReview = (country: CountryCode) =>
  api.get<CategoryReviewRow[]>("/admin/vehicles/category-review", { query: { country_code: country } });

// ------------------------------------------------------------ نظامُ الدفع الجديد (SPEC §٧٣-هـ المرحلة ١)

export const listPayMethods = (country: CountryCode) =>
  api.get<AdminPayMethod[]>("/admin/payment-methods", { query: { country } });

/** **إنشاءُ طريقة** — `settings.write`؛ وطريقةُ تحويلٍ مفعَّلةٌ بلا رقمٍ ولا رمزٍ تُرفض في الخادم. */
export const createPayMethod = (
  body: AdminPayMethodInput & {
    country_code: CountryCode;
    kind: PaymentProviderKind;
    code: string;
    /** **الوسيطُ الآليّ** (المرحلة ٣) — `null` لطريقةٍ يدويّة، ولا يتغيّر بعد الإنشاء */
    integration: "chargily" | "sofizpay" | null;
  },
) => api.post<AdminPayMethod>("/admin/payment-methods", body);

/** **الدفعُ بالبطاقة المصرفية** (NOWPayments، ٢٠٢٦-١١-١١) — المفاتيحُ بالدولة، وحالُ العقد، والحدود، والدفعات. */
export const getCardPay = () => api.get<CardPayOverview>("/admin/card-pay");

/** **الحدّان والسقفُ والسعر** — النموذجُ كاملاً، و`null` «بلا حدّ» أو «الأصل». */
export const saveCardPayLimits = (body: CardPayLimits) => api.put<CardPayOverview>("/admin/card-pay/limits", body);

/** **ما يقوله NOWPayments الآن عن دفعة** — الحالُ وما دُفع وما وصل. */
export const getCardPayLive = (requestId: string) =>
  api.get<CardPayLive>(`/admin/card-pay/payments/${requestId}/live`);

/** **الدفعُ بالبطاقة عبر Whop** (٢٠٢٦-١١-١٣) — المفاتيحُ الثلاثةُ للأردن، وحالُ العقد، والطريقتان بحدّيهما، والدفعات. */
export const getWhopPay = () => api.get<WhopOverview>("/admin/whop");

/** **ما يقوله Whop الآن عن دفعة** — محاولاتُها بحالها. */
export const getWhopPayLive = (requestId: string) => api.get<WhopLive>(`/admin/whop/payments/${requestId}/live`);

/** **حدّا الدفعة الواحدة لطريقةٍ من طريقتَي Whop** — بالدينار، و`null` بلا حدّ. */
export const saveWhopLimits = (methodId: string, body: { min_amount: string | null; max_amount: string | null }) =>
  api.put<WhopMethod>(`/admin/whop/methods/${methodId}/limits`, body);

/** **ما تغيّر وحدَه** — ويُدقَّق كلُّ تغييرٍ بقبله وبعده في الخادم (رقمُ الحساب أوّلُها). */
export const updatePayMethod = (id: string, body: Partial<AdminPayMethodInput>) =>
  api.patch<AdminPayMethod>(`/admin/payment-methods/${id}`, body);

/** **إخفاءُ طريقةٍ بسببٍ مكتوب** (SPEC §٨٧/١) — المالكُ وحدَه؛ فلا يعيدها غيرُه. */
export const hidePayMethod = (id: string, reason: string) =>
  api.post<AdminPayMethod>(`/admin/payment-methods/${id}/hide`, { reason });

/** **«إعادة التشغيل»** — المالكُ وحدَه، بسببٍ ووقت. */
export const restorePayMethod = (id: string, reason: string) =>
  api.post<AdminPayMethod>(`/admin/payment-methods/${id}/restore`, { reason });

/** **صحّةُ طرق الدفع** — نسبةُ النجاح لليوم والأسبوع والشهر، والحالُ الآن. */
export const getPaymentHealth = (country: CountryCode) =>
  api.get<PaymentHealth>("/admin/payment-health", { query: { country } });

export const listReconciliations = (country: CountryCode) =>
  api.get<GatewayReconciliation[]>("/admin/payment-health/reconciliations", { query: { country } });

/** **«طابِق الآن»** — المالكُ وحدَه؛ تقريرٌ لا يكتب في الدفتر. */
export const runReconciliation = () => api.post<GatewayReconciliation[]>("/admin/payment-health/reconciliations/run", {});

export interface LedgerQuery {
  country: CountryCode;
  since?: string;
  until?: string;
  direction?: "in" | "out";
  search?: string;
  min_amount?: string;
  max_amount?: string;
}

function ledgerQuery(query: LedgerQuery): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(query)) if (value) out[key] = String(value);
  return out;
}

/** **دفترُ SofizPay من Stellar** — لمن مُنح `gateway_ledger.read`؛ وكلُّ عرضٍ سطرٌ في التدقيق. */
export const getSofizpayTransactions = (query: LedgerQuery) =>
  api.get<GatewayLedger>("/admin/sofizpay/transactions", { query: ledgerQuery(query) });

/** **رصيدُ حساب SofizPay** — للمالك وحدَه، قراءةً. */
export const getSofizpayBalance = (country: CountryCode) =>
  api.get<GatewayLedgerBalance>("/admin/sofizpay/balance", { query: { country } });

/** **تصديرُ الدفتر CSV** — ملفٌّ يُجلب بالمفتاح ثمّ يُحفظ، كتصدير الماليّة. */
export async function exportSofizpayTransactions(query: LedgerQuery): Promise<void> {
  const url = new URL(`${API_URL}/admin/sofizpay/transactions.csv`);
  for (const [key, value] of Object.entries(ledgerQuery(query))) url.searchParams.set(key, value);
  const answer = await fetch(url.toString(), { headers: { Authorization: `Bearer ${tokens.access() ?? ""}` } });
  if (!answer.ok) {
    let message = "تعذّر تصديرُ الملفّ";
    try {
      message = ((await answer.json()) as { message?: string }).message ?? message;
    } catch {
      /* ردٌّ غيرُ مقروء — الرسالةُ العامّةُ تكفي */
    }
    throw new Error(message);
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(await answer.blob());
  link.download = "sofizpay-transactions.csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);
}

export const uploadPayMethodQr = (id: string, file: File) =>
  upload<AdminPayMethod>(`/admin/payment-methods/${id}/qr`, file);

/** **ملفٌّ محميٌّ يُعرض من `blob:`** — `<img>` لا يحمل ترويسة؛ ومن يفتحه يحرّره (`URL.revokeObjectURL`). */
async function protectedBlob(path: string, failure: string): Promise<{ url: string; type: string }> {
  const answer = await fetch(`${API_URL}${path}`, {
    headers: { Authorization: `Bearer ${tokens.access() ?? ""}` },
  });
  if (!answer.ok) throw new Error(failure);
  const blob = await answer.blob();
  return { url: URL.createObjectURL(blob), type: blob.type };
}

export const payMethodQrBlob = (id: string) =>
  protectedBlob(`/admin/payment-methods/${id}/qr`, "تعذّر فتح الرمز");

export const listPaymentRequests = (params: {
  status?: PaymentRequestStatus;
  country?: CountryCode;
  q?: string;
}) => api.get<AdminPaymentRequest[]>("/admin/payment-requests", { query: params });

/** **الإيصالُ للموظّف الماليّ وحدَه** — فيه حسابُ صاحب الدفعة. */
export const paymentReceiptBlob = (id: string) =>
  protectedBlob(`/admin/payment-requests/${id}/receipt`, "تعذّر فتح الإيصال");

/** **الاعتماد — بمبلغ الموظّف كما قرأه في كشفه**؛ وفارغاً «بمبلغه كما ادّعى». */
export const approvePaymentRequest = (id: string, credited: string) =>
  api.post<AdminPaymentRequest>(`/admin/payment-requests/${id}/approve`, {
    credited_amount: credited.trim() === "" ? null : credited.trim(),
  });

export const rejectPaymentRequest = (id: string, reason: string) =>
  api.post<AdminPaymentRequest>(`/admin/payment-requests/${id}/reject`, { reason });

export const refundPaymentRequest = (id: string, reason: string) =>
  api.post<AdminPaymentRequest>(`/admin/payment-requests/${id}/refund`, { reason });

export const cancelPaymentRequest = (id: string, reason: string) =>
  api.post<AdminPaymentRequest>(`/admin/payment-requests/${id}/cancel`, { reason });

// ------------------------------------------------------------ تحويلُ BaridiMob بمراجعة (SPEC §٨٢-ب)

/** **طابورُ المراجعة** — BaridiMob في الجزائر وحدَه؛ للمراجع والمالك */
export const listTransfers = (params: { status?: PaymentRequestStatus; all?: boolean; country_code?: CountryCode }) =>
  api.get<AdminTransfer[]>("/admin/transfers", { query: params });

/** **الإيصالُ للمراجع والمالك وحدَهما** — من `blob:` بالجلسة، لا رابطَ عامّاً */
export const transferReceiptBlob = (id: string) =>
  protectedBlob(`/admin/transfers/${id}/receipt`, "تعذّر فتح الإيصال");

/** **اعتمادٌ واحدٌ يكفي** — بالمبلغ الذي كتبه صاحبُه؛ والمراجعُ لا يغيّره */
export const approveTransfer = (id: string) => api.post<AdminTransfer>(`/admin/transfers/${id}/approve`, {});

export const rejectTransfer = (id: string, reason: string) =>
  api.post<AdminTransfer>(`/admin/transfers/${id}/reject`, { reason });

/** **بطاقةُ المالك** — حسابُ الاستقبال وحدّاه ومفتاحُه */
export const getTransferSettings = () => api.get<TransferSettings>("/admin/transfers/settings");

export const saveTransferSettings = (body: {
  account_number: string | null;
  account_holder: string | null;
  account_holder_latin: string | null;
  min_amount: string | null;
  max_amount: string | null;
  enabled: boolean;
}) => api.put<TransferSettings>("/admin/transfers/settings", body);

/** **حسابُ المراجع ينشئه المالكُ** — والعاملُ الثاني وتغييرُ الكلمة عند أوّل دخول */
export const listTransferReviewers = () => api.get<TransferReviewer[]>("/admin/transfers/reviewers");

export const createTransferReviewer = (body: { name: string; username: string; password: string }) =>
  api.post<TransferReviewer>("/admin/transfers/reviewers", body);

// ------------------------------------------------------------ بطاقاتُ شحن TAXO (SPEC §٧٣-هـ المرحلة ٢)

export const listCardDenominations = (country: CountryCode) =>
  api.get<CardDenomination[]>("/admin/taxo-cards/denominations", { query: { country } });

export const addCardDenomination = (country: CountryCode, amount: string) =>
  api.post<CardDenomination>("/admin/taxo-cards/denominations", { country_code: country, amount });

export const setCardDenominationActive = (id: string, isActive: boolean) =>
  api.patch<CardDenomination>(`/admin/taxo-cards/denominations/${id}`, { is_active: isActive });

export const listCardShops = (country: CountryCode) =>
  api.get<CardShop[]>("/admin/taxo-cards/shops", { query: { country } });

export const createCardShop = (country: CountryCode, body: CardShopInput) =>
  api.post<CardShop>("/admin/taxo-cards/shops", { ...body, country_code: country });

export const updateCardShop = (id: string, body: Partial<CardShopInput> & { is_active?: boolean }) =>
  api.patch<CardShop>(`/admin/taxo-cards/shops/${id}`, body);

export const listCardBatches = (country: CountryCode) =>
  api.get<CardBatch[]>("/admin/taxo-cards/batches", { query: { country } });

/** **الرموزُ في الردّ مرّةً واحدة** — تُحفظ ملفاً للطباعة الآن. */
export const createCardBatch = (body: {
  country_code: CountryCode;
  denomination_id: string;
  quantity: number;
  shop_id: string | null;
  valid_from: string;
  expires_at: string;
  buyer_company?: string | null;
  buyer_tax_number?: string | null;
}) => api.post<CardBatchCreated>("/admin/taxo-cards/batches", body);

/** **ملفُّ الدفعة لحظةَ إنشائها** (SPEC §١٠٠-أ/١) — Excel أو PDF أو ورقةُ المطبعة، **بكلمة سرّ**؛ والرموزُ من ردّ الإنشاء
 *  في يد اللوحة تُطابَق في الخادم ببصماتها، **ولا يُعاد الملفُّ بعد ٣٠ دقيقة**. */
export async function exportCardBatch(
  batchId: string,
  format: "xlsx" | "pdf" | "sheet" | "gift",
  password: string,
  codes: { serial: string; code: string }[],
  design: GiftDesign = "night",
): Promise<void> {
  const answer = await fetch(`${API_URL}/admin/taxo-cards/batches/${batchId}/export`, {
    method: "POST",
    headers: { Authorization: `Bearer ${tokens.access() ?? ""}`, "Content-Type": "application/json" },
    body: JSON.stringify({ format, password, codes, design }),
  });
  if (!answer.ok) {
    let message = "تعذّر تنزيلُ الملفّ";
    try {
      message = ((await answer.json()) as { message?: string }).message ?? message;
    } catch {
      /* ردٌّ غيرُ مقروء — الرسالةُ العامّةُ تكفي */
    }
    throw new Error(message);
  }
  const named = /filename="([^"]+)"/.exec(answer.headers.get("content-disposition") ?? "");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(await answer.blob());
  link.download = named?.[1] ?? `taxo-cards.${format === "xlsx" ? "xlsx" : "pdf"}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);
}

/** **بطاقاتُ دفعة** (SPEC §١٠٠-أ/٢) — بلا رمز: التسلسلُ والحالُ ومن استعملها ومتى. */
export const listBatchCards = (batchId: string, query: { q?: string; state?: TaxoCardState; offset?: number }) =>
  api.get<BatchCards>(`/admin/taxo-cards/batches/${batchId}/cards`, {
    query: { q: query.q, state: query.state, offset: query.offset === undefined ? undefined : String(query.offset) },
  });

export const cancelCardBatch = (id: string, reason: string) =>
  api.post<CardBatch>(`/admin/taxo-cards/batches/${id}/cancel`, { reason });

export const findTaxoCards = (country: CountryCode, serial: string) =>
  api.get<TaxoCardRow[]>("/admin/taxo-cards/cards", { query: { country, serial } });

export const cancelTaxoCard = (id: string, reason: string) =>
  api.post<TaxoCardRow>(`/admin/taxo-cards/cards/${id}/cancel`, { reason });

export const cardShopReport = (country: CountryCode) =>
  api.get<CardShopReport[]>("/admin/taxo-cards/report/shops", { query: { country } });

export const listCardAlerts = (country: CountryCode) =>
  api.get<CardGuessAlert[]>("/admin/taxo-cards/alerts", { query: { country } });

export const reviewCardAlert = (id: string) =>
  api.post<CardGuessAlert>(`/admin/taxo-cards/alerts/${id}/review`, {});

export const getCardLimits = (country: CountryCode) =>
  api.get<TaxoCardLimits>("/admin/taxo-cards/limits", { query: { country } });

export const saveCardLimits = (country: CountryCode, body: TaxoCardLimits) =>
  api.put<TaxoCardLimits>("/admin/taxo-cards/limits", { ...body, country_code: country });

// ════════════════════════════════════════ «الدول» والحدود (SPEC §٧٤-أ/٢–٣)
//
// **القراءةُ للطاقم، والكتابةُ `markets.manage`** — «بصلاحية المالك»: لا يملكها أحدٌ افتراضاً، والخادمُ يردّ غيرَه. **وكلُّ بابٍ يعيد
// الصفحةَ كلَّها** فلا تُحسب حالٌ في الشاشة بعد كتابة.

export const getMarkets = () => api.get<Markets>("/admin/markets");

/** **الفتحُ يمرّ بفحص الجاهزيّة** — يُردّ ٤٠٩ بما نقص (`missing`)، **والفتحُ رغم النقص `force` وسببٌ مكتوب**. والإغلاقُ بلا شرط. */
export const setMarketStatus = (country: CountryCode, body: { open: boolean; force?: boolean; reason?: string }) =>
  api.put<Markets>(`/admin/markets/${country}/status`, body);

export const setSignupDisplay = (country: CountryCode, display: SignupDisplay, message?: string) =>
  api.put<Markets>(`/admin/markets/${country}/signup-display`, { display, message });
/** **الحدُّ الأدنى لعمر الكبتن الجديد** (SPEC §١٦١) — `null` يرفع الحدّ، ولا يمسّ كبتناً قائماً */
export const setMinCaptainAge = (country: CountryCode, age: number | null) =>
  api.put<Markets>(`/admin/markets/${country}/min-captain-age`, { age });

/** **دولُ مُنتقي الهاتف** (البند ٥) — كلُّها بحالها ومحاولاتها؛ **وغيرُ السوق وحدَه يُضبط من هنا** (السوقُ من بطاقته أعلاه). */
export const listSignupCountries = () => api.get<SignupCountryRow[]>("/admin/markets/signup-countries");

export const setSignupCountry = (code: string, display: SignupDisplay, message?: string) =>
  api.put<SignupCountryRow[]>(`/admin/markets/signup-countries/${code}`, { display, message });

/** **رفعُ الحدود يشترط سبباً مكتوباً** (٨ أحرف) — والإعادةُ بلا شرط. */
export const setBorders = (body: { enforced: boolean; reason?: string }) => api.put<Markets>("/admin/markets/borders", body);

export const grantBorderAllowance = (body: { phone: string; country_code: CountryCode; reason: string }) =>
  api.post<Markets>("/admin/markets/borders/allowances", body);

/** **حساباتُ التجربة بأسواقها وأرصدتها** (SPEC §٧٤-أ/١٠). */
export const getTestAccounts = () => api.get<TestAccounts>("/admin/test-accounts");

/** **إعادةُ ملء رصيد التجربة إلى مبلغ سوقه** — للمالك وحدَه، وسطرٌ في التدقيق. */
export const refillTestFunds = (userId: string) => api.post<TestAccounts>(`/admin/test-accounts/${userId}/refill`);

export const revokeBorderAllowance = (allowanceId: string) =>
  api.post<Markets>(`/admin/markets/borders/allowances/${allowanceId}/revoke`);

// ════════════════════════════════════════ «مناطق التسعير» (SPEC §٧٤-أ/٥)
//
// **القراءةُ للطاقم، والكتابةُ كالتسعيرة** (`settings.write`، وتجميدُ التسعير يجمّدها) — وكلُّ كتابةٍ تعيد المناطقَ كلَّها.

export const listPricingZones = (country: CountryCode) => api.get<PricingZones>("/admin/pricing-zones", { query: { country_code: country } });

/** **حدودُ المناطق للخريطة** — GeoJSON من القاعدة، وحالُ كلِّ منطقةٍ في خصائصها. */
export const getPricingZoneMap = (country: CountryCode) =>
  api.get<GeoJSON.FeatureCollection>("/admin/pricing-zones/map", { query: { country_code: country } });

export const updatePricingZone = (
  zoneId: string,
  body: { rugged?: boolean; adjustment_mode?: "percent" | "table"; adjustment_percent?: string },
) => api.put<PricingZones>(`/admin/pricing-zones/${zoneId}`, body);

export const setZoneRule = (
  zoneId: string,
  category: string,
  body: { base_fare: string; price_per_km: string; price_per_min: string; minimum_fare: string },
) => api.put<PricingZones>(`/admin/pricing-zones/${zoneId}/rules/${category}`, body);

// ════════════════════════════════════════ «حدود المدن» (أمرُ المالك ١٩/١٢ «خريطة الأردن» §٣)
//
// **للإحصاءات والعرض وحدَهما** — القراءةُ للطاقم والكتابةُ `settings.write`، وكلُّ كتابةٍ تعيد الحدودَ كلَّها. **ولا حذف**.

export const listCityBoundaries = (country: CountryCode) =>
  api.get<CityBoundaries>("/admin/city-boundaries", { query: { country_code: country } });

export const getCityBoundaryMap = (country: CountryCode) =>
  api.get<GeoJSON.FeatureCollection>("/admin/city-boundaries/map", { query: { country_code: country } });

export const updateCityBoundary = (
  boundaryId: string,
  body: {
    name_ar?: string;
    name_en?: string | null;
    city_id?: string | null;
    is_hidden?: boolean;
    geometry?: Record<string, unknown>;
  },
) => api.patch<CityBoundaries>(`/admin/city-boundaries/${boundaryId}`, body);

export const createCityBoundary = (body: {
  country_code: string;
  code: string;
  name_ar: string;
  kind: "governorate" | "city";
  city_id: string | null;
  geometry: Record<string, unknown>;
}) => api.post<CityBoundaries>("/admin/city-boundaries", body);

// ════════════════════════════════════════ «المالية العامة» وأسعارُ الصرف (SPEC §٧٤-أ/٩)
//
// **بصلاحية المالية المستقلّة** (`finance.summary`) — وكلُّ عرضٍ وتصديرٍ وضبطِ سعرٍ سطرٌ في التدقيق. **ولا سوقَ في النداء**: الدولُ كلُّها،
// كلٌّ بعملته، **والمجموعُ التقريبيُّ من الخلفية موسوماً** — لا يُجمع في الشاشة شيء.

function overviewQuery(query: FinanceOverviewQuery): Record<string, string | undefined> {
  return {
    period: query.period,
    from_date: query.period === "custom" ? query.from_date : undefined,
    to_date: query.period === "custom" ? query.to_date : undefined,
    user_type: query.user_type,
    method: query.method,
    status: query.status,
  };
}

export const getFinanceOverview = (query: FinanceOverviewQuery) =>
  api.get<FinanceOverview>("/admin/finance/overview", { query: overviewQuery(query) });

export const getExchangeRates = () => api.get<ExchangeRates>("/admin/finance/rates");

/** **يضعها المالك** — صفٌّ جديدٌ لكلِّ سعر، والتاريخُ يُحفظ. */
export const setExchangeRates = (body: { reference: string; rates: Array<{ currency: Currency; rate: string }> }) =>
  api.put<ExchangeRates>("/admin/finance/rates", body);

/** **المالية العامة إلى Excel** — كتصدير «مالية الدولة»: يُجلب بالمفتاح ثمّ يُحفظ، والخطأُ بنصِّ الخادم. */
export async function exportFinanceOverview(query: FinanceOverviewQuery): Promise<void> {
  const url = new URL(`${API_URL}/admin/finance/overview/export`);
  for (const [key, value] of Object.entries(overviewQuery(query))) {
    if (value !== undefined && value !== "") url.searchParams.set(key, value);
  }
  const answer = await fetch(url.toString(), { headers: { Authorization: `Bearer ${tokens.access() ?? ""}` } });
  if (!answer.ok) {
    let message = "تعذّر تصديرُ الملفّ";
    try {
      message = ((await answer.json()) as { message?: string }).message ?? message;
    } catch {
      /* ردٌّ غيرُ مقروء */
    }
    throw new Error(message);
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(await answer.blob());
  link.download = "taxo-finance-overview.xlsx";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);
}


// ═════════════════════════ إشعاراتُ المالك (SPEC §٨١) — بصلاحية `activity_alerts.receive`، والخادمُ يردّ غيرَ حاملها

export const listAlerts = (filters: {
  category?: AlertCategory;
  kind?: string;
  country_code?: CountryCode;
  since?: string;
  until?: string;
  unread?: boolean;
  before?: string;
  limit?: number;
}) => api.get<AlertPage>("/admin/alerts", { query: filters });

/** **الجرس** — عددُ غير المقروء وآخرُ ثمانية؛ يُسأل كلَّ بضع ثوانٍ */
export const alertSummary = () => api.get<AlertSummary>("/admin/alerts/summary");

export const markAlertsRead = (payload: { ids?: string[]; all?: boolean }) =>
  api.post<{ marked: number; unread: number }>("/admin/alerts/read", payload);

export const alertCatalog = () => api.get<AlertCatalog>("/admin/alerts/catalog");

export const alertSettings = () => api.get<AlertSettings>("/admin/alerts/settings");

export const saveAlertSettings = (settings: AlertSettings) =>
  api.put<AlertSettings>("/admin/alerts/settings", settings);

export const alertSamples = () => api.get<AlertSample[]>("/admin/alerts/samples");

/** **المعاينة** — إشعارٌ حقيقيٌّ بالنوع إلى أجهزتي وحدَها، بوسم «معاينة»، ولا يُكتب منه شيء */
export const sendTestAlert = (payload: { kind: string; country_code?: CountryCode; count?: number }) =>
  api.post<AlertTestResult>("/admin/alerts/test", payload);

// ------------------------------------------------- قناةُ فيسبوك (SPEC §٩٤/٢) — بصلاحيّة `facebook.manage`

export const listFacebookPosts = () => api.get<FacebookPost[]>("/admin/facebook/posts");
export const approveFacebookPost = (id: string) => api.post<FacebookPost>(`/admin/facebook/posts/${id}/approve`);
export const decideFacebookPost = (id: string, decision: "changes_requested" | "rejected", note: string) =>
  api.post<FacebookPost>(`/admin/facebook/posts/${id}/decide`, { decision, note: note || null });
export const rescheduleFacebookPost = (id: string, scheduledAt: string) =>
  api.post<FacebookPost>(`/admin/facebook/posts/${id}/reschedule`, { scheduled_at: scheduledAt });
export const editFacebookPost = (id: string, body: { title?: string; caption?: string }) =>
  api.patch<FacebookPost>(`/admin/facebook/posts/${id}`, body);
export const approveFacebookGroup = (groupKey: string) =>
  api.post<FacebookPost[]>(`/admin/facebook/groups/${encodeURIComponent(groupKey)}/approve`);
export const syncFacebook = () => api.post<{ imported: number; updated: number }>("/admin/facebook/sync");
export const facebookReport = () => api.get<FacebookReport>("/admin/facebook/report");
export const listFacebookRequests = () => api.get<FacebookPostRequest[]>("/admin/facebook/requests");
export const addFacebookRequest = (body: string, count: number | null) =>
  api.post<FacebookPostRequest>("/admin/facebook/requests", { body, count });
export const closeFacebookRequest = (id: string, answer: string) =>
  api.post<FacebookPostRequest>(`/admin/facebook/requests/${id}/done`, { answer: answer || null });

/** **صورةُ المنشور أو الفيديو من التخزين** — خلف الجلسة، فتُقرأ بترويسة الدخول وتُعرض رابطاً محلّيّاً يُغلق بعد العرض. */
export async function facebookMediaBlob(id: string, index: number): Promise<string> {
  const answer = await fetch(`${API_URL}/admin/facebook/posts/${id}/media/${index}`, {
    headers: { Authorization: `Bearer ${tokens.access() ?? ""}` },
  });
  if (!answer.ok) throw new Error("تعذّر فتح الصورة");
  return URL.createObjectURL(await answer.blob());
}

// ------------------------------------------------- «الإحصاءات» — بصلاحيّة `stats.view`

export const siteStatsReport = (days: number) => api.get<SiteStatsReport>(`/admin/stats/report?days=${days}`);
export const importPlayStats = () => api.post<{ rows: number }>("/admin/stats/import-play");

// ═════════════════════════ الطوارئُ وأرقامُ التواصل (البندان ٧ و٨، ٢٠٢٦-١١-١٠)

export const listEmergencies = (status: "open" | "handled" | "all" = "open", country?: CountryCode) =>
  api.get<EmergencyRow[]>("/admin/emergencies", { query: { status, country_code: country } });

export const handleEmergency = (id: string, note: string) =>
  api.post<void>(`/admin/emergencies/${id}/handle`, { note });

export const getSupportSettings = (country: CountryCode) =>
  api.get<SupportContacts>(`/admin/support-settings/${country}`);

export const saveSupportSettings = (
  country: CountryCode,
  body: { emergency_number: string | null; whatsapp_number: string | null },
) => api.put<SupportContacts>(`/admin/support-settings/${country}`, body);

/** **الردودُ السريعة لكلِّ دولة** (أمرُ المالك ٢٠/١١ الرابع، البند ٥٠) — غيابُ الصفِّ افتراضُ الأمر. */
export const getQuickReplies = (country: CountryCode) =>
  api.get<QuickReplySettings>(`/admin/quick-replies/${country}`);

export const saveQuickReplies = (country: CountryCode, body: { driver_texts: string[]; rider_texts: string[] }) =>
  api.put<QuickReplySettings>(`/admin/quick-replies/${country}`, body);

/** **درجةُ جودة الكبتن** (البند ٣) — كلُّ دولة، والغائبةُ بالافتراضيّ المطفأ. */
export const listQualitySettings = () => api.get<QualitySetting[]>("/admin/quality/settings");

export const updateQualitySettings = (country: CountryCode, payload: Partial<Omit<QualitySetting, "country_code">>) =>
  api.patch<QualitySetting>(`/admin/quality/settings/${country}`, payload);

/** الدرجةُ الآن ومكوّناتُها وتاريخُ آخر ٣٠ يوماً. */
export const getDriverQuality = (driverId: string) => api.get<DriverQuality>(`/admin/quality/drivers/${driverId}`);

/** **طابورُ الطلبات** (البندان ٨ و٩) — `active` = مفتوحٌ أو قيد المراجعة، و`waiting` ما ينتظر ردَّ مشرف. */
export const listTickets = (query: {
  status?: string;
  kind?: string;
  country_code?: CountryCode;
  waiting?: boolean;
  limit?: number;
  offset?: number;
}) => api.get<AdminTicketPage>("/admin/support/tickets", { query });

export const getTicket = (ticketId: string) => api.get<AdminTicketDetail>(`/admin/support/tickets/${ticketId}`);

export const replyTicket = (ticketId: string, body: string) =>
  api.post<AdminTicketDetail>(`/admin/support/tickets/${ticketId}/messages`, { body });

/** **الحسمُ بسببٍ إلزاميّ** — ويصل صاحبَ الطلب إشعاراً. */
export const decideTicket = (ticketId: string, status: "in_review" | "resolved" | "rejected", reason?: string) =>
  api.patch<AdminTicketDetail>(`/admin/support/tickets/${ticketId}`, { status, reason });

export const getTicketStats = (country?: CountryCode, days = 90) =>
  api.get<TicketStats>("/admin/support/tickets/stats", { query: { country_code: country, days } });

/** **الصورةُ تُجلب بالجلسة** — لا عنوانَ لصورة شكوى أحدٍ يعمل بلا جلسة. */
export async function ticketPhotoBlob(ticketId: string): Promise<string> {
  const answer = await fetch(`${API_URL}/admin/support/tickets/${ticketId}/photo`, {
    headers: { Authorization: `Bearer ${tokens.access() ?? ""}` },
  });
  if (!answer.ok) throw new Error("تعذّر فتح الصورة");
  return URL.createObjectURL(await answer.blob());
}

/** **أهدافُ الكبتن بمكافأة** (البند ١٦) */
export const listDriverGoals = (country: CountryCode) =>
  api.get<DriverGoal[]>(`/admin/driver-goals?country_code=${country}`);
export const createDriverGoal = (
  country: CountryCode,
  payload: { title: string; target: number; starts_at: string; ends_at: string; reward_amount: string; budget_cap: string },
) => api.post<DriverGoal>(`/admin/driver-goals?country_code=${country}`, payload);
export const updateDriverGoal = (id: string, payload: { is_active?: boolean; title?: string }) =>
  api.patch<DriverGoal>(`/admin/driver-goals/${id}`, payload);

/** **تجاربُ الأسعار** (البند ٤) */
export const listPriceExperiments = (country: CountryCode) =>
  api.get<PriceExperiment[]>(`/admin/price-experiments?country_code=${country}`);
export const createPriceExperiment = (
  country: CountryCode,
  payload: {
    name: string;
    adjust_percent: string;
    share_percent: number;
    days: number;
    center_lat?: number;
    center_lng?: number;
    radius_km?: string;
  },
) => api.post<PriceExperiment>(`/admin/price-experiments?country_code=${country}`, payload);
export const movePriceExperiment = (id: string, action: "start" | "stop" | "apply" | "cancel") =>
  api.post<PriceExperiment>(`/admin/price-experiments/${id}/${action}`, {});

/** **خططُ اشتراك الركّاب** (البند ١٣) */
export const listRiderPlans = (country: CountryCode) => api.get<RiderPlan[]>(`/admin/rider-plans?country_code=${country}`);
export const createRiderPlan = (
  country: CountryCode,
  payload: {
    name: string;
    days: number;
    price: string;
    discount_percent: string;
    per_ride_cap: string;
    monthly_cap: string;
    terms: string | null;
    bearer: "taxo" | "captain";
  },
) => api.post<RiderPlan>(`/admin/rider-plans?country_code=${country}`, payload);
export const setRiderPlanActive = (id: string, isActive: boolean) =>
  api.patch<RiderPlan>(`/admin/rider-plans/${id}`, { is_active: isActive });

/** **قاعدةُ الولاء** (البند ١٤) — `null` قبل أن تُوضع */
export const getLoyaltyRule = (country: CountryCode) => api.get<LoyaltyRule | null>(`/admin/loyalty?country_code=${country}`);
export const saveLoyaltyRule = (
  country: CountryCode,
  payload: Omit<LoyaltyRule, "country_code" | "holders" | "open_points" | "redeemed_value">,
) => api.put<LoyaltyRule>(`/admin/loyalty?country_code=${country}`, payload);

// ------------------------------------------------------------ نقاطُ الهدايا ومتجرُ الهدايا (أمرُ المالك ١٦/١٢ السادس)

const gp = (country: CountryCode) => ({ query: { country_code: country } });
export const getGiftPointsSettings = (country: CountryCode) => api.get<GiftPointsSettings>("/admin/gift-points/settings", gp(country));
/** **ما كانت عليه الإعداداتُ قبل كلِّ تعديل** (الأحدثُ أوّلاً) — لمقارنة «حاسبة الهدايا» */
export const getGiftPointsHistory = (country: CountryCode) =>
  api.get<GiftPointsSettingsHistory[]>("/admin/gift-points/settings/history", gp(country));
export const saveGiftPointsSettings = (country: CountryCode, payload: GiftPointsSettingsIn) =>
  api.put<GiftPointsSettings>("/admin/gift-points/settings", payload, gp(country));
export const getGiftPointsReport = (country: CountryCode) => api.get<GiftPointsReport>("/admin/gift-points/report", gp(country));
export const listGiftCategories = (country: CountryCode) => api.get<GiftCategory[]>("/admin/gift-points/categories", gp(country));
export const createGiftCategory = (country: CountryCode, payload: GiftCategoryIn) =>
  api.post<GiftCategory>("/admin/gift-points/categories", payload, gp(country));
export const updateGiftCategory = (country: CountryCode, id: string, payload: GiftCategoryIn) =>
  api.put<GiftCategory>(`/admin/gift-points/categories/${id}`, payload, gp(country));
export const listGiftProducts = (country: CountryCode) => api.get<GiftProduct[]>("/admin/gift-points/products", gp(country));
export const createGiftProduct = (country: CountryCode, payload: GiftProductIn) =>
  api.post<GiftProduct>("/admin/gift-points/products", payload, gp(country));
export const updateGiftProduct = (country: CountryCode, id: string, payload: GiftProductIn) =>
  api.put<GiftProduct>(`/admin/gift-points/products/${id}`, payload, gp(country));
/** **صورةُ منتج** (أمرُ المالك ١٧/١٢ «رابعاً») — تُضغط في الخلفية وتعود برابطها العامّ، وتُحفظ في `images` المنتج مع «حفظ الهدية». */
export const uploadGiftProductImage = (file: File, options?: UploadOptions) =>
  upload<GiftProductImage>("/admin/gift-points/images", file, options);
/** رابطُ صورة المنتج للعرض — الخلفيّةُ تعيده كاملاً (`public_api_base_url`)؛ والنسبيُّ (`/api/v1/…`) يُبنى على أصل الخادم */
export const giftImageSrc = (url: string) =>
  /^https?:\/\//.test(url) ? url : `${API_URL.slice(0, API_URL.length - API_PREFIX.length)}${url}`;
export const listGiftOrders = (country: CountryCode, status?: string) =>
  api.get<GiftOrder[]>("/admin/gift-points/orders", { query: { country_code: country, status } });
export const setGiftOrderStatus = (id: string, status: "ready" | "collected" | "cancelled", reason?: string) =>
  api.put<GiftOrder>(`/admin/gift-points/orders/${id}/status`, { status, reason });
export const freezeGiftPoints = (userId: string, reason: string) =>
  api.post<void>(`/admin/gift-points/users/${userId}/freeze`, { reason });
export const unfreezeGiftPoints = (userId: string) => api.post<void>(`/admin/gift-points/users/${userId}/unfreeze`);
export const listGiftPointsAlerts = (country: CountryCode) => api.get<GiftPointsAlert[]>("/admin/gift-points/alerts", gp(country));
export const reviewGiftPointsAlert = (id: string) => api.post<void>(`/admin/gift-points/alerts/${id}/review`);


// ------------------------------------------------------------------ بطاقاتُ الهدية (SPEC §١٠٠-أ/٣)

export const listGifts = (country: CountryCode) => api.get<GiftLink[]>("/admin/taxo-cards/gifts", { query: { country } });

export const createGift = (body: {
  country_code: CountryCode;
  denomination_id: string;
  design: GiftDesign;
  delivery: "link" | "print";
  expires_at: string;
  recipient_name: string | null;
  message: string | null;
}) => api.post<GiftCreated>("/admin/taxo-cards/gifts", body);

export const markGiftSent = (id: string, channel: GiftChannel) =>
  api.post<GiftLink>(`/admin/taxo-cards/gifts/${id}/sent`, { channel });

export const cancelGift = (id: string, reason: string) => api.post<GiftLink>(`/admin/taxo-cards/gifts/${id}/cancel`, { reason });


// ------------------------------------------------------------------ البائعون والبيعُ لحظةَ الطلب (SPEC §١٠٠-ب/٤–٥)

export const getPosSettings = (country: CountryCode) =>
  api.get<PosSettings>("/admin/taxo-cards/pos-settings", { query: { country } });

export const savePosSettings = (country: CountryCode, changes: Partial<PosSettings>) =>
  api.put<PosSettings>("/admin/taxo-cards/pos-settings", { country_code: country, ...changes });

// **بيعُ الكباتن** (الترحيلة `0189`) — الخصمُ للمالك وحدَه، والتقريرُ بحسب الكبتن
export const getCaptainDiscount = (country: CountryCode) =>
  api.get<CaptainDiscount>("/admin/taxo-cards/captain-discount", { query: { country } });

export const saveCaptainDiscount = (country: CountryCode, percent: string | null) =>
  api.put<CaptainDiscount>("/admin/taxo-cards/captain-discount", { country_code: country, captain_discount_percent: percent });

export const captainCardReport = (country: CountryCode) =>
  api.get<CaptainSellerReport[]>("/admin/taxo-cards/report/captains", { query: { country } });

export const listCardSellers = (country: CountryCode) =>
  api.get<CardSeller[]>("/admin/taxo-cards/sellers", { query: { country } });

export const createCardSeller = (body: { shop_id: string; name: string; username: string; password: string }) =>
  api.post<CardSeller>("/admin/taxo-cards/sellers", body);

export const setCardSellerActive = (id: string, isActive: boolean) =>
  api.post<CardSeller>(`/admin/taxo-cards/sellers/${id}/active`, { is_active: isActive });

export const resellerMe = () => api.get<ResellerMe>("/reseller/me");

export const resellerSell = (denominationId: string) => api.post<ResellerSale>("/reseller/sell", { denomination_id: denominationId });

export const resellerSales = () => api.get<ResellerSaleRow[]>("/reseller/sales");

/** **فاتورةُ دفعة الشركة** (SPEC §١٠٠-ب/٧) — بلا رمز، فتُنزَّل متى طُلبت */
export async function downloadBatchInvoice(batchId: string): Promise<void> {
  const answer = await fetch(`${API_URL}/admin/taxo-cards/batches/${batchId}/invoice`, {
    headers: { Authorization: `Bearer ${tokens.access() ?? ""}` },
  });
  if (!answer.ok) {
    let message = "تعذّر تنزيلُ الفاتورة";
    try {
      message = ((await answer.json()) as { message?: string }).message ?? message;
    } catch {
      /* ردٌّ غيرُ مقروء */
    }
    throw new Error(message);
  }
  const named = /filename="([^"]+)"/.exec(answer.headers.get("content-disposition") ?? "");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(await answer.blob());
  link.download = named?.[1] ?? "taxo-invoice.pdf";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);
}


// ------------------------------------------------------------------ الصلاحيةُ والتقرير (SPEC §١٠٠-ب/١٢ و١٤)

export const cardKindReport = (country: CountryCode) =>
  api.get<CardKindReport[]>("/admin/taxo-cards/report/kinds", { query: { country } });

export const listExpiringBatches = (country: CountryCode, days = 30) =>
  api.get<CardBatch[]>("/admin/taxo-cards/expiring", { query: { country, days } });

export const extendCardBatch = (id: string, expiresAt: string, reason: string) =>
  api.post<CardBatch>(`/admin/taxo-cards/batches/${id}/extend`, { expires_at: expiresAt, reason });

/** **بياناتُ البائع في فواتير الشركات** (SPEC §١٠٠-ب/٧) — القراءةُ للطاقم والكتابةُ للمالك يحرسها الخادم */
export const getInvoiceSettings = (country: CountryCode) =>
  api.get<InvoiceSettings>("/admin/taxo-cards/invoice-settings", { query: { country } });

export const saveInvoiceSettings = (country: CountryCode, body: InvoiceSettings) =>
  api.put<InvoiceSettings>("/admin/taxo-cards/invoice-settings", { country_code: country, ...body });


// ------------------------------------------------------------------ مراجعةُ الخريطة (أمرُ المالك ١٨/١١ السابع)

export const listMapSuggestions = (country: CountryCode, status: "pending" | "approved" | "rejected" = "pending") =>
  api.get<MapSuggestion[]>("/admin/map/suggestions", { query: { country, status } });

export const approveMapSuggestion = (id: string, body: { name_ar?: string; category?: string } = {}) =>
  api.post<MapSuggestion>(`/admin/map/suggestions/${id}/approve`, body);

export const rejectMapSuggestion = (id: string, reason: string) =>
  api.post<MapSuggestion>(`/admin/map/suggestions/${id}/reject`, { reason });

export const listRoadReports = (country: CountryCode) =>
  api.get<RoadReportRow[]>("/admin/map/road-reports", { query: { country } });

export const approveRoadReport = (id: string) => api.post<RoadReportRow>(`/admin/map/road-reports/${id}/approve`);

export const removeRoadReport = (id: string) => api.post<RoadReportRow>(`/admin/map/road-reports/${id}/remove`);

// ---------------------------------------------- التحويل بين الدول (أمرُ المالك ٢٠٢٦-١١-٢٢)

export const getFxRates = () => api.get<FxRate[]>("/admin/cross-transfer/rates");

export const putFxRate = (body: { from_currency: Currency; to_currency: Currency; rate: string; fee_percent: string }) =>
  api.put<FxRate>("/admin/cross-transfer/rates", body);

export const getCrossLimits = () => api.get<CrossLimit[]>("/admin/cross-transfer/limits");

export const putCrossLimits = (country: CountryCode, body: { daily_limit: string; monthly_limit: string }) =>
  api.put<CrossLimit>(`/admin/cross-transfer/limits/${country}`, body);

// ------------------------------------------------------------ نقاطُ الالتزام وحملةُ الإطلاق وعروضُ الركّاب (SPEC §١١٤)

export const getCommitmentRule = (country: CountryCode) =>
  api.get<CommitmentRule>(`/admin/commitment/rule?country_code=${country}`);
export const updateCommitmentRule = (country: CountryCode, payload: Record<string, unknown>) =>
  api.patch<CommitmentRule>(`/admin/commitment/rule?country_code=${country}`, payload);
export const getCommitmentReport = (country: CountryCode, month: string) =>
  api.get<CommitmentReportRow[]>(`/admin/commitment/report?country_code=${country}&month=${month}`);
export const getCommitmentFlags = (country: CountryCode) =>
  api.get<DutyDayAdmin[]>(`/admin/commitment/flags?country_code=${country}`);
export const getCommitmentDriverDays = (driverId: string) =>
  api.get<DutyDayAdmin[]>(`/admin/commitment/drivers/${driverId}/days`);

// ── **العمولةُ والإطلاق في مكانٍ واحد** (أمرُ المالك ٢٠٢٦-١٢-٢١ الثاني، البند ٢) — للمالك وحدَه
export interface CommissionLaunchSchedule {
  country_code: CountryCode;
  commission_enabled: boolean;
  commission_percent: string;
  applies_to: string;
  campaign_enabled: boolean;
  zero_commission: boolean;
  launch_date: string;
  pre_launch_ends_on: string | null;
  pre_free_until: string;
  post_launch_free_days: number;
  starts_for_pre_launch: string | null;
  starts_after_approval_days: number | null;
  nobody_before: string | null;
  charging_now: boolean;
  summary: string;
  approved_captains: number;
  approved_before_launch: number;
}
export interface CommissionLaunchInput {
  commission_enabled?: boolean;
  commission_percent?: string;
  campaign_enabled?: boolean;
  zero_commission?: boolean;
  launch_date?: string;
  post_launch_free_days?: number;
  pre_launch_ends_on?: string;
}
export interface CommissionLaunchPreview {
  before: CommissionLaunchSchedule;
  after: CommissionLaunchSchedule;
  changes: string[];
  warnings: string[];
}
export const getCommissionLaunch = (country: CountryCode) =>
  api.get<CommissionLaunchSchedule>("/admin/commission-launch", { query: { country_code: country } });
export const previewCommissionLaunch = (country: CountryCode, body: CommissionLaunchInput) =>
  api.post<CommissionLaunchPreview>(`/admin/commission-launch/preview?country_code=${country}`, body);
export const applyCommissionLaunch = (country: CountryCode, body: CommissionLaunchInput) =>
  api.post<CommissionLaunchSchedule>(`/admin/commission-launch?country_code=${country}`, body);

export const getLaunchCampaign = (country: CountryCode) =>
  api.get<LaunchCampaignAdmin>(`/admin/launch-campaign?country_code=${country}`);
export const updateLaunchCampaign = (country: CountryCode, payload: Record<string, unknown>) =>
  api.patch<LaunchCampaignAdmin>(`/admin/launch-campaign?country_code=${country}`, payload);
export const getLaunchGrants = (country: CountryCode) =>
  api.get<LaunchGrantRow[]>(`/admin/launch-campaign/grants?country_code=${country}`);
/** **معاينةُ نهاية الحملة ومحاذاتُها** — للمالك وحدَه (البند ٢١، §١٣٤) */
export const previewLaunchAlign = (country: CountryCode, endsOn: string) =>
  api.post<LaunchAlignPlan>(`/admin/launch-campaign/align/preview?country_code=${country}`, { ends_on: endsOn });
export const applyLaunchAlign = (country: CountryCode, endsOn: string) =>
  api.post<LaunchAlignPlan>(`/admin/launch-campaign/align?country_code=${country}`, { ends_on: endsOn });

// ------------------------------------------------------------ مُنشئُ حملات الكباتن (أمرُ المالك ٢٠٢٦-١٢-٠٨ السادس/ب، §١٤٨-ب)

type CC = import("@/api/types").CaptainCampaign;
export const getCampaignAccess = () => api.get<{ money: boolean }>("/admin/captain-campaigns/access");
export const listCaptainCampaigns = (country: CountryCode) =>
  api.get<CC[]>("/admin/captain-campaigns", { query: { country_code: country } });
export const createCaptainCampaign = (body: Record<string, unknown>) => api.post<CC>("/admin/captain-campaigns", body);
export const copyCaptainCampaign = (id: string) => api.post<CC>(`/admin/captain-campaigns/${id}/copy`);
export const updateCaptainCampaign = (id: string, body: Record<string, unknown>) =>
  api.patch<CC>(`/admin/captain-campaigns/${id}`, body);
export const setCaptainCampaignStatus = (id: string, status: string) =>
  api.post<CC>(`/admin/captain-campaigns/${id}/status`, { status });
export const previewCaptainCampaign = (id: string) =>
  api.get<import("@/api/types").CaptainCampaignPreview>(`/admin/captain-campaigns/${id}/preview`);
export const grantCaptainCampaign = (id: string, driverId: string) =>
  api.post<unknown>(`/admin/captain-campaigns/${id}/grants`, { driver_id: driverId });
export const captainCampaignResults = (id: string) =>
  api.get<import("@/api/types").CaptainCampaignResults>(`/admin/captain-campaigns/${id}/results`);

export const getRiderPerks = (country: CountryCode) =>
  api.get<RiderPerks>(`/admin/rider-offers/perks?country_code=${country}`);
export const updateRiderPerks = (country: CountryCode, payload: Record<string, unknown>) =>
  api.patch<RiderPerks>(`/admin/rider-offers/perks?country_code=${country}`, payload);
export const listPartnerCoupons = (country: CountryCode) =>
  api.get<PartnerCoupon[]>(`/admin/rider-offers/coupons?country_code=${country}`);
export const createPartnerCoupon = (country: CountryCode, payload: Record<string, unknown>) =>
  api.post<PartnerCoupon>(`/admin/rider-offers/coupons?country_code=${country}`, payload);
export const updatePartnerCoupon = (country: CountryCode, id: string, payload: Record<string, unknown>) =>
  api.patch<PartnerCoupon>(`/admin/rider-offers/coupons/${id}?country_code=${country}`, payload);
export const getCaptainDiscounts = (driverId: string, month: string) =>
  api.get<CaptainDiscounts>(`/admin/rider-offers/captain-discounts?driver_id=${driverId}&month=${month}`);

// ── **المدنُ وقائمةُ المركبات** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٢، SPEC §١٢٤) — كلُّ كتابةٍ مدقَّقةٌ في الخادم
type CityBody = { governorate?: string; name_ar?: string; name_en?: string | null; sort_order?: number; active?: boolean };
// **مدينةُ المستخدم من ملفّه** (أعطالُ البند ١٩، ٦) — مدقَّقةٌ في الخادم بالقديم والجديد
export const setUserCity = (userId: string, cityId: string) =>
  api.put<User>(`/admin/users/${userId}/city`, { city_id: cityId });
export const setDriverCity = (driverId: string, cityId: string) =>
  api.put<unknown>(`/admin/drivers/${driverId}/city`, { city_id: cityId });
export const listAdminCities = (country: CountryCode) =>
  api.get<import("@/api/types").AdminCity[]>("/admin/catalog/cities", { query: { country } });
/** **ملخّصُ المدن** (أ/٢-د) — كم راكباً وكابتناً بمدينةٍ وبلا مدينة */
export const adminCitiesSummary = (country: CountryCode) =>
  api.get<import("@/api/types").AdminCitySummary>("/admin/catalog/cities/summary", { query: { country } });
export const addAdminCity = (body: CityBody & { country_code: CountryCode; governorate: string; name_ar: string }) =>
  api.post<import("@/api/types").AdminCity>("/admin/catalog/cities", body);
export const editAdminCity = (id: string, body: CityBody) =>
  api.patch<import("@/api/types").AdminCity>(`/admin/catalog/cities/${id}`, body);
export const deleteAdminCity = (id: string) => api.del<void>(`/admin/catalog/cities/${id}`);
type NameBody = { name_ar?: string; name_en?: string | null; active?: boolean };
export const listAdminVehicles = () => api.get<import("@/api/types").AdminVehicleMake[]>("/admin/catalog/vehicles");
export const addAdminMake = (body: { name_ar: string; name_en?: string | null }) =>
  api.post<import("@/api/types").AdminVehicleMake>("/admin/catalog/vehicles", body);
export const editAdminMake = (id: string, body: NameBody) =>
  api.patch<import("@/api/types").AdminVehicleMake>(`/admin/catalog/vehicles/${id}`, body);
export const deleteAdminMake = (id: string) => api.del<void>(`/admin/catalog/vehicles/${id}`);
export const addAdminModel = (makeId: string, body: { name_ar: string; name_en?: string | null }) =>
  api.post<import("@/api/types").AdminVehicleModel>(`/admin/catalog/vehicles/${makeId}/models`, body);
export const editAdminModel = (id: string, body: NameBody) =>
  api.patch<import("@/api/types").AdminVehicleModel>(`/admin/catalog/models/${id}`, body);
export const deleteAdminModel = (id: string) => api.del<void>(`/admin/catalog/models/${id}`);

// ── **متطلّباتُ الوثائق** (البند ٨، SPEC §١٢٥) — مدقَّقةٌ في الخادم
export const getDocumentRequirements = (country: CountryCode) =>
  api.get<import("@/api/types").DocumentRequirements>("/admin/document-requirements", { query: { country } });
export const setDocumentRequirement = (body: {
  country_code: CountryCode;
  category: string;
  doc_type: import("@/api/types").DocumentType;
  mode: "required" | "optional" | "hidden" | "default";
}) => api.put<import("@/api/types").DocumentRequirements>("/admin/document-requirements", body);

// ── **حسابٌ من اللوحة بكلمةٍ مؤقّتة، ووثائقُ يرفعها المشرفُ عن الكابتن** (البند ٩، SPEC §١٢٦) — مدقَّقةٌ في الخادم
export const createUserAccount = (body: {
  role: "rider" | "driver";
  country_code: CountryCode;
  phone: string;
  name: string;
  city_id?: string | null;
  email?: string | null;
}) =>
  api.post<{ user_id: string; driver_id: string | null; invite_sent: boolean }>("/admin/accounts", body);
/** «إعادة إرسال الدعوة» (التاسع/H، SPEC §١٥٥) — رسالةٌ قصيرةٌ برابط التنزيل، **بلا رمزٍ ولا سرّ** */
export const resendAccountInvite = (userId: string) =>
  api.post<{ invite_sent: boolean }>(`/admin/accounts/${userId}/invite`);
export const uploadDriverDocumentAsAdmin = (driverId: string, docType: import("@/api/types").DocumentType, file: File) =>
  upload<unknown>(`/admin/drivers/${driverId}/documents/${docType}`, file);

// ── **«الجمهور»: مرشِّحاتٌ وإشعارٌ جماعيّ** (البند ١١، SPEC §١٢٧) — الإرسالُ مدقَّقٌ في الخادم
export const previewAudience = (filter: import("@/api/types").AudienceFilter, limit = 50, offset = 0) =>
  api.post<{ count: number; rows: import("@/api/types").AudienceRow[] }>("/admin/audience/preview", { filter, limit, offset });
export const notifyAudience = (body: {
  filter: import("@/api/types").AudienceFilter;
  user_ids: string[];
  title: string;
  body: string;
}) => api.post<{ queued: number }>("/admin/audience/notify", body);

// ── **حسابُ موظّفٍ من اللوحة** (البند ١٠، SPEC §١٢٨) — الكلمةُ المؤقّتةُ تُعرض مرّةً، ويغيّرها الموظّفُ عند أوّل دخول
export const createStaffAccount = (body: {
  name: string;
  username: string;
  role: "admin" | "support" | "payment_reviewer";
  country_code: import("@/api/types").CountryCode;
  permissions: string[];
}) =>
  api.post<{ user_id: string; username: string; temporary_password: string; permissions: string[] }>("/admin/staff", body);

// ── **خريطةُ الكباتن والطلب، وتصديرُها CSV** (البند ١٣، SPEC §١٢٩) — التصديرُ مدقَّقٌ في الخادم
export const getCaptainMap = (country: import("@/api/types").CountryCode, days: number) =>
  api.get<import("@/api/types").CaptainMap>("/admin/captains-map", { query: { country_code: country, days } });
export const exportCaptainMap = (
  country: import("@/api/types").CountryCode,
  kind: "cells" | "cities" | "areas",
  days: number,
  filters: { approval?: "approved" | "pending"; category?: string } = {},
) =>
  api.get<{ filename: string; csv: string; rows: number }>("/admin/captains-map/export", {
    query: { country_code: country, kind, days, ...filters },
  });
// **المحافظاتُ ومناطقُها** (البند ١٨-ب) — كباتن ومعتمدون ونشِطون ومتّصلون ورحلات وطلبٌ وطلبٌ بلا كبتن
export const getCaptainMapAreas = (
  country: import("@/api/types").CountryCode,
  days: number,
  filters: { approval?: "approved" | "pending"; category?: string } = {},
) =>
  api.get<import("@/api/types").CaptainMapAreas>("/admin/captains-map/areas", {
    query: { country_code: country, days, ...filters },
  });

// ── **الإحصاءاتُ وحرارةُ الطلب** (أمرُ المالك ١٩/١٢ §٤) — من ملخّصٍ ساعيٍّ في الخادم، والفترةُ ١ أو ٧ أو ٣٠ يوماً
export const getDemandStats = (country: CountryCode, days: 1 | 7 | 30, includeTest = false) =>
  api.get<import("@/api/types").DemandStats>("/admin/demand-stats", {
    query: { country_code: country, days, include_test: includeTest },
  });
export const getRiderStats = (country: CountryCode, userIds: string[]) =>
  api.get<{ user_id: string; rides: number; completed: number; peak_hour: number | null }[]>("/admin/demand-stats/riders", {
    query: { country_code: country, user_ids: userIds.join(",") },
  });
export const getDemandHeat =(country: CountryCode, days: 1 | 7 | 30, includeTest = false) =>
  api.get<{ days: number; cells: import("@/api/types").DemandCell[] }>("/admin/demand-stats/heat", {
    query: { country_code: country, days, include_test: includeTest },
  });

// ── **الاعتمادُ الآليُّ للوثائق** (البند ٨، SPEC §١٣٦) — مدقَّقٌ في الخادم، ويُلغى
export const getDocumentAuto = (country: CountryCode) =>
  api.get<import("@/api/types").DocumentAutoRules>("/admin/document-auto", { query: { country } });
export const setDocumentAuto = (body: { country_code: CountryCode; doc_type: string; enabled: boolean }) =>
  api.put<import("@/api/types").DocumentAutoRules>("/admin/document-auto", body);
export const revokeDocumentAuto = (documentId: string, reason?: string) =>
  api.post<import("@/api/types").DocumentAutoRow>(`/admin/document-auto/${documentId}/revoke`, reason ? { reason } : {});

// ═══════════════════ «الكباتن المؤسِّسون» (SPEC §١٤٤)

export const listFounders = (query: { country?: CountryCode; q?: string; wall?: boolean }) =>
  api.get<import("@/api/types").FounderRow[]>("/admin/founders", { query });
export const getFounderSettings = (country: CountryCode) =>
  api.get<import("@/api/types").FounderSettings>("/admin/founders/settings", { query: { country } });
/** **إعداداتُ دولةٍ واحدة** (§١٤٤-ب) — للمالك وحده */
/** **مفتاحُ «كباتن المؤسِّسين»** — يُظهر أزرارَ المؤسِّس في تطبيق الكابتن أو يخفيها؛ لا مالَ فيه، ومُدقَّق */
export const setFoundersEnabled = (country: CountryCode, enabled: boolean) =>
  api.put<import("@/api/types").FounderSettings>("/admin/founders/settings/enabled", { enabled }, { query: { country } });
/** **هديّةُ سيارة المؤسِّس** (أمرُ المالك ٢٠٢٦-١٢-١٦ الثاني) — للمالك وحدَه، ومُدقَّق */
export const setFounderCarGift = (country: CountryCode, mode: import("@/api/types").FounderCarGiftMode) =>
  api.put<import("@/api/types").FounderSettings>("/admin/founders/settings/car-gift", { mode }, { query: { country } });
export const saveFounderSettings = (country: CountryCode, body: { max_founders: number | null; ends_on: string }) =>
  api.put<import("@/api/types").FounderSettings>("/admin/founders/settings", body, { query: { country } });

export const runFounderInitial = (firstDriverId: string) =>
  api.post<import("@/api/types").FounderSettings>("/admin/founders/initial", { first_driver_id: firstDriverId });

/** **الترتيبُ اليدويّ** (§١٤٤-ب، للمالك) — كلٌّ يعيد قائمةَ الدولة مرقّمةً متّصلة */
export const moveFounder = (driverId: string, position: number) =>
  api.put<import("@/api/types").FounderRow[]>(`/admin/founders/${driverId}/position`, { position });
export const removeFounder = (driverId: string, reason: string) =>
  api.post<import("@/api/types").FounderRow[]>(`/admin/founders/${driverId}/remove`, { reason });
export const addFounder = (body: { driver_id: string; position: number | null; reason: string | null }) =>
  api.post<import("@/api/types").FounderRow[]>("/admin/founders", body);
export const listFounderCandidates = (country: CountryCode, q: string) =>
  api.get<import("@/api/types").FounderCandidate[]>("/admin/founders/candidates", { query: { country, q } });
export const listFounderAmbassadors = () => api.get<import("@/api/types").FounderAmbassadorRow[]>("/admin/founders/ambassadors");

// ═══════════════════ «التسعير الإضافيّ وجداول المدن» (SPEC §١٤٥) — الكتابةُ للمالك وحده

export const getSurcharges = (country: CountryCode) =>
  api.get<import("@/api/types").Surcharges>("/admin/surcharges", { query: { country_code: country } });
export const saveCountrySurcharge = (country: CountryCode, body: import("@/api/types").CountrySurchargeIn) =>
  api.put<import("@/api/types").Surcharges>(`/admin/surcharges/countries/${country}`, body);
export const saveCitySurcharge = (cityId: string, body: import("@/api/types").CitySurchargeIn) =>
  api.put<import("@/api/types").Surcharges>(`/admin/surcharges/cities/${cityId}`, body);
/** **مفتاحُ الطقس اليدويّ للمدينة** */
export const setCityWeather = (cityId: string, on: boolean) =>
  api.put<import("@/api/types").Surcharges>(`/admin/surcharges/cities/${cityId}/weather`, { on });
export const saveCityGeo = (cityId: string, body: { center_lat: string | null; center_lng: string | null; radius_km: string | null }) =>
  api.put<import("@/api/types").Surcharges>(`/admin/surcharges/cities/${cityId}/geo`, body);
export const saveCityPrices = (
  cityId: string,
  category: string,
  body: { base_fare: string; price_per_km: string; price_per_min: string; minimum_fare: string; enabled: boolean },
) => api.put<import("@/api/types").Surcharges>(`/admin/surcharges/cities/${cityId}/prices/${category}`, body);
export const previewSurcharge = (body: import("@/api/types").SurchargePreviewIn) =>
  api.post<import("@/api/types").SurchargePreview>("/admin/surcharges/preview", body);

// ── «حصّالة الكابتن» (SPEC §١٤٦) — للمالك وحدَه ──
export const getSavingsSettings = (country: CountryCode) =>
  api.get<import("@/api/types").SavingsSettings>(`/admin/savings/settings/${country}`);
export const saveSavingsSettings = (country: CountryCode, body: import("@/api/types").SavingsSettingsIn) =>
  api.put<import("@/api/types").SavingsSettings>(`/admin/savings/settings/${country}`, body);
export const getSavingsTotals = (country: CountryCode) =>
  api.get<import("@/api/types").SavingsTotals>("/admin/savings/totals", { query: { country_code: country } });

// ------------------------------------------- «بطاقات المؤسس» وتوقيعُ المالك (الأمرُ السابع، §١٤٩)

export const getFounderCard = (driverId: string) => api.get<import("@/api/types").FounderCard>(`/admin/drivers/${driverId}/founder-card`);
/** **قيدُ التنزيل قبل الملفّ** — من، وأيُّ كابتن، وأيُّ قالب */
export const recordFounderExport = (driverId: string, template: string) =>
  api.post<void>(`/admin/drivers/${driverId}/founder-card/exports`, { template });

async function sessionBlob(path: string): Promise<Blob | null> {
  const answer = await fetch(`${API_URL}${path}`, { headers: { Authorization: `Bearer ${tokens.access() ?? ""}` } });
  if (answer.status === 404) return null;
  if (!answer.ok) throw new Error("تعذّر التحميل");
  return answer.blob();
}

/** **الصورةُ المعتمدةُ للكابتن** — و`null` ⇐ الحرف */
export const founderCardPhoto = (driverId: string) => sessionBlob(`/admin/drivers/${driverId}/founder-card/photo`);
export const getOwnerSignatureMeta = () => api.get<import("@/api/types").OwnerSignature>("/admin/brand/owner-signature/meta");
/** **ملفُّ التوقيع** — و`null` ⇐ الخربشة */
export const ownerSignatureBlob = () => sessionBlob("/admin/brand/owner-signature");
export const uploadOwnerSignature = (file: File) => upload<import("@/api/types").OwnerSignature>("/admin/brand/owner-signature", file);

// ── أزرارُ الشريط العائم لكلِّ تطبيقٍ ودولة (أمرُ المالك ٢٠٢٦-١٢-١٠، البند ٧)
export const getNavBars = (country: CountryCode) => api.get<import("@/api/types").NavBars>(`/admin/nav-bars/${country}`);

export const saveNavBar = (country: CountryCode, app: import("@/api/types").NavBarApp, items: string[]) =>
  api.put<import("@/api/types").NavBars>(`/admin/nav-bars/${country}/${app}`, { items });

// ── موعدُ دفع الخادم (أمرُ المالك ٢٠٢٦-١٢-١٥ الثاني، ٦) — للمالك وحدَه، والكتابةُ بقيد تدقيق؛ لا دفعَ من هنا
export interface ServerBilling {
  provider: string;
  label: string;
  paid_until: string | null;
  days_left: number | null;
  confirmed_at: string | null;
  confirmed_by_name: string | null;
  alert_days: number[];
}
export const getServerBilling = () => api.get<ServerBilling[]>("/admin/server-billing");
export const saveServerPaidUntil = (provider: string, paidUntil: string | null) =>
  api.put<ServerBilling>(`/admin/server-billing/${provider}`, { paid_until: paidUntil });
export const confirmServerPaid = (provider: string) => api.post<ServerBilling>(`/admin/server-billing/${provider}/confirm`, {});

// ── وضعُ الثلج في الافتتاحيّة (قرارُ المالك ٢٠٢٦-١٢-١٠ مساءً) — مطفأٌ افتراضاً، والكتابةُ `settings.write` وبقيد تدقيق
export const getSnow = () => api.get<import("@/api/types").SnowSetting>("/admin/seasonal/snow");

export const saveSnow = (body: { enabled: boolean; starts_on: string | null; ends_on: string | null }) =>
  api.put<import("@/api/types").SnowSetting>("/admin/seasonal/snow", body);

// ------------------------------------------------------------ «تابعنا» (SPEC §١٦٣) — لكلِّ دولةٍ حساباتُها، وكلُّ كتابةٍ بقيد تدقيق

type SocialLinkBody = Partial<
  Pick<import("@/api/types").SocialLink, "network" | "label" | "url" | "show_rider" | "show_captain" | "show_site" | "hidden">
>;

export const listSocialLinks = (country: import("@/api/types").CountryCode) =>
  api.get<{ links: import("@/api/types").SocialLink[] }>("/admin/social-links", { query: { country_code: country } });

export const createSocialLink = (body: SocialLinkBody & { country_code: import("@/api/types").CountryCode }) =>
  api.post<import("@/api/types").SocialLink>("/admin/social-links", body);

export const updateSocialLink = (id: string, body: SocialLinkBody) =>
  api.patch<import("@/api/types").SocialLink>(`/admin/social-links/${id}`, body);

export const reorderSocialLinks = (body: { country_code: import("@/api/types").CountryCode; ids: string[] }) =>
  api.put<{ links: import("@/api/types").SocialLink[] }>("/admin/social-links/order", body);

export const listSocialLinkLog = () =>
  api.get<{ entries: import("@/api/types").SocialLinkLogEntry[] }>("/admin/social-links/log");

// ===================================================================== لوحةُ العروض (أمرُ المالك ٢٠٢٦-١٢-١٢ الثالث)

export const getOffersBoard = (country: CountryCode) =>
  api.get<OffersBoard>(`/admin/offer-board?country_code=${country}`);
export const updateBoardOffer = (id: string, payload: Record<string, unknown>) =>
  api.patch<BoardOffer>(`/admin/offer-board/${id}`, payload);
export const getBoardOfferLog = (id: string) => api.get<OfferLogRow[]>(`/admin/offer-board/${id}/log`);
export const setWomenServiceState = (country: CountryCode, state: WomenServiceState) =>
  api.put<{ state: WomenServiceState }>(`/admin/offer-board/women-service?country_code=${country}`, { state });
export const getCaptainInvites = (country: CountryCode) =>
  api.get<CaptainInvitesRow[]>(`/admin/offer-board/captain-invites?country_code=${country}`);

/** **تفضيلاتُ الرحلة** (SPEC §١٦٦) — قائمةُ كلِّ دولةٍ بترتيبها؛ الحفظُ يرسلها كاملةً، والغائبُ يُطفأ لا يُحذف */
export interface TripPreferenceOption {
  key: string;
  label: string;
  label_fr: string | null;
  sort_order: number;
  enabled: boolean;
}
export const listTripPreferences = (country: CountryCode) =>
  api.get<TripPreferenceOption[]>("/admin/settings/trip-preferences", { query: { country_code: country } });
export const saveTripPreferences = (
  country: CountryCode,
  options: { key: string; label: string; label_fr: string | null; enabled: boolean }[],
) => api.put<TripPreferenceOption[]>("/admin/settings/trip-preferences", { country_code: country, options });

/** **باقاتُ الركّاب** (SPEC §١٦٧) — كيلومتراتٌ بقيمتها بسعر يوم الشراء، والمسمّياتُ الثلاث، والخاسرةُ تُعلَّم */
export interface KmMoney {
  km: string;
  value: string;
}
export interface RiderPackageSettings {
  enabled: boolean;
  opening_km: string;
  /** **الحدُّ الأدنى للخصم لكلِّ رحلة** (أمرُ المالك ١٤/١٢) */
  min_trip_km: string;
  max_trip_km: string;
  rollover_cap_km: string;
  surge_mode: "exempt" | "scaled" | "disabled" | "taxo_pays";
  price_change_mode: "scale" | "taxo_absorbs" | "purchase_price";
}
export interface RiderPackagePlanRow {
  id: string;
  name: string;
  name_fr: string | null;
  km: string;
  price: string;
  days: number;
  vehicle_category: string;
  is_active: boolean;
  sort_order: number;
  /** خصمٌ اختياريّ (٦و) — `null` = بلا خصم */
  discount_percent: string | null;
  discount_ends_at: string | null;
  price_to_pay: string;
  price_per_km: string;
  worst_cost_per_km: string;
  losing: boolean;
  sold: number;
  sold_value: string;
  subscribers_now: number;
  renewed: number;
  km_sold: KmMoney;
  km_used: KmMoney;
  km_remaining: KmMoney;
  km_expired: KmMoney;
  paid_to_captains: string;
  profit: string;
}
export interface RiderPackageStats {
  country: CountryCode;
  currency: string;
  start: string;
  end: string;
  settings: RiderPackageSettings;
  sold: number;
  sold_value: string;
  subscribers_now: number;
  renewed: number;
  km_sold: KmMoney;
  km_used: KmMoney;
  km_remaining: KmMoney;
  km_expired: KmMoney;
  paid_to_captains: string;
  profit: string;
  losing_plans: number;
  plans: RiderPackagePlanRow[];
}
export interface RiderPackageRow {
  id: string;
  plan_id: string;
  km_bought: string;
  price: string;
  price_per_km: string;
  km_left: string;
  value_left: string;
  starts_at: string;
  expires_at: string;
  auto_renew: boolean;
  paid_via: "wallet" | "cash_office";
  closed: boolean;
  renewed: boolean;
}
export interface RiderPackageEntryRow {
  id: string;
  package_id: string;
  kind: "purchase" | "ride" | "ride_refund" | "rollover_out" | "rollover_in" | "expire" | "adjust" | "refund";
  km: string;
  value: string;
  ride_id: string | null;
  reason: string | null;
  created_at: string | null;
}
export interface RiderPackageSubscriber {
  rider_id: string;
  name: string;
  country: CountryCode;
  km: string;
  value: string;
  packages: RiderPackageRow[];
  entries: RiderPackageEntryRow[];
}
export interface RiderPackagePlanInput {
  name: string;
  name_fr: string | null;
  km: string;
  price: string;
  days: number;
  vehicle_category: string;
  is_active: boolean;
  sort_order: number;
  discount_percent: string | null;
  discount_ends_at: string | null;
}
export const riderPackageStats = (country: CountryCode, start?: string, end?: string) =>
  api.get<RiderPackageStats>("/admin/rider-packages/stats", {
    query: { country_code: country, ...(start ? { start } : {}), ...(end ? { end } : {}) },
  });
export const saveRiderPackageSettings = (country: CountryCode, settings: RiderPackageSettings) =>
  api.put<RiderPackageSettings>(`/admin/rider-packages/settings/${country}`, settings);
export const createRiderPackagePlan = (country: CountryCode, plan: RiderPackagePlanInput) =>
  api.post<RiderPackagePlanRow>(`/admin/rider-packages/plans/${country}`, plan);
export const updateRiderPackagePlan = (planId: string, plan: RiderPackagePlanInput) =>
  api.put<RiderPackagePlanRow>(`/admin/rider-packages/plan/${planId}`, plan);
export const findRiderPackageSubscriber = (country: CountryCode, q: string) =>
  api.get<RiderPackageSubscriber>("/admin/rider-packages/subscriber", { query: { q, country_code: country } });
export const activateRiderPackageCash = (riderId: string, planId: string, note: string) =>
  api.post<RiderPackageSubscriber>("/admin/rider-packages/activate-cash", { rider_id: riderId, plan_id: planId, note });
export const adjustRiderPackage = (packageId: string, km: string, reason: string) =>
  api.post<RiderPackageSubscriber>(`/admin/rider-packages/${packageId}/adjust`, { km, reason });
export const refundRiderPackage = (packageId: string, reason: string) =>
  api.post<RiderPackageSubscriber>(`/admin/rider-packages/${packageId}/refund`, { reason });

/** **«الحسابات»** (SPEC §١٦٧) — مبنيّةٌ على «ماليّة الدولة»، ودولةٌ وعملتُها وحدَها */
export interface AccountsLine {
  key: string;
  label: string;
  amount: string;
  hint: string;
}
export interface AccountsView {
  country: CountryCode;
  currency: string;
  from: string;
  to: string;
  income: AccountsLine[];
  income_total: string;
  expenses: AccountsLine[];
  expense_total: string;
  net: string;
  receivable: AccountsLine[];
  payable: AccountsLine[];
  withdrawals: { id: string; name: string; amount: string; status: string; since: string }[];
  withdrawals_total: string;
  topups: AccountsLine[];
  manual_expenses: { id: string; spent_on: string; category: string; amount: string; note: string | null }[];
  expense_categories: string[];
}
export const accountsView = (country: CountryCode, period: string) =>
  api.get<AccountsView>("/admin/accounts", { query: { country_code: country, period } });
export const addAccountsExpense = (
  country: CountryCode,
  expense: { spent_on: string; category: string; amount: string; note: string | null },
) => api.post<{ id: string; amount: string }>(`/admin/accounts/expenses/${country}`, expense);

// ------------------------------------------------------------ الدفعُ بكليك في الأردن (أمرُ المالك ١٨/١٢)

/** **الطابور** — الأقدمُ أوّلاً؛ للموظّف الماليّ */
export const listCliqPayments = (params: { status?: PaymentRequestStatus; all?: boolean }) =>
  api.get<CliqPayment[]>("/admin/cliq", { query: params });

/** **الإيصالُ للموظّف الماليّ وحدَه** — من `blob:` بالجلسة، لا رابطَ عامّاً */
export const cliqReceiptBlob = (id: string) => protectedBlob(`/admin/cliq/${id}/receipt`, "تعذّر فتح الإيصال");

/** **الاعتمادُ بمبلغ كشف الحساب** — فارغاً «بمبلغه كما ادّعى» */
export const approveCliqPayment = (id: string, credited: string) =>
  api.post<CliqPayment>(`/admin/cliq/${id}/approve`, { credited_amount: credited.trim() === "" ? null : credited.trim() });

export const rejectCliqPayment = (id: string, reason: string) => api.post<CliqPayment>(`/admin/cliq/${id}/reject`, { reason });

/** **بطاقةُ المالك** — والخادمُ يردّ غيرَه */
export const getCliqSettings = () => api.get<CliqSettings>("/admin/cliq/settings");

export const saveCliqSettings = (body: {
  alias: string | null;
  recipient: string | null;
  min_amount: string | null;
  max_amount: string | null;
  enabled: boolean;
}) => api.put<CliqSettings>("/admin/cliq/settings", body);

// ------------------------------------------------------------ المالُ في الرئيسيّة (إضافةُ المالك ١٨/١٢)

/** **بطاقةُ المال** — لمن له صلاحيّةٌ ماليّة؛ والخادمُ يردّ غيرَه ٤٠٣ */
export const getFinanceHome = (country?: CountryCode) =>
  api.get<FinanceHome>("/admin/finance-home", { query: { country_code: country } });

/** **الطلباتُ الماليّةُ المعلّقة بالأقدم** — زرُّ «المالية» */
// **تبويبُ الدولة** (أمرُ المالك ١٩/١٢): `country_code` يضيّق إلى دولة التبويب — فلا تظهر دفعةُ الجزائر على تبويب الأردن
export const getFinanceQueue = (params: { include_test?: boolean; country_code?: CountryCode } = {}) =>
  api.get<FinanceWaiting[]>("/admin/finance-home/queue", { query: params });

/** **ملخّصُ صفحة «المالية»** — اليومُ وآخرُ ٧ أيّامٍ لكلِّ دولة، وآخرُ المعتمد والمرفوض والسحب والاشتراكات بتفاصيلها (قراءةٌ وحدَها).
 * **و`include_test`** يُدخل مالَ حسابات التجربة موسوماً — **للمالك ونظيره الكامل**، والخادمُ يتجاهله لغيرهما (أمرُ المالك ١٩/١٢). */
export const getFinancePageSummary = (params: { include_test?: boolean; country_code?: CountryCode } = {}) =>
  api.get<FinancePageSummary>("/admin/finance-home/summary", { query: params });

// ── **فاتورةُ الرحلة المفصّلة** (أمرُ المالك ١٩/١٢) — القائمةُ والعرضُ والتنزيلُ والتصدير لمن له صلاحيّةٌ ماليّة، والتفعيلُ للمالك
export interface TripInvoiceRow {
  id: string;
  number: string;
  ride_id: string;
  country_code: CountryCode;
  currency: string;
  issued_at: string;
  issued_local: string;
  service: string;
  rider_total: string;
  captain_net: string;
}
export interface TripInvoiceLine {
  key: string;
  title: string;
  value: string;
  amount?: string;
  detail?: string;
}
export interface TripInvoiceDetail extends TripInvoiceRow {
  lines: {
    pickup?: string;
    dropoff?: string;
    payment_method?: string;
    fare?: TripInvoiceLine[];
    fare_total?: string;
    deductions?: TripInvoiceLine[];
    deductions_total?: string;
    captain_net?: string;
    rider_total?: string;
  };
}
export interface TripInvoiceSettings {
  country_code: CountryCode;
  enabled: boolean;
  starts_on: string | null;
  tax_percent: string | null;
  tax_base: string | null;
  social_security_percent: string | null;
  crossing_fee: string | null;
  fixed_subscription_commission: string | null;
}
export const getTripInvoices = (query: { country_code: CountryCode; from?: string; to?: string; limit?: number }) =>
  api.get<TripInvoiceRow[]>("/admin/trip-invoices", { query });
export const getTripInvoice = (id: string) => api.get<TripInvoiceDetail>(`/admin/trip-invoices/${id}`);
export const tripInvoiceAdminLink = (id: string) =>
  api.post<{ url: string; number: string; expires_in: number }>(`/admin/trip-invoices/${id}/link`, {});
export const getTripInvoiceSettings = () => api.get<TripInvoiceSettings[]>("/admin/trip-invoices/settings");
/** **التفعيلُ ويومُه وحدَهما من الشاشة** — والقيمُ التي لم يقرّرها المالكُ (الضريبة والضمان والعبور وعمولةُ الاشتراك) تُرسل كما هي */
export const saveTripInvoiceSettings = (row: TripInvoiceSettings) =>
  api.put<TripInvoiceSettings>(`/admin/trip-invoices/settings/${row.country_code}`, {
    enabled: row.enabled,
    starts_on: row.starts_on,
    tax_percent: row.tax_percent,
    tax_base: row.tax_base,
    social_security_percent: row.social_security_percent,
    crossing_fee: row.crossing_fee,
    fixed_subscription_commission: row.fixed_subscription_commission,
  });
/** **تصديرُ الفترة** ZIP (PDF لكلِّ فاتورة + Excel) بالجلسة إلى ملفّ */
export async function exportTripInvoices(country: CountryCode, from: string, to: string): Promise<void> {
  const url = new URL(`${API_URL}/admin/trip-invoices/export`);
  url.searchParams.set("country_code", country);
  url.searchParams.set("from", from);
  url.searchParams.set("to", to);
  const answer = await fetch(url.toString(), { headers: { Authorization: `Bearer ${tokens.access() ?? ""}` } });
  if (!answer.ok) {
    let message = "تعذّر تصديرُ الفواتير";
    try {
      message = ((await answer.json()) as { message?: string }).message ?? message;
    } catch {
      /* ردٌّ غيرُ مقروء — الرسالةُ العامّةُ تكفي */
    }
    throw new Error(message);
  }
  const named = /filename="([^"]+)"/.exec(answer.headers.get("content-disposition") ?? "");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(await answer.blob());
  link.download = named?.[1] ?? "taxo-trip-invoices.zip";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);
}

// ------------------------------------------------------------ التوصيل (أمرُ المالك ٢٦/١٢، `screens/delivery/`)

export const getDeliveryAttention = (country: CountryCode) =>
  api.get<DeliveryAttention>("/admin/delivery/attention", { query: { country_code: country } });

export const listDeliveryOrders = (
  country: CountryCode,
  filters: { live?: boolean; order_no?: string; merchant_id?: string } = {},
) => api.get<DeliveryOrderRow[]>("/admin/delivery/orders", { query: { country_code: country, limit: 100, ...filters } });

export const getDeliveryOrder = (id: string) => api.get<DeliveryOrderDetail>(`/admin/delivery/orders/${id}`);

export const cancelDeliveryOrder = (id: string, reason: string, note: string) =>
  api.post<DeliveryOrderDetail>(`/admin/delivery/orders/${id}/cancel`, { reason, note });

/** يُسحب من كابتنه **ويُعرض على غيره فوراً** */
export const unassignDeliveryOrder = (id: string, note: string) =>
  api.post<DeliveryOrderDetail>(`/admin/delivery/orders/${id}/unassign`, { note });

export const listDeliveryReports = (country: CountryCode, state: string) =>
  api.get<DeliveryReport[]>("/admin/delivery/reports", { query: { country_code: country, state, limit: 100 } });

export const deliveryReportPhotoBlob = (id: string, position: number) =>
  protectedBlob(`/admin/delivery/reports/${id}/photos/${position}`, "تعذّر فتح الصورة");

/** ما سيقع لو قُرّر هكذا — **يحسبه الخادمُ ولا يتحرّك شيء** */
export const quoteDeliveryReport = (id: string, decision: string, refund?: string) =>
  api.get<DeliveryReportQuote>(`/admin/delivery/reports/${id}/quote`, { query: { decision, refund_amount: refund } });

export const decideDeliveryReport = (id: string, body: DeliveryDecideBody) =>
  api.post<DeliveryReport>(`/admin/delivery/reports/${id}/decide`, body);

export const listDeliveryShortages = (country: CountryCode, state: string) =>
  api.get<DeliveryShortage[]>("/admin/delivery/shortages", { query: { country_code: country, state, limit: 100 } });

export const getDeliveryShortage = (orderId: string) => api.get<DeliveryShortage>(`/admin/delivery/shortages/${orderId}`);

/** **ما يُسجَّل على الكابتن يُسجَّل هنا وحدَه** — بمبلغه وسببه */
export const decideDeliveryShortage = (orderId: string, body: { decision: string; amount: string | null; note: string }) =>
  api.post<DeliveryShortage>(`/admin/delivery/shortages/${orderId}/decide`, body);

/** سلّمه الكابتنُ للمتجر بيده، أو كان القرارُ خطأً */
export const closeDeliveryShortage = (orderId: string, how: "paid_at_store" | "cancelled", note: string) =>
  api.post<DeliveryShortage>(`/admin/delivery/shortages/${orderId}/close`, { how, note });

export const listDeliveryDisputes = (country: CountryCode, state: string) =>
  api.get<DeliveryDispute[]>("/admin/delivery/disputes", { query: { country_code: country, state, limit: 100 } });

export const deliveryDisputePhotoBlob = (id: string) =>
  protectedBlob(`/admin/delivery/disputes/${id}/photo`, "تعذّر فتح الصورة");

export const decideDeliveryDispute = (id: string, option: string, note: string) =>
  api.post<DeliveryDispute>(`/admin/delivery/disputes/${id}/decide`, { option, note });

export const setDeliveryCustomerCash = (customerId: string, blocked: boolean, reason: string) =>
  api.put<{ customer_id: string; blocked: boolean; reason: string | null }>(`/admin/delivery/customers/${customerId}/cash`, {
    blocked,
    reason,
  });

export const listStoreSettlements = (country: CountryCode, status?: string) =>
  api.get<StoreSettlement[]>("/admin/delivery/settlements", { query: { country_code: country, status, limit: 100 } });

export const getSettlementTotals = (country: CountryCode, status?: string) =>
  api.get<SettlementTotals>("/admin/delivery/settlements/totals", { query: { country_code: country, status } });

export const getStoreSettlement = (id: string) => api.get<StoreSettlementDetail>(`/admin/delivery/settlements/${id}`);

/** **تسجيلُ ما دُفع خارج اللوحة** — لا يُحوَّل مالٌ من هنا */
export const payStoreSettlement = (id: string, channel: string, reference: string | null) =>
  api.post<StoreSettlementDetail>(`/admin/delivery/settlements/${id}/pay`, { channel, payment_reference: reference });

export const resolveStoreSettlement = (id: string, wasPaid: boolean, note: string) =>
  api.post<StoreSettlementDetail>(`/admin/delivery/settlements/${id}/resolve`, { was_paid: wasPaid, note });

/** حوالاتُ شحنٍ من زبائن التوصيل — **والتأكيدُ والرفضُ من بابَي الشحن** (`confirmTopup` · `rejectTopup`) */
export const listCustomerTopups = (country: CountryCode) =>
  api.get<CustomerTopup[]>("/admin/delivery/topups", { query: { country_code: country, limit: 100 } });

export const getDeliveryStats = (country: CountryCode, from?: string, to?: string) =>
  api.get<DeliveryStats>("/admin/delivery/report", { query: { country_code: country, from, to } });

export const getCaptainDeliveryRules = (driverId: string) =>
  api.get<CaptainDeliveryRules>(`/admin/delivery/drivers/${driverId}`);

export const setCaptainDeliveryRules = (driverId: string, patch: CaptainRulesPatch) =>
  api.patch<CaptainDeliveryRules>(`/admin/delivery/drivers/${driverId}`, patch);

/** كابتنٌ دفع في المكتب أو بحوالة — والمفتاحُ يمنع أن تُسجَّل الضغطةُ مرّتين */
export const recordCaptainDebtPayment = (
  driverId: string,
  body: { amount: string; channel: string; note: string | null; request_key: string },
) => api.post<DebtPaid>(`/admin/delivery/drivers/${driverId}/debt-payments`, body);

export const getDeliverySettings = (country: CountryCode) =>
  api.get<DeliverySettings>(`/admin/delivery/settings/${country}`);

export const saveDeliverySettings = (country: CountryCode, patch: Partial<DeliverySettings>) =>
  api.patch<DeliverySettings>(`/admin/delivery/settings/${country}`, patch);

export const setDeliveryCommission = (country: CountryCode, percent: string, startsAt: string | null) =>
  api.put<DeliverySettings>(`/admin/delivery/settings/${country}/commission`, { percent, starts_at: startsAt });

export const setDeliveryServiceFee = (
  country: CountryCode,
  fee: { fixed: string; percent: string; max: string },
  startsAt: string | null,
) => api.put<DeliverySettings>(`/admin/delivery/settings/${country}/service-fee`, { ...fee, starts_at: startsAt });

export const setDeliveryBillingMode = (country: CountryCode, mode: string, startsAt: string | null) =>
  api.put<DeliverySettings>(`/admin/delivery/settings/${country}/billing-mode`, { billing_mode: mode, starts_at: startsAt });

export const dropDeliveryScheduled = (country: CountryCode, knob: string) =>
  api.del<DeliverySettings>(`/admin/delivery/settings/${country}/scheduled/${knob}`);

export const getDisputeChoices = (country: CountryCode) =>
  api.get<DisputeChoice[]>(`/admin/delivery/settings/${country}/dispute-options`);

/** **القائمةُ كاملةٌ في كلِّ حفظ** — وما غاب عنها يعود مقفلاً */
export const approveDisputeChoices = (country: CountryCode, approved: string[]) =>
  api.put<DisputeChoice[]>(`/admin/delivery/settings/${country}/dispute-options`, { approved });

export const listCashierDevices = (country: CountryCode, filters: { status?: string; merchant_id?: string } = {}) =>
  api.get<CashierDevice[]>("/admin/delivery/devices", { query: { country_code: country, limit: 100, ...filters } });

export const addCashierDevice = (country: CountryCode, serial: string, model: string) =>
  api.post<CashierDevice>("/admin/delivery/devices", { country_code: country, serial, model });

export const setCashierTerms = (id: string, patch: CashierTermsPatch) =>
  api.patch<CashierDevice>(`/admin/delivery/devices/${id}`, patch);

/** **الرمزُ يصل هنا مرّةً واحدة** — لا بابَ يعيده */
export const assignCashierDevice = (id: string, branchId: string) =>
  api.post<CashierDeviceCode>(`/admin/delivery/devices/${id}/assign`, { branch_id: branchId });

export const setCashierStatus = (id: string, status: string, note: string) =>
  api.post<CashierDevice>(`/admin/delivery/devices/${id}/status`, { status, note });

export const listStores = (country: CountryCode, filters: { status?: string; q?: string } = {}) =>
  api.get<StoreList>("/admin/merchants", { query: { country_code: country, limit: 100, ...filters } });

export const getStore = (id: string) => api.get<StoreFile>(`/admin/merchants/${id}`);

export const getStoreMenu = (id: string) => api.get<StoreMenu>(`/admin/merchants/${id}/menu`);

export const storeDocumentBlob = (id: string, documentId: string) =>
  protectedBlob(`/admin/merchants/${id}/documents/${documentId}/file`, "تعذّر فتح الوثيقة");

export const reviewStoreDocument = (id: string, documentId: string, approved: boolean, note: string | null) =>
  api.post<StoreFile>(`/admin/merchants/${id}/documents/${documentId}/review`, { approved, note });

export const approveStore = (id: string, cycle: string) =>
  api.post<StoreFile>(`/admin/merchants/${id}/approve`, { settlement_cycle: cycle });

export const rejectStore = (id: string, reason: string) =>
  api.post<StoreFile>(`/admin/merchants/${id}/reject`, { reason });

export const suspendStore = (id: string, reason: string) =>
  api.post<StoreFile>(`/admin/merchants/${id}/suspend`, { reason });

export const reactivateStore = (id: string) => api.post<StoreFile>(`/admin/merchants/${id}/reactivate`);

export const setStoreTerms = (id: string, patch: StoreTermsPatch) =>
  api.patch<StoreFile>(`/admin/merchants/${id}/terms`, patch);

export const listStoreDocumentTypes = (country: CountryCode) =>
  api.get<StoreDocumentType[]>(`/admin/merchants/document-types/${country}`);

export const addStoreDocumentType = (body: { country_code: CountryCode; key: string; name: string; required: boolean }) =>
  api.post<StoreDocumentType>("/admin/merchants/document-types", body);

/** **يُطفأ ولا يُحذف** — وثائقُ متاجرَ قائمةٍ تحمل رمزَه */
export const updateStoreDocumentType = (id: string, patch: { name?: string; required?: boolean; is_active?: boolean }) =>
  api.patch<StoreDocumentType>(`/admin/merchants/document-types/${id}`, patch);
