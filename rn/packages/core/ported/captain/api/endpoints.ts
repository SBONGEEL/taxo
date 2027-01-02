/** كلُّ نداءٍ للخلفية باسمه ومساره — لا سلسلةَ مسارٍ في شاشة.
 *
 * تُضاف المسارات هنا مع الشاشة التي تحتاجها لا قبلها: قائمةٌ من نداءاتٍ لا
 * يستدعيها أحد تُصدّق نفسها ثم تُكتشف خاطئةً حين تُستعمل أول مرة.
 */

import type { GiftCardCode, GiftHistoryRow, GiftOrderRow, GiftRole, GiftStanding, GiftStore } from "@/api/types";
import type { CaptainOffers, MyCommitment, MyLaunchCampaign, MyOfferDiscounts } from "@/api/types";
export type { MyCommitment, MyLaunchCampaign, MyOfferDiscounts };
import type { RouteStep } from "@/lib/next-instruction";
import type { WeeklyDigest } from "@/api/types";
import type { UploadOptions } from "@/api/client";
import { API_URL, ApiError, api, sendForm, tokens, upload } from "@/api/client";
import type {
  MyPaymentRequest,
  PayMethods,
  PaymentCheckout,
  PaymentRequestPurpose,
  TaxoCardRedeemed,
  CaptainSales,
  CaptainQuote,
  CaptainPurchase,
  CaptainCard,
  CaptainCardCode,
} from "@/api/types";
import type {
  CallAnswer,
  MapPlaceSpot,
  CallStart,
  ChatMessage,
  ChatReport,
  ChatReportReason,
  ChatThread,
  RideCall,
  ErrorReportBody,
  CaptainUnconfirmed,
  CliqDeclare,
  CliqSubscriptionClaim,
  MyProgress,
  Advance,
  AdvanceState,
  DeletionState,
  AppConfig,
  AppVersion,
  AuthMethod,
  AuthResponse,
  CardOrder,
  ChallengeResponse,
  PhoneCheck,
  CountryCode,
  TestMarket,
  DocumentType,
  DocumentUpload,
  Driver,
  DriverDocuments,
  DriverProfile,
  DriverStatus,
  DriverSubscription,
  DriverWallet,
  LedgerDay,
  Earnings,
  GenderPreference,
  LoginResponse,
  MyInvite,
  MyReferrals,
  MySubscription,
  NearbyDriver,
  NotificationPreferences,
  OtpChannel,
  Payment,
  Rating,
  Ride,
  FounderCar,
  Garage,
  PendingGift,
  SkinStore,
  BuySkinResult,
  RideListItem,
  RidePayments,
  SavedCard,
  User,
  UserNotification,
  Vehicle,
  WalletTransaction,
  Withdrawal,
  WithdrawalMethod,
  DebtClaim,
  DriverDebtState,
  Storefront,
  PendingPolicy,
  RequiredPolicy,
  RecordedRoute,
  SubscriptionPlan,
  GuaranteeCancelCost,
  GuaranteeOffer,
  CommuteOffer,
  IntercityRoute,
  IntercityTrip,
} from "@/api/types"; import { tr } from "@/lib/i18n";

// ------------------------------------------------------------ الإعدادات

/** **يبدأ جلسةَ عرض** (SPEC §٧٦-ن) — بلا حساب، وبحدٍّ لكلِّ جهازٍ وعنوان؛ ورمزُها لا يفتح إلا «أرسل ملاحظة». */
export const startGuest = (deviceId: string) =>
  api.post<{ guest_id: string; token: string; retention_days: number }>(
    "/guest/sessions",
    { app: "driver", device_id: deviceId },
    { anonymous: true },
  );

export const getConfig = () =>
  api.get<AppConfig>("/config", { anonymous: true });

export const getAuthMethod = () =>
  api.get<AuthMethod>("/auth/method", { anonymous: true });

// ------------------------------------------------------------ المصادقة

/** `country_code` اختياري: شاشةُ الدخول في التصميم بلا منتقي دولة، والخلفية
 * تستنتجها من الصيغة الدولية (`core/phone.py::resolve_phone`) وترفض بعبارةٍ
 * صريحة ما ليس دولياً — فلا تخترع الواجهة استنتاجاً من عندها. */
/** **التطبيقُ يُعلن نفسَه في كل بابٍ يُصدر جلسة** (`core/app_scope.py`).
 *
 * قرارُ المالك 2026-08-15: كلُّ تطبيقٍ لدوره وحدَه، و`admin`/`support` لا
 * يدخلان تطبيقَي الراكب والكبتن. والرفضُ في الخلفية — وهذا الحقلُ هو ما
 * يجعلها تعرف من يسأل. **ودعوى تضييقٍ لا توسيع**: من ادّعى تطبيقاً ليس دورَه
 * مَنَع نفسَه ولم ينل شيئاً.
 */
export const CLIENT_APP = "driver";

export const login = (
  phone: string,
  password: string,
  country_code?: CountryCode,
) =>
  api.post<LoginResponse>(
    "/auth/login",
    { phone, password, country_code, app: CLIENT_APP },
    { anonymous: true },
  );

/** **«أرسل رمز الدخول»** (أمرُ المالك ٢٠٢٦-١٢-٠٩ التاسع/A، SPEC §١٥٤) — الجوابُ واحدٌ أكان للرقم حسابٌ أم لا. */
export const startLoginChallenge = (
  phone: string,
  country_code: CountryCode,
  channel?: OtpChannel,
  email?: string,
) =>
  api.post<ChallengeResponse>(
    "/auth/login/otp/challenge",
    { phone, country_code, channel, email: email || undefined, app: CLIENT_APP },
    { anonymous: true },
  );

/** **الدخولُ بالرقم والرمز وحدَهما** — لا كلمةَ مرور (التاسع/A ١–٢). وجوابُه جوابُ `login` نفسُه: جلسةٌ، أو عاملٌ ثانٍ، أو عرضُ إضافة الدور. */
export const loginWithCode = (phone: string, verification_token: string, country_code: CountryCode) =>
  api.post<LoginResponse>(
    "/auth/login/otp",
    { phone, verification_token, country_code, app: CLIENT_APP },
    { anonymous: true },
  );

export const getMe = () => api.get<User>("/auth/me");

/** **«ألهذا الرقم حسابٌ؟» قبل الرمز** (قرارُ المالك ٢٠٢٦-١١-٠٢، SPEC §٢٣.٢-أ) — رقمٌ له حسابٌ يُقاد إلى الدخول بلا رمز تحقّق. */
export const checkSignupPhone = (phone: string, country_code: CountryCode, device_id: string) =>
  api.post<PhoneCheck>(
    "/auth/phone-check",
    { phone, country_code, app: "driver", device_id },
    { anonymous: true },
  );

/** تحدّي إثبات الرقم عند **التسجيل** — مسارٌ غير مسار الاستعادة. */
export const startSignupChallenge = (
  phone: string,
  country_code: CountryCode,
  channel?: OtpChannel,
  email?: string,
) =>
  api.post<ChallengeResponse>(
    "/auth/challenge",
    { phone, country_code, channel, email: email || undefined },
    { anonymous: true },
  );

/** التسجيل: الإثبات وكلمةُ المرور في **طلبٍ واحد** — فلا حساب بلا كلمة مرور
 * ولا إثباتٌ يفتح جلسةً وحده (SPEC القسم 11/1). */
/** **ما يلزم قبولُه** لهذا التطبيق وهذا السوق (البند ١٠، §34).
 *
 * **و`app=driver` لا `rider`**: «نصُّ الكبتن يذكر رفعَ رخصةٍ وبياناتِ مركبةٍ
 * وحسابَ صرف» (§34-٢) — **ووثيقةٌ واحدةٌ للاثنين تَعِد الراكبَ بما لا يخصّه**. */
export const requiredPolicies = (country_code: CountryCode) =>
  api.get<RequiredPolicy[]>(
    `/public/policies/required?country_code=${country_code}&app=driver`,
    { anonymous: true },
  );

/** **ما ينتظر إعادةَ قبوله** في هذا التطبيق (SPEC §٧٦-ع/٧ البند ٣) — **والحكمُ في الخلفية**: أيُّ نسخةٍ تُبرئ وما تغيّر. */
export const pendingPolicies = (app: "rider" | "driver") =>
  api.get<{ pending: PendingPolicy[] }>(`/account/policies/pending?app=${app}`);

/** **«أوافق»** — يكتب القبولَ بتاريخه ونسخته، ويعيد ما بقي (فارغاً حين تمّ). */
export const acceptPolicies = (app: "rider" | "driver", policy_ids: string[]) =>
  api.post<{ pending: PendingPolicy[] }>("/account/policies/accept", { app, policy_ids });

export const registerAccount = (payload: {
  phone: string;
  name: string;
  /** **لا تُرسل منذ التاسع/A** (SPEC §١٥٤) — يبقى الحقلُ في النوع لأن الخلفيّةَ تقبله من النسخ القديمة. */
  password?: string;
  country_code: CountryCode;
  verification_token?: string;
  /** **مدينةُ عمله** (§١٢٤) — من قائمة دولته. */
  city_id?: string;
  /** **ما وافق عليه بعينه** — والخلفيةُ ترفض التسجيل إن نقص منها واحدة. */
  accepted_policy_ids?: string[];
  /** رمزُ من دعاه — **اختياريّ** (أمرُ المالك ٢٠٢٦-١١-١٠)، والخلفيةُ ترفض المجهولَ بحقله قبل أن يُحرق رمزُ التحقّق. */
  referral_code?: string;
  /** **رمزُ رابط التتبّع** (§١٤١) — من أين جاء، والخلفيّةُ تُهمل المجهول. */
  source?: string;
  /** **تاريخُ الميلاد** «YYYY-MM-DD» (الأمرُ الثالثَ عشر، SPEC §١٦١) — للكبتن إلزاميٌّ في الشاشة، وللراكب اختياريّ. */
  date_of_birth?: string;
}) =>
  api.post<AuthResponse>(
    "/auth/register",
    { ...payload, role: "driver", app: CLIENT_APP },
    { anonymous: true },
  );

/** **إنهاءُ كلِّ الجلسات** (SPEC §60-ب/١) — كلُّ أجهزة الحساب، وهذا منها. */
export const revokeAllSessions = () => api.post<void>("/auth/sessions/revoke-all");

/** **الدخولُ بالبصمة بعد الخروج** (SPEC §60-ج) — إشعالٌ بجلسةٍ قائمة يعيد سرَّ الجهاز مرّةً، وصرفُه يفتح جلسةً جديدة **ويُدوِّره**،
 *  ونسيانُه («الدخول بحساب آخر») يُبطله. **والسرُّ لا يُقرأ للدخول إلا بعد البصمة** (`lib/biometric.unlockDeviceSecret`). */
export const enrollDeviceLogin = (deviceId: string) =>
  api.post<{ secret: string }>("/auth/device-login/enroll", { device_id: deviceId, app: "driver" });

export const deviceLogin = (deviceId: string, secret: string) =>
  api.post<AuthResponse & { device_secret: string }>(
    "/auth/device-login",
    { device_id: deviceId, secret, app: "driver" },
    { anonymous: true },
  );

export const forgetDeviceLogin = (deviceId: string, secret: string) =>
  api.post<void>("/auth/device-login/forget", { device_id: deviceId, secret, app: "driver" }, { anonymous: true });

export const logout = (refresh_token: string) =>
  api.post<void>("/auth/logout", { refresh_token });


// ------------------------------------------------------------ الأجهزة

export const registerDevice = (payload: {
  device_id: string;
  token: string;
  platform: string;
  /** **مجموعةُ القنوات التي على الجهاز فعلاً** (§٦١-ل) — وغيابُها حزمةٌ أقدم. */
  push_channels?: number;
  /** **إصدارُ الغلاف** (البند ١١) */
  app_version?: string;
}) => api.put<void>("/me/devices", payload);

export const unregisterDevice = (deviceId: string) =>
  api.del<void>(`/me/devices/${encodeURIComponent(deviceId)}`);

// ------------------------------------------------------------ الكبتن

export const getDriverProfile = () => api.get<DriverProfile>("/drivers/me");

/** ما يملك الكبتن تغييره من ملفه — `cliq_alias` اليوم (SPEC القسم 9). */
export const updateDriver = (payload: {
  cliq_alias?: string;
  gender_preference?: GenderPreference;
  /** إذنُ التجديد التلقائي (البند ١٤) — بيد الكبتن وحدَه. */
  auto_renew?: boolean;
  /** «طلبات المطار» (§٦٣-ج/٢) — بيده وحدَه، ويُكتب ولو كان مفتاحُ السوق مطفأً. */
  accepts_airport?: boolean;
}) => api.patch<Driver>("/drivers/me", payload);

export const addVehicle = (payload: {
  make: string;
  model: string;
  year: number;
  color: string;
  plate_number: string;
  // **ولا `category`** (SPEC §٩١-ب/٥): يعيّنها فريقُ TAXO عند مراجعة المركبة
}) => api.post<Vehicle>("/drivers/me/vehicles", payload);

// ------------------------------------------------------------ الرحلة

export const getActiveRide = () => api.get<Ride | null>("/rides/me/active?side=driver");

/** تعديلُ بيانات المركبة (`FUTURE-FEATURES` بند 43).
 *
 * **والجوابُ يقول ما وقع للاعتماد** (`approval_reverted`): تغييرُ ما تشهد
 * عليه رخصةُ المركبة يعيد الكبتن إلى المراجعة — نفس سياسة استبدال المستند.
 */
export const updateVehicle = (
  vehicleId: string,
  payload: Partial<{
    make: string;
    model: string;
    year: number;
    color: string;
    plate_number: string;
  }>,
) =>
  api.patch<{
    vehicle: Vehicle;
    approval_reverted: boolean;
    driver_status: DriverStatus;
  }>(`/drivers/me/vehicles/${vehicleId}`, payload);

/** ملخّصُ الأرباح — **مجموعٌ في الخلفية** بنافذة يوم الدولة (القسم 9 و12/7). */
/** «الطلب مرتفع» حول موقعه المبثوث (§٦٢-ج/٤٣) — **نعم/لا وحدَها**. */
export const getDemand = () => api.get<{ high: boolean }>("/drivers/me/demand");

export const getEarnings = (period: "today" | "week" | "month") =>
  api.get<Earnings>("/drivers/me/earnings", { query: { period } });

/** **«وجهتي»** (البند ١٥) — الوجهةُ الجارية وما بقي من مرّات اليوم. */
export interface DriverDestination {
  lat: number | null;
  lng: number | null;
  label: string | null;
  expires_at: string | null;
  daily_uses: number;
  uses_left: number;
}
/** **البحثُ الموحَّد عبر الخلفية** (`/places/search`) — بابُ الراكب نفسُه لكلِّ مستخدمٍ بجلسة، ودولتُه دولتُه؛ ولـ«وجهتي» هنا
 *  (SPEC §١٠٤/١٦). المحفوظةُ والأخيرةُ في الخادم بابُ الراكب، فلا تعود للكبتن إلا نتائجُ الأماكن */
export interface PlaceSearchItem {
  id: string;
  source: "saved" | "recent" | "taxo" | "learned" | "google" | "open" | "mapbox";
  name: string;
  address: string;
  lat: number | null;
  lng: number | null;
  place_id: string | null;
  distance_m: number | null;
  category?: string | null;
}
export interface PlaceSearchAnswer {
  items: PlaceSearchItem[];
  attribution: "google" | "open" | "mapbox" | null;
  attribution_text: string | null;
}
export const placeSearch = (q: string, near?: { lat: number; lng: number }, signal?: AbortSignal) =>
  api.get<PlaceSearchAnswer>("/places/search", { query: { q, ...(near ?? {}) }, signal });
export const getDestination = () => api.get<DriverDestination>("/drivers/me/destination");
export const setDestination = (payload: { lat: number; lng: number; label: string }) =>
  api.put<DriverDestination>("/drivers/me/destination", payload);
export const clearDestination = () => api.del<void>("/drivers/me/destination");

/** **بلاغُ مركز الأذونات** (SPEC §١٠٣/٢٨) — الأساسيّةُ المطفأةُ الآن، ليراها المشرفُ في درجه. **قراءةٌ لا قرار.** */
export const reportPermissions = (payload: { off: string[] }) => api.put<void>("/drivers/me/permissions", payload);

/** **إشاراتُ الجهاز** (SPEC §١٠٣ B/17 و25) — المقيسُ وحده؛ بلاغٌ لا حجب. */
export interface DeviceSignalsReport {
  mock_location?: boolean;
  rooted?: boolean;
  /** **محاكٍ لا هاتف** (§١١٤-ب) — من الغلاف الجديد وحدَه؛ الأقدمُ لا يرسله */
  emulator?: boolean;
}
export const reportDeviceSignals = (payload: DeviceSignalsReport) => api.put<void>("/drivers/me/device-signals", payload);

/** **خريطةُ الطلب** (البند ١٨) — خلايا بنحو كيلومترٍ آخرَ نصف ساعة، **بمستوىً ١…٣ لا عدد**. */
export const getHeatmap = () => api.get<{ lat: number; lng: number; level: number }[]>("/drivers/me/heatmap");

/** **«درجتي»** (البند ٣) — ٠–١٠٠ آخرَ ٣٠ يوماً ومكوّناتُها ٠…١، وأضعفُها بمفتاحه. **تُعرض حيث `enabled` وحدَه.** */
export interface MyQuality {
  enabled: boolean;
  score: number;
  parts: Record<string, number>;
  tips: { component: string; text: string }[];
  history: { day: string; score: number }[];
}
export const getMyQuality = () => api.get<MyQuality>("/drivers/me/quality");

/** **ملخّصُ الأسبوع الماضي** (البند ١٧) — سبعةُ أيامٍ كاملةٍ تنتهي بأمس، ومقارنتُها بالسبعة قبلها. */
export const getWeeklyDigest = () => api.get<WeeklyDigest>("/drivers/me/earnings/weekly");

/** سجل الرحلات — «للكبتن ما أُسند إليه»، ومعه ملخّصُ دفع كل صف (البند 19). */
export const listMyRides = (limit = 20, offset = 0) =>
  api.get<RideListItem[]>("/rides/me", { query: { limit, offset, side: "driver" } });

export const getRide = (rideId: string) => api.get<Ride>(`/rides/${rideId}`);

export const listRideRatings = (rideId: string) =>
  api.get<Rating[]>(`/rides/${rideId}/ratings`);

export const acceptRide = (rideId: string) =>
  api.post<Ride>(`/rides/${rideId}/accept`);

export const declineRide = (rideId: string) =>
  api.post<void>(`/rides/${rideId}/decline`);

/** **«سعر آخر»** (SPEC §٩٢-أ/٣) — على طلب «تفاوض» معروضٍ عليك الآن، **أعلى من سعر الراكب**؛ ويعود بمهلة جوابه التي تبقى بها
 *  بطاقتُك. والخلفيةُ تردّه بنصّها (يساوي سعرَه أو أقلّ · ليس مضاعفاً للوحدة · فوق السقف · عروضٌ كثيرة). */
export const counterFare = (rideId: string, amount: string) =>
  api.post<{ amount: string; expires_in_seconds: number }>(`/rides/${rideId}/counter`, { amount });

export const arriveRide = (rideId: string) =>
  api.post<Ride>(`/rides/${rideId}/arrive`);

/** **ورحلةٌ برمزٍ تبدأ به** (§٦٢-ج/٥، CW4) — وبلا رمزٍ بلا جسمٍ كما كان. */
export const startRide = (rideId: string, code?: string) =>
  api.post<Ride>(`/rides/${rideId}/start`, code ? { code } : undefined);

/** وصل الكبتنُ محطةً وسيطة — **من هنا يبدأ ختمُ الانتظار في الخلفية**. */
export const arriveAtStop = (rideId: string, stopId: string) =>
  api.post<Ride>(`/rides/${rideId}/stops/${stopId}/arrive`, {});

/** استئنافٌ — يُقفل العدّاد وتبدأ الساقُ التالية. */
export const resumeFromStop = (rideId: string, stopId: string) =>
  api.post<Ride>(`/rides/${rideId}/stops/${stopId}/resume`, {});

export const completeRide = (rideId: string) =>
  api.post<Ride>(`/rides/${rideId}/complete`);

/** `reason_code` سببٌ **مصنَّف**: `gender_mismatch` وحدها تُسقط الرسوم وتُدخل
 *  بلاغاً على الطرف الآخر، فلا تُترك لنصٍّ حر (المرحلة 10-ج). */
export const cancelRide = (
  rideId: string,
  reason: string,
  reasonCode?: "gender_mismatch" | "other",
) =>
  api.post<Ride>(`/rides/${rideId}/cancel`, {
    reason,
    reason_code: reasonCode ?? null,
  });

/** **«ارفض الطرد»** (§٦٣-ج/٤) — في طور «وصل» على رحلة طردٍ وحدَه (وغيرُه ٤٠٩)، **إلغاءٌ منه بسببٍ مصنَّف** (`parcel_refused`)
 *  **بلا مالٍ على أحد** — **فليس سبباً بين أسباب الإلغاء**، بل بابُه وحدَه: الخلفيةُ تكتب السببَ ولا يكتبه التطبيق. */
export const refuseParcel = (rideId: string) =>
  api.post<Ride>(`/rides/${rideId}/parcel-refuse`);

// ------------------------------------------------------------ الحجزُ المضمون (§٦٣-ج/٣)

/** «عروضٌ تنتظرك» — حجوزٌ مضمونةٌ في سوقه وفئةِ مركبته بلا كبتن، الأقربُ موعداً أوّلاً. **وفارغةٌ لمن حُجب** أو حيث
 *  الخدمةُ مطفأةٌ أو رسمُها صفر — فالفراغُ لا يُقرأ «لا طلبَ في السوق» وحدَه. */
export const listGuaranteeOffers = () =>
  api.get<GuaranteeOffer[]>("/drivers/me/guarantee-offers");

/** «القادمة» — ما قبله ولم يُنفَّذ بعد. **وبعد التأكيد يخرج منها**: صار رحلتَه الجارية. */
export const listMyGuarantees = () =>
  api.get<GuaranteeOffer[]>("/drivers/me/guarantees");

/** يقبله كبتنٌ واحد — **والثاني يجد ٤٠٩ `guarantee_taken`**، والمحجوبُ ٤٠٣ `guarantee_banned`. */
export const acceptGuarantee = (bookingId: string) =>
  api.post<GuaranteeOffer>(`/drivers/me/guarantees/${bookingId}/accept`);

/** **اعتذارٌ قبل التأكيد بلا أثر** — والحجزُ يعود مفتوحاً لغيره. وبعد التأكيد لا يُنادى هذا: الاعتذارُ إلغاءُ الرحلة من شاشتها. */
export const withdrawGuarantee = (bookingId: string) =>
  api.post<GuaranteeOffer>(`/drivers/me/guarantees/${bookingId}/withdraw`);

/** **«نعم، في الطريق»** — تُنشأ الرحلةُ مسنَدةً إليه وتعود هنا، **فتصير رحلتَه الجارية**. وقبل نافذة التأكيد ٤٠٩ بنصّها. */
export const confirmGuarantee = (bookingId: string) =>
  api.post<Ride>(`/drivers/me/guarantees/${bookingId}/confirm`);

/** **ثمنُ الإلغاء قبل «تأكيد الإلغاء»** (§٦٤-د) — يُسأل حين تُفتح ورقةُ الأسباب؛ و٤٠٤ لرحلة غيره. */
export const getGuaranteeCancelCost = (rideId: string) =>
  api.get<GuaranteeCancelCost>(`/drivers/me/rides/${rideId}/guarantee-cost`);

// ------------------------------------------------------------ المشوارُ الثابت (§٦٣-ج/٦)

/** «مشاويرُ تنتظر كبتناً» — اشتراكاتٌ قائمةٌ في سوقه بلا كبتنٍ معتمد، الأقربُ بدءاً أوّلاً. **وفارغةٌ حيث الخدمةُ مطفأةٌ أو خصمُها
 *  صفر** — فالفراغُ لا يُقرأ «لا مشاويرَ في السوق» وحدَه. **وبلا اسم الراكب ولا رقمه.** */
export const listCommuteOffers = () =>
  api.get<CommuteOffer[]>("/drivers/me/commute-offers");

/** «مشاويرُك» — القائمةُ التي اعتمدها. */
export const listMyCommutes = () =>
  api.get<CommuteOffer[]>("/drivers/me/commutes");

/** **«اعتمد المشوار»** — يصير معتمدَه بقبوله، **والثاني يجد ٤٠٩ برسالته** («اعتمد هذا المشوارَ كبتنٌ آخر»)؛ وغيرُ المشترك ٤٠٩ كذلك. */
export const approveCommute = (commuteId: string) =>
  api.post<CommuteOffer>(`/drivers/me/commutes/${commuteId}/approve`);

/** **«اعتذر عن المشوار»** — يُفكّ فيعود مفتوحاً لغيره. */
export const releaseCommute = (commuteId: string) =>
  api.post<CommuteOffer>(`/drivers/me/commutes/${commuteId}/release`);

// ------------------------------------------------------------ بين المدن (§٦٣-ج/٧)

/** **المساراتُ المفعَّلةُ في سوقه** — يختار منها رحلتَه، وسعراها من المالك. */
export const listIntercityRoutes = () =>
  api.get<IntercityRoute[]>("/drivers/me/intercity/routes");

/** **رحلاتُه** — الأحدثُ موعداً أوّلاً، **وتُقرأ ولو أُطفئت الخدمة**: ما أعلنه وحُجز فيه قائمٌ يكمل. والركّابُ فيها بأسمائهم قبل
 *  الانطلاق بساعة، وبأرقامهم عند الانطلاق وحدَه. */
export const listMyIntercityTrips = () =>
  api.get<IntercityTrip[]>("/drivers/me/intercity/trips");

/** **إعلانُ رحلة** — بلا تصريحٍ سارٍ ٤٠٣ `intercity_permit_required` بنصّه، وموعدٌ قبل المهلة أو مقاعدُ خارج حدِّها ٤٢٢ بنصّه.
 *  **والسعران يُجمَّدان من المسار هناك** — لا يُرسلان. */
export const postIntercityTrip = (body: { route_id: string; departs_at: string; seats: number; min_seats: number }) =>
  api.post<IntercityTrip>("/drivers/me/intercity/trips", body);

/** **الإلغاءُ قبل المهلة بلا أثرٍ عليه، ويُردّ للركّاب كاملاً** — وبعدها ٤٠٩ برسالتها («راجع الدعم»). */
export const cancelIntercityTrip = (tripId: string) =>
  api.post<IntercityTrip>(`/drivers/me/intercity/trips/${tripId}/cancel`);

/** **«انطلقتُ»** — وبلا حجزٍ ٤٠٩ برسالته. وبعده تصله أرقامُ ركّابه. */
export const departIntercityTrip = (tripId: string) =>
  api.post<IntercityTrip>(`/drivers/me/intercity/trips/${tripId}/depart`);

/** **«وصلتُ»** — يصله مالُ المقاعد المحفوظ في محفظته وعليه العمولة، **والسيارةُ النقديّةُ عمولتُها دَين** — كلُّه في الخلفية. */
export const completeIntercityTrip = (tripId: string) =>
  api.post<IntercityTrip>(`/drivers/me/intercity/trips/${tripId}/complete`);

// ------------------------------------------------------------ الدفع

/** **`/rides/…` لا `/payments/rides/…`**: راوترُ الدفع بلا بادئة، فالمسارُ
 *  المكرَّرُ يردّ 404 — وشاشةُ التحصيل تُرسم فارغةً بلا رسالة. قِيس في تشغيل
 *  المرحلة 13: الكبتنُ يُنهي الرحلة فيجد شاشةً بيضاء في اللحظة التي يقبض فيها. */
export const getRidePayments = (rideId: string) =>
  api.get<RidePayments>(`/rides/${rideId}/payments`);

/** «استلمت المبلغ» — تأكيدُ الكبتن هو ما يُثبّت دفعة الكاش (SPEC القسم 6.1). */
export const confirmPayment = (paymentId: string) =>
  api.post<Payment>(`/payments/${paymentId}/confirm`);

/** «لم يصلني» على دفعة كليك → تنتقل للوحة الإدارة (القسم 6.2) — **و«لم يدفع» على الكاش** حيث `unconfirmed_payments_enabled`
 *  مشتعل (§٦٤-ز)، ويُسأل الراكبُ فوراً «هل سلّمتَ المبلغ؟». */
export const disputePayment = (paymentId: string, reason: string) =>
  api.post<Payment>(`/payments/${paymentId}/dispute`, { reason });

// --------------------------- المدفوعاتُ غيرُ المؤكَّدة (`design/PAYMENTS-UNCONFIRMED.md`، SPEC §٦٤-ز)

/** **«ركّابٌ ينتظرون تأكيدك»** (§٦، C33) — الأقدمُ أوّلاً، ومعه ما أُتمّ آلياً ونافذتُه مفتوحة. و`blocked` شرطُ التوزيع نفسُه.
 *  ومطفأً تعود فارغةً بلا حجب. */
export const getMyUnconfirmedPayments = () =>
  api.get<CaptainUnconfirmed>("/drivers/me/payments/unconfirmed");

/** **«لم أستلم هذا المبلغ»** — اعتراضٌ على إتمامٍ آليٍّ خلال نافذته (§٢-٥) بسببٍ مكتوب (٣–٢٥٥). **لا يُعكس قيد**: يذهب إلى طابور
 *  الإدارة، والثاني ٤٠٩ `conflict`، وبعد النافذة ٤٠٩ `objection_window_closed`. */
export const objectAutoConfirm = (paymentId: string, reason: string) =>
  api.post<Payment>(`/payments/${paymentId}/object`, { reason });

export const rateRide = (rideId: string, stars: number, comment?: string) =>
  api.post<Rating>(`/rides/${rideId}/ratings`, { stars, comment });

// ------------------------------------------------------------ المال

/** محفظة الكبتن — مفتاحها `users.id` لا `drivers.id` (SPEC القسم 9). */
export const getDriverWallet = () => api.get<DriverWallet>("/wallet/me/driver");

/** دفتر المحفظة — قيودٌ لا تُعدَّل، فالتصحيح قيدٌ مضاد لا تحرير. */
export const listWalletTransactions = (limit = 20, offset = 0) =>
  api.get<WalletTransaction[]>("/wallet/me/transactions?wallet=driver", {
    query: { limit, offset },
  });

/** صافي كلِّ يومٍ في «الحركات» — بيوم الدولة. */
export const listLedgerDays = () => api.get<LedgerDay[]>("/wallet/me/driver/days");

export const listWithdrawals = (limit = 20, offset = 0) =>
  api.get<Withdrawal[]>("/wallet/me/withdrawals", { query: { limit, offset } });

/** طلب سحب — للكباتن وحدهم (القسم 7)، ولا قيد في الدفتر قبل `paid`. */
export const requestWithdrawal = (
  amount: string,
  method: WithdrawalMethod,
  /** **وجهةُ الصرف الجزائريّة** (SPEC §٧٣-هـ المرحلة ٤) — والأردنُ لا يرسلها */
  destination?: { payout_account: string; payout_holder: string },
) => api.post<Withdrawal>("/wallet/me/withdrawals", { amount, method, ...destination });

export const getMySubscription = () =>
  api.get<MySubscription>("/subscriptions/me");

export const getSubscriptionHistory = () =>
  api.get<DriverSubscription[]>("/subscriptions/me/history");

/** **الخططُ وحدَها** — لـ«عرض الباقات» عند من طلبُه قيد المراجعة (C32، §٦٢-ج/٣٣): **عرضٌ بلا شراء**، والخلفيةُ ترفض الشراءَ
 *  قبل الاعتماد (`require_purchasable`). **ومعها خصمُ هذا الكبتن محسوباً** من البانِي نفسِه الذي يخدم `/subscriptions/me`. */
export const listSubscriptionPlans = () =>
  api.get<SubscriptionPlan[]>("/subscriptions/plans");

/** الشراء بالبطاقة — يفتح عمليةً عند المزود ولا يُنشئ اشتراكاً قبل جوابه. */
export const buySubscriptionWithCard = (
  planId: string,
  options: { saveCard?: boolean; savedCardId?: string } = {},
) =>
  api.post<CardOrder>("/subscriptions/card", {
    plan_id: planId,
    save_card: options.saveCard ?? false,
    saved_card_id: options.savedCardId ?? null,
  });

/** حالُ الطلب بعد عودة المتصفح — تسأل الخلفيةُ المزودَ ثم تسوّي إن حُسم. */
export const getCardOrder = (cartId: string) =>
  api.get<CardOrder>(`/payments/card/orders/${cartId}`);

/** الشراء من المحفظة — القناة الفورية الوحيدة من التطبيق مع البطاقة. */
export const buySubscription = (planId: string, idempotencyKey: string) =>
  api.post<DriverSubscription>("/subscriptions", {
    plan_id: planId,
    idempotency_key: idempotencyKey,
  });

// ------------------------------------------------------------ الحساب

/** صندوق الوارد — أثرُ الحدث الدائم، يوجد ولو لم يُرسل Push (المرحلة 9-ب). */
export const listNotifications = (limit = 30, offset = 0) =>
  api.get<UserNotification[]>("/me/notifications", {
    query: { limit, offset },
  });

export const getUnreadCount = () =>
  api.get<{ unread: number }>("/me/notifications/unread-count");

/** `ids` غائبةً تعني «الكل» — وقائمةٌ فارغة صريحة تعني لا شيء. */
export const markNotificationsRead = (ids?: string[]) =>
  api.post<{ unread: number }>("/me/notifications/read", ids ? { ids } : {});

/** تفضيلاتُ الإشعارات — مفتاحٌ واحد: إشعارات العروض (SPEC القسم 11/8). */
export const getNotificationPreferences = () =>
  api.get<NotificationPreferences>("/me/notification-preferences");

/** **«نغمة الإشعارات»** — النغمةُ وحدَها، والإعلاناتُ لا تُمسّ */
export const setNotificationTone = (tone: string) =>
  api.put<NotificationPreferences>("/me/notification-preferences", { notification_tone: tone });

export const setNotificationPreferences = (marketing: boolean) =>
  api.put<NotificationPreferences>("/me/notification-preferences", {
    marketing_push_enabled: marketing,
  });

/** البطاقات المحفوظة — تُقرأ وتُحذف وتُجعل افتراضية، ولا تُضاف من هنا. */
export const listSavedCards = () => api.get<SavedCard[]>("/payments/cards");

export const makeCardDefault = (cardId: string) =>
  api.post<SavedCard>(`/payments/cards/${cardId}/default`);

export const deleteSavedCard = (cardId: string) =>
  api.del<void>(`/payments/cards/${cardId}`);

export const listDocuments = () =>
  api.get<DriverDocuments>("/drivers/me/documents");

/** **الصورةُ التي يراها الركّابُ الآن** (§١٠٩-هـ/٢) — المعتمَدة، أو السابقةُ ما دامت الجديدةُ تنتظر؛ ٤٠٤ ⇐ الحرف */
export const getMyLivePhoto = () => api.blob("/drivers/me/photo");
/** **حذفُ صورتي** — للمُعفاة وحدَها؛ والمطلوبةُ ٤٠٩ بسببها */
export const deleteMyPhoto = () => api.del<void>("/drivers/me/photo");

/** رفعُ مستند — `multipart` لا JSON، فيمر خارج `api.*` بعميلٍ يعرف الملفات. */
export const uploadDocument = (
  docType: DocumentType,
  file: File,
  options?: UploadOptions,
) => upload<DocumentUpload>(`/drivers/me/documents/${docType}`, file, options);

// ------------------------------------------------- إحالةُ السائقات (12-ح)

/** رمزي ومن سجّل به. **قراءةٌ وحدها**: الرمزُ يُولَّد مع الحساب، والإسنادُ في
 *  التسجيل، والدفعُ مهمةٌ دورية — فلا زرَّ «اطلب مكافأتي» يصير باباً ثانياً. */
export const getMyReferrals = () =>
  api.get<MyReferrals>("/me/referrals");

/** **«ادعُ واربح»** (أمرُ المالك ٢٠٢٦-١٢-٢٢) — رابطي لدعوة الركّاب وعدّاداتُه ومن دعوتُهم. */
export const getMyInvite = () => api.get<MyInvite>("/drivers/me/invite");

/** **ملصقُ السيارة PDF** بهويّة TAXO وQR رابطي — يُرسم في الخلفية بالخطوط نفسِها. */
export const getMyStickerPdf = (theme: "light" | "dark" = "light") => api.blob(`/drivers/me/invite/sticker.pdf?theme=${theme}`);

/** شكلُ مسار الرحلة على الطرق — نفسُ الخطِّ الذي يراه الراكب (البند ٨).
 *
 * **مجمَّدٌ على الرحلة منذ القبول**، فقراءتُه ثانيةً تعيد الشيءَ نفسَه — ولا
 * يُطلب مسارٌ جديدٌ لحركة الكبتن: التقدّمُ قصٌّ في التطبيق لا نداءٌ لكل بثّة.
 */
/** **مسارُ الكبتن إلى الراكب** (§٦٢-ج/١٠) — للعرض (C05) والاقتراب (C06): `[[lng, lat]…]` ومدّتُه ومسافتُه كما قالهما المزوّد،
 *  والخطواتُ للكبتن (فارغةٌ حيث شريطُ التعليمة مطفأ). **والوقتُ المتبقّي يُحسب في الجهاز** لا بسؤالٍ ثانٍ. */
export interface ApproachRoute {
  /** **مكافأةُ الوصول** (أمرُ المالك ٢/١/٢٠٢٧، SPEC §١٩٧) — ما تدفعه TAXO له إن قَبِل وأكمل؛ وغائبةٌ حين هي مطفأة */
  arrival_bonus?: string | null;
  points: number[][];
  steps: RouteStep[];
  duration_min: number;
  distance_km: number;
}

/** مسارُ العرض — **لمن عُرض عليه وحدَه ما دام العرضُ قائماً**، ويُطلب بعد وصوله فلا ينتظره. */
export const getOfferRoute = (rideId: string) => api.get<ApproachRoute>(`/rides/${rideId}/offer-route`);

/** مسارُ الاقتراب — مخزَّنٌ من لحظة القبول (مسارُ العرض نفسُه إن كان طازجاً)، و٤٠٤ حيث المفتاحُ مطفأ. */
export const getApproach = (rideId: string) => api.get<ApproachRoute>(`/rides/${rideId}/approach`);

export const getRouteLine = (rideId: string) =>
  api.get<{
    points: number[][];
    /** خطواتُ الملاحة — للكبتن وحدَه، وفارغةٌ حين المفتاحُ مطفأ (البند ٧). */
    steps: RouteStep[];
    /** عتبةُ الانحراف بالأمتار — **تأتي من الخلفية** ولا تُكتب هنا (§17.3). */
    deviation_threshold_m: number;
  }>(`/rides/${rideId}/route-line`);

/** **المسارُ الذي سارته الرحلة** — لتفاصيلها بعد أن تنتهي (C17d، §٦٢-ج/١١). **لطرفَيها وحدهما**، وغيرُهما ٤٠٤. **وغيرُ
 *  `getRouteLine`**: ذاك ما قاله Mapbox قبل السير، وهذا ما سجّله بثُّك أثناءه. */
export const getRecordedRoute = (rideId: string) =>
  api.get<RecordedRoute>(`/rides/${rideId}/route`);

/** حالُ إلغاء التفعيل: طلبُه إن وُجد، وموانعُه، والمحتجَزُ برقمه (البند ١٣). */

// **حذفُ الحساب بعد مهلة** (SPEC §59، قرارُ المالك ٢٠٢٦-٠٩-٢٩) — حلّ محلَّ
// «إغلاق الحساب» الذي كان طلباً يراجعه مشرف. **وبابٌ واحدٌ للدورين**.
export const getDeletionState = () => api.get<DeletionState>("/account/deletion");

/** `forfeitAmount` المبلغُ كما هو إن كان في محفظة الراكب رصيد — وإلا لا شيء. */
export const requestDeletion = (forfeitAmount?: string) =>
  api.post<DeletionState>(
    "/account/deletion",
    forfeitAmount ? { forfeit_amount: forfeitAmount } : {},
  );

/** **الاستعادةُ في المهلة** — فعلٌ صريحٌ بعد الدخول. */
export const restoreAccount = () => api.del<DeletionState>("/account/deletion");


/** حالُ السلف: الأهليةُ بشروطها والسقفُ والدَّين (البند ١٥). */
export const getAdvanceState = () => api.get<AdvanceState>("/drivers/me/advances");

export const requestAdvance = (amount: string) =>
  api.post<Advance>("/drivers/me/advances", { amount });

/** سدادٌ كاملٌ من المحفظة — ويرفع الإيقافَ في المسار نفسِه لا بدورةٍ تالية. */
export const repayAdvance = () => api.post<Advance>("/drivers/me/advances/repay", {});

/** مهامُّ الشهر ومستواي وشاراتي — **قراءةٌ فقط**: للعمود كاتبٌ واحدٌ هو
 *  المهمّةُ الدورية، وزرٌّ يقول «حدّث مستواي» يجعل له كاتباً ثانياً. */
export const getMyProgress = () => api.get<MyProgress>("/drivers/me/progress");

/** يعيد رسمَ المسار من موضعه — **بسقفٍ تحرسه الخلفية** (البند ١٧-٤).
 *  و`reroutes_left` يقرؤها التطبيقُ فيكفّ عن الطلب: **راحةٌ لا حراسة**. */
export const rerouteRide = (rideId: string) =>
  api.post<{ points: number[][]; reroutes_left: number | null }>(
    `/rides/${rideId}/reroute`,
    {},
  );

/** «نقطة توقف» و«استئناف» — **بيد الكبتن وحدَه** (§5.10-ب، الفرع ب).
 *  وعدّادٌ توقفه الحركةُ يخطئ في الزحام، وعدّادٌ لا يُصدَّق لا يُحتجّ به. */
export const beginPause = (rideId: string) =>
  api.post<Ride>(`/rides/${rideId}/pause`, {});

export const resumePause = (rideId: string) =>
  api.post<Ride>(`/rides/${rideId}/resume`, {});

/** رمزُ تسليمٍ إلى التطبيق الآخر — **قصيرُ العمر، أحاديُّ الاستعمال** (§23).
 *
 * ولا ينقل رمزَ التجديد: تدويرُه أحاديٌّ فحاملان يُبطل أحدُهما الآخر.
 */
export const startHandoff = () =>
  api.post<{ token: string; expires_in: number }>("/auth/handoff", {
    target: "rider",
  });

/** يبادل الرمزَ بجلسةٍ في هذا التطبيق — بلا كلمةِ مرورٍ ولا رمزِ تحقق. */
/** **إضافةُ ملفّ هذا التطبيق إلى الحساب نفسِه** (SPEC §21.6، أمرُ المالك ٢٠٢٦-١٠-٢٩) — رمزٌ أصدره `POST /auth/login` بعد كلمة المرور
 *  (`role_can_be_added`)، مرّةً ولهذا التطبيق. **الرقمُ نفسُه راكباً وكبتناً، والمحفظتان منفصلتان.** */
export const enrollRole = (token: string) =>
  api.post<AuthResponse>("/auth/enroll", { token, app: CLIENT_APP }, { anonymous: true });

export const exchangeHandoff = (token: string) =>
  api.post<AuthResponse>(
    "/auth/handoff/exchange",
    { token, app: CLIENT_APP },
    { anonymous: true },
  );

/** **أسواقُ حساب التجربة** (SPEC §٧٤-أ/١٠) — فارغةٌ لغيره، فلا يُرسم المُختار. */
export const getTestMarkets = () => api.get<{ markets: TestMarket[] }>("/auth/test-markets");

/** **الدخولُ إلى أخ حساب التجربة في سوقٍ آخر** — جلسةٌ جديدة، وسطرٌ في التدقيق. */
export const switchTestMarket = (country: CountryCode) => api.post<AuthResponse>(`/auth/test-markets/${country}`, {});

// ------------------------------------- بدائلُ REST حين يسقط المقبس (SPEC §10)

/** **مسارُ الطوارئ حين لا مقبس** — يبقيه مرئياً للتوزيع.
 *
 * فتحُ المقبس هو مفتاحُ Online في الحال الطبيعية؛ وهذه الثلاثةُ لمن **فقد**
 * مقبسَه: كبتنٌ غيرُ مرئيٍّ لا تصله رحلة، فيخسر دخلَه، والراكبُ يخسر سيارة.
 * وكانت مبنيّةً في الخلفية ومختبَرةً **ولا ينادِيها أحد** — بابٌ بلا زرّ في
 * أخطر موضع.
 */
export const goOnlineOverRest = () =>
  api.post<Driver>("/drivers/me/online", {});

export const goOfflineOverRest = () =>
  api.post<Driver>("/drivers/me/offline", {});

/** بثُّ الموقع بلا مقبس — نفسُ ما يحمله إطارُ `location` حرفاً بحرف. */
/** رمزُ حضورٍ للخدمة الأمامية — **بابٌ واحدٌ لا جلسة** (§23.4).
 *
 * **ولا يُخزَّن في `localStorage`**: عمرُه عمرُ الاتصال، وتخزينُه يجعله يعيش
 * بعد فصلٍ أُلغي فيه — **قيمةٌ ميتةٌ تُقرأ حيّةً**.
 */
export const issuePresenceToken = () =>
  api.post<{ token: string; expires_in: number }>(
    "/drivers/me/presence-token",
    {},
  );

export const reportLocationOverRest = (payload: {
  lat: number;
  lng: number;
  heading: number | null;
}) => api.post<void>("/drivers/me/location", payload);

/** **دفعةُ نقاط الرحلة بـREST** (§٧٥-ج) — لتطبيقٍ فقد مقبسَه في الرحلة؛ **والإقرارُ بالرقم** فلا تُمحى من الهاتف قبل أن تُحفظ. */
export const reportPointsOverRest = (batch: {
  seq: number;
  points: { lat: number; lng: number; heading: number | null; t: number }[];
}) => api.post<{ seq: number | null }>("/drivers/me/locations", { seq: batch.seq, points: batch.points });

// ------------------------------------- مركباتُ الكراج والمتجر (2026-08-22)

/** المتجر — **مع الرصيد والعملة والمستوى في نداءٍ واحد**، فالبطاقةُ تعرف
 *  «رصيدك لا يكفي» بلا نداءٍ ثانٍ يفترق عنه. **والترتيبُ من الخلفية** ولا
 *  يُعاد ترتيبُه هنا. */
/** المتجرُ **صفحةً صفحة** — الكتالوجُ ثلاثُ مئةٍ وزيادة، وبطاقةٌ لكلٍّ تعني
 *  مئاتِ الصور في شاشةِ هاتف. و`total` في الرد يقول متى تنتهي. */
export const getSkinStore = (limit = 48, offset = 0) =>
  api.get<SkinStore>(`/vehicle-skins/store?limit=${limit}&offset=${offset}`);

/** الكراج — ومعه المفعَّلةُ والهديّةُ التي لم تُعرض بعدُ وحالُ الاشتراك. */
export const getGarage = () => api.get<Garage>("/vehicle-skins/garage");

/** الشراء — **والرصيدُ بعده يأتي من الدفتر** لا مطروحاً في الشاشة (§14). */
export const buySkin = (skinId: string) =>
  api.post<BuySkinResult>(`/vehicle-skins/${skinId}/buy`, {});

/** تبديلُ المركبة النشطة.
 *
 * **ولا يُقرأ ردُّه**: العقدُ يعلن مدخلَه (`ActivateSkinIn`) ولا يعلن مخرجَه،
 * فبناءُ الشاشة على شكلٍ لم يُجمَّد هو **الشكلُ الثامن قبل أن يُكتب سطر**.
 * فالكراجُ يُعاد قراءتُه بعده من بابه الواحد، والتبديلُ يظهر في الحال بتحديثٍ
 * متفائلٍ يعود عند الرفض.
 */
export const setActiveSkin = (skinId: string) =>
  api.put<void>("/vehicle-skins/active", { skin_id: skinId });

/** **العودةُ إلى سيارته الأصليّة** (أمرُ المالك ١٩/١٢: «مملوكة» تعرضها دائماً) — المملوكةُ باقيةٌ ويعود إليها متى شاء. */
export const resetActiveSkin = () => api.del<void>("/vehicle-skins/active");

/** **نزعُ التأثير المركَّب** (قسمُ «التأثيرات») — والمِلكيّةُ باقية، ويعود تأثيرُ المركبة نفسِها. والتركيبُ بـ`setActiveSkin` نفسِه. */
export const removeActiveEffect = () => api.del<void>("/vehicle-skins/active-effect");

/** خَتْمُ ورقة الاحتفال — **مرةً واحدة**، فلا تُعرض الهديّةُ في كل فتحة. */
export const markSkinSeen = (skinId: string) =>
  api.post<void>(`/vehicle-skins/${skinId}/seen`, {});

/** **بطاقةُ هديّة المؤسِّس** (أمرُ المالك ٢٠٢٦-١٢-١٦ الثاني) — تُسأل عند فتح التطبيق، و`available: false` لغير المؤهَّل. */
export const getFounderCar = () => api.get<FounderCar>("/vehicle-skins/founder-car");

/** استلامُ سيارة المؤسِّس باللون المختار — مرّةً، وتُفعَّل فوراً. */
export const claimFounderCar = (skinId: string) =>
  api.post<FounderCar>("/vehicle-skins/founder-car/claim", { skin_id: skinId });

/** **هدايا التأثيرات والسيارات** (أمرُ المالك ١٧/١٢ «ثالثاً») — ما ينتظر الاستلام، يُسأل عند فتح التطبيق. */
export const getPendingGifts = () => api.get<{ items: PendingGift[] }>("/vehicle-skins/gifts");

/** «استلم» (`equip: false`) أو «ركّبه الآن» (`equip: true`) — ولا مالَ في البابين. */
export const claimGift = (recipientId: string, equip: boolean) =>
  api.post<PendingGift>(`/vehicle-skins/gifts/${recipientId}/claim`, { equip });

/** زملاءُ الكبتن حوله — **مجهَّلين كما يراهم الراكب**.
 *
 * **ومطفأً يردّ ٤٠٣ بخطأٍ مسمّى لا قائمةً فارغة** (الخلفيةُ تفرّق: «البابُ
 * مغلق» ليست «الشارعُ خالٍ»). **والشاشةُ تصمت في الحالتين**: الميزةُ خلف
 * مفتاحها فلا تُرسم أصلاً، ولا يُعرض للكبتن خطأٌ عن بابٍ لم يطرقه.
 */
export const listNearbyColleagues = (lat: number, lng: number) =>
  api.get<NearbyDriver[]>("/drivers/me/nearby", { query: { lat, lng } });

/** بلاغُ الكبتن عن صورةِ راكبِ رحلته — **تُحجب فوراً وتُعرض على المشرف**.
 *
 * **ولا يبلّغ إلا كبتنُ الرحلة**: الرحلةُ هي التي أعطته حقَّ رؤيتها، فهي
 * التي تعطيه حقَّ البلاغ عنها — والخلفيةُ هي من يتحقّق.
 */
export const reportRiderPhoto = (rideId: string) =>
  api.post<void>(`/rides/${rideId}/rider/photo/report`, {});

/** عنوانُ بثِّ الموقع كما تطرقه **الخدمةُ الأمامية** — لا هذا التطبيق.
 *
 * الخدمةُ الأصليةُ تفتح الطلبَ بنفسها (خارج جافاسكربت)، فلا تمرّ بـ`api`.
 * **لكنّ المسارَ يبقى مُعلَناً هنا** كي يراه `check:contract`: كان يُبنى في
 * `lib/online-service.ts` بيده، **فيقفز فوق الحارس** — ولو تغيّر المسارُ في
 * الخلفية لَظلّت الخدمةُ تطرق عنواناً ميتاً **وكلُّ حارسٍ أخضر**.
 *
 * **وهو أخطرُ من مسارٍ في شاشة**: الشاشةُ تُفتح فيُرى عطبُها، **والخدمةُ تعمل
 * والشاشةُ مقفلة** — فيُقرأ صمتُها «لا طلبات اليوم».
 */
export const locationBroadcastUrl = () => `${API_URL}/drivers/me/location`;

// ------------------------------------------- دفعُ الاشتراك بكليك (يدويّ)
//
// **ولا يمرّ بالمحفظة**: مالُ الاشتراك لو مرّ بها لحمل رصيدُه لحظةً مالاً ليس
// أجراً فصار قابلاً للسحب. والبيتُ `provider_orders` بغرضٍ مُصرَّح.

/** يفتح مطالبةً بسعر العرض — **ولا اشتراكَ قبل تأكيد الدفع**. */
export const payySubscriptionWithCliq = (plan_id: string) =>
  api.post<CliqSubscriptionClaim>("/subscriptions/cliq", { plan_id });

/** مطالباتي وحالُها — **بانتظار التأكيد · مؤكَّد · مرفوض**. */
export const listMyCliqClaims = () =>
  api.get<CliqSubscriptionClaim[]>("/subscriptions/cliq");

// ── دَينُ الكبتن (الترحيلة `0061`) ──
export const getDebtState = () => api.get<DriverDebtState>("/drivers/me/debt");

export const payDebtWithCliq = (amount: string) =>
  api.post<DebtClaim>("/drivers/me/debt/cliq", { amount });

export const listMyDebtClaims = () =>
  api.get<DebtClaim[]>("/drivers/me/debt/cliq");


/** بلاطاتُ الشاشة الرئيسة ولافتاتُها — **نداءٌ واحدٌ لشاشةٍ واحدة**.
 *
 * **وندءان يعنيان شاشةً تُرسم على مرحلتين**: البلاطاتُ تظهر ثم تقفز اللافتةُ
 * فوقها، **وهو ارتجافٌ يراه المستخدمُ عطباً**.
 *
 * **و`surface` سياقُ الفعل لا دورُ الفاعل**: من يحمل الدورين يرى ما يخصّ
 * التطبيقَ الذي هو فيه.
 */
export const getStorefront = () =>
  api.get<Storefront>("/storefront", { query: { surface: "driver" } });


/** **«حوّلتُ»** — بابٌ واحدٌ للمطالبات اليدويّة كلِّها (قرارُ المالك 2026-09-01).
 *
 * **وضغطةٌ ثانيةٌ تُعيد الوقتَ الأوّل ولا تُنشئ طلباً ثانياً ولا تصيح**: من
 * ضغط ثانيةً لم يخطئ — الشبكةُ بطيئةٌ أو الشاشةُ لم تتحدّث.
 */
export const declareCliqPaid = (cartId: string) =>
  api.post<CliqDeclare>(`/payments/cliq/${cartId}/declare`);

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
  /** **الهاتفُ نفسُه** (الأمرُ العاشر) — رقمُ أندرويد، وأفيه خدماتُ Google؛ `null` = لا يُعرف فلا يُرسل. من لا يقدر على التحديث لا يُقفل. */
  phone: { android: number | null; gms: boolean | null } = { android: null, gms: null },
) =>
  api.get<AppVersion>("/public/app-version", {
    anonymous: true,
    query: {
      ...(build === null ? { app, platform } : { app, build, platform }),
      ...(source === null ? {} : { source }),
      ...(country === null ? {} : { country }),
      ...(phone.android === null ? {} : { android: phone.android }),
      ...(phone.gms === null ? {} : { gms: phone.gms }),
    },
  });

// ------------------------------------------------- تقاريرُ الأعطال (2026-09-20)

/** **بلا جلسة بقصد**: الشاشةُ التي تسقط أكثرَ من غيرها هي شاشةُ الدخول. */
export const postErrorReport = (body: ErrorReportBody) =>
  api.post<{ accepted: boolean }>("/telemetry/errors", body, {
    anonymous: true,
  });

// ------------------------------------------------- محادثةُ الرحلة ومكالمتُها (SPEC §٦٦)
//
// **المساراتُ نفسُها للراكب وللكبتن** — الخلفيةُ تقرأ أيَّ طرفٍ أنا من الرحلة لا من الدور. **والنسخةُ نفسُها في تطبيق الراكب**.

/** **فتحُ المحادثة** — ويعلّم رسائلَ الطرف الآخر مقروءةً ويُخبره («قُرئت»)، **فلا يُطلب إلا والورقةُ مفتوحة**: طلبُه لرسم زرٍّ
 *  كان سيُري الطرفَ الآخر «قُرئت» عن رسالةٍ لم يرها أحد. */
export const getTripChat = (rideId: string) => api.get<ChatThread>(`/rides/${rideId}/chat`);

/** رسالةٌ — ورفضُها (`chat_closed` · `chat_phone_number` · `chat_link`) بنصّ الخادم العربيّ. */
export const sendTripChat = (rideId: string, body: string) =>
  api.post<ChatMessage>(`/rides/${rideId}/chat`, { body });

/** «أبلغ» على رسالة الطرف الآخر — والضغطةُ الثانيةُ تعيد البلاغَ نفسَه. */
export const reportTripChat = (rideId: string, messageId: string, reason: ChatReportReason, note: string | null) =>
  api.post<ChatReport>(`/rides/${rideId}/chat/${messageId}/report`, { reason, note });

/** **اتصل** — في نافذة الرحلة وحدَها؛ وبياناتُ المُرحِّل لي أنا، مؤقّتة. */
export const startRideCall = (rideId: string) => api.post<CallStart>(`/rides/${rideId}/calls`);

/** حالُ مكالمةٍ — **لنقرةِ إشعارٍ**: أترنّ بعدُ أم فاتت؟ */
export const getRideCall = (callId: string) => api.get<RideCall>(`/calls/${callId}`);

/** «ردّ» — **وفي المسجَّلة بإقرارٍ بالتنبيه** الذي رآه على شاشة الوارد. */
export const answerRideCall = (callId: string, recordingNoticeAck: boolean) =>
  api.post<CallAnswer>(`/calls/${callId}/answer`, { recording_notice_ack: recordingNoticeAck });

export const declineRideCall = (callId: string) => api.post<RideCall>(`/calls/${callId}/decline`);

export const endRideCall = (callId: string) => api.post<RideCall>(`/calls/${callId}/end`);

/** **إشارةُ WebRTC إلى الطرف الآخر** — عرضٌ أو جوابٌ أو مرشّح؛ والخادمُ يمرّرها ولا يقرؤها. */
export const signalRideCall = (callId: string, kind: "offer" | "answer" | "ice", payload: Record<string, unknown>) =>
  api.post<void>(`/calls/${callId}/signal`, { kind, payload });

/** **المتصلُ أقرّ بأن المكالمةَ مسجَّلة** — وبغيره لا يمرّر الخادمُ عرضَه. */
export const ackRecordingNotice = (callId: string) => api.post<RideCall>(`/calls/${callId}/recording-notice`);

/** **التسجيلُ يُرفع من جهاز المتصل بعد المكالمة** (webm أو ogg) — لمكالمةٍ أُعلنت مسجَّلةً وحدَها، ومرّةً واحدة.
 *
 *  **و`fetch` بـ`POST` لا `upload`**: عميلُ الرفع يفتح بـ`PUT` (رفعُ الوثائق والصور)، والبابُ هنا `POST` — **وفعلٌ خاطئٌ على
 *  مسارٍ صحيح هو بعينه ما أنشأ `check:contract`**. والملفُّ يُبنى في الذاكرة بعد المكالمة، فلا نسبةَ تقدّمٍ يحتاجها أحد. */
export async function uploadCallRecording(callId: string, recording: Blob): Promise<RideCall> {
  const form = new FormData();
  form.append("file", recording, recording.type.includes("ogg") ? "call.ogg" : "call.webm");
  const answer = await fetch(`${API_URL}/calls/${callId}/recording`, {
    method: "POST",
    headers: { Authorization: `Bearer ${tokens.access() ?? ""}` },
    body: form,
  });
  const body = (await answer.json().catch(() => ({}))) as Record<string, unknown>;
  if (!answer.ok) {
    throw new ApiError(
      answer.status,
      String(body.code ?? "http_error"),
      String(body.message ?? tr("تعذّر رفع التسجيل")),
      undefined,
      body,
    );
  }
  return body as unknown as RideCall;
}

/** **أماكنُ الخريطة لسوق الكبتن** (SPEC §٧١-د) — فارغةٌ حين مفتاحُها مطفأ. */
export const mapPlaces = () => api.get<MapPlaceSpot[]>("/map-places");

// ------------------------------------------------------------ نظامُ الدفع الجديد (SPEC §٧٣-هـ المرحلة ١)

/** **طرقُ الدفع المفعَّلة في سوقي لهذا الغرض** — يُنادى حيث `payment_requests_enabled` مشتعلٌ وحدَه. */
export const listPaymentMethods = (purpose: PaymentRequestPurpose) =>
  api.get<PayMethods>("/payment-requests/methods", { query: { purpose } });

/** **صورةُ رمز QR للطريقة** — بجلسة صاحبها، فتُقرأ `Blob` لا رابطاً عارياً. */
export const paymentMethodQr = (methodId: string) => api.blob(`/payment-requests/methods/${methodId}/qr`);

/** **طلبٌ بعد الدفع بإيصاله** — نموذجٌ بأجزاءٍ متعدّدة؛ ومعلَّقٌ حتى يعتمده موظّفٌ ماليّ. */
export function createPaymentRequest(
  input: {
    methodId: string;
    purpose: PaymentRequestPurpose;
    amount: string;
    reference?: string;
    planId?: string;
    wallet?: "rider" | "driver";
    receipt?: File | null;
    /** **تاريخُ التحويل** (BaridiMob، SPEC §٨٢-ب/٣) */
    transferDate?: string;
    /** **معرّفُ الطلب من التطبيق** — منه مرجعُ TAXO قبل التحويل، وإرسالُه مرّتين طلبٌ واحد */
    clientId?: string;
  },
  options: UploadOptions = {},
) {
  const form = new FormData();
  form.append("provider_id", input.methodId);
  form.append("purpose", input.purpose);
  form.append("amount", input.amount);
  if (input.reference) form.append("reference", input.reference);
  if (input.planId) form.append("plan_id", input.planId);
  if (input.wallet) form.append("wallet", input.wallet);
  if (input.receipt) form.append("receipt", input.receipt);
  if (input.transferDate) form.append("transfer_date", input.transferDate);
  if (input.clientId) form.append("client_id", input.clientId);
  return sendForm<MyPaymentRequest>("POST", "/payment-requests", form, options);
}

export const listMyPaymentRequests = (limit = 10) =>
  api.get<MyPaymentRequest[]>("/payment-requests/me", { query: { limit } });

export const cancelPaymentRequest = (requestId: string) =>
  api.post<MyPaymentRequest>(`/payment-requests/${requestId}/cancel`, {});

/** **رمزُ بطاقة TAXO يشحن المحفظةَ مرّةً واحدة** (SPEC §٧٣-هـ المرحلة ٢) — والمحاولاتُ الخاطئةُ مسقوفةٌ في الخادم. */
// **بيعُ الكباتن لبطاقات TAXO** (الترحيلة `0189`)
export const getCaptainSales = () => api.get<CaptainSales>("/taxo-cards/captain");

export const quoteCaptainCards = (denominationId: string, quantity: number) =>
  api.post<CaptainQuote>("/taxo-cards/captain/quote", { denomination_id: denominationId, quantity });

export const buyCaptainCards = (denominationId: string, quantity: number, idempotencyKey: string) =>
  api.post<CaptainPurchase>("/taxo-cards/captain/purchase", {
    denomination_id: denominationId,
    quantity,
    idempotency_key: idempotencyKey,
  });

export const listCaptainCards = () => api.get<CaptainCard[]>("/taxo-cards/captain/cards");

export const getCaptainCardCode = (cardId: string) =>
  api.get<CaptainCardCode>(`/taxo-cards/captain/cards/${encodeURIComponent(cardId)}/code`);

export const redeemTaxoCard = (code: string) =>
  api.post<TaxoCardRedeemed>("/taxo-cards/redeem", { code, wallet: "driver" });

/** **صفحةُ الوسيط** (المرحلة ٣) — يُفتح رابطُها ثمّ يعود التطبيقُ إلى `/wallet/pay/return?r=…`. */
export const openPaymentCheckout = (body: {
  methodId: string;
  purpose: PaymentRequestPurpose;
  amount: string;
  planId?: string;
  /** **نسخةُ التطبيق** (أمرُ المالك ٢٠٢٦-١١-٢٣) — «play» من الغلاف، و«web» من الموقع؛ وDigistore24 يُفتح بمفتاح قناته وحدَه */
  channel?: "web" | "play";
}) =>
  api.post<PaymentCheckout>("/payment-requests/checkout", {
    provider_id: body.methodId,
    purpose: body.purpose,
    amount: body.amount,
    plan_id: body.planId ?? null,
    wallet: "driver",
    ...(body.channel ? { channel: body.channel } : {}),
  });

/** **يسأل الوسيطَ عن طلبي المعلَّق** — صفحةُ العودة تناديه حتى يُحسم. */
export const refreshPaymentRequest = (requestId: string) =>
  api.post<MyPaymentRequest>(`/payment-requests/${requestId}/refresh`, {});

/** **«أكمل الدفع»** (SPEC §٧٦-ع/٢) — صفحةُ الوسيط نفسُها لطلبٍ معلَّق؛ و٤٠٩ لما لم تعد تنتظر. **لا يكتب شيئاً.** */
export const resumePaymentCheckout = (requestId: string) =>
  api.post<PaymentCheckout>(`/payment-requests/${requestId}/resume`, {});

/** **لغةُ الحساب** (SPEC §٧٣-هـ المرحلة ٥) — بها تُكتب إشعاراتُه ورسائلُه؛ والتطبيقُ يرسل لغتَه في كلِّ طلبٍ أيضاً (`Accept-Language`). */
export const updateMyLanguage = (language: "ar" | "fr") => api.patch<User>("/auth/me", { language });

/** **بريدٌ للتواصل يضعه صاحبُه** — غيرُ مُثبَت؛ يشترطه مزوّدُ الدفع بالبطاقة في الجزائر (SPEC §٨٥/٦) */
export const updateMyEmail = (email: string) => api.patch<User>("/auth/me", { email });

// ------------------------------------------------------------ «أرسل ملاحظة» (SPEC §٧٦/٤)

/** **ملاحظةٌ من المستخدم** — نصٌّ وصورةُ شاشةٍ اختياريّة، **ومعهما ما يلزم لقراءتها** (التطبيقُ والإصدارُ والمسار).
 *  نموذجٌ بأجزاءٍ متعدّدةٍ بـ`sendForm` — بابُ الرفع نفسُه (النسبةُ والإلغاءُ وكاشفُ الركود). */
export function sendFeedback(
  fields: {
    app: "rider" | "driver";
    message: string;
    app_version?: string;
    web_build?: string;
    platform?: string;
    route?: string;
    kind?: FeedbackKind;
    device_model?: string;
  },
  screenshot: File | null,
  options: UploadOptions = {},
): Promise<{ id: string; created_at: string }> {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined && value !== "") form.append(key, value);
  }
  if (screenshot) form.append("screenshot", screenshot);
  return sendForm<{ id: string; created_at: string }>("POST", "/feedback", form, options);
}

// ------------------------------------------------------------ «تقييمك يهمّنا» و«ملاحظاتي» (SPEC §١٦٢)

export type FeedbackKind = "suggestion" | "problem" | "thanks";
export type FeedbackState = "new" | "in_progress" | "replied";

export interface MyFeedback {
  id: string;
  kind: FeedbackKind | null;
  message: string;
  state: FeedbackState;
  reply: string | null;
  created_at: string;
  replied_at: string | null;
}

/** **«ملاحظاتي»** — ملاحظاتُ هذا الحساب من هذا التطبيق بحالها وردِّ الدعم. */
export const listMyFeedback = (app: "rider" | "driver") =>
  api.get<MyFeedback[]>("/feedback/mine", { query: { app } });

export interface RatePromptStatus {
  enabled: boolean;
  due: boolean;
  offer_never: boolean;
}

export type RatePromptEvent = "shown" | "rate_now" | "later" | "never";
export type RatePromptSource = "card" | "account" | "push" | "board";

/** **أتظهر البطاقةُ الآن؟** — يُسأل في اللحظة الهادئة وحدَها، والقرارُ في الخلفية. */
export const getRatePrompt = (app: "rider" | "driver") =>
  api.get<RatePromptStatus>("/rating-prompt/me", { query: { app } });

export const sendRatePromptEvent = (app: "rider" | "driver", event: RatePromptEvent, source: RatePromptSource) =>
  api.post<{ ended: boolean }>("/rating-prompt/me/events", { app, event, source });

/** **رابطُ إيصال PDF** (SPEC §٨٨/٢) — خمسُ دقائقَ ومرّةً واحدة؛ ولدفعةٍ معتمدةٍ وحدَها (وغيرُها ٤٢٢ برسالته). */
export const receiptLink = (requestId: string) =>
  api.post<{ url: string; expires_in: number }>(`/payment-requests/${requestId}/receipt-link`, {});

/** **فاتورةُ الرحلة المفصّلة** (أمرُ المالك ١٩/١٢) — أتظهر لرحلتي؟ ثمّ رابطُ PDF قصيرُ العمر، **نسخةُ الكابتن** (الاقتطاعاتُ والصافي). */
export const tripInvoiceState = (rideId: string) =>
  api.get<{ available: boolean; number: string | null }>(`/rides/${rideId}/invoice`);
export const tripInvoiceLink = (rideId: string) =>
  api.post<{ url: string; number: string; expires_in: number }>(`/rides/${rideId}/invoice-link`, {});

/** **متابعةٌ في دولةٍ غيرِ نشطة** (أمرُ المالك ٢٠٢٦-١١-١٠، البند ٥) — تُعدّ ويُجاب نصُّ حالها. **الدولةُ وحدَها، لا رقم.** */
/** **«أعلمني فور الإطلاق»** في دولةٍ «ظاهرة» (أمرُ المالك ٢٠٢٦-١١-١٨ الثاني) — الرقمُ الوطنيُّ لاتينيّاً، ورمزُ الدولة من القائمة في الخادم. */
export const launchInterest = (country: string, phone: string) =>
  api.post<void>("/auth/launch-interest", { country, phone });

export const signupAttempt = (country: string) =>
  api.post<{ state: string; message: string | null }>("/auth/signup-attempts", { country }, { anonymous: true });

// ------------------------------------------------------- الطوارئُ وأرقامُ التواصل (البندان ٧ و٨، ٢٠٢٦-١١-١٠)

export interface SupportContacts {
  country_code: CountryCode;
  emergency_number: string | null;
  whatsapp_number: string | null;
}

/** **ضغطةُ «نبّه فريق TAXO»** — تنبيهٌ عاجلٌ في اللوحة بالموقع والطرفين. **وضغطتان في عشر دقائقَ حالةٌ واحدة** في الخلفية. */
export const pressEmergency = (body: { app: "rider" | "driver"; ride_id?: string; lat?: number; lng?: number }) =>
  api.post<{ id: string; emergency_number: string | null; created_at: string }>("/emergency", body);

/** **رقمُ طوارئ الدولة وواتسابُ الدعم** — بلا دخول: «تواصل معنا» يظهر قبل الحساب أيضاً. */
export const supportContacts = (country: CountryCode) =>
  api.get<SupportContacts>("/support/contacts", { query: { country_code: country }, anonymous: true });

/** **طلباتي** (البندان ٨ و٩) — «محادثة مع الدعم» و«نسيت شيئاً» و«شكوى على الرحلة». */
export type TicketKind = "support" | "lost_item" | "complaint";
export interface MyTicket {
  id: string;
  kind: TicketKind;
  status: "open" | "in_review" | "resolved" | "rejected";
  category: string | null;
  ride_id: string | null;
  my_role: "user" | "party";
  decision_reason: string | null;
  has_photo: boolean;
  created_at: string;
  last_message_at: string;
}
export interface MyTicketDetail extends MyTicket {
  messages: { id: string; author_role: "user" | "party" | "staff"; body: string; created_at: string }[];
}
export const listMyTickets = () => api.get<MyTicket[]>("/support/tickets");
export const getMyTicket = (ticketId: string) => api.get<MyTicketDetail>(`/support/tickets/${ticketId}`);
export const postTicketMessage = (ticketId: string, body: string) =>
  api.post<MyTicketDetail>(`/support/tickets/${ticketId}/messages`, { body });
/** نموذجٌ بأجزاءٍ متعدّدة — الصورةُ اختياريّةٌ للشكوى وحدَها. */
export function openTicket(
  fields: { app: "rider" | "driver"; kind: TicketKind; body: string; ride_id?: string; category?: string },
  photo: File | null,
): Promise<MyTicketDetail> {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined && value !== "") form.append(key, value);
  }
  if (photo) form.append("photo", photo);
  return sendForm<MyTicketDetail>("POST", "/support/tickets", form);
}

/** **«أهدافي»** (البند ١٦) — التقدّمُ حيٌّ من الخلفية والمكافأةُ بعملة الدولة؛ ومطفأً `enabled=false`. */
export interface MyGoals {
  enabled: boolean;
  currency: string;
  goals: {
    id: string;
    title: string;
    description: string | null;
    target: number;
    done: number;
    reward_amount: string;
    starts_at: string;
    ends_at: string;
    rewarded: boolean;
  }[];
}
export const getMyGoals = () => api.get<MyGoals>("/drivers/me/goals");

/** **خريطةُ البيانات المفتوحة لم تُحمَّل** — بلاغٌ واحدٌ في الجلسة (`lib/map-engine`)، فيصل المالكَ إشعارٌ والتطبيقُ عاد إلى Mapbox. */
export const reportMapDisplayFailure = (reason: string) =>
  api.post<void>("/places/health", { feature: "display", reason });


// ------------------------------------------------------------------ الخريطةُ المفتوحة (أمرُ المالك ١٨/١١ السابع)

/** **قالبُ مربّعات الأماكن المفتوحة** — يطلبه المحرّكُ نفسُه بلا رأس دخول (`routers/map_community.py`) */
export const openPlacesTiles = () => `${API_URL}/map/tiles/places/{z}/{x}/{y}.pbf`;

// ------------------------------------------------------------ نقاطُ الالتزام وحملةُ الإطلاق وخصومُ العروض (§١١٤)

/** **يومُ الالتزام الجاري ورصيدا النقاط والاشتراك** — كما تحسبه الخلفيّة، و`enabled: false` لا يُرسم شيء. */
export const getMyCommitment = () => api.get<MyCommitment>("/drivers/me/commitment");
export const convertCommitmentPoints = (points: number) =>
  api.post<{ points: number; amount: string; currency: string; credit_balance: string }>("/drivers/me/commitment/convert", { points });

// ------------------------------------------------------------ نقاطُ الهدايا ومتجرُ الهدايا (أمرُ المالك ١٦/١٢ السادس)

export const getGiftStanding = (role: GiftRole) => api.get<GiftStanding>(`/gift-points/me?role=${role}`);
export const getGiftStore = (role: GiftRole) => api.get<GiftStore>(`/gift-points/store?role=${role}`);
export const redeemGift = (role: GiftRole, productId: string) =>
  api.post<GiftOrderRow>(`/gift-points/redeem?role=${role}`, { product_id: productId });
export const listMyGifts = () => api.get<GiftOrderRow[]>("/gift-points/orders");
/** **«سجلُّ النقاط»** — قيودي وحدي، أحدثُها أوّلاً (إضافةُ المالك ١٧/١٢) */
export const listGiftHistory = () => api.get<GiftHistoryRow[]>("/gift-points/history");
export const getGiftCardCode = (orderId: string) => api.get<GiftCardCode>(`/gift-points/orders/${orderId}/code`);
export const chargeGiftCard = (orderId: string) =>
  api.post<{ amount: string; currency: string; balance_after: string }>(`/gift-points/orders/${orderId}/charge`);
/** **الدفعُ من رصيد الاشتراك** — للباقة بثمنها كاملاً، ولا مالَ يخرج من المحفظة. */
export const buySubscriptionWithCredit = (planId: string, idempotencyKey: string) =>
  api.post<DriverSubscription>("/subscriptions/credit", { plan_id: planId, idempotency_key: idempotencyKey });

export const getMyLaunchCampaign = () => api.get<MyLaunchCampaign>("/drivers/me/launch-campaign");
export const acknowledgeLaunchPartner = () => api.post<{ acknowledged_at: string }>("/drivers/me/launch-campaign/ack");

export const getMyOfferDiscounts = (month?: string) =>
  api.get<MyOfferDiscounts>(month ? `/drivers/me/offer-discounts?month=${encodeURIComponent(month)}` : "/drivers/me/offer-discounts");

/** **«الأعلى يأخذ الأدنى»** (SPEC §١٢٠) — النمطُ يحكم ظهورَ المفتاح: `choice` يُظهره، وغيرُه يُخفيه. */
export interface ServesLower {
  mode: "off" | "choice" | "mandatory";
  choices: { key: string; name: string; enabled: boolean }[];
}
export const getServesLower = () => api.get<ServesLower>("/drivers/me/serves-lower");
export const setServesLower = (key: string, enabled: boolean) =>
  api.put<ServesLower>("/drivers/me/serves-lower", { key, enabled });

/** **قائمةُ الشركات والطُّرز، ومدنُ الدولة** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٢) — بلا هويّة: تُقرأ في التسجيل. */
export const vehicleCatalog = (country?: CountryCode | null) =>
  country
    ? api.get<import("@/api/types").CatalogMake[]>(`/catalog/vehicles?country=${country}`, { anonymous: true })
    : api.get<import("@/api/types").CatalogMake[]>("/catalog/vehicles", { anonymous: true });
export const citiesOf = (country: CountryCode) =>
  api.get<import("@/api/types").CatalogCity[]>(`/catalog/cities?country=${country}`, { anonymous: true });
/** **أيُّ مدينةٍ هنا؟** (أمرُ المالك ١٠/١٢ الثالث/أ/٢-ب) — اقتراحٌ لحقل المدينة من موقع الجهاز، **ولا يُحفظ شيء** حتى يحفظ صاحبُه */
export const locateCity = (country: import("@/api/types").CountryCode, lat: number, lng: number) =>
  api.get<{ city_id: string; name_ar: string; name_en: string | null } | null>(
    `/catalog/cities/locate?country=${country}&lat=${lat.toFixed(5)}&lng=${lng.toFixed(5)}`,
    { anonymous: true },
  );
/** **مدينةُ الكابتن** — من سؤال المرّة الواحدة لمن سُجّل قبلها؛ للإحصاء والحملات لا لنطاق العمل (أ/٢). */
export const setMyCity = (cityId: string) => api.put<Driver>("/drivers/me/city", { city_id: cityId });


// ═══════════════════ «كابتن مؤسِّس» (SPEC §١٤٤)

/** **المقاعدُ الباقية** — عامّ بلا جلسة (شاشةُ التسجيل) */
export const getFounderSeats = (country?: import("@/api/types").CountryCode | null) =>
  api.get<import("@/api/types").FounderSeats>("/public/founders/seats", { anonymous: true, query: country ? { country } : undefined });
/** **جدارُ المؤسّسين** — من اختار وحدَه (والموقعُ يقرأ البابَ نفسَه) */
export const getFounderWall = (country?: import("@/api/types").CountryCode | null) =>
  api.get<import("@/api/types").FounderWallRow[]>("/public/founders/wall", { anonymous: true, query: country ? { country } : undefined });
/** **بطاقتي** — `founder: false` لغير المؤسِّس */
export const getMyFounder = () => api.get<import("@/api/types").MyFounder>("/drivers/me/founder");
/** **توقيعُ المالك على القوالب** (§١٤٩) — PNG شفّاف؛ و٤٠٤ ⇐ الخربشة */
export const getFounderSignature = () => api.blob("/drivers/me/founder/signature");
/** **جدارُ المؤسّسين باختياري** — يردّ ما تغيّر وحدَه */
export const setMyFounderWall = (optIn: boolean) =>
  api.put<{ wall_opt_in: boolean }>("/drivers/me/founder/wall", { opt_in: optIn });

// ── «حصّالة الكابتن» (SPEC §١٤٦) ──
export const getMySavings = () => api.get<import("@/api/types").MySavings>("/drivers/me/savings");
export const createSavingsGoal = (body: { name: string; icon: string; target_amount: string }) =>
  api.post<import("@/api/types").SavingsGoal>("/drivers/me/savings/goals", body);
/** **`key` مفتاحُ الضغطة** — يولَّد مرّةً لكلِّ ضغطة، فإعادةُ الإرسال قيدٌ واحد */
export const freezeSavings = (id: string, amount: string, key: string) =>
  api.post<import("@/api/types").SavingsMove>(`/drivers/me/savings/goals/${id}/freeze`, { amount, key });
/** **`amount` فارغٌ = فكُّ الهدف كلِّه** */
export const releaseSavings = (id: string, amount: string | null, key: string) =>
  api.post<import("@/api/types").SavingsMove>(`/drivers/me/savings/goals/${id}/release`, amount ? { amount, key } : { key });
export const archiveSavingsGoal = (id: string, key: string) =>
  api.post<import("@/api/types").SavingsGoal>(`/drivers/me/savings/goals/${id}/archive`, { key });
export const setSavingsSuggestOff = (off: boolean) =>
  api.put<{ suggest_off: boolean }>("/drivers/me/savings/suggestion", { off });
export const markSavingsSuggestionSeen = (rides: number) => api.post<void>("/drivers/me/savings/suggestion/seen", { rides });
export const addCarReminder = (body: { kind: string; due_on: string; note?: string | null }) =>
  api.post<import("@/api/types").SavingsReminder>("/drivers/me/savings/reminders", body);
export const doneCarReminder = (id: string) =>
  api.post<import("@/api/types").SavingsReminder>(`/drivers/me/savings/reminders/${id}/done`, {});

// ------------------------------------------------------------ «تابعنا» (SPEC §١٦٣) — حساباتُ TAXO الرسميّة لدولة المستخدم

/** المنصّاتُ الخمس — `Literal` في الخلفيّة لا تعداد؛ **ولا واتساب** */
export type SocialNetwork = "facebook" | "instagram" | "tiktok" | "x" | "youtube";
export interface PublicSocialLink {
  network: SocialNetwork;
  label: string;
  url: string;
}

/** **فارغةٌ ⇐ لا قسمَ «تابعنا»** — بابٌ عامٌّ بلا جلسة، فكلُّ ما فيه منشورٌ أصلاً */
export const socialLinks = (country: CountryCode, app: "rider" | "captain") =>
  api.get<{ links: PublicSocialLink[] }>("/social-links", { query: { country_code: country, app }, anonymous: true });

// ===================================================================== لوحةُ العروض (أمرُ المالك ٢٠٢٦-١٢-١٢ الثالث)

/** **عروضُ الكابتن وتقدّمُه** والأيّامُ المستحقّة (تُضاف إلى اشتراكه بعد ٣١/١/٢٠٢٧) */
export const getMyCaptainOffers = () => api.get<CaptainOffers>("/drivers/me/offers");
/** **موافقتُه على الظهور «كابتنَ الأسبوع»** في «لك اليوم» */
export const setSpotlightConsent = (consent: boolean) =>
  api.put<{ spotlight_consent: boolean }>(`/drivers/me/offers/spotlight?consent=${consent}`, {});
