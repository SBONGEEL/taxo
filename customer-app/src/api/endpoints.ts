/** كل مسارات الخلفية التي يستعملها تطبيق الراكب — في ملف واحد.
 *
 * لا شاشة تكتب مساراً نصّاً: تغيّرُ مسارٍ في الخلفية يُصلَح هنا مرةً لا في
 * خمس شاشات. وما ليس للراكب ليس هنا (لا سحب، ولا اشتراكاتُ الكباتن، ولا لوحة إدارة) —
 * **واشتراكُ المشوار الثابت له** (§٦٣-ج/٦)، **وحجزُ مقاعد «بين المدن»** (§٦٣-ج/٧)، **وسلسلةُ الاسترداد الأسبوعي** (§٦٣-ج/٨).
 */

import type { GiftCardCode, GiftHistoryRow, GiftOrderRow, GiftRole, GiftStanding, GiftStore } from "@/api/types";
import type { MyRiderOffers, RideOfferNote } from "@/api/types";
export type { MyRiderOffers };
import { API_URL, ApiError, api, sendForm, tokens, upload } from "@/api/client";
import type { UploadOptions } from "@/api/client";
import type {
  DestinationChange,
  MyPaymentRequest,
  NegotiationState,
  PaymentCheckout,
  PaymentRequestPurpose,
  PayMethods,
  TaxoCardRedeemed,
} from "@/api/types";
import type {
  Airport,
  MapPlaceSpot,
  AppConfig,
  AppVersion,
  AuthMethod,
  AuthResponse,
  Booking,
  CallAnswer,
  CallStart,
  ChallengeResponse,
  PhoneCheck,
  ChatMessage,
  ChatReport,
  ChatReportReason,
  ChatThread,
  CliqTopup,
  Commute,
  CommutePlan,
  CommuteQuote,
  Coordinates,
  CountryCode,
  TestMarket,
  DeletionState,
  Device,
  ErrorReportBody,
  GenderPreference,
  HourlyPrepay,
  IntercityBooking,
  IntercityTrip,
  LoginResponse,
  FirstRideOffer,
  MyReferrals,
  NearbyDriver,
  NotificationPreferences,
  OtpChannel,
  PaymentMethod,
  PlaceIcon,
  PromoPreview,
  PublicTrack,
  Rating,
  RatingTag,
  RecordedRoute,
  PendingPolicy,
  RequiredPolicy,
  Ride,
  RideDriverStats,
  RideEstimate,
  RideForOther,
  RideGroup,
  RideHourly,
  RideCall,
  RideListItem,
  RideParcel,
  RidePayments,
  RiderSummary,
  RiderUnconfirmed,
  SavedCard,
  SavedPlace,
  SiteHelp,
  Storefront,
  Tip,
  TipOptions,
  TopupRequest,
  TransferRecipient,
  CrossQuote,
  User,
  UserNotification,
  VehicleCategory,
  Wallet,
  WalletTransaction,
  WeeklyCashback,
} from "@/api/types"; import { tr } from "@/lib/i18n";

// ------------------------------------------------------------ الإعدادات

export const getConfig = (countryCode?: CountryCode) =>
  api.get<AppConfig>("/config", {
    anonymous: true,
    query: { country_code: countryCode },
  });

// ------------------------------------------------------------ وضعُ الضيف (SPEC §٧٦-ن)

/** **يبدأ جلسةَ عرض** — بلا حساب، وبحدٍّ لكلِّ جهازٍ وعنوان؛ ورمزُها لا يفتح إلا «أرسل ملاحظة». */
export const startGuest = (deviceId: string) =>
  api.post<{ guest_id: string; token: string; retention_days: number }>(
    "/guest/sessions",
    { app: "rider", device_id: deviceId },
    { anonymous: true },
  );

// ------------------------------------------------------------ المصادقة

export const getAuthMethod = () =>
  api.get<AuthMethod>("/auth/method", { anonymous: true });

/** **«ألهذا الرقم حسابٌ؟» قبل الرمز** (قرارُ المالك ٢٠٢٦-١١-٠٢، SPEC §٢٣.٢-أ) — رقمٌ له حسابٌ يُقاد إلى الدخول بلا رمز تحقّق. */
export const checkSignupPhone = (phone: string, country_code: CountryCode, device_id: string) =>
  api.post<PhoneCheck>(
    "/auth/phone-check",
    { phone, country_code, app: "rider", device_id },
    { anonymous: true },
  );

export const startChallenge = (
  phone: string,
  countryCode: CountryCode,
  channel?: OtpChannel,
  email?: string,
) =>
  api.post<ChallengeResponse>(
    "/auth/challenge",
    { phone, country_code: countryCode, channel, email: email || undefined },
    { anonymous: true },
  );

/** **ما يلزم قبولُه** لهذا التطبيق وهذا السوق (البند ١٠، §34).
 *
 * **وبلا مصادقة**: يُقرأ قبل أن يوجد حساب. **ولا يمرّ بمفتاح الموقع**
 * `policies_public` — ذاك «أتُعرض على الويب؟»، وهذا «ما الذي يوافق عليه
 * من يسجّل؟». */
export const requiredPolicies = (country_code: CountryCode) =>
  api.get<RequiredPolicy[]>(
    `/public/policies/required?country_code=${country_code}&app=rider`,
    { anonymous: true },
  );

/** **ما ينتظر إعادةَ قبوله** في هذا التطبيق (SPEC §٧٦-ع/٧ البند ٣) — **والحكمُ في الخلفية**: أيُّ نسخةٍ تُبرئ وما تغيّر. */
export const pendingPolicies = (app: "rider" | "driver") =>
  api.get<{ pending: PendingPolicy[] }>(`/account/policies/pending?app=${app}`);

/** **«أوافق»** — يكتب القبولَ بتاريخه ونسخته، ويعيد ما بقي (فارغاً حين تمّ). */
export const acceptPolicies = (app: "rider" | "driver", policy_ids: string[]) =>
  api.post<{ pending: PendingPolicy[] }>("/account/policies/accept", { app, policy_ids });

export const register = (payload: {
  phone: string;
  name: string;
  /** **لا تُرسل منذ التاسع/A** (SPEC §١٥٤) — يبقى الحقلُ في النوع لأن الخلفيّةَ تقبله من النسخ القديمة. */
  password?: string;
  country_code: CountryCode;
  verification_token?: string;
  /** إقرارٌ ذاتيّ اختياري (المرحلة 10-ج) — ولا يُخمَّن عمّن تركه. */
  gender?: "male" | "female";
  /** **ما وافق عليه بعينه** — والخلفيةُ ترفض التسجيل إن نقص منها واحدة. */
  accepted_policy_ids?: string[];
  /** رمزُ من دعاه — **اختياريّ**، والخلفيةُ ترفض المجهولَ بحقله قبل أن يُحرق رمزُ التحقّق. */
  referral_code?: string;
  /** **رمزُ رابط التتبّع** (§١٤١) — من أين جاء، والخلفيّةُ تُهمل المجهول. */
  source?: string;
  /** **تاريخُ الميلاد** «YYYY-MM-DD» (الأمرُ الثالثَ عشر، SPEC §١٦١) — للكبتن إلزاميٌّ في الشاشة، وللراكب اختياريّ. */
  date_of_birth?: string;
}) => api.post<AuthResponse>("/auth/register", { ...payload, role: "rider", app: CLIENT_APP }, { anonymous: true });

/** **التطبيقُ يُعلن نفسَه في كل بابٍ يُصدر جلسة** (`core/app_scope.py`).
 *
 * قرارُ المالك 2026-08-15: كلُّ تطبيقٍ لدوره وحدَه، و`admin`/`support` لا
 * يدخلان تطبيقَي الراكب والكبتن. والرفضُ في الخلفية — وهذا الحقلُ هو ما
 * يجعلها تعرف من يسأل. **ودعوى تضييقٍ لا توسيع**: من ادّعى تطبيقاً ليس دورَه
 * مَنَع نفسَه ولم ينل شيئاً.
 */
export const CLIENT_APP = "rider";

export const login = (phone: string, password: string, countryCode: CountryCode) =>
  api.post<LoginResponse>(
    "/auth/login",
    { phone, password, country_code: countryCode, app: CLIENT_APP },
    { anonymous: true },
  );


// **`proof` لا `verificationToken`** — ماسحُ البوّابة ٢ يقرأ `token: <اسمٌ طويل> }` سرّاً (بلاغٌ كاذبٌ أوقف الرفع ٢٢، ٢٠٢٦-١٢-٠٩)
export const verifyMyPhone = (proof: string) => api.post<User>("/auth/me/verify-phone", { verification_token: proof });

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

/** ما تغيّره الراكبة في نفسها — الإعلان والتفضيل الافتراضي (المرحلة 10-ج). */
export const updateMe = (payload: {
  gender?: "male" | "female";
  ride_gender_preference?: GenderPreference;
}) => api.patch<User>("/auth/me", payload);

/** صورةُ صاحب الحساب — **تُنشر فور رفعها بلا مراجعة** (قرارُ المالك
 *  2026-08-22)، فليس فيها انتظارٌ يُعلَن ولا حالٌ تُتابَع.
 *
 *  **و`upload` لا `api.put`**: نسبةُ التقدّم تحتاج `XMLHttpRequest` (SPEC
 *  ١٧.٦)، ومعها زرُّ الإلغاء وكاشفُ الركود — ثلاثتُها شرطُ رفعٍ بلا مهلة.
 *
 *  **والردُّ `User` كاملاً** لا حقلاً: الجلسةُ تُحدَّث من نفس الجسم الذي
 *  يردّه كلُّ بابٍ يمسّ الحساب، فلا شكلَ ثانٍ يفترق عنه. */
export const setMyPhoto = (file: File, options: UploadOptions = {}) =>
  upload<User>("/auth/me/photo", file, options);

export const clearMyPhoto = () => api.del<User>("/auth/me/photo");
/** **صورتي كما رفعتُها** (§١٠٩-هـ/١) — لصاحبها وحدَه؛ ٤٠٤ بلا صورة */
export const getMyPhoto = () => api.blob("/auth/me/photo");

export const logout = (refreshToken: string) =>
  api.post<void>("/auth/logout", { refresh_token: refreshToken });

/** **إنهاءُ كلِّ الجلسات** (SPEC §60-ب/١) — كلُّ أجهزة الحساب، وهذا منها. */
export const revokeAllSessions = () => api.post<void>("/auth/sessions/revoke-all");

/** **الدخولُ بالبصمة بعد الخروج** (SPEC §60-ج) — إشعالٌ بجلسةٍ قائمة يعيد سرَّ الجهاز مرّةً، وصرفُه يفتح جلسةً جديدة **ويُدوِّره**،
 *  ونسيانُه («الدخول بحساب آخر») يُبطله. **والسرُّ لا يُقرأ للدخول إلا بعد البصمة** (`lib/biometric.unlockDeviceSecret`). */
export const enrollDeviceLogin = (deviceId: string) =>
  api.post<{ secret: string }>("/auth/device-login/enroll", { device_id: deviceId, app: "rider" });

export const deviceLogin = (deviceId: string, secret: string) =>
  api.post<AuthResponse & { device_secret: string }>(
    "/auth/device-login",
    { device_id: deviceId, secret, app: "rider" },
    { anonymous: true },
  );

export const forgetDeviceLogin = (deviceId: string, secret: string) =>
  api.post<void>("/auth/device-login/forget", { device_id: deviceId, secret, app: "rider" }, { anonymous: true });

// ------------------------------------------------------------ الرحلات

export const estimateRide = (payload: {
  pickup: Coordinates;
  dropoff: Coordinates;
  vehicle_category: VehicleCategory;
  /** محطاتٌ **وسيطة** بترتيبها — والوجهةُ الأخيرة تبقى `dropoff`. */
  stops?: { lat: number; lng: number; address?: string | null }[];
  /** **تقديرُ طرد** (§٦٣-ج/٤) — يضيف رسمَه إلى السعر ويعيد شروطَه (`parcel_fee` · `parcel_terms`). **ولا يُسمّى `parcel`**:
   *  حمولةُ الطلب ترث هذا المخطّطَ في الخلفية، و`parcel` فيها تفاصيلُ الطرد. */
  is_parcel?: boolean;
  /** **«أحضر غرضي»** (§٧٢-ج/١) — مع `is_parcel`: رسمُه هو ومفتاحُه هو. */
  parcel_fetch?: boolean;
  /** **تقديرُ ساعات** (§٦٣-ج/٥) — السعرُ «الساعات × سعرها» بلا نداء مسار، والوجهةُ نقطةُ الانطلاق إن لم تُختر. وغيابُه رحلةٌ
   *  عاديّة — **وسعرُ الساعة وكيلومتراتُها وسقفُها يصلان في كلِّ تقديرٍ على أيِّ حال**. */
  hourly_hours?: number;
  /** **«اشحن مبلغ الرحلة الآن»** (§٨٨/١) — يثبّت هذا التقديرَ عشرَ دقائق ويعيد معرّفَه وما ينقص المحفظة */
  lock_price?: boolean;
  /** **شكلُ مسار الأجرة مع التقدير** (SPEC §١٠٢) — يُعاد حيث `rider_order_sheet_v2` مشتعلٌ وحدَه، ومن نداء التسعير نفسِه */
  with_route?: boolean;
  /** **العرضُ الذي ضغطه الراكب** (أمرُ المالك ٢٩/١٢) — فيعود `chosen_offer` بقيمته وما يُدفع أو بسببه */
  offer_key?: string;
  offer_for_other?: boolean;
  offer_female?: boolean;
}) => api.post<RideEstimate>("/rides/estimate", payload);

export const requestRide = (payload: {
  pickup: Coordinates;
  dropoff: Coordinates;
  vehicle_category: VehicleCategory;
  pickup_address?: string | null;
  dropoff_address?: string | null;
  /** غيابُه يعني «خذ افتراضي ملفي» لا `any` — القرار في الخلفية. */
  gender_preference?: GenderPreference;
  stops?: { lat: number; lng: number; address?: string | null }[];
  /** رمزُ الكوبون كما قبلته الخلفيةُ في التحقق (12-ز) — ورمزٌ خاطئ يرفض الطلب. */
  promo_code?: string;
  /** المشاركة (12-ي) — و`share_gender_confirmed` **حقلٌ مستقلٌّ لا مدموج**:
   *  طلبٌ بتفضيلٍ نسائيٍّ لا يُشارَك إلا باختيارٍ صريحٍ من صاحبته، ودمجُه في
   *  `share` يجعل الموافقةَ ضمنيةً — والقبولُ الصامتُ لا يكفي أمناً. */
  share?: boolean;
  share_gender_confirmed?: boolean;
  /** **رحلةٌ لشخصٍ آخر** (§٦٣-ج/١) — غيابُه رحلةٌ يركبها صاحبُها. والخلفيةُ تفحص المفتاحَ **عند الإنشاء**، فرفضُه
   *  (`ride_for_other_unavailable`) يصل برسالته ولو أخفت الواجهةُ الخيار. */
  for_other?: RideForOther;
  /** **الطرد** (§٦٣-ج/٤) — غيابُه رحلةٌ عاديّة. **والخلفيةُ هي الحارس**: مفتاحٌ مطفأٌ أو رسمٌ صفرٌ ⇒ `parcel_unavailable` (٤٠٣)،
   *  وبلا إقرارٍ بالشروط أو بغير فئة الاقتصادي أو برقمٍ وعنوانٍ لا يصحّان ⇒ `invalid_input` — ويُقال نصُّها تحت الزرّ. */
  parcel?: RideParcel;
  /** **بالساعة** (§٦٣-ج/٥) — غيابُه رحلةٌ عاديّة. **والوجهةُ اختياريّة**: بلاها تُرسل نقطةُ الانطلاق نفسُها `dropoff`. ولا يُجمع
   *  مع «لشخص آخر» ولا الطرد ولا المحطات ولا المشاركة — والخلفيةُ ترفض الجمعَ `invalid_input` برسالته. */
  hourly?: RideHourly;
  /** **«انتظري، نوسّع البحث»** (§٦٤-ج/٤-٣) — للطلب النسائيّ وحدَه (وغيرُه ٤٢٢ بنصّه): دائرةٌ أوسع بين الكبتنات لدقائق أخرى، **وشرطُ
   *  الجنس هو هو**. وغيابُه بحثٌ عاديٌّ كما كان. */
  widen_search?: boolean;
  /** **طريقةُ الدفع المختارة في ورقة الطلب** (`design/PAYMENTS-UNCONFIRMED.md` §٢-١، SPEC §٦٤-ز) — كاش · كليك · محفظة · بطاقة،
   *  **تُرسل حيث `unconfirmed_payments_enabled` مشتعلٌ وحدَه** فلا يتغيّر طلبُ سوقٍ مطفأ. ورفضُها يصل برسالته: قناةٌ مطفأة
   *  (`feature_disabled`) · دافعٌ لا يطابقها (`payer_method_mismatch`) · **كاشٌ موقوفٌ لحسابه** (`cash_channel_off`). */
  payment_method?: PaymentMethod;
  /** **معرّفُ السعر المثبَّت** (§٨٨/١) — مفتاحٌ لا مبلغ: يُؤخذ السعرُ المحفوظُ إن طابقت التفاصيلُ وفي مهلته */
  quote_id?: string;
  /** **«تفاوض»** (SPEC §٩٢) — سعرُ الراكب كما كتبه؛ والخلفيةُ تردّه بنصّها تحت الحدّ أو بغير خطوة السوق. وغيابُه السعرُ العاديّ */
  negotiation?: { offer: string };
  /** **الدفعُ من باقة الكيلومترات** (SPEC §١٦٧) — والكابتنُ يرى «محفظة» وحدَها؛ ورحلةٌ لا تصلح لها الباقةُ تُردّ بنصّ الخلفية */
  use_package?: boolean;
  /** **خذ عرضَ الرحلة الأولى** — حين قرأ الراكبُ ما يدفعه به؛ ويُردّ الطلبُ إن لم يعد له */
  first_ride?: boolean;
  /** **العرضُ الذي ضغطه الراكب** — هو وحدَه يُطبَّق، ويُردّ الطلبُ بسببه إن لم يعد ينطبق (`offer_not_applicable`) */
  offer_key?: string;
}) => api.post<Ride>("/rides", payload);

/** **حالُ «تفاوض»** — عرضُ الراكب، وما اتُّفق عليه، والعرضُ المقابلُ المعلَّقُ بمهلته (§٩٢). */
export const getNegotiation = (rideId: string) => api.get<NegotiationState>(`/rides/${rideId}/negotiation`);

/** **قبولُ عرض الكبتن المقابل** — تُسنَد الرحلةُ إليه بسعره؛ وعرضٌ انقضى أو أُخذ ٤٠٩ برسالته. */
export const acceptCounter = (rideId: string) => api.post<Ride>(`/rides/${rideId}/counter/accept`);

/** **رفضُه** — يمضي الطلبُ إلى الكبتن التالي بسعر الراكب الأصليّ. */
export const rejectCounter = (rideId: string) => api.post<void>(`/rides/${rideId}/counter/reject`);

/** **تغييرُ السعر أثناء البحث** — يبدأ البحثُ من جديد بالسعر الجديد (§٩٢-أ/٥). */
export const changeOffer = (rideId: string, amount: string) => api.post<Ride>(`/rides/${rideId}/offer`, { amount });

/** **«ادفع الساعاتِ نقداً بدل المحفظة» وعكسُه** (§٦٣-ج/٥) — قبل البدء وحدَه؛ وبعده ٤٠٩ برسالته. **والبابُ للراكب صاحب الرحلة**
 *  (غيرُه ٤٠٤)، ويعيد الرحلةَ بقيمتها الجديدة. */
export const changeHourlyPrepay = (rideId: string, prepay: HourlyPrepay) =>
  api.patch<Ride>(`/rides/${rideId}/hourly-prepay`, { prepay });

/** **«تعديل الوجهة»** (SPEC §١٠٩-أ) — السعرُ أوّلاً ولا يتغيّر شيء، ثمّ التأكيدُ أو الرفض */
export const quoteDestination = (rideId: string, target: { lat: number; lng: number; address: string | null }) =>
  api.post<DestinationChange>(`/rides/${rideId}/destination/quote`, target);
export const confirmDestination = (rideId: string, changeId: string) =>
  api.post<Ride>(`/rides/${rideId}/destination/${changeId}/confirm`);
export const declineDestination = (rideId: string, changeId: string) =>
  api.post<DestinationChange>(`/rides/${rideId}/destination/${changeId}/decline`);

/** **رمزُ رابط التتبّع** لرحلةٍ يطلبها لغيره (§٦٣-ج/١) — **الرمزُ نفسُه في كلِّ ضغطة**، والتطبيقُ يبني الرابطَ من عنوانه هو
 *  (`lib/for-other.ts::trackUrl`)، فلا نطاقَ مكتوبٌ في الخلفية يفترق عن مكان التطبيق. */
export const createTrackLink = (rideId: string) =>
  api.post<{ token: string }>(`/rides/${rideId}/track-link`);

/** **ما يراه من يفتح الرابط** — بابٌ عامٌّ **بلا توكن** (`anonymous`): الرمزُ العشوائيُّ هو الإذنُ كلُّه، وزائرُ الصفحة
 *  لا حسابَ له أصلاً. ورمزٌ لا يُعرف ⇒ ٤٠٤. */
export const getPublicTrack = (token: string, signal?: AbortSignal) =>
  api.get<PublicTrack>(`/public/track/${encodeURIComponent(token)}`, { anonymous: true, signal });

// ------------------------------------------------------- الأماكن المحفوظة

/** **أماكنُ الخريطة لسوق الراكب** (SPEC §٧١-د) — فارغةٌ حين مفتاحُها مطفأ. */
export const mapPlaces = () => api.get<MapPlaceSpot[]>("/map-places");

/** **رأسُ نتائج البحث**: ما طابق من أماكن السوق، الأقربُ أوّلاً — ونتائجُ المزوّد تحتها. */
export const searchMapPlaces = (q: string, near?: { lat: number; lng: number }, signal?: AbortSignal) =>
  api.get<MapPlaceSpot[]>("/map-places/search", { query: { q, ...(near ?? {}) }, signal });

/** **البحثُ الموحَّد عبر الخلفية** (قرارُ المالك ٢٠٢٦-١١-١٥): المحفوظةُ والأخيرةُ وأماكنُ TAXO ثمّ البياناتُ المفتوحة (OpenStreetMap +
 *  Overture) ثمّ Mapbox احتياطاً — مرتّبةً في الخلفية. */
export interface PlaceSearchItem {
  id: string;
  source: "saved" | "recent" | "taxo" | "learned" | "google" | "open" | "mapbox";
  name: string;
  address: string;
  lat: number | null;
  lng: number | null;
  place_id: string | null;
  distance_m: number | null;
  /** **صنفُ الأيقونة** (§١٠٤/١١) — نصٌّ لا تعداد: صنفٌ جديدٌ في الخادم أيقونةٌ عامّة (`lib/place-search.ts`)، و`null` كذلك */
  category?: string | null;
}
export interface PlaceSearchAnswer {
  items: PlaceSearchItem[];
  attribution: "google" | "open" | "mapbox" | null;
  /** **نسبةُ ODbL** — تُعرض تحت القائمة حين تأتي النتائجُ من البيانات المفتوحة */
  attribution_text: string | null;
}
export const placeSearch = (q: string, near?: { lat: number; lng: number }, signal?: AbortSignal) =>
  api.get<PlaceSearchAnswer>("/places/search", { query: { q, ...(near ?? {}) }, signal });

export const listPlaces = () => api.get<SavedPlace[]>("/me/places");

export const createPlace = (payload: {
  label: string;
  lat: number;
  lng: number;
  address?: string | null;
  icon?: PlaceIcon;
}) => api.post<SavedPlace>("/me/places", payload);

export const updatePlace = (
  id: string,
  payload: Partial<{
    label: string;
    lat: number;
    lng: number;
    address: string | null;
    icon: PlaceIcon;
  }>,
) => api.patch<SavedPlace>(`/me/places/${id}`, payload);

export const deletePlace = (id: string) => api.del<void>(`/me/places/${id}`);

export const getActiveRide = () => api.get<Ride | null>("/rides/me/active?side=rider");

export const getRide = (rideId: string) => api.get<Ride>(`/rides/${rideId}`);

export const listMyRides = (limit = 20, offset = 0, group?: RideGroup) =>
  api.get<RideListItem[]>("/rides/me", { query: { limit, offset, side: "rider", group } });

/** بطاقةُ «حسابي» (R15) — **للراكب وحدَه**، والمتوسّطُ يُحسب في الخلفية (§٦١-ط/٢). */
export const getRiderSummary = () => api.get<RiderSummary>("/rides/me/summary");

/** `reason_code` سببٌ **مصنَّف** بجانب النص: `gender_mismatch` وحدها تُسقط
 *  رسوم الإلغاء وتُدخل بلاغاً، فلا تُترك لنصٍّ حر (المرحلة 10-ج). */
export const cancelRide = (
  rideId: string,
  reason?: string,
  reasonCode?: "gender_mismatch" | "other",
) =>
  api.post<Ride>(`/rides/${rideId}/cancel`, {
    reason: reason ?? null,
    reason_code: reasonCode ?? null,
  });

export const nearbyDrivers = (lat: number, lng: number) =>
  api.get<NearbyDriver[]>("/drivers/nearby", { query: { lat, lng } });

// ------------------------------------------------------------ التقييم

export const listRideRatings = (rideId: string) =>
  api.get<Rating[]>(`/rides/${rideId}/ratings`);

/** تحقّقٌ من كوبونٍ **لا يستهلكه** (12-ز): الخصمُ يُحسب في الخلفية على التقدير،
 *  والرمزُ يُرسل بعدها مع الطلب فتُجمَّد قاعدتُه على الرحلة. */
export const validatePromo = (
  code: string,
  fare: string,
  countryCode: CountryCode,
) =>
  api.post<PromoPreview>("/rides/promo/validate", {
    code,
    country_code: countryCode,
    fare,
  });

/** خيارا البقشيش وسقفُه — أو `offered=false` فلا تُرسم الأزرار (12-و). */
export const getTipOptions = (rideId: string) =>
  api.get<TipOptions>(`/rides/${rideId}/tip`);

export const addTip = (rideId: string, amount: string) =>
  api.post<Tip>(`/rides/${rideId}/tip`, { amount });

export const rateRide = (rideId: string, stars: number, comment?: string, tags: RatingTag[] = []) =>
  api.post<Rating>(`/rides/${rideId}/ratings`, { stars, comment: comment || null, tags });

// ------------------------------------------------------------ الدفع

export const getRidePayments = (rideId: string) =>
  api.get<RidePayments>(`/rides/${rideId}/payments`);

export const payRide = (
  rideId: string,
  method: PaymentMethod,
  idempotencyKey: string,
  extras: { save_card?: boolean; saved_card_id?: string } = {},
) =>
  api.post<RidePayments>(`/rides/${rideId}/payments`, {
    method,
    idempotency_key: idempotencyKey,
    ...extras,
  });

/** مرجع حوالة كليك — **يُكتب مرةً واحدة** (SPEC القسم 6.3). */
export const submitCliqReference = (paymentId: string, transferReference: string) =>
  api.post<RidePayments>(`/payments/${paymentId}/cliq-reference`, {
    transfer_reference: transferReference,
  });

// --------------------------- المدفوعاتُ غيرُ المؤكَّدة (`design/PAYMENTS-UNCONFIRMED.md`، SPEC §٦٤-ز)

/** **«رحلةٌ لم يكتمل دفعها»** — ما يُعرض بعد الترحيب وقبل الرئيسية (§٦)، **الأقدمُ أوّلاً**. ومطفأً تعود فارغةً بلا منع. */
export const getMyUnconfirmed = () => api.get<RiderUnconfirmed>("/payments/me/unconfirmed");

/** **«سلّمتُ المبلغ للكبتن»** — إقرارُ الراكب على دفعة كاش، **بلا قيد** (المستلمُ هو الحَكَم في النقد). والضغطةُ الثانيةُ تعيد
 *  الحالَ نفسَها، **ويُقبل على النزاع** («سلّمتُه» — روايتُه للمشرف). */
export const declareHandover = (paymentId: string) =>
  api.post<RidePayments>(`/payments/${paymentId}/declare`);

/** **«غيّر طريقة الدفع» و«سأدفع الآن»** (§٢-١ و§٦) — **حملُ `POST /rides/{id}/payments` حرفاً**: يُلغى المعلَّقُ ويُفتح الجديدُ في
 *  معاملةٍ واحدة، **وسقوطُ الجديد يُبقي القديمَ كما كان**. والردُّ حالُ الرحلة كلِّها كردِّ الدفع (ومنه `card_order` برابطه). */
export const changePaymentMethod = (
  paymentId: string,
  method: PaymentMethod,
  idempotencyKey: string,
  extras: { save_card?: boolean; saved_card_id?: string } = {},
) =>
  api.post<RidePayments>(`/payments/${paymentId}/change-method`, {
    method,
    idempotency_key: idempotencyKey,
    ...extras,
  });

export const getCardOrder = (cartId: string) =>
  api.get<import("@/api/types").CardOrder>(`/payments/card/orders/${cartId}`);

export const simulateMockCard = (cartId: string, outcome: "paid" | "declined") =>
  api.post<import("@/api/types").CardOrder>(`/payments/card/mock/${cartId}`, { outcome });

export const listSavedCards = () => api.get<SavedCard[]>("/payments/cards");

export const setDefaultCard = (cardId: string) =>
  api.post<SavedCard>(`/payments/cards/${cardId}/default`);

export const deleteSavedCard = (cardId: string) =>
  api.del<void>(`/payments/cards/${cardId}`);

// **وحُذف `confirmPayment` من تطبيق الراكب** (2026-08-23): البابُ في الخلفية
// `CurrentDriver` — **فراكبٌ يطرقه يُردّ ٤٠٣ دائماً**، ولا شاشةَ تطرقه.
// وتأكيدُ الكاش فعلُ من قبض المال، والراكبُ يقرأ حالَ الدفع ولا يقرّرها.
//
// **وبقاؤه مُصرَّحاً كان دعوةً** لمن يبني شاشةَ الدفع غداً أن يصله بزرّ،
// فيبني زرّاً يردّ ٤٠٣ — وهو أسوأُ من غيابه: **زرٌّ لا يعمل يُقرأ عطباً في
// الحساب لا في الصلاحية**.

// ------------------------------------------------------------ المحفظة

export const getWallet = () => api.get<Wallet>("/wallet/me?wallet=rider");

export const listTransactions = (limit = 20, offset = 0) =>
  api.get<WalletTransaction[]>("/wallet/me/transactions?wallet=rider", {
    query: { limit, offset, wallet: "rider" },
  });

export const listTopups = (limit = 20, offset = 0) =>
  api.get<TopupRequest[]>("/wallet/me/topups", { query: { limit, offset } });

/** كليك اليدوي: طلبٌ ينتظر موظفاً (SPEC القسم 7). */
export const createTopupRequest = (amount: string, reference: string) =>
  api.post<TopupRequest>("/wallet/me/topups?wallet=rider", {
    method: "cliq",
    amount,
    reference,
  });

/** **يُعلن محفظةَ الراكب** (SPEC §22): البابُ يخدمه التطبيقان، ومن حمل
 *  الدورين لا يقول دورُه أيَّ محفظةٍ يعني — فيرتدّ بلا إعلانٍ ولا يشحن أصلاً.
 *  وهذا التطبيقُ تطبيقُ الراكب، **فسياقُ الفعل معلومٌ هنا يقيناً** كما هو
 *  معلومٌ في `getWallet` أعلاه (`?wallet=rider`). */
export const createCardTopup = (amount: string, extras: { save_card?: boolean; saved_card_id?: string } = {}) =>
  api.post<import("@/api/types").CardOrder>("/wallet/me/topups/card?wallet=rider", {
    amount,
    ...extras,
  });

/** كليك الآلي: رمزٌ يُمسح وحسابُ التاجر يشهد (SPEC القسم 7 — المرحلة 8). */
export const createCliqTopup = (amount: string) =>
  api.post<CliqTopup>("/wallet/me/topups/cliq?wallet=rider", { amount });

export const checkCliqTopup = (cartId: string) =>
  api.get<CliqTopup>(`/wallet/me/topups/cliq/${cartId}`);

export const lookupRecipient = (phone: string) =>
  api.get<TransferRecipient>("/wallet/transfer/recipient", { query: { phone } });

/** **ورقةُ التحويل إلى دولةٍ أخرى** (أمرُ المالك ٢٠٢٦-١١-٢٢) — المبالغُ والسعرُ والرسمُ من الخلفية، والواجهةُ تعرضها كما هي (§14). */
export const quoteTransfer = (phone: string, amount: string) =>
  api.get<CrossQuote>("/wallet/transfer/quote", { query: { phone, amount } });

export const transfer = (
  recipientPhone: string,
  amount: string,
  idempotencyKey: string,
  /** **ما عرضته ورقةُ التأكيد للتحويل بين الدول** — إن تغيّر السعرُ ترفض الخلفيةُ بدل أن تُرسل غيرَه */
  expectedReceived?: string,
) =>
  api.post<WalletTransaction>("/wallet/me/transfers", {
    recipient_phone: recipientPhone,
    amount,
    idempotency_key: idempotencyKey,
    ...(expectedReceived ? { expected_received: expectedReceived } : {}),
  });

// ------------------------------------------------------------ الأجهزة

export const registerDevice = (payload: {
  device_id: string;
  token: string;
  platform: "ios" | "android" | "web";
  /** **مجموعةُ القنوات التي على الجهاز فعلاً** (§٦١-ل) — وغيابُها حزمةٌ أقدم. */
  push_channels?: number;
  /** **غلافٌ يحمل الودجاتِ الجديدة** (أمرُ المالك ٢١/١١ الثالث، البند ٦) — به يصله إشعارُ «جديد: ودجات TAXO لشاشتك» وحدَه. */
  shell_widgets?: boolean;
  /** **إصدارُ الغلاف** (البند ١١) */
  app_version?: string;
}) => api.put<Device>("/me/devices", payload);

export const unregisterDevice = (deviceId: string) =>
  api.del<void>(`/me/devices/${deviceId}`);

export const getNotificationPreferences = () =>
  api.get<NotificationPreferences>("/me/notification-preferences");

/** **«نغمة الإشعارات»** — النغمةُ وحدَها، والإعلاناتُ لا تُمسّ */
export const setNotificationTone = (tone: string) =>
  api.put<NotificationPreferences>("/me/notification-preferences", { notification_tone: tone });

export const setNotificationPreferences = (marketingPushEnabled: boolean) =>
  api.put<NotificationPreferences>("/me/notification-preferences", {
    marketing_push_enabled: marketingPushEnabled,
  });

// --------------------------------------------- الرحلات المجدولة (12-ط)

export const listBookings = () => api.get<Booking[]>("/me/bookings");

/** حجزٌ جديد — **والموعدُ يُرسل بمنطقته الزمنية**: `datetime-local` يعطي وقتاً
 *  بلا منطقة، وإرسالُه كما هو يجعل الخلفيةَ ترفضه (وهي تفعل ذلك صراحةً بدل أن
 *  تخمّن منطقةً فتحجز موعداً غير الذي رآه صاحبُه). */
export const createBooking = (body: {
  pickup: Coordinates;
  dropoff: Coordinates;
  scheduled_at: string;
  vehicle_category: VehicleCategory;
  pickup_address?: string | null;
  dropoff_address?: string | null;
  gender_preference?: GenderPreference;
  /** **حجزٌ مضمون** (§٦٣-ج/٣) — رسمُه من المحفظة لحظةَ الحجز، **ويُرفض الحجزُ كلُّه** إن لم يكفِ الرصيد أو كان أقربَ
   *  من ساعتين. وغيابُه حجزٌ عاديٌّ كما كان. */
  guaranteed?: boolean;
  /** **«رحلتك الأولى علينا»** — يُحجز العرضُ لهذا الموعد؛ يُرسل حين رأى صاحبُه ما يدفعه وحدَه */
  first_ride?: boolean;
  /** **طريقةُ الدفع التي على التذكرة** (٢٩/١٢: حجزٌ بلاها ⇐ دفعتُه لا تولد مع نهاية الرحلة ولا تظهر في «ينتظرون تأكيدك») */
  payment_method_hint?: PaymentMethod;
}) => api.post<Booking>("/me/bookings", body);

export const cancelBooking = (bookingId: string) =>
  api.del<Booking>(`/me/bookings/${bookingId}`);

/** **«اطلبيها بأي كبتن»** (§٦٤-ج/٤-١) — لحجزٍ نسائيٍّ ينتظر اختيارَها (`awaiting_choice`). **يبدّل التفضيلَ تحت قفل الحجز ولا يُنشئ
 *  رحلة**: الدورةُ تطلبه خلال دقيقة (لا «نفّذ الآن» — رأسُ `routers/bookings.py`). ويعيد الحجزَ بحاله الجديدة. */
export const chooseAnyCaptain = (bookingId: string) =>
  api.post<Booking>(`/me/bookings/${bookingId}/any-captain`);

// --------------------------------------------- المشوارُ الثابت (§٦٣-ج/٦)

/** **التسعير** — السعرُ المجمَّدُ للرحلة وعددُها والمجموعُ ونسبةُ الخصم، **كلُّها من الخلفية**. ومطفأً أو بخصمٍ صفرٍ ٤٠٣
 *  `rider_subscription_unavailable`، وبلا يومٍ أو ببدءٍ ليس بعد اليوم ٤٢٢ بنصّه. */
export const quoteCommute = (plan: CommutePlan) => api.post<CommuteQuote>("/me/commutes/quote", plan);

/** **الشراء من المحفظة مقدّماً** — الحمولةُ نفسُها، والسعرُ يُعاد حسابُه هناك لا يُرسل. ورصيدٌ لا يغطّي ٤٠٩ `insufficient_balance`. */
export const buyCommute = (plan: CommutePlan) => api.post<Commute>("/me/commutes", plan);

/** **اشتراكاتي** — كلُّها بأحوالها، الأحدثُ بدءاً أوّلاً. **ويُقرأ ولو أُطفئت الخدمة**: مالُ القائم مدفوع. */
export const listMyCommutes = () => api.get<Commute[]>("/me/commutes");

/** **تعليقُ يومٍ قادمٍ من أيامه** — لا تُولَّد رحلتاه، **ويُرحَّل إلى ما بعد آخر يوم** (`ends_on` يمتدّ). وفوق الحدّ ٤٠٩ برسالته،
 *  ويومٌ ليس من أيامه ٤٢٢ برسالته. */
export const suspendCommuteDay = (commuteId: string, day: string) =>
  api.post<Commute>(`/me/commutes/${commuteId}/suspend`, { day });

/** **الإلغاء** — الحجوزُ القادمةُ تُلغى، **وكلُّ رحلةٍ لم تكتمل تعود بسعرها رصيداً في المحفظة لا نقداً**. */
export const cancelCommute = (commuteId: string) =>
  api.post<Commute>(`/me/commutes/${commuteId}/cancel`);

/** **«استبدل الكبتن»** — يُفكّ المعتمد فيعود المشوارُ مفتوحاً لغيره. */
export const releaseCommuteCaptain = (commuteId: string) =>
  api.del<Commute>(`/me/commutes/${commuteId}/captain`);

// --------------------------------------------- بين المدن (§٦٣-ج/٧)

/** **الرحلاتُ المفتوحةُ في سوقه** — القادمةُ وحدَها، الأقربُ انطلاقاً أوّلاً. **ومطفأً ٤٠٣ `intercity_unavailable`** بنصّه: الخدمةُ
 *  تنتظر قرارَ المالك بعد مراجعة القانون، فالشاشةُ لا تُفتح أصلاً حيث المفتاحُ مطفأ. */
export const listIntercityTrips = () => api.get<IntercityTrip[]>("/intercity/trips");

/** **الحجز** — المقاعدُ تُخصم من المحفظة لحظتَها (رصيدٌ لا يغطّي ٤٠٩ `insufficient_balance`)، **أو السيارةُ كاملةً نقداً للكبتن**
 *  حين لا مقعدَ محجوزٌ بعد. **والمبلغُ يُحسب هناك** ويعود في `amount` — لا يُرسل ولا يُضرب هنا. */
export const bookIntercity = (body: { trip_id: string; seats: number; whole_car: boolean; first_ride?: boolean }) =>
  api.post<IntercityBooking>("/intercity/bookings", body);

/** **حجوزاتي** — كلُّها بأحوالها، الأحدثُ أوّلاً. **ويُقرأ ولو أُطفئت الخدمة**: مالُ القائم محفوظ. */
export const listIntercityBookings = () => api.get<IntercityBooking[]>("/intercity/bookings");

/** **الإلغاءُ قبل الانطلاق يعيد المالَ كاملاً** إلى المحفظة (`intercity_refund`)؛ وبعده ٤٠٩ برسالته. */
export const cancelIntercityBooking = (bookingId: string) =>
  api.post<IntercityBooking>(`/intercity/bookings/${bookingId}/cancel`);

// --------------------------------------------- الاسترداد الأسبوعي (§٦٣-ج/٨)

/** **ما يُرسم بجانب النار** — الأيامُ الباقيةُ والمبلغُ المنتظَر وهل رُكب اليوم، **كلُّها من الخلفية بيوم السوق**. ومطفأً أو بمبلغٍ صفرٍ
 *  `{enabled: false}` لا خطأ — فلا نارَ تُرسم بلا وعد. */
export const getWeeklyCashback = () => api.get<WeeklyCashback>("/me/cashback");

/** **مطاراتُ سوق الراكب** (§٦٣-ج/٢) — اسمٌ ونقطةٌ داخل مضلّع كلٍّ منها، ومطفأُ المفتاح يعيد قائمةً فارغة. */
export const getAirports = () => api.get<Airport[]>("/airports");

// ------------------------------------------------ صندوق الإشعارات (9-ب)

/** **صندوقُ وارد لا سجلُّ إرسال**: الصفُّ أثرُ الحدث لا أثرُ المزود — يوجد بلا
 *  عقد FCM، ويوجد حين كان المقبسُ مفتوحاً فلم يُرسل Push أصلاً. */
export const listNotifications = (limit = 30, offset = 0) =>
  api.get<UserNotification[]>(
    `/me/notifications?limit=${limit}&offset=${offset}`,
  );

export const unreadCount = () =>
  api.get<{ unread: number }>("/me/notifications/unread-count");

/** بلا `ids` = الكلُّ مقروء — وهو ما يفعله زرُّ «تحديد الكل كمقروء». */
export const markNotificationsRead = (ids?: string[]) =>
  api.post<{ unread: number }>("/me/notifications/read", ids ? { ids } : {});

/** شكلُ مسار الرحلة على الطرق — للطرفين بعد القبول (البند ٨).
 *
 * **يُقرأ مرةً لكل رحلة**: الخلفيةُ تجمّده على الرحلة لحظةَ القبول، فقراءتُه
 * ثانيةً تعيد الشيءَ نفسَه — والتتبّعُ بعد البدء قصٌّ في المتصفح لا نداءٌ جديد.
 * وقائمةٌ فارغةٌ جوابٌ صحيح: تُرسم الدبابيسُ وحدها.
 */
export const getRouteLine = (rideId: string) =>
  api.get<{ points: number[][] }>(`/rides/${rideId}/route-line`);

/** **المسارُ الذي سارته الرحلة** — لتفاصيلها بعد أن تنتهي (R18، §٦٢-ج/١١). **لطرفَيها وحدهما**، وغيرُهما ٤٠٤.
 *  **وغيرُ `getRouteLine`**: ذاك ما قاله Mapbox قبل السير، وهذا ما سجّله بثُّ الكبتن أثناءه. */
export const getRecordedRoute = (rideId: string) =>
  api.get<RecordedRoute>(`/rides/${rideId}/route`);

/** **عددُ رحلات الكبتن المكتملة** لبطاقته في R08 (§٦٢-ج/٢٧) — **مفتاحُه الرحلةُ لا الكبتن**، ويُجيب ما دامت جارية. */
export const getRideDriverStats = (rideId: string) =>
  api.get<RideDriverStats>(`/rides/${rideId}/driver/stats`);

/** **«رحلتك الأولى علينا»** — أهي لصاحب الحساب الآن؟ */
export const getFirstRide = () => api.get<FirstRideOffer>("/rides/first-ride");

/** رمزُ الإحالة ومن سجّل به — **منفذٌ واحدٌ للتطبيقين** (`/me/` لا `/drivers/me/`):
 *  الرمزُ صار لكل حساب، ومسارٌ تحت `/drivers` بابٌ لا يفتح للراكب أصلاً. */
export const getMyReferrals = () => api.get<MyReferrals>("/me/referrals");

/** رمزُ تسليمٍ إلى التطبيق الآخر — **قصيرُ العمر، أحاديُّ الاستعمال** (§23).
 *
 * ولا ينقل رمزَ التجديد: تدويرُه أحاديٌّ فحاملان يُبطل أحدُهما الآخر.
 */
export const startHandoff = () =>
  api.post<{ token: string; expires_in: number }>("/auth/handoff", {
    target: "driver",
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


/** بلاطاتُ الشاشة الرئيسة ولافتاتُها — **نداءٌ واحدٌ لشاشةٍ واحدة**.
 *
 * **وندءان يعنيان شاشةً تُرسم على مرحلتين**: البلاطاتُ تظهر ثم تقفز اللافتةُ
 * فوقها، **وهو ارتجافٌ يراه المستخدمُ عطباً**.
 *
 * **و`surface` سياقُ الفعل لا دورُ الفاعل**: من يحمل الدورين يرى ما يخصّ
 * التطبيقَ الذي هو فيه.
 */
export const getStorefront = () =>
  api.get<Storefront>("/storefront", { query: { surface: "rider" } });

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

/** **«المساعدة والدعم»** (R30، §٦٢-ج/١٦): الأسئلةُ الشائعةُ وبريدُ الدعم **من إعدادات الموقع التي يديرها المشرف** —
 *  البابُ العامُّ نفسُه الذي تقرؤه الصفحةُ التعريفية (`GET /public/site`)، **فلا نسخةَ ثانيةً للمحتوى تفترق عنها**.
 *  و`anonymous` بقصد: البابُ بلا جلسة، ولا شيءَ فيه يخصّ شخصاً. */
export const getSiteHelp = () =>
  api.get<SiteHelp>("/public/site", { anonymous: true });

// ------------------------------------------- إغلاقُ الحساب (٢٠٢٦-٠٩-٠٧)
//
// **بابُ الكبتن نفسُه** — `‎/account/deactivation` — ولم يُبنَ ثانٍ بجانبه:
// **بابان يفعلان الشيءَ نفسَه يفترقان أوّلَ تعديل**، فيُصلَح مانعٌ في أحدهما
// ويُنسى في أخيه، **ويخرج راكبٌ من بابٍ لا يسأل ما يسأله بابُ الكبتن**.

/** حالُ الطلب وموانعُه — سؤالٌ واحدٌ بجوابٍ واحد. */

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



// ------------------------------------------------- تقاريرُ الأعطال (2026-09-20)

/** **بلا جلسة بقصد**: الشاشةُ التي تسقط أكثرَ من غيرها هي شاشةُ الدخول. */
export const postErrorReport = (body: ErrorReportBody) =>
  api.post<{ accepted: boolean }>("/telemetry/errors", body, {
    anonymous: true,
  });

/** «تصل خلال 3 د» لكلِّ فئةٍ قبل الطلب (§٦٢-ج/١٠) — **`enabled: false` حيث المفتاحُ مطفأ** فلا يُرسم شيء، وفئةٌ بلا كبتنٍ متاحٍ غائبة. */
export interface NearestEta {
  enabled: boolean;
  categories: { vehicle_category: VehicleCategory; minutes: number }[];
  /** **فئاتُ السوق التي لها كبتنٌ متاحٌ قريب** (SPEC §٩١-ب/٨) — **تصل ولو أُطفئ زمنُ الوصول**؛ وما غاب منها «غير متاح قريباً».
   *  وغيابُها كلُّه خادمٌ أقدم — فلا يُرسم شيء. */
  available?: VehicleCategory[] | null;
}

export const getNearestEta = (point: Coordinates) =>
  api.get<NearestEta>("/rides/eta", { query: { lat: point.lat, lng: point.lng } });

/** مسارُ الاقتراب (§٦٢-ج/١٠) — لطرفَي الرحلة، `[[lng, lat]…]` ومدّتُه ومسافتُه؛ **والوقتُ المتبقّي يُحسب في الهاتف** (`lib/arrival`). */
export interface ApproachRoute {
  points: number[][];
  duration_min: number;
  distance_km: number;
}

export const getApproach = (rideId: string) => api.get<ApproachRoute>(`/rides/${rideId}/approach`);

/** **رمزُ الرحلة لصاحبتها** (§٦٢-ج/٥، RW4) — تطلبه منها الكبتنةُ قبل أن تركب؛ و٤٠٤ لرحلةٍ بلا رمزٍ أو بدأت. */
export const getStartCode = (rideId: string) => api.get<{ code: string }>(`/rides/${rideId}/start-code`);

// ------------------------------------------------- محادثةُ الرحلة ومكالمتُها (SPEC §٦٦)
//
// **المساراتُ نفسُها للراكب وللكبتن** — الخلفيةُ تقرأ أيَّ طرفٍ أنا من الرحلة لا من الدور. **والنسخةُ نفسُها في تطبيق الكبتن**.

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
    /** **باقةٌ تُشترى بهذه الدفعة عند اعتمادها** (كليك الأردن، أمرُ المالك ١٨/١٢) */
    packagePlanId?: string;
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
  if (input.packagePlanId) form.append("package_plan_id", input.packagePlanId);
  return sendForm<MyPaymentRequest>("POST", "/payment-requests", form, options);
}

export const listMyPaymentRequests = (limit = 10) =>
  api.get<MyPaymentRequest[]>("/payment-requests/me", { query: { limit } });

export const cancelPaymentRequest = (requestId: string) =>
  api.post<MyPaymentRequest>(`/payment-requests/${requestId}/cancel`, {});

/** **رمزُ بطاقة TAXO يشحن المحفظةَ مرّةً واحدة** (SPEC §٧٣-هـ المرحلة ٢) — والمحاولاتُ الخاطئةُ مسقوفةٌ في الخادم. */
export const redeemTaxoCard = (code: string) =>
  api.post<TaxoCardRedeemed>("/taxo-cards/redeem", { code, wallet: "rider" });

/** **صفحةُ الوسيط** (المرحلة ٣) — يُفتح رابطُها ثمّ يعود التطبيقُ إلى `/wallet/pay/return?r=…`. */
export const openPaymentCheckout = (body: {
  methodId: string;
  purpose: PaymentRequestPurpose;
  amount: string;
  planId?: string;
}) =>
  api.post<PaymentCheckout>("/payment-requests/checkout", {
    provider_id: body.methodId,
    purpose: body.purpose,
    amount: body.amount,
    plan_id: body.planId ?? null,
    wallet: "rider",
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

/** **رابطُ إيصال PDF** (SPEC §٨٨/٢) — خمسُ دقائقَ ومرّةً واحدة؛ ولدفعةٍ معتمدةٍ وحدَها (وغيرُها ٤٢٢ برسالته). */
export const receiptLink = (requestId: string) =>
  api.post<{ url: string; expires_in: number }>(`/payment-requests/${requestId}/receipt-link`, {});

/** **فاتورةُ الرحلة المفصّلة** (أمرُ المالك ١٩/١٢) — أتظهر لرحلتي؟ ثمّ رابطُ PDF قصيرُ العمر (خمسُ دقائقَ ومرّةً واحدة)، **نسخةُ الراكب**. */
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

/** **نقطةُ التقاطٍ مقترحة** (البند ١١، §٩٧/١١) — `place` نقطةُ المالك باسمها، و`history` حيث بدأت رحلاتٌ سابقة (مجمَّعة)؛ و`null` لا أفضل. */
export interface PickupSuggestion {
  lat: number;
  lng: number;
  name_ar: string | null;
  name_en: string | null;
  source: "place" | "history";
  distance_m: number;
}
export const pickupSuggestion = (lat: number, lng: number, signal?: AbortSignal) =>
  api.get<PickupSuggestion | null>("/pickup/suggestion", { query: { lat, lng }, signal });

/** **اشتراكُ الراكب** (البند ١٣، §٩٧/١٣) — الخطط والاشتراكُ الحاليّ، والأرقامُ كلُّها من الخلفية. */
export interface MyPlans {
  enabled: boolean;
  currency: string;
  plans: {
    id: string;
    name: string;
    days: number;
    price: string;
    discount_percent: string;
    per_ride_cap: string;
    monthly_cap: string;
    terms: string | null;
  }[];
  current: {
    plan_name: string;
    starts_at: string;
    ends_at: string;
    discount_percent: string;
    per_ride_cap: string;
    monthly_cap: string;
    saved: string;
    month_left: string;
    can_renew: boolean;
  } | null;
}
/** **باقاتُ الكيلومترات** (SPEC §١٦٧) — الرصيدُ بقيمته، والباقاتُ المعروضة، والشراءُ من المحفظة، ومفتاحُ التجديد (مطفأٌ افتراضاً) */
export interface MyKmPackage {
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
export interface KmPackagePlan {
  id: string;
  name: string;
  name_fr: string | null;
  km: string;
  /** الثمنُ المضبوط — و`price_to_pay` ما يُدفع الآن بعد الخصم الساري (الخلفيّةُ وحدَها تحسبه) */
  price: string;
  price_to_pay: string;
  discount_active: boolean;
  discount_percent: string | null;
  discount_ends_at: string | null;
  /** الثمنُ ناقصاً ما يُدفع — **مع الخصم الساري وحدَه**، وإلا `null` (لا «توفيرَ» وهميّ) */
  saving: string | null;
  /** ما ينقص المحفظةَ لشرائها الآن (صفرٌ إن كفت) — من الخلفيّة */
  shortfall: string;
  price_per_km: string;
  days: number;
  vehicle_category: string;
  is_active: boolean;
  sort_order: number;
}
/** نوعُ قيد الكيلومترات (`rider_package.ENTRY_KINDS` في الخلفيّة — صفُّ نصوصٍ لا تعداد، فيُقرأ نصّاً ويُسمّى في الشاشة) */
export type KmEntryKind = string;
export interface MyKmPackages {
  enabled: boolean;
  currency: string;
  /** رصيدُ المحفظة — لملخّص التأكيد («الرصيد · الثمن · الباقي») */
  wallet_balance: string;
  /** الخطّةُ التي اشتراها أكثرُ الركّاب في الدولة (إن تفرّدت) — «الأكثرُ اختياراً»، وإلا `null` */
  popular_plan_id: string | null;
  opening_km: string;
  min_trip_km: string;
  max_trip_km: string;
  rollover_cap_km: string;
  /** `exempt` = بلا زيادة الليل والذروة على الباقة */
  surge_mode: "exempt" | "scaled" | "disabled" | "taxo_pays";
  km: string;
  value: string;
  packages: MyKmPackage[];
  plans: KmPackagePlan[];
  entries: { id: string; kind: KmEntryKind; km: string; value: string; ride_id: string | null; created_at: string | null }[];
}
export const getMyKmPackages = () => api.get<MyKmPackages>("/rider-packages/me");
export const buyKmPackage = (planId: string, idempotencyKey: string, expectedPrice?: string) =>
  api.post<MyKmPackages>("/rider-packages/purchase", {
    plan_id: planId,
    idempotency_key: idempotencyKey,
    ...(expectedPrice ? { expected_price: expectedPrice } : {}),
  });
export const setKmPackageAutoRenew = (packageId: string, autoRenew: boolean) =>
  api.patch<MyKmPackages>(`/rider-packages/${packageId}/auto-renew`, { auto_renew: autoRenew });

export const getMyPlans = () => api.get<MyPlans>("/rider-plans");
export const subscribePlan = (planId: string) => api.post<MyPlans>(`/rider-plans/${planId}/subscribe`, {});

/** **«نقاطي»** (البند ١٤، §٩٧/١٤) — الرصيدُ والمستوى والانتهاء وقيمةُ الاستبدال، كلُّها من الخلفية. */
export interface MyLoyalty {
  enabled: boolean;
  currency: string;
  points: number;
  tier: "bronze" | "silver" | "gold";
  year_points: number;
  next_tier: "silver" | "gold" | null;
  to_next: number | null;
  bonus_percent: number;
  redeem_points: number | null;
  redeem_value: string | null;
  redeemable_value: string;
  expiry_days: number | null;
  expiring_points: number;
  expiring_at: string | null;
}
export const getMyLoyalty = () => api.get<MyLoyalty>("/loyalty/me");
export const redeemLoyalty = (blocks: number) => api.post<MyLoyalty>("/loyalty/me/redeem", { blocks });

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

/** **خريطةُ البيانات المفتوحة لم تُحمَّل** — بلاغٌ واحدٌ في الجلسة (`lib/map-engine`)، فيصل المالكَ إشعارٌ والتطبيقُ عاد إلى Mapbox. */
export const reportMapDisplayFailure = (reason: string) =>
  api.post<void>("/places/health", { feature: "display", reason });


// ------------------------------------------------------------------ الخريطةُ المفتوحة (أمرُ المالك ١٨/١١ السابع)

/** **قالبُ مربّعات الأماكن المفتوحة** — يطلبه المحرّكُ نفسُه بلا رأس دخول (`routers/map_community.py`) */
export const openPlacesTiles = () => `${API_URL}/map/tiles/places/{z}/{x}/{y}.pbf`;

/** **عروضُ الراكب** (SPEC §١١٤-د) — ما ينطبق عليه بلا رمز، وكوبوناتُ المحلّات الشريكة، وشارةُ «راكب مميّز». والقيمُ كما ضبطها المشرف. */
export const getMyRiderOffers = () => api.get<MyRiderOffers>("/rider-offers");
/** **«سجّلي اهتمامكِ بكابتنة»** (لوحةُ العروض) — وتكرارُه لا يكتب صفّاً ثانياً */
export const registerWomenInterest = () => api.post<{ registered: boolean; new: boolean }>("/rider-offers/women-interest", {});
/** **خصمُ المشوار كما يُقال للراكب** — قبل القبول «يُطبَّق عند قبول كابتنٍ مشارك» */
export const getRideOfferNote = (rideId: string) =>
  api.get<{ note: RideOfferNote | null }>(`/rider-offers/ride/${rideId}`);


// ── **مدينةُ الراكب** (البند ١٩، SPEC §١٣١) — سؤالُ المرّة الواحدة
export const citiesOf = (country: import("@/api/types").CountryCode) =>
  api.get<import("@/api/types").CatalogCity[]>(`/catalog/cities?country=${country}`, { anonymous: true });
/** **أيُّ مدينةٍ هنا؟** (أمرُ المالك ١٠/١٢ الثالث/أ/٢-ب) — اقتراحٌ لحقل المدينة من موقع الجهاز، **ولا يُحفظ شيء** حتى يحفظ صاحبُه */
export const locateCity = (country: import("@/api/types").CountryCode, lat: number, lng: number) =>
  api.get<{ city_id: string; name_ar: string; name_en: string | null } | null>(
    `/catalog/cities/locate?country=${country}&lat=${lat.toFixed(5)}&lng=${lng.toFixed(5)}`,
    { anonymous: true },
  );
export const setMyAccountCity = (cityId: string) => api.put<void>("/account/city", { city_id: cityId });

// ------------------------------------------------------------ «تابعنا» (SPEC §١٦٣) — حساباتُ TAXO الرسميّة لدولة المستخدم

/** المنصّاتُ الخمس — `Literal` في الخلفيّة لا تعداد؛ **ولا واتساب** */
export type SocialNetwork = "facebook" | "instagram" | "tiktok" | "x" | "youtube";
export interface PublicSocialLink {
  network: SocialNetwork;
  label: string;
  url: string;
}

/** **تفضيلاتُ الرحلة** (SPEC §١٦٦) — القائمةُ والمحفوظ؛ والمحفوظُ يُرسَل مع كلِّ طلبٍ من الخلفية نفسِها، فالطلبُ لا يتغيّر. ولا يمسّ سعراً. */
export interface TripPreferences {
  options: { key: string; label: string; label_fr: string | null }[];
  keys: string[];
  note: string;
}
export const myTripPreferences = () => api.get<TripPreferences>("/trip-preferences/me");
export const saveTripPreferences = (body: { keys: string[]; note: string }) =>
  api.put<TripPreferences>("/trip-preferences/me", body);

/** **فارغةٌ ⇐ لا قسمَ «تابعنا»** — بابٌ عامٌّ بلا جلسة، فكلُّ ما فيه منشورٌ أصلاً */
export const socialLinks = (country: CountryCode, app: "rider" | "captain") =>
  api.get<{ links: PublicSocialLink[] }>("/social-links", { query: { country_code: country, app }, anonymous: true });
